'use strict';
// Orçamentos de materiais (cotação entre fornecedores). Regras que não mudam:
//  - dinheiro em centavos; item = quantidade × preço unitário arredondado por item; NADA de total é gravado — o comparativo
//    ("quem compensa mais") sai sempre de public/js/orcamento-calc.js, o mesmo arquivo que a tela usa;
//  - preço ausente = "não cotou" (nunca zero); frete vazio = "não informado" (0 = frete grátis);
//  - nome/unidade do material e nome do fornecedor são retratos do momento em que se salva (o documento não muda sozinho);
//  - orçamento fechado não se edita (reabrir é uma ação própria, com permissão de editar).
const { q, tx } = require('../db');
const { audit } = require('../audit');
const U = require('../util');
const calc = require('../../public/js/orcamento-calc');

const MAX_ITENS = 60, MAX_FORNS = 6;
const txt = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, n);
const casasOk = (n, max) => { const s = String(n), i = s.indexOf('.'); return i < 0 || s.length - i - 1 <= max; };
const num = v => (v === null || v === undefined || v === '' ? null : (typeof v === 'string' ? Number(v.replace(',', '.')) : v));
const moedaOk = v => typeof v === 'number' && isFinite(v) && casasOk(v, 2);

/** Confere o corpo e devolve o que gravar (já com os retratos de nome/unidade) ou lança 422 com erro por campo. */
async function preparar(d, atual) {
  const e = {}, o = { titulo: txt(d.titulo, 120), obraId: d.obraId || null, validade: d.validade || null, obs: txt(d.obs, 1000), itens: [], forns: [] };
  if (o.titulo.length < 3) e.titulo = 'Dê um título ao orçamento (mínimo 3 letras).';
  if (o.obraId && !await q.one('SELECT 1 FROM obras WHERE id = ?', o.obraId)) e.obraId = 'Obra não encontrada.';
  if (o.validade && !U.isDate(o.validade)) e.validade = 'Data inválida.';
  const itens = Array.isArray(d.itens) ? d.itens : [];
  if (!itens.length) e.itens = 'Escolha pelo menos um material.'; else if (itens.length > MAX_ITENS) e.itens = `No máximo ${MAX_ITENS} materiais por orçamento.`;
  const vistos = new Set(), emOrc = new Set((atual && atual.itens || []).map(i => i.matId));
  for (const [n, it] of itens.slice(0, MAX_ITENS).entries()) {
    const m = await q.one('SELECT * FROM materiais WHERE id = ?', it && it.matId);
    if (!m || (!m.ativo && !emOrc.has(m.id))) { e[`itens.${n}.matId`] = 'Material não encontrado ou arquivado.'; continue; }
    if (vistos.has(m.id)) { e[`itens.${n}.matId`] = 'Este material já está no orçamento.'; continue; } vistos.add(m.id);
    const qtd = num(it.qtd); if (typeof qtd !== 'number' || !isFinite(qtd) || qtd <= 0 || qtd > 1e9 || !casasOk(qtd, 3)) e[`itens.${n}.qtd`] = 'Quantidade maior que zero (até 3 casas).';
    o.itens.push({ matId: m.id, nome: m.nome, unidade: m.unidade, qtd });
  }
  const forns = Array.isArray(d.fornecedores) ? d.fornecedores : [];
  if (forns.length > MAX_FORNS) e.fornecedores = `No máximo ${MAX_FORNS} fornecedores por orçamento (a tabela comparativa precisa caber na folha).`;
  const fv = new Set();
  for (const [n, f] of forns.slice(0, MAX_FORNS).entries()) {
    const fo = await q.one('SELECT * FROM fornecedores WHERE id = ?', f && f.fornId);
    if (!fo) { e[`fornecedores.${n}.fornId`] = 'Fornecedor não encontrado.'; continue; }
    if (fv.has(fo.id)) { e[`fornecedores.${n}.fornId`] = 'Este fornecedor já está no orçamento.'; continue; } fv.add(fo.id);
    const fr = num(f.frete), frete = fr === null ? null : fr;
    if (frete !== null && (!moedaOk(frete) || frete < 0 || frete > 1e8)) e[`fornecedores.${n}.frete`] = 'Frete inválido (R$, até 2 casas; 0 = frete grátis).';
    const pz = num(f.prazoDias); if (pz !== null && (!Number.isInteger(pz) || pz < 0 || pz > 365)) e[`fornecedores.${n}.prazoDias`] = 'Prazo de 0 a 365 dias.';
    const precos = {};
    for (const [mid, v] of Object.entries(f.precos || {})) {
      if (!vistos.has(mid)) { e[`fornecedores.${n}.precos.${mid}`] = 'Material fora do orçamento.'; continue; }
      const p = num(v); if (p === null) continue;
      if (!moedaOk(p) || !(p > 0) || p > 1e7) { e[`fornecedores.${n}.precos.${mid}`] = 'Preço unitário maior que zero, até 2 casas.'; continue; }
      precos[mid] = U.toC(p);
    }
    o.forns.push({ fornId: fo.id, nome: fo.nome, freteC: frete === null ? null : U.toC(frete), prazoDias: pz, condicao: txt(f.condicao, 120), obs: txt(f.obs, 300), precos });
  }
  if (Object.keys(e).length) throw U.invalid(e);
  return o;
}

