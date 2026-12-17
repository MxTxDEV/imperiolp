'use strict';
const { q } = require('../db');
const U = require('../util');

// A natureza vem sempre do título. Baixas parciais não multiplicam a competência.
async function demonstrativo({ de, ate }) {
  if (!U.isDate(de) || !U.isDate(ate) || de > ate) throw U.bad('Confira o período de competência.');
  const linhas = await q.all(
    `
    SELECT c.catId, concat_ws(' › ',p.nome,k.nome) AS nome, CASE WHEN c.tipo='Receber' THEN 'Receita' ELSE 'Despesa' END natureza,
      CASE WHEN c.tipo='Receber' THEN k.dreReceita ELSE k.dreDespesa END grupo,
      SUM(c.valorC) AS valorC
    FROM contas c JOIN categoriasFin k ON k.id=c.catId LEFT JOIN categoriasFin p ON p.id=k.principalId
    WHERE c.status='Aberta' AND c.competencia BETWEEN ? AND ?
    GROUP BY c.tipo,c.catId,p.nome,k.nome,k.dreReceita,k.dreDespesa
    ORDER BY natureza DESC,grupo,p.nome,k.nome`,
    de,
    ate,
  );
  const itens = linhas.filter((l) => l.grupo !== 'Não Exibir no DRE');
  const total = (natureza) => itens.reduce((s, l) => s + (l.natureza === natureza ? Number(l.valorC) : 0), 0);
  const receitas = total('Receita'),
    despesas = total('Despesa');
  return {
    receitas: U.fromC(receitas),
    despesas: U.fromC(despesas),
    resultado: U.fromC(receitas - despesas),
    itens: itens.map(({ valorC, ...l }) => ({ ...l, valor: U.fromC(Number(valorC)) })),
  };
}
module.exports = { demonstrativo };
