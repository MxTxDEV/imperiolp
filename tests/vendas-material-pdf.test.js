'use strict';
const test = require('node:test'); const assert = require('node:assert/strict');
const jpeg = require('jpeg-js');
const { subir, massa, U } = require('./helpers');
const { extenso } = require('../server/services/venda-material-pdf');

/** JPEG de verdade (gradiente) em base64, como o navegador manda depois de reduzir. */
const foto = (w = 200, h = 150) => { const d = Buffer.alloc(w * h * 4); for (let i = 0; i < w * h; i++) { d[i * 4] = i % 255; d[i * 4 + 1] = 120; d[i * 4 + 2] = 200; d[i * 4 + 3] = 255; } return jpeg.encode({ width: w, height: h, data: d }, 80).data.toString('base64'); };

test('valor por extenso', () => {
  assert.equal(extenso(178000), 'mil setecentos e oitenta reais');
  assert.equal(extenso(178050), 'mil setecentos e oitenta reais e cinquenta centavos');
  assert.equal(extenso(170000), 'mil e setecentos reais');
  assert.equal(extenso(100), 'um real'); assert.equal(extenso(1), 'um centavo'); assert.equal(extenso(10000), 'cem reais');
  assert.equal(extenso(100000000), 'um milhão de reais');
  assert.equal(extenso(123456789), 'um milhão duzentos e trinta e quatro mil quinhentos e sessenta e sete reais e oitenta e nove centavos');
});

