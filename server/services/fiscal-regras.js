'use strict';
// Regras PURAS das notas fiscais (sem banco e sem rede): validação do que a pessoa digita, validação das "operações fiscais"
// (onde mora a tributação) e montagem do corpo que o ID Fiscal espera. Nada aqui deduz imposto: tudo que é fiscal vem da
// operação fiscal escolhida por quem emite (regra do Cérebro: "dado fiscal ausente bloqueia, nunca recebe valor padrão").
const U = require('../util');

const UFS = ['AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO'];
const REGIMES = { SIMPLES_NACIONAL: 'Simples Nacional', SIMPLES_EXCESSO: 'Simples Nacional — excesso de sublimite', REGIME_NORMAL: 'Regime normal (lucro presumido ou real)', MEI: 'MEI' };
const ICMS_CST = ['00', '20', '40', '41', '50'];
const ICMS_CSOSN = ['102', '103', '300', '400'];
const PIS_COFINS_CST = ['01', '02', '04', '05', '06', '07', '08', '09', '49', '99'];
const IBS_CBS_CST = ['000', '010', '011', '200', '210', '220', '221', '400', '410'];
const MODFRETE = { 9: 'Sem frete', 0: 'Por conta do emitente (CIF)', 1: 'Por conta do destinatário (FOB)' };
const dig = U.onlyDigits;
const txt = (v, max) => String(v == null ? '' : v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, max);
/** IBS/CBS: sem isenção/imunidade (400/410) o leiaute exige o grupo com as três alíquotas. */
const ibsCbsExigeAliquotas = cst => !['400', '410'].includes(cst);

const casasOk = (n, max) => { const s = String(n); const i = s.indexOf('.'); return i < 0 || s.length - i - 1 <= max; };
const numeroOk = (v, max) => { const n = typeof v === 'string' ? Number(v.replace(',', '.')) : v; return typeof n === 'number' && isFinite(n) && casasOk(n, max) ? n : null; };

/* ------------------------------------------------------------------ operações fiscais ------------------------------------------------------------------ */

/** Confere os parâmetros de uma operação de NFS-e. Devolve { params, erros }. */
function validarOperacaoNfse(p) {
  const e = {}, o = {};
  p = p || {};
  o.cTribNac = dig(p.cTribNac); if (!/^\d{6}$/.test(o.cTribNac)) e.cTribNac = 'Código de tributação nacional com 6 dígitos (item, subitem e desdobro da LC 116).';
  o.cTribMun = p.cTribMun ? dig(p.cTribMun) : null; if (o.cTribMun && !/^\d{1,3}$/.test(o.cTribMun)) e.cTribMun = 'Código municipal inválido (até 3 dígitos).'; if (!o.cTribMun) o.cTribMun = null;
  o.cNBS = p.cNBS ? dig(p.cNBS) : null; if (o.cNBS && !/^\d{9}$/.test(o.cNBS)) e.cNBS = 'NBS com 9 dígitos.'; if (!o.cNBS) o.cNBS = null;
  o.tribISSQN = String(p.tribISSQN || ''); if (!['1', '4'].includes(o.tribISSQN)) e.tribISSQN = 'Escolha a tributação do ISSQN.';
  o.tpRetISSQN = String(p.tpRetISSQN || ''); if (!['1', '2', '3'].includes(o.tpRetISSQN)) e.tpRetISSQN = 'Informe se o ISS é retido.';
  const al = p.pAliq == null || p.pAliq === '' ? null : numeroOk(p.pAliq, 2);
  if (p.pAliq != null && p.pAliq !== '' && (al == null || al < 0 || al > 5)) e.pAliq = 'Alíquota do ISS entre 0 e 5% (até 2 casas).'; // teto da LC 116: 5%
  o.pAliq = al == null ? null : al.toFixed(2);
  o.opSimpNac = String(p.opSimpNac || ''); if (!['1', '2', '3'].includes(o.opSimpNac)) e.opSimpNac = 'Informe a situação perante o Simples Nacional.';
  o.regApTribSN = p.regApTribSN ? String(p.regApTribSN) : null;
  if (o.opSimpNac === '3' && !['1', '2', '3'].includes(o.regApTribSN)) e.regApTribSN = 'Informe o regime de apuração do Simples (obrigatório para ME/EPP).';
  if (o.opSimpNac !== '3') o.regApTribSN = null;
  o.regEspTrib = String(p.regEspTrib == null || p.regEspTrib === '' ? '0' : p.regEspTrib); if (!['0', '1', '2', '3', '4', '5', '6', '9'].includes(o.regEspTrib)) e.regEspTrib = 'Regime especial inválido.';
  return { params: o, erros: e };
}

