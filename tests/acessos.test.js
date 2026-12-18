const { subir } = require('./helpers');
const test = require('node:test'),
  assert = require('node:assert/strict');

test('Acessos individuais, delegação, sessões e backup', async (t) => {
  const api = await subir();
  t.after(() => api.fechar());
  const { admin: a, ok } = api,
    url = '/api/usuarios',
    email = 'individual@teste.com';
  const dados = { email, nome: 'Teste', senha: 'Temporaria123', roleId: null };
  for (const permissoes of [['*'], ['inventada'], null])
    assert.equal((await a.post(url, { ...dados, permissoes })).status, 422);
  const { id } = await ok(a.post(url, { ...dados, permissoes: ['imoveis:editar'] }));
  const path = url + '/' + id,
    user = api.cliente();
  const get = async () => (await ok(a.get(url))).find((u) => u.id === id);
  const login = () => user.post('/api/auth/login', { email, senha: 'NovaSenha12345' });
  await ok(user.post('/api/auth/login', { email, senha: dados.senha }));
  await ok(user.post('/api/auth/senha', { atual: dados.senha, nova: 'NovaSenha12345' }));
  assert.equal((await user.get('/api/imoveis')).status, 200);
  assert.equal((await user.get('/api/obras')).status, 403);
  assert.equal((await get()).sessoes, 1);
  await ok(a.post(path + '/encerrar-sessoes'));
  assert.equal((await user.get('/api/auth/eu')).status, 401);
  await ok(login());
  const painel = await api.usuario('Painel', ['painel:ver']);
  const cache = await ok(painel.get('/api/dataset'));
  assert.deepEqual(cache.usuarios, []);
  assert.deepEqual(cache.bancos, []);
  assert.deepEqual(cache.categorias, []);
  assert.ok((await ok(a.get('/api/dataset'))).categorias.length);
  const gestor = await api.usuario('Gestor', ['admin:usuarios', 'admin:perfis']);
  assert.equal((await gestor.post(url, { ...dados, roleId: 'role_admin' })).status, 403);
  assert.equal((await gestor.post('/api/perfis', { nome: 'Teste', permissoes: ['admin:backup'] })).status, 403);
  assert.equal((await gestor.put(path, { versao: (await get()).versao, ativo: false })).status, 403);
  await ok(a.put(path, { versao: (await get()).versao, permissoes: ['obras:ver'] }));
  assert.equal((await user.get('/api/auth/eu')).status, 401);
  await ok(login());
  assert.equal((await user.get('/api/imoveis')).status, 403);
  const backup = await ok(a.get('/api/backup/exportar'));
  const role = await ok(a.post('/api/perfis', { nome: 'Leitura', permissoes: ['imoveis:ver'] }));
  await ok(a.put(path, { versao: (await get()).versao, roleId: role.id }));
  assert.equal((await get()).perfil, 'Leitura');
  await ok(login());
  await ok(a.put(path, { versao: (await get()).versao, ativo: false }));
  assert.equal((await login()).status, 401);
  await ok(a.post('/api/backup/importar', backup));
  assert.deepEqual((await ok(login())).usuario.permissoes, ['obras:ver']);
});

test('Tipos, referência, CNO e CIB nos cadastros', async (t) => {
  const api = await subir();
  t.after(() => api.fechar());
  const { admin: a, ok } = api,
    path = '/api/imoveis';
  await ok(a.post(path + '/tipos', { nome: 'Chácara' }));
  assert.equal((await a.post(path + '/tipos', { nome: ' chácara ' })).status, 422);
  assert.equal((await a.post(path, { nome: 'Teste', tipo: 'Inexistente' })).status, 422);
  assert.equal((await a.post(path, { nome: '', novoTipo: 'Motel' })).status, 422);
  assert.ok(!(await ok(a.get('/api/dataset'))).tiposImoveis.includes('Motel'));
  const dados = { nome: 'Casa modelo', referencia: 'REF-0001', cno: '01.123', cib: 'ABC-123' };
  const { id } = await ok(a.post(path, { ...dados, tipo: 'Chácara' }));
  for (const termo of ['ref-0001', dados.cno, dados.cib])
    assert.equal((await ok(a.get(path + '?busca=' + termo))).itens[0].id, id);
  const csv = (await ok(a.get(path + '/exportar.csv'))).toString();
  assert.match(csv, /"Tipo";"Referência";"Situação";"CNO da obra";"CIB"/);
  assert.match(csv, /"01\.123";"ABC-123"/);
  const obra = await ok(a.post('/api/obras', { ...dados, inicio: '2026-01-01', previsao: '2026-12-31' }));
  assert.equal((await ok(a.get('/api/obras/' + obra.id))).cno, dados.cno);
  const backup = await ok(a.get('/api/backup/exportar'));
  await ok(a.post('/api/backup/importar', backup));
  await ok(a.post('/api/auth/login', { email: 'admin@teste.com', senha: 'SenhaForte123' }));
  assert.equal((await ok(a.get(path + '/' + id))).tipo, 'Chácara');
});

