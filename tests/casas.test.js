const test = require('node:test'),
  assert = require('node:assert/strict');
const { subir } = require('./helpers'),
  { demo } = require('./planta-fixture');
test('Casas 70% da planta ao laudo', async () => {
  const api = await subir(),
    { admin: a, ok } = api;
  try {
    const post = (p, b) => ok(a.post('/api/' + p, b)),
      get = async () => (await ok(a.get('/api/dataset'))).casas[0];
    const dia = '2026-01-01',
      { id } = await post('casas', { nome: 'Casa teste' }),
      path = 'casas/' + id;
    assert.equal((await get()).modalidade, 'Casa 70%');
    await ok(a.put('/api/plantas/' + id, { rev: 0, seq: 0, p: demo() }));
    await post(path, {
      fase: 'Orçamento',
      rev: 1,
      cliente: 'Teste',
      escopo: 'Pilares e placas',
      valor: 100.01,
      itens: [{ nome: 'Montagem', valor: 100.01 }],
    });
    const pdf = async (tipo) => {
      const file = await ok(a.get('/api/' + path + '/' + tipo + '.pdf?baixar=1'));
      assert.equal(file.subarray(0, 4).toString(), '%PDF');
      if (process.env.SHOTS) require('fs').writeFileSync(process.env.SHOTS + '/' + tipo + '.pdf', file);
    };
    await pdf('proposta');
    await post(path, { fase: 'Contrato', assinatura: dia, contrato: 'Contrato teste', cat: 'cat_venda' });
    const func = async (nome) => (await post('funcionarios', { nome })).id;
    const jonathan = await func('Jonathan'),
      carlos = await func('Carlos');
    const { obra } = await post(path, { fase: 'Cadastro', jonathan, carlos, inicio: dia, previsao: dia, cno: '0012', cib: 'ABC-34' });
    const registro = await ok(a.get('/api/obras/' + obra));
    assert.equal(registro.cno, '0012');
    assert.equal(registro.cib, 'ABC-34');
    assert.ok((await a.post('/api/obras/' + obra + '/passos', { nome: 'Teste', ini: dia, fim: dia })).status >= 400);
    for (let indice = 0; indice < 15; indice++) {
      const b = { indice, dia, agenda: dia, func: carlos, fase: 'Execução' };
      if ([0, 6, 8].includes(indice)) {
        const c = (await get()).parcelas.at(-1),
          url = 'contas/' + c.id + '/liquidar';
        assert.ok((await a.post('/api/' + path, b)).status >= 400);
        await post(url, { valor: 1 });
        assert.ok((await a.post('/api/' + path, b)).status >= 400);
        const baixa = await post(url, {});
        if (indice === 8) {
          await post('liquidacoes/' + baixa.id + '/estornar', { motivo: 'Teste' });
          assert.ok((await a.post('/api/' + path, b)).status >= 400);
          await post(url, {});
        }
      }
      if (indice === 14) {
        assert.ok((await a.post('/api/' + path, b)).status >= 400);
        b.laudo = (
          await ok(
            a.f(
              'POST',
              '/api/documentos?entidade=obras&entidadeId=' + obra + '&tipo=Laudo&nome=teste.pdf',
              Buffer.from('%PDF-teste'),
              { headers: { 'content-type': 'application/pdf' } },
            ),
          )
        ).id;
        b.assinado = true;
      }
      await post(path, b);
    }
    await pdf('proposta');
    await pdf('relatorio');
    const casa = await get();
    assert.equal(casa.historico.length, 15);
    assert.equal(
      casa.parcelas.reduce((s, c) => s + c.valorC, 0),
      10001,
    );
    assert.equal((await ok(a.get('/api/dataset'))).obras[0].status, 'Concluída');
    const url = '/api/exclusoes/casas/' + id;
    const previa = await ok(a.get(url));
    const viaObra = await ok(a.get('/api/exclusoes/obras/'+obra));
    assert.deepEqual(viaObra.resumo,previa.resumo);
    assert.equal(previa.financeiro.receber,10001);
    assert.equal(previa.financeiro.baixas,10001);
    const arquivo = require('node:path').join(process.env.DATA_DIR,'uploads',casa.laudo);
    const fs = require('node:fs');
    assert.ok(fs.existsSync(arquivo));
    const resultado = await ok(a.post(url,{ chave:previa.chave, confirmacao:'EXCLUIR' }));
    assert.equal(resultado.pendentes,0);
    assert.ok(!fs.existsSync(arquivo));
    const { q } = require('../server/db');
    for (const tab of ['casas','parcelasCasa','obras','plantas','passos','contratos','contas','liquidacoes','documentos'])
      assert.equal(await q.val('SELECT COUNT(*) FROM '+tab),0,tab);
    assert.equal(await q.val('SELECT COUNT(*) FROM funcionarios'),2);
  } finally {
    await api.fechar();
  }
});
test('Medidas externas, internas e vãos usam as faces e eixos corretos', () => {
  const g = require('../public/js/planta/motor'),
    p = demo(),
    t = g.medidas(p, g.model(p));
  assert.equal(t[0][1][0][1], '9,10 × 6,10 m');
  assert.match(t[1][1][0][1], /2,90 × 2,90/);
  assert.equal(t[2][1].length, p.walls.length);
  assert.equal(t[3][1].length, p.gaps.length * 2);
  assert.match(t[3][1][1][1], /A 1,00 m/);
});

test('Modalidade e adicionais acompanham a revisão da proposta', async (t) => {
  const api = await subir(), { admin: a, ok } = api;
  t.after(() => api.fechar());
  const criar = modalidade => a.post('/api/casas', { nome: 'Casa teste', modalidade });
  assert.equal((await criar('Outra')).status, 400);
  const { id } = await ok(criar('Casa 100%'));
  const get = async () => (await ok(a.get('/api/dataset'))).casas.find(c => c.id === id);
  assert.equal((await get()).modalidade, 'Casa 100%');
  await ok(a.put('/api/plantas/' + id, { rev: 0, seq: 0, p: demo() }));
  const url = '/api/casas/' + id;
  const orcar = modalidade => ok(a.post(url, {
    fase: 'Orçamento', rev: 1, cliente: 'Teste', escopo: 'Pilares',
    modalidade, adicionais: 'Piso especial', valor: 100,
  }));
  await orcar('Casa 70% com adicionais');
  assert.equal((await get()).adicionais, 'Piso especial');
  const file = await ok(a.get(url + '/proposta.pdf?baixar=1'));
  assert.equal(file.subarray(0, 4).toString(), '%PDF');
  if (process.env.SHOTS) require('fs').writeFileSync(process.env.SHOTS + '/extra.pdf', file);
  await ok(a.post(url, { fase: 'Contrato', revisar: true }));
  await orcar('Casa 100%');
  const casa = await get();
  assert.equal(casa.modalidade, 'Casa 100%');
  assert.equal(casa.adicionais, undefined);
});
