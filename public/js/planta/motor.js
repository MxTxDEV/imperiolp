// Modelo em metros. O mesmo código é usado no navegador e na validação do servidor.
(function (pc) {
  'use strict';
  const eps = 1e-6,
    round = (x) => Math.round(x * 1e6) / 1e6,
    key = (p) => p.map(round).join(','),
    dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]),
    len = (w) => dist(w.a, w.b),
    angle = (w) => Math.atan2(w.b[1] - w.a[1], w.b[0] - w.a[0]),
    at = (w, d, n = 0) => {
      const t = angle(w),
        c = Math.cos(t),
        s = Math.sin(t);
      return [round(w.a[0] + c * d - s * n), round(w.a[1] + s * d + c * n)];
    },
    project = (w, p) =>
      Math.max(0, Math.min(len(w), (p[0] - w.a[0]) * Math.cos(angle(w)) + (p[1] - w.a[1]) * Math.sin(angle(w)))),
    on = (w, p) => dist(at(w, project(w, p)), p) < 2 * eps,
    id = () => crypto.randomUUID(),
    check = (v, msg) => {
      if (!v) throw Error(msg);
    },
    rect = (a, b) => [a, [b[0], a[1]], b, [a[0], b[1]]],
    area = (r) =>
      Math.abs(
        r.reduce((s, [x, y], i) => {
          const q = r[(i + 1) % r.length];
          return s + x * q[1] - y * q[0];
        }, 0),
      ) / 2,
    size = (poly) => area(poly[0]) - poly.slice(1).reduce((s, r) => s + area(r), 0),
    bounds = (ps) => {
      const xs = ps.map((p) => p[0]),
        ys = ps.map((p) => p[1]);
      return ps.length ? [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] : [-3, -2, 3, 2];
    },
    inside = (p, r) =>
      r.reduce((v, [x, y], i) => {
        const [a, b] = r[(i + 1) % r.length];
        return y > p[1] !== b > p[1] && p[0] < ((a - x) * (p[1] - y)) / (b - y) + x ? !v : v;
      }, false);
  function center(poly) {
    const [x, y, X, Y] = bounds(poly[0]);
    let best = 0,
      out = poly[0][0];
    // Ponto com folga em relação às bordas, favorecendo o centro mesmo em plantas côncavas.
    for (let j = 1; j < 20; j++) {
      const h = y + ((Y - y) * j) / 20,
        xs = [];
      for (const r of poly)
        r.slice(1).forEach(([a, b], i) => {
          const [c, d] = r[i];
          if (b > h !== d > h) xs.push(a + ((c - a) * (h - b)) / (d - b));
        });
      xs.sort((a, b) => a - b);
      for (let i = 1; i < xs.length; i += 2) {
        const point = [(xs[i] + xs[i - 1]) / 2, h];
        let clearance = Infinity;
        for (const r of poly)
          for (let k = 1; k < r.length; k++) {
            const edge = { a: r[k - 1], b: r[k] };
            clearance = Math.min(clearance, dist(point, at(edge, project(edge, point))));
          }
        const score = clearance * (1 - Math.abs(j - 10) / 30) * Math.sqrt(xs[i] - xs[i - 1]);
        if (score > best) {
          best = score;
          out = point;
        }
      }
    }
    return out;
  }
  function crossing(u, v) {
    const [x, y] = u.a,
      [a, b] = v.a,
      X = u.b[0] - x,
      Y = u.b[1] - y,
      A = v.b[0] - a,
      B = v.b[1] - b,
      D = X * B - Y * A;
    if (Math.abs(D) < 1e-10) return;
    const t = ((a - x) * B - (b - y) * A) / D,
      s = ((a - x) * Y - (b - y) * X) / D;
    if (Math.min(t, s) >= 0 && Math.max(t, s) <= 1) return [round(x + t * X), round(y + t * Y)];
  }
  function split(p) {
    const out = [],
      seen = new Map();
    for (const w of p.walls) {
      const cuts = [w.a, w.b];
      for (const v of p.walls)
        if (v !== w) {
          const c = crossing(w, v);
          if (c && dist(c, w.a) > eps && dist(c, w.b) > eps) cuts.push(c);
          for (const a of [v.a, v.b]) if (on(w, a) && dist(a, w.a) > eps && dist(a, w.b) > eps) cuts.push(a);
        }
      cuts.sort((a, b) => project(w, a) - project(w, b));
      const gaps = p.gaps.filter((g) => g.wall === w.id);
      let first = true;
      for (let i = 1; i < cuts.length; i++) {
        const a = cuts[i - 1],
          b = cuts[i];
        if (dist(a, b) < eps * 2) continue;
        const k = [key(a), key(b)].sort().join('/'),
          start = project(w, a),
          end = project(w, b);
        const segment = { ...w, a, b, id: first ? w.id : id() };
        first = false;
        const old = seen.get(k);
        if (old) check(old.h === w.h && old.t === w.t && old.panel === w.panel, 'Paredes sobrepostas com parâmetros diferentes.');
        for (const g of [...gaps])
          if (g.d < end - eps) {
            check(g.d + g.width <= end + eps, 'Interseção sobre uma abertura.');
            g.wall = (old || segment).id;
            g.d = round(old && key(old.a) !== key(a) ? end - g.d - g.width : g.d - start);
            gaps.splice(gaps.indexOf(g), 1);
          }
        if (!old) {
          check(out.length < 500, 'Limite de 500 trechos de parede.');
          out.push(segment);
          seen.set(k, segment);
        }
      }
    }
    p.walls = out;
  }
  function join(p, a, b) {
    if (key(a.a) === key(b.b)) [a, b] = [b, a];
    const attrs = ({ id, a, b, ...rest }) => JSON.stringify(rest);
    check(
      key(a.b) === key(b.a) &&
        Math.abs(len(a) + len(b) - dist(a.a, b.b)) < eps &&
        attrs(a) === attrs(b) &&
        p.walls.filter((w) => on(w, a.b)).length === 2,
      'Selecione dois trechos alinhados, compatíveis e no mesmo sentido, sem derivação.',
    );
    for (const g of p.gaps)
      if (g.wall === b.id) {
        g.wall = a.id;
        g.d += len(a);
      }
    a.b = b.b;
    p.walls.splice(p.walls.indexOf(b), 1);
  }
  const positive = (x) => Number.isFinite(x) && x > 0 && x <= 1000,
    point = (a) => Array.isArray(a) && a.length === 2 && a.every((x) => Number.isFinite(x) && Math.abs(x) <= 10000);
  function validate(p) {
    check(
      p &&
        ['walls', 'gaps', 'items', 'labels', 'panels'].every((k) => Array.isArray(p[k]) && p[k].length <= 500) &&
        p.settings &&
        typeof p.settings === 'object',
      'Formato de planta inválido.',
    );
    const ids = new Set();
    for (const e of [...p.walls, ...p.gaps, ...p.items, ...p.labels, ...p.panels]) {
      check(/^[\w-]{1,64}$/.test(e.id) && typeof e.id === 'string' && !ids.has(e.id), 'Identificador inválido ou repetido.');
      ids.add(e.id);
      check(
        Object.values(e).every((x) => typeof x === 'string' || typeof x === 'boolean' || Number.isFinite(x)) ||
          Object.entries(e).every(([k, x]) =>
            ['a', 'b'].includes(k) ? point(x) : typeof x === 'string' || typeof x === 'boolean' || Number.isFinite(x),
          ),
        'Propriedade inválida.',
      );
      if (e.color) check(typeof e.color === 'string' && /^#[a-f0-9]{6}$/i.test(e.color), 'Cor inválida.');
    }
    for (const k of ['spacing', 'postX', 'postY', 'level', 'h', 't', 'terra', 'fundacao', 'placas', 'telhado'])
      if (p.settings[k] != null) check(positive(p.settings[k]), 'Dimensão ou peso de fase inválido.');
    for (const k of ['slope', 'eaves', 'labor'])
      if (p.settings[k] != null) check(Number.isFinite(p.settings[k]) && p.settings[k] >= 0, 'Configuração numérica inválida.');
    if (p.settings.roof)
      check(['Laje', 'Uma água', 'Duas águas', 'Quatro águas'].includes(p.settings.roof), 'Tipo de cobertura inválido.');
    for (const m of p.panels) {
      for (const k of ['price', 'loss', 'cost', 'weight'])
        if (m[k] != null) check(Number.isFinite(m[k]) && m[k] >= 0 && m[k] < 1e9, 'Valor de placa inválido.');
      check(typeof m.name === 'string' && m.name.trim(), 'Informe o nome do modelo.');
    }
    for (const m of p.panels) check([m.width, m.h, m.t].every(positive), 'Informe as dimensões da placa.');
    for (const w of p.walls) {
      check(
        point(w.a) &&
          point(w.b) &&
          len(w) >= 0.001 &&
          positive(w.h) &&
          positive(w.t) &&
          (!w.panel || p.panels.some((m) => m.id === w.panel)),
        'Verifique comprimento, altura, espessura e modelo da parede.',
      );
      let end = 0;
      for (const g of p.gaps.filter((g) => g.wall === w.id).sort((a, b) => a.d - b.d)) {
        check(
          ['Porta', 'Janela', 'Abertura'].includes(g.kind) &&
            positive(g.width) &&
            positive(g.h) &&
            Number.isFinite(g.sill) &&
            g.sill >= 0 &&
            g.sill + g.h <= w.h + eps &&
            Number.isFinite(g.d) &&
            g.d >= end - eps &&
            g.d + g.width <= len(w) + eps,
          'Abertura sobreposta ou fora da parede.',
        );
        end = g.d + g.width;
      }
    }
    for (const g of p.gaps)
      check(
        p.walls.some((w) => w.id === g.wall),
        'Abertura sem parede.',
      );
    for (const i of p.items)
      check(
        point(i.a) &&
          point(i.b) &&
          ['Varanda', 'Escada', 'Cota', 'Texto', 'Pilar'].includes(i.kind) &&
          positive(i.h) &&
          (['Texto', 'Cota'].includes(i.kind) || i.a.every((v, j) => Math.abs(v - i.b[j]) >= 0.001)),
        'Dimensões inválidas.',
      );
    for (const l of p.labels) check(point(l.a), 'Ambiente inválido.');
    if (p.ref)
      check(
        typeof p.ref.src === 'string' &&
          /^data:image\/(jpeg|png|webp);base64,[a-z0-9+/=]+$/i.test(p.ref.src) &&
          point(p.ref.a) &&
          positive(p.ref.width) &&
          positive(p.ref.height) &&
          Number.isFinite(p.ref.rotation) &&
          Number.isFinite(p.ref.opacity),
        'Referência inválida.',
      );
    for (const [k, v] of Object.entries(p.settings))
      check(typeof v === 'string' || typeof v === 'boolean' || Number.isFinite(v), 'Configuração inválida.');
  }
  function shape(p) {
    const strips = p.walls.map((w) => {
      const r = w.t / 2,
        L = len(w);
      return [[at(w, -r, r), at(w, L + r, r), at(w, L + r, -r), at(w, -r, -r)]];
    });
    const solid = strips.length ? pc.union(...strips) : [],
      outer = solid.length ? pc.union(...solid.map((s) => [s[0]])) : [],
      rooms = outer.length
        ? pc
            .difference(outer, solid)
            .map((poly) => ({
              poly,
              a: center(poly),
              area: size(poly),
              label: p.labels.find((l) => inside(l.a, poly[0]) && !poly.slice(1).some((r) => inside(l.a, r))),
            }))
        : [];
    return { solid, outer, rooms };
  }
  // Recorta uma célula da modulação sem contabilizar os fragmentos como novas placas.
  function cut([x, y, X, Y], g) {
    const a = Math.max(x, g.d),
      b = Math.min(X, g.d + g.width),
      c = Math.max(y, g.sill),
      d = Math.min(Y, g.sill + g.h);
    if (b <= a + eps || d <= c + eps) return [[x, y, X, Y]];
    return [
      [x, y, a, Y],
      [b, y, X, Y],
      [a, y, b, c],
      [a, d, b, Y],
    ].filter(([x, y, X, Y]) => X - x > eps && Y - y > eps);
  }
  function model(p) {
    validate(p);
    const { outer, solid, rooms } = shape(p),
      s = p.settings,
      warnings = new Set(),
      pieces = [],
      posts = new Map(),
      counts = new Map();
    const warn = (t) => warnings.add(t);
    let gross = 0,
      net = 0,
      external = 0,
      internal = 0,
      whole = 0,
      partial = 0,
      roofArea = 0;
    const pieceIds = new Set();
    const add = (phase, id, data) => {
      check(!pieceIds.has(id), 'Identificação de execução duplicada.');
      pieceIds.add(id);
      pieces.push({ phase, id, ...data });
    };
    add('terra', 'terra', { outer });
    for (const i of p.items) {
      if (i.kind === 'Pilar') posts.set(key(at(i, len(i) / 2)), i);
      if (i.kind === 'Varanda' || i.kind === 'Escada') add('fundacao', i.id, { item: i });
    }
    for (const w of p.walls) {
      const L = len(w),
        gaps = p.gaps.filter((g) => g.wall === w.id),
        m = p.panels.find((m) => m.id === w.panel);
      gross += L * w.h;
      net += L * w.h - gaps.reduce((v, g) => v + g.width * g.h, 0);
      if (w.internal) internal += L;
      else external += L;
      add('fundacao', 'base:' + w.id, { wall: w });

      const slots = [];
      if (positive(s.spacing) && positive(s.postX) && positive(s.postY)) {
        const n = Math.ceil(L / s.spacing),
          radius = (Math.abs(Math.cos(angle(w))) * s.postX + Math.abs(Math.sin(angle(w))) * s.postY) / 2;
        check(n <= 500 && posts.size + n < 5000, 'Revise o espaçamento dos pilares.');
        for (let j = 0; j <= n; j++) {
          const d = (L * j) / n,
            a = at(w, d);
          if (gaps.some((g) => d + radius > g.d + eps && d - radius < g.d + g.width - eps)) {
            warn('Pilar previsto sobre abertura. Ajuste o espaçamento.');
            continue;
          }
          if (s.between) slots.push([Math.max(0, d - radius), Math.min(L, d + radius)]);
          if (!posts.has(key(a)))
            posts.set(key(a), {
              kind: 'Pilar',
              id: 'p:' + key(a),
              a: [a[0] - s.postX / 2, a[1] - s.postY / 2],
              b: [a[0] + s.postX / 2, a[1] + s.postY / 2],
              h: w.h,
            });
        }
      } else warn('Pilares automáticos sem configuração.');
      if (m && (!m.rules || !s.corners || !s.cuts || !s.lintel || m.loss == null))
        warn('Modulação estimada. Confira perdas, regras de montagem, encontros e recortes.');
      if (!m) warn('Há paredes sem modulação. Quantidades de placas incompletas.');
      if (m && m.t !== w.t) warn('Espessura da placa difere da parede.');
      // Com a opção entre pilares, cada vão livre reinicia a modulação.
      const spans = [];
      let start = 0;
      for (const [a, b] of slots) {
        if (a > start + eps) spans.push([start, a]);
        start = Math.max(start, b);
      }
      if (L > start + eps) spans.push([start, L]);
      check(spans.length, 'Pilares ocupam todo o trecho. Revise as dimensões.');
      if (w.reverse) spans.reverse();
      const dx = m ? m.width : L,
        dy = m ? m.h : w.h,
        ny = Math.max(1, Math.ceil((w.h - eps) / dy)),
        columns = [];
      for (const [a, b] of spans) {
        const nx = Math.max(1, Math.ceil((b - a - eps) / dx));
        check((nx + columns.length) * ny + pieces.length <= 12000, 'Limite de 12.000 elementos. Revise a modulação.');
        for (let k = 0; k < nx; k++)
          columns.push(w.reverse ? [Math.max(a, b - (k + 1) * dx), b - k * dx] : [a + k * dx, Math.min(b, a + (k + 1) * dx)]);
      }
      for (let j = 0; j < ny; j++)
        for (let i = 0; i < columns.length; i++) {
          const [x, X] = columns[i],
            y = j * dy,
            Y = Math.min(w.h, y + dy);
          let parts = [[x, y, X, Y]];
          for (const g of gaps) parts = parts.flatMap((b) => cut(b, g));
          if (!parts.length) continue;
          const cropped = parts.length > 1 || parts[0][2] - parts[0][0] < dx - eps || parts[0][3] - parts[0][1] < dy - eps;
          if (m) {
            if (cropped) {
              partial++;
              warn('Recortes necessários. Ative Realçar recortes em Execução e confira a montagem.');
            } else whole++;
            counts.set(m, (counts.get(m) || 0) + 1);
          }
          add('placas', m || columns.length > 1 ? w.id + ':' + j + ':' + i : w.id, {
            wall: w,
            parts,
            cropped: !!m && cropped,
            panel: !!m,
          });
        }
    }
    for (const item of posts.values()) add('placas', item.id, { item });
    const closed = p.walls.every((w) =>
      [w.a, w.b].every((a) => p.walls.some((v) => v !== w && (key(v.a) === key(a) || key(v.b) === key(a)))),
    );
    if (s.roof && closed && rooms.length && outer.length === 1) {
      const ring = outer[0][0],
        [x, y, X, Y] = bounds(ring),
        e = s.eaves || 0,
        box = [x - e, y - e, X + e, Y + e],
        regular = Math.abs(area(ring) - (X - x) * (Y - y)) < eps,
        slope = s.roof === 'Laje' ? 0 : s.slope / 100;
      if (
        !positive(s.level) ||
        !(slope >= 0 && slope <= 5) ||
        e < 0 ||
        (!regular && (e || s.roof === 'Quatro águas')) ||
        s.level < Math.max(...p.walls.map((w) => w.h))
      )
        warn(
          'Cobertura requer ajuste manual de altura, inclinação ou perímetro. Em recuos use laje, uma ou duas águas sem beiral.',
        );
      else {
        const [a, b, A, B] = box,
          mid = (B + b) / 2,
          r = Math.min(A - a, B - b) / 2;
        let faces = [regular ? rect([a, b], [A, B]) : ring];
        if (s.roof === 'Duas águas') faces = [rect([a, b], [A, mid]), rect([a, mid], [A, B])];
        if (s.roof === 'Quatro águas') {
          const edges = faces[0],
            inner = rect([a + r, b + r], [A - r, B - r]);
          faces = edges.map((q, i) => [q, edges[(i + 1) % 4], inner[(i + 1) % 4], inner[i]]);
        }
        for (const face of faces)
          for (const [outline] of pc.intersection([face], [regular ? rect([a, b], [A, B]) : ring])) {
            const path = outline.map(([u, v]) => [
              u,
              v,
              s.level +
                slope *
                  (s.roof === 'Quatro águas'
                    ? Math.min(u - a, A - u, v - b, B - v)
                    : s.roof === 'Duas águas'
                      ? Math.min(v - b, B - v)
                      : v - b),
            ]);
            roofArea += area(outline) * Math.hypot(1, slope);
            add('telhado', 'telhado:' + pieces.filter((t) => t.phase === 'telhado').length, { path });
          }
      }
    } else warn('Cobertura pendente. Feche o perímetro e configure o telhado.');
    const useful = rooms.reduce((v, r) => v + r.area, 0),
      walls = solid.reduce((v, r) => v + size(r), 0);
    const perimeter = outer.reduce((s, [r]) => s + r.slice(1).reduce((n, v, i) => n + dist(r[i], v), 0), 0);
    const totals = {
      'Construída estimada (m²)': walls + useful,
      'Útil (m²)': useful,
      'Paredes em planta (m²)': walls,
      'Perímetro externo (m)': perimeter,
      'Internas (m)': internal,
      'Externas (m)': external,
      'Área bruta de paredes (m²)': gross,
      'Área líquida (m²)': net,
      Inteiras: whole,
      Recortadas: partial,
      Pilares: posts.size,
      Portas: p.gaps.filter((g) => g.kind === 'Porta').length,
      Janelas: p.gaps.filter((g) => g.kind === 'Janela').length,
      'Cobertura (m²)': roofArea,
    };
    return {
      pieces,
      outer,
      rooms,
      totals,
      warnings: [...warnings],
      counts,
      bounds: bounds([...p.walls, ...p.items].flatMap((w) => [w.a, w.b])),
    };
  }
  function progress(p, m, phases, events, mode, time) {
    const done = new Map(events.map((e) => [e.elemento, e.feito])),
      result = new Map(),
      manual = p.settings.manual && time == null;
    let sum = 0,
      weights = 0;
    phases.forEach(({ k, f }, index) => {
      let list = m.pieces.filter((e) => e.phase === k);
      if (p.settings.reverse) list.reverse();
      const weight = Number(p.settings[k]) || 1;
      if (time != null) f = Math.max(0, Math.min(1, time * 4 - index));
      let count = 0;
      for (const group of [list.filter((e) => e.item), list.filter((e) => !e.item)]) {
        group.forEach((e, j) => {
          const value = manual
            ? done.get(e.id)
              ? 1
              : 0
            : k === 'terra' || k === 'fundacao' || k === 'telhado'
              ? Math.max(0, Math.min(1, f * group.length - j))
              : +(j < Math.round(f * group.length));
          count += value;
          result.set(
            e.id,
            mode === 'Projeto final' && time == null ? 1 : value || (mode === 'Comparativo' && time == null ? -0.16 : 0),
          );
        });
      }
      if (list.length) {
        weights += weight;
        sum += (weight * count) / list.length;
      }
    });
    return { result, pct: weights ? Math.round((100 * sum) / weights) : 0 };
  }
  const api = { at, len, dist, key, angle, bounds, rect, project, inside, id, split, join, model, validate, progress, area };
  if (typeof module === 'object') module.exports = api;
  else window.PlantaMotor = api;
})(typeof module === 'object' ? require('polygon-clipping') : window.polygonClipping);
