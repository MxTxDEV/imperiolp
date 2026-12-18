'use strict';
// Notas fiscais (NF-e de material e NFS-e de serviço) — a emissão é SÓ do ID Fiscal (serviço externo). Aqui ficam o cadastro do emitente,
// as operações fiscais (tributação, nunca deduzida), o rascunho, o histórico e o estado devolvido pelo ID Fiscal.
// Regras que não mudam (herdadas do Construsil e do Sistema de Locação, ver Cérebro do Brabo):
//  - sem motor próprio e SEM plano B: falha do ID Fiscal nunca vira emissão de outro jeito;
//  - só `authorized: true` vale como AUTORIZADA — "recebida", "processando" e "aguardando retorno" não são emissão;
//  - resultado incerto (timeout, rede, 5xx): a nota fica ENVIANDO e o reenvio usa a MESMA chave e o MESMO corpo, depois de consultar por externalRef;
//  - a rede NUNCA roda dentro de transação (a escrita do banco é serializada: segurar a trava esperando o ID Fiscal pararia o sistema);
//  - nota emitida nunca é apagada nem reescrita: cancelamento é evento fiscal, assíncrono, confirmado pelo ID Fiscal.
const crypto = require('crypto');
const { q, tx } = require('../db');
const { audit } = require('../audit');
const U = require('../util');
const log = require('../log');
const segredo = require('./idfiscal-segredo');
const { IdFiscalClient, IdFiscalIndisponivel, IdFiscalErro, normalizarUrl } = require('./idfiscal/client');
const R = require('./fiscal-regras');

/** Ponto de injeção dos testes (fetch simulado / tempo curto). */
const deps = { fetch: undefined, timeoutMs: 15000 };
const DOC = { NFE: 'nfes', NFSE: 'nfses' };
const ROTULO = { NFE: 'NF-e', NFSE: 'NFS-e' };
const EM_VOO = ['ENVIANDO', 'AGUARDANDO_RETORNO'];

/* ------------------------------------------------------------------ utilidades ------------------------------------------------------------------ */

const cfgRow = () => q.one("SELECT * FROM fiscalConfig WHERE id = 'main'");
const dig = U.onlyDigits;
const json = s => { try { return JSON.parse(s); } catch (_) { return null; } };
const sha = s => crypto.createHash('sha256').update(s).digest('hex');

function traduzir(e) {
  if (e instanceof IdFiscalIndisponivel) return new U.HttpError(502, e.message);
  if (e instanceof IdFiscalErro) {
    const m = e.status === 401 || e.status === 403 ? 'O ID Fiscal recusou a chave de API (inválida ou sem permissão). Confira em Notas fiscais › Configuração.' : e.message;
    return new U.HttpError(422, 'ID Fiscal: ' + m, { codigo: e.code });   // nunca 401: a tela trataria como sessão expirada
  }
  return e;
}

function clienteDe(c) {
  const key = segredo.decifrar(c && c.apiKeyEnc);
  if (!c || !c.idFiscalUrl || !key) return null;
  return new IdFiscalClient({ baseUrl: c.idFiscalUrl, apiKey: key, timeoutMs: deps.timeoutMs, fetchImpl: deps.fetch });
}

/** O que falta para poder emitir (lista de frases); vazio = pronto. */
function pendencias(c) {
  const p = [];
  if (!c) return ['Informe a conexão com o ID Fiscal e os dados do emitente.'];
  if (!c.idFiscalUrl) p.push('Informe o endereço do ID Fiscal.');
  if (!c.apiKeyEnc) p.push('Informe a chave de API do ID Fiscal.'); else if (!segredo.decifrar(c.apiKeyEnc)) p.push('A chave de API guardada não pôde ser lida (o arquivo de chave do servidor mudou). Digite a chave de API de novo.');
  if (!c.emitDocumento) p.push('Cadastre os dados do emitente (CNPJ, endereço, regime tributário).');
  if (!c.idFiscalCompanyId) p.push('Envie o emitente ao ID Fiscal ("Cadastrar emitente no ID Fiscal").');
  return p;
}

async function hist(ctx, notaId, evento, detalhe) {
  await q.run('INSERT INTO notasFiscaisHist (notaId, ts, userId, userNome, evento, detalhe) VALUES (?,?,?,?,?,?)', notaId, U.nowIso(), ctx && ctx.user ? ctx.user.id : null, ctx && ctx.user ? ctx.user.nome : 'sistema', evento, String(detalhe || '').slice(0, 1000));
}

/* ------------------------------------------------------------------ configuração ------------------------------------------------------------------ */

const EMIT_CAMPOS = [['documento', 'emitDocumento'], ['razao', 'emitRazao'], ['fantasia', 'emitFantasia'], ['ie', 'emitIE'], ['im', 'emitIM'], ['regime', 'emitRegime'], ['cep', 'emitCep'], ['logradouro', 'emitLogradouro'], ['numero', 'emitNumero'], ['complemento', 'emitComplemento'], ['bairro', 'emitBairro'], ['municipio', 'emitMunicipio'], ['ibge', 'emitIbge'], ['uf', 'emitUf'], ['telefone', 'emitTelefone'], ['email', 'emitEmail']];

