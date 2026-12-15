'use strict';
const test = require('node:test'); const assert = require('node:assert/strict');
const { subir, massa, U } = require('./helpers');
const { comparar, totalItem } = require('../public/js/orcamento-calc');

test('cálculo do comparativo: totais por item, ranking, incompletos e melhor combinação', () => {
  assert.equal(totalItem(2.5, 11833), 29583, 'arredonda em centavos por item (29 582,5 → 29 583)');
  assert.equal(totalItem(0.1 + 0.2, 100), 30, 'sem erro de ponto flutuante');
  const itens = [{ id: 'a', qtd: 100 }, { id: 'b', qtd: 2.5 }];
  const forn = (id, freteC, precos, prazoDias) => ({ id, nome: id.toUpperCase(), freteC, prazoDias, precos });
  const r = comparar({ itens, fornecedores: [forn('f1', 5000, { a: 3690, b: 11833 }, 3), forn('f2', 0, { a: 3800, b: 11000 }, 5), forn('f3', null, { a: 3000 })] });
  assert.deepEqual(r.fornecedores.map(f => [f.id, f.subtotalC, f.totalC, f.posicao]), [['f1', 398583, 403583, 1], ['f2', 407500, 407500, 2], ['f3', 300000, null, null]]);
  assert.equal(r.melhorUnico.fornId, 'f1'); assert.equal(r.melhorUnico.economiaC, 3917);
  assert.equal(r.fornecedores[1].difC, 3917); assert.equal(r.fornecedores[1].difPct, 1);
  assert.equal(r.combinacao.totalC, 401500, 'item a do f1, item b do f2, frete só do f1 (f2 é grátis)'); assert.equal(r.combinacao.economiaVsUnicoC, 2083);
  assert.deepEqual(r.combinacao.atribuicao.map(a => [a.itemId, a.fornId]), [['a', 'f1'], ['b', 'f2']]);
  assert.ok(r.avisos.some(a => /F3.*frete não informado/.test(a)), 'quem não informou frete fica de fora e é avisado');
  assert.deepEqual(r.linhas[0].melhores, ['f3'], 'o menor preço unitário considera todos que cotaram');
  // frete alto compensa concentrar: o fornecedor barato num item perde pelo frete
  const r2 = comparar({ itens, fornecedores: [forn('f1', 1000, { a: 3700, b: 11800 }), forn('f2', 100000, { a: 3000, b: 11000 })] });
  assert.equal(r2.combinacao.usados.length, 1); assert.equal(r2.combinacao.usados[0].fornId, 'f1'); assert.equal(r2.combinacao.mesmoQueUnico, true);
  // empate
  const r3 = comparar({ itens: [{ id: 'a', qtd: 1 }], fornecedores: [forn('f1', 0, { a: 1000 }, 5), forn('f2', 0, { a: 1000 }, 2)] });
  assert.equal(r3.melhorUnico.empate, true); assert.equal(r3.melhorUnico.fornId, 'f2', 'empate: prazo menor primeiro');
  // item que ninguém cotou
  const r4 = comparar({ itens, fornecedores: [forn('f1', 0, { a: 3690 })] });
  assert.equal(r4.melhorUnico, null); assert.deepEqual(r4.combinacao.semCotacao, ['b']); assert.ok(r4.avisos.some(a => /sem nenhuma cotação/.test(a)));
  // ótimo exato contra força bruta independente (3 fornecedores, 4 itens)
  const it4 = [1, 2, 3, 4].map(n => ({ id: 'i' + n, qtd: n })), f4 = [forn('x', 700, { i1: 500, i2: 400, i3: 450, i4: 300 }), forn('y', 300, { i1: 450, i2: 480, i3: 440, i4: 350 }), forn('z', 100, { i1: 600, i2: 390, i3: 500, i4: 310 })];
  let melhor = Infinity; for (let m = 1; m < 8; m++) { const sel = f4.filter((_, k) => m & (1 << k)); const usados = new Set(); let t = 0; for (const it of it4) { let b = null; for (const f of sel) { const c = totalItem(it.qtd, f.precos[it.id]); if (!b || c < b.c) b = { c, f }; } t += b.c; usados.add(b.f.id); } t += [...usados].reduce((s, id) => s + f4.find(f => f.id === id).freteC, 0); melhor = Math.min(melhor, t); }
  assert.equal(comparar({ itens: it4, fornecedores: f4 }).combinacao.totalC, melhor, 'a combinação é o ótimo, não uma aproximação');
});

