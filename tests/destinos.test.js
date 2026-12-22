'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { subir, U } = require('./helpers');
const { q } = require('../server/db');

const base = { tipo: 'Pagar', catId: 'cat_outrasdsp', descricao: 'Aluguel', valor: 100, vencimento: U.hoje() };
const cenario = async t => { const api = await subir(); t.after(() => api.fechar()); return { api, a: api.admin, ok: api.ok, conta: async d => (await api.ok(api.admin.post('/api/contas', { ...base, ...d }))).ids[0], ver: async id => api.ok(api.admin.get('/api/contas/' + id)) }; };

test('Destinação dos gastos: cadastro, lançamento, consulta e identificação depois', async t => {
  const { api, a, ok, conta, ver } = await cenario(t);
  const itauna = (await ok(a.post('/api/destinos', { nome: 'Imobiliária Itaúna', tipo: 'Unidade' }))).id, festa = (await ok(a.post('/api/destinos', { nome: 'Confraternização', tipo: 'Evento' }))).id;
  assert.ok([409, 422].includes((await a.post('/api/destinos', { nome: 'imobiliária itaúna' })).status));
  const obra = (await ok(a.post('/api/obras', { nome: 'Residencial Teste', inicio: '2026-01-05', previsao: '2026-12-20' }))).id;

  const paga = await conta({ destinoId: itauna, jaPago: { forma: 'PIX', bancoId: 'banco_caixa' } }), aberta = await conta({ destinoId: itauna, valor: 50 });
  await conta({ obraId: obra, valor: 30 }); const solta = await conta({ valor: 7 });
  await conta({ destinoId: itauna, valor: 9, vencimento: '2020-01-10', competencia: '2020-01-01' });
  assert.equal((await a.post('/api/contas', { ...base, destinoId: 'nao_existe' })).status, 422);
  assert.equal((await a.post('/api/contas', { ...base, tipo: 'Receber', catId: 'cat_venda', destinoId: itauna })).status, 422);

  const url = `/api/relatorios/destinos?de=${U.hoje()}&ate=${U.hoje()}`;
  let r = await ok(a.get(url)), it = r.destinos.find(d => d.id === itauna);
  assert.deepEqual([it.pago, it.aberto, it.total, it.contas], [100, 50, 150, 2]);
  assert.deepEqual([r.obras.total, r.sem.total, r.destinos.find(d => d.id === festa).total], [30, 7, 0]);
  assert.equal((await ok(a.get('/api/relatorios/destinos'))).destinos.find(d => d.id === itauna).total, 159);
  assert.equal((await a.get('/api/relatorios/destinos?de=2026-02-01&ate=2026-01-01')).status, 400);
  const det = await ok(a.get(url.replace('destinos?', `destinos/${itauna}?`)));
  assert.deepEqual([det.total, det.categorias.length, det.contas.length], [150, 1, 2]);
  assert.equal((await ok(a.get(url.replace('destinos?', 'destinos/sem?')))).contas[0].id, solta);
  assert.equal((await a.get('/api/relatorios/destinos/xx')).status, 404);

  // identificar depois, inclusive título já pago
  const leitor = await api.usuario('Consulta', ['financeiro:ver']);
  assert.equal((await leitor.post('/api/contas/destinar', { ids: [solta], destinoId: festa })).status, 403);
  await ok(a.post('/api/contas/destinar', { ids: [solta, paga], destinoId: festa }));
  assert.equal((await ver(paga)).destinoNome, 'Confraternização'); assert.equal((await ver(paga)).situacao, 'Paga');
  assert.equal((await ok(a.get('/api/contas?tipo=Pagar&destinoId=' + festa))).total, 2);
  assert.equal((await ok(a.get('/api/contas?tipo=Pagar&destinoId=__vazio'))).total, 0);
  assert.equal((await ok(a.get('/api/contas?busca=confraternizacao'))).total, 2);
  const c = await ver(aberta); await ok(a.put('/api/contas/' + aberta, { versao: c.versao, destinoId: null })); assert.equal((await ver(aberta)).destinoId, null);

  // usada não se exclui: arquiva e some das escolhas, mas continua na consulta
  assert.equal((await a.f('DELETE', '/api/destinos/' + festa)).status, 409);
  await ok(a.post(`/api/destinos/${festa}/arquivar`));
  assert.equal((await ok(a.get('/api/dataset'))).destinos.length, 1);
  assert.equal((await a.post('/api/contas', { ...base, destinoId: festa })).status, 422);
  assert.ok((await ok(a.get(url))).destinos.some(d => d.id === festa));
  const arq = await ver(paga); await ok(a.put('/api/contas/' + paga, { versao: arq.versao, destinoId: festa, doc: 'NF 1' }));

  // backup e exclusão definitiva: a conta fica, só perde a identificação
  const backup = await ok(a.get('/api/backup/exportar')); await ok(a.f('POST', '/api/backup/importar', backup)); await ok(a.post('/api/auth/login', { email: 'admin@teste.com', senha: 'SenhaForte123' }));
  assert.equal((await ver(solta)).destinoId, festa);
  const p = await ok(a.get('/api/exclusoes/destinos/' + festa)); await ok(a.post('/api/exclusoes/destinos/' + festa, { confirmacao: 'EXCLUIR', chave: p.chave }));
  assert.equal((await ver(solta)).destinoId, null);
});