function configApi(c) {
  const key = c && segredo.decifrar(c.apiKeyEnc);
  const emitente = {}; for (const [k, col] of EMIT_CAMPOS) emitente[k] = c ? c[col] : null;
  return {
    url: c ? c.idFiscalUrl : null, chaveConfigurada: !!(c && c.apiKeyEnc), chaveLegivel: !!key, chaveFinal: key ? '••••' + key.slice(-4) : null,
    ambiente: c ? c.ambiente : 'HOMOLOGACAO', emitente, provisionado: !!(c && c.idFiscalCompanyId), provisionadoEm: c ? c.provisionadoEm : null,
    certEnviadoEm: c ? c.certEnviadoEm : null, certNome: c ? c.certNome : null, versao: c ? c.versao : 0,
    pendencias: pendencias(c), pronto: pendencias(c).length === 0,
  };
}
const obterConfig = async () => configApi(await cfgRow());

/** Metadados para as telas (listas de opções e se a emissão está pronta); sem nenhum segredo. */
async function meta() {
  const c = await cfgRow(), api = configApi(c);
  return { ambiente: api.ambiente, pronto: api.pronto, pendencias: api.pendencias, ufs: R.UFS, regimes: R.REGIMES, modFrete: R.MODFRETE, icmsCst: R.ICMS_CST, icmsCsosn: R.ICMS_CSOSN, pisCofinsCst: R.PIS_COFINS_CST, ibsCbsCst: R.IBS_CBS_CST, emitenteUf: c ? c.emitUf : null, emitenteIbge: c ? c.emitIbge : null };
}

async function salvarConfig(ctx, d) {
  d = d || {};
  const erros = {}; const url = d.url ? normalizarUrl(d.url) : null;
  const atual = await cfgRow();
  if (!url) erros.url = 'Endereço inválido. Use o endereço completo do ID Fiscal, ex.: https://idfiscal.suaempresa.com.br';
  const { dados, erros: ee } = R.validarEmitente(d.emitente || {}); Object.assign(erros, Object.fromEntries(Object.entries(ee).map(([k, v]) => ['emitente.' + k, v])));
  const chaveNova = typeof d.apiKey === 'string' ? d.apiKey.trim() : '';
  if (chaveNova && (chaveNova.length < 10 || chaveNova.length > 400 || /\s/.test(chaveNova))) erros.apiKey = 'Chave de API inválida.';
  if (!chaveNova && !(atual && atual.apiKeyEnc)) erros.apiKey = 'Informe a chave de API do ID Fiscal.';
  if (Object.keys(erros).length) throw U.invalid(erros);
  return tx(async () => {
    const a = await cfgRow(), agora = U.nowIso();
    if (a && +d.versao !== a.versao) throw U.conflict('A configuração foi alterada por outra pessoa. Recarregue e refaça a alteração.', { versaoAtual: a.versao });
    const valores = Object.fromEntries(EMIT_CAMPOS.map(([k, col]) => [col, dados[k] == null ? null : dados[k]]));
    const mudouEmit = !a || EMIT_CAMPOS.some(([, col]) => (a[col] || null) !== (valores[col] || null));
    const mudouConexao = !a || a.idFiscalUrl !== url || !!chaveNova;
    const enc = chaveNova ? segredo.cifrar(chaveNova) : a.apiKeyEnc;
    if (!a) {
      const cols = ['id', 'idFiscalUrl', 'apiKeyEnc', 'versao', 'atualizadoEm', 'atualizadoPor', ...Object.keys(valores)];
      await q.run(`INSERT INTO fiscalConfig (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`, 'main', url, enc, 1, agora, ctx.user.id, ...Object.values(valores));
    } else {
      const sets = ['idFiscalUrl = ?', 'apiKeyEnc = ?', 'versao = versao + 1', 'atualizadoEm = ?', 'atualizadoPor = ?', ...Object.keys(valores).map(c => c + ' = ?')];
      // mudou o emitente → o cadastro no ID Fiscal precisa ser reenviado antes da próxima nota; mudou a conexão → vale a ligação anterior só se o CNPJ ainda for o mesmo
      if (mudouEmit) sets.push('syncHash = NULL');
      if (a.emitDocumento && valores.emitDocumento !== a.emitDocumento) sets.push('idFiscalCompanyId = NULL', 'provisionadoEm = NULL');
      await q.run(`UPDATE fiscalConfig SET ${sets.join(', ')} WHERE id = 'main'`, url, enc, agora, ctx.user.id, ...Object.values(valores));
    }
    await audit(ctx, a ? 'editar' : 'criar', 'fiscalConfig', 'main', 'Configuração fiscal ' + (a ? 'alterada' : 'criada') + (mudouConexao ? ' (conexão com o ID Fiscal)' : '') + (mudouEmit ? ' (dados do emitente)' : ''), null, { url, emitente: dados, chaveAlterada: !!chaveNova });   // a chave nunca vai para a auditoria
    return obterConfig();
  });
}

async function testarConexao(ctx) {
  const c = await cfgRow(), cli = clienteDe(c);
  if (!cli) throw U.conflict('Salve o endereço e a chave de API do ID Fiscal antes de testar.');
  try {
    const emp = await cli.listarEmpresas();
    const achou = c.emitDocumento ? emp.find(x => x.document === c.emitDocumento) : null;
    return { ok: true, empresas: emp.length, emitenteCadastrado: !!achou, mensagem: 'Conexão com o ID Fiscal funcionando. Isto não prova a ligação com a SEFAZ/prefeitura: só a primeira emissão em homologação confirma.' };
  } catch (e) { throw traduzir(e); }
}

