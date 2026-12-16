const { subir } = require('./helpers');
const test = require('node:test'),
  assert = require('node:assert/strict');
const jpeg = require('jpeg-js');
const foto = jpeg.encode({ width: 10, height: 10, data: Buffer.alloc(400, 120) }, 80).data;
const pic = (legenda) => ({ foto: foto.toString('base64'), legenda });
test('Imóveis próprios · galeria, integridade, permissões e backup', async () => {
  const api = await subir(),
    { admin: a, ok } = api;
  try {
    const path = '/api/imoveis';
    const { id } = await ok(a.post(path, { nome: 'Casa azul', fotos: [pic('Fachada'), pic('Sala')] }));
    const url = path + '/' + id;
    const row = await ok(a.get(url));
    const [f, g] = row.fotos;
    assert.equal(f.legenda, 'Fachada');
    assert.equal(f.foto, undefined);
    const image = url + '/fotos/' + f.id;
    assert.equal((await api.cliente().get(image)).status, 401);
    const viewer = await api.usuario('leitor', ['imoveis:ver']);
    assert.deepEqual(await ok(viewer.get(image)), foto);
    assert.equal(jpeg.decode(await ok(viewer.get(image + '?mini=1'))).width, 10);
    const editor = await api.usuario('editor', ['imoveis:ver', 'imoveis:editar']);
    assert.equal((await viewer.put(url, { versao: row.versao, fotos: [] })).status, 403);
    assert.equal((await editor.put(url, { versao: row.versao, fotos: [f] })).status, 403);
    assert.equal((await a.put(url, { versao: row.versao, fotos: [f, f] })).status, 400);
    await ok(editor.put(url, { versao: row.versao, fotos: [g, f] }));
    assert.equal((await ok(a.get(path))).itens[0].fotos[0].id, g.id);
    assert.equal((await a.put(url, { versao: row.versao, fotos: [] })).status, 409);
    const other = (await ok(a.post(path, { nome: 'Terreno' }))).id;
    assert.equal((await a.get(path + '/' + other + '/fotos/' + f.id)).status, 404);
    assert.equal((await a.put(path + '/' + other, { versao: 1, fotos: [g] })).status, 400);
    for (const fotos of [[{ foto: 'PHN2Zz4=' }], [{ foto: '/9j/2Q==' }], Array(13).fill(pic('Teste'))]) {
      assert.equal((await a.post(path, { nome: 'Invalido', fotos })).status, 400);
    }
    assert.equal((await ok(a.get(path))).total, 2);
    const backup = await ok(a.get('/api/backup/exportar'));
    const data = Buffer.isBuffer(backup) ? JSON.parse(backup) : backup;
    assert.equal(data.tabelas.fotos_imoveis.length, 2);
    await ok(a.put(url, { versao: row.versao + 1, fotos: [g] }));
    assert.equal((await a.get(image)).status, 404);
    await ok(a.del(url));
    assert.equal((await a.get(url + '/fotos/' + g.id)).status, 404);
  } finally {
    await api.fechar();
  }
});
test('Sócios · acesso, associação múltipla, histórico e restauração', async () => {
  const api = await subir(),
    { admin: a, ok } = api;
  try {
    const s = '/api/socios',
      p = '/api/imoveis';
    const { id: x } = await ok(a.post(s, { nome: 'Ana', documento: '52998224725' }));
    assert.equal((await a.post(s, { nome: 'Outro', documento: '52998224725' })).status, 422);
    const { id: y } = await ok(a.post(s, { nome: 'Bruno' }));
    for (const participacaoEmpresa of [undefined, null, -1, 0, 100, 101, '12.123', 'abc']) {
      assert.equal((await a.post(p, { nome: 'Inválido', socios: [x], participacaoEmpresa })).status, 422);
    }
    assert.equal((await a.post(p, { nome: 'Sem sócio', participacaoEmpresa: 50 })).status, 400);
    const { id } = await ok(a.post(p, { nome: 'Casa', socios: [x, y], participacaoEmpresa: '60,25', fotos: [pic('Vista')] }));
    const url = p + '/' + id;
    const row = await ok(a.get(url));
    assert.deepEqual(
      row.socios.map((o) => o.id),
      [x, y],
    );
    assert.equal(row.participacaoEmpresa, 60.25);
    assert.match((await ok(a.get(p + '/exportar.csv'))).toString(), /"60,25"/);
    assert.equal((await ok(a.get(s + '/' + x))).imoveis[0].id, id);
    const editor = await api.usuario('operador', ['imoveis:editar']);
    assert.equal((await editor.get(s + '/opcoes')).status, 403);
    assert.equal((await ok(editor.get(url))).socios, undefined);
    assert.equal((await ok(editor.get(url))).participacaoEmpresa, null);
    assert.equal((await editor.put(url, { versao: 1, participacaoEmpresa: 70 })).status, 403);
    assert.equal((await editor.put(url, { versao: 1, socios: [] })).status, 403);
    await ok(editor.put(url, { versao: 1, nome: 'Casa nova' }));
    assert.equal((await a.del(s + '/' + x)).status, 409);
    await ok(a.post(s + '/' + x + '/arquivar'));
    assert.equal((await ok(a.get(s + '/opcoes'))).length, 1);
    for (const socios of [[x], [y, y], ['invalido']])
      assert.equal((await a.post(p, { nome: 'Falha', socios })).status, 400);
    assert.equal((await ok(a.get(p))).total, 1);
    assert.equal((await ok(a.get(url))).participacaoEmpresa, 60.25);
    await ok(a.put(url, { versao: 2, socios: [x], participacaoEmpresa: 42.5 }));
    const backup = await ok(a.get('/api/backup/exportar'));
    await ok(a.put(url, { versao: 3, socios: [] }));
    assert.equal((await ok(a.get(url))).participacaoEmpresa, null);
    await ok(a.del(s + '/' + x));
    await ok(a.del(url));
    await ok(a.post('/api/backup/importar', backup));
    await ok(a.post('/api/auth/login', { email: 'admin@teste.com', senha: 'SenhaForte123' }));
    assert.deepEqual(
      (await ok(a.get(url))).socios.map((o) => o.id),
      [x],
    );
    assert.equal((await ok(a.get(url))).participacaoEmpresa, 42.5);
    assert.deepEqual(await ok(a.get(url + '/fotos/' + row.fotos[0].id)), foto);
  } finally {
    await api.fechar();
  }
});
