'use strict';
const { Pdf, quebrar } = require('../pdf');
const { notFound } = require('../../util');
const moeda = (c) => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
function comprovante(d, lote) {
  const itens = d.movs.filter((x) => x.loteDevolucao === lote && x.tipo === 'Devolução');
  if (!itens.length) throw notFound('Devolução não encontrada.');
  const pdf = new Pdf({ largura: 595, altura: 842, titulo: 'Devolução de mercadorias' });
  const primeira = itens[0];
  let pg,
    y,
    total = 0;
  function pagina() {
    pg = pdf.pagina();
    pg.rect(0, 0, 595, 75, { fill: '#14283e' });
    pg.text('Devolução de mercadorias', 32, 34, { size: 18, bold: true, cor: '#ffffff' });
    pg.text(
      lote + '   /   ' + primeira.data.split('-').reverse().join('/') + (primeira.estornada ? '   /   ESTORNADA' : ''),
      32,
      56,
      { size: 10, cor: '#f4cf82' },
    );
    pg.text('Fornecedor: ' + d.fornecedor + '   ' + d.documento, 32, 104, { size: 11, bold: true, max: 530 });
    pg.text('NF-e ' + d.numero + '   /   Chave ' + d.chave, 32, 124, { size: 10, max: 530 });
    pg.text('CNPJ destinatário da nota: ' + d.cnpj, 32, 142, { size: 10 });
    y = 165;
    for (const s of quebrar('Motivo: ' + primeira.motivo, 525, 10, false, 8)) {
      pg.text(s, 32, y, { size: 10 });
      y += 14;
    }
    y += 18;
    for (const [label, x] of [
      ['Material', 32],
      ['Quantidade', 333],
      ['Custo unitário', 422],
      ['Total', 515],
    ])
      pg.text(label, x, y, { size: 9, bold: true });
    y += 22;
    pg.text('Controle interno de estoque. Sem valor fiscal. Não substitui a NF-e de devolução.', 32, 810, { size: 9 });
    pg.text(String(pdf.paginas.length), 560, 810, { size: 9, align: 'right' });
  }
  pagina();
  for (const m of itens) {
    if (y > 724) pagina();
    const valor = Math.round(m.qtd * m.custoUnitC);
    total += valor;
    pg.line(32, y - 14, 563, y - 14, { cor: '#dce2ed' });
    pg.text(m.itemNota + ' · ' + m.nome, 32, y, { size: 10, max: 285 });
    pg.text(m.qtd.toLocaleString('pt-BR') + ' ' + m.unidade, 333, y, { size: 10, max: 77 });
    pg.text(moeda(m.custoUnitC), 422, y, { size: 10, max: 73 });
    pg.text(moeda(valor), 563, y, { size: 10, max: 64, align: 'right' });
    y += 25;
  }
  pg.text('Total do movimento   ' + moeda(total), 563, y + 10, { size: 12, bold: true, align: 'right' });
  return {
    __raw: true,
    body: pdf.buffer(),
    headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': 'attachment; filename="devolucao.pdf"' },
  };
}
module.exports = { comprovante };
