'use strict';
const fs = require('node:fs'),
  path = require('node:path');
const { Pdf, largura } = require('./pdf');
const G = require('../../public/js/planta/motor');
const navy = '#112238',
  mut = '#506477',
  gold = '#96660e',
  white = '#ffffff',
  tint = '#eff5f8',
  line = '#d4dfe6';
const money = (c) => 'R$ ' + (c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const data = (s) => s.split('-').reverse().join('/');
const metros = (v) => v.toLocaleString('pt-BR', { maximumFractionDigits: 2, minimumFractionDigits: 2 }) + ' m²';
function linhas(text, w, size, bold) {
  const out = [];
  for (let s of text.split(/\r?\n/)) {
    s = s.trim();
    while (s) {
      let k = 0;
      while (k < s.length && largura(s.slice(0, k + 1), size, bold) <= w) k++;
      if (k < s.length && s.lastIndexOf(' ', k) > 0) k = s.lastIndexOf(' ', k);
      out.push(s.slice(0, k));
      s = s.slice(k).trimStart();
    }
  }
  return out;
}
function planta(pg, p, m) {
  const [x, y, X, Y] = m.bounds,
    k = Math.min(460 / Math.max(0.1, X - x), 215 / Math.max(0.1, Y - y));
  const px = (a) => 297.5 + k * (a - (x + X) / 2),
    py = (b) => 290 + k * (b - (y + Y) / 2);
  pg.rect(36, 164, 523, 252, { fill: tint });
  const seg = (a, b, cor, lw) => pg.line(px(a[0]), py(a[1]), px(b[0]), py(b[1]), { cor, lw });
  for (const w of p.walls) seg(w.a, w.b, navy, Math.max(0.6, w.t * k));
  for (const g of p.gaps) {
    const w = p.walls.find((v) => v.id === g.wall),
      a = G.at(w, g.d),
      b = G.at(w, g.d + g.width);
    seg(a, b, tint, w.t * k + 1);
    if (g.kind === 'Janela') seg(a, b, '#367f91', 1.2);
    if (g.kind === 'Porta') seg(g.reverse ? b : a, G.at(w, g.d + (g.reverse ? g.width : 0), -g.width), mut, 0.8);
  }
  for (const [i, r] of m.rooms.entries()) {
    const size = Math.min(9, k * 0.19);
    if (size >= 5)
      pg.text(r.label?.name || 'Ambiente ' + (i + 1), px(r.a[0]), py(r.a[1]) + size / 3, {
        size,
        bold: true,
        cor: navy,
        align: 'center',
        max: Math.sqrt(r.area) * k * 0.75,
      });
  }
}
function prancha(pg, p, m) {
  const [x, y, X, Y] = G.bounds(m.outer.flat(2));
  const k = Math.min(414 / (X - x), 476 / (Y - y));
  const px = (a) => 282 + k * (a - x - (X - x) / 2),
    py = (b) => 424 + k * (b - y - (Y - y) / 2);
  const num = (v) => v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 4 });
  const seg = (a, b, cor, lw) => pg.line(px(a[0]), py(a[1]), px(b[0]), py(b[1]), { cor, lw });
  const ocupados = [];
  function label(s, u, v, size = 8, cor = mut) {
    const w = largura(s, size, true) + 6;
    if (ocupados.some((a) => Math.abs(u - a.u) < (w + a.w) / 2 && Math.abs(v - a.v) < size + 5)) return false;
    ocupados.push({ u, v, w });
    pg.rect(u - w / 2, v - size * 0.5 - 2, w, size + 4, { fill: white });
    pg.text(s, u, v + size * 0.34, { align: 'center', size, cor, bold: true });
    return true;
  }
  for (const w of p.walls) seg(w.a, w.b, navy, Math.max(0.65, w.t * k));
  for (const g of p.gaps) {
    const w = p.walls.find((v) => v.id === g.wall),
      a = G.at(w, g.d),
      b = G.at(w, g.d + g.width);
    seg(a, b, white, w.t * k + 1);
    if (g.kind === 'Janela') seg(a, b, '#28798a', 1.5);
    if (g.kind === 'Porta') {
      const l = g.reverse ? g.d + g.width : g.d;
      seg(g.reverse ? b : a, G.at(w, l, -g.width), mut, 0.85);
      let prev = g.reverse ? a : b;
      for (let j = 1; j <= 16; j++) {
        const ang = (j * Math.PI) / 32,
          pt = G.at(w, l + (g.reverse ? -1 : 1) * g.width * Math.cos(ang), -g.width * Math.sin(ang));
        seg(prev, pt, '#889baa', 0.45);
        prev = pt;
      }
    }
  }
  for (const item of [
    ...p.items,
    ...(m.landings || []),
    ...m.pieces.filter((e) => e.item?.kind === 'Pilar' && !p.items.includes(e.item)).map((e) => e.item),
  ]) {
    if (['Telhado', 'Texto'].includes(item.kind)) continue;
    if (item.kind === 'Cota') {
      seg(item.a, item.b, gold, 0.6);
      continue;
    }
    const [a, b, A, B] = G.bounds([item.a, item.b]);
    pg.rect(px(a), py(b), (A - a) * k, (B - b) * k, { stroke: mut, fill: item.kind === 'Pilar' ? mut : null });
    if (item.kind === 'Escada') label(m.landings.includes(item) ? 'Desce' : 'Sobe', px((a+A)/2), py((b+B)/2), 7);
  }
  const h = py(y) - 34,
    v = px(X) + 36;
  pg.line(px(x), h, px(X), h, { cor: mut });
  pg.line(v, py(y), v, py(Y), { cor: mut });
  for (const u of [px(x), px(X)]) pg.line(u, h - 5, u, py(y) - 5, { cor: mut });
  for (const u of [py(y), py(Y)]) pg.line(v + 5, u, px(X) + 5, u, { cor: mut });
  label(num(X - x) + ' m', 282, h, 10);
  label(num(Y - y) + ' m', v, 424, 10);
  m.rooms.forEach((r, i) => {
    const u = px(r.a[0]),
      t = py(r.a[1]),
      [a, b, A, B] = G.bounds(r.poly[0]);
    if (k * (A - a) > 56 && k * (B - b) > 36) {
      label(r.label?.name || 'Ambiente ' + (i + 1), u, t - 7, 8, navy);
      label(num(A - a) + ' × ' + num(B - b), u, t + 7, 7);
    }
  });
  p.walls.forEach((w, i) => {
    const s = 'P' + String(i + 1).padStart(2, '0') + ' · ' + num(G.len(w));
    for (const offset of [1, -1, 2, -2]) {
      const pt = G.at(w, G.len(w) / 2, offset * (w.t / 2 + (Math.abs(Math.sin(G.angle(w))) > 0.5 ? 24 : 10) / k));
      if (label(s, px(pt[0]), py(pt[1]), 7, gold)) break;
    }
  });
}
function gerar({ r, d, p, empresa, valores, interno }) {
  const title = interno ? 'Relatório da obra' : 'Proposta comercial';
  const pdf = new Pdf({ largura: 595.28, altura: 841.89, titulo: title + ' | ' + r.nome, autor: empresa });
  const logo = pdf.png(fs.readFileSync(path.resolve(__dirname, '../../public/img/marca.png')));
  const ref = r.id.slice(5).toUpperCase() + ' / R' + (d.revisao || 1);
  let pg, y;
  const txt = (s, x, h, size = 10, bold = false, cor = navy, max = 520, align = 'left') =>
    pg.text(s, x, h, { size, bold, cor, max, align });
  function pagina() {
    pg = pdf.pagina();
    pg.rect(0, 0, 595.28, 73, { fill: navy });
    pg.rect(0, 73, 595.28, 3, { fill: '#d4a84b' });
    pg.imagem(logo, 34, 15, 60, 42);
    txt(empresa, 102, 35, 13, true, white, 260);
    txt(d.modalidade.toUpperCase() + '    /    OBRAS DE PLACAS', 102, 51, 8, true, '#f1cf84');
    txt(title.toUpperCase(), 559, 34, 10, true, white, 185, 'right');
    txt(ref, 559, 50, 9, false, white, 180, 'right');
    y = 110;
  }
  const espaco = (h) => {
    if (y + h > 776) pagina();
  };
  function campo(label, value) {
    if (!value) return;
    espaco(52);
    txt(label.toUpperCase(), 36, y, 9, true, gold);
    y += 19;
    for (const l of linhas(value, 520, 11, false)) {
      espaco(17);
      txt(l, 36, y, 11);
      y += 16;
    }
    y += 16;
  }
  function linha(a, b) {
    espaco(26);
    pg.line(36, y - 14, 559, y - 14, { cor: line });
    txt(a, 36, y, 10, false, navy, 360);
    txt(b, 559, y, 10, true, navy, 152, 'right');
    y += 24;
  }
  pagina();
  if (interno) {
    campo('Obra', r.nome);
    campo('Cliente', d.cliente);
    campo('Contrato', d.contrato);
    campo('Adicionais contratados', d.adicionais);
    campo('Posição financeira', money(d.total) + ' contratados');
    for (const [i, c] of interno.contas.entries())
      linha(
        ['Entrada', 'Montagem', 'Telhado'][i] + '   /   ' + data(c.vencimento) + '   /   ' + money(c.valorC),
        c.saldo ? 'Saldo ' + money(c.saldo) : 'Recebido',
      );
    if (d.custo) linha('Custo apurado na entrega', money(Math.round(d.custo.total * 100)));
    y += 12;
    campo('Execução', d.historico.length + ' de ' + interno.etapas.length + ' etapas concluídas');
    interno.etapas.forEach(([t, k], i) => {
      const h = d.historico[i],
        nome = interno.nomes.get(h?.responsavel || d[k]);
      linha(
        i + 1 + '. ' + t,
        h
          ? data(h.dia)
          : i === d.historico.length
            ? interno.contas.some((c) => c.saldo)
              ? 'Pagamento pendente'
              : 'Atual'
            : 'A seguir',
      );
      if (nome || h?.obs) campo('Registro', [nome, h?.obs].filter(Boolean).join(' · '));
    });
  } else {
    const models = G.levels(p).map((floor, i, floors) => G.floorModel(floor, floors[i - 1]));
    const m = models[0];
    const sum = key => models.reduce((s, v) => s + v.totals[key], 0);
    txt(r.nome, 36, 113, 21, true);
    txt('Cliente · ' + d.cliente, 36, 140, 11, false, mut, 325);
    txt(d.emissao ? 'Emissão · ' + data(d.emissao) : 'Proposta comercial', 559, 140, 10, false, mut, 185, 'right');
    planta(pg, p, m);
    txt((models.length > 1 ? 'Térreo · ' + models.length + ' pavimentos   /   ' : '') + 'Planta ilustrativa, sem escala   /   Revisão ' + r.rev, 36, 432, 8, false, mut);
    txt(
      models.reduce((s, v) => s + v.rooms.length, 0) +
        ' ambientes    ·    ' +
        metros(sum('Útil (m²)')) +
        ' úteis    ·    ' +
        metros(sum('Construída estimada (m²)')) +
        ' de construção estimada',
      36,
      462,
      11,
      true,
    );
    pg.rect(36, 485, 523, 61, { fill: navy });
    txt('VALOR DA PROPOSTA', 52, 521, 10, true, '#f1cf84');
    txt(money(d.total), 541, 523, 20, true, white, 300, 'right');
    txt('Condições de pagamento', 36, 585, 15, true);
    y = 621;
    ['50%   /   Assinatura do contrato', '25%   /   Início da montagem', '25%   /   Validação do ponto de telhado'].forEach(
      (v, i) => linha(v, money(valores[i])),
    );
    txt('Cada etapa depende da quitação da parcela correspondente.', 36, 715, 10, false, mut);
    if (d.validade) txt('Proposta válida até ' + data(d.validade), 36, 748, 11, true, gold);
    pagina();
    campo('Projeto', r.nome);
    campo('Cliente', d.cliente);
    campo('Local da obra', d.local);
    campo('Serviços incluídos', d.escopo);
    campo('Adicionais incluídos na proposta', d.adicionais);
    if (d.itens?.length) {
      espaco(52);
      txt('COMPOSIÇÃO DO PREÇO', 36, y, 9, true, gold);
      y += 28;
      for (const a of d.itens) {
        const partes = linhas(a.nome, 350, 10, false);
        espaco(26 + 16 * (partes.length - 1));
        for (const l of partes.slice(0, -1)) {
          txt(l, 36, y);
          y += 16;
        }
        linha(partes.at(-1), money(a.valorC));
      }
      linha('Total', money(d.total));
      y += 14;
    }
    campo('Itens não incluídos', d.exclusoes);
    campo('Prazo de execução', d.prazo);
    campo('Observações', d.notas);
    campo('Contato comercial', d.contato);
    espaco(128);
    y = Math.max(610, y);
    txt('Aceite da proposta', 36, y + 10, 14, true);
    txt('Data   ____ / ____ / ________', 559, y + 10, 10, false, mut, 200, 'right');
    for (const [x, s] of [
      [36, d.cliente],
      [312, empresa],
    ]) {
      pg.line(x, y + 79, x + 245, y + 79, { cor: mut });
      txt(s, x, y + 96, 9, true, navy, 245);
    }
  }
  const floors = interno ? [] : G.levels(p);
  for (const [i, p] of floors.entries()) {
    const suffix = floors.length > 1 ? ' · ' + G.levelName(i) : '';
    const m = G.floorModel(p, floors[i - 1]);
    pagina();
    txt('Planta baixa cotada' + suffix, 36, 110, 17, true);
    txt('COTAS EM METROS', 559, 110, 9, true, gold, 160, 'right');
    prancha(pg, p, m);
    txt('Cotas externas pelas faces das paredes. P identifica o trecho medido entre eixos.', 36, 704, 10);
    txt('As medidas dos ambientes indicam a largura e a profundidade máximas livres.', 36, 722, 10);
    txt('Estudo preliminar sem escala fixa. Consulte as tabelas de medidas nas páginas seguintes.', 36, 748, 9, false, mut);
    pagina();
    campo('Quadro de medidas' + suffix, 'Coordenadas X e Y em metros. A e B seguem a orientação de cada trecho de parede.');
    for (const [nome, rows] of G.medidas(p, m)) {
      const cab = () => {
        espaco(62);
        txt(nome, 36, y, 11, true, gold);
        y += 28;
      };
      cab();
      for (const [l, v] of rows) {
        const a = linhas(l, 304, 9, false),
          b = linhas(v, 202, 9, true);
        const h = Math.max(a.length, b.length) * 13 + 10;
        if (y + h > 778) {
          pagina();
          cab();
        }
        pg.line(36, y - 13, 559, y - 13, { cor: line });
        a.forEach((s, i) => txt(s, 36, y + i * 13, 9));
        b.forEach((s, i) => txt(s, 559, y + i * 13, 9, true, navy, 210, 'right'));
        y += h;
      }
      y += 14;
    }
    const views = G.elevacoes(p);
    for (const [i, { id, w, gaps }] of views.entries()) {
      if (i % 4 === 0) {
        pagina();
        txt('Elevações das paredes com vãos', 36, 106, 16, true);
        txt('Vista de A para B · comprimentos e alturas em metros · consulte as cotas no quadro.', 36, 124, 9, false, mut);
        y = 149;
      }
      const L = G.len(w),
        k = Math.min(470 / L, 92 / w.h),
        x = (595 - L * k) / 2,
        base = y + 112;
      txt(id + '   /   ' + L.toLocaleString('pt-BR', { maximumFractionDigits: 4 }) + ' m', 36, y, 10, true, gold);
      txt('Altura ' + w.h.toLocaleString('pt-BR') + ' m', 559, y, 9, false, mut, 160, 'right');
      pg.rect(x, base - w.h * k, L * k, w.h * k, { fill: tint, stroke: navy });
      txt('A', x - 14, base, 9, true);
      txt('B', x + L * k + 7, base, 9, true);
      for (const { id, g } of gaps) {
        pg.rect(x + g.d * k, base - (g.sill + g.h) * k, g.width * k, g.h * k, { fill: white, stroke: navy });
        if (g.width * k > 16)
          txt(
            id,
            x + (g.d + g.width / 2) * k,
            base - (g.sill + g.h / 2) * k + 3,
            8,
            true,
            mut,
            Math.max(12, g.width * k - 2),
            'center',
          );
      }
      pg.line(36, base + 16, 559, base + 16, { cor: line });
      y += 155;
    }
  }
  pdf.paginas.forEach((page, i) => {
    page.line(36, 793, 559, 793, { cor: line });
    page.text(interno ? 'USO INTERNO   /   ' + ref : d.modalidade.toUpperCase() + '   /   ' + ref, 36, 814, { size: 8, cor: mut });
    page.text(i + 1 + ' / ' + pdf.paginas.length, 559, 814, { align: 'right', size: 9, cor: mut });
  });
  return pdf.buffer();
}
module.exports = { gerar };
