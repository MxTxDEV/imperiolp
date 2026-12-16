const test = require('node:test'),
  assert = require('node:assert/strict');
const { subir, U } = require('./helpers');
test('Documentos de imóveis · formatos, acesso, vínculo e integridade', async (t) => {
  const api = await subir();
  t.after(() => api.fechar());
  const { admin: a, ok } = api;
  const { id } = await ok(a.post('/api/imoveis', { nome: 'Casa' }));
  const path = '/api/documentos',
    query = '?entidade=imoveis&entidadeId=' + id;
  const upload = (cliente, buf) =>
    cliente.f('POST', path + query + '&nome=Escritura.pdf&tipo=Escritura&validade=' + U.hoje(), buf, {
      headers: { 'content-type': 'application/pdf' },
    });
  const privado = await api.usuario('Doc', ['documentos:criar', 'documentos:excluir']);
  const leitor = await api.usuario('Leitura', ['documentos:ver', 'imoveis:ver']);
  const pdf = Buffer.from('%PDF-1.4\narquivo');
  assert.equal((await upload(privado, pdf)).status, 403);
  assert.equal((await upload(leitor, pdf)).status, 403);
  assert.equal((await upload(a, Buffer.alloc(0))).status, 422);
  const doc = await ok(upload(a, pdf));
  const arq = path + '/' + doc.id + '/arquivo';
  assert.equal((await privado.get(arq)).status, 403);
  assert.equal((await privado.del(path + '/' + doc.id)).status, 403);
  assert.equal((await ok(privado.get(path))).total, 0);
  assert.equal((await privado.get(path + query)).status, 403);
  assert.ok(!(await ok(privado.get('/api/alertas'))).some((a) => a.t.includes('Escritura')));
  assert.ok((await ok(leitor.get('/api/alertas'))).some((a) => a.t.includes('Escritura')));
  assert.equal((await ok(leitor.get('/api/imoveis/' + id))).totalDocumentos, 1);
  assert.equal((await a.del('/api/imoveis/' + id)).status, 409);
  assert.deepEqual(await ok(leitor.get(arq)), pdf);
  assert.match((await leitor.get(arq + '?abrir=1')).headers.get('content-disposition'), /^inline/);
  for (const [buf, mime] of [
    [Buffer.from('<svg></svg>'), 'application/octet-stream'],
    [Buffer.from([0, 255, 123]), 'application/octet-stream'],
    [require('fs').readFileSync('public/img/marca.png'), 'image/png'],
  ]) {
    const d = await ok(upload(a, buf));
    const resp = await leitor.get(path + '/' + d.id + '/arquivo?abrir=1');
    assert.equal(resp.headers.get('content-type'), mime);
    assert.deepEqual(resp.dados, buf);
    assert.match(resp.headers.get('content-disposition'), mime.startsWith('image') ? /^inline/ : /^attachment/);
    await ok(a.del(path + '/' + d.id));
  }
  await ok(a.del(path + '/' + doc.id));
  assert.equal((await a.get(arq)).status, 404);
  await ok(a.del('/api/imoveis/' + id));
});
