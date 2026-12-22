'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { subir } = require('./helpers');

test('Importar funcionários: prévia não grava, não duplica, completa vazios e avisa documento inválido', async t => {
  const api = await subir(), { admin: a, ok } = api;
  t.after(() => api.fechar());
  const url = '/api/funcionarios/importar', todos = async () => (await ok(a.get('/api/funcionarios?tamanho=100'))).itens;
  const obra = (await ok(a.post('/api/obras', { nome: 'Residencial Teste', inicio: '2026-01-05', previsao: '2026-12-20' }))).id;
  await ok(a.post('/api/funcionarios', { nome: 'José da Silva', cargo: 'Mestre', vinculo: 'CLT' }));
  const lista = [
    { nome: ' JOSE  DA SILVA ', cpf: '529.982.247-25', cargo: 'Pedreiro', vinculo: 'CLT ', status: 'Ativo ', telefone: '31 9864-4054' },
    { nome: 'Ana Corretora', cpf: '111.444.777-35', cnpj: '11.222.333/0001-81', cargo: 'Corretora', vinculo: 'Corretor ', unidade: 'Imobiliária Teste', email: 'Ana@Teste.com', creci: '65274', obra: 'residencial teste', salario: 1500.5, admissao: '2026-01-10' },
    { nome: 'Bruno Terceiro', cpf: '111.111.111-11', vinculo: 'Terceiro', obra: 'Não existe' },
    { nome: 'Bruno Terceiro', vinculo: 'Terceiro' },
  ];
  const previa = await ok(a.post(url, { lista, simular: true }));
  assert.deepEqual([previa.novos, previa.completados, previa.existentes], [2, 1, 1]);
  assert.equal(previa.itens[2].avisos.length, 2);
  assert.equal((await todos()).length, 1, 'a prévia não grava');
  const { itens, ...r } = await ok(a.post(url, { lista }));
  assert.deepEqual([r, itens], [{ novos: 2, completados: 1, existentes: 1 }, previa.itens]);
  const p = Object.fromEntries((await todos()).map(f => [f.nome, f]));
  assert.deepEqual([p['José da Silva'].cpf, p['José da Silva'].cargo, p['José da Silva'].telefone], ['52998224725', 'Mestre', '3198644054'], 'completa o vazio e preserva o que havia');
  const ana = p['Ana Corretora'];
  assert.deepEqual([ana.vinculo, ana.cnpj, ana.unidade, ana.creci, ana.email, ana.obraId, ana.salario, ana.admissao, ana.status], ['Corretor', '11222333000181', 'Imobiliária Teste', '65274', 'ana@teste.com', obra, 1500.5, '2026-01-10', 'Ativo']);
  assert.ok(!p['Bruno Terceiro'].cpf);
  // de novo: nada muda; com o CPF corrigido, completa
  assert.deepEqual((({ novos, completados }) => [novos, completados])(await ok(a.post(url, { lista }))), [0, 0]);
  assert.equal((await ok(a.post(url, { lista: [{ nome: 'Bruno Terceiro', cpf: '390.533.447-05', vinculo: 'Terceiro' }] }))).completados, 1);
  // mesmo nome com outro CPF é outra pessoa
  assert.equal((await ok(a.post(url, { lista: [{ nome: 'Bruno Terceiro', cpf: '123.456.789-09', vinculo: 'Terceiro' }] }))).novos, 1);
  // um erro desfaz tudo
  const antes = (await todos()).length;
  assert.equal((await a.post(url, { lista: [{ nome: 'Novo Um' }, { nome: 'Novo Dois', vinculo: 'Sócio' }] })).status, 400);
  assert.equal((await todos()).length, antes);
  // permissões: sem criar não importa; sem salário o valor não entra
  const leitor = await api.usuario('Leitor', ['funcionarios:ver']);
  assert.equal((await leitor.post(url, { lista, simular: true })).status, 403);
  const rh = await api.usuario('RH', ['funcionarios:ver', 'funcionarios:criar']);
  assert.match((await ok(rh.post(url, { lista: [{ nome: 'Carla RH', salario: 100 }] }))).itens[0].avisos[0], /Salário/);
  assert.equal((await a.post('/api/funcionarios', { nome: 'CNPJ errado', cnpj: '529.982.247-25' })).status, 422);
});
