/* Conta da venda de material. PURA e ÚNICA: o servidor (API, PDF, financeiro) e a tela (totais ao vivo) usam este mesmo arquivo.
   Dinheiro sempre em CENTAVOS inteiros. Nada disso é gravado: o total da venda sai sempre dos itens. */
(function (raiz, fabrica) {
  if (typeof module === 'object' && module.exports) module.exports = fabrica(); else raiz.VENDA_CALC = fabrica();
})(typeof self !== 'undefined' ? self : this, function () {
'use strict';
/** Valor de um item: quantidade × preço unitário, arredondado em centavos (por item). */
const totalItem = (qtd, precoC) => Math.round(Number(qtd) * Number(precoC) + 1e-9);
const ok = v => typeof v === 'number' && isFinite(v);

/**
 * @param v { itens:[{qtd, precoUnitC, custoUnitC?}], descontoC, freteC }
 *  - subtotal = soma dos itens; total = subtotal − desconto + frete (o frete cobrado do cliente entra no total);
 *  - custo = qtd × custo unitário (custo médio do estoque: o da época da baixa, na venda confirmada; o de hoje, no orçamento);
 *  - margem = (subtotal − desconto) − custo. O frete fica fora da margem (é repasse de entrega, não venda de material).
 *  Itens sem quantidade ou preço válidos contam como zero e são apontados em `incompletos`.
 */
function totais(v) {
  const itens = (v && v.itens) || [];
  let subtotalC = 0, custoC = 0, custoConhecido = true; const incompletos = [];
  const linhas = itens.map((it, i) => {
    const qtd = Number(it.qtd), preco = Number(it.precoUnitC), valido = ok(qtd) && qtd > 0 && ok(preco) && preco > 0;
    if (!valido) incompletos.push(i);
    const totalC = valido ? totalItem(qtd, preco) : 0;
    const temCusto = it.custoUnitC != null && ok(Number(it.custoUnitC));
    const custoItemC = valido && temCusto ? totalItem(qtd, it.custoUnitC) : 0;
    if (valido && !temCusto) custoConhecido = false;
    subtotalC += totalC; custoC += custoItemC;
    return { totalC, custoC: custoItemC, margemC: valido && temCusto ? totalC - custoItemC : null };
  });
  const descontoC = Math.max(0, Math.round(Number(v && v.descontoC) || 0)), freteC = Math.max(0, Math.round(Number(v && v.freteC) || 0));
  const liquidoC = subtotalC - descontoC, totalC = liquidoC + freteC, margemC = liquidoC - custoC;
  return { linhas, subtotalC, descontoC, freteC, totalC, custoC, custoConhecido, margemC, margemPct: liquidoC > 0 ? Math.round((margemC / liquidoC) * 1000) / 10 : null, incompletos };
}

/** Prévia das parcelas: mesma divisão do financeiro (server/services/financeiro.js `dividir`): a diferença de centavos vai para a última. */
function parcelas(totalC, n) {
  const base = Math.floor(totalC / n), out = Array(n).fill(base); out[n - 1] = totalC - base * (n - 1); return out;
}
return { totalItem, totais, parcelas };
});
