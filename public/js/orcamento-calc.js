/* Cálculo do comparativo de orçamentos de materiais. PURO e ÚNICO: o servidor (PDF, API) e a tela (comparação ao vivo) usam este mesmo arquivo,
   então a mesma conta nunca existe duas vezes. Dinheiro sempre em CENTAVOS inteiros. */
(function (raiz, fabrica) {
  if (typeof module === 'object' && module.exports) module.exports = fabrica(); else raiz.ORC_CALC = fabrica();
})(typeof self !== 'undefined' ? self : this, function () {
'use strict';
/** Valor de um item: quantidade × preço unitário, arredondado em centavos (por item). */
const totalItem = (qtd, precoC) => Math.round(Number(qtd) * Number(precoC) + 1e-9);
const tem = v => v !== null && v !== undefined && v !== '' && Number.isFinite(Number(v));

/**
 * @param o { itens:[{id, qtd}], fornecedores:[{id, nome, freteC|null, prazoDias|null, precos:{[itemId]: precoUnitC|null}}] }
 * Regras:
 *  - "válido" = cotou TODOS os itens e informou o frete (0 = frete grátis; vazio = não informado). Só válidos entram no ranking do fornecedor único.
 *  - "melhor combinação" = comprar cada item de quem cobra menos, pagando o frete de cada fornecedor usado; testa todas as combinações de fornecedores
 *    (até 6), então o resultado é o ótimo de verdade, não uma aproximação. Só entram fornecedores com frete informado.
 *  - item que ninguém cotou fica de fora e é avisado; nada é inventado.
 */
function comparar(o) {
  const itens = o.itens || [], forns = o.fornecedores || [], avisos = [];
  const preco = (f, it) => { const v = f.precos && f.precos[it.id]; return tem(v) ? Number(v) : null; };
  const linhas = itens.map(it => {
    const porForn = forns.map(f => { const p = preco(f, it); return { fornId: f.id, precoC: p, totalC: p == null ? null : totalItem(it.qtd, p) }; });
    const cotados = porForn.filter(x => x.precoC != null), menor = cotados.length ? Math.min(...cotados.map(x => x.precoC)) : null;
    return { itemId: it.id, porForn, menorPrecoC: menor, melhores: menor == null ? [] : cotados.filter(x => x.precoC === menor).map(x => x.fornId), semCotacao: !cotados.length };
  });
  const fornecedores = forns.map(f => {
    let subtotalC = 0, cotados = 0;
    itens.forEach((it, i) => { const c = linhas[i].porForn.find(x => x.fornId === f.id); if (c && c.totalC != null) { subtotalC += c.totalC; cotados++; } });
    const freteInformado = tem(f.freteC), freteC = freteInformado ? Number(f.freteC) : null, faltam = itens.length - cotados;
    const completo = itens.length > 0 && faltam === 0, valido = completo && freteInformado;
    return { id: f.id, nome: f.nome, prazoDias: tem(f.prazoDias) ? Number(f.prazoDias) : null, subtotalC, freteC, freteInformado, cotados, faltam, completo, valido, totalC: valido ? subtotalC + freteC : null, posicao: null, difC: null, difPct: null };
  });
  const validos = fornecedores.filter(f => f.valido).sort((a, b) => a.totalC - b.totalC || a.freteC - b.freteC || (a.prazoDias == null ? 1e9 : a.prazoDias) - (b.prazoDias == null ? 1e9 : b.prazoDias));
  validos.forEach((f, i) => { f.posicao = i + 1; f.difC = f.totalC - validos[0].totalC; f.difPct = validos[0].totalC ? Math.round(f.difC / validos[0].totalC * 1000) / 10 : 0; });
  const melhorUnico = validos.length ? { fornId: validos[0].id, nome: validos[0].nome, totalC: validos[0].totalC, economiaC: validos[validos.length - 1].totalC - validos[0].totalC, empate: validos.length > 1 && validos[1].totalC === validos[0].totalC } : null;

  // melhor combinação (exata: todas as combinações de fornecedores com frete informado)
  const semCotacao = linhas.filter(l => l.semCotacao).map(l => l.itemId);
  const elegiveis = fornecedores.map((f, i) => ({ f, i })).filter(x => x.f.freteInformado && x.f.cotados > 0);
  let combinacao = null;
  const precisam = linhas.filter(l => !l.semCotacao);
  if (precisam.length && elegiveis.length && elegiveis.length <= 12) {
    let melhor = null;
    for (let mask = 1; mask < (1 << elegiveis.length); mask++) {
      const sel = elegiveis.filter((_, k) => mask & (1 << k)), atrib = []; let ok = true, itensC = 0;
      const usados = new Map();
      for (const l of precisam) {
        let esc = null;
        for (const s of sel) { const c = l.porForn[s.i]; if (c.totalC != null && (esc == null || c.totalC < esc.totalC)) esc = { fornId: s.f.id, totalC: c.totalC, precoC: c.precoC }; }
        if (!esc) { ok = false; break; }
        atrib.push({ itemId: l.itemId, fornId: esc.fornId, precoC: esc.precoC, totalC: esc.totalC }); itensC += esc.totalC; usados.set(esc.fornId, (usados.get(esc.fornId) || 0) + esc.totalC);
      }
      if (!ok) continue;
      const fretesC = [...usados.keys()].reduce((s, id) => s + fornecedores.find(f => f.id === id).freteC, 0), totalC = itensC + fretesC;
      const cand = { totalC, itensC, fretesC, atribuicao: atrib, usados: [...usados.entries()].map(([id, c]) => ({ fornId: id, nome: fornecedores.find(f => f.id === id).nome, itensC: c, freteC: fornecedores.find(f => f.id === id).freteC })) };
      if (!melhor || cand.totalC < melhor.totalC || (cand.totalC === melhor.totalC && cand.usados.length < melhor.usados.length)) melhor = cand;
    }
    if (melhor) combinacao = Object.assign(melhor, { semCotacao, economiaVsUnicoC: melhorUnico ? melhorUnico.totalC - melhor.totalC : null, mesmoQueUnico: !!melhorUnico && melhor.usados.length === 1 && melhor.usados[0].fornId === melhorUnico.fornId });
  }
  if (semCotacao.length) avisos.push(`${semCotacao.length} item(ns) sem nenhuma cotação — ficam fora da comparação.`);
  fornecedores.filter(f => !f.valido).forEach(f => avisos.push(`${f.nome}: ${f.faltam ? `não cotou ${f.faltam} item(ns)` : ''}${f.faltam && !f.freteInformado ? ' e ' : ''}${!f.freteInformado ? 'frete não informado' : ''} — fora do ranking de fornecedor único.`));
  return { linhas, fornecedores, ranking: validos.map(f => f.id), melhorUnico, combinacao, avisos };
}
return { totalItem, comparar };
});
