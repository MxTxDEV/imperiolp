'use strict';
const test = require('node:test'),
  assert = require('node:assert/strict');
const { gzipSync } = require('node:zlib');
const { subir } = require('./helpers');
const { q } = require('../server/db');
const { sincronizar } = require('../server/services/recebidas');
const { cnpj, chave, base, certificado, xml, nfse } = require('./helpers/recebidas');
const zip = (x) => gzipSync(x).toString('base64');
const sefaz = (n, x) => ({
  status: 200,
  body: `<s:Envelope xmlns:s="urn:test"><s:Body><retDistDFeInt><cStat>138</cStat><ultNSU>${n}</ultNSU><maxNSU>${n}</maxNSU>
<loteDistDFeInt><docZip NSU="${n}">${zip(x)}</docZip></loteDistDFeInt></retDistDFeInt></s:Body></s:Envelope>`,
});
test('Recebidas por CNPJ, A1 e distribuição por NSU', async (t) => {
  const api = await subir(),
    { ok, admin: a } = api;
  t.after(() => api.fechar());
  const leitor = await api.usuario('Consulta', ['fiscal:ver']);
  const cfg = { cnpj, uf: 'MG', arquivo: certificado(), senha: 'teste-local' };
  const salvar = (b) => a.put(base + '/certificado', b);
  assert.equal((await leitor.put(base + '/certificado', cfg)).status, 403);
  assert.equal((await leitor.post(base + '/consultar/NFE')).status, 403);
  assert.equal((await salvar({ ...cfg, senha: 'outra' })).status, 400);
  assert.equal((await salvar({ ...cfg, cnpj: '04252011000110' })).status, 400);
  assert.equal((await salvar({ ...cfg, ambiente: 'HOMOLOGACAO' })).status, 400);
  await ok(salvar(cfg));
  const estado = await ok(leitor.get(base + '/estado'));
  assert.ok(estado.ativo && !estado.segredo);
  const bak = await ok(a.get('/api/backup/exportar'));
  assert.equal(bak.tabelas.fiscalA1[0].segredo, null);
  assert.ok(!JSON.stringify(bak).includes(cfg.senha));
  const ctx = { user: { id: leitor.id, nome: 'Teste' } };
  const resumo = `<resNFe><chNFe>${chave}</chNFe><dhEmi>2026-03-01</dhEmi><vNF>123.45</vNF><xNome>Loja</xNome><CNPJ>12345678000190</CNPJ></resNFe>`;
  const r = await sincronizar(ctx, 'NFE', async (p, cred) => {
    assert.ok(cred.key && cred.cert);
    assert.match(p.url, /www1\.nfe/);
    assert.match(p.body, /<cUFAutor>31/);
    assert.match(p.body, /<tpAmb>1/);
    assert.match(p.body, /<ultNSU>000000000000000/);
    return sefaz(1, resumo);
  });
  assert.equal(r.alteradas, 1);
  const liberacao = await q.val("SELECT proxima FROM fiscalFilas WHERE tipo='NFE'");
  assert.ok(Date.parse(liberacao) - Date.now() > 61 * 60000);
  await ok(salvar({ cnpj, uf: 'MG' }));
  assert.equal((await a.post(base + '/consultar/NFE')).status, 409);
  assert.equal((await ok(a.get(base + '/estado'))).ambiente, 'PRODUCAO');
  const lista = async () => ok(a.get(base));
  const pendente = (await lista()).itens[0];
  assert.ok(pendente.resumo);
  assert.equal((await a.get(base + '/' + pendente.id + '/pdf')).status, 409);
  const upload = (x) => a.f('POST', base + '/xml', Buffer.from(x), { headers: { 'content-type': 'application/xml' } });
  assert.equal((await upload(xml.replace(cnpj, '04252011000110'))).status, 400);
  assert.equal((await upload('<!DOCTYPE foo>' + xml)).status, 400);
  assert.equal((await ok(upload(xml))).alteradas, 1);
  assert.equal((await ok(upload(xml))).alteradas, 0);
  const completa = (await lista()).itens[0];
  assert.equal(completa.id, pendente.id);
  assert.equal(completa.valorC, 12345);
  assert.equal(completa.resumo, false);
  const pdf = await ok(a.get(base + '/' + completa.id + '/pdf'));
  assert.equal(pdf.subarray(0, 4).toString(), '%PDF');
  assert.equal((await ok(a.get(base + '/' + completa.id + '/xml'))).toString(), xml);
  await sincronizar(ctx, 'NFSE', async (p) => {
    if (p.url.includes('/DFe/10?')) return { status: 404, body: JSON.stringify({ Erros: [{ Codigo: 'E2215' }] }) };
    assert.match(p.url, /adn\.nfse\.gov\.br.*DFe\/0\?cnpjConsulta=11222333000181/);
    return {
      status: 200,
      body: JSON.stringify({
        LoteDFe: [
          { NSU: 9, ArquivoXml: zip(nfse) },
          { NSU: 10, ArquivoXml: zip(nfse.replace(cnpj, '12345678000190')) },
        ],
      }),
    };
  });
  const tudo = await lista();
  assert.equal(tudo.total, 2);
  assert.equal(tudo.itens[0].valorC, 9020);
  await q.run("UPDATE fiscalFilas SET proxima=NULL WHERE tipo='NFE'");
  await sincronizar(ctx, 'NFE', async (p) => {
    assert.match(p.body, /<ultNSU>000000000000001/);
    return sefaz(2, `<resEvento><tpEvento>110111</tpEvento><chNFe>${chave}</chNFe></resEvento>`);
  });
  assert.equal((await lista()).itens[1].situacao, 'Cancelada');
  assert.notDeepEqual(await ok(a.get(base + '/' + completa.id + '/pdf')), pdf);
  await q.run("UPDATE fiscalFilas SET proxima=NULL WHERE tipo='NFE'");
  await assert.rejects(
    sincronizar(ctx, 'NFE', async () => ({ status: 200, body: '<retDistDFeInt><cStat>656</cStat></retDistDFeInt>' })),
    /656/,
  );
  assert.equal(await q.val("SELECT nsu FROM fiscalFilas WHERE tipo='NFE'"), '2');
  assert.equal(await q.val("SELECT nsu FROM fiscalFilas WHERE tipo='NFSE'"), '10');
  assert.ok(Date.parse(await q.val("SELECT proxima FROM fiscalFilas WHERE tipo='NFE'")) - Date.now() > 64 * 60000);
  await q.run('UPDATE fiscalFilas SET proxima=NULL');
  await ok(salvar({ cnpj, uf: 'MG', automatico: true }));
  const chamadas = [];
  const auto = () =>
    require('../server/services/recebidas').automatico(async (p) => {
      chamadas.push(p.url);
      return p.body
        ? { status: 200, body: '<retDistDFeInt><cStat>137</cStat><ultNSU>2</ultNSU></retDistDFeInt>' }
        : { status: 204, body: '' };
    });
  await Promise.all([auto(), auto()]);
  await auto();
  assert.equal(chamadas.length, 2);
  const backup = await ok(a.get('/api/backup/exportar'));
  assert.equal(backup.tabelas.fiscalA1[0].automatico, false);
  assert.equal(backup.tabelas.fiscalA1[0].segredo, null);
  assert.equal(backup.tabelas.fiscalRecebidas.length, 2);
  await ok(a.del(base + '/certificado'));
  assert.equal((await lista()).total, 2);
  assert.equal((await a.post(base + '/consultar/NFE')).status, 409);
  await ok(a.f('POST', '/api/backup/importar', backup));
  await ok(a.post('/api/auth/login', { email: 'admin@teste.com', senha: 'SenhaForte123' }));
  assert.equal((await lista()).total, 2);
  assert.equal((await ok(a.get(base + '/estado'))).ativo, false);
});

