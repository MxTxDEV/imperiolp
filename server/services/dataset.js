'use strict';
// Conjunto de dados que o navegador mantém em cache (mesmo formato que o painel, o financeiro e o holograma já usavam).
// Pesado (movimentos e baixas) fica limitado aos últimos 36 meses.
const { q } = require('../db');
const { can } = require('../perms');
const U = require('../util');
const obrasSvc = require('./obras');
const vendas = require('./vendas');
const contratos = require('./contratos');
const crud = require('../crud');
const { ENTIDADES } = require('../entities');

async function montar(user) { const chave = 'dataset:' + [...user.permissoes].sort().join(',') + ':' + U.hoje(); return require('../db').memo(chave, async () => await calcular(user)); }
async function calcular(user) {
  const ver = m => can(user, m + ':ver'), desde = U.addMonths(U.hoje(), -36);
  const S = { versao: require('../db').dataVersion(), hoje: U.hoje(), empreendimentos: [], obras: [], materiais: [], movs: [], funcionarios: [], fornecedores: [], tarefas: [], contratos: [], lancamentos: [], clientes: [], categorias: [], bancos: [], usuarios: ver('tarefas') || can(user,'admin:usuarios') ? await q.all('SELECT id, nome FROM users WHERE ativo = 1 ORDER BY nome') : [] };
  if (ver('imoveis') && ver('documentos')) S.imoveis = await q.all('SELECT id,nome,referencia,ativo FROM imoveis ORDER BY nome');
  if (ver('frota')) S.veiculos = (await q.all('SELECT id, placa, codigo, tipo, marca, modelo, situacao, licenciamentoVence, ipvaVence, seguroVence FROM veiculos WHERE ativo = 1 ORDER BY placa, codigo'))
    .map(v => ({ ...v, nome: (v.placa || v.codigo) + ' · ' + [v.marca, v.modelo].filter(Boolean).join(' ') }));
  if (ver('contratosimob') && ver('documentos')) S.contratosImob = await q.all("SELECT id, concat_ws(' · ', comprador, objeto) AS nome FROM contratosImob WHERE ativo=1 ORDER BY comprador");
  if (ver('imoveis')) S.tiposImoveis = await ENTIDADES.imoveis.campos.tipo.catalogo();
  if (ver('imoveis')) S.situacoesImoveis = await ENTIDADES.imoveis.campos.status.catalogo();
  S.modalidadesCasa = require('./casas').modalidades;
  S.casas = ver('obras') ? await require('./casas').listar(user) : [];
  const lista = async ent => (await crud.listar(ENTIDADES[ent], { arquivados: '0', tamanho: 200 }, user, true)).itens;
  if (ver('empreendimentos') || ver('obras')) S.empreendimentos = (await lista('empreendimentos')).map(e => ({ id: e.id, nome: e.nome, tipo: e.tipo, status: e.status, cidade: e.cidade, bairro: e.bairro, unidades: Math.max(e.unidadesPrevistas, e.unidadesCadastradas), unidadesPrevistas: e.unidadesPrevistas, vendidas: e.vendidas, reservadas: e.reservadas, disponiveis: e.disponiveis, vgv: e.vgv, vgvVendido: e.vgvVendido, recebido: e.recebido, entrega: e.entrega, versao: e.versao }));
  if (ver('obras') || ver('andamento')) {
    const obs = await lista('obras'), ps = await obrasSvc.passosDeObras(obs.map(o => o.id));
    const plantas = new Set(ver('obras') ? (await q.all('SELECT DISTINCT obra FROM plantas')).map(r=>r.obra) : []);
    S.obras = obs.map(o => ({ temPlanta: plantas.has(o.id), id: o.id, nome: o.nome, empId: o.empId || '', status: o.status, tipoObra: o.tipoObra, planta: o.planta, qtdCasas: o.qtdCasas, tipoCasa: o.tipoCasa, pausada: o.pausada, orcamento: o.orcamento, gasto: o.gasto, custoMaterial: o.custoMaterial, custoContas: o.custoContas, prog: o.prog, inicio: o.inicio, previsao: o.previsao, resp: o.resp, matricula: o.matricula, cno: o.cno, cib: o.cib, endereco: o.endereco, versao: o.versao, passos: ps.get(o.id) || [] }));
  }
  if (ver('estoque') || ver('andamento')) {
    S.materiais = (await lista('materiais')).map(m => ({ id: m.id, nome: m.nome, cat: m.categoria, un: m.unidade, qtd: m.estoque, min: m.minimo, custo: m.custoMedio, forn: m.fornId || '', local: m.local, foto: m.fotoEm || null, versao: m.versao }));
    S.movs = (await q.all("SELECT id, data, matId, tipo, qtd, obraId, motivo, doc, estornada FROM movimentacoes WHERE data >= ? ORDER BY data DESC, criadoEm DESC LIMIT 20000", desde)).map(m => ({ id: m.id, data: m.data, matId: m.matId, tipo: m.tipo, qtd: m.qtd, obraId: m.obraId || '', obs: m.motivo || m.doc || '', estornada: !!m.estornada }));
  }
  if (ver('funcionarios') || ver('obras')) S.funcionarios = (await lista('funcionarios')).map(f => ({ id: f.id, nome: f.nome, cargo: f.cargo, obraId: f.obraId || '', status: f.status, salario: f.salario, adm: f.admissao || '', tel: f.telefone, vinculo: f.vinculo, versao: f.versao }));
  if (ver('fornecedores') || ver('estoque') || ver('compras') || ver('contratos')) S.fornecedores = (await lista('fornecedores')).map(f => ({ id: f.id, nome: f.nome, documento:f.documento, categoriaPadraoId:f.categoriaPadraoId, cat: f.categoria, prazo: f.prazo, tel: f.telefone, email: f.email, versao: f.versao }));
  else if (ver('financeiro')) S.fornecedores=await q.all('SELECT id,nome,documento,categoriaPadraoId FROM fornecedores WHERE ativo=1 ORDER BY nome');
  const nomesFornecedores = new Map();
  for (const f of S.fornecedores) {
    const nome = f.nome.toLowerCase();
    nomesFornecedores.set(nome, (nomesFornecedores.get(nome) || 0) + 1);
  }
  for (const f of S.fornecedores) {
    if (nomesFornecedores.get(f.nome.toLowerCase()) > 1) f.nome += ' · ' + (f.documento || 'sem documento');
    delete f.documento;
  }
  if (ver('fornecedores') && !ver('financeiro')) S.categorias=await q.all("SELECT id,nome,tipo,principalId FROM categoriasFin WHERE ativo=1 AND NOT interna AND tipo IN ('Despesa','Receita e Despesa') ORDER BY nome");
  if (ver('tarefas') || ver('obras')) S.tarefas = (await lista('tarefas')).map(t => ({ id: t.id, titulo: t.titulo, obraId: t.obraId || '', prio: t.prio, status: t.status, prazo: t.prazo || '', respId: t.respId || '', versao: t.versao }));
  if (ver('contratos') || ver('financeiro') || ver('andamento')) S.contratos = (await lista('contratos')).map(c => ({ id: c.id, obraId: c.obraId, nome: c.nome, empresa: c.empresa, tipo: c.tipo, status: c.status, valor: c.valor, pago: c.pago, comprometido: c.comprometido, aPagar: c.aPagar, medido: c.medido, retido: c.retido, retencaoPct: c.retencaoPct, inicio: c.inicio || '', fim: c.fim || '', fornId: c.fornId || '', versao: c.versao }));
  if (ver('financeiro')) {
    S.lancamentos = (await q.all(`SELECT l.id, l.contaId, l.data, l.caixaC, c.descricao, c.tipo, c.obraId, c.empId, concat_ws(' › ',p.nome,k.nome) cat FROM liquidacoes l JOIN contas c ON c.id = l.contaId JOIN categoriasFin k ON k.id = c.catId LEFT JOIN categoriasFin p ON p.id=k.principalId WHERE l.estornadaEm IS NULL AND l.data >= ? ORDER BY l.data DESC LIMIT 30000`, desde))
      .map(l => ({ id: l.id, contaId: l.contaId, data: l.data, desc: l.descricao, tipo: l.tipo === 'Receber' ? 'Receita' : 'Despesa', valor: U.fromC(l.caixaC), obraId: l.obraId || '', empId: l.empId || '', cat: l.cat }));
    S.categorias = (await q.all('SELECT id, nome, tipo, principalId, dreReceita, dreDespesa, apropriaObra FROM categoriasFin WHERE ativo = 1 AND NOT interna ORDER BY ordemPlano, nome')).map(c => ({ ...c, apropriaObra: !!c.apropriaObra }));
    S.formasPagamento = await require('./formas').listar();
    S.bancos = await q.all('SELECT id, nome, tipo FROM bancos WHERE ativo = 1 ORDER BY nome');
  }
  if (['financeiro', 'estoque', 'compras', 'fiscal'].some(ver)) S.destinos = await q.all('SELECT id, nome, tipo FROM destinos WHERE ativo = 1 ORDER BY lower(nome)');
  if (ver('clientes') || ver('vendas')) S.clientes = await q.all('SELECT id, nome, documento FROM clientes WHERE ativo = 1 ORDER BY nome LIMIT 5000');
  return S;
}
module.exports = { montar };
