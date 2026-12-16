'use strict';
// Gerador de PDF mínimo, sem dependências: páginas, retângulos (com cantos arredondados), linhas, texto (Helvetica e Helvetica-Bold, WinAnsi — acentos do
// português funcionam) e imagens PNG com transparência. A origem do desenho é o canto SUPERIOR esquerdo (y cresce para baixo), em pontos (1/72").
// O texto é medido com as métricas oficiais da Helvetica (AFM), então alinhamento à direita, quebra de linha e reticências ficam exatos.
const zlib = require('zlib');

// largura de cada caractere de 32 a 126 (milésimos de em)
const W_REG = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584];
const W_BLD = [278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611, 975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556, 333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584];
const EXTRA = { '²': 333, '³': 333, '¹': 333, '½': 834, '¼': 834, '¾': 834, 'µ': 556, '–': 556, '—': 1000, '•': 350, '…': 1000, '€': 556, '×': 584, 'ª': 370, 'º': 365, '°': 400, '·': 278, '’': 222, '‘': 222, '“': 333, '”': 333, ' ': 278 };

// caracteres fora do Latin-1 que existem no WinAnsi (cp1252)
const CP1252 = { '€': 0x80, '…': 0x85, '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94, '•': 0x95, '–': 0x96, '—': 0x97 };
const byteDe = ch => { const c = ch.codePointAt(0); if (CP1252[ch]) return CP1252[ch]; if (c < 256) return c; return 0x3f; };

function largura(str, size, bold) {
  const tab = bold ? W_BLD : W_REG; let w = 0;
  for (const ch of String(str)) {
    const c = ch.codePointAt(0);
    if (c >= 32 && c <= 126) w += tab[c - 32];
    else if (EXTRA[ch]) w += EXTRA[ch];
    else { const base = ch.normalize('NFD')[0], bc = base.codePointAt(0); w += bc >= 32 && bc <= 126 ? tab[bc - 32] : 556; }   // letra acentuada = largura da letra base
  }
  return w * size / 1000;
}
/** Corta o texto com reticências para caber em `max` pontos. */
function cortar(str, max, size, bold) {
  str = String(str); if (largura(str, size, bold) <= max) return str;
  let s = str; while (s.length > 1 && largura(s + '...', size, bold) > max) s = s.slice(0, -1); return s.trimEnd() + '...';
}
/** Quebra em linhas que cabem em `max` pontos (por palavras; palavra gigante é cortada). */
function quebrar(str, max, size, bold, maxLinhas) {
  const linhas = []; let atual = '';
  for (const palavra of String(str).replace(/\s+/g, ' ').trim().split(' ')) {
    const t = atual ? atual + ' ' + palavra : palavra;
    if (largura(t, size, bold) <= max) { atual = t; continue; }
    if (atual) linhas.push(atual);
    atual = largura(palavra, size, bold) <= max ? palavra : cortar(palavra, max, size, bold);
  }
  if (atual) linhas.push(atual);
  if (maxLinhas && linhas.length > maxLinhas) { const r = linhas.slice(0, maxLinhas); r[maxLinhas - 1] = cortar(r[maxLinhas - 1] + ' ' + linhas.slice(maxLinhas).join(' '), max, size, bold); return r; }
  return linhas;
}

const f = n => (Math.round(n * 100) / 100).toString();
const cor = c => { const h = String(c).replace('#', ''); return [0, 2, 4].map(i => f(parseInt(h.slice(i, i + 2), 16) / 255)).join(' '); };
function literal(str) {
  let out = '(';
  for (const ch of String(str)) { const b = byteDe(ch); if (b === 0x28 || b === 0x29 || b === 0x5c) out += '\\' + String.fromCharCode(b); else if (b < 32 || b > 126) out += '\\' + b.toString(8).padStart(3, '0'); else out += String.fromCharCode(b); }
  return out + ')';
}
const utf16hex = s => '<FEFF' + Buffer.from(String(s), 'utf16le').swap16().toString('hex').toUpperCase() + '>';

/** PNG 8 bits (RGB ou RGBA, sem entrelaçamento) → { w, h, rgb, alpha } crus. */
/** Lê só o cabeçalho do JPEG (marcador SOF): largura, altura e componentes. Aceita tons de cinza e RGB (CMYK não). */
function lerJpeg(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) throw new Error('JPEG inválido');
  let i = 2;
  while (i + 9 < buf.length) {
    if (buf[i] !== 0xff) { i++; continue; }
    const m = buf[i + 1], len = buf.readUInt16BE(i + 2);
    if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) {
      const h = buf.readUInt16BE(i + 5), w = buf.readUInt16BE(i + 7), comps = buf[i + 9];
      if (!w || !h || ![1, 3].includes(comps)) throw new Error('JPEG não suportado');
      return { w, h, comps, jpeg: buf };
    }
    i += 2 + len;
  }
  throw new Error('JPEG sem cabeçalho de imagem');
}
function lerPng(buf) {
  if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error('PNG inválido');
  let p = 8, w = 0, h = 0, tipo = 0, prof = 0, entrelaca = 0; const idat = [];
  while (p < buf.length) { const len = buf.readUInt32BE(p), t = buf.toString('latin1', p + 4, p + 8), d = buf.subarray(p + 8, p + 8 + len); if (t === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); prof = d[8]; tipo = d[9]; entrelaca = d[12]; } else if (t === 'IDAT') idat.push(d); else if (t === 'IEND') break; p += 12 + len; }
  if (prof !== 8 || ![2, 6].includes(tipo) || entrelaca) throw new Error('PNG não suportado (use RGB/RGBA de 8 bits sem entrelaçamento)');
  const bpp = tipo === 6 ? 4 : 3, raw = zlib.inflateSync(Buffer.concat(idat)), stride = w * bpp, img = Buffer.alloc(h * stride);
  for (let y = 0; y < h; y++) {
    const ft = raw[y * (stride + 1)], lin = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)), at = y * stride, ant = at - stride;
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? img[at + x - bpp] : 0, b = y > 0 ? img[ant + x] : 0, c = x >= bpp && y > 0 ? img[ant + x - bpp] : 0; let v = lin[x];
      if (ft === 1) v += a; else if (ft === 2) v += b; else if (ft === 3) v += (a + b) >> 1; else if (ft === 4) { const pa = Math.abs(b - c), pb = Math.abs(a - c), pc = Math.abs(a + b - 2 * c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      img[at + x] = v & 255;
    }
  }
  const rgb = Buffer.alloc(w * h * 3), alpha = tipo === 6 ? Buffer.alloc(w * h) : null;
  for (let i = 0; i < w * h; i++) { rgb[i * 3] = img[i * bpp]; rgb[i * 3 + 1] = img[i * bpp + 1]; rgb[i * 3 + 2] = img[i * bpp + 2]; if (alpha) alpha[i] = img[i * 4 + 3]; }
  return { w, h, rgb, alpha };
}

