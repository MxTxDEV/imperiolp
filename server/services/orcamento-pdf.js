'use strict';
// PDF do orçamento de materiais: cabeçalho da marca, recomendação ("qual compensa mais"), tabela comparativa (preço unitário, total por item,
// frete, total com frete, diferença para o melhor, prazo e condição de pagamento) e a melhor combinação entre fornecedores. A conta vem de
// public/js/orcamento-calc.js (a mesma da tela): este arquivo só desenha.
const fs = require('fs');
const path = require('path');
const { Pdf, largura, quebrar } = require('./pdf');

const COR = { navy: '#0a0e17', ouro: '#d4a84b', ouroEsc: '#8a5d0b', ouroClaro: '#fbf5e3', ouroBorda: '#e6d29a', txt: '#1d2433', mut: '#6b7385', linha: '#dfe3ea', zebra: '#f6f7fa', cab: '#161f31', verde: '#1f7a55', verm: '#b42332', branco: '#ffffff' };
const brl = c => 'R$ ' + (c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const qtdFmt = n => Number(n).toLocaleString('pt-BR', { maximumFractionDigits: 3 });
const dataBr = s => (s ? s.split('-').reverse().join('/') : '');
const MARCA = path.join(__dirname, '..', '..', 'public', 'img', 'marca.png');

/** @param orc retorno de orcamentos.carregar(); @param ctx { empresa, geradoPor, agora } */
function gerar(orc, ctx = {}) {
  const pdf = new Pdf({ titulo: `Orçamento de materiais nº ${String(orc.numero).padStart(4, '0')} — ${orc.titulo}`, autor: ctx.geradoPor || 'Império ERP', assunto: 'Comparativo de orçamentos de materiais' });
  let logo = null; try { logo = pdf.png(fs.readFileSync(MARCA)); } catch (_) { logo = null; }
  const W = pdf.W, H = pdf.H, M = 36, CW = W - 2 * M, RODAPE = 40, c = orc.comparacao, forns = orc.fornecedores, itens = orc.itens;
  const num = String(orc.numero).padStart(4, '0'), agora = ctx.agora || new Date();
  const fornPor = Object.fromEntries(c.fornecedores.map(f => [f.id, f]));
  let pg, y;

  const cabecalho = () => {
    pg.rect(0, 0, W, 76, { fill: COR.navy }); pg.rect(0, 76, W, 2.5, { fill: COR.ouro });
    if (logo) pg.imagem(logo, M, 14, 66, 46.2);
    pg.text('IMPÉRIO', M + 80, 36, { size: 18, bold: true, cor: COR.branco }); pg.text('Negócios Imobiliários', M + 80, 50, { size: 8.5, cor: '#aeb6c8' });
    pg.text('ORÇAMENTO DE MATERIAIS', W - M, 28, { size: 8.5, bold: true, cor: COR.ouro, align: 'right' });
    pg.text('Nº ' + num, W - M, 52, { size: 22, bold: true, cor: COR.branco, align: 'right' });
    pg.text('Emitido em ' + agora.toLocaleDateString('pt-BR') + ' às ' + agora.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }), W - M, 67, { size: 8, cor: '#aeb6c8', align: 'right' });
    y = 98;
  };
  const novaPagina = continuacao => {
    pg = pdf.pagina(); cabecalho();
    if (continuacao) { pg.text(orc.titulo + ' (continuação)', M, y + 4, { size: 10, bold: true, max: CW }); y += 18; }
  };
  const precisa = h => { if (y + h > H - RODAPE) { novaPagina(true); return true; } return false; };
  const secao = (titulo, minimo = 40) => { precisa(minimo); pg.text(titulo.toUpperCase(), M, y + 8, { size: 8, bold: true, cor: COR.ouroEsc }); pg.line(M + largura(titulo.toUpperCase(), 8, true) + 8, y + 5.5, W - M, y + 5.5, { cor: COR.ouroBorda, lw: 0.8 }); y += 20; };

  novaPagina(false);
  // título e dados
  pg.text(orc.titulo, M, y + 12, { size: 17, bold: true, max: CW }); y += 22;
  const meta = [orc.obraNome ? 'Obra: ' + orc.obraNome : null, orc.validade ? 'Propostas válidas até ' + dataBr(orc.validade) : null, orc.status === 'Fechado' ? 'Orçamento fechado' : 'Em cotação', `${itens.length} material(is) · ${forns.length} fornecedor(es)`].filter(Boolean).join('   ·   ');
  pg.text(meta, M, y + 6, { size: 9, cor: COR.mut, max: CW }); y += 20;

  // ---- recomendação ----
  const unico = c.melhorUnico, comb = c.combinacao, pior = c.ranking.length ? fornPor[c.ranking[c.ranking.length - 1]] : null, melhorF = unico ? fornPor[unico.fornId] : null;
  const combMelhor = comb && !comb.mesmoQueUnico && comb.economiaVsUnicoC > 0;
  const linhasRec = [];
  if (unico) {
    linhasRec.push({ t: `${unico.nome}  —  ${brl(unico.totalC)}  (frete incluso)`, b: true, s: 12.5 });
    const partes = [];
    if (pior && pior.id !== unico.fornId) partes.push(`${brl(pior.totalC - unico.totalC)} mais barato que ${pior.nome} (+${pior.difPct.toString().replace('.', ',')}%)`); else partes.push('Único fornecedor com preço e frete completos');
    if (melhorF.prazoDias != null) partes.push(`entrega em ${melhorF.prazoDias} dia(s)`);
    if (unico.empate) partes.push('empate no total com outro fornecedor — veja prazo e condição de pagamento');
    linhasRec.push({ t: partes.join('  ·  '), s: 8.8, cor: COR.mut });
    linhasRec.push(combMelhor ? { t: `Comprando cada material de quem cobra menos (${comb.usados.length} fornecedores, ${comb.usados.length} fretes): ${brl(comb.totalC)} — economiza ${brl(comb.economiaVsUnicoC)} em relação ao melhor fornecedor único, mas exige ${comb.usados.length} pedidos.`, s: 8.8, cor: COR.ouroEsc, b: true } : { t: 'Nenhuma divisão da compra entre fornecedores sai mais barata que este fornecedor único.', s: 8.8, cor: COR.mut });
  } else if (comb) {
    linhasRec.push({ t: 'Ainda não há fornecedor com todos os preços e o frete informados', b: true, s: 12 });
    linhasRec.push({ t: `Melhor combinação com o que já foi cotado: ${brl(comb.totalC)} (${comb.usados.map(u => u.nome).join(' + ')}).`, s: 8.8, cor: COR.mut });
  } else linhasRec.push({ t: 'Ainda não há preços suficientes para recomendar um fornecedor.', b: true, s: 12 });
  const hRec = 22 + linhasRec.reduce((s, l) => s + (l.s || 9) + 5, 0);
  pg.rect(M, y, CW, hRec, { fill: COR.ouroClaro, stroke: COR.ouroBorda, raio: 6 }); pg.rect(M, y, 5, hRec, { fill: COR.ouro, raio: 2 });
  pg.text('COMPENSA MAIS', M + 16, y + 14, { size: 7.5, bold: true, cor: COR.ouroEsc });
  let ly = y + 14; for (const l of linhasRec) { ly += (l.s || 9) + 5; pg.text(l.t, M + 16, ly, { size: l.s || 9, bold: l.b, cor: l.cor || COR.txt, max: CW - 30 }); }
  y += hRec + 16;

  // ---- tabela comparativa ----
  secao('Comparativo de preços por fornecedor');
  const n = forns.length;
  if (!n) { pg.text('Nenhum fornecedor foi incluído neste orçamento.', M, y + 8, { size: 9, cor: COR.mut }); y += 24; }
  else {
    const wIdx = 22, wQtd = 52, wUn = 30, wFixo = wIdx + wQtd + wUn, wSup = Math.min(132, (CW - wFixo - 150) / n), wMat = CW - wFixo - n * wSup;
    const xMat = M + wIdx, xQtd = xMat + wMat, xUn = xQtd + wQtd, xSup = i => xUn + wUn + i * wSup;
    const cabTabela = () => {
      const h = 38; pg.rect(M, y, CW, h, { fill: COR.cab });
      pg.text('#', M + wIdx / 2, y + 22, { size: 8, bold: true, cor: COR.branco, align: 'center' }); pg.text('Material', xMat + 4, y + 22, { size: 8, bold: true, cor: COR.branco });
      pg.text('Qtd', xQtd + wQtd - 6, y + 22, { size: 8, bold: true, cor: COR.branco, align: 'right' }); pg.text('Un', xUn + 6, y + 22, { size: 8, bold: true, cor: COR.branco });
      forns.forEach((f, i) => {
        const fc = fornPor[f.id], nomeL = quebrar(f.nome, wSup - 10, 8, true, 2), x0 = xSup(i);
        nomeL.forEach((ln, k) => pg.text(ln, x0 + wSup / 2, y + 13 + k * 10, { size: 8, bold: true, cor: COR.branco, align: 'center' }));
        const tag = fc.valido ? (fc.posicao === 1 ? 'MENOR TOTAL' : fc.posicao + 'º menor total') : 'INCOMPLETO';
        pg.text(tag, x0 + wSup / 2, y + 33, { size: 6.5, bold: true, cor: fc.valido ? (fc.posicao === 1 ? COR.ouro : '#aeb6c8') : '#ff9aa5', align: 'center' });
      });
      y += h;
    };
    const temCond = forns.some(f => f.condicao), hFootDe = k => (k ? [18, 18, 26, 16, 16, temCond ? 26 : 0] : [22, 22, 30, 20, 20, temCond ? 30 : 0]);
    const somaFoot = k => hFootDe(k).reduce((a, b) => a + b, 0) + 58;
    const disponivel = H - RODAPE - y;
    // tabela inteira (cabeçalho + itens + totais) numa página só, se der: reduz a altura das linhas até o mínimo de 22 pt
    let rowH = 28, compacto = false; for (const cand of [28, 25, 22]) { rowH = cand; compacto = cand < 28; if (38 + itens.length * cand + somaFoot(compacto) <= disponivel) break; }
    precisa(38 + 26 * 3); cabTabela();
    itens.forEach((it, r) => {
      const linha = c.linhas[r], h = rowH, base = h / 2 + 3;
      if (precisa(h + 90)) { cabTabela(); }
      if (r % 2 === 1) pg.rect(M, y, CW, h, { fill: COR.zebra });
      pg.text(String(r + 1), M + wIdx / 2, y + base, { size: 8, cor: COR.mut, align: 'center' });
      pg.text(it.nome, xMat + 4, y + base, { size: 8.5, bold: true, max: wMat - 8 });
      pg.text(qtdFmt(it.qtd), xQtd + wQtd - 6, y + base, { size: 8.5, align: 'right' }); pg.text(it.unidade, xUn + 6, y + base, { size: 8.5, cor: COR.mut });
      forns.forEach((f, i) => {
        const cel = linha.porForn[i], x0 = xSup(i), melhor = cel.precoC != null && linha.melhores.includes(f.id);
        if (melhor) pg.rect(x0 + 1, y + 1, wSup - 2, h - 2, { fill: COR.ouroClaro, raio: 3 });
        if (cel.precoC == null) { pg.text('não cotou', x0 + wSup / 2, y + base, { size: 7.5, cor: '#9aa1b2', align: 'center' }); return; }
        pg.text(brl(cel.precoC) + ' / ' + it.unidade, x0 + wSup - 8, y + h * 0.4, { size: 7, cor: melhor ? COR.ouroEsc : COR.mut, align: 'right', max: wSup - 12 });
        pg.text(brl(cel.totalC), x0 + wSup - 8, y + h * 0.8, { size: 9, bold: true, cor: melhor ? COR.ouroEsc : COR.txt, align: 'right' });
      });
      pg.line(M, y + h, W - M, y + h, { cor: COR.linha, lw: 0.4 }); y += h;
    });
    // rodapé da tabela (subtotal, frete, total, diferença, prazo, condição)
    const [hSub, hFre, hTot, hDif, hPrz, hCnd] = hFootDe(compacto), hFoot = hSub + hFre + hTot + hDif + hPrz + hCnd;
    if (precisa(hFoot + 8)) cabTabela();
    const linhaFoot = (rotulo, h, fn, o = {}) => {
      if (o.fundo) pg.rect(M, y, CW, h, { fill: o.fundo });
      pg.text(rotulo, xQtd + wQtd + wUn - 6 + 0, y + h / 2 + 3, { size: o.size || 8.5, bold: o.bold, cor: o.cor || COR.txt, align: 'right', x: 0 }); // alinhado à direita da coluna Un
      forns.forEach((f, i) => fn(f, fornPor[f.id], xSup(i), y, h));
      pg.line(M, y + h, W - M, y + h, { cor: COR.linha, lw: 0.4 }); y += h;
    };
    const celula = (x0, yy, h, txt, o = {}) => { if (o.fundo) pg.rect(x0 + 1, yy + 1, wSup - 2, h - 2, { fill: o.fundo, raio: 3 }); pg.text(txt, x0 + wSup - 8, yy + h / 2 + 3.2, { size: o.size || 8.5, bold: o.bold, cor: o.cor || COR.txt, align: 'right', max: wSup - 12 }); };
    linhaFoot('Subtotal dos materiais', hSub, (f, fc, x0, yy, h) => celula(x0, yy, h, fc.cotados ? brl(fc.subtotalC) + (fc.faltam ? '*' : '') : '—'));
    linhaFoot('Frete', hFre, (f, fc, x0, yy, h) => (fc.freteInformado ? celula(x0, yy, h, fc.freteC === 0 ? 'Grátis' : brl(fc.freteC), { cor: fc.freteC === 0 ? COR.verde : COR.txt, bold: fc.freteC === 0 }) : celula(x0, yy, h, 'não informado', { cor: COR.verm, size: 7.5 })));
    linhaFoot('TOTAL COM FRETE', hTot, (f, fc, x0, yy, h) => (fc.valido ? celula(x0, yy, h, brl(fc.totalC), { bold: true, size: 10.5, fundo: fc.posicao === 1 ? '#f3dfa0' : null, cor: fc.posicao === 1 ? COR.ouroEsc : COR.txt }) : celula(x0, yy, h, 'incompleto', { size: 8, cor: COR.verm })), { bold: true, size: 9.5, fundo: '#eef0f5' });
    linhaFoot('Diferença para o menor total', hDif, (f, fc, x0, yy, h) => (fc.valido ? (fc.posicao === 1 ? celula(x0, yy, h, 'menor total', { cor: COR.verde, bold: true, size: 8 }) : celula(x0, yy, h, `+ ${brl(fc.difC)} (+${fc.difPct.toString().replace('.', ',')}%)`, { cor: COR.verm, size: 8 })) : celula(x0, yy, h, '—', { cor: COR.mut })));
    linhaFoot('Prazo de entrega', hPrz, (f, fc, x0, yy, h) => celula(x0, yy, h, f.prazoDias != null ? f.prazoDias + ' dia(s)' : '—', { cor: f.prazoDias != null ? COR.txt : COR.mut }));
    if (temCond) linhaFoot('Condição de pagamento', hCnd, (f, fc, x0, yy, h) => { const ls = quebrar(f.condicao || '—', wSup - 12, 7.5, false, 2); ls.forEach((l, k) => pg.text(l, x0 + wSup - 8, yy + (hCnd < 30 ? 10 : 12) + k * 9, { size: 7.5, align: 'right', cor: f.condicao ? COR.txt : COR.mut })); });
    if (c.fornecedores.some(f => f.faltam)) { pg.text('* subtotal parcial: o fornecedor não cotou todos os materiais e por isso não entra no ranking de fornecedor único.', M, y + 11, { size: 7.5, cor: COR.mut }); y += 16; }
    pg.text('Destaque dourado = menor preço unitário daquele material (considera todos os fornecedores que cotaram).', M, y + 10, { size: 7.5, cor: COR.mut }); y += 22;
  }

  // ---- ranking ----
  if (c.ranking.length > 1) {
    secao('Ranking pelo total com frete');
    c.ranking.forEach((id, k) => {
      const fc = fornPor[id]; precisa(22);
      pg.rect(M, y, CW, 20, { fill: k === 0 ? COR.ouroClaro : (k % 2 ? COR.zebra : COR.branco), stroke: k === 0 ? COR.ouroBorda : null, raio: 4 });
      pg.text(`${fc.posicao}º`, M + 14, y + 13.5, { size: 9, bold: true, cor: k === 0 ? COR.ouroEsc : COR.mut, align: 'center' });
      pg.text(fc.nome, M + 30, y + 13.5, { size: 9, bold: k === 0, max: 330 });
      pg.text(`materiais ${brl(fc.subtotalC)}  +  frete ${fc.freteC === 0 ? 'grátis' : brl(fc.freteC)}`, M + 380, y + 13.5, { size: 8, cor: COR.mut });
      pg.text(brl(fc.totalC), W - M - 120, y + 13.5, { size: 9.5, bold: true, align: 'right' });
      pg.text(k === 0 ? 'menor total' : `+ ${brl(fc.difC)}`, W - M - 8, y + 13.5, { size: 8, bold: k === 0, cor: k === 0 ? COR.verde : COR.verm, align: 'right' });
      y += 23;
    });
    y += 6;
  }

  // ---- melhor combinação ----
  if (comb && (combMelhor || !unico)) {
    secao('Melhor combinação: cada material de quem cobra menos', 70 + comb.atribuicao.length * 20 + comb.usados.length * 18 + 60);
    const w1 = 24, w2 = 200, w4 = 70, w5 = 0, w6 = 92;
    pg.rect(M, y, CW, 20, { fill: COR.cab }); const wMat = CW - w1 - w2 - w4 - w5 - w6;
    pg.text('#', M + w1 / 2, y + 13, { size: 8, bold: true, cor: COR.branco, align: 'center' }); pg.text('Material', M + w1 + 4, y + 13, { size: 8, bold: true, cor: COR.branco }); pg.text('Comprar de', M + w1 + wMat + 4, y + 13, { size: 8, bold: true, cor: COR.branco });
    pg.text('Qtd', M + w1 + wMat + w2 + w4 - 6, y + 13, { size: 8, bold: true, cor: COR.branco, align: 'right' }); pg.text('Preço unit.', M + CW - w6 - 6, y + 13, { size: 8, bold: true, cor: COR.branco, align: 'right' }); pg.text('Total', W - M - 8, y + 13, { size: 8, bold: true, cor: COR.branco, align: 'right' }); y += 20;
    comb.atribuicao.forEach((a, k) => {
      if (precisa(20 + 60)) { /* quebrou de página: segue sem repetir o cabeçalho (poucas linhas) */ }
      const it = itens.find(i => i.id === a.itemId), f = fornPor[a.fornId];
      if (k % 2) pg.rect(M, y, CW, 20, { fill: COR.zebra });
      pg.text(String(k + 1), M + w1 / 2, y + 13, { size: 8, cor: COR.mut, align: 'center' }); pg.text(it.nome, M + w1 + 4, y + 13, { size: 8.5, bold: true, max: wMat - 8 }); pg.text(f.nome, M + w1 + wMat + 4, y + 13, { size: 8.5, max: w2 - 8 });
      pg.text(qtdFmt(it.qtd) + ' ' + it.unidade, M + w1 + wMat + w2 + w4 - 6, y + 13, { size: 8.5, align: 'right' }); pg.text(brl(a.precoC), M + CW - w6 - 6, y + 13, { size: 8.5, align: 'right' }); pg.text(brl(a.totalC), W - M - 8, y + 13, { size: 8.5, bold: true, align: 'right' });
      pg.line(M, y + 20, W - M, y + 20, { cor: COR.linha, lw: 0.4 }); y += 20;
    });
    comb.usados.forEach(u => { precisa(20); pg.text(`Frete — ${u.nome}`, W - M - 100, y + 13, { size: 8.5, align: 'right', cor: COR.mut }); pg.text(u.freteC === 0 ? 'Grátis' : brl(u.freteC), W - M - 8, y + 13, { size: 8.5, align: 'right', bold: u.freteC === 0, cor: u.freteC === 0 ? COR.verde : COR.txt }); y += 18; });
    precisa(34); pg.rect(M, y + 2, CW, 28, { fill: '#f3dfa0', raio: 4 }); pg.text('TOTAL DA COMBINAÇÃO (materiais + fretes)', M + 12, y + 20, { size: 9.5, bold: true, cor: COR.ouroEsc }); pg.text(brl(comb.totalC), W - M - 10, y + 20, { size: 12, bold: true, cor: COR.ouroEsc, align: 'right' }); y += 36;
    if (comb.economiaVsUnicoC != null) { pg.text(comb.economiaVsUnicoC > 0 ? `Economia de ${brl(comb.economiaVsUnicoC)} sobre o melhor fornecedor único (${unico.nome}). Exige ${comb.usados.length} pedidos e ${comb.usados.length} entregas.` : 'Sem economia sobre o melhor fornecedor único.', M, y + 8, { size: 8.5, cor: COR.mut, max: CW }); y += 20; }
    if (comb.semCotacao.length) { pg.text('Fora da combinação (ninguém cotou): ' + comb.semCotacao.map(id => itens.find(i => i.id === id).nome).join(', '), M, y + 8, { size: 8, cor: COR.verm, max: CW }); y += 16; }
  }

  // ---- observações ----
  const obsF = forns.filter(f => f.obs);
  if (orc.obs || obsF.length) {
    secao('Observações');
    const linhas = []; if (orc.obs) quebrar(orc.obs, CW, 8.5, false).forEach(l => linhas.push({ t: l }));
    obsF.forEach(f => quebrar(`${f.nome}: ${f.obs}`, CW, 8.5, false).forEach((l, k) => linhas.push({ t: l, rec: k > 0 })));
    linhas.forEach(l => { precisa(14); pg.text(l.t, M, y + 8, { size: 8.5, cor: COR.txt }); y += 12; });
    y += 6;
  }
  precisa(30); pg.text('Valores informados pelos fornecedores; confirme preço, frete, prazo e validade da proposta antes de fechar a compra. O frete é o valor informado para a entrega do orçamento inteiro de cada fornecedor.', M, y + 8, { size: 7.5, cor: COR.mut, max: CW });

  // ---- rodapé em todas as páginas ----
  const total = pdf.paginas.length;
  pdf.paginas.forEach((p, i) => {
    p.line(M, H - 30, W - M, H - 30, { cor: COR.linha, lw: 0.6 });
    p.text(`Gerado pelo Império ERP em ${agora.toLocaleDateString('pt-BR')}${ctx.geradoPor ? ' por ' + ctx.geradoPor : ''}  ·  Orçamento nº ${num}`, M, H - 18, { size: 7.5, cor: COR.mut, max: CW - 90 });
    p.text(`Página ${i + 1} de ${total}`, W - M, H - 18, { size: 7.5, cor: COR.mut, align: 'right' });
  });
  return pdf.buffer();
}
module.exports = { gerar };
