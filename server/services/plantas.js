'use strict';
const { q, tx } = require('../db');
const { audit } = require('../audit');
const U = require('../util');
const { can } = require('../perms');
const G = require('../../public/js/planta/motor');
const crypto = require('node:crypto');
const fs = require('node:fs'),
  path = require('node:path');
const DADOS = path.join(__dirname, '..', 'dados');
let cacheProntos;
const prontos = () => (cacheProntos ??= JSON.parse(fs.readFileSync(path.join(DADOS, 'modelos-planta.json'), 'utf8')));
// modelo salvo: planta sozinha (formato antigo) ou { andares: [{ nome, p }] }
function andaresDe(desenho) {
  const d = JSON.parse(desenho);
  return Array.isArray(d.andares) ? d.andares : [{ nome: 'Térreo', p: d }];
}
const empresa = () => q.val("SELECT valor FROM meta WHERE chave='empresaNome'");
const catalogo = async () =>
  JSON.parse((await q.val("SELECT valor FROM meta WHERE chave='catalogoPlantas'")) || '{"versao":0,"panels":[],"settings":{}}');
function calcular(p) {
  try {
    G.validate(p);
    const copy = structuredClone(p);
    G.split(copy);
    if (JSON.stringify(copy.walls) !== JSON.stringify(p.walls)) throw Error('Revise as interseções das paredes.');
    return G.model(p);
  } catch (e) {
    throw U.bad(e.message);
  }
}
function assinaturas(p) {
  const hashes = new Map();
  try {
    for (const [i, floor] of G.levels(p).entries()) {
      const m = calcular(floor);
      for (const e of m.pieces) {
        const id = i ? i + '/' + e.id : e.id;
        hashes.set(id, crypto.createHash('sha256').update(JSON.stringify(e)).digest('hex'));
      }
    }
  } catch (e) {
    throw U.bad(e.message);
  }
  return hashes;
}
async function reconstruir(obra, row) {
  if (!row) return null;
  const p = JSON.parse(row.desenho);
  if (row.base) p.ref.src = await q.val('SELECT imagem FROM basesplanta WHERE obra=? AND chave=?', obra, row.base);
  return p;
}
async function atual(obra, rev) {
  if(obra.startsWith('casa_')){
    const r=await q.one('SELECT rev,desenho,dados FROM casas WHERE id=? AND obra IS NULL'+(rev!=null?' FOR UPDATE':''),obra);
    if(!r)throw U.notFound('Projeto indisponível.');
    return {seq:0,rev:r.rev,p:JSON.parse(r.desenho),fase:JSON.parse(r.dados).fase};
  }
  if (!(await q.one('SELECT id FROM obras WHERE id=?', obra))) throw U.notFound('Obra não encontrada.');
  const row = await q.one('SELECT rev,desenho,base FROM plantas WHERE obra=? ORDER BY rev DESC LIMIT 1', obra);
  const seq = (await q.val('SELECT MAX(seq) FROM execucoes WHERE obra=?', obra)) || 0;
  if (rev !== undefined && rev !== (row?.rev || 0))
    throw U.conflict('Outra revisão foi salva. Exporte seu JSON antes de reabrir.');
  return { seq, rev: row?.rev || 0, p: await reconstruir(obra, row) };
}
async function eventos(obra, hash) {
  const rows = await q.all(
    'SELECT seq,rev,nome,data,elementos,feito,nota,foto IS NOT NULL AS imagem FROM execucoes WHERE obra=? ORDER BY seq',
    obra,
  );
  return rows.flatMap(({ elementos, ...r }) =>
    JSON.parse(elementos).map(([elemento, h]) => ({ ...r, elemento, valido: hash.get(elemento) === h })),
  );
}
async function ler(ctx) {
  const obra = ctx.params.id,
    state = await atual(obra);
  return {
    ...state,
    events: state.seq && can(ctx.user, 'andamento:ver') ? await eventos(obra, assinaturas(state.p)) : [],
    company: await empresa(),
    catalog: await catalogo(),
  };
}
function conferir(state, b) {
  if (b.rev !== state.rev || b.seq !== state.seq)
    throw U.conflict('Planta ou execução alterada por outro usuário. Reabra a obra.');
}
const salvar = (ctx) =>
  tx(async () => {
    const obra = ctx.params.id,
      b = ctx.body,
      state = await atual(obra, b.rev);
    conferir(state, b);
    const hashes = assinaturas(b.p),
      rev = b.rev + 1;
    if(state.fase){
      if(state.fase!=='Orçamento')throw U.conflict('Planta já orçada.');
      await q.run('UPDATE casas SET desenho=?,rev=? WHERE id=?',JSON.stringify(b.p),rev,obra);
      await audit(ctx,'editar','casas',obra,'Planta v'+rev);
      return {rev,events:[]};
    }
    if(await q.val('SELECT id FROM casas WHERE obra=?',obra))throw U.conflict('Planta contratada. Consulte Casas 70%.');
    if (!!state.p?.settings.manual !== !!b.p.settings.manual && !can(ctx.user, 'andamento:editar')) throw U.forbidden();
    if (state.seq && !b.confirmar) {
      const active = new Map(),
        old = assinaturas(state.p);
      for (const e of await eventos(obra, old)) if (e.valido) active.set(e.elemento, e.feito);
      if ([...active].some(([k, v]) => v && hashes.get(k) !== old.get(k)))
        throw U.conflict(
          'Confirme a revisão de elementos executados. O histórico será mantido e as peças alteradas precisarão de nova conferência.',
        );
    }
    let base = null;
    const drawing = { ...b.p };
    if (b.p.ref) {
      const { src, ...ref } = b.p.ref;
      base = crypto.createHash('sha256').update(src).digest('hex');
      await q.run('INSERT INTO basesplanta (obra,chave,imagem) VALUES (?,?,?) ON CONFLICT DO NOTHING', obra, base, src);
      drawing.ref = ref;
    }
    await q.run(
      'INSERT INTO plantas (obra,rev,autor,data,desenho,base) VALUES (?,?,?,?,?,?)',
      obra,
      rev,
      ctx.user.id,
      U.nowIso(),
      JSON.stringify(drawing),
      base,
    );
    await audit(ctx, 'editar', 'plantas', obra, 'Revisão ' + rev + (b.confirmar ? ' confirmada' : ''));
    return { rev, events: state.seq && can(ctx.user, 'andamento:ver') ? await eventos(obra, hashes) : [] };
  });