function pisCofins(p, k, e) {
  p = p || {}; const cst = String(p.cst || '');
  if (!PIS_COFINS_CST.includes(cst)) { e[k] = 'Escolha o CST.'; return null; }
  const rate = numeroOk(p.rate == null || p.rate === '' ? 0 : p.rate, 4);
  if (rate == null || rate < 0 || rate > 100) { e[k] = 'Alíquota entre 0 e 100.'; return null; }
  if (['01', '02'].includes(cst) && !(rate > 0)) { e[k] = 'Este CST exige alíquota maior que zero.'; return null; }
  return { cst, rate };
}

/** Confere os parâmetros de uma operação de NF-e. Devolve { params, erros }. */
function validarOperacaoNfe(p) {
  const e = {}; p = p || {};
  const o = { naturezaOperacao: txt(p.naturezaOperacao, 60), cfopInState: dig(p.cfopInState), cfopOutState: dig(p.cfopOutState), taxParams: null };
  if (o.naturezaOperacao.length < 3) e.naturezaOperacao = 'Informe a natureza da operação (ex.: Venda de mercadoria).';
  if (!/^5\d{3}$/.test(o.cfopInState)) e.cfopInState = 'CFOP dentro do estado: 4 dígitos começando com 5 (ex.: 5102).';
  if (!/^6\d{3}$/.test(o.cfopOutState)) e.cfopOutState = 'CFOP fora do estado: 4 dígitos começando com 6 (ex.: 6102).';
  const t = p.taxParams || {}, i = t.icms || {};
  let icms = null;
  const origem = String(i.origin == null ? '' : i.origin);
  if (!/^[0-8]$/.test(origem)) e.icmsOrigin = 'Origem da mercadoria (0 a 8).';
  if (i.kind === 'CSOSN') {
    if (!ICMS_CSOSN.includes(String(i.csosn))) e.icmsCst = 'Escolha o CSOSN.'; else icms = { kind: 'CSOSN', csosn: String(i.csosn), origin: origem };
  } else if (i.kind === 'CST') {
    const cst = String(i.cst || '');
    if (!ICMS_CST.includes(cst)) e.icmsCst = 'Escolha o CST do ICMS.';
    else if (cst === '00' || cst === '20') {
      const rate = numeroOk(i.rate, 4); if (rate == null || !(rate > 0) || rate > 100) e.icmsRate = 'Alíquota do ICMS entre 0 e 100.';
      if (cst === '20') { const red = numeroOk(i.baseReductionPercent, 4); if (red == null || !(red > 0) || red >= 100) e.icmsReducao = 'Redução da base entre 0 e 100.'; else if (rate != null) icms = { kind: 'CST', cst, origin: origem, rate, baseReductionPercent: red }; }
      else if (rate != null && rate > 0 && rate <= 100) icms = { kind: 'CST', cst, origin: origem, rate };
    } else icms = { kind: 'CST', cst, origin: origem };
  } else e.icmsKind = 'Escolha entre CST (regime normal) e CSOSN (Simples Nacional).';
  if (e.icmsOrigin || e.icmsCst || e.icmsRate || e.icmsReducao || e.icmsKind) icms = null;
  const pis = pisCofins(t.pis, 'pis', e), cofins = pisCofins(t.cofins, 'cofins', e);
  const ib = t.ibsCbs || {}, ibCst = String(ib.cst || ''), ibClass = dig(ib.cClassTrib);
  let ibsCbs = null;
  if (!IBS_CBS_CST.includes(ibCst)) e.ibsCbsCst = 'Escolha o CST do IBS/CBS.';
  else if (!/^\d{6}$/.test(ibClass)) e.ibsCbsClass = 'Classificação tributária (cClassTrib) com 6 dígitos.';
  else {
    ibsCbs = { cst: ibCst, cClassTrib: ibClass };
    const r = [ib.pIbsUf, ib.pIbsMun, ib.pCbs].map(v => (v == null || v === '' ? null : numeroOk(v, 4)));
    const algum = r.some(v => v != null);
    if (ibsCbsExigeAliquotas(ibCst) && r.some(v => v == null)) { e.ibsCbsRates = 'Informe as três alíquotas (IBS UF, IBS município e CBS): este CST exige o grupo completo.'; ibsCbs = null; }
    else if (algum && r.some(v => v == null || v < 0 || v > 100)) { e.ibsCbsRates = 'As três alíquotas juntas, entre 0 e 100.'; ibsCbs = null; }
    else if (algum) { ibsCbs.pIbsUf = r[0]; ibsCbs.pIbsMun = r[1]; ibsCbs.pCbs = r[2]; }
  }
  if (icms && pis && cofins && ibsCbs) o.taxParams = { icms, pis, cofins, ibsCbs };
  return { params: o, erros: e };
}

