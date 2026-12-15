/* Tela de Módulos: a porta de entrada do sistema. Agrupa as telas que a pessoa pode usar, com uma linha de descrição de cada uma.
   A lista é a MESMA da barra lateral (APP.NAV filtrado pelas permissões do perfil): nada aparece aqui que o servidor negaria. */
(function () {
'use strict';
const { esc, header } = APP;
const TRUCK = '<svg class="road-truck" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18H9"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/></svg>';
const ARROW = '<svg class="mod-go" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';

/* Descrição de cada tela (uma linha) e o agrupamento — só apresentação. Tela que não estiver aqui cai em "Outros": nunca some. */
const DESC = {
  dashboard: 'Indicadores de obras, vendas, estoque e finanças, com filtros, comparação de períodos e insights.',
  obras: 'Obras em tabela, orçamento e custo e, dentro de cada obra, o andamento: passos, avanço, materiais e equipe.',
  empreendimentos: 'Condomínios e loteamentos, unidades, tabela de preços e situação de venda.',
  vendas: 'Clientes, reservas, vendas de unidades e parcelas a receber.',
  estoque: 'Materiais, entradas, saídas, ajustes, custo médio e estoque mínimo.',
  compras: 'Pedidos de compra, recebimento no estoque e contas a pagar geradas.',
  orcamentos: 'Compare fornecedores: escolha os materiais, lance preços e frete e veja quem compensa mais, com PDF.',
  contratos: 'Contratos de empreitada e fornecimento, medições e retenções.',
  contas: 'Títulos a pagar e a receber, baixas, estornos e vencimentos.',
  financeiro: 'Fluxo de caixa, saldos por conta bancária e previsão dos próximos meses.',
  fiscal: 'Emissão de NF-e de material e NFS-e de serviço pelo ID Fiscal, com cancelamento e XML.',
  folha: 'Folha mensal por obra: gerar, ajustar, fechar e lançar no financeiro.',
  funcionarios: 'Equipe, cargos, salários, vínculo com obra e histórico de alocação.',
  fornecedores: 'Cadastro de fornecedores, prazos e histórico de compras.',
  tarefas: 'Pendências por obra, prioridade e prazo.',
  diario: 'Registro diário da obra: clima, equipe, serviços e ocorrências.',
  documentos: 'Alvarás, projetos, contratos e laudos anexados, com controle de validade.',
  admin: 'Usuários, perfis de acesso, auditoria, configurações e backup.',
};
const GRUPOS = [
  ['Obras e operação', ['obras', 'estoque', 'orcamentos', 'compras', 'contratos', 'diario', 'tarefas']],
  ['Comercial', ['empreendimentos', 'vendas']],
  ['Financeiro e fiscal', ['financeiro', 'contas', 'fiscal', 'folha']],
  ['Pessoas e cadastros', ['funcionarios', 'fornecedores', 'documentos']],
  ['Gestão', ['dashboard', 'admin']],
];

/** Contadores que já aparecem na barra lateral (estoque abaixo do mínimo, contas vencidas, tarefas abertas). */
function contadores() {
  const S = APP.S || {}, al = APP.alertas || [];
  return {
    estoque: ((S.materiais || []).filter(APP.low).length),
    contas: al.filter(a => a.mod === 'financeiro' && /vencida/.test(a.t)).length,
    tarefas: (S.tarefas || []).filter(t => t.status !== 'Resolvida').length,
  };
}
const TIPS = { estoque: 'abaixo do mínimo', contas: 'vencidas', tarefas: 'abertas' };

APP.pages.modulos = () => {
  const nav = APP.NAV.filter(APP.navVisivel).filter(n => n[0] !== 'modulos'), cont = contadores();
  const porId = new Map(nav.map(n => [n[0], n])), usados = new Set();
  const grupos = GRUPOS.map(([titulo, ids]) => [titulo, ids.filter(i => porId.has(i)).map(i => { usados.add(i); return porId.get(i); })]);
  const outros = nav.filter(n => !usados.has(n[0])); if (outros.length) grupos.push(['Outros', outros]);
  const primeiro = String((APP.ME && APP.ME.nome) || '').trim().split(/\s+/)[0];
  const card = ([k, ic, nome]) => `<li><a class="mod-tile" href="#/${k}" title="${esc(DESC[k] || nome)}"><span class="mod-ic" aria-hidden="true">${ic}</span><span class="mod-tx"><span class="mod-nm"><b>${esc(nome)}</b>${cont[k] ? `<em title="${cont[k]} ${TIPS[k]}">${cont[k]}</em>` : ''}</span><span class="mod-ds">${esc(DESC[k] || '')}</span></span>${ARROW}</a></li>`;
  const sec = ([titulo, itens]) => `<section class="mod-grp" aria-labelledby="g-${esc(titulo)}"><div class="mod-gt"><h2 id="g-${esc(titulo)}">${esc(titulo)}</h2><span class="road-line" aria-hidden="true">${TRUCK}</span><span class="mod-n">${itens.length}</span></div><ul class="mod-grid stagger">${itens.map(card).join('')}</ul></section>`;
  const corpo = grupos.filter(g => g[1].length).map(sec).join('');
  return `<div class="mod-page"><div class="mod-hd">${header(primeiro ? 'Olá, ' + esc(primeiro) : 'Olá', 'Escolha o módulo em que você quer trabalhar.')}</div>${corpo || '<div class="card empty">Nenhum módulo liberado para o seu perfil. Fale com um administrador.</div>'}</div>`;
};
})();