test('Despesa leva a destinação e a conta prevista aos títulos e não as perde ao voltar para edição', async t => {
  const { a, ok, ver } = await cenario(t);
  const d1 = (await ok(a.post('/api/destinos', { nome: 'Fábrica', tipo: 'Setor' }))).id, d2 = (await ok(a.post('/api/destinos', { nome: 'Treinamento', tipo: 'Treinamento' }))).id;
  const catId = (await ok(a.post('/api/categoriasFin', { nome: 'Cursos', tipo: 'Despesa' }))).id, forn = (await ok(a.post('/api/fornecedores', { nome: 'Loja' }))).id, banco = (await ok(a.post('/api/bancos', { nome: 'Banco A', tipo: 'Banco', saldoInicial: 0 }))).id;
  const corpo = { fornId: forn, tipo: 'Serviços', descricao: 'Curso', data: U.hoje(), catId, destinoId: d1, valor: 100, itens: [], parcelas: [50, 50].map(valor => ({ vencimento: U.hoje(), valor, forma: 'Boleto' })) };
  assert.equal((await a.post('/api/despesas', { ...corpo, destinoId: 'xx' })).status, 400);
  const { id } = await ok(a.post('/api/despesas', corpo)), ler = async () => (await ok(a.get('/api/despesas'))).find(x => x.id === id);
  assert.equal((await ler()).destinoNome, 'Fábrica');
  await ok(a.post(`/api/despesas/${id}/enviar`, { versao: (await ler()).versao }));
  const titulos = async () => (await ok(a.get('/api/contas?tipo=Pagar&situacao=EmAberto'))).itens.sort((x, y) => x.parcela - y.parcela);
  let [p1, p2] = await titulos();
  assert.deepEqual([p1.destinoId, p2.destinoId, p1.formaPrevista], [d1, d1, 'Boleto']);

  // a edição geral continua travada; forma e conta, não
  assert.equal((await a.put('/api/contas/' + p1.id, { versao: p1.versao, descricao: 'Outra' })).status, 409);
  assert.equal((await ver(p1.id)).travada, true);
  await ok(a.put(`/api/contas/${p1.id}/previsao`, { versao: p1.versao, formaPrevista: 'Cheque', bancoPrevistoId: banco }));
  assert.equal((await a.put(`/api/contas/${p1.id}/previsao`, { versao: p1.versao, formaPrevista: 'PIX' })).status, 409);
  // destinar uma parcela leva a irmã e o lançamento
  await ok(a.post('/api/contas/destinar', { ids: [p1.id], destinoId: d2 }));
  [p1, p2] = await titulos(); assert.deepEqual([p1.destinoId, p2.destinoId, p1.bancoPrevistoNome], [d2, d2, 'Banco A']);
  await ok(a.post(`/api/despesas/${id}/reabrir`, { versao: (await ler()).versao }));
  const volta = await ler(); assert.deepEqual([volta.destinoId, volta.parcelas[0].forma, volta.parcelas[0].bancoId], [d2, 'Cheque', banco]);
  await ok(a.post(`/api/despesas/${id}/enviar`, { versao: volta.versao }));
  [p1] = await titulos(); assert.deepEqual([p1.formaPrevista, p1.bancoPrevistoId, p1.destinoId], ['Cheque', banco, d2]);
  assert.equal((await a.get(`/api/despesas/${id}/pdf`)).status, 200);
  assert.equal((await a.get('/api/relatorios/pagar.pdf')).status, 200); assert.equal((await a.get('/api/relatorios/pagar.xlsx')).status, 200);
});

