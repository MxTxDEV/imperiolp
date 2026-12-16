'use strict';
// Foto do material (uma por material). O navegador reduz a imagem e manda JPEG em base64; aqui os bytes são conferidos e decodificados
// (mesma conferência das fotos de imóveis) e é gerada a miniatura, que é o que as listas e o PDF da venda usam.
// materiais.fotoEm muda a cada troca: a tela usa como parâmetro de cache e para saber se há foto.
const { q, tx } = require('../db');
const U = require('../util');
const { can } = require('../perms');
const { audit } = require('../audit');
const { processar } = require('./fotos-imoveis');

const material = async id => { const m = await q.one('SELECT id, nome FROM materiais WHERE id = ?', id); if (!m) throw U.notFound('Material não encontrado.'); return m; };

async function salvar(ctx, id, foto) {
  const m = await material(id);
  const miniatura = processar(foto); // lança 400 se não for um JPEG válido (até ~900 KB, lado até 1920 px)
  const ag = U.nowIso();
  await tx(async () => {
    await q.run('DELETE FROM materialFotos WHERE matId = ?', id);
    await q.run('INSERT INTO materialFotos (matId, foto, miniatura, atualizadoEm, atualizadoPor) VALUES (?,?,?,?,?)', id, foto, miniatura, ag, ctx.user.id);
    await q.run('UPDATE materiais SET fotoEm = ? WHERE id = ?', ag, id);
    await audit(ctx, 'editar', 'materiais', id, `Foto do material ${m.nome} atualizada`);
  });
  return { ok: true, fotoEm: ag };
}

async function remover(ctx, id) {
  const m = await material(id);
  await tx(async () => {
    const r = await q.run('DELETE FROM materialFotos WHERE matId = ?', id);
    await q.run('UPDATE materiais SET fotoEm = NULL WHERE id = ?', id);
    if (r.changes) await audit(ctx, 'excluir', 'materiais', id, `Foto do material ${m.nome} removida`);
  });
  return { ok: true };
}

/** Miniaturas (Buffer JPEG) dos materiais pedidos que têm foto: Map matId -> Buffer. */
async function miniaturas(ids) {
  const lista = [...new Set(ids.filter(Boolean))]; if (!lista.length) return new Map();
  const rows = await q.all(`SELECT matId, miniatura FROM materialFotos WHERE matId IN (${lista.map(() => '?').join(',')})`, ...lista);
  return new Map(rows.map(r => [r.matId, Buffer.from(r.miniatura, 'base64')]));
}

function rotas(route) {
  const maxJson = 2 * 1024 * 1024;
  // quem vende vê a foto sem precisar do Estoque
  const ver = ctx => (can(ctx.user, 'estoque:ver') ? 'estoque:ver' : 'vendasmat:ver');
  route('PUT', '/api/materiais/:id/foto', { perm: 'estoque:editar', maxJson }, async ctx => await salvar(ctx, ctx.params.id, (ctx.body || {}).foto));
  route('DELETE', '/api/materiais/:id/foto', { perm: 'estoque:editar' }, async ctx => await remover(ctx, ctx.params.id));
  route('GET', '/api/materiais/:id/foto', { perm: ver }, async ctx => {
    const valor = await q.val(`SELECT ${ctx.query.mini === '1' ? 'miniatura' : 'foto'} FROM materialFotos WHERE matId = ?`, ctx.params.id);
    if (!valor) throw U.notFound('Este material não tem foto.');
    return { __raw: true, status: 200, body: Buffer.from(valor, 'base64'), headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=86400', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; sandbox" } };
  });
}
module.exports = { rotas, salvar, remover, miniaturas };
