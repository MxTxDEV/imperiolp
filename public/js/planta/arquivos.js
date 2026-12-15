import { sheet } from './desenho.js';
export async function image(file, max) {
  const c = document.createElement('canvas'),
    ctx = c.getContext('2d');
  if (file.type === 'application/pdf') {
    const pdf = await import('/vendor/pdf.min.mjs');
    pdf.GlobalWorkerOptions.workerSrc = '/vendor/pdf.worker.min.mjs';
    const doc = await pdf.getDocument({ data: await file.arrayBuffer(), isEvalSupported: false, useWasm: false }).promise;
    try {
      const page = await doc.getPage(doc.numPages === 1 ? 1 : Number(prompt('Página de 1 a ' + doc.numPages, '1'))),
        v = page.getViewport({ scale: 1 }),
        viewport = page.getViewport({ scale: max / Math.max(v.width, v.height) });
      c.width = viewport.width;
      c.height = viewport.height;
      await page.render({ canvasContext: ctx, viewport }).promise;
    } finally {
      await doc.destroy();
    }
  } else {
    const img = await createImageBitmap(file),
      scale = Math.min(1, max / Math.max(img.width, img.height));
    c.width = img.width * scale;
    c.height = img.height * scale;
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img, 0, 0, c.width, c.height);
    img.close();
  }
  let quality = 0.88,
    src;
  do {
    src = c.toDataURL('image/jpeg', quality);
    quality -= 0.1;
  } while (src.length > 2600000 && quality > 0.2);
  if (src.length > 3000000) throw Error('Reduza a imagem.');
  return { src, width: c.width, height: c.height };
}
function download(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}
async function excel(rows) {
  const { zipSync, strToU8 } = await import('/vendor/browser.js');
  const base = 'http://schemas.openxmlformats.org/',
    rel = base + 'officeDocument/2006/relationships',
    ns = base + 'spreadsheetml/2006/main',
    types = 'application/vnd.openxmlformats-officedocument.spreadsheetml.';
  const relation = (type, target) =>
    `<Relationships xmlns="${base}package/2006/relationships"><Relationship Id="rId1" Type="${rel}/${type}" Target="${target}"/></Relationships>`;
  const files = {
    '[Content_Types].xml': `<Types xmlns="${base}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/xl/workbook.xml" ContentType="${types}sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${types}worksheet+xml"/></Types>`,
    '_rels/.rels': relation('officeDocument', 'xl/workbook.xml'),
    'xl/workbook.xml': `<workbook xmlns="${ns}" xmlns:r="${rel}"><sheets><sheet name="Estimativas" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': relation('worksheet', 'worksheets/sheet1.xml'),
    'xl/worksheets/sheet1.xml': `<worksheet xmlns="${ns}"><cols><col min="1" max="2" width="45" customWidth="1"/></cols><sheetData>${rows.map((r) => '<row>' + r.map((t) => '<c t="inlineStr"><is><t>' + APP.esc(t) + '</t></is></c>').join('') + '</row>').join('')}</sheetData></worksheet>`,
  };
  download(new Blob([zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(v)])))]), 'estimativas.xlsx');
}
export async function output(kind, p, m, title, rows, memory, canvas) {
  if (kind === 'JSON') return download(new Blob([JSON.stringify(p)]), 'planta.json');
  if (kind === 'Excel') return excel([[title, 'Estimativas'], ...rows]);
  const svg = sheet(p, m, title),
    blob = new Blob([svg], { type: 'image/svg+xml' });
  if (kind === 'SVG') return download(blob, 'planta.svg');
  if (kind === 'PNG') {
    const img = new Image();
    img.src = URL.createObjectURL(blob);
    try {
      await img.decode();
      canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      if (canvas.width * canvas.height > 50000000) throw Error('Proporção extrema. Exporte em SVG.');
      canvas.getContext('2d').drawImage(img, 0, 0);
    } finally {
      URL.revokeObjectURL(img.src);
    }
  }
  if (kind.endsWith('PNG')) {
    if (!canvas) throw Error('Maquete indisponível.');
    return canvas.toBlob((b) => download(b, kind + '.png'));
  }
  const win = window.open('', '_blank');
  if (!win) throw Error('Permita a abertura da janela de impressão.');
  win.document.body.innerHTML =
    '<style>body{font:14px Arial;color:#223847}svg{width:100%;height:85vh}td{padding:6px;border-bottom:1px solid #ddd}table{width:100%}</style>' +
    (kind === 'Planta PDF'
      ? svg + 'Cotas em metros · Sem escala fixa'
      : `<h2>${APP.esc(title)}</h2><h3>Estimativas de materiais</h3><table>${rows.map(([a, b]) => '<tr><td>' + APP.esc(a) + '</td><td>' + APP.esc(b) + '</td></tr>').join('')}</table><p>${APP.esc(memory)}</p>`);
  win.print();
}
