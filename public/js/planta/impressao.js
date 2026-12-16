import { render, fmt } from './desenho.js';
const { esc } = APP;
const styles = `
*{box-sizing:border-box;print-color-adjust:exact}
body{margin:0;color:#192e40;font:10pt/1.35 Arial,sans-serif}
header,footer,.metrics{display:flex;justify-content:space-between;align-items:center;gap:5mm}
header{border-top:1.3mm solid #bf903d;border-bottom:.3mm solid #becbd1;padding:4mm 0;margin-bottom:4mm}
header div{min-width:0;overflow-wrap:anywhere}
header aside{text-align:right;flex:none;font-size:9pt}
small,h2{font-size:8pt;letter-spacing:1.3px;color:#516976;text-transform:uppercase;font-weight:bold}
h1{font-size:18pt;line-height:1.1;margin:1mm 0 0}
strong{display:block;font-size:13pt;margin-bottom:1mm}
h2{margin:5mm 0 2mm;break-after:avoid}
.metrics{padding:4mm;background:#edf3f4;border-left:1mm solid #18796f}
.metrics b{display:block;font-size:15pt}
main{display:grid;grid-template-columns:1fr 64mm;gap:6mm;break-inside:avoid}
figure{height:134mm;margin:0;border:.3mm solid #bfcdd2;position:relative}
svg{width:100%;height:122mm;display:block}
.scale{display:flex;gap:3mm;align-items:center;padding:1mm 4mm;font-size:8pt}
.scale i{height:2mm;background:linear-gradient(90deg,#192e40 50%,white 50%);border:.3mm solid #192e40}
table{width:100%;border-collapse:collapse;font-size:9.5pt;table-layout:fixed}
td{border-bottom:.2mm solid #dce4e8;padding:1.35mm 2mm;overflow-wrap:anywhere}
td:last-child{text-align:right;width:36%;font-weight:bold;font-variant-numeric:tabular-nums}
tr{break-inside:avoid}
tr:nth-child(odd){background:#f4f7f8}
main td{font-size:9pt}
main .metrics{display:block}
main .metrics div+div{margin-top:3mm}
main h2:first-child{margin-top:0}
.columns{display:grid;grid-template-columns:1fr 1fr;gap:6mm}
.note{font-size:9pt;line-height:1.5;color:#435968;orphans:3;widows:3}
.warning{border-left:1mm solid #bf903d;padding:2mm 3mm;background:#fff8eb;margin:3mm 0;font-size:9pt}
footer{margin-top:4mm;padding-top:2mm;border-top:.4mm solid #243f50;color:#526976;font-size:8pt;break-inside:avoid}
`;
function table(label, rows) {
  return rows.length
    ? `<h2>${esc(label)}</h2><table><tbody>${rows.map(([name, value]) => `<tr><td>${esc(name)}</td><td>${esc(value)}</td></tr>`).join('')}</tbody></table>`
    : '';
}
function elevacoes(p) {
  const G = window.PlantaMotor;
  const rows = G.elevacoes(p).map(({ w, id, gaps }) => {
    const L = G.len(w),
      k = Math.min(830 / L, 108 / w.h),
      x = (900 - L * k) / 2;
    return `<div style="break-inside:avoid"><h2>${id} · ${fmt(L)} m de comprimento · ${fmt(w.h)} m de altura</h2>
  <svg viewBox="0 0 900 132" style="height:37mm"><rect x="${x}" y="${120 - k * w.h}" width="${k * L}" height="${k * w.h}" fill="#e7eff3" stroke="#32495d"/>
  <text x="${x - 20}" y="120">A</text><text x="${x + L * k + 10}" y="120">B</text>
  ${gaps
    .map(
      ({
        g,
        id,
      }) => `<rect x="${x + g.d * k}" y="${120 - (g.sill + g.h) * k}" width="${k * g.width}" height="${k * g.h}" stroke="#32495d" fill="white"/>
  ${g.width * k > 22 ? `<text text-anchor="middle" font-size="11" x="${x + (g.d + g.width / 2) * k}" y="${124 - (g.sill + g.h / 2) * k}">${id}</text>` : ''}`,
    )
    .join('')}</svg></div>`;
  });
  return rows.length
    ? '<section style="break-before:page"><h1>Elevações das paredes com vãos</h1>' + rows.join('') + '</section>'
    : '';
}
function drawing(doc, p, m) {
  const svg = doc.querySelector('svg');
  // Inclui cotas, arcos, textos e espessuras que ultrapassam os eixos.
  for (const text of svg.querySelectorAll('text')) {
    text.setAttribute('font-size', Number(text.getAttribute('font-size')) * 1.3);
  }
  const box = svg.querySelector('g').getBBox();
  const [x, y, X, Y] = m.bounds;
  const pad = Math.max(0.4, ...p.walls.map((w) => w.t));
  const left = Math.min(x, box.x) - pad,
    top = Math.min(y, box.y) - pad;
  const width = Math.max(X, box.x + box.width) + pad - left,
    height = Math.max(Y, box.y + box.height) + pad - top;
  svg.setAttribute('viewBox', [left, top, width, height].join(' '));
  const pixels = Math.min(svg.clientWidth / width, svg.clientHeight / height);
  const metres = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500, 1000].filter((n) => n * pixels <= 165).pop() || 0.1;
  doc.querySelector('.scale').innerHTML =
    `0 <i style="width:${pixels * metres}px"></i> ${fmt(metres)} m &nbsp; · &nbsp; Cotas em metros`;
}
export function printProject(kind, p, m, rows, memory, info) {
  const plan = kind === 'Planta PDF',
    label = plan ? 'Planta baixa' : 'Estimativa de materiais';
  const win = window.open('', '_blank');
  if (!win) throw Error('Permita a abertura da janela de impressão.');
  const doc = win.document;
  doc.documentElement.lang = 'pt-BR';
  doc.title = info.name + ' - ' + label + ' - ' + info.revision;
  const css = doc.createElement('style');
  css.textContent = styles + `@page{size:A4 ${plan ? 'landscape' : 'portrait'};margin:10mm}body{width:${plan ? 276 : 189}mm}`;
  doc.head.append(css);
  const rooms = m.rooms.map((r, i) => [r.label?.name || 'Ambiente ' + (i + 1), fmt(r.area) + ' m²']);
  const metrics = `<div class="metrics">${[
    ['Construída estimada', rows[0][1] + ' m²'],
    ['Área útil', rows[1][1] + ' m²'],
    ['Ambientes', rooms.length],
  ]
    .map(([k, v]) => `<div><small>${k}</small><b>${v}</b></div>`)
    .join('')}</div>`;
  const date = new Date().toLocaleDateString('pt-BR');
  const start = Object.keys(m.totals).length;
  const quantities = Object.entries(m.totals)
    .slice(8)
    .map(([key, value]) => [
      { Inteiras: 'Placas inteiras', Recortadas: 'Placas recortadas' }[key] || key,
      /\((m²|m)\)/.test(key) ? fmt(value) : value.toLocaleString('pt-BR'),
    ]);
  const warnings = m.warnings
    .map((w) => w.replace('Ative Realçar recortes em Execução e confira a montagem.', 'Confira a montagem.'))
    .map(esc)
    .join(' ');
  doc.body.innerHTML =
    `<header><div><small>${esc(info.company)}</small><h1>${esc(info.name)}</h1></div><aside><strong>${label}</strong>${esc(info.revision)} &nbsp; / &nbsp; ${date}</aside></header>` +
    (plan
      ? `<main><figure><svg xmlns="http://www.w3.org/2000/svg"><g>${render({ ...p, ref: null }, m, [], { ids: true, hideRoof: true })}</g></svg><div class="scale"></div></figure>
 <section>${metrics}${rooms.length <= 10 ? table('Áreas por ambiente', rooms) : '<p>Quadro de áreas na folha seguinte.</p>'}</section></main>
 ${p.items.some((i) => i.kind === 'Telhado') ? '<section style="break-before:page"><h1>Projeção da cobertura</h1><figure><svg xmlns="http://www.w3.org/2000/svg"><g>' + render({ ...p, ref: null }, m) + '</g></svg><div class="scale"></div></figure></section>' : ''}
 ${rooms.length > 10 ? '<section style="break-before:page">' + table('Áreas por ambiente', rooms) + '</section>' : ''}`
      : metrics +
        `<div class="columns"><section>${table('Geometria', rows.slice(2, 8))}</section><section>${table('Quantitativos', quantities)}</section></div>
 ${table('Placas, telhas e estoque', rows.slice(start + rooms.length, -4))}
 ${table('Valores de referência', rows.slice(-4))}
 ${warnings ? '<div class="warning">' + warnings + '</div>' : ''}
 <h2>Memória de cálculo</h2><div class="note">${esc(memory)}</div>${table('Áreas por ambiente', rooms)}`) +
    (plan
      ? '<section style="break-before:page"><h1>Quadro de medidas</h1><p class="note">Coordenadas X e Y em metros. As dimensões externas incluem a espessura das paredes. As cotas dos trechos seguem os eixos. A e B são as extremidades de cada parede.</p>' +
        window.PlantaMotor.medidas(p, m)
          .map(([nome, linhas]) => table(nome, linhas))
          .join('') +
        (warnings ? '<p class="warning">' + warnings + '</p>' : '') +
        '</section>'
      : '') +
    (plan ? elevacoes(p) : '') +
    '<footer><span>Estudo preliminar · Sujeito à validação técnica</span><span>Império ERP</span></footer>';
  if (plan) for (const fig of doc.querySelectorAll('figure')) drawing(fig, p, m);
  win.focus();
  win.print();
}