/** Cadastra/atualiza o emitente no ID Fiscal, envia o certificado A1 (sem guardá-lo aqui) e cria as configurações de NF-e e NFS-e. */
async function provisionar(ctx, d) {
  d = d || {};
  const c = await cfgRow(), cli = clienteDe(c);
  if (!cli) throw U.conflict('Salve o endereço e a chave de API do ID Fiscal antes de cadastrar o emitente.');
  if (!c.emitDocumento) throw U.conflict('Cadastre os dados do emitente antes.');
  const erros = {};
  let cert = null;
  if (d.certificado) {
    const b64 = String(d.certificado).replace(/^data:[^,]*,/, '').replace(/\s+/g, '');
    if (!/^[A-Za-z0-9+/=]+$/.test(b64) || b64.length > 400000) erros.certificado = 'Arquivo do certificado inválido ou grande demais (use o .pfx/.p12 do certificado A1).';
    else if (!d.senha) erros.senha = 'Informe a senha do certificado.';
    else cert = { fileBase64: b64, password: String(d.senha), fileName: U.hoje() + '-certificado.pfx' };
  }
  const prox = k => { if (d[k] == null || d[k] === '') return null; const n = Number(d[k]); if (!Number.isInteger(n) || n < 1 || n > 999999999) { erros[k] = 'Número inválido.'; return null; } return n; };
  const proxNfe = prox('proximaNfe'), proxNfse = prox('proximaNfse');
  if (Object.keys(erros).length) throw U.invalid(erros);
  const corpo = R.corpoEmpresa(c); let companyId;
  try {
    const ja = await cli.acharEmpresa(c.emitDocumento);
    if (ja) { await cli.atualizarEmpresa(ja.id, corpo); companyId = ja.id; }
    else companyId = (await cli.criarEmpresa(Object.assign({ document: c.emitDocumento }, corpo))).id;
    if (cert) await cli.enviarCertificado(companyId, cert);
    await cli.configurarDocumento(companyId, 'NFSE', {});
    await cli.configurarDocumento(companyId, 'NFE', { defaultSeries: '1' });
    const sem = [];
    if (proxNfe) sem.push(['NFE', proxNfe]); if (proxNfse) sem.push(['NFSE', proxNfse]);
    for (const [docType, nextNumber] of sem) await cli.semearNumeracao(companyId, { docType, series: '1', environment: c.ambiente, nextNumber });   // só avança: nunca recua numeração já usada
  } catch (e) { throw traduzir(e); }
  await tx(async () => {
    const agora = U.nowIso();
    await q.run(`UPDATE fiscalConfig SET idFiscalCompanyId = ?, syncHash = ?, provisionadoEm = ?, certEnviadoEm = COALESCE(?, certEnviadoEm), certNome = COALESCE(?, certNome), versao = versao + 1, atualizadoEm = ?, atualizadoPor = ? WHERE id = 'main'`,
      companyId, sha(JSON.stringify(corpo)), agora, cert ? agora : null, cert ? 'certificado enviado (o arquivo não fica guardado aqui)' : null, agora, ctx.user.id);
    await audit(ctx, 'editar', 'fiscalConfig', 'main', 'Emitente cadastrado no ID Fiscal' + (cert ? ' e certificado A1 enviado' : '') + (proxNfe || proxNfse ? ' (numeração inicial informada)' : ''));
  });
  return obterConfig();
}

async function definirAmbiente(ctx, d) {
  d = d || {}; const amb = d.ambiente;
  if (!['HOMOLOGACAO', 'PRODUCAO'].includes(amb)) throw U.invalid({ ambiente: 'Ambiente inválido.' });
  const c = await cfgRow(), cli = clienteDe(c);
  if (!cli || !c.idFiscalCompanyId) throw U.conflict('Cadastre o emitente no ID Fiscal antes de trocar o ambiente.');
  if (c.ambiente === amb) return obterConfig();
  if (amb === 'PRODUCAO' && d.confirmacao !== 'PRODUCAO') throw U.invalid({ confirmacao: 'Digite PRODUCAO para confirmar: nota em produção tem valor fiscal.' });
  try { for (const t of ['NFSE', 'NFE']) await cli.definirAmbiente(c.idFiscalCompanyId, t, amb); } catch (e) { throw traduzir(e); }
  await tx(async () => {
    await q.run("UPDATE fiscalConfig SET ambiente = ?, versao = versao + 1, atualizadoEm = ?, atualizadoPor = ? WHERE id = 'main'", amb, U.nowIso(), ctx.user.id);
    await audit(ctx, 'editar', 'fiscalConfig', 'main', 'Ambiente fiscal alterado para ' + (amb === 'PRODUCAO' ? 'PRODUÇÃO' : 'HOMOLOGAÇÃO'));
  });
  return obterConfig();
}

/* ------------------------------------------------------------------ operações fiscais ------------------------------------------------------------------ */

const opApi = r => ({ id: r.id, tipo: r.tipo, nome: r.nome, params: json(r.params), ativo: !!r.ativo, versao: r.versao });
const listarOperacoes = async tipo => (await q.all(`SELECT * FROM operacoesFiscais ${tipo ? 'WHERE tipo = ?' : ''} ORDER BY ativo DESC, tipo, nome`, ...(tipo ? [tipo] : []))).map(opApi);

