'use strict';
const { q, tx } = require('../../db');
const { can } = require('../../perms');
const { audit } = require('../../audit');
const U = require('../../util');
const fin = require('../financeiro');
const estoque = require('../estoque');
const { extrair } = require('./xml');

const pago = '(SELECT COALESCE(SUM(l.valorC),0) FROM liquidacoes l WHERE l.contaId=c.id AND l.estornadaEm IS NULL)';
const indicadores = `SELECT r.*,
  EXISTS(SELECT 1 FROM movimentacoes m WHERE m.notaEntrada=r.id AND m.tipo='Entrada' AND m.estornada=0) AS entrada,
  EXISTS(SELECT 1 FROM movimentacoes m WHERE m.notaEntrada=r.id AND m.tipo='Devolução' AND m.estornada=0) AS devolvida,
  (SELECT COUNT(*) FROM contas c WHERE c.notaEntrada=r.id AND c.status='Aberta') AS titulos,
  (SELECT COALESCE(SUM(${pago}),0) FROM contas c WHERE c.notaEntrada=r.id AND c.status='Aberta') AS pago
  FROM fiscalRecebidas r`;
function status(d, user) {
  const contas = Number(d.titulos) > 0,
    servico = d.tipo === 'NFSE';
  const ok = !d.resumo && d.situacao === 'Recebida' && d.ambiente === 'PRODUCAO';
  const completa = ok && contas && (servico || d.entrada);
  const pagamento = !contas
    ? ok
      ? 'Em aberto'
      : '—'
    : Number(d.pago) >= d.valorC
      ? 'Pago'
      : Number(d.pago) > 0
        ? 'Parcialmente pago'
        : 'Em aberto';
  delete d.pago;
  delete d.titulos;
  return {
    ...d,
    contas,
    pagamento: can(user, 'financeiro:ver') ? pagamento : 'Restrito',
    estoque: servico ? 'Não se aplica' : d.entrada ? 'Lançado' : 'Não lançado',
    processamento: completa ? 'Completa' : 'Pendente de processamento',
    ok,
  };
}
async function detalhes(id, user) {
  const d = await q.one('SELECT * FROM (' + indicadores + ') n WHERE id=?', id);
  if (!d) throw U.notFound('Nota não encontrada.');
  const dados = extrair(d);
  delete d.xml;
  const contas = can(user, 'financeiro:ver')
    ? await q.all(
        `SELECT c.id,parcela,vencimento,valorC,${pago} AS pagoC FROM contas c
    WHERE notaEntrada=? AND status='Aberta' ORDER BY parcela`,
        id,
      )
    : [];
  const movs = can(user, 'estoque:ver')
    ? await q.all(
        `SELECT m.id,m.data,m.itemNota,m.matId,m.tipo,m.qtd,m.custoUnitC,m.motivo,m.estornada,m.loteDevolucao,a.nome,a.unidade
    FROM movimentacoes m JOIN materiais a ON a.id=m.matId WHERE m.notaEntrada=? ORDER BY m.criadoEm,m.itemNota`,
        id,
      )
    : [];
  for (const p of dados.produtos) {
    const devolvido = movs
      .filter((x) => x.itemNota === p.item && x.tipo === 'Devolução' && !x.estornada)
      .reduce((s, x) => s + x.qtd, 0);
    p.disponivel = U.round3(p.qtd - devolvido);
  }
  const categoriaPadraoId = can(user, 'financeiro:ver')
    ? await require('../fornecedores').categoriaPadrao(await fornecedor(d))
    : null;
  return { ...status(d, user), ...dados, categoriaPadraoId, lancamentos: contas, movs };
}
function validar(d) {
  if (!d.ok || d.bloqueada) throw U.conflict('É necessário um XML completo e válido de produção, sem cancelamento.');
}
async function fornecedor(d) {
  return d.documento ? await q.val('SELECT id FROM fornecedores WHERE ativo=1 AND documento=?', U.onlyDigits(d.documento)) : null;
}
async function criar(ctx, d, b) {
  validar(d);
  if (d.contas) throw U.conflict('Contas já lançadas para esta nota.');
  const parcelas = d.parcelas.length ? d.parcelas : [{ valorC: d.valorC, vencimento: b.vencimento }];
  if (parcelas.some((p) => !U.isDate(p.vencimento) || !(p.valorC > 0)) || parcelas.length > 120)
    throw U.bad('Confira os vencimentos e valores das parcelas.');
  if (parcelas.reduce((s, p) => s + p.valorC, 0) !== d.valorC)
    throw U.conflict('As duplicatas não somam o total da nota. Confira descontos, retenções e adiantamentos antes de lançar.');
  const fornId = await fornecedor(d),
    lote = U.newId('nf');
  for (const [i, p] of parcelas.entries()) {
    const [id] = await fin.criarContas(ctx, {
      tipo: 'Pagar',
      descricao:
        (d.tipo === 'NFE' ? 'NF-e ' : 'NFS-e ') +
        d.numero.slice(0, 35) +
        ' · ' +
        d.fornecedor.slice(0, 120) +
        ' (' +
        (i + 1) +
        '/' +
        parcelas.length +
        ')',
      valor: U.fromC(p.valorC),
      competencia: d.emissao,
      vencimento: p.vencimento,
      fornId,
      doc: d.chave,
      catId: b.catId || d.categoriaPadraoId || (d.tipo === 'NFE' ? 'cat_estoque' : 'cat_outrasdsp'),
      destinoId: b.destinoId,
      origemChave: lote + '#' + (i + 1),
    });
    await q.run('UPDATE contas SET notaEntrada=?,parcela=?,parcelas=? WHERE id=?', d.id, i + 1, parcelas.length, id);
  }
  return parcelas.length;
}
async function entrada(ctx, d, b) {
  validar(d);
  if (d.entrada) throw U.conflict('Entrada já registrada.');
  if (!d.produtos.length || !Array.isArray(b.materiais) || b.materiais.length !== d.produtos.length)
    throw U.bad('Vincule todos os produtos do XML aos materiais cadastrados.');
  const fornId = await fornecedor(d);
  for (const [i, p] of d.produtos.entries()) {
    if (!b.materiais[i] || !(p.qtd > 0) || p.qtd !== U.round3(p.qtd) || p.totalC == null || p.totalC < 0)
      throw U.bad('Revise material, valor e quantidade (até três casas decimais) do item ' + p.item + '.');
    const { id } = await estoque.entrada(
      ctx,
      {
        matId: b.materiais[i],
        qtd: p.qtd,
        precoUnit: U.fromC(Math.round(p.totalC / p.qtd)),
        fornId,
        doc: d.chave,
        motivo: ('NF-e ' + d.numero + ' · ' + p.nome).slice(0, 190),
      },
      true,
    );
    await q.run('UPDATE movimentacoes SET notaEntrada=?,itemNota=? WHERE id=?', d.id, p.item, id);
  }
}
async function devolver(ctx, d, b, motivo) {
  validar(d);
  if (!d.entrada || !Array.isArray(b.quantidades) || b.quantidades.length !== d.produtos.length)
    throw U.conflict('Confira os itens da entrada.');
  const lote = U.newId('dev');
  let total = 0;
  for (const [i, p] of d.produtos.entries()) {
    const qtd = b.quantidades[i];
    if (qtd === 0) continue;
    if (typeof qtd !== 'number' || !(qtd > 0) || qtd !== U.round3(qtd) || qtd > p.disponivel)
      throw U.bad('Quantidade inválida para devolução do item ' + p.item + '.');
    const origem = d.movs.find((x) => x.itemNota === p.item && x.tipo === 'Entrada' && !x.estornada);
    if (!origem) throw U.conflict('Entrada não encontrada.');
    const mat = await q.one('SELECT * FROM materiais WHERE id=?', origem.matId);
    const id = await estoque.gravar(ctx, mat, {
      data: U.hoje(),
      tipo: 'Devolução',
      sinal: -1,
      qtd,
      custoUnitC: origem.custoUnitC,
      doc: d.chave,
      motivo,
      fornId: await fornecedor(d),
    });
    await q.run('UPDATE movimentacoes SET notaEntrada=?,itemNota=?,loteDevolucao=? WHERE id=?', d.id, p.item, lote, id);
    total += qtd;
  }
  if (!total) throw U.bad('Informe a quantidade a devolver.');
  return lote;
}
async function processar(ctx, acao) {
  return tx(async () => {
    const d = await detalhes(ctx.params.id, ctx.user),
      b = ctx.body,
      motivo = String(b.motivo || '')
        .trim()
        .slice(0, 300);
    if (
      b.importada !== d.importada ||
      b.revisao !== d.revisao ||
      !(await q.run('UPDATE fiscalRecebidas SET revisao=revisao+1 WHERE id=? AND revisao=?', d.id, d.revisao)).changes
    )
      throw U.conflict('A nota mudou. Reabra a nota para conferir.');
    if (!['contas', 'entrada'].includes(acao) && motivo.length < 3) throw U.bad('Informe o motivo.');
    let lote;
    if (acao === 'contas') await criar(ctx, d, b);
    if (acao === 'entrada') await entrada(ctx, d, b);
    if (acao === 'devolver') lote = await devolver(ctx, d, b, motivo);
    if (acao === 'estornar-contas') {
      if (!d.lancamentos.length) throw U.conflict('Não há contas a estornar.');
      for (const c of d.lancamentos) await fin.cancelarConta(ctx, c.id, motivo, false, true);
    }
    if (acao === 'estornar-entrada' || acao === 'estornar-devolucao') {
      if (acao === 'estornar-entrada' && d.devolvida) throw U.conflict('Estorne primeiro as devoluções desta nota.');
      const movs = d.movs.filter(
        (m) =>
          !m.estornada &&
          (acao === 'estornar-entrada' ? m.tipo === 'Entrada' : m.tipo === 'Devolução' && m.loteDevolucao === b.lote),
      );
      if (!movs.length) throw U.conflict('Não há movimentações a estornar.');
      for (const m of movs.reverse()) await estoque.estornar(ctx, m.id, motivo, { fiscal: true });
    }
    await audit(ctx, acao, 'fiscalRecebidas', d.id, [d.numero, lote, motivo].filter(Boolean).join(' · '));
    return { ok: true, lote };
  });
}
const autoriza = (user) => ['fiscal:ver', 'fiscal:importar', 'financeiro:criar', 'financeiro:ver'].every((k) => can(user, k));
// Uma inconsistência financeira não pode interromper a fila de NSUs.
async function automaticas(ctx, c, d, origem) {
  if (d.resumo || d.tipo !== 'NFE' || d.situacao !== 'Recebida') return 0;
  const manual = origem === 'XML';
  if (manual && ctx.query.auto !== '1') return 0;
  if (!manual && !c.autorContas) return 0;
  const user = manual
    ? ctx.user
    : await require('../../auth').carregarUsuario(await q.one('SELECT * FROM users WHERE id=? AND ativo=1', c.autorContas));
  if (!autoriza(user)) return 0;
  const id = await q.val(
    "SELECT id FROM fiscalRecebidas WHERE cnpj=? AND ambiente=? AND tipo='NFE' AND chave=?",
    c.cnpj,
    c.ambiente,
    d.chave,
  );
  try {
    return await tx(async () => {
      const n = await detalhes(id, user);
      if (!n.parcelas.length || n.contas || n.operacao === '0' || (n.finalidade && n.finalidade !== '1')) return 0;
      if (await q.val('SELECT 1 FROM contas WHERE notaEntrada=? LIMIT 1', id)) return 0;
      const qtd = await criar({ user }, n, {});
      await q.run('UPDATE fiscalRecebidas SET revisao=revisao+1 WHERE id=?', id);
      await audit({ user }, 'automatico', 'fiscalRecebidas', id, qtd + ' parcelas pelo XML');
      return qtd;
    });
  } catch (e) {
    if (!(e instanceof U.HttpError)) throw e;
    await audit({ user }, 'pendente', 'fiscalRecebidas', id, e.message);
    return 0;
  }
}
function rotas(route, base) {
  route('GET', base + '/:id/devolucao/:lote', { perm: ['fiscal:ver', 'estoque:ver'] }, async (ctx) =>
    require('./devolucao').comprovante(await detalhes(ctx.params.id, ctx.user), ctx.params.lote),
  );
  route('GET', base + '/:id/detalhes', { perm: 'fiscal:ver' }, (ctx) => detalhes(ctx.params.id, ctx.user));
  route(
    'PUT',
    base + '/contas-auto',
    { perm: ['fiscal:config', 'fiscal:importar', 'financeiro:criar', 'financeiro:ver'] },
    (ctx) =>
      tx(async () => {
        const { ativo, cnpj } = ctx.body;
        if (
          typeof ativo !== 'boolean' ||
          !(await q.run("UPDATE fiscalA1 SET autorContas=? WHERE id='principal' AND cnpj=?", ativo ? ctx.user.id : null, cnpj))
            .changes
        )
          throw U.bad('Confira a configuração do certificado.');
        await audit(
          ctx,
          'configurar',
          'fiscalA1',
          null,
          'Contas automáticas ' + (ativo ? 'ativadas' : 'desativadas') + ' · ' + cnpj,
        );
        return { ok: true };
      }),
  );
  for (const [acao, perm] of Object.entries({
    contas: 'financeiro:criar',
    'estornar-contas': 'financeiro:estornar',
    entrada: 'estoque:criar',
    'estornar-entrada': 'estoque:estornar',
    devolver: 'estoque:editar',
    'estornar-devolucao': 'estoque:estornar',
  })) {
    route('POST', base + '/:id/' + acao, { perm: ['fiscal:ver', perm.split(':')[0] + ':ver', perm] }, (ctx) =>
      processar(ctx, acao),
    );
  }
}
module.exports = { rotas, indicadores, status, automaticas, autoriza };
