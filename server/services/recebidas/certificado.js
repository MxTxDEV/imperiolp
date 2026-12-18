'use strict';
const forge = require('node-forge');
const { X509Certificate, createPrivateKey } = require('node:crypto');
const { q, tx } = require('../../db');
const { audit } = require('../../audit');
const U = require('../../util');
const { cifrar, decifrar } = require('../idfiscal-segredo');
const { uf } = require('./distribuicao');
const atual = () => q.one("SELECT * FROM fiscalA1 WHERE id='principal'");

// Converte PKCS#12 (inclusive A1 antigos) em identidade TLS. A senha não é persistida.
function abrir(base64, senha, cnpj) {
  let folha, key, cert;
  try {
    if (!senha || typeof senha !== 'string' || senha.length > 512 || !base64 || base64.length > 350000) throw Error();
    const p12 = forge.pkcs12.pkcs12FromAsn1(forge.asn1.fromDer(Buffer.from(base64, 'base64').toString('latin1')), false, senha);
    const bags = p12.safeContents.flatMap((s) => s.safeBags);
    key = forge.pki.privateKeyToPem(bags.find((b) => b.key).key);
    const pk = createPrivateKey(key);
    const cadeia = bags.filter((b) => b.cert).map((b) => forge.pki.certificateToPem(b.cert));
    const pos = cadeia.findIndex((c) => new X509Certificate(c).checkPrivateKey(pk));
    if (pos < 0) throw Error();
    const [pem] = cadeia.splice(pos, 1);
    folha = new X509Certificate(pem);
    cert = [pem, ...cadeia].join('\n');
  } catch {
    throw U.bad('Não foi possível abrir o A1. Confira o arquivo PFX/P12, a senha e a chave privada.');
  }
  const titular = String(folha.toLegacyObject().subject.CN || '');
  const empresa = titular.match(/(?:^|\D)(\d{14})\s*$/)?.[1];
  if (!empresa || empresa.slice(0, 8) !== cnpj.slice(0, 8))
    throw U.bad('A raiz do CNPJ do titular do A1 deve coincidir com a do CNPJ consultado.');
  if (Date.parse(folha.validFrom) > Date.now() || Date.parse(folha.validTo) <= Date.now())
    throw U.bad('Certificado fora da validade.');
  return { titular, validade: new Date(folha.validTo).toISOString(), segredo: cifrar(JSON.stringify({ key, cert })) };
}
function identidade(c) {
  if (!c?.segredo) throw U.conflict('Cadastre o certificado A1 em Fiscal.');
  if (c.validade <= U.nowIso()) throw U.conflict('Certificado vencido. Substitua o A1.');
  const s = decifrar(c.segredo);
  if (!s) throw U.conflict('Certificado indisponível. Cadastre o A1 novamente.');
  return JSON.parse(s);
}
async function salvar(ctx) {
  const d = ctx.body,
    cnpj = U.onlyDigits(d.cnpj),
    ambiente = 'PRODUCAO';
  if (d.ambiente && d.ambiente !== ambiente) throw U.bad('A consulta é exclusiva de produção. Atualize a página.');
  if (!U.cnpjOk(cnpj) || typeof d.uf !== 'string' || !Object.hasOwn(uf, d.uf))
    throw U.bad('Confira o CNPJ e a UF da empresa.');
  const novo = d.arquivo && abrir(d.arquivo, d.senha, cnpj);
  return tx(async () => {
    const anterior = await atual();
    if (!novo && (!anterior?.segredo || anterior.cnpj !== cnpj)) throw U.bad('Selecione o certificado A1 e informe a senha.');
    const { titular, validade, segredo } = novo || anterior;
    await q.run(
      `INSERT INTO fiscalA1 (id,cnpj,uf,ambiente,titular,validade,segredo,automatico,versao)
      VALUES ('principal',?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET cnpj=excluded.cnpj,uf=excluded.uf,
      ambiente=excluded.ambiente,titular=excluded.titular,validade=excluded.validade,segredo=excluded.segredo,
      autorContas=CASE WHEN fiscalA1.cnpj=excluded.cnpj THEN fiscalA1.autorContas END,automatico=excluded.automatico,versao=excluded.versao`,
      cnpj,
      d.uf,
      ambiente,
      titular,
      validade,
      segredo,
      d.automatico === true,
      U.newId('a1'),
    );
    await audit(ctx, 'editar', 'fiscalA1', null, 'Configuração de recebimento ' + cnpj + ' · ' + ambiente);
    return { ok: true };
  });
}
async function remover(ctx) {
  return tx(async () => {
    await q.run('UPDATE fiscalA1 SET segredo=NULL,autorContas=NULL,automatico=false,versao=?', U.newId('a1'));
    await audit(ctx, 'excluir', 'fiscalA1', null, 'Certificado de consulta removido');
    return { ok: true };
  });
}
async function estado() {
  const c = await atual();
  const emit = await q.one('SELECT emitDocumento,emitUf FROM fiscalConfig LIMIT 1');
  const filas = c
    ? await q.all('SELECT tipo,nsu,ultima,proxima,aviso FROM fiscalFilas WHERE cnpj=? AND ambiente=?', c.cnpj, c.ambiente)
    : [];
  return {
    cnpj: c?.cnpj || emit?.emitDocumento || '',
    uf: c?.uf || emit?.emitUf || '',
    ambiente: 'PRODUCAO',
    ativo: !!c?.segredo,
    titular: c?.segredo ? c.titular : null,
    validade: c?.segredo ? c.validade : null,
    automatico: !!c?.automatico,
    contasAuto: !!c?.autorContas,
    ufs: Object.keys(uf).sort(),
    filas,
  };
}
module.exports = { atual, identidade, salvar, remover, estado };