const validarOperacao = (tipo, params) => (tipo === 'NFSE' ? validarOperacaoNfse(params) : validarOperacaoNfe(params));

/* ------------------------------------------------------------------ emitente ------------------------------------------------------------------ */

/** Confere o cadastro do emitente (a empresa que emite). */
function validarEmitente(d) {
  const e = {}, o = {};
  o.documento = dig(d.documento); if (!U.cnpjOk(o.documento)) e.documento = 'CNPJ do emitente inválido.';
  o.razao = txt(d.razao, 60); if (o.razao.length < 3) e.razao = 'Informe a razão social (até 60 caracteres).';
  o.fantasia = txt(d.fantasia, 60) || null;
  const ie = txt(d.ie, 20).toUpperCase(); o.ie = ie === 'ISENTO' ? 'ISENTO' : dig(ie); if (o.ie && o.ie !== 'ISENTO' && !/^\d{2,14}$/.test(o.ie)) e.ie = 'Inscrição estadual só com números (ou ISENTO).'; o.ie = o.ie || null;
  o.im = dig(d.im).slice(0, 15) || null;
  o.regime = String(d.regime || ''); if (!REGIMES[o.regime]) e.regime = 'Escolha o regime tributário.';
  o.cep = dig(d.cep); if (!/^\d{8}$/.test(o.cep)) e.cep = 'CEP com 8 dígitos.';
  o.logradouro = txt(d.logradouro, 60); if (!o.logradouro) e.logradouro = 'Informe o logradouro.';
  o.numero = txt(d.numero, 60); if (!o.numero) e.numero = 'Informe o número (ou S/N).';
  o.complemento = txt(d.complemento, 60) || null;
  o.bairro = txt(d.bairro, 60); if (!o.bairro) e.bairro = 'Informe o bairro.';
  o.municipio = txt(d.municipio, 60); if (!o.municipio) e.municipio = 'Informe o município.';
  o.ibge = dig(d.ibge); if (!/^\d{7}$/.test(o.ibge)) e.ibge = 'Código IBGE do município com 7 dígitos.';
  o.uf = String(d.uf || '').toUpperCase().trim(); if (!UFS.includes(o.uf)) e.uf = 'UF inválida.';
  o.telefone = d.telefone ? dig(d.telefone) : null; if (o.telefone && !U.phoneOk(o.telefone)) e.telefone = 'Telefone inválido (DDD + número).'; if (!o.telefone) o.telefone = null;
  o.email = txt(d.email, 160).toLowerCase() || null; if (o.email && !U.emailOk(o.email)) e.email = 'E-mail inválido.';
  return { dados: o, erros: e };
}

