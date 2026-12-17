'use strict';
const { q, tx } = require('../db'),
  U = require('../util'),
  { audit } = require('../audit');
const fin = require('./financeiro'),
  crud = require('../crud'),
  { ENTIDADES: E } = require('../entities');
const { can } = require('../perms');
const modalidades = ['Casa 70%', 'Casa 70% com adicionais', 'Casa 100%'];
function modalidade(valor = modalidades[0]) {
  if (!modalidades.includes(valor)) throw U.bad('Escolha uma modalidade de casa válida.');
  return valor;
}
const etapas = [
  ['Agendar terraplanagem', 'jonathan', 'terra'],
  ['Concluir terraplanagem', 'jonathan', 'terra'],
  ['Conferir materiais', 'carlos'],
  ['Organizar entrega', 'carlos'],
  ['Entregar materiais na obra'],
  ['Iniciar montagem'],
  ['Concluir montagem de pilares e placas', 'montador', 'placas'],
  ['Validar ponto de telhado', 'jonathan'],
  ['Entregar madeira'],
  ['Executar carpintaria', null, 'telhado'],
  ['Entregar telhas', null, 'telhado'],
  ['Rejuntar', 'montador'],
  ['Recolher sobras', 'carlos'],
  ['Conferir sobras no almoxarifado'],
  ['Entregar obra e anexar laudo assinado', 'jonathan'],
];
const exigir = (ok, msg) => {
  if (!ok) throw U.bad(msg);
};
function permitir(ctx, ...ps) {
  if (!ps.every((p) => can(ctx.user, p))) throw U.forbidden();
}
const data = (d) => {
  exigir(U.isDate(d) && d <= U.hoje(), 'Informe uma data válida até hoje.');
  return d;
};
const texto = (t) => {
  exigir(typeof t === 'string' && t.trim() && t.length <= 120, 'Preencha os campos com até 120 caracteres.');
  return t.trim();
};
async function funcionario(id) {
  exigir(
    await q.val("SELECT id FROM funcionarios WHERE id=? AND ativo=1 AND status='Ativo'", id || ''),
    'Selecione um funcionário ativo.',
  );
  return id;
}
function dividir(d) {
  const a = Math.round(d.total / 2),
    b = Math.round(d.total / 4);
  return [a, b, d.total - a - b];
}
async function cobrar(ctx, r, d, i, dia) {
  permitir(ctx, 'financeiro:criar');
  const [id] = await fin.criarContas(
    ctx,
    {
      tipo: 'Receber',
      descricao: r.nome + ' · ' + modalidade(d.modalidade) + ' · ' + ['Entrada 50%', 'Montagem 25%', 'Telhado 25%'][i],
      valor: U.fromC(dividir(d)[i]),
      vencimento: dia,
      competencia: dia,
      obraId: r.obra,
      contratoId: r.contrato,
      catId: d.cat,
    },
    { automatico: true, categoriaContratada: i > 0 },
  );
  await q.run('INSERT INTO parcelasCasa (casa,numero,conta) VALUES (?,?,?)', r.id, i, id);
}
async function parcelas(id) {
  return q.all(
    `SELECT p.numero,c.id,c.vencimento,c.valorC,c.valorC-COALESCE((SELECT SUM(l.valorC) FROM liquidacoes l WHERE l.contaId=c.id AND l.estornadaEm IS NULL),0) AS saldo FROM parcelasCasa p JOIN contas c ON c.id=p.conta WHERE p.casa=? ORDER BY p.numero`,
    id,
  );
}
async function registrar(ctx, r, d, b) {
  permitir(ctx, 'obras:criar', 'contratos:criar', 'andamento:criar');
  d.jonathan = await funcionario(b.jonathan);
  d.carlos = await funcionario(b.carlos);
  exigir(d.jonathan !== d.carlos, 'Selecione dois funcionários distintos.');
  const valor = U.fromC(d.total);
  r.obra = await crud.criar(
    E.obras,
    {
      nome: r.nome,
      tipoObra: 'Placas',
      orcamento: valor,
      inicio: b.inicio,
      previsao: b.previsao,
      endereco: b.endereco,
      matricula: b.matricula,
      cno: b.cno,
      cib: b.cib,
      resp: b.resp,
    },
    { ...ctx, casa: true },
  );
  r.contrato = await crud.criar(
    E.contratos,
    { nome: d.contrato, empresa: d.cliente, valor, inicio: d.assinatura, obraId: r.obra, obs: [modalidade(d.modalidade), d.escopo, d.adicionais && 'Adicionais: ' + d.adicionais].filter(Boolean).join('\n') },
    ctx,
  );
  await q.run(
    'UPDATE contas SET obraId=?,contratoId=?,versao=versao+1 WHERE id=(SELECT conta FROM parcelasCasa WHERE casa=? AND numero=0)',
    r.obra,
    r.contrato,
    r.id,
  );
  await require('./plantas').salvar({
    ...ctx,
    params: { id: r.obra },
    body: { rev: 0, seq: 0, p: JSON.parse(r.desenho) },
  });
  for (const [nome, , fase] of etapas)
    await require('./obras').criarPasso(ctx, r.obra, { nome, ini: b.inicio, fim: b.previsao, fase: fase || '' });
  d.historico = [];
}
async function avancar(ctx, r, d, b) {
  permitir(ctx, 'andamento:editar');
  const i = d.historico.length;
  exigir(i === b.indice && etapas[i], 'Etapa desatualizada.');
  exigir(await q.val('SELECT id FROM obras WHERE id=? AND ativo=1 AND pausada=0', r.obra), 'Obra pausada ou arquivada.');
  const contas = await parcelas(r.id);
  exigir(
    contas.length === (i < 6 ? 1 : i < 8 ? 2 : 3) && contas.every((c) => !c.saldo),
    'Recebimento integral pendente no Financeiro.',
  );
  const [, papel] = etapas[i],
    responsavel = await funcionario(papel ? d[papel] : b.func);
  if (i === 0) {
    exigir(U.isDate(b.agenda), 'Informe o agendamento.');
    d.agenda = b.agenda;
  }
  if (i === 5) d.montador = responsavel;

  const dia = data(b.dia);
  exigir(dia >= (d.historico.at(-1)?.dia || d.assinatura), 'Confira a sequência das datas.');
  if (i === 0) exigir(d.agenda >= dia, 'O agendamento deve ser a partir da data de realização.');
  if (i === 5 || i === 7) await cobrar(ctx, r, d, i === 5 ? 1 : 2, dia);
  if (i === 14) {
    exigir(
      b.assinado === true &&
        (await q.val(
          "SELECT id FROM documentos WHERE entidade='obras' AND entidadeId=? AND tipo='Laudo' AND id=? AND (mime='application/pdf' OR mime LIKE 'image/%')",
          r.obra,
          b.laudo || '',
        )),
      'Anexe o laudo assinado.',
    );
    r.laudo = b.laudo;
    const custos = (await require('./obras').metricas([r.obra])).get(r.obra);
    d.custo = { material: custos.custoMaterial, contas: custos.custoContas, total: custos.gasto };
  }
  await q.run(
    "UPDATE passos SET pct=100,status='Concluído',dataConc=?,atualizadoPor=?,atualizadoEm=?,versao=versao+1 WHERE obraId=? AND ordem=?",
    dia,
    ctx.user.id,
    U.nowIso(),
    r.obra,
    i + 1,
  );
  d.historico.push({ dia, responsavel, autor: ctx.user.id, obs: String(b.obs || '').slice(0, 500) });
}
async function alterar(ctx) {
  const r = await q.one('SELECT * FROM casas WHERE id=? FOR UPDATE', ctx.params.id);
  if (!r) throw U.notFound();
  const d = JSON.parse(r.dados),
    b = ctx.body;
  exigir(b.fase === d.fase, 'Atualize a tela para continuar.');
  if (d.fase === 'Contrato' && b.revisar === true) {
    permitir(ctx, 'obras:editar');
    d.fase = 'Orçamento';
    d.anterior = d.total;
    delete d.total;
  } else if (d.fase === 'Orçamento') {
    permitir(ctx, 'obras:editar');
    exigir(b.rev === r.rev && r.desenho && JSON.parse(r.desenho).walls.length, 'Salve a planta com paredes antes de orçar.');
    d.modalidade = modalidade(b.modalidade === undefined ? d.modalidade : b.modalidade);
    if (d.modalidade === modalidades[1]) {
      d.adicionais = String(b.adicionais ?? d.adicionais ?? '').trim();
      exigir(d.adicionais.length <= 500, 'Descreva os adicionais em até 500 caracteres.');
    } else delete d.adicionais;
    d.cliente = texto(b.cliente);
    d.escopo = String(b.escopo || '').trim();
    exigir(d.escopo.length > 0 && d.escopo.length <= 500, 'Informe o escopo em até 500 caracteres.');
    for (const k of ['local', 'prazo', 'notas', 'contato', 'exclusoes']) {
      d[k] = String(b[k] || '').trim();
      exigir(d[k].length <= 500, 'Use até 500 caracteres por campo.');
    }
    d.emissao = U.hoje();
    d.revisao = (d.revisao || 0) + 1;
    d.validade = b.validade || '';
    exigir(!d.validade || (U.isDate(d.validade) && d.validade >= d.emissao), 'Confira a validade da proposta.');
    exigir(!b.itens || (Array.isArray(b.itens) && b.itens.length <= 60), 'Use até 60 itens.');
    d.itens = (b.itens || []).map((item) => {
      exigir(U.isMoney(item.valor) && item.valor > 0, 'Confira os valores dos itens.');
      return { nome: texto(item.nome), valorC: U.toC(item.valor) };
    });
    exigir(U.isMoney(b.valor) && b.valor >= 0.04, 'Valor do orçamento inválido.');
    d.total = U.toC(b.valor);
    exigir(!d.itens.length || d.total === d.itens.reduce((s, a) => s + a.valorC, 0), 'Total diferente dos itens.');
    delete d.anterior;
    d.fase = 'Contrato';
  } else if (d.fase === 'Contrato') {
    permitir(ctx, 'contratos:criar');
    d.contrato = texto(b.contrato);
    d.assinatura = data(b.assinatura);
    d.cat = b.cat;
    await cobrar(ctx, r, d, 0, d.assinatura);
    d.fase = 'Cadastro';
  } else if (d.fase === 'Cadastro') {
    await registrar(ctx, r, d, b);
    d.fase = 'Execução';
  } else await avancar(ctx, r, d, b);
  await q.run(
    'UPDATE casas SET dados=?,obra=?,contrato=?,laudo=?,desenho=CASE WHEN ? THEN NULL ELSE desenho END WHERE id=?',
    JSON.stringify(d),
    r.obra,
    r.contrato,
    r.laudo,
    !!r.obra,
    r.id,
  );
  await audit(ctx, 'editar', 'casas', r.id, b.fase === 'Execução' ? etapas[b.indice][0] : b.fase);
  return { obra: r.obra };
}
async function listar(user) {
  const rows = await q.all('SELECT id,nome,rev,dados,obra,laudo FROM casas ORDER BY nome');
  for (const r of rows) {
    Object.assign(r, JSON.parse(r.dados));
    r.modalidade = modalidade(r.modalidade);
    delete r.dados;
    r.etapas = etapas;
    r.parcelas = await parcelas(r.id);
    if (!can(user, 'financeiro:ver')) r.parcelas = r.parcelas.map((c) => ({ saldo: !!c.saldo }));
  }
  return rows;
}
async function documento(ctx, interno) {
  const r = await q.one('SELECT id,nome,rev,obra,dados,desenho FROM casas WHERE id=?', ctx.params.id);
  if (!r) throw U.notFound('Projeto não encontrado.');
  const d = JSON.parse(r.dados);
  d.modalidade = modalidade(d.modalidade);
  exigir(d.total && (!interno || r.obra), 'Salve a proposta antes de exportar.');
  const empresa = (await q.val("SELECT valor FROM meta WHERE chave='empresaNome'")) || 'Império';
  const p = interno
    ? null
    : JSON.parse(r.desenho || (await q.val('SELECT desenho FROM plantas WHERE obra=? ORDER BY rev LIMIT 1', r.obra)));
  const dados = interno
    ? {
        contas: await parcelas(r.id),
        etapas,
        nomes: new Map((await q.all('SELECT id,nome FROM funcionarios')).map((f) => [f.id, f.nome])),
      }
    : null;
  const body = require('./casas-pdf').gerar({ r, d, p, empresa, valores: dividir(d), interno: dados });
  const nome = (interno ? 'obra' : 'proposta') + '-' + r.id + '-r' + (d.revisao || 1) + '.pdf';
  return {
    __raw: true,
    status: 200,
    body,
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': (ctx.query.baixar === '1' ? 'attachment' : 'inline') + '; filename="' + nome + '"',
      'Cache-Control': 'private, no-store',
    },
  };
}
function rotas(route) {
  route('GET', '/api/casas/:id/proposta.pdf', { perm: 'obras:ver' }, (ctx) => documento(ctx, false));
  route('GET', '/api/casas/:id/relatorio.pdf', { perm: ['obras:ver', 'financeiro:ver', 'andamento:ver'] }, (ctx) =>
    documento(ctx, true),
  );
  route('POST', '/api/casas', { perm: ['obras:ver', 'obras:criar'] }, (ctx) =>
    tx(async () => {
      const id = U.newId('casa'),
        nome = texto(ctx.body.nome), tipo = modalidade(ctx.body.modalidade);
      await q.run('INSERT INTO casas (id,nome,dados) VALUES (?,?,?)', id, nome, JSON.stringify({ fase: 'Orçamento', modalidade: tipo }));
      await audit(ctx, 'criar', 'casas', id, nome + ' · ' + tipo);
      return { id };
    }),
  );
  route('POST', '/api/casas/:id', { perm: 'obras:ver' }, (ctx) => tx(() => alterar(ctx)));
}
module.exports = { rotas, listar, modalidades };