const registrar = (ctx) =>
  tx(async () => {
    const obra = ctx.params.id,
      b = ctx.body,
      state = await atual(obra, b.rev);
    conferir(state, b);
    if(state.fase||await q.val('SELECT id FROM casas WHERE obra=?',obra))throw U.conflict('Registre a execução em Casas 70%.');
    if (!state.p?.settings.manual) throw U.bad('Ative o acompanhamento manual.');
    const hashes = assinaturas(state.p);
    if (
      !Array.isArray(b.ids) ||
      !b.ids.length ||
      b.ids.length > hashes.size ||
      !b.ids.every((id) => hashes.has(id)) ||
      typeof b.feito !== 'boolean'
    )
      throw U.bad('Elementos inválidos.');
    if (b.foto && !/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(b.foto)) throw U.bad('Foto inválida.');
    const seq = state.seq + 1;
    await q.run(
      'INSERT INTO execucoes (obra,rev,seq,autor,nome,data,elementos,feito,nota,foto) VALUES (?,?,?,?,?,?,?,?,?,?)',
      obra,
      state.rev,
      seq,
      ctx.user.id,
      ctx.user.nome,
      U.nowIso(),
      JSON.stringify([...new Set(b.ids)].map((id) => [id, hashes.get(id)])),
      b.feito,
      String(b.nota || '').slice(0, 800),
      b.foto || null,
    );
    await audit(ctx, 'editar', 'execucoes', obra, 'Registro físico ' + seq + ' na revisão ' + state.rev);
    return { seq, events: await eventos(obra, hashes) };
  });