class Pagina {
  constructor(pdf) { this.pdf = pdf; this.ops = []; this.W = pdf.W; this.H = pdf.H; }
  y(y) { return this.H - y; }
  rect(x, y, w, h, o = {}) {
    const r = Math.min(o.raio || 0, w / 2, h / 2), Y = this.y(y + h);
    if (o.fill) this.ops.push(`${cor(o.fill)} rg`); if (o.stroke) this.ops.push(`${cor(o.stroke)} RG ${f(o.lw || 0.75)} w`);
    if (r > 0) { const k = r * 0.5523; this.ops.push(`${f(x + r)} ${f(Y)} m ${f(x + w - r)} ${f(Y)} l ${f(x + w - r + k)} ${f(Y)} ${f(x + w)} ${f(Y + r - k)} ${f(x + w)} ${f(Y + r)} c ${f(x + w)} ${f(Y + h - r)} l ${f(x + w)} ${f(Y + h - r + k)} ${f(x + w - r + k)} ${f(Y + h)} ${f(x + w - r)} ${f(Y + h)} c ${f(x + r)} ${f(Y + h)} l ${f(x + r - k)} ${f(Y + h)} ${f(x)} ${f(Y + h - r + k)} ${f(x)} ${f(Y + h - r)} c ${f(x)} ${f(Y + r)} l ${f(x)} ${f(Y + r - k)} ${f(x + r - k)} ${f(Y)} ${f(x + r)} ${f(Y)} c h`); }
    else this.ops.push(`${f(x)} ${f(Y)} ${f(w)} ${f(h)} re`);
    this.ops.push(o.fill && o.stroke ? 'B' : o.fill ? 'f' : 'S');
  }
  line(x1, y1, x2, y2, o = {}) { this.ops.push(`${cor(o.cor || '#cccccc')} RG ${f(o.lw || 0.5)} w ${o.tracejado ? '[3 2] 0 d' : '[] 0 d'} ${f(x1)} ${f(this.y(y1))} m ${f(x2)} ${f(this.y(y2))} l S`); }
  /** y = linha de base do texto. align: 'left' | 'right' | 'center' (em relação a x; com `w`, dentro da caixa x..x+w). */
  text(str, x, y, o = {}) {
    const size = o.size || 9, bold = !!o.bold; str = String(str); if (o.max) str = cortar(str, o.max, size, bold);
    let px = x; const wd = largura(str, size, bold);
    if (o.align === 'right') px = x - wd; else if (o.align === 'center') px = x - wd / 2;
    this.ops.push(`BT ${cor(o.cor || '#1d2433')} rg /${bold ? 'F2' : 'F1'} ${f(size)} Tf ${f(px)} ${f(this.y(y))} Td ${literal(str)} Tj ET`); return wd;
  }
  imagem(nome, x, y, w, h) { this.ops.push(`q ${f(w)} 0 0 ${f(h)} ${f(x)} ${f(this.y(y + h))} cm /${nome} Do Q`); }
}

