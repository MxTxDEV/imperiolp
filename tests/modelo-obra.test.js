'use strict';
// Modelo padrão de obra configurável: quem edita, validação, prazos proporcionais aos dias, materiais e mão de obra.
const test = require('node:test'); const assert = require('node:assert/strict');
const { subir, massa, U } = require('./helpers');
const { distribuirPrazos } = require('../server/services/obras');

test('modelo de obra: prazos proporcionais cabem na obra', () => {
  assert.deepEqual(distribuirPrazos('2026-01-01', '2026-01-10', [1, 1]), [['2026-01-01', '2026-01-05'], ['2026-01-06', '2026-01-10']]);
  assert.deepEqual(distribuirPrazos('2026-01-01', '2026-01-10', [4, 1]), [['2026-01-01', '2026-01-08'], ['2026-01-09', '2026-01-10']]);
  const curta = distribuirPrazos('2026-01-01', '2026-01-02', [1, 1, 1, 1]);
  for (const [a, b] of curta) assert.ok(a <= b && a >= '2026-01-01' && b <= '2026-01-02', 'obra mais curta que os passos');
  assert.equal(curta[3][1], '2026-01-02');
});

test('modelo de obra: configurar e aplicar', async t => {
  const S = await subir(); t.after(() => S.fechar()); const { admin, ok } = S; const M = await massa(S);
  const passosDa = async id => (await ok(admin.get('/api/dataset'))).obras.find(o => o.id === id).passos;
  const novaObra = async (nome, extra) => (await ok(admin.post('/api/obras', { nome, empId: M.emp, orcamento: 100000, inicio: '2027-01-01', previsao: '2027-04-10', ...extra }))).id;

  await t.test('sem configuração vale o modelo original', async () => {
    const m = await ok(admin.get('/api/modelo-passos'));
    assert.equal(m.personalizado, false); assert.equal(m.passos.length, 13); assert.equal(m.original.length, 13);
    const i = m.passos.findIndex(p => p.nome === 'Obra sem acabamento');
    assert.deepEqual([m.passos[i - 1].nome, m.passos[i + 1].nome], ['70% finalizado', 'Início do acabamento']);
    assert.equal((await passosDa(M.obra)).length, 13, 'massa usa o modelo ao criar a obra');
  });
  await t.test('valida a lista', async () => {
    assert.equal((await admin.put('/api/modelo-passos', { passos: [] })).status, 422);
    const r = await admin.put('/api/modelo-passos', { passos: [{ nome: 'x', dias: 0, peso: 101, extra: -1 }, { nome: 'Fundação', dias: 5, mats: [{ matId: 'nao-existe', qtd: 1 }] }] });
    assert.equal(r.status, 422);
    for (const k of ['passos.0.nome', 'passos.0.dias', 'passos.0.peso', 'passos.0.extra', 'passos.1.mats']) assert.ok(r.dados.erros[k], k);
  });
  await t.test('só quem edita passos muda o modelo', async () => {
    const leitor = await S.usuario('Leitor de obras', ['obras:ver', 'andamento:ver']);
    assert.equal((await leitor.get('/api/modelo-passos')).status, 200);
    assert.equal((await leitor.put('/api/modelo-passos', { passos: [{ nome: 'Fundação', dias: 1 }] })).status, 403);
  });
  await t.test('modelo salvo vira os passos das obras novas', async () => {
    const m = await ok(admin.put('/api/modelo-passos', { passos: [
      { nome: '  Limpeza  do terreno ', dias: 10, peso: 1 },
      { nome: 'Fundação', dias: 30, peso: 3, extra: 12500.5, obs: 'Sapata corrida', mats: [{ matId: M.cim, qtd: 80 }, { matId: M.areia, qtd: 6.5 }] },
      { nome: 'Alvenaria', dias: 60, peso: 2 },
    ] }));
    assert.equal(m.personalizado, true); assert.equal(m.passos[0].nome, 'Limpeza do terreno');
    assert.deepEqual(m.passos[1].mats.map(x => [x.nome, x.qtd]), [['Cimento', 80], ['Areia', 6.5]]);
    // pelo botão "Usar modelo padrão"
    const o1 = await novaObra('Obra do modelo');
    await ok(admin.post(`/api/obras/${o1}/passos/modelo`));
    const ps = await passosDa(o1);
    assert.deepEqual(ps.map(p => [p.nome, p.peso]), [['Limpeza do terreno', 1], ['Fundação', 3], ['Alvenaria', 2]]);
    assert.equal(ps[0].ini, '2027-01-01'); assert.equal(ps[2].fim, '2027-04-10');
    assert.equal(ps[0].fim, '2027-01-10', '100 dias de obra: 10% para o primeiro passo');
    assert.equal(ps[1].ini, '2027-01-11'); assert.equal(ps[1].fim, '2027-02-09');
    assert.equal(ps[1].extra, 12500.5); assert.equal(ps[1].obs, 'Sapata corrida'); assert.equal(ps[1].mats.length, 2);
    assert.equal((await admin.post(`/api/obras/${o1}/passos/modelo`)).status, 409, 'não aplica duas vezes');
    // pela opção "Criar os passos padrão" do cadastro
    const o2 = await novaObra('Obra pelo cadastro', { usarModelo: true });
    assert.equal((await passosDa(o2)).length, 3);
    // a obra que já tinha passos não muda
    assert.equal((await passosDa(M.obra)).length, 13);
  });
  await t.test('material arquivado depois fica de fora ao aplicar', async () => {
    const mat = await ok(admin.get('/api/materiais/' + M.areia));
    await ok(admin.post(`/api/materiais/${M.areia}/arquivar`, { versao: mat.versao }));
    const m = await ok(admin.get('/api/modelo-passos'));
    assert.equal(m.passos[1].mats.find(x => x.matId === M.areia).ativo, false, 'a tela mostra que está arquivado');
    const o3 = await novaObra('Obra sem areia', { usarModelo: true });
    assert.deepEqual((await passosDa(o3))[1].mats.map(x => x.matId), [M.cim]);
    assert.equal((await admin.put('/api/modelo-passos', { passos: [{ nome: 'Fundação', dias: 3, mats: [{ matId: M.areia, qtd: 1 }] }] })).status, 422, 'não salva material arquivado');
  });
});