test('Recebidas • filtros, parcelas reais, baixas, entrada e devolução', async (t) => {
  const api = await subir(),
    { ok, admin: a } = api;
  t.after(api.fechar);
  const { cim, areia } = await require('./helpers').massa(api);
  await ok(a.put(base + '/certificado', { cnpj, uf: 'MG', arquivo: certificado(), senha: 'teste-local', automatico: true }));
  const x = xml.replace(
    '<total>',
    `<det><prod><xProd>Cimento</xProd><qCom>2</qCom><uCom>saco</uCom><vUnCom>50</vUnCom><vProd>100</vProd></prod></det>
 <det><prod><xProd>Areia</xProd><qCom>1</qCom><uCom>m³</uCom><vUnCom>23.45</vUnCom><vProd>23.45</vProd></prod></det>
 <cobr><dup><vDup>20.00</vDup><dVenc>2026-03-02</dVenc></dup><dup><vDup>103.45</vDup><dVenc>2026-04-14</dVenc></dup></cobr><total>`,
  );
  const upload = (body, auto = 1) =>
    a.f('POST', base + '/xml?auto=' + auto, Buffer.from(body), { headers: { 'content-type': 'application/xml' } });
  assert.equal((await ok(upload(x))).parcelas, 2);
  assert.equal((await ok(upload(x))).parcelas, 0);
  const list = async (query = '') => (await ok(a.get(base + query))).itens;
  const [n] = await list('?fornecedor=loj&documento=12.345.678%2F0001-90&numero=123&de=2026-03-01&ate=2026-03-01');
  assert.equal(n.pagamento, 'Em aberto');
  assert.equal(n.estoque, 'Não lançado');
  assert.equal((await list('?de=2026-03-02')).length, 0);
  const path = base + '/' + n.id,
    get = () => ok(a.get(path + '/detalhes'));
  const post = async (acao, body = {}) =>
    a.post(path + '/' + acao, { revisao: (await get()).revisao, importada: n.importada, motivo: 'Conferência', ...body });
  const leitor = await api.usuario('Leitor', ['fiscal:ver']);
  assert.equal((await leitor.post(path + '/entrada', {})).status, 403);
  assert.equal((await ok(leitor.get(path + '/detalhes'))).pagamento, 'Restrito');
  const { lancamentos: l } = await get();
  assert.deepEqual(
    l.map((e) => [e.vencimento, e.valorC]),
    [
      ['2026-03-02', 2000],
      ['2026-04-14', 10345],
    ],
  );
  assert.equal((await post('contas')).status, 409);
  const liqs = [];
  for (const c of l) {
    liqs.push((await ok(a.post('/api/contas/' + c.id + '/liquidar', {}))).id);
    assert.equal((await list())[0].pagamento, c === l[0] ? 'Parcialmente pago' : 'Pago');
  }
  assert.equal((await post('estornar-contas')).status, 409);
  for (const id of liqs) await ok(a.post('/api/liquidacoes/' + id + '/estornar', { motivo: 'Conferência' }));
  await ok(post('estornar-contas'));
  assert.equal((await get()).contas, false);
  await ok(post('contas'));
  assert.equal((await post('entrada', { materiais: [cim, 'invalido'] })).status, 422);
  assert.equal((await get()).movs.length, 0);
  const entradas = await Promise.all([1, 2].map(() => post('entrada', { materiais: [cim, areia] })));
  assert.deepEqual(entradas.map((r) => r.status).sort(), [200, 409]);
  assert.equal((await list('?pendente=estoque')).length, 0);
  assert.equal((await list())[0].processamento, 'Completa');
  const revisao = (await get()).revisao;
  const { lote } = await ok(post('devolver', { quantidades: [1, 0], revisao }));
  assert.equal((await post('devolver', { quantidades: [1, 0], revisao })).status, 409);
  assert.equal((await get()).produtos[0].disponivel, 1);
  assert.equal((await ok(a.get(path + '/devolucao/' + lote))).subarray(0, 4).toString(), '%PDF');
  assert.equal((await post('devolver', { quantidades: [2, 0] })).status, 400);
  assert.equal((await post('estornar-entrada')).status, 409);
  await ok(post('estornar-devolucao', { lote }));
  await ok(post('estornar-entrada'));
  assert.equal((await get()).entrada, false);
  assert.equal(await q.val('SELECT estoque FROM materiais WHERE id=?', cim), 0);
  await ok(upload(nfse));
  const serv = (await list('?tipo=NFSE'))[0];
  assert.equal(serv.estoque, 'Não se aplica');
  await ok(
    a.post(base + '/' + serv.id + '/contas', { revisao: serv.revisao, importada: serv.importada, vencimento: '2026-04-03' }),
  );
  assert.equal((await list('?tipo=NFSE'))[0].processamento, 'Completa');
  await ok(a.put(base + '/contas-auto', { ativo: true, cnpj }));
  await sincronizar(null, 'NFE', async () => sefaz(1, x.replace(chave, '7'.repeat(44)).replace('>123<', '>444<')));
  assert.equal((await list('?numero=444'))[0].contas, true);
});

