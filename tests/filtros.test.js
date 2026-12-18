'use strict';
// Busca e filtros das listas de cadastro (crud.js): busca sem acento e por várias palavras, CPF digitado com máscara,
// nome do vínculo (obra, motorista), várias escolhas, "(vazio)", faixas de valor, "contém" e sugestões de valores.
const test = require('node:test'); const assert = require('node:assert/strict');
const { subir } = require('./helpers');

test('filtros: busca e filtros das listas', async t => {
  const S = await subir(); t.after(() => S.fechar()); const { admin, ok } = S;
  const imv = d => ok(admin.post('/api/imoveis', { tipo: 'Terreno', status: 'Disponível', ...d }));
  const a = (await imv({ nome: 'Lote São José', cidade: 'Florianópolis', bairro: 'Córrego Grande', uf: 'SC', valorAquisicao: 150000, aquisicao: '2024-03-10' })).id;
  const b = (await imv({ nome: 'Casa da Praia', tipo: 'Casa', status: 'Alugado', cidade: 'Garopaba', uf: 'SC', valorAquisicao: 480000, valorGasto: 20000, aquisicao: '2025-07-01' })).id;
  const c = (await imv({ nome: 'Galpão Industrial', tipo: 'Galpão', status: 'Em uso', cidade: 'Florianópolis', valorAquisicao: 900000 })).id;
  const ids = async qs => (await ok(admin.get('/api/imoveis?' + qs))).itens.map(i => i.id).sort();

  await t.test('lista sem filtro nenhum continua respondendo tudo', async () => {
    assert.deepEqual(await ids(''), [a, b, c].sort());
  });
  await t.test('busca ignora acento e maiúscula e junta palavras', async () => {
    assert.deepEqual(await ids('busca=sao jose'), [a]);
    assert.deepEqual(await ids('busca=FLORIANOPOLIS'), [a, c].sort());
    assert.deepEqual(await ids('busca=corrego'), [a], 'bairro entra na busca');
    assert.deepEqual(await ids('busca=florianopolis galpao'), [c], 'todas as palavras precisam aparecer');
    assert.deepEqual(await ids('busca=' + encodeURIComponent('50%')), [], '% é texto, não curinga');
  });
  await t.test('várias escolhas, contém e vazio', async () => {
    assert.deepEqual(await ids('tipo=' + encodeURIComponent('Casa|Galpão')), [b, c].sort());
    assert.deepEqual(await ids('status=Alugado'), [b]);
    assert.deepEqual(await ids('cidade=' + encodeURIComponent('Garopaba|Florianópolis')), [a, b, c].sort());
    assert.deepEqual(await ids('cidade_txt=floria'), [a, c].sort());
    assert.deepEqual(await ids('uf=__vazio'), [c]);
    assert.deepEqual(await ids('uf=' + encodeURIComponent('SC|__vazio')), [a, b, c].sort());
  });
  await t.test('faixa de valor (em reais) e de data', async () => {
    assert.deepEqual(await ids('valorTotal_min=200000'), [b, c].sort());
    assert.deepEqual(await ids('valorTotal_min=200000&valorTotal_max=500000'), [b], 'total = compra + gasto');
    assert.deepEqual(await ids('valorTotal_max=' + encodeURIComponent('150000,00')), [a], 'vírgula decimal');
    assert.deepEqual(await ids('aquisicao_de=2025-01-01'), [b]);
    assert.deepEqual(await ids('aquisicao_ate=2024-12-31'), [a]);
    assert.deepEqual(await ids('valorTotal_min=abc'), [a, b, c].sort(), 'número inválido é ignorado');
  });
  await t.test('sugestões de valores do campo', async () => {
    const v = await ok(admin.get('/api/imoveis/valores?campo=cidade'));
    assert.deepEqual(v[0], { v: 'Florianópolis', n: 2 });
    assert.deepEqual((await ok(admin.get('/api/imoveis/valores?campo=cidade&q=garo'))).map(x => x.v), ['Garopaba']);
    assert.equal((await admin.get('/api/imoveis/valores?campo=valorTotal')).status, 400);
    assert.equal((await admin.get('/api/imoveis/valores?campo=naoExiste')).status, 400);
    const leitor = await S.usuario('Só obras', ['obras:ver']);
    assert.equal((await leitor.get('/api/imoveis/valores?campo=cidade')).status, 403);
  });

  await t.test('CPF com máscara, telefone e nome do vínculo', async () => {
    const cli = (await ok(admin.post('/api/clientes', { nome: 'Ana Conceição', documento: '529.982.247-25', telefone: '(48) 99999-1234' }))).id;
    const ids2 = async (ent, qs) => (await ok(admin.get(`/api/${ent}?` + qs))).itens.map(i => i.id);
    assert.deepEqual(await ids2('clientes', 'busca=' + encodeURIComponent('529.982')), [cli]);
    assert.deepEqual(await ids2('clientes', 'busca=52998224725'), [cli]);
    assert.deepEqual(await ids2('clientes', 'busca=' + encodeURIComponent('99999-1234')), [cli]);
    assert.deepEqual(await ids2('clientes', 'busca=conceicao'), [cli]);
    const obra = (await ok(admin.post('/api/obras', { nome: 'Residencial Açores', inicio: '2026-01-05', previsao: '2026-12-20' }))).id;
    const mot = (await ok(admin.post('/api/funcionarios', { nome: 'João Motorista', cargo: 'Motorista' }))).id;
    const vei = (await ok(admin.post('/api/veiculos', { tipo: 'Caminhão', placa: 'QWE1A23', marca: 'Volvo', modelo: 'FH', situacao: 'Em uso', motoristaId: mot, obraId: obra }))).id;
    await ok(admin.post('/api/veiculos', { tipo: 'Carro', placa: 'RTY4B56', marca: 'Fiat', modelo: 'Strada' }));
    assert.deepEqual(await ids2('veiculos', 'busca=acores'), [vei], 'nome da obra');
    assert.deepEqual(await ids2('veiculos', 'busca=joao'), [vei], 'nome do motorista');
    assert.deepEqual(await ids2('veiculos', 'motoristaId=__vazio'), (await ids2('veiculos', 'busca=strada')));
    assert.deepEqual(await ids2('veiculos', 'situacao=' + encodeURIComponent('Em uso|Parado')), [vei]);
  });

  await t.test('campo com permissão própria não filtra nem sugere para quem não pode', async () => {
    const def = require('../server/entities').ENTIDADES.funcionarios;
    const [k] = Object.entries(def.campos).find(([, d]) => d.perm && d.t === 'money') || [];
    if (!k) return;
    await ok(admin.post('/api/funcionarios', { nome: 'Pedreiro Caro', cargo: 'Pedreiro', [k]: 9000 }));
    await ok(admin.post('/api/funcionarios', { nome: 'Servente', cargo: 'Servente', [k]: 2000 }));
    const sem = await S.usuario('Equipe', ['funcionarios:ver']);
    const tot = async (u, qs) => (await ok(u.get('/api/funcionarios?' + qs))).total;
    assert.equal(await tot(admin, k + '_min=5000'), (await tot(admin, 'busca=caro')));
    assert.equal(await tot(sem, k + '_min=5000'), await tot(sem, ''), 'filtro ignorado sem a permissão do campo');
  });
});
