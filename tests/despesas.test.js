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

test('Despesa com desconto e crédito: líquido derivado e parcelas conferem com ele', async (t) => {
  const api = await subir(),
    { ok, admin: a } = api;
  t.after(() => api.fechar());
  const m = await massa(api);
  const { id: catId } = await ok(a.post('/api/categoriasFin', { nome: 'Despesa desc', tipo: 'Despesa' }));
  const base = { fornId: m.forn, catId, descricao: 'Compra com abatimento', tipo: 'Materiais', data: m.hoje, valor: 1000 };
  const post = (extra) => a.post('/api/despesas', { ...base, ...extra });
  // parcelas somando o valor ORIGINAL não valem quando há desconto
  assert.equal((await post({ desconto: 100, credito: 50, itens: [], parcelas: [{ valor: 1000, vencimento: m.hoje, forma: 'PIX' }] })).status, 400);
  // desconto + crédito não pode zerar nem passar do original
  assert.equal((await post({ desconto: 600, credito: 400, itens: [], parcelas: [{ valor: 1000, vencimento: m.hoje, forma: 'PIX' }] })).status, 400);
  assert.equal((await post({ desconto: -5, itens: [], parcelas: [{ valor: 1005, vencimento: m.hoje, forma: 'PIX' }] })).status, 400);
  const { id } = await ok(post({ desconto: 100, credito: 50, itens: [], parcelas: [{ valor: 850, vencimento: m.hoje, forma: 'PIX' }] }));
  const linha = async () => (await ok(a.get('/api/despesas'))).find((r) => r.id === id);
  let r = await linha();
  assert.deepEqual([r.valor, r.desconto, r.credito, r.liquido], [1000, 100, 50, 850]);
  await ok(a.post('/api/despesas/' + id + '/enviar', { versao: 1 }));
  const { itens } = await ok(a.get('/api/contas?tipo=Pagar&busca=abatimento'));
  assert.equal(itens.length, 1);
  assert.equal(itens[0].valor, 850);
  assert.match(itens[0].historico, /Valor original.*desconto.*crédito.*líquido/);
  // sem desconto e crédito (registro antigo) continua valendo o total
  const { id: id2 } = await ok(post({ itens: [], parcelas: [{ valor: 1000, vencimento: m.hoje, forma: 'PIX' }] }));
  r = (await ok(a.get('/api/despesas'))).find((x) => x.id === id2);
  assert.deepEqual([r.desconto, r.credito, r.liquido], [0, 0, 1000]);
});

test('Retornar lançamento enviado para edição, corrigir e enviar de novo', async (t) => {
  const api = await subir(),
    { ok, admin: a } = api;
  t.after(() => api.fechar());
  const m = await massa(api);
  const { id: catId } = await ok(a.post('/api/categoriasFin', { nome: 'Despesa reabre', tipo: 'Despesa' }));
  const d = {
    fornId: m.forn, catId, descricao: 'Reforma do telhado', tipo: 'Serviços', data: m.hoje, valor: 2000, itens: [],
    parcelas: [0, 1].map((i) => ({ valor: 1000, vencimento: U.addMonths(m.hoje, i), forma: 'Boleto', obs: 'Parcela ' + (i + 1) })),
  };
  const { id } = await ok(a.post('/api/despesas', d));
  const url = '/api/despesas/' + id;
  const reg = async () => (await ok(a.get('/api/despesas'))).find((r) => r.id === id);
  const todasContas = async () => (await ok(a.get('/api/contas?tipo=Pagar&busca=telhado'))).itens;
  const contas = async () => (await todasContas()).filter((c) => c.situacao !== 'Cancelada');
  // ainda não enviado: nada a devolver
  assert.equal((await a.post(url + '/reabrir', { versao: 1 })).status, 409);
  await ok(a.post(url + '/enviar', { versao: 1 }));
  let r = await reg();
  assert.equal(r.estado, 'Enviado');
  // sem permissão de editar não devolve
  const leitor = await api.usuario('LeitorDsp', ['financeiro:ver']);
  assert.equal((await leitor.post(url + '/reabrir', { versao: r.versao })).status, 403);
  // versão velha
  assert.equal((await a.post(url + '/reabrir', { versao: r.versao - 1 })).status, 409);
  // com baixa vigente: recusa e nada muda
  const [c1] = await contas();
  const baixa = await ok(a.post('/api/contas/' + c1.id + '/liquidar', {}));
  const barrado = await a.post(url + '/reabrir', { versao: r.versao });
  assert.equal(barrado.status, 409);
  assert.match(JSON.stringify(barrado.dados), /baixa/i);
  assert.equal((await reg()).estado, 'Enviado');
  assert.equal((await contas()).length, 2);
  // estornada a baixa, devolve
  await ok(a.post('/api/liquidacoes/' + baixa.id + '/estornar', { motivo: 'Correção do teste' }));
  const dev = await ok(a.post(url + '/reabrir', { versao: r.versao }));
  assert.equal(dev.cancelados, 2);
  r = await reg();
  assert.equal(r.estado, 'Pendente de envio');
  assert.equal((await contas()).length, 0, 'títulos antigos não aparecem como abertos');
  const velhas = await todasContas();
  assert.equal(velhas.length, 2);
  assert.ok(velhas.every((c) => c.situacao === 'Cancelada' && /devolvido para edição/i.test(c.motivoCancelamento) && c.despesaId === id));
  // corrige (valor, data e forma) e envia de novo: gera 2 títulos novos, sem conflito de duplicidade
  const novo = { ...d, versao: r.versao, valor: 2400, parcelas: [{ valor: 1400, vencimento: m.hoje, forma: 'PIX' }, { valor: 1000, vencimento: U.addMonths(m.hoje, 1), forma: 'PIX' }] };
  await ok(a.put(url, novo));
  r = await reg();
  await ok(a.post(url + '/enviar', { versao: r.versao }));
  const ativas = await contas();
  assert.deepEqual(ativas.map((c) => c.valor).sort(), [1000, 1400]);
  assert.equal((await reg()).status, 'Enviado para Contas a Pagar');
  // pode devolver de novo (segunda vez)
  r = await reg();
  await ok(a.post(url + '/reabrir', { versao: r.versao }));
  assert.equal((await contas()).length, 0);
  // as parcelas canceladas seguem ligadas ao lançamento e a exclusão leva tudo junto
  const excluir = '/api/exclusoes/despesas/' + id;
  const pre = await ok(a.get(excluir));
  await ok(a.post(excluir, { chave: pre.chave, confirmacao: 'EXCLUIR' }));
  assert.equal((await ok(a.get('/api/despesas'))).some((x) => x.id === id), false);
});