function rotas(route) {
  const read = { perm: 'obras:ver' },
    write = { perm: ['obras:ver', 'obras:editar'], maxJson: 4000000 };
  const url = '/api/plantas/:id';
  route('GET', url, read, ler);
  route('PUT', url, write, salvar);
  route('POST', url + '/execucoes', { perm: ['obras:ver', 'andamento:ver', 'andamento:editar'], maxJson: 4000000 }, registrar);
  route('GET', url + '/foto/:seq', { perm: ['obras:ver', 'andamento:ver'] }, (c) =>
    q.one('SELECT foto FROM execucoes WHERE obra=? AND seq=?', c.params.id, +c.params.seq),
  );
  route('GET', url + '/versoes', read, (c) =>
    q.all('SELECT rev,data,autor FROM plantas WHERE obra=? ORDER BY rev DESC', c.params.id),
  );
  route('GET', url + '/versoes/:rev', read, async (c) =>
    reconstruir(c.params.id, await q.one('SELECT desenho,base FROM plantas WHERE obra=? AND rev=?', c.params.id, +c.params.rev)),
  );
  // Modelos: os prontos (server/dados, lidos do PDF do magicplan) e os salvos pelos usuários (tabela modelos).
  // Cada modelo tem um ou mais andares; cada andar é uma planta editável. O modelo antigo guardava só a planta.
  route('GET', '/api/modelos-planta', read, async () => [
    ...prontos().map(({ andares, ...m }) => ({
      ...m,
      pronto: true,
      andares: andares.map(({ img, ...a }) => ({ ...a, img: '/api/modelos-planta/imagem/' + img })),
    })),
    ...(await q.all('SELECT * FROM modelos ORDER BY nome')).map((r) => ({ id: r.id, nome: r.nome, andares: andaresDe(r.desenho) })),
  ]);
  route('GET', '/api/modelos-planta/imagem/:arquivo', read, (c) => {
    if (!/^\d{2}\.jpg$/.test(c.params.arquivo)) throw U.notFound('Imagem não encontrada.');
    const body = fs.readFileSync(path.join(DADOS, 'modelos-planta', c.params.arquivo));
    return { __raw: true, body, headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=86400' } };
  });
  route('POST', '/api/modelos-planta', write, (c) =>
    tx(async () => {
      const { p, nome, modelo } = c.body,
        andar = String(c.body.andar || '').trim().slice(0, 40);
      calcular(p);
      if (modelo) {
        // mais um andar num modelo salvo antes
        const r = await q.one('SELECT desenho FROM modelos WHERE id=? FOR UPDATE', modelo);
        if (!r) throw U.notFound('Modelo não encontrado.');
        const andares = andaresDe(r.desenho);
        if (andares.length >= 10) throw U.bad('Limite de 10 andares por modelo.');
        andares.push({ nome: andar || andares.length + 'º andar', p });
        await q.run('UPDATE modelos SET desenho=? WHERE id=?', JSON.stringify({ andares }), modelo);
        await audit(c, 'editar', 'modelos', modelo, 'Andar adicionado ao modelo de planta');
        return { id: modelo };
      }
      if (!String(nome || '').trim()) throw U.bad('Informe o nome.');
      const id = G.id();
      await q.run(
        'INSERT INTO modelos (id,nome,autor,desenho) VALUES (?,?,?,?)',
        id,
        String(nome).slice(0, 100),
        c.user.id,
        JSON.stringify({ andares: [{ nome: andar || 'Térreo', p }] }),
      );
      await audit(c, 'criar', 'modelos', id, 'Modelo de planta');
      return { id };
    }),
  );
  route('PUT', '/api/catalogo-planta', { perm: ['obras:ver', 'admin:config'] }, (c) =>
    tx(async () => {
      const { versao, panels, settings } = c.body;
      if (versao !== (await catalogo()).versao) throw U.conflict('Catálogo atualizado. Reabra a planta.');
      calcular({ walls: [], items: [], labels: [], gaps: [], panels, settings });
      const value = { versao: versao + 1, panels, settings };
      await q.run(
        "INSERT INTO meta (chave,valor) VALUES ('catalogoPlantas',?) ON CONFLICT (chave) DO UPDATE SET valor=excluded.valor",
        JSON.stringify(value),
      );
      await audit(c, 'editar', 'meta', 'catalogoPlantas', 'Catálogo de placas atualizado');
      return value;
    }),
  );
}
module.exports = { rotas, salvar };
