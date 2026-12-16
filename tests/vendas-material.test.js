'use strict';
const test = require('node:test'); const assert = require('node:assert/strict');
const { subir, massa, U } = require('./helpers');

test('vendas de material: orçamento, confirmação (estoque + contas a receber), cancelamento e permissões', async t => {
  const S = await subir(); t.after(() => S.fechar()); const { admin, ok } = S; const M = await massa(S);
  const mat = async id => (await admin.get('/api/materiais/' + id)).dados;
  const cli = (await ok(admin.post('/api/clientes', { nome: 'Construtora Boa Obra', telefone: '(11) 98888-7777' }))).id;
  const item = (matId, qtd, precoUnit) => ({ matId, qtd, precoUnit });
  let vid, versao;

  await t.test('orçamento valida cliente, itens, preço, duplicidade, desconto e data', async () => {
    const r = await admin.post('/api/vendas-material', { itens: [] }); assert.equal(r.status, 422); assert.ok(r.dados.erros.itens); assert.ok(r.dados.erros.clienteNome);
    const r2 = await admin.post('/api/vendas-material', { clienteNome: 'Balcão', itens: [item(M.cim, 10), item(M.cim, 2, 40)] }); assert.equal(r2.status, 422);
    assert.ok(r2.dados.erros['itens.0.precoUnit'], 'preço é obrigatório'); assert.ok(r2.dados.erros['itens.1.matId'], 'o mesmo material duas vezes');
    assert.equal((await admin.post('/api/vendas-material', { clienteNome: 'Balcão', desconto: 1000, itens: [item(M.cim, 10, 40)] })).status, 422, 'desconto maior que os materiais');
    assert.equal((await admin.post('/api/vendas-material', { clienteNome: 'Balcão', data: '2999-01-01', itens: [item(M.cim, 10, 40)] })).status, 422);
  });

  await t.test('orçamento com vários materiais não mexe no estoque; total é derivado dos itens', async () => {
    const r = await ok(admin.post('/api/vendas-material', { clienteId: cli, validade: U.addDays(M.hoje, 10), desconto: 20, frete: 50, condicao: 'Entrada + 3x', itens: [item(M.cim, 30, 42.5), item(M.areia, 2.5, 180)] }));
    vid = r.id; assert.equal(r.numero, 1);
    const v = await ok(admin.get('/api/vendas-material/' + vid)); versao = v.versao;
    assert.equal(v.status, 'Orçamento'); assert.equal(v.clienteNome, 'Construtora Boa Obra'); assert.match(v.clienteContato, /98888/);
    assert.equal(v.itens.length, 2); assert.equal(v.totais.subtotalC, 30 * 4250 + 2.5 * 18000); assert.equal(v.totais.totalC, 127500 + 45000 - 2000 + 5000);
    assert.equal(v.itens[0].falta, 30, 'sem estoque ainda: mostra o que falta'); assert.equal((await mat(M.cim)).estoque, 0);
  });

  await t.test('editar exige a versão atual', async () => {
    assert.equal((await admin.put('/api/vendas-material/' + vid, { clienteId: cli, itens: [item(M.cim, 30, 42.5)] })).status, 400);
    await ok(admin.put('/api/vendas-material/' + vid, { versao, clienteId: cli, desconto: 20, frete: 50, condicao: 'Entrada + 3x', itens: [item(M.cim, 30, 42.5), item(M.areia, 2.5, 180)] }));
    assert.equal((await admin.put('/api/vendas-material/' + vid, { versao, clienteId: cli, itens: [item(M.cim, 1, 1)] })).status, 409, 'versão velha');
  });

  await t.test('sem estoque a confirmação recusa e diz tudo o que falta; nada muda', async () => {
    const r = await admin.post(`/api/vendas-material/${vid}/confirmar`, { entrada: { valor: 1755, recebida: true } });
    assert.equal(r.status, 409); assert.match(r.dados.erro, /Cimento/); assert.match(r.dados.erro, /Areia/);
    assert.equal((await ok(admin.get('/api/vendas-material/' + vid))).status, 'Orçamento');
    assert.equal((await admin.get('/api/contas?tipo=Receber')).dados.itens.length, 0);
  });

  await t.test('confirmar tira do estoque ao custo médio e lança entrada recebida + parcelas que fecham o total', async () => {
    await ok(admin.post('/api/estoque/entrada', { matId: M.cim, qtd: 100, precoUnit: 30 })); await ok(admin.post('/api/estoque/entrada', { matId: M.areia, qtd: 10, precoUnit: 100 }));
    const r = await admin.post(`/api/vendas-material/${vid}/confirmar`, { entrada: { valor: 500, recebida: true, forma: 'PIX' }, parcelas: 3 });
    assert.equal(r.status, 422, 'sem o vencimento da 1ª parcela'); assert.ok(r.dados.erros.primeiroVencimento);
    await ok(admin.post(`/api/vendas-material/${vid}/confirmar`, { entrada: { valor: 500, recebida: true, forma: 'PIX' }, parcelas: 3, primeiroVencimento: U.addDays(M.hoje, 30) }));
    assert.equal((await mat(M.cim)).estoque, 70); assert.equal((await mat(M.areia)).estoque, 7.5);
    assert.equal((await mat(M.cim)).custoMedio, 30, 'venda não muda o custo médio');
    const movs = (await admin.get('/api/estoque/movimentacoes?tipo=Venda')).dados.itens; assert.equal(movs.length, 2); assert.ok(movs.every(m => m.vendaNumero === 1 && m.obraId === null));
    const v = await ok(admin.get('/api/vendas-material/' + vid));
    assert.equal(v.status, 'Confirmada'); assert.equal(v.receber.length, 4); assert.equal(v.receber.reduce((s, c) => s + c.valorC, 0), v.totais.totalC);
    assert.equal(v.recebidoC, 50000); assert.equal(v.aReceberC, v.totais.totalC - 50000);
    assert.equal(v.totais.custoC, 30 * 3000 + 2.5 * 10000, 'custo da baixa'); assert.equal(v.totais.margemC, v.totais.subtotalC - v.totais.descontoC - v.totais.custoC, 'frete fica fora da margem');
    const contas = (await admin.get('/api/contas?tipo=Receber')).dados.itens; assert.ok(contas.every(c => c.clienteId === cli && c.catId === 'cat_vendamat'));
    assert.equal((await admin.get('/api/financeiro/resumo')).dados.saldos.find(b => b.id === 'banco_caixa').saldo, 500);
  });

  await t.test('venda confirmada não se edita, não se exclui, não confirma de novo e a saída não se estorna pelo estoque', async () => {
    const v = await ok(admin.get('/api/vendas-material/' + vid));
    assert.equal((await admin.put('/api/vendas-material/' + vid, { versao: v.versao, clienteId: cli, itens: [item(M.cim, 1, 1)] })).status, 409);
    assert.equal((await admin.del('/api/vendas-material/' + vid)).status, 409);
    assert.equal((await admin.post(`/api/vendas-material/${vid}/confirmar`, {})).status, 409);
    const mv = (await admin.get('/api/estoque/movimentacoes?tipo=Venda')).dados.itens[0];
    const r = await admin.post(`/api/estoque/movimentacoes/${mv.id}/estornar`, { motivo: 'tentativa' }); assert.equal(r.status, 409); assert.match(r.dados.erro, /cancele a venda/i);
  });

  await t.test('lista, resumo do mês e PDF', async () => {
    const l = await ok(admin.get('/api/vendas-material?status=Confirmada')); assert.equal(l.total, 1); assert.equal(l.itens[0].nItens, 2); assert.equal(l.itens[0].recebidoC, 50000);
    assert.equal((await ok(admin.get('/api/vendas-material?busca=Areia'))).total, 1, 'busca pelo material'); assert.equal((await ok(admin.get('/api/vendas-material?busca=1'))).total, 1, 'busca pelo número');
    const r = await ok(admin.get('/api/vendas-material/resumo')); assert.equal(r.vendas, 1); assert.equal(r.vendidoC, l.itens[0].totalC); assert.equal(r.maisVendidos[0].nome, 'Cimento');
    const pdf = await admin.get(`/api/vendas-material/${vid}/pdf`); assert.equal(pdf.status, 200); assert.equal(pdf.headers.get('content-type'), 'application/pdf'); assert.equal(pdf.dados.slice(0, 4).toString(), '%PDF');
    assert.ok(!pdf.dados.toString('latin1').includes('argem'), 'custo e margem não vão para o PDF do cliente');
  });

  await t.test('duplicar cria um orçamento novo com os mesmos itens', async () => {
    const d = await ok(admin.post(`/api/vendas-material/${vid}/duplicar`)); assert.equal(d.numero, 2);
    const v = await ok(admin.get('/api/vendas-material/' + d.id)); assert.equal(v.status, 'Orçamento'); assert.equal(v.itens.length, 2); assert.equal(v.totais.totalC, (await ok(admin.get('/api/vendas-material/' + vid))).totais.totalC);
    await ok(admin.del('/api/vendas-material/' + d.id)); assert.equal((await admin.get('/api/vendas-material/' + d.id)).status, 404, 'orçamento se exclui');
  });

  await t.test('cancelar a venda: bloqueia com recebimento; depois devolve o estoque e cancela as contas', async () => {
    assert.equal((await admin.post(`/api/vendas-material/${vid}/cancelar`, { motivo: 'cliente desistiu' })).status, 409);
    const entrada = (await ok(admin.get('/api/vendas-material/' + vid))).receber.find(c => c.recebidoC > 0);
    const liq = (await admin.get('/api/contas/' + entrada.id)).dados.liquidacoes[0].id; await ok(admin.post(`/api/liquidacoes/${liq}/estornar`, { motivo: 'devolvido ao cliente' }));
    assert.equal((await admin.post(`/api/vendas-material/${vid}/cancelar`, {})).status, 422, 'motivo obrigatório');
    await ok(admin.post(`/api/vendas-material/${vid}/cancelar`, { motivo: 'cliente desistiu' }));
    assert.equal((await mat(M.cim)).estoque, 100); assert.equal((await mat(M.areia)).estoque, 10); assert.equal((await mat(M.cim)).custoMedio, 30);
    const v = await ok(admin.get('/api/vendas-material/' + vid)); assert.equal(v.status, 'Cancelada'); assert.ok(v.receber.every(c => c.status === 'Cancelada'));
    assert.ok(v.movimentos.every(m => m.estornada)); assert.equal(v.totais.custoC, 115000, 'o custo da venda cancelada continua sendo o da baixa');
    assert.equal((await admin.post(`/api/vendas-material/${vid}/cancelar`, { motivo: 'de novo' })).status, 409);
  });

  await t.test('à vista com recebimento no ato; sem permissão de baixa não recebe; vendedor não vê margem nem cancela venda', async () => {
    const vend = await S.usuario('Vendedor', ['vendasmat:ver', 'vendasmat:criar', 'vendasmat:editar', 'vendasmat:confirmar']);
    const o = await vend.get('/api/vendas-material/opcoes'); assert.equal(o.status, 200); assert.equal(o.dados.podeMargem, false); assert.ok(o.dados.materiais.every(m => m.custoMedioC === undefined));
    const id = (await ok(vend.post('/api/vendas-material', { clienteNome: 'Cliente de balcão', itens: [item(M.cim, 10, 45)] }))).id;
    const v = (await vend.get('/api/vendas-material/' + id)).dados; assert.equal(v.totais.margemC, undefined); assert.equal(v.itens[0].custoUnitC, undefined);
    assert.equal((await vend.post(`/api/vendas-material/${id}/confirmar`, { entrada: { valor: 450, recebida: true } })).status, 403, 'receber exige financeiro:liquidar');
    await ok(vend.post(`/api/vendas-material/${id}/confirmar`, { entrada: { valor: 450, vencimento: M.hoje } }));
    assert.equal((await mat(M.cim)).estoque, 90);
    assert.equal((await vend.post(`/api/vendas-material/${id}/cancelar`, { motivo: 'erro' })).status, 403, 'cancelar confirmada exige vendasmat:cancelar');
    assert.equal((await vend.get('/api/estoque/movimentacoes')).status, 403, 'quem só vende não precisa ver o estoque');
    const semVenda = await S.usuario('Estoquista', ['estoque:ver']); assert.equal((await semVenda.get('/api/vendas-material')).status, 403);
  });

  await t.test('backup leva as vendas de material', async () => {
    const b = await ok(admin.get('/api/backup/exportar')); assert.ok(b.tabelas.vendasMat.length >= 2); assert.ok(b.tabelas.vendaMatItens.length >= 3);
    await ok(admin.f('POST', '/api/backup/importar', Buffer.from(JSON.stringify(b)), { headers: { 'content-type': 'application/json' } }));
    await ok(admin.post('/api/auth/login', { email: 'admin@teste.com', senha: 'SenhaForte123' }));   // a importação encerra as sessões
    assert.ok((await ok(admin.get('/api/vendas-material'))).total >= 2);
  });
});
