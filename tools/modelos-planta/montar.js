'use strict';
// Monta plantas do editor (paredes, vãos e nomes) a partir do JSON extraído do PDF do magicplan.
// Uso: node tools/modelos-planta/montar.js bruto.json plantas.json
const fs = require('node:fs');
const G = require('../../public/js/planta/motor.js');
const [, , entrada, saida] = process.argv;
const bruto = JSON.parse(fs.readFileSync(entrada, 'utf8'));
const r2 = (v) => Math.round(v * 100) / 100;
const TOL = 0.05;

function dentro(pt, polys) {
  let n = 0;
  for (const poly of polys)
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [xi, yi] = poly[i],
        [xj, yj] = poly[j];
      if (yi > pt[1] !== yj > pt[1] && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) n++;
    }
  return n % 2 === 1;
}
// arco de porta perto do trecho [i,f] na linha c (orientação o)
function temArco(arcos, o, c, i, f) {
  const g = f - i;
  return arcos.some((r) => {
    const [a0, a1, b0, b1] = o === 'h' ? [r.x0, r.x1, r.y0, r.y1] : [r.y0, r.y1, r.x0, r.x1];
    const tam = Math.max(a1 - a0, b1 - b0);
    return a0 > i - 0.25 && a1 < f + 0.25 && Math.min(a1, f) - Math.max(a0, i) > 0.5 * g && b0 < c + 0.3 && b1 > c - 0.3 && b1 - b0 < g + 0.4 && tam > 0.6 * g && tam < g + 0.45;
  });
}

function unir(segs) {
  let mudou = true;
  while (mudou) {
    mudou = false;
    for (const a of segs)
      for (const b of segs)
        if (
          a !== b && !a.morto && !b.morto && a.o === b.o &&
          ((Math.abs(a.c - b.c) <= TOL && b.i <= a.f + 0.04 && b.f >= a.i - 0.04) ||
            // trechos de espessuras diferentes, um continuando o outro: alinha pela linha do mais comprido
            (Math.abs(a.c - b.c) <= 0.1 && (Math.abs(b.i - a.f) <= 0.06 || Math.abs(a.i - b.f) <= 0.06)))
        ) {
          const la = a.f - a.i,
            lb = b.f - b.i;
          a.c = Math.abs(a.c - b.c) > TOL ? (la >= lb ? a.c : b.c) : (a.c * la + b.c * lb) / (la + lb);
          a.t = la >= lb ? a.t : b.t;
          a.i = Math.min(a.i, b.i);
          a.f = Math.max(a.f, b.f);
          b.morto = true;
          mudou = true;
        }
    segs = segs.filter((s) => !s.morto);
  }
  return segs;
}