async function salvarOperacao(ctx, id, d) {
  d = d || {}; const erros = {};
  const atual = id ? await q.one('SELECT * FROM operacoesFiscais WHERE id = ?', id) : null;
  if (id && !atual) throw U.notFound('Operação fiscal não encontrada.');
  const tipo = atual ? atual.tipo : d.tipo; if (!['NFE', 'NFSE'].includes(tipo)) erros.tipo = 'Escolha NF-e ou NFS-e.';
  const nome = R.txt(d.nome, 80); if (nome.length < 3) erros.nome = 'Dê um nome à operação (mínimo 3 letras).';
  const v = tipo ? R.validarOperacao(tipo, d.params) : { params: {}, erros: {} }; Object.assign(erros, Object.fromEntries(Object.entries(v.erros).map(([k, m]) => ['params.' + k, m])));
  if (Object.keys(erros).length) throw U.invalid(erros);
  return tx(async () => {
    const agora = U.nowIso();
    if (atual) {
      const r = await q.run('UPDATE operacoesFiscais SET nome = ?, params = ?, versao = versao + 1, atualizadoEm = ?, atualizadoPor = ? WHERE id = ? AND versao = ?', nome, JSON.stringify(v.params), agora, ctx.user.id, id, +d.versao);
      if (!r.changes) throw U.conflict('Esta operação foi alterada por outra pessoa. Recarregue.');
      await audit(ctx, 'editar', 'operacoesFiscais', id, `Operação fiscal alterada: ${nome}`, opApi(atual), { nome, params: v.params });
      return id;
    }
    const novo = U.newId('opf');
    await q.run('INSERT INTO operacoesFiscais (id, tipo, nome, params, criadoEm, atualizadoEm, criadoPor) VALUES (?,?,?,?,?,?,?)', novo, tipo, nome, JSON.stringify(v.params), agora, agora, ctx.user.id);
    await audit(ctx, 'criar', 'operacoesFiscais', novo, `Operação fiscal criada: ${nome} (${ROTULO[tipo]})`, null, { nome, params: v.params });
    return novo;
  });
}

async function arquivarOperacao(ctx, id, restaurar) {
  return tx(async () => {
    const o = await q.one('SELECT * FROM operacoesFiscais WHERE id = ?', id); if (!o) throw U.notFound('Operação fiscal não encontrada.');
    await q.run('UPDATE operacoesFiscais SET ativo = ?, versao = versao + 1, atualizadoEm = ?, atualizadoPor = ? WHERE id = ?', restaurar ? 1 : 0, U.nowIso(), ctx.user.id, id);
    await audit(ctx, restaurar ? 'restaurar' : 'arquivar', 'operacoesFiscais', id, `Operação fiscal ${restaurar ? 'restaurada' : 'arquivada'}: ${o.nome}`);
  });
}

/* ------------------------------------------------------------------ notas ------------------------------------------------------------------ */

const notaApi = r => ({
  id: r.id, tipo: r.tipo, status: r.status, operacaoId: r.operacaoId, operacaoNome: r.operacaoNome, destNome: r.destNome, destDocumento: r.destDocumento, resumo: r.resumo, valor: U.fromC(r.valorC),
  ambiente: r.ambiente, tentativa: r.tentativa, serie: r.serie, numero: r.numero, chaveAcesso: r.chaveAcesso, protocolo: r.protocolo, ultimoCodigo: r.ultimoCodigo, ultimaMensagem: r.ultimaMensagem,
  enviadaEm: r.enviadaEm, autorizadaEm: r.autorizadaEm, canceladaEm: r.canceladaEm, cancelPendente: !!r.cancelPendente, cancelMotivo: r.cancelMotivo, criadoEm: r.criadoEm, atualizadoEm: r.atualizadoEm, versao: r.versao,
});

function resumoDe(tipo, spec) {
  if (tipo === 'NFSE') return String(spec.descricao).replace(/\s+/g, ' ').slice(0, 140);
  const n = spec.itens.length; return spec.itens[0].descricao.slice(0, 100) + (n > 1 ? ` (+ ${n - 1} ${n === 2 ? 'item' : 'itens'})` : '');
}

/** Valida o formulário e confere a operação. Devolve o que gravar. Lança 422 com erros por campo. */
async function prepararNota(tipo, d) {
  const v = tipo === 'NFSE' ? R.validarNfse(d) : R.validarNfe(d), erros = Object.assign({}, v.erros);
  let op = null;
  if (d.operacaoId) {
    op = await q.one('SELECT * FROM operacoesFiscais WHERE id = ?', d.operacaoId);
    if (!op || op.tipo !== tipo) erros.operacaoId = 'Operação fiscal não encontrada.';
    else if (!op.ativo) erros.operacaoId = 'Esta operação fiscal está arquivada.';
    else if (Object.keys(R.validarOperacao(tipo, json(op.params)).erros).length) erros.operacaoId = 'A tributação desta operação está incompleta. Revise-a em Operações fiscais.';
  }
  if (Object.keys(erros).length) throw U.invalid(erros);
  const dest = tipo === 'NFSE' ? { nome: v.spec.tomadorNome, doc: v.spec.tomadorDoc } : { nome: v.spec.destNome, doc: v.spec.destDoc };
  return { spec: v.spec, valorC: v.valorC, op, destNome: dest.nome, destDoc: dest.doc, resumo: resumoDe(tipo, v.spec) };
}

async function criarNota(ctx, d) {
  d = d || {}; if (!['NFE', 'NFSE'].includes(d.tipo)) throw U.invalid({ tipo: 'Escolha NF-e ou NFS-e.' });
  const p = await prepararNota(d.tipo, d);
  return tx(async () => {
    const id = U.newId('nf'), agora = U.nowIso();
    await q.run('INSERT INTO notasFiscais (id, tipo, operacaoId, operacaoNome, spec, destNome, destDocumento, resumo, valorC, criadoEm, atualizadoEm, criadoPor) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
      id, d.tipo, p.op.id, p.op.nome, JSON.stringify(p.spec), p.destNome, p.destDoc, p.resumo, p.valorC, agora, agora, ctx.user.id);
    await hist(ctx, id, 'rascunho', 'Rascunho criado.');
    await audit(ctx, 'criar', 'notasFiscais', id, `Rascunho de ${ROTULO[d.tipo]} criado para ${p.destNome}`);
    return id;
  });
}