/** Corpo do cadastro da empresa no ID Fiscal (campos vazios saem). */
function corpoEmpresa(c) {
  const b = {
    legalName: c.emitRazao, tradeName: c.emitFantasia, stateRegistration: c.emitIE, municipalRegistration: c.emitIM, taxRegime: c.emitRegime,
    zipCode: c.emitCep, street: c.emitLogradouro, number: c.emitNumero, complement: c.emitComplemento, district: c.emitBairro,
    cityName: c.emitMunicipio, cityIbgeCode: c.emitIbge, state: c.emitUf, phone: c.emitTelefone, email: c.emitEmail,
  };
  return Object.fromEntries(Object.entries(b).filter(([, v]) => v !== null && v !== undefined && v !== ''));
}

/* ------------------------------------------------------------------ tomador / destinatário ------------------------------------------------------------------ */

function pessoa(d, pre, obrigaEndereco, e, o) {
  const k = n => pre + n;
  const doc = dig(d[k('Doc')]); const tipo = doc.length === 14 ? 'CNPJ' : 'CPF';
  if (!(doc.length === 11 ? U.cpfOk(doc) : doc.length === 14 ? U.cnpjOk(doc) : false)) e[k('Doc')] = 'CPF ou CNPJ inválido.';
  const nome = txt(d[k('Nome')], 60); if (nome.length < 2) e[k('Nome')] = 'Informe o nome ou razão social (até 60 caracteres).';
  const email = txt(d[k('Email')], 160).toLowerCase() || null; if (email && !U.emailOk(email)) e[k('Email')] = 'E-mail inválido.';
  const tel = d[k('Tel')] ? dig(d[k('Tel')]) : null; if (tel && !U.phoneOk(tel)) e[k('Tel')] = 'Telefone inválido (DDD + número).';
  const end = { street: txt(d[k('Logradouro')], 60) || null, number: txt(d[k('Numero')], 60) || null, complement: txt(d[k('Compl')], 60) || null, district: txt(d[k('Bairro')], 60) || null, cityIbgeCode: dig(d[k('Ibge')]) || null, zipCode: dig(d[k('Cep')]) || null };
  const preenchido = Object.values(end).some(Boolean);
  if (obrigaEndereco || preenchido) {
    if (!end.street) e[k('Logradouro')] = 'Informe o logradouro.'; if (!end.number) e[k('Numero')] = 'Informe o número (ou S/N).'; if (!end.district) e[k('Bairro')] = 'Informe o bairro.';
    if (!/^\d{7}$/.test(end.cityIbgeCode || '')) e[k('Ibge')] = 'Código IBGE do município com 7 dígitos.';
    if (!/^\d{8}$/.test(end.zipCode || '')) e[k('Cep')] = 'CEP com 8 dígitos.';
  }
  Object.assign(o, { document: doc, documentType: tipo, name: nome, email, phone: tel || null, end, preenchido });
}

/* ------------------------------------------------------------------ NFS-e ------------------------------------------------------------------ */

const comp = s => typeof s === 'string' && U.isDate(s);

