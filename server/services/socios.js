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
function percentual(valor) {
  const texto = ['number', 'string'].includes(typeof valor) ? String(valor).trim().replace(',', '.') : '';
  if (!/^\d{1,2}(\.\d{1,2})?$/.test(texto) || Number(texto) <= 0)
    throw U.invalid({ participacaoEmpresa: 'Informe de 0,01% a 99,99% com até duas casas decimais.' });
  return Number(texto);
}

async function salvar(ctx, imovel, ids, valor) {
  if (ids === undefined && valor === undefined) return;
  if (!can(ctx.user, 'socios:ver')) throw U.forbidden();
  const antes = new Set((await q.all('SELECT socio FROM imoveis_socios WHERE imovel=?', imovel)).map((r) => r.socio));
  if (ids === undefined) ids = [...antes];
  if (!Array.isArray(ids) || ids.some((id) => typeof id !== 'string' || !id) || new Set(ids).size !== ids.length)
    throw U.bad('Seleção de sócios inválida.');
  const anterior = await q.val('SELECT participacaoEmpresa FROM imoveis WHERE id=?', imovel);
  const novos = ids.filter((id) => !antes.has(id)),
    atuais = new Set(ids);
  const removidos = [...antes].filter((id) => !atuais.has(id));

  for (const id of novos) {
    if (!(await q.val('SELECT ativo FROM socios WHERE id=? FOR SHARE', id)))
      throw U.bad('Escolha um sócio ativo no cadastro.');
    await q.run('INSERT INTO imoveis_socios(imovel,socio) VALUES(?,?)', imovel, id);
  }
  for (const id of removidos) await q.run('DELETE FROM imoveis_socios WHERE imovel=? AND socio=?', imovel, id);
  if (!ids.length && valor != null) throw U.bad('Para informar a participação da empresa, selecione os sócios.');
  const atual = ids.length ? percentual(valor === undefined ? anterior : valor) : null;
  if (anterior !== atual)
    await q.run('UPDATE imoveis SET participacaoEmpresa=? WHERE id=?', atual, imovel);
  else if (!novos.length && !removidos.length) return;
  await audit(
    ctx,
    'editar',
    'imoveis',
    imovel,
    'Sócios do imóvel atualizados',
    { socios: [...antes], participacaoEmpresa: anterior },
    { socios: ids, participacaoEmpresa: atual },
  );
}
function rotas(route) {
  route('GET', '/api/socios/opcoes', { perm: 'socios:ver' }, async () =>
    q.all('SELECT id,nome,documento FROM socios WHERE ativo=1 ORDER BY nome,id'),
  );
}
module.exports = { vinculos, salvar, rotas };
