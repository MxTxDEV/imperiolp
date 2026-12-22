'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { subir,U } = require('./helpers');
const { q } = require('../server/db');

test('Formas de pagamento, vínculos fixos e escolha na baixa', async t => {
  const api = await subir(), {admin:a,ok} = api;
  t.after(()=>api.fechar());
  const url = '/api/financeiro/formas';
  const longa = 'Transferência bancária para a conta da unidade comercial';
  const linhas = [{nome:longa,banco:'Banco São João'}, {nome:'Cheque',banco:'Banco Sao Joao'}, {nome:'Boleto',banco:''}];
  const leitor = await api.usuario('Consulta',['financeiro:ver']);
  assert.equal((await leitor.post(url,{linhas})).status,403);
  const id = (await ok(a.post('/api/bancos',{nome:'Banco São João',tipo:'Banco',saldoInicial:123}))).id;
  assert.deepEqual(await ok(a.post(url,{linhas})),{novas:3,contas:0});
  assert.deepEqual(await ok(a.post(url,{linhas})),{novas:0,contas:0});
  assert.equal(await q.val('SELECT saldoInicialC FROM bancos WHERE id=?',id),12300);
  assert.equal((await a.post(url,{linhas:[{nome:'Teste',banco:'Novo'},{nome:'Cheque',banco:'Novo'}]})).status,409);
  assert.equal(await q.val("SELECT COUNT(*) FROM bancos WHERE nome='Novo'"),0);
  const dados = {tipo:'Pagar',catId:'cat_outrasdsp',descricao:'Despesa',valor:10,vencimento:U.hoje()};
  const { ids } = await ok(a.post('/api/contas',dados));
  const baixar = d=>a.post('/api/contas/'+ids[0]+'/liquidar',d);
  assert.equal((await baixar({forma:longa,bancoId:'banco_caixa'})).status,422);
  assert.equal((await baixar({forma:'Boleto'})).status,422);
  await ok(baixar({forma:longa}));
  assert.deepEqual(await q.one('SELECT forma,bancoId FROM liquidacoes'),{forma:longa,bancoId:id});
  for (const bancoId of [id,'banco_caixa']) await ok(a.post('/api/contas',{...dados,jaPago:{forma:'Boleto',bancoId}}));
  assert.equal(await q.val("SELECT COUNT(DISTINCT bancoId) FROM liquidacoes WHERE forma='Boleto'"),2);
  assert.equal(await q.val("SELECT bancoId FROM formasPagamento WHERE nome='Boleto'"),null);
  const backup = await ok(a.get('/api/backup/exportar'));
  await ok(a.f('POST','/api/backup/importar',backup));
  await ok(a.post('/api/auth/login',{email:'admin@teste.com',senha:'SenhaForte123'}));
  assert.equal((await ok(a.get('/api/dataset'))).formasPagamento.length,3);
});

test('Formas de pagamento pela tela: cadastrar, editar, inativar e excluir preservando o histórico', async t => {
  const api = await subir(), {admin:a,ok} = api;
  t.after(()=>api.fechar());
  const url = '/api/financeiro/formas', forma = async nome => (await ok(a.get(url))).find(f=>f.nome===nome);
  const banco = (await ok(a.post('/api/bancos',{nome:'Banco A',tipo:'Banco',saldoInicial:0}))).id;
  const outro = (await ok(a.post('/api/bancos',{nome:'Banco B',tipo:'Banco',saldoInicial:0}))).id;
  const { id } = await ok(a.post(url+'/nova',{nome:'  PIX   Banco A ',bancoId:banco}));
  const livre = await ok(a.post(url+'/nova',{nome:'Dinheiro'}));
  assert.deepEqual([(await forma('PIX Banco A')).bancoNome,(await forma('Dinheiro')).bancoId],['Banco A',null]);
  for (const d of [{nome:''},{nome:'pix banco a'},{nome:'Nova',bancoId:'nao_existe'},{nome:'x'.repeat(121)}]) assert.equal((await a.post(url+'/nova',d)).status,422);

  // permissões separadas
  const leitor = await api.usuario('Consulta',['financeiro:ver']);
  assert.equal((await leitor.get(url)).status,200);
  assert.equal((await leitor.post(url+'/nova',{nome:'Teste'})).status,403);
  assert.equal((await leitor.put(url+'/'+id,{nome:'Teste',versao:1})).status,403);
  assert.equal((await leitor.post(url+'/'+id+'/inativar',{versao:1})).status,403);
  assert.equal((await leitor.f('DELETE',url+'/'+id)).status,403);

  // uma baixa feita e um título em aberto com a mesma forma prevista
  const conta = async () => (await ok(a.post('/api/contas',{tipo:'Pagar',catId:'cat_outrasdsp',descricao:'Despesa',valor:10,vencimento:U.hoje()}))).ids[0];
  const paga = await conta(), aberta = await conta(), parcial = await conta();
  for (const c of [paga,aberta,parcial]) await q.run("UPDATE contas SET formaPrevista='PIX Banco A' WHERE id=?",c);
  await ok(a.post(`/api/contas/${paga}/liquidar`,{forma:'PIX Banco A'}));
  await ok(a.post(`/api/contas/${parcial}/liquidar`,{forma:'PIX Banco A',valor:4}));
  assert.equal((await forma('PIX Banco A')).usos,5);

  // editar nome e conta: o que já foi baixado não muda
  assert.equal((await a.put(url+'/'+id,{nome:'Dinheiro',bancoId:null,versao:1})).status,422);
  await ok(a.put(url+'/'+id,{nome:'PIX Banco B',bancoId:outro,versao:1}));
  assert.equal((await a.put(url+'/'+id,{nome:'Outro',versao:1})).status,409);
  assert.deepEqual(await q.all('SELECT DISTINCT forma,bancoId FROM liquidacoes'),[{forma:'PIX Banco A',bancoId:banco}]);
  const previstas = Object.fromEntries((await q.all('SELECT id,formaPrevista FROM contas')).map(c=>[c.id,c.formaPrevista]));
  assert.deepEqual([previstas[paga],previstas[aberta],previstas[parcial]],['PIX Banco A','PIX Banco B','PIX Banco B']);

  // usada: não exclui, inativa; some das escolhas, não aceita baixa e a importação não a reativa em silêncio
  assert.equal((await a.f('DELETE',url+'/'+id)).status,409);
  await ok(a.post(url+'/'+id+'/inativar',{versao:2}));
  assert.equal((await ok(a.get('/api/dataset'))).formasPagamento.some(f=>f.id===id),false);
  assert.equal((await a.post(`/api/contas/${aberta}/liquidar`,{forma:'PIX Banco B'})).status,422);
  assert.equal((await a.post(url,{linhas:[{nome:'PIX Banco B',banco:'Banco B'}]})).status,409);
  assert.equal(await q.val('SELECT COUNT(*) FROM liquidacoes'),2);
  await ok(a.post(url+'/'+id+'/reativar',{versao:3}));
  await ok(a.post(`/api/contas/${aberta}/liquidar`,{forma:'PIX Banco B'}));

  // nunca usada: exclui
  await ok(a.f('DELETE',url+'/'+livre.id));
  assert.equal(await forma('Dinheiro'),undefined);
  assert.equal((await a.f('DELETE',url+'/'+livre.id)).status,404);
});