async function atualizarNota(ctx, id, d) {
  d = d || {};
  const n = await q.one('SELECT * FROM notasFiscais WHERE id = ?', id); if (!n) throw U.notFound('Nota não encontrada.');
  if (!['RASCUNHO', 'REJEITADA'].includes(n.status)) throw U.conflict('Só rascunho ou nota rejeitada pode ser editada.');
  const p = await prepararNota(n.tipo, d);
  return tx(async () => {
    const r = await q.run(`UPDATE notasFiscais SET operacaoId = ?, operacaoNome = ?, spec = ?, destNome = ?, destDocumento = ?, resumo = ?, valorC = ?, versao = versao + 1, atualizadoEm = ?, atualizadoPor = ? WHERE id = ? AND versao = ? AND status IN ('RASCUNHO','REJEITADA')`,
      p.op.id, p.op.nome, JSON.stringify(p.spec), p.destNome, p.destDoc, p.resumo, p.valorC, U.nowIso(), ctx.user.id, id, +d.versao);
    if (!r.changes) throw U.conflict('Esta nota foi alterada por outra pessoa. Recarregue.');
    await hist(ctx, id, 'edição', n.status === 'REJEITADA' ? 'Corrigida após rejeição.' : 'Rascunho alterado.');
    await audit(ctx, 'editar', 'notasFiscais', id, `${ROTULO[n.tipo]} alterada (${n.status === 'REJEITADA' ? 'corrigida após rejeição' : 'rascunho'}): ${p.destNome}`);
  });
}

async function excluirRascunho(ctx, id) {
  return tx(async () => {
    const n = await q.one('SELECT * FROM notasFiscais WHERE id = ?', id); if (!n) throw U.notFound('Nota não encontrada.');
    if (n.status !== 'RASCUNHO' || n.enviadaEm || n.remoteId) throw U.conflict('Só rascunho que nunca foi enviado pode ser excluído. Nota que já foi ao ID Fiscal fica no histórico.');
    await q.run('DELETE FROM notasFiscaisHist WHERE notaId = ?', id); await q.run('DELETE FROM notasFiscais WHERE id = ?', id);
    await audit(ctx, 'excluir', 'notasFiscais', id, `Rascunho de ${ROTULO[n.tipo]} excluído: ${n.destNome}`);
  });
}

async function listarNotas(query) {
  const w = [], p = {};
  if (['NFE', 'NFSE'].includes(query.tipo)) { w.push('tipo = @tipo'); p.tipo = query.tipo; }
  if (query.status === 'EM_ABERTO') w.push("status IN ('RASCUNHO','ENVIANDO','AGUARDANDO_RETORNO','REJEITADA')");
  else if (query.status) { w.push('status = @status'); p.status = String(query.status); }
  const b = String(query.busca || '').trim();
  if (b) { const like = '%' + b.replace(/[%_\\]/g, x => '\\' + x) + '%'; p.b = like; const d = dig(b); w.push(`(sem_acento(destNome) LIKE sem_acento(@b) ESCAPE '\\' OR sem_acento(resumo) LIKE sem_acento(@b) ESCAPE '\\' OR sem_acento(chaveAcesso) LIKE sem_acento(@b) ESCAPE '\\'${d ? ' OR destDocumento LIKE @bd' : ''}${/^\d+$/.test(b) ? ' OR numero = @bn' : ''})`); if (d) p.bd = '%' + d + '%'; if (/^\d+$/.test(b)) p.bn = Number(b); }
  const ws = w.length ? 'WHERE ' + w.join(' AND ') : '', tam = Math.min(100, Math.max(1, parseInt(query.tamanho) || 30)), pag = Math.max(1, parseInt(query.pagina) || 1);
  const total = await q.val(`SELECT COUNT(*) FROM notasFiscais ${ws}`, ...(ws ? [p] : []));
  const rows = await q.all(`SELECT * FROM notasFiscais ${ws} ORDER BY criadoEm DESC, id DESC LIMIT @lim OFFSET @off`, Object.assign({}, p, { lim: tam, off: (pag - 1) * tam }));
  const cont = await q.all('SELECT status, COUNT(*) n FROM notasFiscais GROUP BY status');
  return { itens: rows.map(notaApi), total, pagina: pag, tamanho: tam, porStatus: Object.fromEntries(cont.map(r => [r.status, r.n])) };
}

async function obterNota(id) {
  const n = await q.one('SELECT * FROM notasFiscais WHERE id = ?', id); if (!n) throw U.notFound('Nota não encontrada.');
  const h = await q.all('SELECT ts, userNome, evento, detalhe FROM notasFiscaisHist WHERE notaId = ? ORDER BY id', id);
  return Object.assign(notaApi(n), { spec: json(n.spec), historico: h.map(x => ({ ts: x.ts, por: x.userNome, evento: x.evento, detalhe: x.detalhe })) });
}

/* ------------------------------------------------------------------ envio e estado vindo do ID Fiscal ------------------------------------------------------------------ */

