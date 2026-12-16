const G = window.PlantaMotor,
  { esc } = APP;
export const fmt = (n) => n.toLocaleString('pt-BR', { maximumFractionDigits: 2, minimumFractionDigits: 2 });
const path = (poly) => poly.map((r) => 'M' + r.join('L') + 'Z').join('');
const text = (a, s, h = 0.15, fill = '#344953') =>
  `<text x="${a[0]}" y="${a[1]}" fill="${fill}" font-size="${h}" font-family="Arial,sans-serif" font-weight="600" text-anchor="middle" paint-order="stroke" stroke="#f9fbfc" stroke-width=".035">${esc(s)}</text>`;
export function line(a, b, color = '#168b80', t = 0.025, extra = '') {
  return `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="${color}" stroke-width="${t}" ${extra}/>`;
}
function dimension(w, n, id = '') {
  const l = G.len(w),
    a = G.at(w, 0, n),
    b = G.at(w, l, n),
    rot = (G.angle(w) * 180) / Math.PI;
  return `<g pointer-events="none">${line(a, b, '#758994', 0.009)}${[0, l].map((d) => line(G.at(w, d - 0.04, n + 0.055), G.at(w, d + 0.04, n - 0.055), '#657c86', 0.014)).join('')}<g transform="translate(${G.at(w, l / 2, n)}) rotate(${Math.abs(rot) > 90 ? rot + 180 : rot})">${text([0, 0.042], id + fmt(l), Math.min(0.14, l * (id ? 0.15 : 0.22)))}</g></g>`;
}
// Projeção do telhado na planta: contorno com beiral, cumeeira, espigões e sentido da queda.
function roofSvg(i, sec, on) {
  const [a, b, A, B] = sec.rect,
    [x, y, X, Y] = G.bounds([i.a, i.b]),
    col = on ? '#098779' : '#a8662c',
    mid = [(x + X) / 2, (y + Y) / 2],
    fall = { top: [0, 1], bottom: [0, -1], left: [1, 0], right: [-1, 0] }[i.high || 'top'],
    label = sec.kind + (sec.kind === 'Laje' ? '' : ' · ' + sec.slope + '%');
  let svg = `<g data-id="${i.id}" pointer-events="none">`;
  svg += `<rect x="${a}" y="${b}" width="${A - a}" height="${B - b}" fill="${col}" fill-opacity="${on ? 0.16 : 0.07}" stroke="${col}" stroke-width=".02" stroke-dasharray=".14 .08"/>`;
  if (A - a > X - x + 0.001)
    svg += `<rect x="${x}" y="${y}" width="${X - x}" height="${Y - y}" fill="none" stroke="${col}" stroke-width=".01" stroke-opacity=".55"/>`;
  for (const [p, q] of sec.ridgeLines) svg += line(p, q, col, 0.045);
  for (const [p, q] of sec.hipLines) svg += line(p, q, col, 0.025, 'stroke-dasharray=".1 .06"');
  if (sec.kind === 'Uma água') {
    const t = [mid[0] + fall[0] * 0.55, mid[1] + fall[1] * 0.55],
      n = [-fall[1], fall[0]];
    svg += line([mid[0] - fall[0] * 0.55, mid[1] - fall[1] * 0.55], t, col, 0.035);
    svg += `<path d="M${t} l${-fall[0] * 0.16 + n[0] * 0.1} ${-fall[1] * 0.16 + n[1] * 0.1} l${-n[0] * 0.2} ${-n[1] * 0.2}z" fill="${col}"/>`;
  }
  svg += text([mid[0], b - 0.1], label + ' · ' + fmt(sec.net) + ' m²', 0.17, col);
  svg += `<rect x="${a}" y="${b}" width="${A - a}" height="${B - b}" fill="none" stroke="transparent" stroke-width=".2" pointer-events="stroke"/></g>`;
  return svg;
}
export function render(p, m, sel = [], opt = {}) {
  const active = (id) => sel.includes(id),
    accent = '#098779',
    s = opt.progress,
    ref = p.ref;
  let svg = '';
  if (ref && !ref.hidden)
    svg += `<image data-id="ref" pointer-events="${ref.lock ? 'none' : 'auto'}" href="${ref.src}" transform="translate(${ref.a}) rotate(${Number(ref.rotation)})" width="${ref.width}" height="${ref.height}" opacity="${ref.opacity}"/>`;
  if (!s || s.get('fundfloor'))
    m.rooms.forEach((r, i) => {
      const id = 'room:' + i;
      svg += `<g data-id="${id}"><path d="${path(r.poly)}" fill="${active(id) ? '#9ee0d8' : '#e4efef'}" fill-opacity="${ref?.hidden === false ? 0.32 : 0.84}" fill-rule="evenodd"/><g transform="translate(${r.a})">${text([0, -0.045], r.label?.name || 'Ambiente ' + (i + 1), 0.17)}${text([0, 0.18], fmt(r.area) + ' m²', 0.14, '#54747c')}</g></g>`;
    });
  for (const stair of m.landings || []) {
    const [a,b,c,d] = G.bounds([stair.a, stair.b]);
    svg += `<g pointer-events="none" class="pl-landing"><rect x="${a}" y="${b}" width="${c-a}" height="${d-b}" stroke="#17776b" stroke-width=".03" stroke-dasharray=".08 .04" fill="#c6efe9" fill-opacity=".7"/>${text([(a+c)/2,(b+d)/2], 'Desce', .14, '#10574d')}</g>`;
  }
  const auto = m.pieces.filter((e) => e.item?.kind === 'Pilar' && !p.items.includes(e.item)).map((e) => e.item);
  const sections = new Map((m.roof?.sections || []).map((x) => [x.id, x]));
  for (const i of [...p.items, ...auto]) {
    if (i.kind === 'Telhado') {
      if (!s && !opt.hideRoof && sections.has(i.id)) svg += roofSvg(i, sections.get(i.id), active(i.id));
      continue;
    }
    if (s && !s.get(i.id)) continue;
    const [x, y, X, Y] = G.bounds([i.a, i.b]);
    svg += `<g data-id="${i.id}" stroke="${active(i.id) ? accent : '#617780'}" opacity="${s?.get(i.id) < 0 ? 0.22 : 1}" stroke-width=".025" fill="${i.kind === 'Pilar' ? '#788b90' : '#ede5d8'}">`;
    if (i.kind === 'Texto') svg += text(i.a, i.name, 0.18, active(i.id) ? accent : '#39454a');
    else if (i.kind === 'Cota') svg += line(i.a, i.b, 'transparent', 0.14) + dimension(i, 0);
    else {
      svg += `<rect x="${x}" y="${y}" width="${X - x}" height="${Y - y}"/>`;
      if (i.kind === 'Escada')
        for (let j = 1; j < 10; j++) svg += line([x, y + ((Y - y) * j) / 10], [X, y + ((Y - y) * j) / 10], '#647477', 0.012);
      if (i.kind === 'Varanda') svg += text([(x + X) / 2, (y + Y) / 2], 'Varanda');
    }
    svg += '</g>';
  }
  for (const w of p.walls) {
    const chosen = active(w.id),
      color = chosen ? accent : w.color || '#374853';
    if (!s) svg += line(w.a, w.b, color, w.t, `stroke-linecap="square" data-id="${w.id}"`);
    if (s) {
      const base = s.get('base:' + w.id);
      if (base)
        svg += line(
          w.a,
          G.at(w, G.len(w) * (base < 0 ? 1 : base)),
          '#a28e70',
          w.t * 1.55,
          `opacity="${base < 0 ? 0.18 : 1}" data-id="${w.id}"`,
        );
      const parts = m.pieces.filter((e) => e.wall === w && e.parts && s.get(e.id)).sort((a, b) => s.get(a.id) - s.get(b.id));
      for (const piece of parts)
        for (const [a, , b] of piece.parts) {
          const v = s.get(piece.id);
          svg += line(
            G.at(w, a),
            G.at(w, b),
            active(piece.id) ? '#d79426' : v > 0 ? accent : '#c0c9cc',
            w.t,
            `data-id="${piece.id}"`,
          );
        }
    }
    if (!opt.mini && !s) {
      const id = opt.ids ? 'P' + String(p.walls.indexOf(w) + 1).padStart(2, '0') + ' · ' : '';
      svg += dimension(w, -w.t / 2 - 0.19, id);
    }
    if (chosen)
      for (const k of ['a', 'b'])
        svg += `<circle data-id="${w.id}" data-end="${k}" cx="${w[k][0]}" cy="${w[k][1]}" r=".087" fill="white" stroke="${accent}" stroke-width=".03"/>`;
  }
  if (!s)
    for (const g of p.gaps) {
      const w = p.walls.find((w) => w.id === g.wall),
        a = G.at(w, g.d),
        d = g.width;
      svg += `<g data-id="${g.id}" transform="translate(${a}) rotate(${(G.angle(w) * 180) / Math.PI})" fill="none" stroke="${active(g.id) ? accent : '#506971'}" stroke-width=".022"><rect y="${-w.t / 2}" width="${d}" height="${w.t}" fill="#fff"/>`;
      if (g.kind === 'Porta')
        svg += `<path transform="${g.reverse ? 'translate(' + d + ' 0) scale(-1 1)' : ''}" d="M0 0V${-d}A${d} ${d} 0 0 1 ${d} 0"/>`;
      if (g.kind === 'Janela') svg += `<path d="M0 -.023H${d}M0 .023H${d}"/>`;
      svg += '</g>';
    }
  if (s)
    for (const e of m.pieces)
      if (e.path && s.get(e.id)) {
        const value = s.get(e.id);
        svg += `<polygon data-id="${e.id}" points="${e.path.map((p) => p.slice(0, 2)).join(' ')}" fill="#536879" fill-opacity="${value < 0 ? 0.1 : value * 0.52}"/>`;
      }
  if (!opt.mini && !s && m.outer.length) {
    const [x, y, X, Y] = G.bounds(m.outer.flat(2));
    svg +=
      '<g class="pl-overall">' + dimension({ a: [x, y], b: [X, y] }, -0.68) + dimension({ a: [X, y], b: [X, Y] }, -0.68) + '</g>';
  }
  return svg;
}
export function sheet(p, m, title, mini = false) {
  const [x, y, X, Y] = m.bounds,
    w = Math.max(3, X - x + 1.6),
    h = Y - y + 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${mini ? 190 : 3600}" height="${mini ? 100 : Math.round((3600 * h) / w)}" viewBox="${x - 0.8} ${y - 1.2} ${w} ${h}"><rect x="${x - 0.8}" y="${y - 1.2}" width="${w}" height="${h}" fill="white"/>${mini ? '' : text([(X + x) / 2, y - 0.8], title, Math.min(0.22, w / (title.length * 0.65)))}${render({ ...p, ref: null }, m, [], { mini })}</svg>`;
}