test('orçamentos de materiais: API, validações, fechamento, PDF e permissões', async t => {
  const S = await subir(); t.after(() => S.fechar()); const { admin, ok } = S; const M = await massa(S);
  const forn2 = (await ok(admin.post('/api/fornecedores', { nome: 'Casa do Construtor' }))).id, forn3 = (await ok(admin.post('/api/fornecedores', { nome: 'Aços Paulista' }))).id;
  const corpo = () => ({ titulo: 'Material da fundação', obraId: M.obra, validade: U.addDays(M.hoje, 15), obs: 'Entrega no portão 2',
    itens: [{ matId: M.cim, qtd: 100 }, { matId: M.areia, qtd: 2.5 }],
    fornecedores: [{ fornId: M.forn, frete: 500, prazoDias: 3, condicao: '28 dias', precos: { [M.cim]: 36.9, [M.areia]: 118.33 } }, { fornId: forn2, frete: 0, prazoDias: 5, precos: { [M.cim]: 38, [M.areia]: 110 } }, { fornId: forn3, frete: null, precos: { [M.cim]: 30 } }] });
  let orc;

  await t.test('validação por campo', async () => {
    const r = await admin.post('/api/orcamentos', { titulo: 'x', itens: [{ matId: M.cim, qtd: 0 }, { matId: M.cim, qtd: 1 }], fornecedores: [{ fornId: M.forn, frete: -5, precos: { [M.cim]: 1.234 } }, { fornId: M.forn }] });
    assert.equal(r.status, 422); for (const k of ['titulo', 'itens.0.qtd', 'itens.1.matId', 'fornecedores.0.frete', `fornecedores.0.precos.${M.cim}`, 'fornecedores.1.fornId']) assert.ok(r.dados.erros[k], k);
    assert.equal((await admin.post('/api/orcamentos', { titulo: 'Sem material', itens: [] })).dados.erros.itens, 'Escolha pelo menos um material.');
    const seis = Array.from({ length: 7 }, () => ({ fornId: M.forn })); assert.ok((await admin.post('/api/orcamentos', Object.assign(corpo(), { fornecedores: seis }))).dados.erros.fornecedores);
    assert.ok((await admin.post('/api/orcamentos', Object.assign(corpo(), { obraId: 'obr_x' }))).dados.erros.obraId);
    assert.ok((await admin.post('/api/orcamentos', Object.assign(corpo(), { fornecedores: [{ fornId: M.forn, precos: { mat_fora: 5 } }] }))).dados.erros['fornecedores.0.precos.mat_fora']);
  });

  await t.test('opções para montar o orçamento (não dependem do acesso às telas de estoque e fornecedores)', async () => {
    const leitor = await S.usuario('SoOrcamento', ['orcamentos:ver', 'orcamentos:criar']), o = await ok(leitor.get('/api/orcamentos/opcoes'));
    assert.ok(o.materiais.some(m => m.id === M.cim && m.unidade === 'saco') && o.fornecedores.some(f => f.id === M.forn) && o.obras.some(x => x.id === M.obra)); assert.equal(o.maxFornecedores, 6);
    assert.equal((await leitor.get('/api/obras')).status, 403, 'e o perfil continua sem acesso às outras telas');
  });

  await t.test('cria, numera e devolve o comparativo derivado', async () => {
    const c = await ok(admin.post('/api/orcamentos', corpo())); assert.equal(c.numero, 1); assert.equal((await ok(admin.post('/api/orcamentos', corpo()))).numero, 2);
    orc = await ok(admin.get('/api/orcamentos/' + c.id)); assert.equal(orc.status, 'Em cotação'); assert.equal(orc.itens.length, 2); assert.equal(orc.fornecedores.length, 3);
    const cmp = orc.comparacao; assert.equal(cmp.melhorUnico.nome, 'Casa do Construtor', '38×100 + 110×2,5 = R$ 4.075,00, frete grátis: ganha de R$ 4.485,83 do outro'); assert.equal(cmp.fornecedores[0].totalC, 369000 + 29583 + 50000);
    assert.equal(cmp.fornecedores[2].valido, false, 'sem frete e sem o 2º preço: fora do ranking'); assert.ok(cmp.combinacao);
    assert.equal(orc.fornecedores[0].precos[orc.itens[0].id], 3690, 'preço guardado em centavos');
  });

  await t.test('edição: versão, retrato de nome e substituição dos preços', async () => {
    await ok(admin.put('/api/materiais/' + M.cim, { versao: (await ok(admin.get('/api/materiais/' + M.cim))).versao, nome: 'Cimento renomeado', unidade: 'saco' }).then(r => r));
    assert.equal((await ok(admin.get('/api/orcamentos/' + orc.id))).itens[0].nome, 'Cimento', 'o orçamento guarda o nome da época');
    const b = corpo(); b.fornecedores[0].precos[M.cim] = 35; b.versao = orc.versao;
    assert.equal((await admin.put('/api/orcamentos/' + orc.id, b)).status, 200);
    assert.equal((await admin.put('/api/orcamentos/' + orc.id, b)).status, 409, 'versão antiga é recusada');
    orc = await ok(admin.get('/api/orcamentos/' + orc.id)); assert.equal(orc.fornecedores[0].precos[orc.itens[0].id], 3500); assert.equal(orc.itens[0].nome, 'Cimento renomeado', 'ao salvar, o retrato é renovado');
    assert.equal((await admin.put('/api/orcamentos/' + orc.id, { titulo: 'sem versão', itens: b.itens })).status, 400);
  });

  await t.test('PDF: abre inline, baixa como arquivo e traz os dados do comparativo', async () => {
    const r = await admin.get(`/api/orcamentos/${orc.id}/pdf`); assert.equal(r.status, 200); assert.match(r.headers.get('content-type'), /application\/pdf/); assert.match(r.headers.get('content-disposition'), /inline; filename="orcamento-0001\.pdf"/);
    const buf = r.dados; assert.equal(buf.subarray(0, 5).toString(), '%PDF-'); assert.match(buf.subarray(-6).toString(), /%%EOF/);
    const txt = buf.toString('latin1'); for (const s of ['Fornecedor Teste', 'Casa do Construtor', 'Material da funda', 'COMPENSA MAIS', 'TOTAL COM FRETE']) assert.ok(txt.includes(s), s);
    assert.match((await admin.get(`/api/orcamentos/${orc.id}/pdf?baixar=1`)).headers.get('content-disposition'), /attachment/);
    assert.equal((await admin.get('/api/orcamentos/orc_inexistente/pdf')).status, 404);
  });

  await t.test('listagem, fechar, reabrir e excluir', async () => {
    const l = await ok(admin.get('/api/orcamentos')); assert.equal(l.total, 2); assert.equal(l.itens[0].numero, 2); assert.equal(l.itens[0].melhor.nome, 'Casa do Construtor'); assert.equal(l.itens[0].obraNome, 'Obra Teste');
    assert.equal((await ok(admin.get('/api/orcamentos?busca=fundação'))).total, 2); assert.equal((await ok(admin.get('/api/orcamentos?busca=zzz'))).total, 0); assert.equal((await ok(admin.get('/api/orcamentos?busca=2'))).total, 1);
    const vazio = (await ok(admin.post('/api/orcamentos', { titulo: 'Só materiais', itens: [{ matId: M.cim, qtd: 5 }] }))).id;
    assert.equal((await admin.post(`/api/orcamentos/${vazio}/fechar`)).status, 409, 'sem preço e frete não fecha');
    await ok(admin.post(`/api/orcamentos/${orc.id}/fechar`)); assert.equal((await ok(admin.get('/api/orcamentos/' + orc.id))).status, 'Fechado');
    assert.equal((await admin.put('/api/orcamentos/' + orc.id, Object.assign(corpo(), { versao: 99 }))).status, 409, 'fechado não edita');
    assert.equal((await admin.del('/api/orcamentos/' + orc.id)).status, 409, 'fechado não exclui'); assert.equal((await admin.post(`/api/orcamentos/${orc.id}/fechar`)).status, 409);
    assert.equal((await admin.get(`/api/orcamentos/${orc.id}/pdf`)).status, 200, 'fechado ainda gera PDF');
    await ok(admin.post(`/api/orcamentos/${orc.id}/reabrir`)); assert.equal((await admin.del('/api/orcamentos/' + vazio)).status, 200); assert.equal((await admin.get('/api/orcamentos/' + vazio)).status, 404);
  });

  await t.test('permissões no servidor e auditoria', async () => {
    const leitor = await S.usuario('LeitorOrc', ['orcamentos:ver']), criador = await S.usuario('CriadorOrc', ['orcamentos:ver', 'orcamentos:criar']), sem = await S.usuario('SemOrc', ['obras:ver']);
    assert.equal((await sem.get('/api/orcamentos')).status, 403); assert.equal((await leitor.get('/api/orcamentos')).status, 200); assert.equal((await leitor.get(`/api/orcamentos/${orc.id}/pdf`)).status, 200);
    assert.equal((await leitor.post('/api/orcamentos', corpo())).status, 403); assert.equal((await criador.post('/api/orcamentos', corpo())).status, 200);
    assert.equal((await criador.put('/api/orcamentos/' + orc.id, Object.assign(corpo(), { versao: orc.versao }))).status, 403); assert.equal((await criador.post(`/api/orcamentos/${orc.id}/fechar`)).status, 403); assert.equal((await criador.del('/api/orcamentos/' + orc.id)).status, 403);
    const aud = (await ok(admin.get('/api/auditoria?tamanho=200'))).itens.map(a => a.resumo).join('\n'); assert.match(aud, /Orçamento nº 1 criado/); assert.match(aud, /Orçamento nº 1 fechado/); assert.match(aud, /Orçamento nº 1 reaberto/);
    const bak = await ok(admin.get('/api/backup/exportar')); assert.ok(bak.tabelas.orcamentos.length >= 2 && bak.tabelas.orcamentoPrecos.length > 0, 'os orçamentos entram no backup');
  });
});
