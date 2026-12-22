'use strict';
// PDF da venda de material (orçamento para o cliente ou pedido de venda confirmado), A4 em pé, pensado para ocupar a folha inteira:
//   cabeçalho da marca (com os dados da empresa, se a configuração fiscal tiver o emitente) · faixa com data, validade, vendedor e situação ·
//   cliente (documento, contato, endereço) ao lado da entrega (endereço completo, referência, quem recebe, previsão) ·
//   materiais com foto, categoria, quantidade, preço e total · pagamento (condição ou parcelas) e valor por extenso ao lado dos totais ·
//   condições e observações · assinaturas no pé da folha.
// Custo e margem NUNCA vão para o PDF (é documento do cliente). Os valores vêm prontos de vendas-material.carregar (conta de
// public/js/venda-calc.js): este arquivo só desenha. Nada aqui é inventado: campo vazio não aparece (ou aparece como "a combinar").
const fs = require('fs');
const path = require('path');
const { Pdf, quebrar } = require('./pdf');

const COR = { navy: '#0a0e17', ouro: '#d4a84b', ouroEsc: '#8a5d0b', ouroClaro: '#fbf5e3', ouroBorda: '#e6d29a', txt: '#1d2433', mut: '#6b7385', linha: '#dfe3ea', zebra: '#f6f7fa', cab: '#161f31', verde: '#1f7a55', verm: '#b42332', branco: '#ffffff', cinza: '#aeb6c8' };
const brl = c => 'R$ ' + (c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const qtdFmt = n => Number(n).toLocaleString('pt-BR', { maximumFractionDigits: 3 });
const dataBr = s => (s ? s.split('-').reverse().join('/') : '');
const dig = s => String(s || '').replace(/\D/g, '');
const cnpjCpf = s => { const d = dig(s); return d.length === 14 ? `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}` : d.length === 11 ? `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}` : String(s || ''); };
const fone = s => { const d = dig(s); return d.length === 11 ? `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}` : d.length === 10 ? `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}` : String(s || ''); };
const cep = s => { const d = dig(s); return d.length === 8 ? d.slice(0, 5) + '-' + d.slice(5) : String(s || ''); };
const MARCA = path.join(__dirname, '..', '..', 'public', 'img', 'marca.png');

// ---- valor por extenso (reais e centavos) ----
const UN = ['zero', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez', 'onze', 'doze', 'treze', 'quatorze', 'quinze', 'dezesseis', 'dezessete', 'dezoito', 'dezenove'];
const DEZ = ['', '', 'vinte', 'trinta', 'quarenta', 'cinquenta', 'sessenta', 'setenta', 'oitenta', 'noventa'];
const CEN = ['', 'cento', 'duzentos', 'trezentos', 'quatrocentos', 'quinhentos', 'seiscentos', 'setecentos', 'oitocentos', 'novecentos'];
function ate999(n) {
  if (n === 100) return 'cem';
  const c = Math.floor(n / 100), r = n % 100, p = [];
  if (c) p.push(CEN[c]);
  if (r) p.push(r < 20 ? UN[r] : DEZ[Math.floor(r / 10)] + (r % 10 ? ' e ' + UN[r % 10] : ''));
  return p.join(' e ');
}
function inteiro(n) {
  if (!n) return 'zero';
  const ESC = [['', ''], ['mil', 'mil'], ['milhão', 'milhões'], ['bilhão', 'bilhões']], grupos = [];
  for (let k = 0; n > 0; k++, n = Math.floor(n / 1000)) grupos.push([n % 1000, k]);
  const partes = grupos.reverse().filter(([v]) => v).map(([v, k]) => ({ v, t: k === 1 && v === 1 ? 'mil' : ate999(v) + (k ? ' ' + ESC[k][v === 1 ? 0 : 1] : '') }));
  return partes.map((g, i) => (i === 0 ? '' : i === partes.length - 1 && (g.v < 100 || g.v % 100 === 0) ? ' e ' : ' ') + g.t).join('');
}
/** 178050 -> "mil setecentos e oitenta reais e cinquenta centavos" */
function extenso(c) {
  const r = Math.floor(c / 100), ct = c % 100, partes = [];
  if (r) partes.push(inteiro(r) + (r % 1000000 === 0 ? ' de' : '') + (r === 1 ? ' real' : ' reais'));
  if (ct) partes.push(ate999(ct) + (ct === 1 ? ' centavo' : ' centavos'));
  return partes.join(' e ') || 'zero real';
}

/**
 * @param v   retorno de vendas-material.carregar()
 * @param ctx { geradoPor, agora, fotos: Map matId -> Buffer JPEG (miniatura), empresa: linha de fiscalConfig (emitente) ou null }
 */
function gerar(v, ctx = {}) {
  const orc = v.status === 'Orçamento', cancelada = v.status === 'Cancelada', num = String(v.numero).padStart(4, '0'), agora = ctx.agora || new Date();
  const titulo = orc ? 'ORÇAMENTO' : 'PEDIDO DE VENDA', doc = orc ? 'Orçamento' : 'Venda';
  const pdf = new Pdf({ largura: 595.28, altura: 841.89, titulo: `${doc} de material nº ${num} — ${v.clienteNome}`, autor: ctx.geradoPor || 'Império ERP', assunto: 'Venda de materiais' });
  let logo = null; try { logo = pdf.png(fs.readFileSync(MARCA)); } catch (_) { logo = null; }
  const fotos = new Map();
  for (const [matId, buf] of (ctx.fotos || new Map())) { try { fotos.set(matId, pdf.jpeg(buf)); } catch (_) { /* foto ilegível: a linha sai sem foto */ } }
  const W = pdf.W, H = pdf.H, M = 32, CW = W - 2 * M, RODAPE = 40;

  // ---- dados da empresa (emitente da configuração fiscal), só o que estiver preenchido ----
  const e = ctx.empresa || {};
  const empNome = e.emitRazao || e.emitFantasia || '';
  const empL1 = [empNome, e.emitDocumento ? 'CNPJ ' + cnpjCpf(e.emitDocumento) : '', e.emitIE ? 'IE ' + e.emitIE : ''].filter(Boolean).join('  ·  ');
  const empEnd = [[e.emitLogradouro, e.emitNumero].filter(Boolean).join(', ') + (e.emitComplemento ? ' - ' + e.emitComplemento : ''), e.emitBairro, [e.emitMunicipio, e.emitUf].filter(Boolean).join('/'), e.emitCep ? 'CEP ' + cep(e.emitCep) : ''].filter(Boolean).join(' · ');
  const empL2 = [empEnd, e.emitTelefone ? fone(e.emitTelefone) : '', e.emitEmail || ''].filter(Boolean).join('  ·  ');
  const HB = empL1 || empL2 ? 96 : 80;

  let pg, y;
  const cabecalho = () => {
    pg.rect(0, 0, W, HB, { fill: COR.navy }); pg.rect(0, HB, W, 2.5, { fill: COR.ouro });
    if (logo) pg.imagem(logo, M, 14, 60, 42);
    pg.text('IMPÉRIO', M + 72, 34, { size: 17, bold: true, cor: COR.branco }); pg.text('Negócios Imobiliários · Materiais de construção', M + 72, 48, { size: 8.5, cor: COR.cinza });
    if (empL1) pg.text(empL1, M, 72, { size: 7.6, bold: true, cor: '#d9dee8', max: CW - 150 });
    if (empL2) pg.text(empL2, M, empL1 ? 85 : 72, { size: 7.4, cor: COR.cinza, max: CW - 150 });
    pg.text(titulo + (cancelada ? ' — CANCELADO' : ''), W - M, 26, { size: 8.5, bold: true, cor: cancelada ? '#ff9aa5' : COR.ouro, align: 'right' });
    pg.text('Nº ' + num, W - M, 52, { size: 23, bold: true, cor: COR.branco, align: 'right' });
    pg.text('Emitido em ' + agora.toLocaleDateString('pt-BR') + ' às ' + agora.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }), W - M, 66, { size: 7.5, cor: COR.cinza, align: 'right' });
    y = HB + 16;
  };
  const novaPagina = cont => { pg = pdf.pagina(); cabecalho(); if (cont) { pg.text(`${doc} nº ${num} · ${v.clienteNome} (continuação)`, M, y + 4, { size: 9.5, bold: true, max: CW }); y += 16; } };
  const precisa = h => { if (y + h > H - RODAPE - 8) { novaPagina(true); return true; } return false; };
  const secao = (t, min = 40) => { precisa(min); pg.text(t.toUpperCase(), M, y + 8, { size: 8, bold: true, cor: COR.ouroEsc }); pg.line(M, y + 13, W - M, y + 13, { cor: COR.ouroBorda, lw: 0.8 }); y += 21; };

  novaPagina(false);

  // ---- faixa de dados do documento ----
  const qtdItens = `${v.itens.length} ${v.itens.length === 1 ? 'item' : 'itens'}`;
  const faixa = orc
    ? [['Data do orçamento', dataBr(v.data)], ['Válido até', v.validade ? dataBr(v.validade) : 'Não informado'], ['Vendedor', v.vendedor], ['Situação', cancelada ? 'Cancelado' : 'Em aberto'], ['Materiais', qtdItens]]
    : [['Data da venda', dataBr(v.data)], ['Orçamento feito em', v.criadoEm ? dataBr(v.criadoEm.slice(0, 10)) : ''], ['Vendedor', v.vendedor], ['Situação', cancelada ? 'Cancelada' + (v.canceladaEm ? ' em ' + dataBr(v.canceladaEm.slice(0, 10)) : '') : 'Confirmada'], ['Materiais', qtdItens]];
  const wf = CW / faixa.length;
  pg.rect(M, y, CW, 36, { fill: COR.zebra, stroke: COR.linha, raio: 6 });
  faixa.forEach(([r, val], i) => {
    const x = M + i * wf; if (i) pg.line(x, y + 7, x, y + 29, { cor: COR.linha, lw: 0.6 });
    pg.text(r.toUpperCase(), x + 10, y + 13, { size: 6.6, bold: true, cor: COR.mut, max: wf - 16 });
    pg.text(val || '—', x + 10, y + 26, { size: 8.8, bold: true, max: wf - 16, cor: r === 'Situação' && cancelada ? COR.verm : COR.txt });
  });
  y += 36 + 10;

  // ---- cliente | entrega ----
  const wc = (CW - 12) / 2, xE = M + wc + 12, pad = 12, wt = wc - 2 * pad;
  const cli = [['CPF / CNPJ', v.clienteDoc], ['Contato', v.clienteContato], ['Endereço', v.clienteEndereco]];
  const retirada = v.entModo === 'Retirada';
  const l1 = [[v.entEndereco, v.entNumero].filter(Boolean).join(', '), v.entComplemento].filter(Boolean).join(' - ');
  const l2 = [v.entBairro, [v.entCidade, v.entUf].filter(Boolean).join('/'), v.entCep ? 'CEP ' + v.entCep : ''].filter(Boolean).join(' · ');
  const quem = [v.entRecebedor, v.entTelefone].filter(Boolean).join(' · ');
  const ent = retirada
    ? [['Local', 'Retirada no depósito da empresa'], ['Quem retira', quem], ['Data prevista', dataBr(v.entPrevisao)], ['Prazo / combinado', v.entrega]]
    : [['Endereço de entrega', [l1, l2].filter(Boolean).join('\n') || 'A combinar com o cliente'], ['Ponto de referência', v.entReferencia], ['Quem recebe', quem], ['Previsão de entrega', dataBr(v.entPrevisao)], ['Prazo / combinado', v.entrega]];
  const linhasDe = lista => lista.filter(([, t]) => t).map(([r, t]) => [r, String(t).split('\n').flatMap(p => quebrar(p, wt, 8.8, false, 3))]);
  const cliL = linhasDe(cli), entL = linhasDe(ent);
  const altura = ls => ls.reduce((s, [, t]) => s + 10 + t.length * 11 + 5, 0);
  const hCards = Math.max(30 + 18 + altura(cliL), 30 + altura(entL), 96) + 4;
  precisa(hCards);
  pg.rect(M, y, wc, hCards, { fill: COR.branco, stroke: COR.linha, raio: 6 }); pg.rect(M, y + 6, 3, hCards - 12, { fill: COR.ouro });
  pg.rect(xE, y, wc, hCards, { fill: COR.branco, stroke: COR.linha, raio: 6 }); pg.rect(xE, y + 6, 3, hCards - 12, { fill: COR.cab });
  pg.text('CLIENTE', M + pad, y + 16, { size: 7.5, bold: true, cor: COR.ouroEsc });
  pg.text(retirada ? 'RETIRADA' : 'ENTREGA', xE + pad, y + 16, { size: 7.5, bold: true, cor: COR.cab });
  if (!retirada) pg.text(v.freteC ? 'Frete ' + brl(v.freteC) : 'Sem frete', xE + wc - pad, y + 16, { size: 7.5, bold: true, cor: COR.mut, align: 'right' });
  pg.text(v.clienteNome, M + pad, y + 34, { size: 11, bold: true, max: wt });
  const bloco = (x, yy, ls) => { for (const [r, t] of ls) { pg.text(r.toUpperCase(), x, yy, { size: 6.6, bold: true, cor: COR.mut }); yy += 10; t.forEach(l => { pg.text(l, x, yy + 1, { size: 8.8 }); yy += 11; }); yy += 5; } };
  bloco(M + pad, y + 50, cliL);
  bloco(xE + pad, y + 32, entL);
  y += hCards + 12;

  // ---- materiais ----
  const comFoto = v.itens.some(i => fotos.has(i.matId));
  secao('Materiais', 80);
  const wIdx = 20, wFoto = comFoto ? 48 : 0, wQtd = 54, wUn = 36, wPre = 78, wTot = 86, wMat = CW - wIdx - wFoto - wQtd - wUn - wPre - wTot;
  const xFoto = M + wIdx, xMat = xFoto + wFoto, xQtd = xMat + wMat, xUn = xQtd + wQtd, xPre = xUn + wUn, xTot = xPre + wPre;
  const cab = () => {
    pg.rect(M, y, CW, 21, { fill: COR.cab, raio: 3 });
    const t = (s, x, al) => pg.text(s, x, y + 14, { size: 7.8, bold: true, cor: COR.branco, align: al });
    t('#', M + wIdx / 2, 'center'); if (comFoto) t('Foto', xFoto + wFoto / 2, 'center'); t('Material', xMat + 6); t('Qtd', xQtd + wQtd - 6, 'right'); t('Un', xUn + 6); t('Preço unit.', xPre + wPre - 6, 'right'); t('Total', xTot + wTot - 8, 'right');
    y += 21;
  };
  cab();
  v.itens.forEach((it, i) => {
    const nomeL = quebrar(it.nome, wMat - 12, 9, true, 2), h = comFoto ? 48 : (nomeL.length > 1 ? 36 : 30);
    if (precisa(h + 4)) cab();
    if (i % 2) pg.rect(M, y, CW, h, { fill: COR.zebra });
    const meio = y + h / 2, linhas = nomeL.length + (it.categoria ? 1 : 0), topo = meio - (linhas * 10.5) / 2 + 7.5;
    pg.text(String(i + 1), M + wIdx / 2, meio + 3, { size: 8, cor: COR.mut, align: 'center' });
    if (comFoto) {
      const lado = 40, bx = xFoto + (wFoto - lado) / 2, by = y + (h - lado) / 2;
      pg.rect(bx, by, lado, lado, { fill: '#eef0f4', stroke: COR.linha, raio: 4 });
      const nome = fotos.get(it.matId);
      if (nome) { const t = pdf.tamanho(nome), k = Math.min((lado - 2) / t.w, (lado - 2) / t.h), w = t.w * k, hh = t.h * k; pg.imagem(nome, bx + (lado - w) / 2, by + (lado - hh) / 2, w, hh); }
      else pg.text('sem foto', bx + lado / 2, by + lado / 2 + 2.5, { size: 6, cor: COR.mut, align: 'center' });
    }
    nomeL.forEach((l, k) => pg.text(l, xMat + 6, topo + k * 10.5, { size: 9, bold: true }));
    if (it.categoria) pg.text(it.categoria, xMat + 6, topo + nomeL.length * 10.5, { size: 7.4, cor: COR.mut });
    pg.text(qtdFmt(it.qtd), xQtd + wQtd - 6, meio + 3, { size: 9, align: 'right' }); pg.text(it.unidade, xUn + 6, meio + 3, { size: 8.5, cor: COR.mut, max: wUn - 8 });
    pg.text(brl(it.precoUnitC), xPre + wPre - 6, meio + 3, { size: 9, align: 'right' }); pg.text(brl(it.totalC), xTot + wTot - 8, meio + 3, { size: 9.2, bold: true, align: 'right' });
    pg.line(M, y + h, W - M, y + h, { cor: COR.linha, lw: 0.4 }); y += h;
  });
  y += 12;

  // ---- pagamento + extenso (esquerda) | totais (direita) ----
  const wR = 220, xR = W - M - wR, wL = CW - wR - 14;
  const contas = (v.receber || []).filter(c => c.status === 'Aberta');
  const tabela = !orc && contas.length > 0;
  const pagLinhas = tabela ? [] : quebrar(v.condicao || 'A combinar.', wL - 24, 9, false, 4);
  const extL = quebrar(extenso(v.totais.totalC), wL - 24, 8.8, false, 3);
  const linhasT = [['Subtotal dos materiais', brl(v.totais.subtotalC)]];
  if (v.totais.descontoC) linhasT.push(['Desconto', '- ' + brl(v.totais.descontoC), COR.verde]);
  linhasT.push([retirada ? 'Frete (retirada)' : 'Frete / entrega', v.totais.freteC ? brl(v.totais.freteC) : 'Sem frete', v.totais.freteC ? null : COR.mut]);
  const hTot = 30 + linhasT.length * 18 + 48;
  const hPag = 30 + (tabela ? 14 + contas.length * 16 : pagLinhas.length * 12) + 8, hExt = 28 + extL.length * 11 + 8;
  const hBloco = Math.max(hTot, hPag + 8 + hExt);
  precisa(hBloco + 4);
  pg.rect(xR, y, wR, hBloco, { fill: COR.zebra, stroke: COR.linha, raio: 6 });
  pg.text('RESUMO', xR + 12, y + 16, { size: 7.5, bold: true, cor: COR.ouroEsc });
  let yt = y + 26;
  linhasT.forEach(([r, val, cor]) => { pg.text(r, xR + 12, yt + 8, { size: 8.8, cor: COR.mut }); pg.text(val, xR + wR - 12, yt + 8, { size: 9.2, align: 'right', cor: cor || COR.txt }); yt += 18; });
  const yTot = y + hBloco - 42;
  pg.rect(xR + 8, yTot, wR - 16, 34, { fill: '#f3dfa0', raio: 5 });
  pg.text('TOTAL', xR + 18, yTot + 21, { size: 10, bold: true, cor: COR.ouroEsc }); pg.text(brl(v.totais.totalC), xR + wR - 18, yTot + 22.5, { size: 14, bold: true, cor: COR.ouroEsc, align: 'right' });
  const hPagReal = hBloco - hExt - 8;
  pg.rect(M, y, wL, hPagReal, { fill: COR.branco, stroke: COR.linha, raio: 6 });
  pg.text(orc ? 'CONDIÇÃO DE PAGAMENTO' : 'PAGAMENTO', M + 12, y + 16, { size: 7.5, bold: true, cor: COR.ouroEsc });
  let yp = y + 30;
  if (tabela) {
    const xV = M + 12 + (wL - 24) * 0.36;
    pg.text('PARCELA', M + 12, yp + 4, { size: 6.6, bold: true, cor: COR.mut }); pg.text('VENCIMENTO', xV, yp + 4, { size: 6.6, bold: true, cor: COR.mut });
    pg.text('VALOR', M + wL - 78, yp + 4, { size: 6.6, bold: true, cor: COR.mut, align: 'right' }); pg.text('SITUAÇÃO', M + wL - 12, yp + 4, { size: 6.6, bold: true, cor: COR.mut, align: 'right' }); yp += 12;
    contas.forEach(c => {
      const nome = /\(entrada\)$/.test(c.descricao) ? 'Entrada' : (c.parcelas > 1 ? `${c.parcela}/${c.parcelas}` : 'Parcela única');
      pg.line(M + 12, yp, M + wL - 12, yp, { cor: COR.linha, lw: 0.4 });
      pg.text(nome, M + 12, yp + 11, { size: 8.6 }); pg.text(dataBr(c.vencimento), xV, yp + 11, { size: 8.6 });
      pg.text(brl(c.valorC), M + wL - 78, yp + 11, { size: 8.6, bold: true, align: 'right' });
      pg.text(c.saldoC <= 0 ? 'Pago' : (c.recebidoC > 0 ? 'Parcial' : 'Em aberto'), M + wL - 12, yp + 11, { size: 8, bold: c.saldoC <= 0, cor: c.saldoC <= 0 ? COR.verde : COR.mut, align: 'right' });
      yp += 16;
    });
  } else pagLinhas.forEach((l, k) => pg.text(l, M + 12, yp + 2 + k * 12, { size: 9 }));
  const yE = y + hPagReal + 8;
  pg.rect(M, yE, wL, hExt, { fill: COR.ouroClaro, stroke: COR.ouroBorda, raio: 6 });
  pg.text('VALOR TOTAL POR EXTENSO', M + 12, yE + 16, { size: 7.5, bold: true, cor: COR.ouroEsc });
  extL.forEach((l, k) => pg.text(k === 0 ? l.charAt(0).toUpperCase() + l.slice(1) : l, M + 12, yE + 30 + k * 11, { size: 8.8, cor: COR.txt }));
  y += hBloco + 12;

  // ---- condições e observações ----
  const cond = [];
  if (orc) cond.push(['Validade', (v.validade ? `Preços válidos até ${dataBr(v.validade)}. ` : '') + 'O material só sai do estoque na confirmação do pedido; até lá a disponibilidade pode mudar.']);
  if (v.obs) cond.push(['Observações', v.obs]);
  if (cond.length) {
    secao(orc ? 'Condições e observações' : 'Observações', 50);
    cond.forEach(([r, t]) => { const ls = quebrar(t, CW - 96, 8.8, false); precisa(ls.length * 11.5 + 6); pg.text(r, M, y + 8, { size: 8.2, bold: true, cor: COR.mut }); ls.forEach((l, k) => pg.text(l, M + 96, y + 8 + k * 11.5, { size: 8.8 })); y += ls.length * 11.5 + 6; });
  }
  if (cancelada) { precisa(30); pg.rect(M, y, CW, 24, { fill: '#fdecee', raio: 4 }); pg.text('Cancelado' + (v.motivoCancelamento ? ': ' + v.motivoCancelamento : ''), M + 10, y + 15.5, { size: 9, bold: true, cor: COR.verm, max: CW - 20 }); y += 32; }

  // ---- assinaturas, presas no pé da folha ----
  if (!cancelada) {
    const ya = H - RODAPE - 22, wA = 230;
    if (y + 26 > ya) { novaPagina(true); }
    pg.line(M, ya, M + wA, ya, { cor: COR.mut, lw: 0.6 }); pg.line(W - M - wA, ya, W - M, ya, { cor: COR.mut, lw: 0.6 });
    pg.text(empNome || 'Império Negócios Imobiliários', M + wA / 2, ya + 11, { size: 8, bold: true, cor: COR.txt, align: 'center', max: wA });
    pg.text(v.vendedor ? 'Vendedor: ' + v.vendedor : 'Vendedor', M + wA / 2, ya + 21, { size: 7.4, cor: COR.mut, align: 'center', max: wA });
    pg.text(v.clienteNome, W - M - wA / 2, ya + 11, { size: 8, bold: true, cor: COR.txt, align: 'center', max: wA });
    pg.text(orc ? 'De acordo com este orçamento em ___/___/______' : 'Recebi os materiais acima em ___/___/______', W - M - wA / 2, ya + 21, { size: 7.4, cor: COR.mut, align: 'center', max: wA });
  }

  // ---- rodapé ----
  const total = pdf.paginas.length;
  pdf.paginas.forEach((p, i) => {
    p.line(M, H - 30, W - M, H - 30, { cor: COR.linha, lw: 0.6 });
    p.text(`Gerado pelo Império ERP${ctx.geradoPor ? ' por ' + ctx.geradoPor : ''}  ·  ${doc} nº ${num}  ·  ${v.clienteNome}`, M, H - 18, { size: 7.3, cor: COR.mut, max: CW - 80 });
    p.text(`Página ${i + 1} de ${total}`, W - M, H - 18, { size: 7.3, cor: COR.mut, align: 'right' });
  });
  return pdf.buffer();
}
module.exports = { gerar, extenso, COR, brl, qtdFmt, dataBr, cnpjCpf, fone };