function montar(pl, n) {
  let segs = unir(pl.segs.map((s) => ({ ...s })));
  const portas = [],
    log = [];
  // portas entre dois trechos alinhados
  // fase 0: só portas (com arco); fase 1: vão sem folha vira abertura (passagem) para fechar os cômodos
  for (const fase of [0, 1]) {
  let mudou = true;
  while (mudou) {
    mudou = false;
    for (const a of segs)
      for (const b of segs) {
        if (a === b || a.morto || b.morto || a.o !== b.o || Math.abs(a.c - b.c) > 0.06 || b.i < a.f) continue;
        const g = b.i - a.f;
        if (g < 0.5 || g > 2.6) continue;
        // não pode haver trecho alinhado no meio
        if (segs.some((s) => s !== a && s !== b && !s.morto && s.o === a.o && Math.abs(s.c - a.c) < 0.06 && s.i < b.i && s.f > a.f)) continue;
        const arco = temArco(pl.arcos, a.o, a.c, a.f, b.i);
        if (!arco && (fase === 0 || g > 3.0)) continue;
        portas.push({ o: a.o, c: a.c, i: a.f, f: b.i, abertura: !arco });
        const la = a.f - a.i,
          lb = b.f - b.i;
        a.c = (a.c * la + b.c * lb) / (la + lb);
        a.t = Math.max(a.t, b.t);
        a.f = b.f;
        b.morto = true;
        mudou = true;
      }
    segs = segs.filter((s) => !s.morto);
  }
  }
  // pontas: estende até a linha de centro da parede perpendicular (encontro) ou atravessa uma porta junto ao canto
  const perp = (s) => segs.filter((v) => v.o !== s.o);
  for (const s of segs) {
    for (const lado of ['i', 'f']) {
      const x = s[lado],
        dir = lado === 'f' ? 1 : -1;
      let melhor = null;
      for (const v of perp(s)) {
        if (!(v.i - Math.max(0.3, s.t) <= s.c && s.c <= v.f + Math.max(0.3, s.t))) continue;
        const face = v.c - (dir * v.t) / 2,
          dist = (face - x) * dir; // distância até a face da perpendicular, à frente
        if (dist < -v.t - 0.06) continue;
        if (dist <= 0.08) {
          if (!melhor || Math.abs(v.c - x) < Math.abs(melhor.alvo - x)) melhor = { alvo: v.c, porta: null };
        } else if (dist >= 0.3 && dist <= 2.6) {
          const arco = temArco(pl.arcos, s.o, s.c, dir > 0 ? x : face, dir > 0 ? face : x);
          if ((arco || dist <= 1.6) && (!melhor || (melhor.porta && dist < melhor.dist)))
            melhor = { alvo: v.c, dist, porta: dir > 0 ? [x, face] : [face, x], abertura: !arco };
        }
      }
      if (melhor) {
        s[lado] = melhor.alvo;
        if (melhor.porta) portas.push({ o: s.o, c: s.c, i: melhor.porta[0], f: melhor.porta[1], abertura: melhor.abertura });
      }
    }
  }
  segs = segs.filter((s) => s.f - s.i > 0.05);
  // depois de estender, trechos alinhados que se sobrepõem viram um só
  for (const a of segs)
    for (const b of segs)
      if (a !== b && !a.morto && !b.morto && a.o === b.o && Math.abs(a.c - b.c) <= 0.06 && b.i < a.f - 0.005 && b.f > a.i + 0.005) {
        const la = a.f - a.i,
          lb = b.f - b.i;
        if (lb > la) a.c = b.c;
        a.t = Math.max(a.t, b.t);
        a.i = Math.min(a.i, b.i);
        a.f = Math.max(a.f, b.f);
        b.morto = true;
      }
  segs = segs.filter((s) => !s.morto);
  // arredonda (mesmo valor -> mesmo resultado) e desloca para começar perto de 0
  const xs = segs.flatMap((s) => (s.o === 'h' ? [s.i, s.f] : [s.c])),
    ys = segs.flatMap((s) => (s.o === 'h' ? [s.c] : [s.i, s.f])),
    ox = Math.min(...xs) - 0.5,
    oy = Math.min(...ys) - 0.5;
  const ponto = (o, c, v) => (o === 'h' ? [r2(v - ox), r2(c - oy)] : [r2(c - ox), r2(v - oy)]);
  const walls = [],
    gaps = [];
  for (const s of segs) {
    const meio = (s.i + s.f) / 2,
      d = s.t / 2 + 0.12,
      lados = s.o === 'h' ? [[meio, s.c - d], [meio, s.c + d]] : [[s.c - d, meio], [s.c + d, meio]];
    const internal = lados.every((pt) => dentro(pt, pl.pisos));
    walls.push({ id: 'w' + (walls.length + 1), a: ponto(s.o, s.c, s.i), b: ponto(s.o, s.c, s.f), h: 2.8, t: Math.min(0.3, Math.max(0.06, r2(s.t))), ...(internal ? { internal: true } : {}), _s: s });
  }
  for (const w of walls) delete w._s;
  const base = { walls, gaps: [], items: [], labels: [], panels: [], settings: {} };
  G.split(base);
  // vãos pela geometria, já nas paredes divididas
  const achar = (o, c, i, f) => {
    const A = ponto(o, c, i),
      B = ponto(o, c, f);
    for (const w of base.walls) {
      const L = G.len(w),
        pa = G.project(w, A),
        pb = G.project(w, B);
      const dist = (q) => {
        const t = G.project(w, q),
          m = G.at(w, t);
        return Math.hypot(m[0] - q[0], m[1] - q[1]);
      };
      if (dist(A) > w.t / 2 + 0.06 || dist(B) > w.t / 2 + 0.06) continue;
      const d0 = Math.min(pa, pb),
        d1 = Math.max(pa, pb);
      if (d0 < -0.03 || d1 > L + 0.03) continue;
      return { w, d: r2(Math.max(0, d0)), width: r2(Math.min(d1, L) - Math.max(0, d0)) };
    }
    return null;
  };
  const vao = (kind, o, c, i, f, extra) => {
    const r = achar(o, c, i, f);
    if (!r) return log.push(kind + ' sem parede');
    const { w, d, width } = r;
    if (width < 0.3) return;
    if (gaps.some((g) => g.wall === w.id && d < g.d + g.width + 0.005 && g.d < d + width + 0.005)) return log.push(kind + ' sobreposto');
    gaps.push({ id: 'g' + (gaps.length + 1), kind, wall: w.id, d, width, ...extra });
  };
  for (const p of portas)
    if (p.abertura) vao('Abertura', p.o, p.c, p.i, p.f, { h: 2.1, sill: 0, type: 'Passagem' });
    else vao('Porta', p.o, p.c, p.i, p.f, { h: 2.1, sill: 0, type: p.f - p.i > 1.3 ? 'Porta dupla' : 'Porta' });
  // janelas: retângulos sobrepostos viram um só
  const jan = pl.janelas
    .map((r) => (r.x1 - r.x0 >= r.y1 - r.y0 ? { o: 'h', c: (r.y0 + r.y1) / 2, i: r.x0, f: r.x1 } : { o: 'v', c: (r.x0 + r.x1) / 2, i: r.y0, f: r.y1 }))
    .sort((a, b) => a.i - b.i);
  const juntas = [];
  for (const j of jan) {
    const o = juntas.find((k) => k.o === j.o && Math.abs(k.c - j.c) < 0.1 && j.i <= k.f + 0.02);
    if (o) o.f = Math.max(o.f, j.f);
    else juntas.push({ ...j });
  }
  for (const j of juntas) {
    const L = j.f - j.i;
    vao('Janela', j.o, j.c, j.i, j.f, L <= 0.75 ? { h: 0.6, sill: 1.5, type: 'Janela basculante' } : { h: 1.2, sill: 1.0, type: 'Janela' });
  }
  const labels = pl.nomes.map((t, i) => ({ id: 'l' + (i + 1), name: t.nome, a: [r2(t.x - ox), r2(t.y - oy)] }));
  for (const w of base.walls) w.panel = '';
  const p = { walls: base.walls, gaps, items: [], labels, panels: [], settings: {} };
  // desenho original de fundo: caixa do PDF (pontos) -> metros no mesmo sistema das paredes
  const [X0, Y0, X1, Y1] = pl.caixa,
    k = pl.escala,
    margem = 6;
  const fundo = {
    caixa: [X0 - margem, Y0 - margem, X1 + margem, Y1 + margem],
    a: [r2((X0 - margem - pl.ox) / k - ox), r2((Y0 - margem - pl.oy) / k - oy)],
    width: r2((X1 - X0 + 2 * margem) / k),
    height: r2((Y1 - Y0 + 2 * margem) / k),
  };
  G.validate(p);
  let m = G.model(p);
  // nada fechou (ex.: salão só com pilares no desenho): usa o contorno do piso como paredes
  if (!m.rooms.length) {
    const area = (pg) => Math.abs(pg.reduce((s, a, i) => s + a[0] * pg[(i + 1) % pg.length][1] - pg[(i + 1) % pg.length][0] * a[1], 0)) / 2;
    p.walls = [];
    p.gaps = [];
    for (const pg of pl.pisos) {
      const xs = pg.map((v) => v[0] - ox),
        ys = pg.map((v) => v[1] - oy),
        x0 = r2(Math.min(...xs)),
        x1 = r2(Math.max(...xs)),
        y0 = r2(Math.min(...ys)),
        y1 = r2(Math.max(...ys));
      if (area(pg) < 4 || area(pg) < 0.9 * (x1 - x0) * (y1 - y0)) continue;
      const pts = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
      pts.forEach((a, i) => p.walls.push({ id: 'w' + (p.walls.length + 1), a, b: pts[(i + 1) % 4], h: 2.8, t: 0.15, panel: '' }));
    }
    G.split(p);
    G.validate(p);
    m = G.model(p);
    log.push('contorno do piso');
  }
  return { p, m, log, portas: portas.length, fundo };
}

const out = [];
for (const [n, pl] of bruto.entries()) {
  try {
    const { p, m, log, portas, fundo } = montar(pl, n);
    const area = m.rooms.reduce((s, r) => s + r.area, 0);
    console.log(
      pl.titulo.padEnd(13),
      'paredes',
      String(p.walls.length).padStart(3),
      'portas',
      String(p.gaps.filter((g) => g.kind === 'Porta').length).padStart(2) + '/' + portas,
      'aberturas',
      String(p.gaps.filter((g) => g.kind === 'Abertura').length).padStart(2),
      'janelas',
      String(p.gaps.filter((g) => g.kind === 'Janela').length).padStart(2),
      'cômodos',
      String(m.rooms.length).padStart(2) + '/' + pl.comodos,
      'área',
      area.toFixed(1) + '/' + pl.area,
      log.length ? log.join('; ') : '',
    );
    out.push({ titulo: pl.titulo, pagina: pl.pagina, area: pl.area, moradia: pl.moradia, comodos: pl.comodos, fundo, salas: m.rooms.length, p });
  } catch (e) {
    console.log(pl.titulo, 'ERRO', e.message);
  }
}
fs.writeFileSync(saida, JSON.stringify(out));
