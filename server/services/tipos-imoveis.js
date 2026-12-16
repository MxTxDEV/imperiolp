'use strict';
const { q, tx } = require('../db');
const { audit } = require('../audit');
const U = require('../util');

async function listar() {
  return (await q.all('SELECT nome FROM tipos_imoveis ORDER BY lower(nome)')).map((r) => r.nome);
}

function validarNome(valor, campo = 'nome') {
  const nome = typeof valor === 'string' ? valor.trim().replace(/\s+/g, ' ').normalize('NFC') : '';
  if (!nome || nome.length > 80 || /[\x00-\x1f]/.test(nome))
    throw U.invalid({ [campo]: 'Informe um tipo de até 80 caracteres.' });
  return nome;
}

async function criar(ctx, valor, campo = 'nome') {
  const nome = validarNome(valor, campo);
  const r = await q.run('INSERT INTO tipos_imoveis(nome) VALUES (?) ON CONFLICT DO NOTHING', nome);
  if (!r.changes) throw U.invalid({ [campo]: 'Este tipo já existe. Selecione-o na lista.' });
  await audit(ctx, 'criar', 'tipos_imoveis', nome, 'Tipo de imóvel cadastrado', null, { nome });
  return nome;
}

async function alterar(ctx, excluir) {
  const anterior = validarNome(ctx.query.nome);
  if (anterior === 'Terreno') throw U.conflict('Terreno é o tipo padrão do cadastro.');
  return tx(async () => {
    if (!(await q.val('SELECT 1 FROM tipos_imoveis WHERE nome=? FOR UPDATE', anterior)))
      throw U.notFound('Este tipo não existe mais. Atualize a lista.');
    if (excluir) {
      if (await q.val('SELECT 1 FROM imoveis WHERE tipo=? LIMIT 1', anterior))
        throw U.conflict('Há imóveis com esse tipo. Altere o tipo desses imóveis antes de excluir.');
      await q.run('DELETE FROM tipos_imoveis WHERE nome=?', anterior);
      await audit(ctx, 'excluir', 'tipos_imoveis', anterior, 'Tipo de imóvel excluído', { nome: anterior });
    } else {
      const nome = validarNome(ctx.body.nome);
      if (await q.val('SELECT 1 FROM tipos_imoveis WHERE lower(nome)=lower(?) AND nome<>?', nome, anterior))
        throw U.invalid({ nome: 'Este tipo já existe.' });
      if (nome !== anterior) {
        await q.run('UPDATE tipos_imoveis SET nome=? WHERE nome=?', nome, anterior);
        const r = await q.run(
          'UPDATE imoveis SET versao=versao+1, atualizadoEm=?, atualizadoPor=? WHERE tipo=?',
          U.nowIso(),
          ctx.user.id,
          nome,
        );
        await audit(
          ctx,
          'editar',
          'tipos_imoveis',
          anterior,
          'Tipo de imóvel renomeado',
          { nome: anterior },
          { nome, imoveis: r.changes },
        );
      }
    }
    return { ok: true };
  });
}
function rotas(route) {
  route('GET', '/api/imoveis/tipos', { perm: 'imoveis:ver' }, () =>
    q.all(`
    SELECT t.nome, count(i.id) AS total FROM tipos_imoveis t LEFT JOIN imoveis i ON i.tipo=t.nome
    GROUP BY t.nome ORDER BY lower(t.nome)`),
  );
  route('PUT', '/api/tipos-imoveis', { perm: 'imoveis:editar' }, (ctx) => alterar(ctx, false));
  route('DELETE', '/api/tipos-imoveis', { perm: 'imoveis:excluir' }, (ctx) => alterar(ctx, true));
  route('POST', '/api/imoveis/tipos', { perm: 'imoveis:criar' }, (ctx) =>
    tx(async () => ({ nome: await criar(ctx, ctx.body.nome) })),
  );
}
module.exports = { listar, criar, rotas };