function statusLocal(e) {
  if (e.status === 'CANCELADA') return 'CANCELADA';
  if (e.authorized === true && e.status === 'AUTORIZADA') return 'AUTORIZADA';   // só `authorized: true` vale
  if (e.status === 'REJEITADA' || e.status === 'FALHA') return 'REJEITADA';
  if (e.status === 'DENEGADA') return 'DENEGADA';
  return 'AGUARDANDO_RETORNO';   // recebida, processando, aguardando retorno — e "autorizada" sem a confirmação
}
const ST_NOME = { RASCUNHO: 'rascunho', ENVIANDO: 'enviando', AGUARDANDO_RETORNO: 'aguardando retorno', AUTORIZADA: 'autorizada', REJEITADA: 'rejeitada', DENEGADA: 'denegada', CANCELADA: 'cancelada' };

/** ÚNICA porta de entrada do estado remoto. Ordenada por versão: resposta atrasada nunca desfaz uma mais nova. */
async function aplicarEstado(ctx, notaId, e) {
  return tx(async () => {
    const n = await q.one('SELECT * FROM notasFiscais WHERE id = ?', notaId); if (!n) return null;
    if (n.remoteVersion > 0 && Number(e.version) < n.remoteVersion) return n.status;
    if (n.status === 'CANCELADA') return n.status;   // cancelada é final
    let novo = statusLocal(e);
    if (n.status === 'AUTORIZADA' && novo === 'AGUARDANDO_RETORNO') novo = 'AUTORIZADA';   // consulta tardia não "desautoriza"
    const ag = U.nowIso(), msg = (e.last && e.last.message) || null, cod = (e.last && e.last.code) || null;
    const sets = ['remoteId = ?', 'remoteStatus = ?', 'remoteVersion = ?', 'autorizada = ?', 'status = ?', 'serie = COALESCE(?, serie)', 'numero = COALESCE(?, numero)', 'chaveAcesso = COALESCE(?, chaveAcesso)', 'protocolo = COALESCE(?, protocolo)', 'ultimoCodigo = ?', 'ultimaMensagem = ?', 'versao = versao + 1', 'atualizadoEm = ?'];
    const par = [e.id, e.status, Number(e.version) || 0, novo === 'AUTORIZADA' ? 1 : 0, novo, e.series == null ? null : String(e.series), e.number == null ? null : Number(e.number), e.accessKey || null, e.protocol || null, cod, msg, ag];
    if (novo === 'AUTORIZADA' && !n.autorizadaEm) { sets.push('autorizadaEm = ?'); par.push(e.authorizedAt || ag); }
    if (novo === 'CANCELADA') { sets.push('canceladaEm = ?', 'cancelPendente = 0'); par.push(e.cancelledAt || ag); }
    await q.run(`UPDATE notasFiscais SET ${sets.join(', ')} WHERE id = ?`, ...par, notaId);
    if (novo !== n.status || (novo === 'REJEITADA' && msg !== n.ultimaMensagem)) {
      const quem = novo === 'AUTORIZADA' ? `Autorizada pelo ID Fiscal${e.number != null ? ` (nº ${e.number}, série ${e.series})` : ''}.` : novo === 'CANCELADA' ? 'Cancelamento confirmado pelo ID Fiscal.' : `Situação: ${ST_NOME[novo]}${msg ? ' — ' + msg : ''}${cod ? ` [${cod}]` : ''}`;
      await hist(ctx, notaId, ST_NOME[novo], quem);
      if (['AUTORIZADA', 'CANCELADA', 'REJEITADA', 'DENEGADA'].includes(novo)) await audit(ctx, novo === 'AUTORIZADA' ? 'emitir' : novo === 'CANCELADA' ? 'cancelar' : 'rejeitar', 'notasFiscais', notaId, `${ROTULO[n.tipo]} ${ST_NOME[novo]}${e.number != null ? ' nº ' + e.number : ''}: ${n.destNome}`);
    }
    return novo;
  });
}

/** Mantém o cadastro do emitente no ID Fiscal igual ao daqui antes de cada nota (o emitente não viaja dentro da nota). */
async function garantirEmpresa(c, cli) {
  const corpo = R.corpoEmpresa(c), h = sha(JSON.stringify(corpo));
  if (h === c.syncHash) return;
  try { await cli.atualizarEmpresa(c.idFiscalCompanyId, corpo); } catch (e) { throw traduzir(e); }
  await q.run("UPDATE fiscalConfig SET syncHash = ? WHERE id = 'main'", h);
}

/** Faz (ou refaz, com a mesma chave e o mesmo corpo) a chamada de criação ao ID Fiscal e aplica o que voltar. Nunca lança por erro do ID Fiscal. */
async function transmitir(ctx, notaId) {
  const n = await q.one('SELECT * FROM notasFiscais WHERE id = ?', notaId), c = await cfgRow(), cli = clienteDe(c);
  if (!n || !cli || !c.idFiscalCompanyId) return { incerto: true, mensagem: 'Conexão com o ID Fiscal indisponível.' };
  const chave = `imperio:${n.tipo.toLowerCase()}:${n.id}:c${n.tentativa}`, corpo = json(n.requestPayload);
  try {
    const r = await cli.criarEmissao(DOC[n.tipo], { companyId: c.idFiscalCompanyId, externalRef: n.id, environment: n.ambiente, data: corpo }, chave);
    const st = await aplicarEstado(ctx, n.id, r.emissao);
    return { status: st, repetida: r.repetida };
  } catch (e) {
    if (e instanceof IdFiscalIndisponivel) {   // resultado desconhecido: fica ENVIANDO; o reenvio consulta antes
      await q.run("UPDATE notasFiscais SET ultimaMensagem = ?, atualizadoEm = ? WHERE id = ?", e.message, U.nowIso(), n.id);
      await hist(ctx, n.id, 'incerto', e.message);
      return { incerto: true, mensagem: e.message };
    }
    if (e instanceof IdFiscalErro) {
      if (e.status === 409 && e.code === 'request_in_progress') return { incerto: true, mensagem: 'O ID Fiscal ainda está processando esta nota. Atualize a situação em instantes.' };
      const definitiva = [400, 409, 422].includes(e.status);   // regra de negócio/validação: a nota foi recusada
      const novo = definitiva ? 'REJEITADA' : 'RASCUNHO';        // 401/403/404 = problema de configuração, não rejeição fiscal: volta a rascunho
      await tx(async () => {
        await q.run('UPDATE notasFiscais SET status = ?, ultimoCodigo = ?, ultimaMensagem = ?, versao = versao + 1, atualizadoEm = ? WHERE id = ? AND status = ?', novo, e.code, e.message, U.nowIso(), n.id, 'ENVIANDO');
        await hist(ctx, n.id, definitiva ? 'rejeitada' : 'não enviada', `${e.message} [${e.code}]`);
        if (definitiva) await audit(ctx, 'rejeitar', 'notasFiscais', n.id, `${ROTULO[n.tipo]} recusada pelo ID Fiscal: ${e.message}`);
      });
      return { status: novo, mensagem: traduzir(e).message };
    }
    throw e;
  }
}