/** Confere o formulário de NFS-e (formato plano, os nomes dos campos são os da tela). Devolve { spec, valorC, erros }. */
function validarNfse(d) {
  const e = {}, t = {};
  pessoa(d, 'tomador', false, e, t);
  if (!t.end.cityIbgeCode && !t.end.zipCode && !t.end.street) { /* endereço do tomador é opcional na NFS-e */ }
  const spec = { operacaoId: d.operacaoId || null };
  if (!d.operacaoId) e.operacaoId = 'Escolha a operação fiscal.';
  spec.descricao = txt(d.descricao, 2000); if (spec.descricao.length < 5) e.descricao = 'Descreva o serviço prestado (mínimo 5 letras).';
  spec.localIbge = dig(d.localIbge); if (!/^\d{7}$/.test(spec.localIbge)) e.localIbge = 'Município da prestação (IBGE, 7 dígitos).';
  spec.competencia = String(d.competencia || ''); if (!comp(spec.competencia)) e.competencia = 'Data de competência inválida.';
  const v = numeroOk(d.valor, 2); if (v == null || !(v > 0) || v > 1e9) e.valor = 'Informe o valor do serviço (maior que zero, até 2 casas).';
  spec.valor = v;
  spec.infoAdicional = txt(d.infoAdicional, 2000) || null;
  Object.assign(spec, { tomadorDoc: t.document, tomadorNome: t.name, tomadorEmail: t.email, tomadorTel: t.phone, tomadorCep: t.end.zipCode, tomadorLogradouro: t.end.street, tomadorNumero: t.end.number, tomadorCompl: t.end.complement, tomadorBairro: t.end.district, tomadorIbge: t.end.cityIbgeCode });
  return { spec, valorC: v != null && !e.valor ? U.toC(v) : 0, erros: e, tomador: t };
}

/** Corpo `data` da NFS-e no ID Fiscal. O emitente não viaja (o ID Fiscal usa o cadastro dele). */
function corpoNfse(spec, op) {
  const t = {}; pessoa(spec, 'tomador', false, {}, t);
  return {
    taker: { document: t.document, documentType: t.documentType, name: t.name, email: t.email, phone: t.phone, address: t.preenchido ? t.end : null },
    service: { description: spec.descricao, locationIbgeCode: spec.localIbge, competence: spec.competencia },
    amount: Number(spec.valor).toFixed(2),
    operation: { reference: op.id, name: op.nome, params: op.params },
    additionalInfo: spec.infoAdicional,
  };
}

/* ------------------------------------------------------------------ NF-e ------------------------------------------------------------------ */