test('XML completo cadastra emitente, conserva cadastro manual e sugere a despesa', async (t) => {
  const api = await subir(),
    { admin: a, ok } = api;
  t.after(api.fechar);
  await ok(a.put(base + '/certificado', { cnpj, uf: 'MG', arquivo: certificado(), senha: 'teste-local', automatico: true }));
  const doc = '04252011000110';
  const nota = xml
    .replace('12345678000190', doc)
    .replace(
      '</emit>',
      `<IE>00231</IE><xFant>Casa &amp; Cia</xFant><enderEmit><xLgr>Rua A</xLgr><nro>22</nro><xCpl>Sala 1</xCpl><xBairro>Centro</xBairro><xMun>Lavras</xMun><UF>MG</UF><CEP>37200000</CEP><fone>35912345678</fone><xPais>Brasil</xPais></enderEmit><email>loja@teste.com</email></emit>`,
    )
    .replace(
      '<total>',
      `<det><prod><xProd>Produto A</xProd><NCM>01234567</NCM><qCom>3</qCom><uCom>kg</uCom><vUnCom>42.1500</vUnCom><vProd>126.45</vProd><vDesc>3.00</vDesc></prod></det><cobr><dup><vDup>123.45</vDup><dVenc>2026-05-01</dVenc></dup></cobr><total>`,
    );
  const enviar = (x) => a.f('POST', base + '/xml?auto=1', Buffer.from(x), { headers: { 'content-type': 'application/xml' } });
  const listar = async () => (await ok(a.get('/api/fornecedores'))).itens;
  assert.equal((await enviar(nota.replace(cnpj, '11222333000180'))).status, 400);
  assert.equal((await listar()).length, 0);
  await sincronizar(null, 'NFE', async () => sefaz(1, nota));
  assert.equal((await listar()).length, 1);
  const [f] = await listar();
  assert.deepEqual(
    [
      f.nome,
      f.documento,
      f.fantasia,
      f.ie,
      f.endereco,
      f.numero,
      f.complemento,
      f.bairro,
      f.cidade,
      f.uf,
      f.cep,
      f.telefone,
      f.email,
      f.pais,
    ],
    [
      'Loja & Cia',
      doc,
      'Casa & Cia',
      '00231',
      'Rua A',
      '22',
      'Sala 1',
      'Centro',
      'Lavras',
      'MG',
      '37200000',
      '35912345678',
      'loja@teste.com',
      'Brasil',
    ],
  );
  const url = '/api/fornecedores/' + f.id;
  await ok(
    a.put(url, { versao: f.versao, novaCategoria: 'Materiais de construção', email: 'manual@teste.com', obs: 'Preferencial' }),
  );
  const padrao = (await ok(a.get(url))).categoriaPadraoId;
  assert.ok(padrao);
  const segunda = nota.replace(chave, '4'.repeat(44));
  assert.equal((await ok(enviar(segunda))).parcelas, 1);
  await ok(enviar(segunda));
  assert.equal((await listar()).length, 1);
  assert.equal((await ok(a.get(url))).email, 'manual@teste.com');
  const n = (await ok(a.get(base))).itens.find((n) => n.chave === '4'.repeat(44));
  const dados = await ok(a.get(base + '/' + n.id + '/detalhes'));
  assert.equal(dados.categoriaPadraoId, padrao);
  const [p] = dados.produtos;
  assert.deepEqual(
    [p.nome, p.ncm, p.brutoC, p.totalC, p.unitario, p.qtd, p.unidade],
    ['Produto A', '01234567', 12645, 12345, 42.15, 3, 'kg'],
  );
  const [c] = (await ok(a.get('/api/contas?fornId=' + f.id))).itens;
  assert.equal(c.catId, padrao);
  const { id: outra } = await ok(a.post('/api/categoriasFin', { nome: 'Outra classificação', tipo: 'Despesa' }));
  for (const catId of [undefined, outra]) {
    const { ids } = await ok(
      a.post('/api/contas', { tipo: 'Pagar', descricao: 'Compra', valor: 50, vencimento: '2026-04-01', fornId: f.id, catId }),
    );
    assert.equal((await ok(a.get('/api/contas/' + ids[0]))).catId, catId || padrao);
  }
  assert.equal((await ok(a.get(url))).categoriaPadraoId, padrao);
  await ok(enviar(nota.replace(chave, '7'.repeat(44)).replace(doc, '12345678000195')));
  assert.equal((await listar()).length, 2);
  await ok(
    enviar(
      nfse.replace('12345678000190', '52998224725').replace('<prest><CNPJ>52998224725</CNPJ>', '<prest><CPF>52998224725</CPF>'),
    ),
  );
  assert.ok((await listar()).some((f) => f.documento === '52998224725'));
  const backup = await ok(a.get('/api/backup/exportar'));
  await ok(a.post('/api/backup/importar', backup));
  await ok(a.post('/api/auth/login', { email: 'admin@teste.com', senha: 'SenhaForte123' }));
  assert.equal((await ok(a.get(url))).categoriaPadraoId, padrao);
});