async function emitir(ctx, id, d) {
  d = d || {};
  const c = await cfgRow(), pend = pendencias(c);
  if (pend.length) throw U.conflict('Emissão indisponível: ' + pend[0]);
  const cli = clienteDe(c);
  let n = await q.one('SELECT * FROM notasFiscais WHERE id = ?', id); if (!n) throw U.notFound('Nota não encontrada.');
  if (c.ambiente === 'PRODUCAO' && d.confirmarProducao !== true) throw U.invalid({ confirmarProducao: 'Confirme a emissão em PRODUÇÃO: a nota terá valor fiscal.' });
  if (n.status === 'ENVIANDO') {   // retomada: consulta por externalRef antes de repetir
    try { const achada = await cli.acharPorReferencia(n.id, DOC[n.tipo]); if (achada) { await aplicarEstado(ctx, n.id, achada); return obterNota(id); } } catch (e) { throw traduzir(e); }
    const r = await transmitir(ctx, id); const nota = await obterNota(id); nota.aviso = r.mensagem || null; return nota;
  }
  if (!['RASCUNHO', 'REJEITADA'].includes(n.status)) throw U.conflict(`A nota está ${ST_NOME[n.status]} e não pode ser enviada.`);
  // monta o corpo agora, com a operação como está HOJE (o retrato fica congelado em requestPayload)
  const spec = json(n.spec), op = await q.one('SELECT * FROM operacoesFiscais WHERE id = ?', n.operacaoId);
  const form = Object.assign({}, spec, { operacaoId: n.operacaoId, tipo: n.tipo });
  const p = await prepararNota(n.tipo, form);   // revalida tudo (formulário e operação) — lança 422 com o campo
  const corpo = n.tipo === 'NFSE' ? R.corpoNfse(p.spec, { id: op.id, nome: op.nome, params: json(op.params) }) : R.corpoNfe(p.spec, { id: op.id, nome: op.nome, params: json(op.params) });
  await garantirEmpresa(c, cli);
  await tx(async () => {   // claim atômico: só um clique passa de RASCUNHO/REJEITADA para ENVIANDO
    const r = await q.run(`UPDATE notasFiscais SET status = 'ENVIANDO', tentativa = CASE WHEN status = 'REJEITADA' THEN tentativa + 1 ELSE tentativa END, requestPayload = ?, ambiente = ?, enviadaEm = ?, remoteId = NULL, remoteStatus = NULL, remoteVersion = 0, ultimoCodigo = NULL, ultimaMensagem = NULL, versao = versao + 1, atualizadoEm = ?, atualizadoPor = ? WHERE id = ? AND status IN ('RASCUNHO','REJEITADA') AND versao = ?`,
      JSON.stringify(corpo), c.ambiente, U.nowIso(), U.nowIso(), ctx.user.id, id, n.versao);
    if (!r.changes) throw U.conflict('Esta nota já está sendo enviada ou foi alterada. Atualize a tela.');
    await hist(ctx, id, 'envio', `Enviada ao ID Fiscal em ${c.ambiente === 'PRODUCAO' ? 'PRODUÇÃO' : 'homologação'}.`);
    await audit(ctx, 'enviar', 'notasFiscais', id, `${ROTULO[n.tipo]} enviada ao ID Fiscal (${c.ambiente === 'PRODUCAO' ? 'produção' : 'homologação'}): ${n.destNome}`);
  });
  const r = await transmitir(ctx, id), nota = await obterNota(id); nota.aviso = r.mensagem || null; return nota;
}

/** Relê o estado no ID Fiscal (consulta a autoridade quando a nota ainda está em andamento). */
async function atualizarSituacao(ctx, id) {
  const n = await q.one('SELECT * FROM notasFiscais WHERE id = ?', id); if (!n) throw U.notFound('Nota não encontrada.');
  const c = await cfgRow(), cli = clienteDe(c);
  if (!cli) throw U.conflict('Conexão com o ID Fiscal não configurada.');
  if (n.status === 'RASCUNHO' && !n.remoteId) return obterNota(id);
  try {
    let e = null;
    if (n.remoteId) {
      if (EM_VOO.includes(n.status) || n.cancelPendente) { try { await cli.consultar(n.remoteId); } catch (er) { if (!(er instanceof IdFiscalErro) && !(er instanceof IdFiscalIndisponivel)) throw er; } }
      e = await cli.obterEmissao(n.remoteId);
    } else e = await cli.acharPorReferencia(n.id, DOC[n.tipo]);
    if (e) await aplicarEstado(ctx, id, e);
    else if (n.status === 'ENVIANDO') await hist(ctx, id, 'consulta', 'O ID Fiscal ainda não tem esta nota. Use "Enviar" para repetir com a mesma chave.');
  } catch (er) { throw traduzir(er); }
  return obterNota(id);
}

