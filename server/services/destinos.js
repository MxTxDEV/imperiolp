'use strict';
// Destinação dos gastos: quanto foi pago e quanto falta pagar em cada unidade, setor, evento ou finalidade.
// Nada é gravado: sai dos títulos a pagar e das baixas vigentes. Pago = o que saiu do caixa no período (data da baixa);
// a pagar = saldo dos títulos com vencimento no período. Título com destinação conta nela; sem ela, na obra; sem as duas, em "sem identificação".
const { q } = require('../db');
const U = require('../util');

const SEM = 'sem', OBRAS = 'obras';
function periodo(query) {
  const p = {}, baixa = ['l.estornadaEm IS NULL'], venc = ["c.status = 'Aberta'"];
  for (const [k, op] of [['de', '>='], ['ate', '<=']]) {
    if (!query[k]) continue;
    if (!U.isDate(query[k])) throw U.bad('Confira o período.');
    p[k] = query[k]; baixa.push(`l.data ${op} @${k}`); venc.push(`c.vencimento ${op} @${k}`);
  }
  if (p.de && p.ate && p.de > p.ate) throw U.bad('A data inicial é depois da final.');
  const base = `SELECT c.id, c.descricao, c.vencimento, c.catId, c.fornId, c.obraId, c.destinoId,
      CASE WHEN c.destinoId IS NOT NULL THEN c.destinoId WHEN c.obraId IS NOT NULL THEN '${OBRAS}' ELSE '${SEM}' END AS grupo,
      (SELECT COALESCE(SUM(l.caixaC),0) FROM liquidacoes l WHERE l.contaId = c.id AND ${baixa.join(' AND ')}) AS pagoC,
      (SELECT MAX(l.data) FROM liquidacoes l WHERE l.contaId = c.id AND ${baixa.join(' AND ')}) AS pagoEm,
      CASE WHEN ${venc.join(' AND ')} THEN c.valorC - (SELECT COALESCE(SUM(l.valorC),0) FROM liquidacoes l WHERE l.contaId = c.id AND l.estornadaEm IS NULL) ELSE 0 END AS abertoC
    FROM contas c WHERE c.tipo = 'Pagar' AND c.status <> 'Cancelada'`;
  return { p, base };
}
const args = p => (Object.keys(p).length ? [p] : []);
async function resumo({ query }) {
  const { p, base } = periodo(query);
  const somas = new Map((await q.all(`SELECT grupo, SUM(pagoC) AS pagoC, SUM(abertoC) AS abertoC, COUNT(*) AS n FROM (${base}) x WHERE pagoC <> 0 OR abertoC > 0 GROUP BY grupo`, ...args(p))).map(r => [r.grupo, r]));
  const linha = (id, extra) => {
    const s = somas.get(id), pagoC = Number(s?.pagoC || 0), abertoC = Number(s?.abertoC || 0);
    return { id, ...extra, pago: U.fromC(pagoC), aberto: U.fromC(abertoC), total: U.fromC(pagoC + abertoC), contas: Number(s?.n || 0) };
  };
  const destinos = (await q.all('SELECT id, nome, tipo, resp, ativo FROM destinos ORDER BY lower(nome)'))
    .map(d => linha(d.id, { nome: d.nome, tipo: d.tipo, resp: d.resp, ativo: !!d.ativo })).filter(d => d.ativo || d.contas);
  return { destinos, obras: linha(OBRAS), sem: linha(SEM) };
}
async function detalhe({ params, query }) {
  const { p, base } = periodo(query), id = params.id;
  let nome = { [OBRAS]: 'Obras', [SEM]: 'Sem identificação' }[id], dest = null;
  if (!nome) { dest = await q.one('SELECT id, nome, tipo, resp, obs, ativo FROM destinos WHERE id = ?', id); if (!dest) throw U.notFound('Destinação não encontrada.'); nome = dest.nome; }
  const rows = await q.all(`SELECT x.*, concat_ws(' › ', pai.nome, k.nome) AS catNome, f.nome AS fornNome, o.nome AS obraNome FROM (${base}) x
    JOIN categoriasFin k ON k.id = x.catId LEFT JOIN categoriasFin pai ON pai.id = k.principalId LEFT JOIN fornecedores f ON f.id = x.fornId LEFT JOIN obras o ON o.id = x.obraId
    WHERE x.grupo = @grupo AND (x.pagoC <> 0 OR x.abertoC > 0) ORDER BY COALESCE(x.pagoEm, x.vencimento) DESC, x.id`, { ...p, grupo: id });
  const cats = new Map(); let pagoC = 0, abertoC = 0;
  for (const r of rows) {
    const pg = Number(r.pagoC), ab = Number(r.abertoC), c = cats.get(r.catId) || { nome: r.catNome, pagoC: 0, abertoC: 0 };
    c.pagoC += pg; c.abertoC += ab; cats.set(r.catId, c); pagoC += pg; abertoC += ab;
  }
  return {
    id, nome, tipo: dest?.tipo, resp: dest?.resp, obs: dest?.obs, pago: U.fromC(pagoC), aberto: U.fromC(abertoC), total: U.fromC(pagoC + abertoC),
    categorias: [...cats.values()].sort((a, b) => b.pagoC + b.abertoC - a.pagoC - a.abertoC).map(c => ({ nome: c.nome, pago: U.fromC(c.pagoC), aberto: U.fromC(c.abertoC), total: U.fromC(c.pagoC + c.abertoC) })),
    totalContas: rows.length,
    contas: rows.slice(0, 500).map(r => ({ id: r.id, descricao: r.descricao, fornNome: r.fornNome, catNome: r.catNome, obraNome: r.obraNome, vencimento: r.vencimento, pagoEm: r.pagoEm, pago: U.fromC(Number(r.pagoC)), aberto: U.fromC(Number(r.abertoC)) })),
  };
}
function rotas(route) {
  route('GET', '/api/relatorios/destinos', { perm: 'financeiro:ver' }, resumo);
  route('GET', '/api/relatorios/destinos/:id', { perm: 'financeiro:ver' }, detalhe);
}
module.exports = { rotas };
