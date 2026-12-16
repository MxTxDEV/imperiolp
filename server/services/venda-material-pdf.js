'use strict';
// PDF da venda de material (orçamento para o cliente ou pedido de venda confirmado), A4 em pé: cabeçalho da marca, cliente, itens, totais,
// condições e, na venda confirmada, as parcelas a receber. Custo e margem NUNCA vão para o PDF (é documento do cliente).
// Os valores vêm prontos de vendas-material.carregar (conta de public/js/venda-calc.js): este arquivo só desenha.
const fs = require('fs');
const path = require('path');
const { Pdf, quebrar } = require('./pdf');

const COR = { navy: '#0a0e17', ouro: '#d4a84b', ouroEsc: '#8a5d0b', ouroClaro: '#fbf5e3', ouroBorda: '#e6d29a', txt: '#1d2433', mut: '#6b7385', linha: '#dfe3ea', zebra: '#f6f7fa', cab: '#161f31', verde: '#1f7a55', verm: '#b42332', branco: '#ffffff' };
const brl = c => 'R$ ' + (c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const qtdFmt = n => Number(n).toLocaleString('pt-BR', { maximumFractionDigits: 3 });
const dataBr = s => (s ? s.split('-').reverse().join('/') : '');
const MARCA = path.join(__dirname, '..', '..', 'public', 'img', 'marca.png');

/** @param v retorno de vendas-material.carregar(); @param ctx { geradoPor, agora } */
function gerar(v, ctx = {}) {
  const orc = v.status === 'Orçamento', num = String(v.numero).padStart(4, '0'), agora = ctx.agora || new Date();
  const titulo = orc ? 'ORÇAMENTO' : 'PEDIDO DE VENDA';
  const pdf = new Pdf({ largura: 595.28, altura: 841.89, titulo: `${orc ? 'Orçamento' : 'Venda'} de material nº ${num} — ${v.clienteNome}`, autor: ctx.geradoPor || 'Império ERP', assunto: 'Venda de materiais' });
  let logo = null; try { logo = pdf.png(fs.readFileSync(MARCA)); } catch (_) { logo = null; }
  const W = pdf.W, H = pdf.H, M = 36, CW = W - 2 * M, RODAPE = 44;
  let pg, y;
  const cabecalho = () => {
    pg.rect(0, 0, W, 80, { fill: COR.navy }); pg.rect(0, 80, W, 2.5, { fill: COR.ouro });
    if (logo) pg.imagem(logo, M, 15, 64, 44.8);
    pg.text('IMPÉRIO', M + 76, 38, { size: 17, bold: true, cor: COR.branco }); pg.text('Negócios Imobiliários · Materiais', M + 76, 52, { size: 8.5, cor: '#aeb6c8' });
    pg.text(titulo + (v.status === 'Cancelada' ? ' — CANCELADO' : ''), W - M, 28, { size: 8.5, bold: true, cor: v.status === 'Cancelada' ? '#ff9aa5' : COR.ouro, align: 'right' });
    pg.text('Nº ' + num, W - M, 54, { size: 22, bold: true, cor: COR.branco, align: 'right' });
    pg.text((orc ? 'Emitido em ' : 'Venda em ') + (orc ? agora.toLocaleDateString('pt-BR') : dataBr(v.data)), W - M, 70, { size: 8, cor: '#aeb6c8', align: 'right' });
    y = 102;
  };
  const novaPagina = cont => { pg = pdf.pagina(); cabecalho(); if (cont) { pg.text(`${orc ? 'Orçamento' : 'Venda'} nº ${num} (continuação)`, M, y + 4, { size: 10, bold: true }); y += 18; } };
  const precisa = h => { if (y + h > H - RODAPE) { novaPagina(true); return true; } return false; };
  const secao = (t, min = 40) => { precisa(min); pg.text(t.toUpperCase(), M, y + 8, { size: 8, bold: true, cor: COR.ouroEsc }); pg.line(M, y + 13, W - M, y + 13, { cor: COR.ouroBorda, lw: 0.8 }); y += 22; };

  novaPagina(false);
  // ---- cliente e dados ----
  const hCli = 58;
  pg.rect(M, y, CW * 0.6 - 6, hCli, { fill: COR.zebra, stroke: COR.linha, raio: 6 });
  pg.text('CLIENTE', M + 12, y + 15, { size: 7.5, bold: true, cor: COR.mut });
  pg.text(v.clienteNome, M + 12, y + 31, { size: 12, bold: true, max: CW * 0.6 - 30 });
  if (v.clienteContato) pg.text(v.clienteContato, M + 12, y + 46, { size: 8.5, cor: COR.mut, max: CW * 0.6 - 30 });
  const x2 = M + CW * 0.6 + 6, w2 = CW * 0.4 - 6;
  pg.rect(x2, y, w2, hCli, { fill: COR.ouroClaro, stroke: COR.ouroBorda, raio: 6 });
  pg.text('TOTAL', x2 + 12, y + 15, { size: 7.5, bold: true, cor: COR.ouroEsc });
  pg.text(brl(v.totais.totalC), x2 + w2 - 12, y + 36, { size: 17, bold: true, cor: COR.ouroEsc, align: 'right' });
  pg.text(orc ? (v.validade ? 'Válido até ' + dataBr(v.validade) : 'Data: ' + dataBr(v.data)) : `${v.itens.length} material(is)`, x2 + w2 - 12, y + 50, { size: 8, cor: COR.mut, align: 'right' });
  y += hCli + 18;

  // ---- itens ----
  secao('Materiais');
  const wIdx = 22, wQtd = 56, wUn = 34, wPre = 84, wTot = 92, wMat = CW - wIdx - wQtd - wUn - wPre - wTot;
  const xMat = M + wIdx, xQtd = xMat + wMat, xUn = xQtd + wQtd, xPre = xUn + wUn, xTot = xPre + wPre;
  const cab = () => {
    pg.rect(M, y, CW, 22, { fill: COR.cab });
    const t = (s, x, al) => pg.text(s, x, y + 14.5, { size: 8, bold: true, cor: COR.branco, align: al });
    t('#', M + wIdx / 2, 'center'); t('Material', xMat + 4); t('Qtd', xQtd + wQtd - 6, 'right'); t('Un', xUn + 6); t('Preço unit.', xPre + wPre - 6, 'right'); t('Total', xTot + wTot - 8, 'right');
    y += 22;
  };
  cab();
  v.itens.forEach((it, i) => {
    const nomeL = quebrar(it.nome, wMat - 8, 8.8, true, 2), h = nomeL.length > 1 ? 30 : 22;
    if (precisa(h + 10)) cab();
    if (i % 2) pg.rect(M, y, CW, h, { fill: COR.zebra });
    const b = nomeL.length > 1 ? 12 : 14.5;
    pg.text(String(i + 1), M + wIdx / 2, y + b, { size: 8, cor: COR.mut, align: 'center' });
    nomeL.forEach((l, k) => pg.text(l, xMat + 4, y + b + k * 10.5, { size: 8.8, bold: true }));
    pg.text(qtdFmt(it.qtd), xQtd + wQtd - 6, y + b, { size: 8.8, align: 'right' }); pg.text(it.unidade, xUn + 6, y + b, { size: 8.5, cor: COR.mut });
    pg.text(brl(it.precoUnitC), xPre + wPre - 6, y + b, { size: 8.8, align: 'right' }); pg.text(brl(it.totalC), xTot + wTot - 8, y + b, { size: 9, bold: true, align: 'right' });
    pg.line(M, y + h, W - M, y + h, { cor: COR.linha, lw: 0.4 }); y += h;
  });
  // ---- totais ----
  const linhasT = [['Subtotal dos materiais', brl(v.totais.subtotalC)]];
  if (v.totais.descontoC) linhasT.push(['Desconto', '- ' + brl(v.totais.descontoC), COR.verde]);
  if (v.totais.freteC) linhasT.push(['Frete / entrega', brl(v.totais.freteC)]);
  precisa(linhasT.length * 18 + 40); y += 6;
  const xT = W - M - 230;
  linhasT.forEach(([r, val, cor]) => { pg.text(r, xT, y + 12, { size: 9, cor: COR.mut }); pg.text(val, W - M - 8, y + 12, { size: 9.5, align: 'right', cor: cor || COR.txt }); y += 18; });
  pg.rect(xT - 10, y + 2, 240, 28, { fill: '#f3dfa0', raio: 4 }); pg.text('TOTAL', xT, y + 20, { size: 10, bold: true, cor: COR.ouroEsc }); pg.text(brl(v.totais.totalC), W - M - 8, y + 21, { size: 13, bold: true, cor: COR.ouroEsc, align: 'right' }); y += 44;

  // ---- condições ----
  const cond = [v.condicao ? ['Pagamento', v.condicao] : null, v.entrega ? ['Entrega', v.entrega] : null, orc && v.validade ? ['Validade', `Orçamento válido até ${dataBr(v.validade)}. Preços e disponibilidade de estoque confirmados no fechamento do pedido.`] : null].filter(Boolean);
  if (cond.length) {
    secao('Condições');
    cond.forEach(([r, t]) => { const ls = quebrar(t, CW - 90, 9, false); precisa(ls.length * 12 + 6); pg.text(r, M, y + 9, { size: 8.5, bold: true, cor: COR.mut }); ls.forEach((l, k) => pg.text(l, M + 90, y + 9 + k * 12, { size: 9 })); y += ls.length * 12 + 6; });
    y += 4;
  }
  // ---- parcelas (venda confirmada) ----
  const contas = (v.receber || []).filter(c => c.status === 'Aberta');
  if (!orc && contas.length) {
    secao('Pagamento', 40 + contas.length * 18);
    pg.rect(M, y, CW, 20, { fill: COR.cab });
    pg.text('Parcela', M + 8, y + 13.5, { size: 8, bold: true, cor: COR.branco }); pg.text('Vencimento', M + 260, y + 13.5, { size: 8, bold: true, cor: COR.branco });
    pg.text('Valor', W - M - 120, y + 13.5, { size: 8, bold: true, cor: COR.branco, align: 'right' }); pg.text('Situação', W - M - 8, y + 13.5, { size: 8, bold: true, cor: COR.branco, align: 'right' }); y += 20;
    contas.forEach((c, i) => {
      precisa(20); if (i % 2) pg.rect(M, y, CW, 18, { fill: COR.zebra });
      const nome = /\(entrada\)$/.test(c.descricao) ? 'Entrada' : (c.parcelas > 1 ? `${c.parcela}/${c.parcelas}` : 'Parcela única');
      pg.text(nome, M + 8, y + 12.5, { size: 8.8 }); pg.text(dataBr(c.vencimento), M + 260, y + 12.5, { size: 8.8 });
      pg.text(brl(c.valorC), W - M - 120, y + 12.5, { size: 8.8, bold: true, align: 'right' });
      pg.text(c.saldoC <= 0 ? 'Pago' : (c.recebidoC > 0 ? 'Parcial' : 'Em aberto'), W - M - 8, y + 12.5, { size: 8.5, bold: c.saldoC <= 0, cor: c.saldoC <= 0 ? COR.verde : COR.mut, align: 'right' });
      y += 18;
    });
    y += 10;
  }
  // ---- observações ----
  if (v.obs) { secao('Observações'); quebrar(v.obs, CW, 9, false).forEach(l => { precisa(13); pg.text(l, M, y + 8, { size: 9 }); y += 12.5; }); y += 6; }
  if (v.status === 'Cancelada') { precisa(30); pg.rect(M, y, CW, 24, { fill: '#fdecee', raio: 4 }); pg.text('Cancelado' + (v.motivoCancelamento ? ': ' + v.motivoCancelamento : ''), M + 10, y + 15.5, { size: 9, bold: true, cor: COR.verm, max: CW - 20 }); y += 32; }
  // ---- assinatura (venda) ----
  if (!orc && v.status !== 'Cancelada') {
    precisa(70); y += 34;
    pg.line(M, y, M + 220, y, { cor: COR.mut, lw: 0.6 }); pg.line(W - M - 220, y, W - M, y, { cor: COR.mut, lw: 0.6 });
    pg.text('Império Negócios Imobiliários', M + 110, y + 12, { size: 8, cor: COR.mut, align: 'center' }); pg.text(v.clienteNome, W - M - 110, y + 12, { size: 8, cor: COR.mut, align: 'center', max: 220 });
    pg.text('Recebi os materiais acima em ___/___/______', W - M - 110, y + 24, { size: 7.5, cor: COR.mut, align: 'center' });
  }
  // ---- rodapé ----
  const total = pdf.paginas.length;
  pdf.paginas.forEach((p, i) => {
    p.line(M, H - 32, W - M, H - 32, { cor: COR.linha, lw: 0.6 });
    p.text(`Gerado pelo Império ERP em ${agora.toLocaleDateString('pt-BR')}${ctx.geradoPor ? ' por ' + ctx.geradoPor : ''}  ·  ${orc ? 'Orçamento' : 'Venda'} nº ${num}`, M, H - 20, { size: 7.5, cor: COR.mut, max: CW - 80 });
    p.text(`Página ${i + 1} de ${total}`, W - M, H - 20, { size: 7.5, cor: COR.mut, align: 'right' });
  });
  return pdf.buffer();
}
module.exports = { gerar };