async function gravarFilhos(id, o) {
  const mapaItem = {};
  for (const [i, it] of o.itens.entries()) {
    const iid = U.newId('oit'); mapaItem[it.matId] = iid;
    await q.run('INSERT INTO orcamentoItens (id, orcId, matId, nome, unidade, qtd, ordem) VALUES (?,?,?,?,?,?,?)', iid, id, it.matId, it.nome, it.unidade, it.qtd, i);
  }
  for (const [i, f] of o.forns.entries()) {
    const fid = U.newId('ofo');
    await q.run('INSERT INTO orcamentoForns (id, orcId, fornId, nome, freteC, prazoDias, condicao, obs, ordem) VALUES (?,?,?,?,?,?,?,?,?)', fid, id, f.fornId, f.nome, f.freteC, f.prazoDias, f.condicao, f.obs, i);
    for (const [mid, c] of Object.entries(f.precos)) await q.run('INSERT INTO orcamentoPrecos (itemId, ofId, precoUnitC) VALUES (?,?,?)', mapaItem[mid], fid, c);
  }
}

/** Carrega o orçamento inteiro no formato que a tela e o PDF usam (dinheiro em centavos). */
async function carregar(id) {
  const o = await q.one('SELECT o.*, ob.nome AS obraNome FROM orcamentos o LEFT JOIN obras ob ON ob.id = o.obraId WHERE o.id = ?', id); if (!o) return null;
  return montar(o, await q.all('SELECT * FROM orcamentoItens WHERE orcId = ? ORDER BY ordem', id), await q.all('SELECT * FROM orcamentoForns WHERE orcId = ? ORDER BY ordem', id),
    await q.all('SELECT p.* FROM orcamentoPrecos p JOIN orcamentoItens i ON i.id = p.itemId WHERE i.orcId = ?', id));
}
function montar(o, itens, forns, precos) {
  const porOf = new Map(); for (const p of precos) { if (!porOf.has(p.ofId)) porOf.set(p.ofId, {}); porOf.get(p.ofId)[p.itemId] = p.precoUnitC; }
  const out = {
    id: o.id, numero: o.numero, titulo: o.titulo, obraId: o.obraId, obraNome: o.obraNome || null, status: o.status, validade: o.validade, obs: o.obs, versao: o.versao, criadoEm: o.criadoEm, atualizadoEm: o.atualizadoEm,
    itens: itens.map(i => ({ id: i.id, matId: i.matId, nome: i.nome, unidade: i.unidade, qtd: i.qtd })),
    fornecedores: forns.map(f => ({ id: f.id, fornId: f.fornId, nome: f.nome, freteC: f.freteC, prazoDias: f.prazoDias, condicao: f.condicao, obs: f.obs, precos: porOf.get(f.id) || {} })),
  };
  out.comparacao = calc.comparar({ itens: out.itens, fornecedores: out.fornecedores });
  return out;
}

