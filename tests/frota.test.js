'use strict';
const test = require('node:test'); const assert = require('node:assert/strict');
const { subir, massa, U } = require('./helpers');
const F = require('../server/services/frota');

test('frota: placa, RENAVAM e chassi', () => {
  assert.ok(F.placaOk('ABC1234') && F.placaOk('ABC1D23')); assert.ok(!F.placaOk('AB12345') && !F.placaOk('ABC12345'));
  assert.equal(F.limpaPlaca(' abc-1234 '), 'ABC1234');
  assert.ok(F.renavamOk('14283256656')); assert.ok(!F.renavamOk('14283256657')); assert.ok(!F.renavamOk('11111111111')); assert.ok(!F.renavamOk('1428325665'));
  assert.ok(F.chassiOk('9BWZZZ377VT004251')); assert.ok(!F.chassiOk('9BWZZZ377VT00425')); assert.ok(!F.chassiOk('9BWZZZ377VT00425O'), 'sem O');
});

test('frota: cadastro de veículos, documentos privados e vencimentos', async t => {
  const S = await subir(); t.after(() => S.fechar()); const { admin, ok } = S; const M = await massa(S), hoje = U.hoje();
  const fun = (await ok(admin.post('/api/funcionarios', { nome: 'Motorista Teste', cargo: 'Motorista' }))).id;
  const base = { tipo: 'Caminhão', marca: 'Volvo', modelo: 'VM 270', anoFabricacao: 2021, anoModelo: 2022 };
  let vid;

  await t.test('valida e normaliza placa, RENAVAM, chassi, anos e uso', async () => {
    const r = await admin.post('/api/veiculos', { ...base, placa: 'XX12', renavam: '14283256657', chassi: 'CURTO', anoModelo: 2025, situacao: 'Em uso' });
    assert.equal(r.status, 422);
    for (const k of ['placa', 'renavam', 'chassi', 'anoModelo', 'situacao']) assert.ok(r.dados.erros[k], k);
    assert.ok((await admin.post('/api/veiculos', { ...base })).dados.erros.placa, 'veículo de rua precisa de placa');
    vid = (await ok(admin.post('/api/veiculos', { ...base, placa: 'abc-1d23', renavam: '14283256656', chassi: '9bwzzz377vt004251', situacao: 'Em uso', motoristaId: fun, obraId: M.obra,
      licenciamentoVence: U.addDays(hoje, -3), seguroVence: U.addDays(hoje, 10), ipvaVence: U.addDays(hoje, 200), valorFipe: 350000.5 }))).id;
    const v = await ok(admin.get('/api/veiculos/' + vid));
    assert.equal(v.placa, 'ABC1D23'); assert.equal(v.chassi, '9BWZZZ377VT004251'); assert.equal(v.valorFipe, 350000.5);
    const dup = await admin.post('/api/veiculos', { ...base, placa: 'ABC1D23', renavam: '14283256656', chassi: '9BWZZZ377VT004251' });
    assert.equal(dup.status, 422); for (const k of ['placa', 'renavam', 'chassi']) assert.match(dup.dados.erros[k], /já está cadastrad/);
    // máquina sem placa: basta o nº da frota, e o chassi não precisa ser VIN
    const maq = { tipo: 'Máquina / equipamento', marca: 'JCB', modelo: '3CX' };
    assert.ok((await admin.post('/api/veiculos', maq)).dados.erros.codigo);
    await ok(admin.post('/api/veiculos', { ...maq, codigo: 'M-01', chassi: 'SERIE123', horimetro: 1500 }));
    assert.ok((await admin.post('/api/veiculos', { ...maq, codigo: 'm-01' })).dados.erros.codigo, 'nº da frota não repete');
    const lst = await ok(admin.get('/api/veiculos?busca=volvo')); assert.equal(lst.total, 1);
    // edição parcial mantém as regras (situação Em uso sem motorista nem obra)
    const atual = await ok(admin.get('/api/veiculos/' + vid));
    assert.equal((await admin.put('/api/veiculos/' + vid, { versao: atual.versao, motoristaId: '', obraId: '' })).status, 422);
  });

  await t.test('documentos do veículo: qualquer formato, só quem vê a frota, contam no cadastro e impedem excluir', async () => {
    const up = (c, buf, tipo = 'CRLV', val = '') => c.f('POST', `/api/documentos?entidade=veiculos&entidadeId=${vid}&nome=doc.pdf&tipo=${tipo}&validade=${val}`, buf, { headers: { 'content-type': 'application/octet-stream' } });
    const pdf = Buffer.from('%PDF-1.4\nCRLV');
    const semFrota = await S.usuario('SemFrota', ['documentos:ver', 'documentos:criar', 'obras:ver']);
    const frota = await S.usuario('Frota', ['frota:ver', 'documentos:ver']);
    assert.equal((await up(semFrota, pdf)).status, 403);
    const d1 = await ok(up(admin, pdf, 'CRLV', U.addDays(hoje, -1)));
    await ok(up(admin, Buffer.from([1, 2, 3]), 'Manutenção'));
    assert.equal((await up(admin, pdf, 'Inventado')).status, 422);
    assert.equal((await ok(frota.get('/api/veiculos/' + vid))).totalDocumentos, 2);
    assert.equal((await ok(frota.get(`/api/documentos?entidade=veiculos&entidadeId=${vid}`))).total, 2);
    assert.equal((await ok(semFrota.get('/api/documentos'))).itens.filter(d => d.entidade === 'veiculos').length, 0, 'lista geral esconde os da frota');
    assert.equal((await semFrota.get(`/api/documentos/${d1.id}/arquivo`)).status, 403);
    const arq = await frota.get(`/api/documentos/${d1.id}/arquivo?abrir=1`);
    assert.equal(arq.headers.get('content-type'), 'application/pdf'); assert.deepEqual(arq.dados, pdf);
    assert.equal((await admin.del('/api/veiculos/' + vid)).status, 409, 'com documentos: arquivar em vez de excluir');
  });

  await t.test('alertas de vencimento só para quem vê a frota', async () => {
    const frota = await S.usuario('Frota2', ['frota:ver']);
    const sem = await S.usuario('Outro', ['obras:ver']);
    const al = (await ok(frota.get('/api/alertas'))).map(a => a.t).join('\n');
    assert.match(al, /Licenciamento \(CRLV\) vencido: ABC1D23/); assert.match(al, /Seguro vence em breve: ABC1D23/); assert.doesNotMatch(al, /IPVA/);
    assert.ok(!(await ok(sem.get('/api/alertas'))).some(a => a.t.includes('ABC1D23')));
    assert.equal((await frota.post('/api/veiculos', { ...base, placa: 'DEF1234' })).status, 403, 'ver não é criar');
  });

  await t.test('motorista e obra com veículo não podem ser excluídos; backup leva a frota', async () => {
    assert.equal((await admin.del('/api/funcionarios/' + fun)).status, 409);
    assert.equal((await admin.del('/api/obras/' + M.obra)).status, 409);
    const b = await ok(admin.get('/api/backup/exportar')); assert.equal(b.tabelas.veiculos.length, 2);
  });

  await t.test('exclusão definitiva (admin): obra apagada só desvincula o veículo; veículo leva os documentos', async () => {
    const pre = await ok(admin.get('/api/exclusoes/obras/' + M.obra));
    assert.ok(pre.resumo.some(([n]) => /Veículos a desvincular/.test(n)));
    await ok(admin.post('/api/exclusoes/obras/' + M.obra, { confirmacao: 'EXCLUIR', chave: pre.chave }));
    const v = await ok(admin.get('/api/veiculos/' + vid)); assert.equal(v.obraId, null); assert.equal(v.motoristaId, fun);
    const pv = await ok(admin.get('/api/exclusoes/veiculos/' + vid));
    assert.ok(pv.resumo.some(([n, q]) => n === 'Documentos' && q === 2));
    await ok(admin.post('/api/exclusoes/veiculos/' + vid, { confirmacao: 'EXCLUIR', chave: pv.chave }));
    assert.equal((await admin.get('/api/veiculos/' + vid)).status, 404);
    assert.equal((await ok(admin.get('/api/documentos?entidade=veiculos'))).total, 0);
  });
});