/** Confere o formulário de NF-e de material. Devolve { spec, valorC, erros }. */
function validarNfe(d) {
  const e = {}, r = {};
  pessoa(d, 'dest', true, e, r);
  const spec = { operacaoId: d.operacaoId || null };
  if (!d.operacaoId) e.operacaoId = 'Escolha a operação fiscal.';
  const ie = txt(d.destIE, 20).toUpperCase(); spec.destIE = ie === 'ISENTO' ? 'ISENTO' : dig(ie) || null;
  if (spec.destIE && spec.destIE !== 'ISENTO' && !/^\d{2,14}$/.test(spec.destIE)) e.destIE = 'Inscrição estadual só com números (ou ISENTO).';
  spec.destMunicipio = txt(d.destMunicipio, 60); if (!spec.destMunicipio) e.destMunicipio = 'Informe o município.';
  spec.destUf = String(d.destUf || '').toUpperCase().trim(); if (!UFS.includes(spec.destUf)) e.destUf = 'UF inválida.';
  spec.freteModo = String(d.freteModo == null || d.freteModo === '' ? '9' : d.freteModo); if (!MODFRETE[spec.freteModo]) e.freteModo = 'Modalidade de frete inválida.';
  spec.infoAdicional = txt(d.infoAdicional, 2000) || null;
  const itens = Array.isArray(d.itens) ? d.itens : [];
  if (!itens.length) e.itens = 'Inclua pelo menos um item.'; else if (itens.length > 200) e.itens = 'No máximo 200 itens por nota.';
  let totalC = 0; spec.itens = [];
  itens.slice(0, 200).forEach((it, n) => {
    const k = c => `itens.${n}.${c}`, o = {};
    o.codigo = txt(it.codigo, 60); if (!o.codigo) e[k('codigo')] = 'Informe o código.';
    o.descricao = txt(it.descricao, 120); if (o.descricao.length < 2) e[k('descricao')] = 'Descrição do produto (até 120 caracteres).';
    o.ncm = dig(it.ncm); if (!/^\d{8}$/.test(o.ncm)) e[k('ncm')] = 'NCM com 8 dígitos.';
    o.cest = dig(it.cest) || null; if (o.cest && !/^\d{7}$/.test(o.cest)) e[k('cest')] = 'CEST com 7 dígitos.';
    o.unidade = txt(it.unidade, 6).toUpperCase(); if (!/^[A-Z0-9³²]{1,6}$/.test(o.unidade)) e[k('unidade')] = 'Unidade comercial (até 6 caracteres, ex.: UN, KG, M3, SC).';
    const q = numeroOk(it.qtd, 4); if (q == null || !(q > 0) || q > 1e9) e[k('qtd')] = 'Quantidade maior que zero (até 4 casas).'; o.qtd = q;
    const p = numeroOk(it.preco, 10); if (p == null || !(p > 0) || p > 1e9) e[k('preco')] = 'Preço unitário maior que zero (até 10 casas).'; o.preco = p;
    if (q != null && p != null && !e[k('qtd')] && !e[k('preco')]) { o.totalC = Math.round(Math.round(q * p * 100 + 1e-9)); if (o.totalC <= 0) e[k('preco')] = 'O valor do item arredonda para zero.'; totalC += o.totalC; }
    o.extra = txt(it.extra, 500) || null;
    spec.itens.push(o);
  });
  if (totalC > 1e11) e.itens = 'Valor total da nota grande demais.';
  Object.assign(spec, { destDoc: r.document, destNome: r.name, destEmail: r.email, destTel: r.phone, destCep: r.end.zipCode, destLogradouro: r.end.street, destNumero: r.end.number, destCompl: r.end.complement, destBairro: r.end.district, destIbge: r.end.cityIbgeCode });
  return { spec, valorC: totalC, erros: e, dest: r };
}

/** Corpo `data` da NF-e no ID Fiscal (sem série, número, data de emissão e emitente: são do ID Fiscal). */
function corpoNfe(spec, op) {
  const r = {}; pessoa(spec, 'dest', true, {}, r);
  const p = op.params;
  if (!p.taxParams) throw new Error('A operação fiscal da NF-e não tem a tributação completa.');
  return {
    recipient: { name: r.name, document: r.document, documentType: r.documentType, stateRegistration: spec.destIE || null, street: r.end.street, number: r.end.number, complement: r.end.complement, district: r.end.district, cityName: spec.destMunicipio, cityIbgeCode: r.end.cityIbgeCode, state: spec.destUf, zipCode: r.end.zipCode, phone: r.phone, email: r.email },
    operation: { naturezaOperacao: p.naturezaOperacao, cfopInState: p.cfopInState, cfopOutState: p.cfopOutState, taxParams: p.taxParams },
    items: spec.itens.map(i => ({ code: i.codigo, description: i.descricao, ncm: i.ncm, cest: i.cest, unit: i.unidade, quantity: i.qtd, unitPrice: i.preco, extra: i.extra })),
    transport: { freightMode: spec.freteModo },
    additionalInfo: spec.infoAdicional,
  };
}

module.exports = { UFS, REGIMES, ICMS_CST, ICMS_CSOSN, PIS_COFINS_CST, IBS_CBS_CST, MODFRETE, ibsCbsExigeAliquotas, validarOperacao, validarOperacaoNfse, validarOperacaoNfe, validarEmitente, corpoEmpresa, validarNfse, validarNfe, corpoNfse, corpoNfe, txt, numeroOk };
