const test = require('node:test'),
  assert = require('node:assert/strict');
const { subir, massa, U } = require('./helpers');
test('Despesa com cheques, envio único, exportação, quitação e estorno', async (t) => {
  const api = await subir(),
    { ok, admin: a } = api;
  t.after(() => api.fechar());
  const m = await massa(api);
  const base = '/api/despesas',
    lista = async () => (await ok(a.get(base)))[0];
  const { id } = await ok(a.post(base, { rascunho: true }));
  const url = base + '/' + id,
    enviar = (versao) => a.post(url + '/enviar', { versao });
  assert.equal((await enviar(1)).status, 409);
  const { id: catId } = await ok(a.post('/api/categoriasFin', { nome: 'Despesa teste', tipo: 'Despesa' }));
  const d = {
    versao: 1,
    fornId: m.forn,
    obraId: m.obra,
    catId,
    descricao: 'Compra no depósito',
    tipo: 'Materiais',
    data: m.hoje,
    valor: 3000,
    historico: 'Cimento da Casa 05',
    itens: [{ nome: 'Cimento', qtd: 100, unitario: 30 }],
    parcelas: [0, 1, 2].map((i) => ({
      valor: 1000,
      vencimento: U.addMonths(m.hoje, i),
      forma: 'Cheque',
      obs: 'Cheque nº 00' + (i + 1),
    })),
  };
  assert.equal((await a.put(url, { ...d, parcelas: d.parcelas.slice(1) })).status, 400);
  await ok(a.put(url, d));
  assert.equal((await lista()).status, 'Pendente de envio');
  const contas = () => ok(a.get('/api/contas?tipo=Pagar&busca=Casa'));
  assert.equal((await contas()).total, 0);
  const res = await Promise.all([enviar(2), enviar(2)]);
  assert.deepEqual(res.map((r) => r.status).sort(), [200, 409], JSON.stringify(res));
  const { itens } = await contas();
  assert.equal(itens.length, 3);
  assert.deepEqual(
    itens.map((c) => c.obs),
    d.parcelas.map((p) => p.obs),
  );
  for (const ext of ['xlsx', 'pdf']) {
    const b = await ok(a.get('/api/relatorios/pagar.' + ext));
    assert.equal(b.subarray(0, 2).toString(), ext === 'pdf' ? '%P' : 'PK');
    if (process.env.SHOTS) require('fs').writeFileSync(process.env.SHOTS + '/pagar.' + ext, b);
  }
  let baixa;
  for (const c of itens) {
    assert.equal(c.historico, d.historico);
    assert.equal(c.formaPrevista, 'Cheque');
    assert.equal((await lista()).estado, 'Enviado');
    assert.equal((await lista()).status, 'Enviado para Contas a Pagar');
    baixa = await ok(a.post('/api/contas/' + c.id + '/liquidar', {}));
  }
  assert.equal((await lista()).status, 'Pago / Concluído');
  await ok(a.post('/api/liquidacoes/' + baixa.id + '/estornar', { motivo: 'Correção do teste' }));
  assert.equal((await lista()).status, 'Enviado para Contas a Pagar');

  const excluir = '/api/exclusoes/despesas/' + id;
  const pre = await ok(a.get(excluir));
  assert.equal(pre.financeiro.pagar, 300000);
  await ok(a.post(excluir, { chave: pre.chave, confirmacao: 'EXCLUIR' }));
  assert.equal((await contas()).total, 0);
  const muitas = { ...d, parcelas: Array.from({ length: 75 }, () => ({ ...d.parcelas[0], valor: 40 })) };
  const novo = await ok(a.post(base, muitas));
  const leitor = await api.usuario('Leitor', ['financeiro:ver']);
  const enviarNovo = base + '/' + novo.id + '/enviar';
  assert.equal((await leitor.post(enviarNovo, { versao: 1 })).status, 403);
  await ok(a.post(enviarNovo, { versao: 1 }));
  assert.equal((await contas()).total, 75);
});