test('Cadastro de tipos mantém vínculos e respeita permissões', async (t) => {
  const api = await subir();
  t.after(() => api.fechar());
  const { admin: a, ok } = api;
  const leitor = await api.usuario('Leitor', ['imoveis:ver']);
  const ops = '/api/tipos-imoveis?nome=',
    lista = '/api/imoveis/tipos';
  await ok(a.post(lista, { nome: 'Loja' }));
  const { id } = await ok(a.post('/api/imoveis', { nome: 'Loja A', tipo: 'Loja' }));
  const url = '/api/imoveis/' + id;
  await ok(a.post(url + '/arquivar'));
  const reg = await ok(a.get(url));
  assert.equal(Number((await ok(leitor.get(lista))).find((t) => t.nome === 'Loja').total), 1);
  assert.equal((await leitor.put(ops + 'Loja', { nome: 'Sala' })).status, 403);
  assert.equal((await leitor.del(ops + 'Loja')).status, 403);
  assert.equal((await a.del(ops + 'Loja')).status, 409);
  assert.equal((await a.del(ops + 'Terreno')).status, 409);
  assert.equal((await a.put(ops + 'Loja', { nome: 'Casa' })).status, 422);
  await ok(a.put(ops + 'Loja', { nome: 'Loja térrea' }));
  const novo = await ok(a.get(url));
  assert.equal(novo.tipo, 'Loja térrea');
  assert.equal(novo.versao, reg.versao + 1);
  await ok(a.del(url));
  await ok(a.del(ops + encodeURIComponent(novo.tipo)));
});

test('Situações dos imóveis, substituição, permissões e padrão', async (t) => {
  const api = await subir();
  t.after(() => api.fechar());
  const { admin: a, ok } = api;
  const leitor = await api.usuario('Leitor', ['imoveis:ver']);
  const base = '/api/situacoes-imoveis',
    lista = '/api/imoveis';
  const url = (nome) => base + '?nome=' + encodeURIComponent(nome);
  assert.equal((await leitor.post(base, { nome: 'Teste' })).status, 403);
  await ok(a.post(base, { nome: 'Em análise' }));
  assert.equal((await a.post(base, { nome: ' em   análise ' })).status, 422);
  const { id } = await ok(a.post(lista, { nome: 'Casa A', status: 'Em análise' }));
  const alvo = lista + '/' + id;
  await ok(a.post(alvo + '/arquivar'));
  await ok(a.put(url('Em análise'), { nome: 'Reserva' }));
  assert.equal((await ok(a.get(alvo))).status, 'Reserva');
  assert.equal((await a.del(url('Reserva'))).status, 409);
  assert.equal((await leitor.del(url('Reserva') + '&substituta=Vendido')).status, 403);
  await ok(a.del(url('Reserva') + '&substituta=Vendido'));
  assert.equal((await ok(a.get(alvo))).status, 'Vendido');
  assert.equal((await a.post(lista, { nome: 'Casa B', status: 'Reserva' })).status, 422);
  await ok(a.del(url('Disponível') + '&substituta=Alugado'));
  const casa = await ok(a.post(lista, { nome: 'Casa C' }));
  assert.equal((await ok(a.get(lista + '/' + casa.id))).status, 'Alugado');
  assert.equal((await ok(a.get('/api/dataset'))).situacoesImoveis[0], 'Alugado');
  await ok(a.del(url('Em obras')));
  assert.ok(!(await ok(a.get(base))).some((s) => s.nome === 'Em obras'));
});
