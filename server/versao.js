'use strict';
// Mesma assinatura para todas as réplicas de uma versão, mesmo após reinícios.
const fs = require('node:fs');
const path = require('node:path');
const hash = require('node:crypto').createHash('sha256');
const base = path.resolve(__dirname, '..');
function incluir(nome) {
  const arquivo = path.join(base, nome);
  if (fs.statSync(arquivo).isDirectory()) {
    for (const filho of fs.readdirSync(arquivo).sort()) incluir(nome + '/' + filho);
    return;
  }
  const dados = fs.readFileSync(arquivo);
  hash.update(JSON.stringify([nome, dados.length])).update(dados);
}
for (const item of ['public', 'server', 'package.json', 'package-lock.json']) incluir(item);
module.exports = hash.digest('hex').slice(0, 24);
