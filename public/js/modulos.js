/* Tela de Módulos: a porta de entrada do sistema. Agrupa as telas que a pessoa pode usar, com uma linha de descrição de cada uma.
   A navegação usa APP.NAV filtrado pelas permissões do perfil. */
(function () {
'use strict';
const { esc, header } = APP;
const TRUCK = '<svg class="road-truck" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18H9"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/></svg>';
/* Um desenho por grupo, no mesmo traço fino do caminhão (só stroke, sem cor, ~16 px). O movimento é só transform (CSS). */
const SV = (cls, vb, w, h, corpo) => `<svg class="${cls}" viewBox="${vb}" width="${w}" height="${h}" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${corpo}</svg>`;
const ROAD = {
  // obra em andamento: guindaste desce o bloco e o prédio sobe andar por andar (o caminhão continua passando)
  'Obras e operação': TRUCK + SV('road-fix road-obra', '0 0 30 22', 22, 16, '<path d="M5 22V3M2 3h22M5 7l4-4M2 3v2.5h2.5"/><line class="ob-cabo" x1="19" y1="3" x2="19" y2="7"/><rect class="ob-bloco" x="17.5" y="7" width="3" height="2" rx=".3"/><rect class="ob-a1" x="15" y="18" width="8" height="4" rx=".3"/><rect class="ob-a2" x="15" y="14" width="8" height="4" rx=".3"/><rect class="ob-a3" x="15" y="10" width="8" height="4" rx=".3"/>'),
  // comercial: casa à venda com a placa balançando
  'Comercial': SV('road-fix road-casa', '0 0 30 22', 22, 16, '<path d="M2 13l7-6 7 6M4 11.5V22h10V11.5M8 22v-4.5h2V22M20 22V6M20 7h8"/><g class="co-placa"><path d="M23 7v2.5M27 7v2.5"/><rect x="22" y="9.5" width="6" height="4.5" rx=".4"/><path d="M23.5 11.75h3"/></g>'),
  // financeiro: moeda rolando pela linha
  'Financeiro e fiscal': `<span class="road-move road-roda">${SV('fi-moeda', '0 0 24 24', 14, 14, '<circle cx="12" cy="12" r="9"/><path d="M14.5 8.8h-3.4a1.8 1.8 0 0 0 0 3.6h1.8a1.8 1.8 0 0 1 0 3.6H9.5M12 6.5v11"/>')}</span>`,
  // pessoas: bonequinho caminhando
  'Cadastros': `<span class="road-move road-anda">${SV('pe-pessoa', '0 0 24 24', 15, 15, '<circle cx="12" cy="4" r="2"/><path d="M12 6.5v7"/><path class="pe-b1" d="M12 8.5v4.5"/><path class="pe-b2" d="M12 8.5v4.5"/><path class="pe-p1" d="M12 13.5v7.5"/><path class="pe-p2" d="M12 13.5v7.5"/>')}</span>`,
  // gestão: gráfico de barras subindo e descendo
  'Gestão': SV('road-fix road-graf', '0 0 24 22', 18, 16, '<path d="M2 21.5h20"/><rect class="ge-b1" x="4" y="12" width="3.5" height="9" rx=".4"/><rect class="ge-b2" x="10.25" y="7" width="3.5" height="14" rx=".4"/><rect class="ge-b3" x="16.5" y="3" width="3.5" height="18" rx=".4"/>'),
};
const ARROW = '<svg class="mod-go" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';

/* Descrição de cada tela (uma linha) e o agrupamento — só apresentação. Tela que não estiver aqui cai em "Outros": nunca some. */
const DESC = {
  dashboard: 'Indicadores de obras, vendas, estoque e finanças, com filtros, comparação de períodos e insights.',
  casas: 'Casa 70%, Casa 70% com adicionais e Casa 100% · Da planta à entrega.',
  obras: 'Obras em tabela, orçamento e custo e, dentro de cada obra, o andamento: passos, avanço, materiais e equipe.',
  clientes: 'Dados e contatos de pessoas e empresas.',
  unidades: 'Unidades por empreendimento, áreas, valores e disponibilidade.',
  'tipos-imoveis': 'Crie e organize os tipos usados em Imóveis próprios.',
  'situacoes-imoveis': 'Cadastre, renomeie ou exclua situações dos imóveis próprios.',
  materiais: 'Insumos, unidades de medida, fornecedores e estoque mínimo.',
  categoriasFin: 'Categorias de receita e despesa e composição do custo da obra.',
  formas: 'Cadastre, edite, inative ou importe formas de pagamento e a conta usada em cada baixa.',
  bancos: 'Caixas e contas bancárias usadas nos pagamentos e recebimentos.',
  'operacoes-fiscais': 'Tributação das operações de venda de materiais e serviços.',
  usuarios: 'Contas de usuário, acesso individual, bloqueios e sessões.',
  perfis: 'Conjuntos de permissões compartilhados entre usuários.',
  socios: 'Cadastro de sócios, contatos e imóveis vinculados.',
  imoveis: 'Imóveis próprios, documentos, fotos, matrículas, localização e valores.',
  empreendimentos: 'Condomínios e loteamentos, unidades, tabela de preços e situação de venda.',
  vendas: 'Clientes, reservas, vendas de unidades e parcelas a receber.',
  'vendas-material': 'Orçamento com vários materiais, PDF para o cliente e venda que baixa o estoque e lança as parcelas a receber.',
  estoque: 'Materiais, entradas, saídas, ajustes, custo médio e estoque mínimo.',
  compras: 'Pedidos de compra, recebimento no estoque e contas a pagar geradas.',
  orcamentos: 'Compare fornecedores: escolha os materiais, lance preços e frete e veja quem compensa mais, com PDF.',
  contratos: 'Contratos de terceirizados (empreitadas e prestadores), medições e retenções; e contratos de vendas ou compras da imobiliária.',
  despesas: 'Cadastre gastos, confira as parcelas e envie para Contas a Pagar.',
  destinos: 'Quanto foi gasto em cada unidade, setor, evento ou finalidade, fora das obras.',
  contas: 'Títulos a pagar e a receber, baixas, estornos e vencimentos.',
  financeiro: 'Fluxo de caixa, saldos por conta bancária e previsão dos próximos meses.',
  fiscal: 'NF-e e NFS-e recebidas, certificado digital e emissões pelo ID Fiscal.',
  folha: 'Folha mensal por obra: gerar, ajustar, fechar e lançar no financeiro.',
  funcionarios: 'Equipe, cargos, salários, vínculo com obra e histórico de alocação.',
  fornecedores: 'Cadastro de fornecedores, prazos e histórico de compras.',
  frota: 'Veículos e máquinas: placa, RENAVAM, chassi, motorista, obra, vencimentos e documentos (CRLV, seguro, IPVA).',
  tarefas: 'Pendências por obra, prioridade e prazo.',
  diario: 'Registro diário da obra: clima, equipe, serviços e ocorrências.',
  documentos: 'Anexos e controle de vencimentos.',
  admin: 'Usuários, perfis de acesso, auditoria, configurações e backup.',
};
const GRUPOS = [
  ['Obras e operação', ['casas', 'obras', 'estoque', 'orcamentos', 'compras', 'contratos', 'diario', 'tarefas']],
  ['Comercial', ['empreendimentos', 'imoveis', 'vendas', 'vendas-material']],
  ['Financeiro e fiscal', ['financeiro', 'despesas', 'contas', 'destinos', 'fiscal', 'folha']],
  ['Cadastros', ['socios', 'tipos-imoveis', 'situacoes-imoveis', 'clientes', 'unidades', 'materiais', 'fornecedores', 'funcionarios', 'frota',
    'categoriasFin', 'bancos', 'formas', 'operacoes-fiscais', 'documentos', 'usuarios', 'perfis']],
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
  const sec = ([titulo, itens]) => `<section class="mod-grp" aria-labelledby="g-${esc(titulo)}"><div class="mod-gt"><h2 id="g-${esc(titulo)}">${esc(titulo)}</h2><span class="road-line" aria-hidden="true">${ROAD[titulo] || TRUCK}</span><span class="mod-n">${itens.length}</span></div><ul class="mod-grid stagger">${itens.map(card).join('')}</ul></section>`;
  const corpo = grupos.filter(g => g[1].length).map(sec).join('');
  return `<div class="mod-page"><div class="mod-hd">${header(primeiro ? 'Olá, ' + esc(primeiro) : 'Olá', 'Escolha o módulo em que você quer trabalhar.')}</div>${corpo || '<div class="card empty">Nenhum módulo liberado para o seu perfil. Fale com um administrador.</div>'}</div>`;
};
})();
