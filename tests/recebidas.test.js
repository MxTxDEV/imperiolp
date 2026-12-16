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
  assert.equal((await salvar({...cfg,ambiente:'HOMOLOGACAO'})).status,400);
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
  assert.ok(Date.parse(liberacao) - Date.now() > 61*60000);
  await ok(salvar({cnpj,uf:'MG'}));
  assert.equal((await a.post(base + '/consultar/NFE')).status, 409);
  assert.equal((await ok(a.get(base+'/estado'))).ambiente,'PRODUCAO');
  const lista = async () => ok(a.get(base));
  const pendente = (await lista()).itens[0];
  assert.ok(pendente.resumo);
  const upload = (x) => a.f('POST', base + '/xml', Buffer.from(x), { headers: { 'content-type': 'application/xml' } });
  assert.equal((await upload(xml.replace(cnpj, '04252011000110'))).status, 400);
  assert.equal((await upload('<!DOCTYPE foo>' + xml)).status, 400);
  assert.equal((await ok(upload(xml))).alteradas, 1);
  assert.equal((await ok(upload(xml))).alteradas, 0);
  const completa = (await lista()).itens[0];
  assert.equal(completa.id, pendente.id);
  assert.equal(completa.valorC, 12345);
  assert.equal(completa.resumo, false);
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
  await q.run("UPDATE fiscalFilas SET proxima=NULL WHERE tipo='NFE'");
  await assert.rejects(
    sincronizar(ctx, 'NFE', async () => ({ status: 200, body: '<retDistDFeInt><cStat>656</cStat></retDistDFeInt>' })),
    /656/,
  );
  assert.equal(await q.val("SELECT nsu FROM fiscalFilas WHERE tipo='NFE'"), '2');
  assert.equal(await q.val("SELECT nsu FROM fiscalFilas WHERE tipo='NFSE'"), '10');
  assert.ok(Date.parse(await q.val("SELECT proxima FROM fiscalFilas WHERE tipo='NFE'")) - Date.now() > 64*60000);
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
