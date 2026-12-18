'use strict';
// Cifra dos segredos guardados no banco (ID Fiscal e identidade TLS de consulta). AES-256-GCM, envelope "v1:<base64>".
// A chave-mestra NÃO fica no banco: vem de FISCAL_KEY (opcional) ou de um arquivo gerado sozinho no volume de dados (DATA_DIR/fiscal.key,
// permissão 600). Quem copiar só o banco (ou um backup) não consegue ler a chave de API. Perdeu o arquivo? A chave de API fica ilegível
// e basta digitá-la de novo na tela — o A1 de consulta também deve ser cadastrado novamente.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const cfg = require('../config');

let mestra = null;
function chave() {
  if (mestra) return mestra;
  const env = process.env.FISCAL_KEY;
  if (env && env.length >= 16) { mestra = Buffer.from(crypto.hkdfSync('sha256', env, 'imperio-fiscal', 'segredos-v1', 32)); return mestra; }
  const f = path.join(cfg.dataDir, 'fiscal.key');
  fs.mkdirSync(cfg.dataDir, { recursive: true });
  let raw;
  try { raw = fs.readFileSync(f); } catch (_) { raw = null; }
  if (!raw || raw.length < 32) { raw = crypto.randomBytes(32); fs.writeFileSync(f, raw, { mode: 0o600 }); }
  mestra = Buffer.from(crypto.hkdfSync('sha256', raw, 'imperio-fiscal', 'segredos-v1', 32));
  return mestra;
}
function cifrar(texto) {
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', chave(), iv);
  const ct = Buffer.concat([c.update(String(texto), 'utf8'), c.final()]);
  return 'v1:' + Buffer.concat([iv, c.getAuthTag(), ct]).toString('base64');
}
/** Devolve o texto ou null (envelope inválido, chave-mestra diferente ou dado adulterado: nunca lança). */
function decifrar(env) {
  try {
    if (!env || !String(env).startsWith('v1:')) return null;
    const b = Buffer.from(String(env).slice(3), 'base64');
    const d = crypto.createDecipheriv('aes-256-gcm', chave(), b.subarray(0, 12)); d.setAuthTag(b.subarray(12, 28));
    return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8');
  } catch (_) { return null; }
}
/** Só para testes: descarta a chave em memória. */
const esquecer = () => { mestra = null; };
module.exports = { cifrar, decifrar, esquecer };
