'use strict';
// ID Fiscal SIMULADO: um servidor HTTP de verdade, com o mesmo formato de rotas e respostas que o cliente do Império usa (lido do cliente do Construsil).
// Passar nestes testes NÃO é validação oficial: nunca falou com SEFAZ/prefeitura. `modo` controla o comportamento da próxima emissão.
const http = require('http');

function criar(chave = 'chave-de-teste-123456') {
  const S = { empresas: [], emissoes: [], chaves: new Map(), certs: [], seq: 1, modo: 'autoriza', chamadas: [], ambientes: {}, sementes: [] };
  const json = (res, st, obj, h) => { res.writeHead(st, Object.assign({ 'content-type': 'application/json' }, h)); res.end(JSON.stringify(obj)); };
  const erro = (res, st, code, message) => json(res, st, { error: { code, message } });
  const snap = e => ({ id: e.id, externalRef: e.externalRef, docType: e.docType, companyId: e.companyId, environment: e.environment, status: e.status, authorized: e.authorized, inFlight: !e.authorized && ['RECEBIDA', 'PROCESSANDO'].includes(e.status), series: e.series, number: e.number, accessKey: e.accessKey, protocol: e.protocol, last: e.last, version: e.version, authorizedAt: e.authorizedAt, cancelledAt: e.cancelledAt });
  const autorizar = e => { e.status = 'AUTORIZADA'; e.authorized = true; e.number = e.number || S.seq++; e.series = '1'; e.accessKey = String(e.docType === 'NFE' ? 35 : 41).padEnd(44, '1').slice(0, 44); e.protocol = '1' + String(e.number).padStart(14, '0'); e.authorizedAt = new Date().toISOString(); e.version++; e.last = { code: '100', message: 'Autorizado' }; };
  const srv = http.createServer((req, res) => {
    const partes = []; req.on('data', c => partes.push(c));
    req.on('end', () => {
      const corpo = partes.length ? JSON.parse(Buffer.concat(partes).toString('utf8')) : null, url = new URL(req.url, 'http://x'), p = url.pathname;
      S.chamadas.push({ metodo: req.method, caminho: p + url.search, corpo, chave: req.headers['idempotency-key'] || null });
      if (req.headers.authorization !== 'Bearer ' + chave) return erro(res, 401, 'unauthorized', 'Chave de API inválida.');
      let m;
      if (req.method === 'GET' && p === '/v1/empresas') return json(res, 200, { data: S.empresas });
      if (req.method === 'POST' && p === '/v1/empresas') { const e = { id: 'emp_' + (S.empresas.length + 1), document: corpo.document, corpo }; S.empresas.push(e); return json(res, 201, e); }
      if ((m = p.match(/^\/v1\/empresas\/([^/]+)$/)) && req.method === 'PATCH') { const e = S.empresas.find(x => x.id === m[1]); if (!e) return erro(res, 404, 'not_found', 'Empresa não encontrada.'); Object.assign(e.corpo, corpo); return json(res, 200, e); }
      if ((m = p.match(/^\/v1\/empresas\/([^/]+)\/certificado$/)) && req.method === 'PUT') { S.certs.push({ empresa: m[1], tamanho: corpo.fileBase64.length, senha: corpo.password }); return json(res, 200, { ok: true }); }
      if ((m = p.match(/^\/v1\/empresas\/([^/]+)\/configuracoes\/(\w+)$/)) && req.method === 'PUT') return json(res, 200, { docType: m[2], environment: S.ambientes[m[2]] || 'HOMOLOGACAO' });
      if ((m = p.match(/^\/v1\/empresas\/([^/]+)\/configuracoes\/(\w+)\/ambiente$/)) && req.method === 'POST') { if (S.recusaProducao && corpo.environment === 'PRODUCAO') return erro(res, 409, 'production_not_enabled', 'Produção não liberada neste ID Fiscal.'); S.ambientes[m[2]] = corpo.environment; return json(res, 200, { ok: true }); }
      if ((m = p.match(/^\/v1\/empresas\/([^/]+)\/sequencias$/)) && req.method === 'POST') { S.sementes.push(corpo); return json(res, 200, { nextNumber: corpo.nextNumber, advanced: true }); }
      if ((m = p.match(/^\/v1\/(nfes|nfses)$/)) && req.method === 'POST') {
        const chaveIdem = req.headers['idempotency-key']; if (!chaveIdem || !/^[A-Za-z0-9._:-]{8,128}$/.test(chaveIdem)) return erro(res, 400, 'invalid_idempotency_key', 'Idempotency-Key inválida.');
        if (S.chaves.has(chaveIdem)) return json(res, 200, snap(S.chaves.get(chaveIdem)), { 'idempotent-replayed': 'true' });
        if (S.modo === 'rejeita') return erro(res, 422, 'validation_failed', 'NCM inexistente na tabela da SEFAZ.');
        if (S.modo === '500') return erro(res, 503, 'unavailable', 'fora do ar');
        const e = { id: 'em_' + (S.emissoes.length + 1), externalRef: corpo.externalRef, docType: m[1] === 'nfes' ? 'NFE' : 'NFSE', companyId: corpo.companyId, environment: corpo.environment || 'HOMOLOGACAO', status: 'RECEBIDA', authorized: false, version: 1, last: { code: null, message: null }, corpo };
        S.emissoes.push(e); S.chaves.set(chaveIdem, e);
        if (S.modo === 'autoriza' || S.modo === 'queda') autorizar(e); else if (S.modo === 'processa') { e.status = 'PROCESSANDO'; e.version++; } else if (S.modo === 'autorizada-sem-flag') { e.status = 'AUTORIZADA'; e.authorized = false; e.version++; }
        if (S.modo === 'queda') { req.socket.destroy(); return; }   // criou, mas a resposta se perde
        return json(res, 201, snap(e));
      }
      if (req.method === 'GET' && p === '/v1/emissoes') { const r = url.searchParams.get('externalRef'); return json(res, 200, { data: S.emissoes.filter(e => e.externalRef === r).map(snap) }); }
      if ((m = p.match(/^\/v1\/emissoes\/([^/]+)$/)) && req.method === 'GET') { const e = S.emissoes.find(x => x.id === m[1]); return e ? json(res, 200, snap(e)) : erro(res, 404, 'not_found', 'Emissão não encontrada.'); }
      if ((m = p.match(/^\/v1\/emissoes\/([^/]+)\/consultar$/)) && req.method === 'POST') { const e = S.emissoes.find(x => x.id === m[1]); if (e && ['PROCESSANDO', 'RECEBIDA'].includes(e.status) && S.modo === 'processa') autorizar(e); if (e && e.cancelando) { e.status = 'CANCELADA'; e.cancelledAt = new Date().toISOString(); e.version++; } return json(res, 200, snap(e)); }
      if ((m = p.match(/^\/v1\/emissoes\/([^/]+)\/cancelar$/)) && req.method === 'POST') {
        const e = S.emissoes.find(x => x.id === m[1]); if (!e) return erro(res, 404, 'not_found', 'Emissão não encontrada.');
        if (S.recusaCancelamento) return erro(res, 422, 'cancel_refused', 'Prazo de cancelamento expirado.');
        if (S.modoCancel === 'assincrono') { e.cancelando = true; e.version++; return json(res, 202, snap(e)); }
        e.status = 'CANCELADA'; e.cancelledAt = new Date().toISOString(); e.version++; return json(res, 200, snap(e));
      }
      if ((m = p.match(/^\/v1\/emissoes\/([^/]+)\/xml$/)) && req.method === 'GET') { const e = S.emissoes.find(x => x.id === m[1]); res.writeHead(200, { 'content-type': 'application/xml' }); return res.end(e.docType === 'NFE' ? require('./recebidas').xml : `<?xml version="1.0"?><nota id="${e.id}"/>`); }
      return erro(res, 404, 'not_found', 'Rota desconhecida.');
    });
  });
  return new Promise(r => srv.listen(0, '127.0.0.1', () => r(Object.assign(S, { chave, url: 'http://127.0.0.1:' + srv.address().port, fechar: () => new Promise(f => { srv.closeAllConnections && srv.closeAllConnections(); srv.close(f); }) }))));
}
module.exports = { criar };
