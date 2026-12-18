const forge = require('node-forge');
const cnpj = '11222333000181',
  chave = '3'.repeat(44),
  servico = '5'.repeat(50);
const base = '/api/fiscal/recebidas';
function certificado() {
  const { privateKey, publicKey } = forge.pki.rsa.generateKeyPair(2048);
  const c = forge.pki.createCertificate();
  c.publicKey = publicKey;
  c.serialNumber = '01';
  c.validity.notBefore = new Date(Date.now() - 60000);
  c.validity.notAfter = new Date(Date.now() + 86400000);
  c.setSubject([{ name: 'commonName', value: 'Teste:' + cnpj }]);
  c.setIssuer(c.subject.attributes);
  c.sign(privateKey, forge.md.sha256.create());
  const pfx = forge.pkcs12.toPkcs12Asn1(privateKey, [c], 'teste-local', { algorithm: '3des' });
  return forge.util.encode64(forge.asn1.toDer(pfx).getBytes());
}
const xml = `<nfeProc xmlns="http://www.portalfiscal.inf.br/nfe" versao="4.00"><NFe><infNFe Id="NFe${chave}"><ide><nNF>123</nNF><tpAmb>1</tpAmb><dhEmi>2026-03-01</dhEmi></ide>
<emit><CNPJ>12345678000190</CNPJ><xNome>Loja &amp; Cia</xNome></emit><dest><CNPJ>${cnpj}</CNPJ></dest>
<total><ICMSTot><vNF>123.45</vNF></ICMSTot></total></infNFe></NFe></nfeProc>`;
const nfse = `<NFSe><infNFSe Id="NFS${servico}"><nNFSe>987</nNFSe><emit><xNome>Prestador</xNome></emit>
<DPS><infDPS><tpAmb>1</tpAmb><dhEmi>2026-04-02</dhEmi><prest><CNPJ>12345678000190</CNPJ></prest>
<toma><CNPJ>${cnpj}</CNPJ></toma><valores><vServPrest><vServ>90.20</vServ></vServPrest></valores></infDPS></DPS></infNFSe></NFSe>`;
module.exports = { cnpj, chave, servico, base, certificado, xml, nfse };