test('Imprimir lançamento em qualquer situação e duplicar sem mexer no original', async (t) => {
  const api = await subir(),
    { ok, admin: a } = api;
  t.after(() => api.fechar());
  const m = await massa(api);
  const { id: catId } = await ok(a.post('/api/categoriasFin', { nome: 'Despesa imprime', tipo: 'Despesa' }));
  const imprimir = async (id, quem = a) => quem.get('/api/despesas/' + id + '/pdf');
  const conferir = async (id) => {
    const r = await imprimir(id);
    assert.equal(r.status, 200);
    assert.equal(r.dados.subarray(0, 5).toString(), '%PDF-');
    return r.dados;
  };
  // rascunho quase vazio também imprime
  await conferir((await ok(a.post('/api/despesas', { rascunho: true }))).id);
  const d = {
    fornId: m.forn, catId, obraId: m.obra, descricao: 'Compra de cimento', tipo: 'Materiais', data: m.hoje, valor: 1000, desconto: 50, credito: 0, historico: 'Linha 1\nLinha 2',
    itens: [{ nome: 'Cimento', un: 'sc', qtd: 20, unitario: 50 }],
    parcelas: [0, 1].map((i) => ({ valor: 475, vencimento: U.addMonths(m.hoje, i), forma: 'Boleto', obs: '' })),
  };
  const { id } = await ok(a.post('/api/despesas', d));
  await conferir(id);
  await ok(a.post('/api/despesas/' + id + '/enviar', { versao: 1 }));
  await conferir(id);
  const reg = async (x) => (await ok(a.get('/api/despesas'))).find((r) => r.id === x);
  const antes = await reg(id);
  // a cópia é uma despesa nova: outro valor, outra data, e o original (já enviado) continua igual
  const copia = await ok(a.post('/api/despesas', { ...d, valor: 500, desconto: 0, itens: [], parcelas: [{ valor: 500, vencimento: U.addMonths(m.hoje, 2), forma: 'PIX', obs: '' }] }));
  assert.notEqual(copia.id, id);
  assert.deepEqual(await reg(id), antes);
  assert.equal((await reg(copia.id)).status, 'Pendente de envio');
  // lançamento comprido quebra em várias páginas
  const longo = await ok(a.post('/api/despesas', { ...d, desconto: 0, valor: 6000, historico: 'Texto longo do histórico. '.repeat(150), itens: Array.from({ length: 60 }, (_, i) => ({ nome: 'Item ' + i, un: 'un', qtd: 1, unitario: 100 })), parcelas: [{ valor: 6000, vencimento: m.hoje, forma: 'PIX', obs: 'x '.repeat(200) }] }));
  assert.ok((await conferir(longo.id)).toString('latin1').match(/\/Type \/Page\b/g).length >= 3);
  assert.equal((await imprimir('dsp_nao_existe')).status, 404);
  const semFin = await api.usuario('SemFin', ['obras:ver']);
  assert.equal((await imprimir(id, semFin)).status, 403);
});