class Pdf {
  constructor({ largura: W = 841.89, altura: H = 595.28, titulo = '', autor = '', assunto = '' } = {}) { this.W = W; this.H = H; this.paginas = []; this.imagens = []; this.meta = { titulo, autor, assunto }; }
  pagina() { const p = new Pagina(this); this.paginas.push(p); return p; }
  /** Registra um PNG e devolve o nome para `pagina.imagem(nome, ...)`. */
  png(buf) { const im = lerPng(buf), nome = 'Im' + (this.imagens.length + 1); this.imagens.push(Object.assign({ nome }, im)); return nome; }
  /** Registra um JPEG (vai direto para o PDF com /DCTDecode, sem reprocessar) e devolve o nome; `{w, h}` ficam em pdf.tamanho(nome). */
  jpeg(buf) { const im = lerJpeg(buf), nome = 'Im' + (this.imagens.length + 1); this.imagens.push(Object.assign({ nome }, im)); return nome; }
  tamanho(nome) { const im = this.imagens.find(i => i.nome === nome); return im ? { w: im.w, h: im.h } : null; }
  buffer() {
    const objs = []; const add = c => { objs.push(c); return objs.length; };
    const cat = add(null), pages = add(null), f1 = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'), f2 = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
    const imgRefs = {};
    for (const im of this.imagens) {
      let sm = null;
      if (im.alpha) sm = add({ dict: `<< /Type /XObject /Subtype /Image /Width ${im.w} /Height ${im.h} /ColorSpace /DeviceGray /BitsPerComponent 8 /Filter /FlateDecode`, data: zlib.deflateSync(im.alpha) });
      if (im.jpeg) { imgRefs[im.nome] = add({ dict: `<< /Type /XObject /Subtype /Image /Width ${im.w} /Height ${im.h} /ColorSpace /${im.comps === 1 ? 'DeviceGray' : 'DeviceRGB'} /BitsPerComponent 8 /Filter /DCTDecode`, data: im.jpeg }); continue; }
      imgRefs[im.nome] = add({ dict: `<< /Type /XObject /Subtype /Image /Width ${im.w} /Height ${im.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 ${sm ? `/SMask ${sm} 0 R ` : ''}/Filter /FlateDecode`, data: zlib.deflateSync(im.rgb) });
    }
    const xobj = Object.entries(imgRefs).map(([n, r]) => `/${n} ${r} 0 R`).join(' ');
    const kids = [];
    for (const p of this.paginas) {
      const cont = add({ dict: '<<', data: Buffer.from(p.ops.join('\n'), 'latin1'), cru: true });
      kids.push(add(`<< /Type /Page /Parent ${pages} 0 R /MediaBox [0 0 ${f(this.W)} ${f(this.H)}] /Resources << /Font << /F1 ${f1} 0 R /F2 ${f2} 0 R >>${xobj ? ` /XObject << ${xobj} >>` : ''} >> /Contents ${cont} 0 R >>`));
    }
    objs[pages - 1] = `<< /Type /Pages /Kids [${kids.map(k => k + ' 0 R').join(' ')}] /Count ${kids.length} >>`;
    objs[cat - 1] = `<< /Type /Catalog /Pages ${pages} 0 R /Lang (pt-BR) >>`;
    const d = new Date(), pad = n => String(n).padStart(2, '0'), data = `D:${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;
    const info = add(`<< /Title ${utf16hex(this.meta.titulo)} /Author ${utf16hex(this.meta.autor)} /Subject ${utf16hex(this.meta.assunto)} /Producer (Imperio ERP) /CreationDate (${data}) >>`);
    const partes = [Buffer.from('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n', 'latin1')], off = []; let pos = partes[0].length;
    objs.forEach((o, i) => {
      off.push(pos); let b;
      if (typeof o === 'string') b = Buffer.from(`${i + 1} 0 obj\n${o}\nendobj\n`, 'latin1');
      else { const dict = o.cru ? `<< /Length ${o.data.length} >>` : `${o.dict} /Length ${o.data.length} >>`; b = Buffer.concat([Buffer.from(`${i + 1} 0 obj\n${dict}\nstream\n`, 'latin1'), o.data, Buffer.from('\nendstream\nendobj\n', 'latin1')]); }
      partes.push(b); pos += b.length;
    });
    const xref = `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + off.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('') + `trailer\n<< /Size ${objs.length + 1} /Root ${cat} 0 R /Info ${info} 0 R >>\nstartxref\n${pos}\n%%EOF\n`;
    partes.push(Buffer.from(xref, 'latin1')); return Buffer.concat(partes);
  }
}
module.exports = { Pdf, largura, cortar, quebrar };
