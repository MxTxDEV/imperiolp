'use strict';
const { q, tx } = require('../db');
const U = require('../util');
const { audit } = require('../audit');
const fin = require('./financeiro');

const pendente = 'Pendente de envio';
/** Líquido = original - desconto - crédito. Sempre derivado, nunca gravado. Registros antigos não têm os dois campos. */
const liquidoC = (d) => (U.isMoney(d.valor) ? U.toC(d.valor) : 0) - U.toC(d.desconto || 0) - U.toC(d.credito || 0);
function validar(d) {
  const texto = (x, max) => typeof x === 'string' && x.trim() && x.length <= max;
  const dinheiro = (x) => U.isMoney(x) && x > 0;
  if (!texto(d.tipo, 100) || !texto(d.descricao, 200) || d.descricao.trim().length < 2 || !U.isDate(d.data))
    throw U.bad('Informe tipo, descrição (2 a 200 caracteres) e data da despesa.');
  if (!d.fornId || !d.catId) throw U.bad('Escolha o favorecido e a categoria.');
  if (!dinheiro(d.valor)) throw U.bad('Informe o total da despesa.');
  const abat = (x) => x == null || x === '' || (U.isMoney(x) && x >= 0);
  if (!abat(d.desconto) || !abat(d.credito)) throw U.bad('Confira o desconto e o crédito / abatimento.');
  if (liquidoC(d) <= 0)
    throw U.bad('Desconto e crédito não podem ser iguais ou maiores que o valor total original.');
  let soma = 0;
  for (const i of d.itens) {
    if (!texto(i?.nome, 200) || !Number.isFinite(i.qtd) || i.qtd <= 0 || !dinheiro(i.unitario))
      throw U.bad('Confira a descrição, a quantidade e o valor unitário dos itens.');
    soma += Math.round(i.qtd * U.toC(i.unitario));
  }
  if (d.itens.length && soma !== U.toC(d.valor)) throw U.bad('O total dos itens difere da despesa.');
  soma = 0;
  for (const p of d.parcelas) {
    if (!U.isDate(p?.vencimento) || !dinheiro(p.valor) || !texto(p.forma, 120) || String(p.obs || '').length > 500)
      throw U.bad('Confira vencimento, valor, forma e observação de cada parcela.');
    soma += U.toC(p.valor);
  }
  if (soma !== liquidoC(d)) throw U.bad('A soma das parcelas deve ser igual ao valor líquido a pagar.');
}
function resumoHistorico(d) {
  if (!U.toC(d.desconto || 0) && !U.toC(d.credito || 0)) return d.historico;
  const r = (c) => U.fromC(c).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const linha = `Valor original ${r(U.toC(d.valor))}; desconto ${r(U.toC(d.desconto || 0))}; crédito / abatimento ${r(U.toC(d.credito || 0))}; líquido ${r(liquidoC(d))}.`;
  return d.historico ? d.historico + '\n' + linha : linha;
}
async function atual(ctx) {
  const r = await q.one('SELECT * FROM despesas WHERE id=? FOR UPDATE', ctx.params.id);
  if (!r) throw U.notFound('Despesa não encontrada.');
  if (r.estado === 'Enviado' || r.versao !== ctx.body.versao)
    throw U.conflict('Lançamento já enviado ou modificado. Atualize a lista.');
  return r;
}
async function salvar(ctx) {
  return tx(async () => {
    const id = ctx.params.id || U.newId('dsp'),
      b = ctx.body;
    if (ctx.params.id) await atual(ctx);
    const estado = b.rascunho === true ? 'Rascunho' : pendente;
    const d = {};
    for (const k of ['fornId', 'tipo', 'descricao', 'data', 'obraId', 'centro', 'catId', 'historico'])
      d[k] = String(b[k] ?? '').trim();
    d.valor = b.valor;
    d.desconto = b.desconto == null || b.desconto === '' ? 0 : b.desconto;
    d.credito = b.credito == null || b.credito === '' ? 0 : b.credito;
    d.itens = b.itens || [];
    d.parcelas = b.parcelas || [];
    if (![d.itens, d.parcelas].every((a) => Array.isArray(a) && a.every((l) => l && typeof l === 'object')))
      throw U.bad('Confira as linhas do lançamento.');
    if (d.historico.length > 4000 || d.centro.length > 200)
      throw U.bad('Use até 4.000 caracteres no histórico e 200 no centro de custo.');
    if (estado === pendente) {
      validar(d);
      if (
        !(await q.val('SELECT 1 FROM fornecedores WHERE id=? AND ativo=1', d.fornId)) ||
        !(await q.val(
          "SELECT 1 FROM categoriasFin WHERE id=? AND ativo=1 AND NOT interna AND tipo<>'Receita'",
          d.catId,
        )) ||
        (d.obraId && !(await q.val('SELECT 1 FROM obras WHERE id=? AND ativo=1', d.obraId)))
      )
        throw U.bad('Revise o favorecido, a categoria e a obra selecionados.');
    }
    if (ctx.params.id)
      await q.run(
        'UPDATE despesas SET dados=?,estado=?,versao=versao+1,atualizadoEm=? WHERE id=?',
        JSON.stringify(d),
        estado,
        U.nowIso(),
        id,
      );
    else
      await q.run(
        'INSERT INTO despesas(id,dados,estado,atualizadoEm) VALUES (?,?,?,?)',
        id,
        JSON.stringify(d),
        estado,
        U.nowIso(),
      );
    await audit(ctx, ctx.params.id ? 'editar' : 'criar', 'despesas', id, estado);
    return { id };
  });
}
async function enviar(ctx) {
  return tx(async () => {
    const r = await atual(ctx);
    if (r.estado !== pendente) throw U.conflict('Salve para conferência antes de enviar.');
    const d = JSON.parse(r.dados);
    validar(d);
    for (const [i, p] of d.parcelas.entries()) {
      const [id] = await fin.criarContas(ctx, {
        tipo: 'Pagar',
        descricao: d.descricao,
        competencia: d.data,
        catId: d.catId,
        obraId: d.obraId,
        fornId: d.fornId,
        vencimento: p.vencimento,
        valor: p.valor,
        obs: p.obs,
        origemChave: 'despesa:' + r.id + ':' + i,
      });
      await q.run(
        'UPDATE contas SET despesaId=?,parcela=?,parcelas=?,formaPrevista=?,historico=? WHERE id=?',
        r.id,
        i + 1,
        d.parcelas.length,
        p.forma.trim(),
        resumoHistorico(d),
        id,
      );
    }
    await q.run("UPDATE despesas SET estado='Enviado',versao=versao+1,atualizadoEm=? WHERE id=?", U.nowIso(), r.id);
    await audit(ctx, 'editar', 'despesas', r.id, 'Envio para Contas a Pagar');
    return { id: r.id };
  });
}
/** Devolve um lançamento já enviado para conferência: cancela os títulos abertos (ficam no histórico) e libera a edição. */
async function reabrir(ctx) {
  return tx(async () => {
    const r = await q.one('SELECT * FROM despesas WHERE id=? FOR UPDATE', ctx.params.id);
    if (!r) throw U.notFound('Despesa não encontrada.');
    if (r.versao !== ctx.body.versao) throw U.conflict('Lançamento modificado por outra pessoa. Atualize a lista.');
    if (r.estado !== 'Enviado') throw U.conflict('Só um lançamento já enviado pode voltar para edição.');
    const contas = await q.all("SELECT id, parcela FROM contas WHERE despesaId=? AND status<>'Cancelada' ORDER BY parcela", r.id);
    const baixadas = await q.val(
      `SELECT count(*) FROM liquidacoes l JOIN contas c ON c.id=l.contaId WHERE c.despesaId=? AND l.estornadaEm IS NULL`,
      r.id,
    );
    if (Number(baixadas))
      throw U.conflict('Há parcelas com baixa registrada. Estorne as baixas em Contas a Pagar antes de devolver o lançamento para edição.');
    for (const c of contas) {
      await fin.cancelarConta(ctx, c.id, 'Lançamento devolvido para edição', false, false, true);
      await q.run("UPDATE contas SET origemChave=origemChave || '#devolvida-' || id WHERE id=? AND origemChave IS NOT NULL", c.id);
    }
    await q.run("UPDATE despesas SET estado=?,versao=versao+1,atualizadoEm=? WHERE id=?", pendente, U.nowIso(), r.id);
    await audit(ctx, 'editar', 'despesas', r.id, `Devolvido para edição (${contas.length} título(s) cancelado(s))`);
    return { id: r.id, cancelados: contas.length };
  });
}
async function listar(ctx) {
  const rows =
    await q.all(`SELECT d.*, f.nome AS fornNome, (SELECT count(*) FROM contas c WHERE c.despesaId=d.id AND c.status<>'Cancelada'
    AND c.valorC <= (SELECT COALESCE(sum(l.valorC),0) FROM liquidacoes l WHERE l.contaId=c.id AND l.estornadaEm IS NULL)) pagas
    FROM despesas d LEFT JOIN fornecedores f ON f.id=(d.dados::jsonb->>'fornId') ORDER BY d.atualizadoEm DESC`);
  for (const r of rows) {
    Object.assign(r, JSON.parse(r.dados));
    delete r.dados;
    r.desconto = r.desconto || 0;
    r.credito = r.credito || 0;
    r.liquido = U.fromC(liquidoC(r));
    r.status =
      r.estado !== 'Enviado'
        ? r.estado
        : Number(r.pagas) === r.parcelas.length
          ? 'Pago / Concluído'
          : 'Enviado para Contas a Pagar';
  }
  return require('./documentos').contar(rows, ctx.user, 'despesas');
}
function rotas(route) {
  route('GET', '/api/despesas', { perm: 'financeiro:ver' }, listar);
  route('POST', '/api/despesas', { perm: 'financeiro:criar' }, salvar);
  route('PUT', '/api/despesas/:id', { perm: 'financeiro:editar' }, salvar);
  route('POST', '/api/despesas/:id/enviar', { perm: 'financeiro:criar' }, enviar);
  route('POST', '/api/despesas/:id/reabrir', { perm: 'financeiro:editar' }, reabrir);
  for (const ext of ['pdf', 'xlsx'])
    route('GET', '/api/relatorios/pagar.' + ext, { perm: 'financeiro:ver' }, async (ctx) => {
      const r = await fin.listarContas({ ...ctx.query, tipo: 'Pagar' }, true);
      return require('./relatorio-pagar').gerar(r, ext, ctx.query);
    });
}
module.exports = { rotas };