test('Forma e conta previstas antes da baixa', async t => {
  const { api, a, ok, conta, ver } = await cenario(t);
  const banco = (await ok(a.post('/api/bancos', { nome: 'Banco A', tipo: 'Banco', saldoInicial: 0 }))).id, outro = (await ok(a.post('/api/bancos', { nome: 'Banco B', tipo: 'Banco', saldoInicial: 0 }))).id;
  await ok(a.post('/api/financeiro/formas/nova', { nome: 'PIX A', bancoId: banco })); await ok(a.post('/api/financeiro/formas/nova', { nome: 'Boleto' }));
  const id = await conta({ formaPrevista: 'pix a' }); let c = await ver(id);
  assert.deepEqual([c.formaPrevista, c.bancoPrevistoId, c.situacao], ['PIX A', banco, 'Aberta']);
  assert.equal((await a.put(`/api/contas/${id}/previsao`, { versao: c.versao, formaPrevista: 'PIX A', bancoPrevistoId: outro })).status, 422);
  assert.equal((await a.put(`/api/contas/${id}/previsao`, { versao: c.versao, formaPrevista: 'Boleto', bancoPrevistoId: 'xx' })).status, 422);
  await ok(a.put('/api/contas/' + id, { versao: c.versao, doc: '', obs: '', formaPrevista: 'Boleto', bancoPrevistoId: outro })); c = await ver(id);
  assert.deepEqual([c.formaPrevista, c.bancoPrevistoNome, c.liquidacoes.length], ['Boleto', 'Banco B', 0]);
  await ok(a.put(`/api/contas/${id}/previsao`, { versao: c.versao, formaPrevista: '', bancoPrevistoId: outro })); assert.equal((await ver(id)).formaPrevista, '');
  assert.equal((await a.f('DELETE', '/api/bancos/' + outro)).status, 409);
  const leitor = await api.usuario('Consulta', ['financeiro:ver']);
  assert.equal((await leitor.put(`/api/contas/${id}/previsao`, { versao: 1 })).status, 403);
  await ok(a.post(`/api/contas/${id}/liquidar`, { forma: 'Boleto', bancoId: outro })); c = await ver(id);
  assert.equal((await a.put(`/api/contas/${id}/previsao`, { versao: c.versao, formaPrevista: 'Boleto' })).status, 409);
});

test('Baixa em conjunto: tudo ou nada', async t => {
  const { api, a, ok, conta, ver } = await cenario(t), rota = '/api/contas/baixar-lote';
  const ids = []; for (let i = 1; i <= 10; i++) ids.push(await conta({ descricao: 'Boleto ' + i, valor: 10 * i }));
  const itens = ids.map((id, i) => ({ id, saldo: 10 * (i + 1), forma: i % 2 ? 'PIX' : 'Boleto', bancoId: 'banco_caixa' }));
  const caixa = async () => (await ok(a.get('/api/financeiro/resumo'))).saldos.find(b => b.id === 'banco_caixa').saldo, antes = await caixa();
  const semBaixa = await api.usuario('Edita', ['financeiro:ver', 'financeiro:editar']);
  assert.equal((await semBaixa.post(rota, { itens })).status, 403);
  for (const ruim of [[], [itens[0], itens[0]]]) assert.equal((await a.post(rota, { itens: ruim })).status, 400);
  // uma linha errada desfaz as outras
  const nada = async (troca, status) => { const r = await a.post(rota, { itens: itens.map((x, i) => (i === 9 ? { ...x, ...troca } : x)) }); assert.equal(r.status, status); assert.equal(await q.val('SELECT COUNT(*) FROM liquidacoes'), 0); };
  await nada({ saldo: 99 }, 409); await nada({ forma: '' }, 400); await nada({ bancoId: 'xx' }, 422); await nada({ id: 'xx' }, 404);
  assert.equal((await a.post(rota, { itens, data: '2999-01-01' })).status, 422);
  // parcial antes: o lote quita só o que falta
  await ok(a.post(`/api/contas/${ids[0]}/liquidar`, { valor: 4, forma: 'PIX' })); itens[0].saldo = 6;
  const r = await ok(a.post(rota, { itens, data: U.hoje(), doc: 'Remessa 1' }));
  assert.deepEqual([r.ids.length, r.total], [10, 546]);
  for (const id of ids) assert.equal((await ver(id)).situacao, 'Paga');
  assert.equal(await caixa(), antes - 550);
  assert.equal((await a.post(rota, { itens })).status, 409);
  // cada baixa continua podendo ser estornada sozinha
  await ok(a.post(`/api/liquidacoes/${r.ids[3]}/estornar`, { motivo: 'Boleto devolvido' })); assert.equal((await ver(ids[3])).saldo, 40); assert.equal((await ver(ids[4])).situacao, 'Paga');
  // dois operadores ao mesmo tempo: só um consegue
  const x = { id: ids[3], saldo: 40, forma: 'PIX' }, rs = await Promise.all([1, 2, 3].map(() => a.post(rota, { itens: [x] })));
  assert.deepEqual(rs.map(v => v.status).sort(), [200, 409, 409]);
});
