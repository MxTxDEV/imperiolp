'use strict';
const { q, tx } = require('./db');
const { audit } = require('./audit');
const { can } = require('./perms');
const U = require('./util');

const TIPOS_NULOS = new Set(['ref', 'date', 'cpfcnpj', 'cpf']);
const col = (k, d) => (d.t === 'money' ? k + 'C' : k);

/** Valida e normaliza UM valor de entrada. Retorna [valor, erro]. */
async function normalizar(k, d, v, atual) {
  const vazio = v === undefined || v === null || (typeof v === 'string' && v.trim() === '');
  if (vazio) {
    if (d.obrig) return [null, 'Campo obrigatório.'];
    return [TIPOS_NULOS.has(d.t) ? null : (d.t === 'int' || d.t === 'num' || d.t === 'money' ? (d.padrao ?? 0) : (d.t === 'bool' ? 0 : '')), null];
  }
  switch (d.t) {
    case 'text': case 'textarea': { const s = String(v).trim().replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, ''); if (s.length > (d.max || 200)) return [null, `Máximo de ${d.max || 200} caracteres.`]; if (d.min && s.length < d.min) return [null, `Mínimo de ${d.min} caracteres.`]; return [s, null]; }
    case 'email': { const s = String(v).trim().toLowerCase(); return emailOkOrErr(s); }
    case 'phone': { const s = String(v).trim(); if (!U.phoneOk(s)) return [null, 'Telefone inválido. Use DDD + número.']; return [U.onlyDigits(s), null]; }
    case 'cep': { const s = String(v).trim(); if (!U.cepOk(s)) return [null, 'CEP deve ter 8 dígitos.']; return [U.onlyDigits(s), null]; }
    case 'cpf': { if (!U.cpfOk(v)) return [null, 'CPF inválido.']; return [U.onlyDigits(v), null]; }
    case 'cpfcnpj': { const dg = U.onlyDigits(v); if (dg.length === 11 ? !U.cpfOk(dg) : dg.length === 14 ? !U.cnpjOk(dg) : true) return [null, 'CPF ou CNPJ inválido.']; return [dg, null]; }
    case 'uf': { const s = String(v).trim().toUpperCase(); if (!/^[A-Z]{2}$/.test(s)) return [null, 'UF inválida.']; return [s, null]; }
    case 'int': { const n = Number(v); if (!Number.isInteger(n)) return [null, 'Informe um número inteiro.']; if (n < (d.min ?? 0)) return [null, `Mínimo ${d.min ?? 0}.`]; if (n > (d.max ?? 1e9)) return [null, `Máximo ${d.max ?? 1e9}.`]; return [n, null]; }
    case 'num': { const n = Number(v); if (!isFinite(n)) return [null, 'Número inválido.']; if (n < (d.min ?? 0)) return [null, `Mínimo ${d.min ?? 0}.`]; if (n > (d.max ?? 1e9)) return [null, `Máximo ${d.max ?? 1e9}.`]; return [U.round3(n), null]; }
    case 'money': { const n = typeof v === 'string' ? Number(v.replace(',', '.')) : v; if (!U.isMoney(n)) return [null, 'Valor inválido (máximo 2 casas decimais).']; if (n < 0) return [null, 'O valor não pode ser negativo.']; return [U.toC(n), null]; }
    case 'date': { if (!U.isDate(v)) return [null, 'Data inválida.']; return [v, null]; }
    case 'bool': return [v === true || v === 1 || v === '1' || v === 'true' ? 1 : 0, null];
    case 'enum': { if (d.vazio && v === atual) return [v, null]; /* texto antigo, fora da lista: fica até alguém escolher */ if (!(d.catalogo ? await d.catalogo() : d.opcoes).includes(v)) return [null, 'Opção inválida.']; return [v, null]; }
    case 'ref': { const s = String(v); const r = await q.one(`SELECT * FROM ${d.ref} WHERE id = ?`, s); if (!r) return [null, 'Registro não encontrado.']; if ('ativo' in r && !r.ativo && s !== atual) return [null, 'Este registro está arquivado.']; return [s, null]; }
    default: return [v, null];
  }
}
const emailOkOrErr = s => (U.emailOk(s) ? [s, null] : [null, 'E-mail inválido.']);