async function criar(ctx, d) {
  const o = await preparar(d || {}, null);
  return tx(async () => {
    const id = U.newId('orc'), numero = (await q.val('SELECT MAX(numero) FROM orcamentos') || 0) + 1, ag = U.nowIso();
    await q.run('INSERT INTO orcamentos (id, numero, titulo, obraId, validade, obs, criadoEm, atualizadoEm, criadoPor, atualizadoPor) VALUES (?,?,?,?,?,?,?,?,?,?)', id, numero, o.titulo, o.obraId, o.validade, o.obs, ag, ag, ctx.user.id, ctx.user.id);
    await gravarFilhos(id, o);
    await audit(ctx, 'criar', 'orcamentos', id, `Orçamento nº ${numero} criado: ${o.titulo} (${o.itens.length} material(is), ${o.forns.length} fornecedor(es))`);
    return { id, numero };
  });
}

async function atualizar(ctx, id, d) {
  d = d || {}; const atual = await carregar(id); if (!atual) throw U.notFound('Orçamento não encontrado.');
  if (atual.status === 'Fechado') throw U.conflict('Orçamento fechado não pode ser editado. Reabra-o primeiro.');
  if (d.versao == null) throw U.bad('Informe a versão do orçamento para salvar.');
  const o = await preparar(d, atual);
  return tx(async () => {
    const r = await q.run("UPDATE orcamentos SET titulo = ?, obraId = ?, validade = ?, obs = ?, versao = versao + 1, atualizadoEm = ?, atualizadoPor = ? WHERE id = ? AND versao = ? AND status = 'Em cotação'", o.titulo, o.obraId, o.validade, o.obs, U.nowIso(), ctx.user.id, id, +d.versao);
    if (!r.changes) throw U.conflict('Este orçamento foi alterado por outra pessoa. Recarregue e refaça a alteração.');
    await q.run('DELETE FROM orcamentoItens WHERE orcId = ?', id); await q.run('DELETE FROM orcamentoForns WHERE orcId = ?', id);   // preços saem em cascata
    await gravarFilhos(id, o);
    await audit(ctx, 'editar', 'orcamentos', id, `Orçamento nº ${atual.numero} alterado: ${o.titulo}`);
  });
}

async function mudarStatus(ctx, id, para) {
  return tx(async () => {
    const o = await q.one('SELECT * FROM orcamentos WHERE id = ?', id); if (!o) throw U.notFound('Orçamento não encontrado.');
    if (o.status === para) throw U.conflict(para === 'Fechado' ? 'O orçamento já está fechado.' : 'O orçamento já está em cotação.');
    if (para === 'Fechado') {
      const c = (await carregar(id)).comparacao;
      if (!c.melhorUnico && !c.combinacao) throw U.conflict('Para fechar, ao menos um fornecedor precisa ter preço e frete informados.');
    }
    await q.run('UPDATE orcamentos SET status = ?, versao = versao + 1, atualizadoEm = ?, atualizadoPor = ? WHERE id = ?', para, U.nowIso(), ctx.user.id, id);
    await audit(ctx, para === 'Fechado' ? 'fechar' : 'reabrir', 'orcamentos', id, `Orçamento nº ${o.numero} ${para === 'Fechado' ? 'fechado' : 'reaberto'}: ${o.titulo}`);
  });
}

