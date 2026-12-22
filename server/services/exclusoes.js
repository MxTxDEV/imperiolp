'use strict';
const { createHash } = require('crypto');
const { q, tx } = require('../db');
const { audit } = require('../audit');
const U = require('../util');
const { ENTIDADES } = require('../entities');
const docs = require('./documentos');

// Somente identificadores deste catálogo entram no SQL. A ordem é dos pais para os filhos.
const tipos = {
  empreendimentos: [], clientes: [], fornecedores: [], materiais: [], funcionarios: [],
  imoveis: [], socios: [], categoriasFin: [], bancos: [], destinos: [], veiculos: [], contratosImob: [],
  users: ['Usuários', 'email'],
  modelos: ['Modelos de planta', 'nome'],
  unidades: [null, null, { empId: 'empreendimentos' }],
  obras: [null, null, { empId: 'empreendimentos' }],
  casas: ['Casas', 'nome', { obra: 'obras' }],
  passos: ['Passos', 'nome', { obraId: 'obras' }],
  tarefas: [null, null, { obraId: 'obras', passoId: 'passos' }],
  diario: [null, null, { obraId: 'obras' }],
  contratos: [null, null, { obraId: 'obras', fornId: 'fornecedores' }],
  medicoes: ['Medições', 'numero', { contratoId: 'contratos' }],
  orcamentos: ['Orçamentos', 'titulo', { obraId: 'obras' }],
  pedidos: ['Pedidos', 'numero', { obraId: 'obras', fornId: 'fornecedores' }],
  vendas: ['Vendas de imóveis', 'data', { unidadeId: 'unidades', clienteId: 'clientes' }],
  vendasMat: ['Vendas de material', 'numero', { clienteId: 'clientes' }],
  folhas: ['Folhas de pagamento', 'competencia'],
  folhaItens: ['Itens de folha', null, { obraId: 'obras', funcId: 'funcionarios', folhaId: 'folhas' }],
  movimentacoes: ['Movimentos de estoque', 'data', { obraId: 'obras', passoId: 'passos', pedidoId: 'pedidos', vendaMatId: 'vendasMat', matId: 'materiais', fornId: 'fornecedores' }],
  despesas: ['Lançamentos de despesas', 'id'],
  contas: ['Contas a pagar e receber', 'descricao', { despesaId:'despesas', obraId: 'obras', passoId: 'passos', contratoId: 'contratos', medicaoId: 'medicoes',
    pedidoId: 'pedidos', vendaId: 'vendas', folhaId: 'folhas', empId: 'empreendimentos', clienteId: 'clientes', fornId: 'fornecedores', catId: 'categoriasFin' }],
  liquidacoes: ['Baixas financeiras', 'data', { contaId: 'contas', bancoId: 'bancos' }],
  documentos: ['Documentos', 'nome'],
};
const rotulo = t => tipos[t][0] || ENTIDADES[t].plural;
const titulo = t => tipos[t][1] || ENTIDADES[t]?.titulo;
function validar(t) {
  if (!Object.hasOwn(tipos, t) || !titulo(t)) throw U.notFound();
}
async function listar({ query }) {
  const t = query.tipo || 'casas';
  validar(t);
  const campo = t==='despesas' ? "COALESCE(NULLIF(dados::jsonb->>'descricao',''),id)" : titulo(t);
  const itens = await q.all(`SELECT id, ${campo} AS nome FROM ${t}
    WHERE strpos(lower(${campo}::text || ' ' || id),lower(?))>0 ORDER BY ${campo},id LIMIT 100`, String(query.q || '').slice(0,150));
  return { tipos: Object.keys(tipos).filter(titulo).map(k => [k,rotulo(k)]), itens };
}