/** Converte linha do banco para o formato da API. */
function paraApi(def, r, user) {
  if (!r) return null;
  const o = { id: r.id };
  for (const [k, d] of Object.entries(def.campos)) {
    if (d.virtual) continue;
    let v = r[col(k, d)];
    if (d.t === 'money') v = U.fromC(v); else if (d.t === 'bool') v = !!v;
    if (d.perm && !can(user, d.perm)) v = d.t === 'money' ? 0 : null;
    o[k] = v === undefined ? null : v;
  }
  if ('ativo' in r) o.ativo = !!r.ativo;
  o.versao = r.versao; o.atualizadoEm = r.atualizadoEm; o.criadoEm = r.criadoEm;
  return o;
}
async function lerRegra(def, id) { return await q.one(`SELECT * FROM ${def.tabela} WHERE id = ?`, id); }
async function vinculos(def, id) {
  const out = [];
  for (const [tabela, coluna, rotulo, extra] of def.vinculos || []) {
    const n = await q.val(`SELECT COUNT(*) FROM ${tabela} WHERE ${coluna} = ?${extra ? ' AND ' + extra : ''}`, id);
    if (n > 0) out.push({ rotulo, total: n });
  }
  const docs = await q.val("SELECT COUNT(*) FROM documentos WHERE entidade = ? AND entidadeId = ?", def.nome, id); if (docs) out.push({ rotulo: 'Documentos anexados', total: docs });
  return out;
}
async function montarDados(def, corpo, atual, ctx, criando) {
  const dados = {}, erros = {};
  for (const [k, d] of Object.entries(def.campos)) {
    if (d.readonly || (d.virtual && !criando) || (d.criarSo && !criando)) continue;
    if (!(k in corpo)) { if (criando && d.obrig && d.padrao === undefined) erros[k] = 'Campo obrigatório.'; else if (criando && d.padrao !== undefined) dados[d.virtual ? k : col(k, d)] = d.t === 'money' ? U.toC(d.padrao) : d.padrao; continue; }
    if (d.perm && !can(ctx.user, d.perm)) { erros[k] = 'Sem permissão para alterar este campo.'; continue; }
    const [v, e] = await normalizar(k, d, corpo[k], atual ? atual[col(k, d)] : null); if (e) erros[k] = e; else dados[d.virtual ? k : col(k, d)] = v;
  }
  return { dados, erros };
}
async function criar(def, corpo, ctx) {
  return tx(async () => {
    const { dados, erros } = await montarDados(def, corpo, null, ctx, true);
    if (def.validar) Object.assign(erros, (await def.validar(dados, null, ctx)) || {});
    if (Object.keys(erros).length) throw U.invalid(erros);
    const virtuais = {}; for (const [k, d] of Object.entries(def.campos)) if (d.virtual && k in dados) { virtuais[k] = dados[k]; delete dados[k]; }
    const id = U.newId(def.prefixo), agora = U.nowIso();
    const cols = Object.keys(dados);
    await q.run(`INSERT INTO ${def.tabela} (id, ${cols.join(', ')}${def.arquivavel ? ', ativo' : ''}, versao, criadoEm, atualizadoEm, criadoPor, atualizadoPor) VALUES (?, ${cols.map(() => '?').join(', ')}${def.arquivavel ? ', 1' : ''}, 1, ?, ?, ?, ?)`,
      id, ...cols.map(c => dados[c]), agora, agora, ctx.user.id, ctx.user.id);
    if (def.depois) await def.depois(id, null, dados, virtuais, ctx);
    const novo = await lerRegra(def, id);
    await audit(ctx, 'criar', def.nome, id, `${def.rotulo} criado: ${novo[def.titulo] ?? id}`, null, paraApi(def, novo, ctx.user));
    return id;
  });
}
async function atualizar(def, id, corpo, ctx) {
  return tx(async () => {
    const atual = await lerRegra(def, id); if (!atual) throw U.notFound();
    if (corpo.versao == null) throw U.bad('Informe a versão do registro para salvar.');
    if (+corpo.versao !== atual.versao) throw U.conflict(`Este registro foi alterado por outra pessoa${atual.atualizadoPor ? '' : ''} (versão ${atual.versao}). Recarregue e refaça a alteração.`, { versaoAtual: atual.versao });
    const { dados, erros } = await montarDados(def, corpo, atual, ctx, false);
    if (def.validar) Object.assign(erros, (await def.validar(dados, atual, ctx)) || {});
    if (Object.keys(erros).length) throw U.invalid(erros);
    const antes = paraApi(def, atual, ctx.user), cols = Object.keys(dados);
    if (cols.length) {
      const r = await q.run(`UPDATE ${def.tabela} SET ${cols.map(c => c + ' = ?').join(', ')}, versao = versao + 1, atualizadoEm = ?, atualizadoPor = ? WHERE id = ? AND versao = ?`, ...cols.map(c => dados[c]), U.nowIso(), ctx.user.id, id, atual.versao);
      if (!r.changes) throw U.conflict('Registro alterado por outra pessoa. Recarregue.');
    }
    if (def.depois) await def.depois(id, atual, dados, {}, ctx);
    await audit(ctx, 'editar', def.nome, id, `${def.rotulo} alterado: ${atual[def.titulo] ?? id}`, antes, paraApi(def, await lerRegra(def, id), ctx.user));
  });
}
async function arquivar(def, id, ctx, restaurar) {
  return tx(async () => {
    const atual = await lerRegra(def, id); if (!atual) throw U.notFound(); if (!def.arquivavel) throw U.bad('Este cadastro não pode ser arquivado.');
    if (restaurar && def.podeRestaurar) { const m = await def.podeRestaurar(atual); if (m) throw U.conflict(m); }
    if (!restaurar && def.podeArquivar) { const m = await def.podeArquivar(atual); if (m) throw U.conflict(m); }
    await q.run(`UPDATE ${def.tabela} SET ativo = ?, versao = versao + 1, atualizadoEm = ?, atualizadoPor = ? WHERE id = ?`, restaurar ? 1 : 0, U.nowIso(), ctx.user.id, id);
    await audit(ctx, restaurar ? 'restaurar' : 'arquivar', def.nome, id, `${def.rotulo} ${restaurar ? 'restaurado' : 'arquivado'}: ${atual[def.titulo] ?? id}`);
  });
}
async function excluir(def, id, ctx) {
  return tx(async () => {
    const atual = await lerRegra(def, id); if (!atual) throw U.notFound();
    const v = await vinculos(def, id);
    if (v.length) throw U.conflict(`Não é possível excluir: há registros ligados (${v.map(x => `${x.total} ${x.rotulo.toLowerCase()}`).join(', ')}).` + (def.arquivavel ? ' Arquive em vez de excluir.' : ''), { vinculos: v, podeArquivar: !!def.arquivavel });
    if (def.aoExcluir) await def.aoExcluir(atual, ctx);
    await q.run(`DELETE FROM ${def.tabela} WHERE id = ?`, id);
    await audit(ctx, 'excluir', def.nome, id, `${def.rotulo} excluído: ${atual[def.titulo] ?? id}`, paraApi(def, atual, ctx.user));
  });
}
/** Listagem paginada no servidor, com busca e filtros. */
/* ---------- busca e filtros das listas ----------
   Busca: cada palavra precisa aparecer em algum campo de busca (ou no nome do cadastro ligado: obra, motorista…),
   sem diferenciar maiúsculas nem acentos; CPF/CNPJ/telefone/CEP também casam só pelos dígitos.
   Filtros: `campo=a|b` (qualquer um dos valores; `__vazio` = sem valor), `campo_min`/`campo_max` (números e dinheiro),
   `campo_de`/`campo_ate` (datas) e `campo_txt` (texto contém). Campo protegido por permissão não filtra para quem não a tem. */
