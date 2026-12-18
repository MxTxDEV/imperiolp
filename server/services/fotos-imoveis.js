'use strict';
const jpeg = require('jpeg-js');
const { q, tx } = require('../db');
const U = require('../util');
const { can } = require('../perms');
const { audit } = require('../audit');

// Somente os metadados acompanham a listagem. Os binários são lidos sob demanda.
async function decorar(rows) {
  if (!rows.length) return rows;
  const by = new Map(rows.map((r) => [r.id, Object.assign(r, { fotos: [] })]));
  const fotos = await q.all(
    'SELECT id,imovel,legenda FROM fotos_imoveis WHERE imovel IN (' +
      rows.map(() => '?').join(',') +
      ') ORDER BY posicao',
    ...by.keys(),
  );
  for (const f of fotos) by.get(f.imovel).fotos.push({ id: f.id, legenda: f.legenda });
  return rows;
}
function processar(base64) {
  if (typeof base64 !== 'string' || base64.length > 1200000)
    throw U.bad('A foto precisa ter até 900 KB após a redução.');
  const buf = Buffer.from(base64, 'base64');
  if (
    buf.length < 4 ||
    buf.readUInt16BE(0) !== 0xffd8 ||
    buf.readUInt16BE(buf.length - 2) !== 0xffd9 ||
    buf.toString('base64') !== base64
  )
    throw U.bad('Foto inválida.');
  let img;
  try {
    img = jpeg.decode(buf, { maxResolutionInMP: 4, maxMemoryUsageInMB: 96, tolerantDecoding: false, useTArray: true });
  } catch {
    throw U.bad('Imagem inválida. Selecione outra foto.');
  }
  if (!img.width || !img.height || Math.max(img.width, img.height) > 1920) throw U.bad('Dimensões inválidas.');
  const scale = Math.min(1, 360 / Math.max(img.width, img.height));
  const width = Math.max(1, Math.round(img.width * scale)),
    height = Math.max(1, Math.round(img.height * scale)),
    data = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const dst = 4 * (y * width + x);
      let r = 0,
        g = 0,
        b = 0,
        n = 0;
      for (let j = Math.floor((y * img.height) / height); j < Math.floor(((y + 1) * img.height) / height); j++)
        for (let i = Math.floor((x * img.width) / width); i < Math.floor(((x + 1) * img.width) / width); i++) {
          const off = 4 * (j * img.width + i);
          r += img.data[off];
          g += img.data[off + 1];
          b += img.data[off + 2];
          n++;
        }
      data[dst] = r / n;
      data[dst + 1] = g / n;
      data[dst + 2] = b / n;
      data[dst + 3] = 255;
    }
  return jpeg.encode({ width, height, data }, 82).data.toString('base64');
}
async function salvar(ctx) {
  const { fotos, socios, participacaoEmpresa, ...dados } = ctx.body;
  const crud = require('../crud'),
    def = require('../entities').ENTIDADES.imoveis;
  const id = ctx.params.id;
  if (fotos !== undefined && (!Array.isArray(fotos) || fotos.length > 12)) throw U.bad('Selecione até 12 fotos.');
  // Valide antes de adquirir o bloqueio de gravação do banco.
  const items = fotos && [];
  for (const f of fotos || []) {
    if (!f || typeof f !== 'object' || typeof (f.legenda ?? '') !== 'string' || (f.legenda || '').length > 120)
      throw U.bad('Confira as legendas das fotos.');
    items.push({
      id: f.id,
      legenda: (f.legenda || '').trim(),
      foto: f.foto,
      miniatura: f.id ? null : processar(f.foto),
    });
    if (!f.id) await new Promise(setImmediate);
  }
  return tx(async () => {
    if (dados.novoTipo !== undefined) {
      if (!can(ctx.user, 'imoveis:criar')) throw U.forbidden();
      dados.tipo = await require('./tipos-imoveis').criar(ctx, dados.novoTipo, 'novoTipo');
    }
    let imovel = id;
    if (!id && dados.status === undefined) dados.status = (await def.campos.status.catalogo())[0];
    if (id) {
      if ((items || socios !== undefined || participacaoEmpresa !== undefined) && !('nome' in dados))
        dados.nome = await q.val('SELECT nome FROM imoveis WHERE id=?', id);
      await crud.atualizar(def, id, dados, ctx);
    } else imovel = await crud.criar(def, dados, ctx);
    await require('./socios').salvar(ctx, imovel, socios, participacaoEmpresa);
    if (items) {
      const antigas = new Set((await q.all('SELECT id FROM fotos_imoveis WHERE imovel=?', imovel)).map((r) => r.id));
      const ids = [];
      for (const [i, f] of items.entries()) {
        if (f.id) {
          if (!antigas.delete(f.id)) throw U.bad('Foto repetida ou de outro imóvel.');
          await q.run(
            'UPDATE fotos_imoveis SET posicao=?,legenda=? WHERE id=? AND imovel=?',
            i,
            f.legenda,
            f.id,
            imovel,
          );
        } else {
          f.id = U.newId('foto');
          await q.run(
            'INSERT INTO fotos_imoveis(id,imovel,posicao,legenda,foto,miniatura) VALUES(?,?,?,?,?,?)',
            f.id,
            imovel,
            i,
            f.legenda,
            f.foto,
            f.miniatura,
          );
        }
        ids.push(f.id);
      }
      if (antigas.size && !can(ctx.user, 'imoveis:excluir')) throw U.forbidden();
      for (const foto of antigas) await q.run('DELETE FROM fotos_imoveis WHERE id=? AND imovel=?', foto, imovel);
      await audit(ctx, 'editar', 'imoveis', imovel, 'Galeria atualizada', null, {
        fotos: ids,
        removidas: [...antigas],
      });
    }
    return id ? { ok: true } : { id: imovel };
  });
}
function rotas(route) {
  const maxJson = 15 * 1024 * 1024;
  route('POST', '/api/imoveis', { perm: 'imoveis:criar', maxJson }, salvar);
  route('PUT', '/api/imoveis/:id', { perm: 'imoveis:editar', maxJson }, salvar);
  route('GET', '/api/imoveis/:id/fotos/:foto', { perm: 'imoveis:ver' }, async (ctx) => {
    const col = ctx.query.mini === '1' ? 'miniatura' : 'foto';
    const valor = await q.val(
      'SELECT ' + col + ' FROM fotos_imoveis WHERE id=? AND imovel=?',
      ctx.params.foto,
      ctx.params.id,
    );
    if (!valor) throw U.notFound('Foto indisponível.');
    return {
      __raw: true,
      status: 200,
      body: Buffer.from(valor, 'base64'),
      headers: {
        'Content-Type': 'image/jpeg',
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "default-src 'none'; sandbox",
      },
    };
  });
}
module.exports = { rotas, decorar, processar };