async function excluir(ctx, id) {
  return tx(async () => {
    const o = await q.one('SELECT * FROM orcamentos WHERE id = ?', id); if (!o) throw U.notFound('Orçamento não encontrado.');
    if (o.status === 'Fechado') throw U.conflict('Orçamento fechado não se exclui. Reabra-o antes.');
    await q.run('DELETE FROM orcamentos WHERE id = ?', id);   // filhos e preços saem em cascata
    await audit(ctx, 'excluir', 'orcamentos', id, `Orçamento nº ${o.numero} excluído: ${o.titulo}`);
  });
}

async function listar(query) {
  const w = [], p = {};
  if (['Em cotação', 'Fechado'].includes(query.status)) { w.push('o.status = @st'); p.st = query.status; }
  const b = String(query.busca || '').trim();
  if (b) { p.b = '%' + b.replace(/[%_\\]/g, x => '\\' + x) + '%'; w.push(`(sem_acento(o.titulo) LIKE sem_acento(@b) ESCAPE '\\' OR sem_acento(ob.nome) LIKE sem_acento(@b) ESCAPE '\\'${/^\d+$/.test(b) ? ' OR o.numero = @n' : ''})`); if (/^\d+$/.test(b)) p.n = Number(b); }
  const ws = w.length ? 'WHERE ' + w.join(' AND ') : '', tam = Math.min(100, Math.max(1, parseInt(query.tamanho) || 30)), pag = Math.max(1, parseInt(query.pagina) || 1);
  const total = await q.val(`SELECT COUNT(*) FROM orcamentos o LEFT JOIN obras ob ON ob.id = o.obraId ${ws}`, ...(ws ? [p] : []));
  const rows = await q.all(`SELECT o.*, ob.nome AS obraNome FROM orcamentos o LEFT JOIN obras ob ON ob.id = o.obraId ${ws} ORDER BY o.numero DESC LIMIT @lim OFFSET @off`, Object.assign({}, p, { lim: tam, off: (pag - 1) * tam }));
  const itens = [];
  for (const r of rows) {
    const c = await carregar(r.id), cmp = c.comparacao;
    itens.push({ id: r.id, numero: r.numero, titulo: r.titulo, obraNome: r.obraNome || null, status: r.status, validade: r.validade, criadoEm: r.criadoEm, atualizadoEm: r.atualizadoEm, nItens: c.itens.length, nFornecedores: c.fornecedores.length,
      melhor: cmp.melhorUnico ? { nome: cmp.melhorUnico.nome, total: U.fromC(cmp.melhorUnico.totalC) } : null, combinacao: cmp.combinacao && !cmp.combinacao.mesmoQueUnico && cmp.combinacao.economiaVsUnicoC > 0 ? { total: U.fromC(cmp.combinacao.totalC), economia: U.fromC(cmp.combinacao.economiaVsUnicoC) } : null });
  }
  return { itens, total, pagina: pag, tamanho: tam };
}

/** Listas para montar o orçamento (não depende de o perfil ter acesso às telas de Estoque, Fornecedores e Obras). */
async function opcoes() {
  return {
    materiais: (await q.all('SELECT id, nome, unidade, estoque, custoMedioC FROM materiais WHERE ativo = 1 ORDER BY nome')).map(m => ({ id: m.id, nome: m.nome, unidade: m.unidade, estoque: m.estoque, custoMedio: U.fromC(m.custoMedioC) })),
    fornecedores: (await q.all('SELECT id, nome, prazo FROM fornecedores WHERE ativo = 1 ORDER BY nome')).map(f => ({ id: f.id, nome: f.nome, prazo: f.prazo })),
    obras: (await q.all('SELECT id, nome FROM obras WHERE ativo = 1 ORDER BY nome')).map(o => ({ id: o.id, nome: o.nome })),
    maxFornecedores: MAX_FORNS, maxItens: MAX_ITENS,
  };
}
const obter = async id => { const o = await carregar(id); if (!o) throw U.notFound('Orçamento não encontrado.'); return o; };

module.exports = { opcoes, criar, atualizar, mudarStatus, excluir, listar, obter, carregar, MAX_ITENS, MAX_FORNS };
