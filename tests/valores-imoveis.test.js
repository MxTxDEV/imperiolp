const { subir } = require('./helpers');
const test = require('node:test');
const assert = require('node:assert/strict');

test('Imóveis próprios · custo total em centavos, edição, CSV e restauração', async t => {
  const api = await subir();
  t.after(() => api.fechar());
  const { admin: a, ok } = api, path = '/api/imoveis';
  const { id } = await ok(a.post(path, { nome: 'Casa', valorAquisicao: 100.1, valorEstimado: 999 }));
  const ler = () => ok(a.get(path + '/' + id));
  assert.equal((await ler()).valorTotal, 100.1);
  assert.equal((await a.put(path + '/' + id, { versao: 1, valorGasto: -1 })).status, 422);
  await ok(a.put(path + '/' + id, { versao: 1, valorGasto: 0.2, valorTotal: 500 }));
  assert.equal((await ler()).valorTotal, 100.3);
  await ok(a.post(path, { nome: 'Outro', valorAquisicao: 9 }));
  assert.equal((await ok(a.get(path + '?ordem=valorTotal&dir=desc'))).itens[0].id, id);
  const csv = (await ok(a.get(path + '/exportar.csv'))).toString();
  assert.match(csv, /"100,10";"0,20";"100,30"/);
  const backup = await ok(a.get('/api/backup/exportar'));
  await ok(a.post('/api/backup/importar', backup));
  await ok(a.post('/api/auth/login', {email: 'admin@teste.com', senha: 'SenhaForte123'}));
  assert.equal((await ler()).valorTotal, 100.3);
  assert.equal((await ler()).valorEstimado, 999);
});
