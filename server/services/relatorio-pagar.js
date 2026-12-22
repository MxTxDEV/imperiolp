'use strict';
const { Pdf, largura } = require('./pdf');
const { hoje, toC, fromC } = require('../util');
const data = (s) => s.split('-').reverse().join('/');
const moeda = (n) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const campos = [
  'Vencimento',
  'Favorecido',
  'Valor (R$)',
  'Saldo (R$)',
  'Forma prevista',
  'Observação da parcela',
  'Histórico geral',
  'Descrição',
  'Parcela',
  'Situação',
  'Destinação do gasto',
  'Obra',
  'Conta prevista',
];
const valores = (c) => [
  data(c.vencimento),
  c.fornNome || '—',
  c.valor,
  c.saldo,
  c.formaPrevista,
  c.obs,
  c.historico,
  c.descricao,
  c.parcela + '/' + c.parcelas,
  c.situacao,
  c.destinoNome || '',
  c.obraNome || '',
  c.bancoPrevistoNome || '',
];
async function excel(rows) {
  const escrever = require('write-excel-file/node').default;
  const cab = campos.map((value) => ({ value, fontWeight: 'bold', backgroundColor: '#17263A', color: '#FFFFFF' }));
  const linhas = rows.map((r, i) =>
    valores(r).map((value, j) => ({
      value,
      wrap: true,
      alignVertical: 'top',
      backgroundColor: i % 2 ? '#EFF4F7' : '#FFFFFF',
      ...(j === 2 || j === 3
        ? { type: Number, format: '#,##0.00' }
        : j === 0
          ? { value: new Date(r.vencimento + 'T00:00:00Z'), type: Date, format: 'dd/mm/yyyy' }
          : { type: String }),
    })),
  );
  return escrever([
    {
      sheet: 'Contas a pagar',
      data: [cab, ...linhas],
      stickyRowsCount: 1,
      columns: [17, 34, 18, 18, 24, 40, 48, 40, 12, 15, 28, 28, 24].map((width) => ({ width })),
    },
  ]).toBuffer();
}
// Mantém inclusive números e referências longas em linhas de continuação.
function linhas(s, w) {
  const out = [];
  let l = '';
  for (const ch of String(s)) {
    if (ch === '\n' || largura(l + ch, 9, false) > w) {
      const i = ch === '\n' ? -1 : l.lastIndexOf(' ');
      out.push(i > 0 ? l.slice(0, i) : l);
      l = i > 0 ? l.slice(i + 1) : '';
    }
    if (ch !== '\n') l += ch;
  }
  return [...out, l];
}
function pdf(rows, f) {
  const doc = new Pdf({ titulo: 'Contas a pagar' }),
    navy = '#142439';
  const total = fromC(rows.reduce((s, c) => s + toC(c.saldo), 0));
  const xs = [25, 104, 268, 365, 480, 640, 818];
  let p, y;
  function pagina() {
    p = doc.pagina();
    p.rect(0, 0, 842, 70, { fill: navy });
    p.text('IMPÉRIO    /    FINANCEIRO', 25, 21, { size: 9, bold: true, cor: '#F4CA75' });
    p.text('Contas a pagar', 25, 51, { size: 21, bold: true, cor: '#FFFFFF' });
    p.text(rows.length + ' títulos   ·   Saldo a pagar', 815, 23, { align: 'right', cor: '#FFFFFF' });
    p.text(moeda(total), 815, 51, { size: 18, bold: true, align: 'right', cor: '#FFFFFF' });
    p.text(
      (f.venc_de || f.venc_ate
        ? 'Vencimentos' + (f.venc_de ? ' a partir de ' + data(f.venc_de) : '') + (f.venc_ate ? ' até ' + data(f.venc_ate) : '')
        : 'Todos os vencimentos') +
        '    /    ' +
        (f.situacao === 'EmAberto' ? 'Em aberto' : f.situacao || 'Todas as situações'),
      25,
      89,
      { cor: navy, max: 700 },
    );
    p.rect(24, 100, 794, 23, { fill: '#DEE7EF' });
    [
      'Vencimento',
      'Favorecido / descrição',
      'Valor / saldo',
      'Forma prevista',
      'Observação da parcela',
      'Histórico geral',
    ].forEach((t, j) => p.text(t, xs[j] + 4, 115, { bold: true, cor: navy }));
    p.text('Conferência de pagamentos    /    ' + data(hoje()), 25, 578, { cor: navy });
    p.text('Página ' + doc.paginas.length, 815, 578, { align: 'right', cor: navy });
    y = 123;
  }
  pagina();
  rows.forEach((c, i) => {
    const a = valores(c);
    const cols = [
      a[0] + '\n' + a[8] + ' · ' + a[9],
      a[1] + '\n' + c.descricao + (c.destinoNome || c.obraNome ? '\n' + (c.destinoNome || c.obraNome) : ''),
      moeda(c.valor) + '\n' + moeda(c.saldo),
      (a[4] || '—') + (c.bancoPrevistoNome ? '\n' + c.bancoPrevistoNome : ''),
      a[5],
      a[6],
    ].map((s, j) => linhas(s || '—', xs[j + 1] - xs[j] - 10));
    let n = Math.max(...cols.map((v) => v.length));
    if (y + Math.min(n * 12 + 12, 430) > 555) pagina();
    while (n) {
      const k = Math.min(n, Math.floor((555 - y - 12) / 12));
      if (k < 1) {
        pagina();
        continue;
      }
      const h = k * 12 + 12;
      if (i % 2) p.rect(24, y, 794, h, { fill: '#F1F5F9' });
      cols.forEach((col, j) =>
        col.splice(0, k).forEach((s, l) => p.text(s, xs[j] + 4, y + 14 + l * 12, { size: 9, cor: navy })),
      );
      y += h;
      n -= k;
    }
    p.line(24, y, 818, y);
  });
  return doc.buffer();
}
async function gerar(r, ext, f) {
  const x = ext === 'xlsx';
  return {
    __raw: true,
    status: 200,
    body: x ? await excel(r.itens) : pdf(r.itens, f),
    headers: {
      'Content-Type': x ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' : 'application/pdf',
      'Content-Disposition': 'attachment; filename="contas-a-pagar-' + hoje() + '.' + ext + '"',
      'Cache-Control': 'no-store',
    },
  };
}
module.exports = { gerar };
