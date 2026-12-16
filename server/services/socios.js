'use strict';
const { q } = require('../db');
const { can } = require('../perms');
const { audit } = require('../audit');
const U = require('../util');

async function vinculos(rows, user, porSocio = false) {
  const chave = porSocio ? 'imoveis' : 'socios';
  if (!rows.length || !can(user, chave + ':ver')) return rows;
  const origem = porSocio ? 'socio' : 'imovel',
    destino = porSocio ? 'imovel' : 'socio';
  const map = new Map(rows.map((r) => [r.id, (r[chave] = [])]));
  const links = await q.all(
    `SELECT v.${origem} AS origem, d.id,d.nome,d.ativo FROM imoveis_socios v
   JOIN ${chave} d ON d.id=v.${destino} WHERE v.${origem} IN (${rows.map(() => '?').join(',')}) ORDER BY d.nome,d.id`,
    ...map.keys(),
  );
  for (const { origem, ...item } of links) map.get(origem).push(item);
  return rows;
}
async function salvar(ctx, imovel, ids) {
  if (ids === undefined) return;
  if (!can(ctx.user, 'socios:ver')) throw U.forbidden();
  if (!Array.isArray(ids) || ids.some((id) => typeof id !== 'string' || !id) || new Set(ids).size !== ids.length)
    throw U.bad('Seleção de sócios inválida.');
  const antes = new Set((await q.all('SELECT socio FROM imoveis_socios WHERE imovel=?', imovel)).map((r) => r.socio));
  const novos = ids.filter((id) => !antes.has(id)),
    atuais = new Set(ids);
  const removidos = [...antes].filter((id) => !atuais.has(id));
  if (!novos.length && !removidos.length) return;
  for (const id of novos) {
    if (!(await q.val('SELECT ativo FROM socios WHERE id=? FOR SHARE', id)))
      throw U.bad('Escolha um sócio ativo no cadastro.');
    await q.run('INSERT INTO imoveis_socios(imovel,socio) VALUES(?,?)', imovel, id);
  }
  for (const id of removidos) await q.run('DELETE FROM imoveis_socios WHERE imovel=? AND socio=?', imovel, id);
  await audit(
    ctx,
    'editar',
    'imoveis',
    imovel,
    'Sócios do imóvel atualizados',
    { socios: [...antes] },
    { socios: ids },
  );
}
function rotas(route) {
  route('GET', '/api/socios/opcoes', { perm: 'socios:ver' }, async () =>
    q.all('SELECT id,nome,documento FROM socios WHERE ativo=1 ORDER BY nome,id'),
  );
}
module.exports = { vinculos, salvar, rotas };
