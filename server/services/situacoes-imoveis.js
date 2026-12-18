'use strict';
const { q, tx } = require('../db');
const { audit } = require('../audit');
const { can } = require('../perms');
const U = require('../util');

const iniciais = ['Disponível', 'Em uso', 'Alugado', 'Em obras', 'À venda', 'Vendido'];
async function listar() {
  return (await q.all('SELECT nome FROM situacoes_imoveis ORDER BY padrao DESC,lower(nome)')).map((r) => r.nome);
}
function validar(valor) {
  const nome = typeof valor === 'string' ? valor.trim().replace(/\s+/g, ' ').normalize('NFC') : '';
  if (!nome || nome.length > 80 || /[\x00-\x1f]/.test(nome))
    throw U.invalid({ nome: 'Informe uma situação de até 80 caracteres.' });
  return nome;
}
async function alterar(ctx, acao) {
  return tx(async () => {
    const registros = await q.all('SELECT nome,padrao FROM situacoes_imoveis ORDER BY nome FOR UPDATE');
    const anterior = acao === 'criar' ? null : validar(ctx.query.nome);
    const atual = registros.find((r) => r.nome === anterior);
    if (anterior && !atual) throw U.notFound('Situação não encontrada. Atualize a lista.');
    let nome,
      total = 0;
    if (acao === 'excluir') {
      if (registros.length < 2) throw U.conflict('Cadastre outra situação antes de excluir a última.');
      nome = ctx.query.substituta || null;
      if (nome && !registros.some((r) => r.nome === nome && nome !== anterior))
        throw U.conflict('Escolha outra situação válida.');
      const vinculada = await q.val('SELECT 1 FROM imoveis WHERE status=? LIMIT 1', anterior);
      if ((vinculada || atual.padrao) && !nome) throw U.conflict('Escolha uma situação substituta antes de excluir.');
      if (vinculada || atual.padrao) {
        if (!can(ctx.user, 'imoveis:editar')) throw U.forbidden();
        total = (
          await q.run(
            'UPDATE imoveis SET status=?,versao=versao+1,atualizadoEm=?,atualizadoPor=? WHERE status=?',
            nome,
            U.nowIso(),
            ctx.user.id,
            anterior,
          )
        ).changes;
      }
      await q.run('DELETE FROM situacoes_imoveis WHERE nome=?', anterior);
      if (atual.padrao) await q.run('UPDATE situacoes_imoveis SET padrao=true WHERE nome=?', nome);
    } else {
      nome = validar(ctx.body.nome);
      if (nome === anterior) return { ok: true };
      if (await q.val('SELECT 1 FROM situacoes_imoveis WHERE lower(nome)=lower(?) AND nome<>?', nome, anterior || ''))
        throw U.invalid({ nome: 'Essa situação já existe.' });
      if (!anterior) await q.run('INSERT INTO situacoes_imoveis(nome) VALUES (?)', nome);
      else {
        await q.run('UPDATE situacoes_imoveis SET nome=? WHERE nome=?', nome, anterior);
        total = (
          await q.run(
            'UPDATE imoveis SET versao=versao+1,atualizadoEm=?,atualizadoPor=? WHERE status=?',
            U.nowIso(),
            ctx.user.id,
            nome,
          )
        ).changes;
      }
    }
    await audit(ctx, acao, 'situacoes_imoveis', anterior || nome, 'Situação de imóvel próprio', atual || null, {
      nome,
      imoveis: total,
    });
    return { ok: true, nome };
  });
}
function rotas(route) {
  const base = '/api/situacoes-imoveis';
  route('GET', base, { perm: 'imoveis:ver' }, () =>
    q.all(`SELECT s.nome,s.padrao,count(i.id) AS total
    FROM situacoes_imoveis s LEFT JOIN imoveis i ON i.status=s.nome GROUP BY s.nome,s.padrao ORDER BY s.padrao DESC,lower(s.nome)`),
  );
  route('POST', base, { perm: 'imoveis:criar' }, (ctx) => alterar(ctx, 'criar'));
  route('PUT', base, { perm: 'imoveis:editar' }, (ctx) => alterar(ctx, 'editar'));
  route('DELETE', base, { perm: 'imoveis:excluir' }, (ctx) => alterar(ctx, 'excluir'));
}
module.exports = { listar, rotas, iniciais };
