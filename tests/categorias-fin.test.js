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
    ['Receita', 2],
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

test('Plano da planilha e vínculo das subcategorias', async (t) => {
  const api = await subir();
  t.after(() => api.fechar());
  const { admin: a, ok } = api,
    base = '/api/categoriasFin';
  const todas = (await ok(a.get(base + '?tamanho=200'))).itens;
  assert.equal(todas.length, 148, '33 de receita + 115 de despesa');
  const desp = todas.filter((c) => c.tipo === 'Despesa');
  assert.equal(desp.length, 115);
  assert.equal(desp.filter((c) => !c.principalId).length, 10);
  assert.ok(desp.every((c) => c.dreDespesa !== 'Despesas sem grupo'));
  const agua = desp.find((c) => c.nome === 'Água');
  assert.equal(todas.find((c) => c.id === agua.principalId).nome, 'Despesas Administrativas');
  assert.equal(desp.find((c) => c.nome === 'IRPJ').dreDespesa, 'IR e CSLL');
  assert.equal(desp.find((c) => c.nome === 'Compra de Insumos e Matéria-Prima').dreDespesa, 'Não Exibir no DRE');
  assert.equal(desp.find((c) => c.nome === 'Tarifas Bancárias').dreDespesa, 'Despesa Financeira');
  const itens = todas.filter((c) => c.tipo === 'Receita');
  const grupos = itens.filter((c) => !c.principalId);
  assert.deepEqual(
    grupos.map((p) => [p.nome, itens.filter((c) => c.principalId === p.id).length]),
    [
      ['Receitas Operacionais', 8],
      ['Receitas Financeiras', 7],
      ['Outras Receitas', 4],
      ['Movimentações Patrimoniais - Não DRE', 10],
    ],
  );
  const pai = itens.find((c) => c.nome === 'Receitas Operacionais'),
    filha = itens.find((c) => c.nome === 'Chalé');
  assert.equal(filha.principalId, pai.id);
  assert.equal((await a.put(base + '/' + pai.id, { versao: pai.versao, principalId: filha.id })).status, 422);
  assert.equal((await a.post(base + '/' + pai.id + '/arquivar')).status, 409);
  assert.equal((await a.post(base, { tipo: 'Despesa', nome: 'Inválida', principalId: pai.id })).status, 422);
  const { id } = await ok(a.post(base, { tipo: 'Receita', nome: 'Modelo personalizado', principalId: pai.id }));
  assert.equal((await ok(a.get(base + '/' + id))).dreReceita, pai.dreReceita);
  const conta = await ok(
    a.post('/api/contas', {
      tipo: 'Receber',
      descricao: 'Casa teste',
      valor: 550,
      vencimento: '2026-01-01',
      competencia: '2026-01-01',
      catId: filha.id,
    }),
  );
  assert.equal((await ok(a.get('/api/contas/' + conta.ids[0]))).catNome, 'Receitas Operacionais › Chalé');
  assert.equal(
    (await ok(a.get('/api/financeiro/dre?de=2026-01-01&ate=2026-01-31'))).itens[0].nome,
    'Receitas Operacionais › Chalé',
  );
  const backup = await ok(a.get('/api/backup/exportar'));
  await ok(a.post('/api/backup/importar', backup));
});