async function planejar(t, id, operador) {
  validar(t);
  const raiz = await q.one(`SELECT * FROM ${t} WHERE id=? FOR UPDATE`,id);
  if (!raiz) throw U.notFound();
  if (t === 'users' && id === operador) throw U.conflict('Você não pode excluir seu próprio acesso.');
  if ((t === 'bancos' && id === 'banco_caixa') ||
      (t === 'categoriasFin' && (raiz.interna || ['cat_estoque','cat_folha','cat_venda','cat_empreit','cat_vendamat'].includes(id))))
    throw U.conflict('Este cadastro é usado pelos lançamentos automáticos do sistema.');
  if (t === 'categoriasFin' && await q.val('SELECT 1 FROM categoriasFin WHERE principalId=?',id))
    throw U.conflict('Mova ou exclua as subcategorias primeiro.');
  if (t === 'passos' && await q.val('SELECT 1 FROM casas WHERE obra=?',raiz.obraId))
    throw U.conflict('Passo obrigatório de Casas. Exclua a casa pelo painel do projeto.');
  if (t === 'funcionarios' && await q.val("SELECT 1 FROM casas WHERE dados::jsonb->>'jonathan'=? OR dados::jsonb->>'carlos'=? OR dados::jsonb->>'montador'=?",id,id,id))
    throw U.conflict('Este funcionário é responsável por uma casa. Confira o projeto em Casas antes de remover o cadastro.');
  if (t === 'funcionarios' && await q.val("SELECT 1 FROM folhaItens i JOIN folhas f ON i.folhaId=f.id WHERE i.funcId=? AND f.status='Fechada'",id))
    throw U.conflict('Reabra a folha antes de excluir o funcionário para recalcular as contas compartilhadas.');
  if (t === 'movimentacoes' && (raiz.pedidoId || raiz.vendaMatId || raiz.estornoDe))
    throw U.conflict('Exclua o pedido, a venda ou o movimento original para remover o conjunto.');
  if(t==='contas' && raiz.despesaId) throw U.conflict('Exclua o lançamento de despesas para remover todas as parcelas juntas.');
  const ids = {}, resumo = [], operacoes = [];
  const hash = createHash('sha256').update(JSON.stringify([t,id,raiz]));
  let arquivos = [], financeiro = { pagar: 0, receber: 0, baixas: 0 };
  // Uma casa pode já ter uma entrada paga sem ter uma obra criada.
  for (const [tab, [, , pais]] of Object.entries(tipos)) {
    const cond = [], args = [];
    const incluir = (sql, valor) => { cond.push(sql); args.push(valor); };
    if (t === tab) incluir('id=?',id);
    if (tab === 'obras' && t === 'casas' && raiz.obra) incluir('id=?',raiz.obra);
    for (const [campo,pai] of Object.entries(pais || {}))
      if (ids[pai]) incluir(campo+'=ANY(?::text[])',ids[pai]);
    if (tab === 'pedidos' && ids.materiais) incluir('id IN (SELECT pedidoId FROM pedidoItens WHERE matId=ANY(?::text[]))',ids.materiais);
    if (tab === 'vendasMat' && ids.materiais) incluir('id IN (SELECT vendaId FROM vendaMatItens WHERE matId=ANY(?::text[]))',ids.materiais);
    if (tab === 'orcamentos') {
      if (ids.materiais) incluir('id IN (SELECT orcId FROM orcamentoItens WHERE matId=ANY(?::text[]))',ids.materiais);
      if (ids.fornecedores) incluir('id IN (SELECT orcId FROM orcamentoForns WHERE fornId=ANY(?::text[]))',ids.fornecedores);
    }
    // O estorno de um recebimento não repete o pedidoId do movimento original.
    if (tab === 'movimentacoes' && cond.length) {
      const originais = await q.all('SELECT id FROM movimentacoes WHERE '+cond.join(' OR '),...args);
      incluir('estornoDe=ANY(?::text[])',originais.map(r=>r.id));
    }
    if (tab === 'despesas') {
      for (const [k,pai] of [['obraId','obras'],['fornId','fornecedores'],['catId','categoriasFin']])
        if(ids[pai]) incluir(`(dados::jsonb->>'${k}')=ANY(?::text[])`,ids[pai]);
    }
    if (tab === 'contas') {
      if (ids.casas) incluir('id IN (SELECT conta FROM parcelasCasa WHERE casa=ANY(?::text[]))',ids.casas);
      if (ids.vendasMat) incluir("split_part(origemChave,':',1)='vmat' AND split_part(origemChave,':',2)=ANY(?::text[])",ids.vendasMat);
      if (ids.movimentacoes) incluir("split_part(origemChave,'#',1) IN (SELECT 'rec:' || recId FROM movimentacoes WHERE id=ANY(?::text[]) AND recId IS NOT NULL)",ids.movimentacoes);
    }
    if (tab === 'documentos') for (const ent of docs.ENTIDADES_OK)
      if (ids[ent]) incluir(`entidade='${ent}' AND entidadeId=ANY(?::text[])`,ids[ent]);
    if (!cond.length) continue;
    const extra = tab === 'documentos' ? ',arquivo' : tab === 'contas' ? ',tipo,valorC' : tab === 'liquidacoes' ? ',caixaC,estornadaEm' : '';
    const rows = await q.all(`SELECT id,xmin::text AS versao_linha${extra} FROM ${tab} WHERE ${cond.join(' OR ')} ORDER BY id FOR UPDATE`, ...args);
    if (!rows.length) continue;
    hash.update(JSON.stringify([tab,rows]));
    ids[tab] = rows.map(r => r.id);
    resumo.push([rotulo(tab),rows.length]);
    if (tab === 'documentos') arquivos = rows.map(r => r.arquivo);
    if (tab === 'contas') for (const r of rows) financeiro[r.tipo === 'Pagar' ? 'pagar' : 'receber'] += r.valorC;
    if (tab === 'liquidacoes') for (const r of rows) if (!r.estornadaEm) financeiro.baixas += r.caixaC;
  }
  // Nunca promover a exclusão de um filho à exclusão silenciosa da casa inteira.
  for (const [tab,col,origem] of [['contas','conta','parcelasCasa'],['contratos','contrato','casas'],['documentos','laudo','casas']]) {
    if (ids[tab] && await q.val(`SELECT 1 FROM ${origem} WHERE ${col}=ANY(?::text[]) AND NOT (${origem==='casas'?'id':'casa'}=ANY(?::text[])) LIMIT 1`,ids[tab],ids.casas || []))
      throw U.conflict('Este registro faz parte de uma casa. Exclua o projeto em Casas para remover o conjunto.');
  }
  async function vinculo(tab,campo,pai,nome,acao='DELETE FROM '+tab) {
    if (!ids[pai]) return;
    const where = ` WHERE ${campo}=ANY(?::text[])`;
    const versoes = await q.all('SELECT xmin::text AS v FROM '+tab+where+' ORDER BY v',ids[pai]);
    const n = versoes.length;
    hash.update(JSON.stringify([tab,versoes]));
    if (!n) return;
    resumo.push([nome,n]);
    operacoes.push(() => q.run(acao+where,ids[pai]));
  }
  await vinculo('formasPagamento','bancoId','bancos','Formas de pagamento');
  await vinculo('contas','bancoPrevistoId','bancos','Títulos que perdem a conta prevista','UPDATE contas SET bancoPrevistoId=NULL,versao=versao+1');
  await vinculo('contas','destinoId','destinos','Contas que ficam sem destinação','UPDATE contas SET destinoId=NULL,versao=versao+1');
  await vinculo('despesas',"(dados::jsonb->>'destinoId')",'destinos','Lançamentos de despesas que ficam sem destinação',"UPDATE despesas SET dados=(dados::jsonb || '{\"destinoId\":\"\"}')::text,versao=versao+1");
  await vinculo('tarefas','respId','users','Tarefas a desvincular','UPDATE tarefas SET respId=NULL,versao=versao+1');
  await vinculo('parcelasCasa','casa','casas','Parcelas da casa');
  await vinculo('execucoes','obra','obras','Registros de execução');
  await vinculo('plantas','obra','obras','Revisões de planta');
  await vinculo('basesplanta','obra','obras','Imagens de referência');
  await vinculo('alocacoes','obraId','obras','Alocações na obra');
  await vinculo('alocacoes','funcId','funcionarios','Alocações do funcionário');
  await vinculo('funcionarios','obraId','obras','Funcionários a desvincular','UPDATE funcionarios SET obraId=NULL,versao=versao+1');
  await vinculo('veiculos','obraId','obras','Veículos a desvincular da obra','UPDATE veiculos SET obraId=NULL,versao=versao+1');
  await vinculo('veiculos','motoristaId','funcionarios','Veículos a desvincular do motorista','UPDATE veiculos SET motoristaId=NULL,versao=versao+1');
  await vinculo('materiais','fornId','fornecedores','Materiais a desvincular','UPDATE materiais SET fornId=NULL,versao=versao+1');
  await vinculo('passoMateriais','matId','materiais','Materiais de passos');
  await vinculo('fotos_imoveis','imovel','imoveis','Fotos do imóvel');
  await vinculo('imoveis_socios','socio','socios','Participações societárias');
  const chave = hash.update(JSON.stringify(resumo)).digest('hex');
  return { ids, operacoes, arquivos, previa: { nome: t==='despesas' ? JSON.parse(raiz.dados).descricao || id : raiz[titulo(t)], resumo, financeiro, chave } };
}

