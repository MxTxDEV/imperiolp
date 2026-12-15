'use strict';
// Cliente ÚNICO do ID Fiscal (só no servidor). Duas regras herdadas do Construsil e do Sistema de Locação:
//  - timeout, 5xx, 429 e falha de rede = resultado DESCONHECIDO (IdFiscalIndisponivel): quem chama repete com a MESMA Idempotency-Key;
//  - 4xx é resposta definitiva (IdFiscalErro), com o código e a mensagem originais.
// `fetchImpl` é injetável: os testes usam um servidor HTTP de verdade que imita o ID Fiscal.

class IdFiscalIndisponivel extends Error { constructor(msg) { super(msg); this.name = 'IdFiscalIndisponivel'; } }
class IdFiscalErro extends Error {
  constructor(status, code, message, details) { super(message); this.name = 'IdFiscalErro'; this.status = status; this.code = code; this.details = details; }
}

/** Normaliza e valida o endereço: só http(s), sem usuário/senha, sem parâmetros. */
function normalizarUrl(s) {
  let u; try { u = new URL(String(s || '').trim()); } catch (_) { return null; }
  if (!['http:', 'https:'].includes(u.protocol) || u.username || u.password || u.search || u.hash) return null;
  return (u.origin + u.pathname).replace(/\/+$/, '');
}

class IdFiscalClient {
  constructor({ baseUrl, apiKey, timeoutMs = 15000, fetchImpl }) { this.baseUrl = baseUrl; this.apiKey = apiKey; this.timeoutMs = timeoutMs; this.fetchImpl = fetchImpl || fetch; }

  async request(method, path, { body, idempotencyKey, raw } = {}) {
    const h = { Authorization: 'Bearer ' + this.apiKey, Accept: 'application/json' };
    if (body !== undefined) h['Content-Type'] = 'application/json';
    if (idempotencyKey) h['Idempotency-Key'] = idempotencyKey;
    let res;
    try { res = await this.fetchImpl(this.baseUrl + path, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(this.timeoutMs), redirect: 'error' }); }
    catch (_) { throw new IdFiscalIndisponivel('O ID Fiscal não respondeu a tempo. A solicitação será repetida com a mesma chave de idempotência.'); }
    if (res.status >= 500 || res.status === 429) throw new IdFiscalIndisponivel(`O ID Fiscal está indisponível no momento (HTTP ${res.status}).`);
    if (raw && res.ok) return { status: res.status, data: Buffer.from(await res.arrayBuffer()), headers: res.headers };
    const texto = await res.text(); let json = null; try { json = texto ? JSON.parse(texto) : null; } catch (_) { json = null; }
    if (!res.ok) { const er = json && json.error; throw new IdFiscalErro(res.status, (er && er.code) || 'http_error', (er && er.message) || `Erro ${res.status} do ID Fiscal.`, er && er.details); }
    return { status: res.status, data: json, headers: res.headers };
  }

  /* emissões */
  async criarEmissao(docType, body, idempotencyKey) { const r = await this.request('POST', `/v1/${docType}`, { body, idempotencyKey }); return { emissao: r.data, repetida: r.headers.get('idempotent-replayed') === 'true' }; }
  async obterEmissao(id) { return (await this.request('GET', `/v1/emissoes/${encodeURIComponent(id)}`)).data; }
  async acharPorReferencia(externalRef, docType) {
    const q = new URLSearchParams({ externalRef, limit: '5' }); if (docType) q.set('docType', docType);
    const r = await this.request('GET', `/v1/emissoes?${q}`); return (r.data && r.data.data && r.data.data[0]) || null;
  }
  async consultar(id) { return (await this.request('POST', `/v1/emissoes/${encodeURIComponent(id)}/consultar`)).data; }
  async evento(id, tipo, body, idempotencyKey) { return (await this.request('POST', `/v1/emissoes/${encodeURIComponent(id)}/${tipo}`, { body, idempotencyKey })).data; }
  async xml(id) { return (await this.request('GET', `/v1/emissoes/${encodeURIComponent(id)}/xml`, { raw: true })).data.toString('utf8'); }

  /* empresas / provisionamento */
  async listarEmpresas() { return ((await this.request('GET', '/v1/empresas')).data || {}).data || []; }
  async acharEmpresa(documento) { const d = String(documento).replace(/\D/g, ''); return (await this.listarEmpresas()).find(c => c.document === d) || null; }
  async criarEmpresa(body) { return (await this.request('POST', '/v1/empresas', { body })).data; }
  async atualizarEmpresa(id, body) { await this.request('PATCH', `/v1/empresas/${encodeURIComponent(id)}`, { body }); }
  async enviarCertificado(id, body) { await this.request('PUT', `/v1/empresas/${encodeURIComponent(id)}/certificado`, { body }); }
  async configurarDocumento(id, docType, body) { return (await this.request('PUT', `/v1/empresas/${encodeURIComponent(id)}/configuracoes/${docType}`, { body })).data; }
  async definirAmbiente(id, docType, environment) { await this.request('POST', `/v1/empresas/${encodeURIComponent(id)}/configuracoes/${docType}/ambiente`, { body: { environment } }); }
  async semearNumeracao(id, body) { return (await this.request('POST', `/v1/empresas/${encodeURIComponent(id)}/sequencias`, { body })).data; }
}

module.exports = { IdFiscalClient, IdFiscalIndisponivel, IdFiscalErro, normalizarUrl };
