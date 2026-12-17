'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { subir } = require('./helpers');

test('Categoria compartilhada mantém natureza nos filtros, lançamentos e DRE', async (t) => {
  const api = await subir();
  t.after(() => api.fechar());
  const { admin: a, ok } = api,
    base = '/api/categoriasFin';
  const { id } = await ok(a.post(base, { nome: 'Estorno especial', tipo: 'Receita' }));
  const url = base + '/' + id;
  const conta = (tipo, valor, catId = id) =>
    a.post('/api/contas', {
      descricao: 'Operação teste',
      tipo,
      valor,
      catId,
      vencimento: '2026-03-10',
      competencia: '2026-02-01',
    });
  assert.equal((await conta('Pagar', 30)).status, 422);
  await ok(conta('Receber', 90));
  await ok(a.put(url, { versao: 1, tipo: 'Receita e Despesa', dreReceita: 'Outras Receitas', dreDespesa: 'Outras Despesas' }));
  await ok(conta('Pagar', 30));
  const outra = await ok(a.post(base, { nome: 'Estorno simples', tipo: 'Despesa', dreDespesa: 'Não Exibir no DRE' }));
  await ok(conta('Pagar', 100, outra.id));
  for (const [tipo, total] of [
    ['Receita', 1],
    ['Despesa', 2],
    ['Receita e Despesa', 1],
  ]) {
    const query = '?busca=ESTORNO&tipo=' + encodeURIComponent(tipo);
    const lista = await ok(a.get(base + query));
    assert.equal(Number(lista.total), total);
    assert.ok(lista.itens.some((x) => x.id === id));
    assert.match((await ok(a.get(base + '/exportar.csv' + query))).toString(), /Estorno especial/);
  }
  assert.equal((await a.put(url, { versao: 2, tipo: 'Receita' })).status, 422);
  const dre = await ok(a.get('/api/financeiro/dre?de=2026-02-01&ate=2026-02-28'));
  assert.equal(dre.resultado, 60);
  assert.deepEqual(
    dre.itens.map((x) => [x.catId, x.natureza, x.grupo, x.valor]),
    [
      [id, 'Receita', 'Outras Receitas', 90],
      [id, 'Despesa', 'Outras Despesas', 30],
    ],
  );
});