async function ajustarEstoque(ids) {
  if (!ids.movimentacoes) return;
  const saldos = await q.all(`SELECT matId,SUM(sinal*qtd) AS qtd,SUM(sinal*qtd*custoUnitC) AS custo
    FROM movimentacoes WHERE id=ANY(?::text[]) GROUP BY matId`,ids.movimentacoes);
  for (const r of saldos) {
    if (ids.materiais?.includes(r.matId)) continue;
    const m = await q.one('SELECT * FROM materiais WHERE id=? FOR UPDATE',r.matId);
    const qtd = U.round3(m.estoque-r.qtd);
    if (qtd < 0) throw U.conflict('A exclusão deixaria o estoque de '+m.nome+' negativo. Confira o consumo em outras operações.');
    const custo = qtd ? Math.max(0,Math.round((m.estoque*m.custoMedioC-r.custo)/qtd)) : 0;
    await q.run('UPDATE materiais SET estoque=?,custoMedioC=?,versao=versao+1,atualizadoEm=? WHERE id=?',qtd,custo,U.nowIso(),m.id);
  }
}

async function executar(ctx) {
  const { tipo, id } = ctx.params;
  const { arquivos, plantas } = await tx(async () => {
    const { ids, operacoes, arquivos, previa } = await planejar(tipo,id,ctx.user.id);
    if (ctx.body.confirmacao !== 'EXCLUIR' || ctx.body.chave !== previa.chave)
      throw U.conflict('Confira novamente os vínculos e confirme a exclusão.');
    await ajustarEstoque(ids);
    const passo = tipo === 'passos' ? await q.one('SELECT obraId,ordem FROM passos WHERE id=?',id) : null;
    if (ids.vendas) await q.run("UPDATE unidades SET status='Disponível',clienteId=NULL,versao=versao+1 WHERE id IN (SELECT unidadeId FROM vendas WHERE id=ANY(?::text[]) AND status='Ativa')",ids.vendas);
    if (ids.clientes) await q.run("UPDATE unidades SET clienteId=NULL,reservaAte=NULL,status=CASE WHEN status='Reservada' THEN 'Disponível' ELSE status END,versao=versao+1 WHERE clienteId=ANY(?::text[])",ids.clientes);
    if (ids.socios) await q.run('UPDATE imoveis SET participacaoEmpresa=NULL,versao=versao+1 WHERE id IN (SELECT imovel FROM imoveis_socios WHERE socio=?) AND NOT EXISTS (SELECT 1 FROM imoveis_socios s WHERE s.imovel=imoveis.id AND s.socio<>?)',id,id);
    for (const op of operacoes) await op();
    // A casa referencia o contrato e o laudo, portanto sai antes de ambos.
    if (ids.casas) await q.run('DELETE FROM casas WHERE id=ANY(?::text[])',ids.casas);
    for (const tab of Object.keys(ids).reverse()) if (tab !== 'casas')
      await q.run(`DELETE FROM ${tab} WHERE id=ANY(?::text[])`,ids[tab]);
    if (passo) await q.run('UPDATE passos SET ordem=ordem-1 WHERE obraId=? AND ordem>?',passo.obraId,passo.ordem);
    await audit(ctx,'excluir',tipo,id,'Exclusão definitiva de '+previa.nome,previa.resumo);
    return { arquivos, plantas:[...(ids.casas || []),...(ids.obras || [])] };
  });
  // Só remover os arquivos após a confirmação da transação.
  const pendentes = arquivos.filter(a => !docs.removerArquivo(a)).length;
  return { ok:true, pendentes, plantas };
}
function rotas(route) {
  const admin = { perm:'*' };
  route('GET','/api/exclusoes',admin,listar);
  route('GET','/api/exclusoes/:tipo/:id',admin,ctx => tx(async () => (await planejar(ctx.params.tipo,ctx.params.id,ctx.user.id)).previa));
  route('POST','/api/exclusoes/:tipo/:id',admin,executar);
}
module.exports = { rotas };