test('foto do material, entrega completa e PDF do orçamento cheio', async t => {
  const S = await subir(); t.after(() => S.fechar()); const { admin, ok } = S; const M = await massa(S);

  await t.test('foto do material: confere a imagem, guarda miniatura, quem vende vê, só quem edita o estoque troca', async () => {
    assert.equal((await admin.put(`/api/materiais/${M.cim}/foto`, { foto: Buffer.from('<svg/>').toString('base64') })).status, 400, 'não é JPEG');
    assert.equal((await admin.put('/api/materiais/nao-existe/foto', { foto: foto() })).status, 404);
    await ok(admin.put(`/api/materiais/${M.cim}/foto`, { foto: foto() }));
    const m = await ok(admin.get('/api/materiais/' + M.cim)); assert.ok(m.fotoEm, 'fotoEm marca a troca');
    const mini = await admin.get(`/api/materiais/${M.cim}/foto?mini=1`); assert.equal(mini.status, 200); assert.equal(mini.headers.get('content-type'), 'image/jpeg');
    assert.equal(mini.dados.readUInt16BE(0), 0xffd8);
    const vend = await S.usuario('Vendedor', ['vendasmat:ver', 'vendasmat:criar']);
    assert.equal((await vend.get(`/api/materiais/${M.cim}/foto?mini=1`)).status, 200, 'quem vende vê a foto sem acesso ao estoque');
    assert.equal((await vend.put(`/api/materiais/${M.cim}/foto`, { foto: foto() })).status, 403);
    assert.equal((await vend.del(`/api/materiais/${M.cim}/foto`)).status, 403);
    const op = await ok(vend.get('/api/vendas-material/opcoes')); assert.ok(op.materiais.find(x => x.id === M.cim).fotoEm);
    await ok(admin.put(`/api/materiais/${M.areia}/foto`, { foto: foto(120, 200) }));
    await ok(admin.del(`/api/materiais/${M.areia}/foto`));
    assert.equal((await ok(admin.get('/api/materiais/' + M.areia))).fotoEm, null); assert.equal((await admin.get(`/api/materiais/${M.areia}/foto`)).status, 404);
  });

  let vid;
  await t.test('entrega: valida CEP, UF, telefone, previsão e endereço; retirada não guarda endereço', async () => {
    const base = { clienteNome: 'Reforma Rápida', itens: [{ matId: M.cim, qtd: 10, precoUnit: 49.9 }] };
    const r = await admin.post('/api/vendas-material', Object.assign({}, base, { clienteDoc: '123', entCep: '123', entUf: 'XX', entTelefone: '12', entPrevisao: U.addDays(M.hoje, -5), entBairro: 'Centro' }));
    assert.equal(r.status, 422);
    for (const k of ['clienteDoc', 'entCep', 'entUf', 'entTelefone', 'entPrevisao', 'entEndereco', 'entCidade']) assert.ok(r.dados.erros[k], k);
    const ret = await ok(admin.post('/api/vendas-material', Object.assign({}, base, { entModo: 'Retirada', entEndereco: 'Rua X', entCidade: 'Y', entRecebedor: 'Carlos' })));
    const vr = await ok(admin.get('/api/vendas-material/' + ret.id)); assert.equal(vr.entModo, 'Retirada'); assert.equal(vr.entEndereco, ''); assert.equal(vr.entRecebedor, 'Carlos');
  });

  await t.test('cliente do cadastro: documento e endereço viram retrato na venda; a entrega completa vai para o PDF com fotos', async () => {
    const cli = (await ok(admin.post('/api/clientes', { tipo: 'PJ', nome: 'Construtora Boa Obra', documento: '11.222.333/0001-81', telefone: '(11) 98888-7777', email: 'compras@boaobra.com.br', cep: '04567-000', endereco: 'Rua das Palmeiras, 450', cidade: 'São Paulo', uf: 'SP' }))).id;
    const r = await ok(admin.post('/api/vendas-material', { clienteId: cli, clienteDoc: '999', validade: U.addDays(M.hoje, 10), frete: 50, condicao: 'Entrada + 3x no boleto', obs: 'Descarregar no portão 2.',
      entModo: 'Entrega', entCep: '01310200', entEndereco: 'Avenida Paulista', entNumero: '1500', entComplemento: 'Obra Torre B', entBairro: 'Bela Vista', entCidade: 'São Paulo', entUf: 'sp',
      entReferencia: 'Ao lado da estação', entRecebedor: 'José', entTelefone: '11977771234', entPrevisao: U.addDays(M.hoje, 2), entrega: 'Em até 2 dias úteis',
      itens: [{ matId: M.cim, qtd: 30, precoUnit: 49.9 }, { matId: M.areia, qtd: 2.5, precoUnit: 159 }] }));
    vid = r.id;
    const v = await ok(admin.get('/api/vendas-material/' + vid));
    assert.equal(v.clienteDoc, '11.222.333/0001-81', 'documento vem do cadastro, não do corpo'); assert.match(v.clienteEndereco, /Rua das Palmeiras, 450 · São Paulo\/SP · CEP 04567-000/);
    assert.equal(v.entCep, '01310-200'); assert.equal(v.entUf, 'SP'); assert.equal(v.entTelefone, '(11) 97777-1234'); assert.equal(v.vendedor, 'Admin Teste');
    assert.ok(v.itens[0].fotoEm); assert.ok(v.itens[0].categoria);
    const pdf = await admin.get(`/api/vendas-material/${vid}/pdf`); assert.equal(pdf.status, 200);
    const txt = pdf.dados.toString('latin1');
    for (const s of ['Avenida Paulista, 1500 - Obra Torre B', 'Bela Vista', 'CEP 01310-200', 'Ao lado da esta', 'Jos', '11.222.333/0001-81', 'Rua das Palmeiras', 'VALOR TOTAL POR EXTENSO', 'Entrada + 3x no boleto', 'Descarregar no port', 'Vendedor: Admin Teste'])
      assert.ok(txt.includes(s), 'PDF traz: ' + s);
    assert.ok(txt.includes('/DCTDecode'), 'foto do material embutida'); assert.ok(!txt.includes('argem'), 'sem margem');
    assert.match(txt, /\/Count 1 /, 'cabe numa folha');
  });

  await t.test('duplicar leva a entrega junto (menos a previsão)', async () => {
    const d = await ok(admin.post(`/api/vendas-material/${vid}/duplicar`));
    const v = await ok(admin.get('/api/vendas-material/' + d.id));
    assert.equal(v.entEndereco, 'Avenida Paulista'); assert.equal(v.entReferencia, 'Ao lado da estação'); assert.equal(v.entPrevisao, null);
  });

  await t.test('backup leva as fotos dos materiais', async () => {
    const b = await ok(admin.get('/api/backup/exportar')); assert.ok((b.tabelas.materialFotos || []).length >= 1);
  });
});
