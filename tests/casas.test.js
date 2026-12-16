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
    await ok(a.put('/api/plantas/' + id, { rev: 0, seq: 0, p: demo() }));
    await post(path, { fase: 'Orçamento', rev: 1, cliente: 'Teste', escopo: 'Pilares e placas', valor: 100.01 });
    await post(path, { fase: 'Contrato', assinatura: dia, contrato: 'Contrato teste', cat: 'cat_venda' });
    const func = async (nome) => (await post('funcionarios', { nome })).id;
    const jonathan = await func('Jonathan'),
      carlos = await func('Carlos');
    const { obra } = await post(path, { fase: 'Cadastro', jonathan, carlos, inicio: dia, previsao: dia });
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
    const casa = await get();
    assert.equal(casa.historico.length, 15);
    assert.equal(
      casa.parcelas.reduce((s, c) => s + c.valorC, 0),
      10001,
    );
    assert.equal((await ok(a.get('/api/dataset'))).obras[0].status, 'Concluída');
  } finally {
    await api.fechar();
  }
});