async function cancelar(ctx, id, motivo) {
  motivo = R.txt(motivo, 255);
  if (motivo.length < 15) throw U.invalid({ motivo: 'Informe a justificativa do cancelamento (15 a 255 caracteres).' });
  const n = await q.one('SELECT * FROM notasFiscais WHERE id = ?', id); if (!n) throw U.notFound('Nota não encontrada.');
  if (n.status !== 'AUTORIZADA' || !n.remoteId) throw U.conflict('Só nota autorizada pode ser cancelada.');
  const c = await cfgRow(), cli = clienteDe(c); if (!cli) throw U.conflict('Conexão com o ID Fiscal não configurada.');
  // clique repetido reaproveita a chave (mesmo evento); nova tentativa só depois de uma recusa registrada
  const { t: tent, m: motivoUsado } = await tx(async () => {
    const x = await q.one('SELECT cancelTentativa, cancelPendente, cancelMotivo FROM notasFiscais WHERE id = ?', id);
    if (x.cancelPendente) return { t: x.cancelTentativa, m: x.cancelMotivo };
    const t = x.cancelTentativa + 1;
    await q.run('UPDATE notasFiscais SET cancelTentativa = ?, cancelPendente = 1, cancelMotivo = ?, versao = versao + 1, atualizadoEm = ?, atualizadoPor = ? WHERE id = ?', t, motivo, U.nowIso(), ctx.user.id, id);
    await hist(ctx, id, 'cancelamento pedido', motivo); await audit(ctx, 'cancelar', 'notasFiscais', id, `Cancelamento pedido da ${ROTULO[n.tipo]} nº ${n.numero}: ${motivo}`);
    return { t, m: motivo };
  });
  try {
    const e = await cli.evento(n.remoteId, 'cancelar', { reason: motivoUsado }, `imperio:${n.tipo.toLowerCase()}:${n.id}:cancel${tent}`);
    await aplicarEstado(ctx, id, e);
  } catch (er) {
    if (er instanceof IdFiscalErro) {
      await tx(async () => { await q.run('UPDATE notasFiscais SET cancelPendente = 0, ultimaMensagem = ?, ultimoCodigo = ?, atualizadoEm = ? WHERE id = ?', er.message, er.code, U.nowIso(), id); await hist(ctx, id, 'cancelamento recusado', `${er.message} [${er.code}]`); });
    } else if (er instanceof IdFiscalIndisponivel) await hist(ctx, id, 'incerto', 'Cancelamento enviado, sem resposta. Atualize a situação para confirmar.');
    throw traduzir(er);
  }
  return obterNota(id);
}

async function xmlDaNota(id, pdf = false) {
  const n = await q.one('SELECT * FROM notasFiscais WHERE id = ?', id); if (!n) throw U.notFound('Nota não encontrada.');
  if (!n.remoteId || !['AUTORIZADA', 'CANCELADA'].includes(n.status)) throw U.conflict('O XML só existe para nota autorizada.');
  const cli = clienteDe(await cfgRow()); if (!cli) throw U.conflict('Conexão com o ID Fiscal não configurada.');
  if (pdf && n.tipo !== 'NFE') throw U.conflict('O DANFE está disponível apenas para NF-e.');
  const chave = n.chaveAcesso || n.numero || n.id;
  let corpo;
  try { corpo = await cli.xml(n.remoteId); } catch (e) { throw traduzir(e); }
  if (pdf) return require('./danfe').pdfNota({ xml: corpo, tipo: n.tipo, chave, situacao: n.status === 'CANCELADA' ? 'Cancelada' : 'Autorizada' });
  return { nome: `${n.tipo === 'NFE' ? 'nfe' : 'nfse'}-${chave}.xml`, corpo };
}

/** Tarefa de fundo: relê no ID Fiscal as notas em andamento (resultado incerto, processando, cancelamento pendente). Nunca lança. */
async function reconciliar() {
  try {
    const c = await cfgRow(); if (!clienteDe(c) || !c.idFiscalCompanyId) return 0;
    const desde = new Date(Date.now() - 5 * 864e5).toISOString();
    const lista = await q.all("SELECT id FROM notasFiscais WHERE (status IN ('ENVIANDO','AGUARDANDO_RETORNO') OR cancelPendente = 1) AND COALESCE(enviadaEm, criadoEm) >= ? ORDER BY atualizadoEm LIMIT 20", desde);
    let n = 0;
    for (const { id } of lista) { try { await atualizarSituacao(null, id); n++; } catch (e) { log.error('reconciliação fiscal falhou', { id, erro: e.message }); } }
    return n;
  } catch (e) { log.error('reconciliação fiscal falhou', { erro: e.message }); return 0; }
}

module.exports = { deps, obterConfig, meta, salvarConfig, testarConexao, provisionar, definirAmbiente, listarOperacoes, salvarOperacao, arquivarOperacao, criarNota, atualizarNota, excluirRascunho, listarNotas, obterNota, emitir, atualizarSituacao, cancelar, xmlDaNota, reconciliar, statusLocal };
