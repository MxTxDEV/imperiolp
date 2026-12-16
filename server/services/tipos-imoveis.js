'use strict';
const { q, tx } = require('../db');
const { audit } = require('../audit');
const U = require('../util');

async function listar() {
  return (await q.all('SELECT nome FROM tipos_imoveis ORDER BY lower(nome)')).map((r) => r.nome);
}

async function criar(ctx, valor, campo = 'nome') {
  const nome = typeof valor === 'string' ? valor.trim().replace(/\s+/g, ' ').normalize('NFC') : '';
  if (!nome || nome.length > 80 || /[\x00-\x1f]/.test(nome))
    throw U.invalid({ [campo]: 'Informe um tipo de até 80 caracteres.' });
  const r = await q.run('INSERT INTO tipos_imoveis(nome) VALUES (?) ON CONFLICT DO NOTHING', nome);
  if (!r.changes) throw U.invalid({ [campo]: 'Este tipo já existe. Selecione-o na lista.' });
  await audit(ctx, 'criar', 'tipos_imoveis', nome, 'Tipo de imóvel cadastrado', null, { nome });
  return nome;
}

function rotas(route) {
  route('POST', '/api/imoveis/tipos', { perm: 'imoveis:criar' }, (ctx) =>
    tx(async () => ({ nome: await criar(ctx, ctx.body.nome) })),
  );
}
module.exports = { listar, criar, rotas };
