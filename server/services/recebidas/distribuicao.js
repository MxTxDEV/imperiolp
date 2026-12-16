'use strict';
const https = require('node:https');
const { gunzipSync } = require('node:zlib');
const { ler, buscar, val, atributo, nota } = require('./xml');
const U = require('../../util');
const uf = {
  RO: 11,
  AC: 12,
  AM: 13,
  RR: 14,
  PA: 15,
  AP: 16,
  TO: 17,
  MA: 21,
  PI: 22,
  CE: 23,
  RN: 24,
  PB: 25,
  PE: 26,
  AL: 27,
  SE: 28,
  BA: 29,
  MG: 31,
  ES: 32,
  RJ: 33,
  SP: 35,
  PR: 41,
  SC: 42,
  RS: 43,
  MS: 50,
  MT: 51,
  GO: 52,
  DF: 53,
};
const ws = 'http://www.portalfiscal.inf.br/nfe/wsdl/NFeDistribuicaoDFe';
function pedido(cfg, tipo, nsu) {
  const prod = cfg.ambiente === 'PRODUCAO';
  if (tipo === 'NFSE') {
    const host = prod ? 'adn.nfse.gov.br' : 'adn.producaorestrita.nfse.gov.br';
    return {
      url: `https://${host}/contribuintes/DFe/${BigInt(nsu)}?cnpjConsulta=${cfg.cnpj}&lote=true`,
      headers: { Accept: 'application/json' },
    };
  }
  const host = prod ? 'www1.nfe.fazenda.gov.br' : 'hom1.nfe.fazenda.gov.br';
  const body = `<soap:Envelope xmlns:soap="http://www.w3.org/2003/05/soap-envelope"><soap:Body>
    <nfeDistDFeInteresse xmlns="${ws}"><nfeDadosMsg>
    <distDFeInt xmlns="http://www.portalfiscal.inf.br/nfe" versao="1.01">
    <tpAmb>${prod ? 1 : 2}</tpAmb><cUFAutor>${uf[cfg.uf]}</cUFAutor><CNPJ>${cfg.cnpj}</CNPJ>
    <distNSU><ultNSU>${nsu.padStart(15, '0')}</ultNSU></distNSU>
    </distDFeInt></nfeDadosMsg></nfeDistDFeInteresse></soap:Body></soap:Envelope>`;
  return {
    url: `https://${host}/NFeDistribuicaoDFe/NFeDistribuicaoDFe.asmx`,
    body,
    headers: {
      'Content-Type': `application/soap+xml; charset=utf-8; action="${ws}/nfeDistDFeInteresse"`,
      'Content-Length': Buffer.byteLength(body),
    },
  };
}
function enviar({ url, body, headers }, cred) {
  return new Promise((resolve, reject) => {
    const req = https.request(
      url,
      {
        agent: false,
        method: body ? 'POST' : 'GET',
        headers,
        cert: cred.cert,
        key: cred.key,
        minVersion: 'TLSv1.2',
        rejectUnauthorized: true,
        signal: AbortSignal.timeout(25000),
      },
      (res) => {
        let tamanho = 0;
        const partes = [];
        res.on('data', (c) => {
          tamanho += c.length;
          if (tamanho > 20 * 1024 * 1024) res.destroy(Error('Limite'));
          else partes.push(c);
        });
        res.on('error', reject);
        res.on('end', () => resolve({ status: res.statusCode, body: Buffer.concat(partes).toString() }));
      },
    );
    req.on('error', reject);
    req.end(body);
  });
}
function cursor(n) {
  if (!/^\d{1,15}$/.test(String(n))) throw U.bad('NSU inválido na resposta fiscal.');
  return String(BigInt(n));
}
function sefaz(status, body, nsu) {
  if (status !== 200) throw U.bad('SEFAZ indisponível (HTTP ' + status + ').');
  const r = buscar(ler(body), 'retDistDFeInt'),
    codigo = val(r, 'cStat');
  if (codigo === '656')
    throw U.bad(
      'SEFAZ 656 — consumo indevido. Aguarde pelo menos uma hora. Verifique consultas de outros sistemas para o mesmo CNPJ.',
    );
  if (!['137', '138'].includes(codigo)) throw U.bad('Consulta SEFAZ recusada. ' + codigo + ' ' + val(r, 'xMotivo').slice(0, 180));
  const ultimo = cursor(val(r, 'ultNSU') || (codigo === '137' ? nsu : ''));
  const itens = (buscar(r, 'loteDistDFeInt')?.filhos || [])
    .filter((n) => n.nome === 'docZip')
    .map((n) => ({ nsu: cursor(atributo(n, 'NSU')), arquivo: n.texto }));
  if (codigo === '138' && (!itens.length || BigInt(ultimo) <= BigInt(nsu))) throw U.bad('Lote SEFAZ sem avanço de NSU.');
  return { ultimo, itens, fim: codigo === '137' || BigInt(ultimo) >= BigInt(cursor(val(r, 'maxNSU') || ultimo)) };
}
const campo = (o, k) => o?.[Object.keys(o || {}).find((x) => x.toLowerCase() === k)];
function adn(status, body, nsu) {
  if (status === 204) return { ultimo: nsu, itens: [], fim: true };
  const json = JSON.parse(body),
    lote = campo(json, 'lotedfe');
  if (
    !lote?.length &&
    (status === 404 || status === 200) &&
    (/\bE22(15|30)\b/.test(body) || /NENHUM/i.test(campo(json, 'statusprocessamento')))
  )
    return { ultimo: nsu, itens: [], fim: true };
  if (status !== 200 || !Array.isArray(lote) || (!lote.length && (campo(json, 'erros')?.length || campo(json, 'erro'))))
    throw U.bad('Consulta ao ADN recusada (HTTP ' + status + '). Verifique o certificado e o CNPJ.');
  const itens = lote
    .map((d) => ({ nsu: cursor(campo(d, 'nsu')), arquivo: campo(d, 'arquivoxml') }))
    .filter((d) => BigInt(d.nsu) > BigInt(nsu));
  const ultimo = itens.reduce((n, d) => (BigInt(n) > BigInt(d.nsu) ? n : d.nsu), nsu);
  return { ultimo, itens, fim: !itens.length };
}
async function consultar(cfg, tipo, nsu, cred, transporte = enviar) {
  const { status, body } = await transporte(pedido(cfg, tipo, nsu), cred);
  const lote = (tipo === 'NFE' ? sefaz : adn)(status, body, nsu);
  let bytes = 0;
  lote.docs = [];
  for (const i of lote.itens) {
    const buf = gunzipSync(Buffer.from(i.arquivo, 'base64'), { maxOutputLength: 5 * 1024 * 1024 });
    bytes += buf.length;
    if (bytes > 40 * 1024 * 1024) throw U.bad('O lote excede o limite de leitura.');
    const d = nota(buf.toString(), cfg);
    if (d && d.tipo === tipo) lote.docs.push({ ...d, nsu: i.nsu });
  }
  return lote;
}
module.exports = { consultar, uf };