const VAZIO = '__vazio';
const DIGITOS = new Set(['cpfcnpj', 'cpf', 'phone', 'cep']);
const ESCOLHA = new Set(['enum', 'ref', 'bool']), FAIXA = new Set(['int', 'num', 'money']), TEXTO = new Set(['text', 'uf', 'email']);
const likeDe = s => '%' + String(s).replace(/[%_\\]/g, m => '\\' + m) + '%';
const semAcento = x => `sem_acento(${x})`;
const podeCampo = (d, user) => !d.virtual && (!d.perm || can(user, d.perm));
function refTitulo(tabela, user) {
  const r = Object.values(require('./entities').ENTIDADES).find(e => e.tabela === tabela);
  return r && can(user, r.modulo + ':ver') ? r : null;
}
function buscaSql(def, busca, user, where, params) {
  const refs = Object.entries(def.campos).filter(([, d]) => d.t === 'ref' && podeCampo(d, user)).map(([k, d]) => [k, refTitulo(d.ref, user)]).filter(([, r]) => r);
  for (const termo of busca.split(/\s+/).filter(Boolean).slice(0, 8)) {
    const ors = [];
    for (const c of def.lista.busca) {
      ors.push(`${semAcento(`t.${c}::text`)} LIKE ${semAcento('?')} ESCAPE '\\'`); params.push(likeDe(termo));
      const dg = U.onlyDigits(termo);
      if (DIGITOS.has(def.campos[c]?.t) && dg.length >= 3 && dg !== termo) { ors.push(`t.${c} LIKE ?`); params.push(likeDe(dg)); }
    }
    for (const [k, r] of refs) { ors.push(`t.${k} IN (SELECT id FROM ${r.tabela} WHERE ${semAcento(r.titulo + '::text')} LIKE ${semAcento('?')} ESCAPE '\\')`); params.push(likeDe(termo)); }
    if (ors.length) where.push('(' + ors.join(' OR ') + ')');
  }
}
function filtrosSql(def, query, user, where, params) {
  for (const [k, d] of Object.entries(def.campos)) {
    if (!podeCampo(d, user)) continue;
    const c = 't.' + col(k, d), v = query[k];
    if (v !== undefined && v !== '' && (ESCOLHA.has(d.t) || TEXTO.has(d.t))) {
      const vals = [...new Set(String(v).split('|'))].slice(0, 200), conds = [];
      let reais = vals.filter(x => x !== VAZIO).map(x => d.t === 'bool' ? (x === 'true' || x === '1' ? 1 : 0) : x);
      if (def.tabela === 'categoriasFin' && k === 'tipo' && reais.some(x => x === 'Receita' || x === 'Despesa')) reais = [...reais, 'Receita e Despesa'];
      if (reais.length) { conds.push(`${c} IN (${reais.map(() => '?').join(',')})`); params.push(...reais); }
      if (vals.includes(VAZIO)) conds.push(`(${c} IS NULL OR ${c}::text = '')`);
      where.push('(' + conds.join(' OR ') + ')');
    }
    if (TEXTO.has(d.t) && String(query[k + '_txt'] || '').trim()) { where.push(`${semAcento(c)} LIKE ${semAcento('?')} ESCAPE '\\'`); params.push(likeDe(String(query[k + '_txt']).trim())); }
    if (d.t === 'date') { if (U.isDate(query[k + '_de'])) { where.push(`${c} >= ?`); params.push(query[k + '_de']); } if (U.isDate(query[k + '_ate'])) { where.push(`${c} <= ?`); params.push(query[k + '_ate']); } }
    if (FAIXA.has(d.t)) for (const [suf, op] of [['_min', '>='], ['_max', '<=']]) {
      const raw = query[k + suf]; if (raw === undefined || raw === '') continue;
      const n = Number(String(raw).replace(',', '.')); if (!Number.isFinite(n)) continue;
      where.push(`${c} ${op} ?`); params.push(d.t === 'money' ? U.toC(Math.round(n * 100) / 100) : n);
    }
  }
}
/** Valores já usados num campo de texto (cidade, bairro, marca…), para sugerir no filtro. */
async function valores(def, campo, termo, user) {
  const d = def.campos[campo];
  if (!d || !TEXTO.has(d.t) || !podeCampo(d, user) || d.readonly) throw U.bad('Campo sem sugestões.');
  const w = [`t.${campo} IS NOT NULL`, `t.${campo} <> ''`], p = [];
  if (def.arquivavel) w.push('t.ativo = 1');
  if (String(termo || '').trim()) { w.push(`${semAcento(`t.${campo}`)} LIKE ${semAcento('?')} ESCAPE '\\'`); p.push(likeDe(String(termo).trim().slice(0, 80))); }
  return (await q.all(`SELECT t.${campo} AS v, COUNT(*) AS n FROM ${def.tabela} t WHERE ${w.join(' AND ')} GROUP BY t.${campo} ORDER BY COUNT(*) DESC, t.${campo} LIMIT 40`, ...p)).map(r => ({ v: r.v, n: Number(r.n) }));
}
async function listar(def, query, user, semPaginar) {
  const where = [], params = [];
  if (def.tabela === 'categoriasFin') where.push('NOT t.interna');
  const arq = query.arquivados || '0';
  if (def.arquivavel) { if (arq === '0') where.push('t.ativo = 1'); else if (arq === '1') where.push('t.ativo = 0'); }
  const busca = String(query.busca || '').trim();
  if (busca) buscaSql(def, busca, user, where, params);
  filtrosSql(def, query, user, where, params);
  const w = where.length ? 'WHERE ' + where.join(' AND ') : '';
  const permitidos = Object.entries(def.campos).filter(([, d]) => !d.virtual).map(([k, d]) => col(k, d)).concat(['criadoEm', 'atualizadoEm']);
  const ordemCol = permitidos.includes(query.ordem) || permitidos.includes(String(query.ordem || '') + 'C') ? (permitidos.includes(query.ordem) ? query.ordem : query.ordem + 'C') : (def.lista.ordem || 'nome');
  const dDef = Object.entries(def.campos).find(([k, d]) => col(k, d) === ordemCol), numerica = dDef && ['int', 'num', 'money', 'bool'].includes(dDef[1].t);
  const ordenaPor = def.tabela === 'categoriasFin' && !query.ordem ?
    'coalesce((SELECT p.ordemPlano FROM categoriasFin p WHERE p.id=t.principalId),t.ordemPlano), coalesce(t.principalId,t.id), t.principalId IS NOT NULL, t.ordemPlano, lower(t.nome)' :
    numerica || ordemCol === 'criadoEm' || ordemCol === 'atualizadoEm' ? `t.${ordemCol}` : `lower(t.${ordemCol}::text)`;
  const dir = String(query.dir).toLowerCase() === 'desc' ? 'DESC' : 'ASC';
  const total = await q.val(`SELECT COUNT(*) FROM ${def.tabela} t ${w}`, ...params);
  const tam = semPaginar ? 100000 : Math.min(200, Math.max(1, parseInt(query.tamanho) || 50)), pag = Math.max(1, parseInt(query.pagina) || 1);
  const rows = await q.all(`SELECT t.* FROM ${def.tabela} t ${w} ORDER BY ${ordenaPor} ${dir}, t.id LIMIT ? OFFSET ?`, ...params, tam, (pag - 1) * tam);
  let itens = rows.map(r => paraApi(def, r, user));
  if (def.decorar) itens = await def.decorar(itens, user);
  return { itens, total, pagina: pag, tamanho: tam };
}
const ptNum = n => (n == null ? '' : String(n).replace('.', ','));
const seguroCsv = v => { let s = v == null ? '' : String(v); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
async function csv(def, query, user) {
  const { itens } = await listar(def, Object.assign({}, query), user, true);
  const cols = (def.lista.csv || def.lista.cols);
  const nomeDe = async (d, v) => { if (v == null || v === '') return ''; if (d.t === 'ref') { const r = await q.one(`SELECT * FROM ${d.ref} WHERE id = ?`, v); return r ? (r.nome ?? r.titulo ?? r.codigo ?? v) : v; } if (d.t === 'bool') return v ? 'Sim' : 'Não'; if (d.t === 'money') return ptNum(v.toFixed ? v.toFixed(2) : v); if (d.t === 'num') return ptNum(v); return v; };
  const linhas = [cols.map(c => seguroCsv(def.campos[c].label || c)).join(';')];
  for (const it of itens) { const cel = []; for (const c of cols) cel.push(seguroCsv(await nomeDe(def.campos[c], it[c]))); linhas.push(cel.join(';')); }
  return '﻿' + linhas.join('\r\n') + '\r\n';
}
module.exports = { valores, criar, atualizar, arquivar, excluir, listar, csv, vinculos, paraApi, lerRegra, normalizar };
