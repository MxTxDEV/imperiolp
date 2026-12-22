'use strict';
// PDF do lançamento de despesas (A4 em pé), para conferir, assinar e arquivar em papel. Só desenha o que veio do lançamento:
// campo vazio não aparece, o líquido vem calculado de despesas.js e a situação das parcelas vem das baixas.
const fs = require('fs');
const path = require('path');
const { Pdf, quebrar } = require('./pdf');
const { COR, brl, qtdFmt, dataBr, cnpjCpf, fone, extenso } = require('./venda-material-pdf');
const MARCA = path.join(__dirname, '..', '..', 'public', 'img', 'marca.png');

/**
 * @param d   { id, status, favorecido:{nome,documento,telefone}, tipo, descricao, data, categoria, centro, obra, historico, criadoPor, criadoEm,
 *              valorC, descontoC, creditoC, liquidoC, itens:[{nome,un,qtd,unitarioC,totalC}], parcelas:[{vencimento,valorC,forma,obs,situacao,pagoEm}], anexos:[nome] }
 * @param ctx { geradoPor, agora, empresa: linha de fiscalConfig (emitente) ou null }
 */
function gerar(d, ctx = {}) {
  const agora = ctx.agora || new Date(), e = ctx.empresa || {}, fav = d.favorecido.nome || 'Favorecido não informado';
  const pdf = new Pdf({ largura: 595.28, altura: 841.89, titulo: 'Lançamento de despesa: ' + (d.descricao || fav), autor: ctx.geradoPor || 'Império ERP', assunto: 'Lançamento de despesas' });
  let logo = null; try { logo = pdf.png(fs.readFileSync(MARCA)); } catch (_) { /* sem a marca, o cabeçalho sai só com o texto */ }
  const W = pdf.W, H = pdf.H, M = 32, CW = W - 2 * M, PE = 40;
  const empresa = [e.emitRazao || e.emitFantasia, e.emitDocumento ? 'CNPJ ' + cnpjCpf(e.emitDocumento) : ''].filter(Boolean).join('  ·  ');
  let pg, y;
  const novaPagina = () => {
    pg = pdf.pagina();
    pg.rect(0, 0, W, 78, { fill: COR.navy }); pg.rect(0, 78, W, 2.5, { fill: COR.ouro });
    if (logo) pg.imagem(logo, M, 16, 60, 42);
    pg.text('IMPÉRIO', M + 72, 36, { size: 17, bold: true, cor: COR.branco });
    pg.text(empresa || 'Negócios Imobiliários', M + 72, 51, { size: 8.5, cor: COR.cinza, max: 270 });
    pg.text('LANÇAMENTO DE DESPESA', W - M, 34, { size: 11.5, bold: true, cor: COR.ouro, align: 'right' });
    pg.text('Impresso em ' + agora.toLocaleDateString('pt-BR') + ' às ' + agora.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }), W - M, 50, { size: 7.5, cor: COR.cinza, align: 'right' });
    y = 96;
  };
  const precisa = h => { if (y + h <= H - PE - 6) return false; novaPagina(); return true; };
  const secao = (t, min = 44) => { precisa(min); pg.text(t.toUpperCase(), M, y + 8, { size: 8, bold: true, cor: COR.ouroEsc }); pg.line(M, y + 13, W - M, y + 13, { cor: COR.ouroBorda, lw: 0.8 }); y += 22; };
  // colunas: [título, largura, alinhamento]; linhas: textos (a coluna `larga` quebra em quantas linhas precisar)
  const tabela = (cols, linhas, larga) => {
    const x = cols.map((_, i) => M + cols.slice(0, i).reduce((s, c) => s + c[1], 0));
    const por = (t, i, yy, o) => pg.text(t, cols[i][2] === 'right' ? x[i] + cols[i][1] - 7 : x[i] + 7, yy, { size: 8.6, align: cols[i][2], max: cols[i][1] - 12, ...o });
    const cab = () => { pg.rect(M, y, CW, 20, { fill: COR.cab, raio: 3 }); cols.forEach((c, i) => por(c[0], i, y + 13.5, { size: 7.8, bold: true, cor: COR.branco })); y += 20; };
    precisa(46); cab();
    linhas.forEach((l, n) => {
      const txt = quebrar(l[larga] || '—', cols[larga][1] - 14, 8.6, false), h = Math.max(20, txt.length * 11 + 9);
      if (precisa(h)) cab();
      if (n % 2) pg.rect(M, y, CW, h, { fill: COR.zebra });
      l.forEach((t, i) => (i === larga ? txt.forEach((s, k) => por(s, i, y + 13.5 + k * 11, { max: undefined })) : por(t || '—', i, y + 13.5, { cor: t === 'Paga' ? COR.verde : COR.txt })));
      pg.line(M, y + h, W - M, y + h, { cor: COR.linha, lw: 0.4 }); y += h;
    });
    y += 12;
  };
  novaPagina();

  // favorecido, descrição e situação
  const desc = quebrar(d.descricao || 'Sem descrição', CW - 28, 10, false), h1 = 60 + desc.length * 13;
  pg.rect(M, y, CW, h1, { fill: COR.branco, stroke: COR.linha, raio: 6 }); pg.rect(M, y + 6, 3, h1 - 12, { fill: COR.ouro });
  pg.text('FAVORECIDO', M + 14, y + 16, { size: 7, bold: true, cor: COR.mut });
  pg.text(d.status, W - M - 12, y + 16, { size: 8.5, bold: true, cor: COR.ouroEsc, align: 'right' });
  pg.text(fav, M + 14, y + 32, { size: 12.5, bold: true, max: CW - 28 });
  pg.text([d.favorecido.documento ? 'CPF / CNPJ ' + cnpjCpf(d.favorecido.documento) : '', d.favorecido.telefone ? fone(d.favorecido.telefone) : ''].filter(Boolean).join('  ·  '), M + 14, y + 45, { size: 8.5, cor: COR.mut, max: CW - 28 });
  desc.forEach((l, k) => pg.text(l, M + 14, y + 62 + k * 13, { size: 10 }));
  y += h1 + 10;

  // dados do lançamento, em duas colunas
  const dados = [['Data da despesa', dataBr(d.data)], ['Tipo de despesa', d.tipo], ['Categoria', d.categoria], ['Centro de custo', d.centro], ['Obra relacionada', d.obra], ['Destinação do gasto', d.destino], ['Lançado por', [d.criadoPor, d.criadoEm ? 'em ' + dataBr(d.criadoEm.slice(0, 10)) : ''].filter(Boolean).join(' ')]].filter(x => x[1]);
  const meia = CW / 2, linhasD = [];
  for (let i = 0; i < dados.length; i += 2) linhasD.push(dados.slice(i, i + 2).map(([r, t]) => [r, quebrar(t, meia - 16, 9.2, false)]));
  for (const par of linhasD) {
    const h = 17 + Math.max(...par.map(c => c[1].length)) * 11.5;
    precisa(h);
    par.forEach(([r, t], i) => { pg.text(r.toUpperCase(), M + i * meia, y + 7, { size: 6.8, bold: true, cor: COR.mut }); t.forEach((l, k) => pg.text(l, M + i * meia, y + 19 + k * 11.5, { size: 9.2 })); });
    y += h;
  }
  y += 8;

  if (d.itens.length) {
    secao('Itens', 80);
    tabela([['Produto ou serviço', CW - 290], ['Un.', 40], ['Qtd.', 60, 'right'], ['Unitário', 90, 'right'], ['Total', 100, 'right']],
      d.itens.map(i => [i.nome, i.un, qtdFmt(i.qtd), brl(i.unitarioC), brl(i.totalC)]), 0);
  }

  // resumo financeiro
  const ext = d.liquidoC > 0 ? quebrar(extenso(d.liquidoC), CW - 250, 8.8, false) : [];
  secao('Resumo financeiro', 116);
  const linhasR = [['Valor total original', brl(d.valorC)], ['Desconto', (d.descontoC ? '- ' : '') + brl(d.descontoC)], ['Crédito / Abatimento', (d.creditoC ? '- ' : '') + brl(d.creditoC)]], xR = W - M - 230;
  linhasR.forEach(([r, v], i) => { pg.text(r, xR, y + 8 + i * 17, { size: 9, cor: COR.mut }); pg.text(v, W - M - 10, y + 8 + i * 17, { size: 9.4, align: 'right' }); });
  if (ext.length) { pg.text('LÍQUIDO POR EXTENSO', M, y + 7, { size: 6.8, bold: true, cor: COR.mut }); ext.forEach((l, k) => pg.text(k ? l : l.charAt(0).toUpperCase() + l.slice(1), M, y + 20 + k * 11.5, { size: 8.8 })); }
  y += 56;
  pg.rect(xR - 8, y, 238, 28, { fill: COR.ouroClaro, stroke: COR.ouroBorda, raio: 5 });
  pg.text('Valor líquido a pagar', xR, y + 18, { size: 9.5, bold: true, cor: COR.ouroEsc }); pg.text(brl(d.liquidoC), W - M - 10, y + 18.5, { size: 12.5, bold: true, cor: COR.ouroEsc, align: 'right' });
  y += 42;

  if (d.parcelas.length) {
    secao('Pagamento', 80);
    tabela([['Nº', 34], ['Vencimento', 68], ['Valor', 82, 'right'], ['Forma de pagamento', 134], ['Observação', CW - 414], ['Situação', 96]],
      d.parcelas.map((p, i) => [`${i + 1}/${d.parcelas.length}`, dataBr(p.vencimento), brl(p.valorC), p.forma, p.obs, p.situacao]), 4);
  }
  const texto = (t, s) => { secao(t); for (const l of s.split('\n').flatMap(p => (p.trim() ? quebrar(p, CW, 9, false) : ['']))) { precisa(12); pg.text(l, M, y + 7, { size: 9 }); y += 12; } y += 8; };
  if (d.historico) texto('Histórico', d.historico);
  if (d.anexos.length) texto('Anexos no sistema', d.anexos.join('\n'));

  // assinaturas em branco, no pé da última folha
  if (y + 40 > H - PE) novaPagina();
  const ya = H - PE - 18, wA = 230;
  [[M, 'Responsável pelo lançamento'], [W - M - wA, 'Autorização']].forEach(([x, t]) => { pg.line(x, ya, x + wA, ya, { cor: COR.mut, lw: 0.6 }); pg.text(t, x + wA / 2, ya + 11, { size: 8, cor: COR.mut, align: 'center' }); });
  pdf.paginas.forEach((p, i) => {
    p.line(M, H - 26, W - M, H - 26, { cor: COR.linha, lw: 0.6 });
    p.text(`Império ERP${ctx.geradoPor ? ' · impresso por ' + ctx.geradoPor : ''} · Código ${d.id}`, M, H - 14, { size: 7.3, cor: COR.mut, max: CW - 80 });
    p.text(`Página ${i + 1} de ${pdf.paginas.length}`, W - M, H - 14, { size: 7.3, cor: COR.mut, align: 'right' });
  });
  return pdf.buffer();
}
module.exports = { gerar };
