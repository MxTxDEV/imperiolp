'use strict';
// Notas fiscais pelo ID Fiscal. O ID Fiscal aqui é SIMULADO (tests/helpers/idfiscal-fake.js): passar nestes testes não é validação oficial.
const test = require('node:test'); const assert = require('node:assert/strict');
const { subir, U } = require('./helpers');
const { criar } = require('./helpers/idfiscal-fake');
const fiscal = require('../server/services/fiscal');
const db = require('../server/db');

const EMITENTE = { documento: '11222333000181', razao: 'Império Negócios Imobiliários Ltda', fantasia: 'Império', ie: '123456789110', im: '998877', regime: 'SIMPLES_NACIONAL', cep: '01310100', logradouro: 'Avenida Paulista', numero: '1000', bairro: 'Bela Vista', municipio: 'São Paulo', ibge: '3550308', uf: 'SP', telefone: '1130001000', email: 'fiscal@imperio.example.com' };
const OP_NFSE = { cTribNac: '070201', tribISSQN: '1', tpRetISSQN: '1', pAliq: '2.00', opSimpNac: '3', regApTribSN: '1', regEspTrib: '0' };
const OP_NFE = { naturezaOperacao: 'Venda de mercadoria', cfopInState: '5102', cfopOutState: '6102', taxParams: { icms: { kind: 'CSOSN', csosn: '102', origin: '0' }, pis: { cst: '49', rate: 0 }, cofins: { cst: '49', rate: 0 }, ibsCbs: { cst: '000', cClassTrib: '000001', pIbsUf: 0.1, pIbsMun: 0, pCbs: 0.9 } } };
const NFSE = op => ({ tipo: 'NFSE', operacaoId: op, tomadorDoc: '529.982.247-25', tomadorNome: 'Maria Souza', tomadorEmail: 'maria@example.com', descricao: 'Intermediação na venda do apartamento 101', localIbge: '3550308', competencia: U.hoje(), valor: 1500, infoAdicional: 'Ref. contrato 7' });
const NFE = op => ({ tipo: 'NFE', operacaoId: op, destDoc: '11.444.777/0001-61', destNome: 'Construtora Alfa Ltda', destIE: '', destCep: '01001-000', destLogradouro: 'Praça da Sé', destNumero: '10', destBairro: 'Sé', destMunicipio: 'São Paulo', destIbge: '3550308', destUf: 'SP', freteModo: '9',
  itens: [{ codigo: 'CIM50', descricao: 'Cimento CP-II 50kg', ncm: '25232910', unidade: 'SC', qtd: 100, preco: 36.9 }, { codigo: 'ARE', descricao: 'Areia média', ncm: '25051000', unidade: 'M3', qtd: 2.5, preco: 118.333 }] });

test('notas fiscais: configuração, operações e emissão pelo ID Fiscal', async t => {
  const S = await subir(); const { admin, ok } = S; const F = await criar();
  t.after(async () => { await S.fechar(); await F.fechar(); });
  let cfg, opNfse, opNfe;

  await t.test('configuração: conexão cifrada, chave nunca volta, emitente validado', async () => {
    const r = await admin.put('/api/fiscal/config', { url: F.url, apiKey: F.chave, emitente: Object.assign({}, EMITENTE, { documento: '11222333000100' }), versao: 0 });
    assert.equal(r.status, 422); assert.ok(r.dados.erros['emitente.documento'], 'CNPJ inválido recusado');
    assert.equal((await admin.put('/api/fiscal/config', { url: 'ftp://x', apiKey: F.chave, emitente: EMITENTE, versao: 0 })).status, 422);
    cfg = await ok(admin.put('/api/fiscal/config', { url: F.url, apiKey: F.chave, emitente: EMITENTE, versao: 0 }));
    assert.equal(cfg.chaveConfigurada, true); assert.equal(cfg.chaveFinal, '••••' + F.chave.slice(-4)); assert.equal(cfg.pronto, false, 'falta cadastrar o emitente no ID Fiscal');
    const bruto = JSON.stringify((await admin.get('/api/fiscal/config')).dados); assert.ok(!bruto.includes(F.chave), 'a chave de API não pode aparecer na resposta');
    const guardado = await db.q.one("SELECT * FROM fiscalConfig WHERE id = 'main'"); assert.ok(guardado.apiKeyEnc.startsWith('v1:') && !guardado.apiKeyEnc.includes(F.chave), 'guardada cifrada');
    assert.equal((await admin.put('/api/fiscal/config', { url: F.url, emitente: EMITENTE, versao: 0 })).status, 409, 'versão antiga é recusada');
    assert.equal((await ok(admin.put('/api/fiscal/config', { url: F.url, emitente: EMITENTE, versao: cfg.versao }))).chaveConfigurada, true, 'sem chave nova mantém a guardada');
    cfg = (await admin.get('/api/fiscal/config')).dados;
  });

  await t.test('conexão: testar e cadastrar o emitente (certificado vai ao ID Fiscal e não fica guardado)', async () => {
    const teste = await ok(admin.post('/api/fiscal/config/testar')); assert.equal(teste.ok, true); assert.equal(teste.emitenteCadastrado, false);
    assert.equal((await admin.post('/api/fiscal/config/provisionar', { certificado: 'AAAA', senha: '' })).status, 422, 'certificado sem senha');
    const pfx = Buffer.from('conteudo-pfx-de-teste').toString('base64');
    const c = await ok(admin.post('/api/fiscal/config/provisionar', { certificado: pfx, senha: 'segredo123', proximaNfe: 150, proximaNfse: 20 }));
    assert.equal(c.provisionado, true); assert.equal(c.pronto, true); assert.equal(F.empresas.length, 1); assert.equal(F.empresas[0].corpo.taxRegime, 'SIMPLES_NACIONAL'); assert.equal(F.empresas[0].corpo.cityIbgeCode, '3550308');
    assert.equal(F.certs.length, 1); assert.equal(F.certs[0].senha, 'segredo123');
    assert.deepEqual(F.sementes.map(s => [s.docType, s.nextNumber]), [['NFE', 150], ['NFSE', 20]]);
    const tudo = JSON.stringify(await db.q.all('SELECT * FROM fiscalConfig')); assert.ok(!tudo.includes(pfx) && !tudo.includes('segredo123'), 'certificado e senha não são guardados');
    assert.equal((await ok(admin.post('/api/fiscal/config/testar'))).emitenteCadastrado, true);
  });

  await t.test('operações fiscais: a tributação nunca é deduzida', async () => {
    const ruim = await admin.post('/api/fiscal/operacoes', { tipo: 'NFSE', nome: 'Serviço', params: { cTribNac: '123' } });
    assert.equal(ruim.status, 422); assert.ok(ruim.dados.erros['params.cTribNac'] && ruim.dados.erros['params.tribISSQN'] && ruim.dados.erros['params.opSimpNac']);
    const ruimNfe = await admin.post('/api/fiscal/operacoes', { tipo: 'NFE', nome: 'Venda', params: Object.assign({}, OP_NFE, { taxParams: Object.assign({}, OP_NFE.taxParams, { ibsCbs: { cst: '000', cClassTrib: '000001' } }) }) });
    assert.equal(ruimNfe.status, 422); assert.ok(ruimNfe.dados.erros['params.ibsCbsRates'], 'CST 000 exige as três alíquotas de IBS/CBS');
    opNfse = (await ok(admin.post('/api/fiscal/operacoes', { tipo: 'NFSE', nome: 'Intermediação imobiliária', params: OP_NFSE }))).id;
    opNfe = (await ok(admin.post('/api/fiscal/operacoes', { tipo: 'NFE', nome: 'Venda de material', params: OP_NFE }))).id;
    assert.equal((await admin.post('/api/fiscal/operacoes', { tipo: 'NFSE', nome: 'INTERMEDIAçãO imobiliária', params: OP_NFSE })).status, 409, 'nome repetido');
    assert.equal((await admin.get('/api/fiscal/operacoes?tipo=NFE')).dados.length, 1);
  });

  await t.test('NFS-e: validação por campo, emissão, só authorized:true vale, XML e histórico', async () => {
    const ruim = await admin.post('/api/fiscal/notas', Object.assign(NFSE(opNfse), { tomadorDoc: '111.111.111-11', valor: 0, localIbge: '123', competencia: '2026-02-30' }));
    assert.equal(ruim.status, 422); for (const k of ['tomadorDoc', 'valor', 'localIbge', 'competencia']) assert.ok(ruim.dados.erros[k], k);
    const id = (await ok(admin.post('/api/fiscal/notas', NFSE(opNfse)))).id;
    let n = (await ok(admin.get('/api/fiscal/notas/' + id))); assert.equal(n.status, 'RASCUNHO'); assert.equal(n.valor, 1500); assert.equal(n.destDocumento, '52998224725');
    n = await ok(admin.post(`/api/fiscal/notas/${id}/emitir`)); assert.equal(n.status, 'AUTORIZADA'); assert.ok(n.numero > 0 && n.chaveAcesso && n.autorizadaEm);
    const env = F.chamadas.filter(c => c.metodo === 'POST' && c.caminho === '/v1/nfses').pop();
    assert.equal(env.chave, `imperio:nfse:${id}:c1`); assert.equal(env.corpo.externalRef, id); assert.equal(env.corpo.environment, 'HOMOLOGACAO'); assert.equal(env.corpo.companyId, 'emp_1');
    assert.equal(env.corpo.data.amount, '1500.00'); assert.equal(env.corpo.data.taker.document, '52998224725'); assert.equal(env.corpo.data.service.locationIbgeCode, '3550308'); assert.equal(env.corpo.data.operation.params.cTribNac, '070201');
    assert.ok(!('issuer' in env.corpo.data) && !JSON.stringify(env.corpo).includes('11222333000181'), 'o emitente não viaja na nota');
    assert.equal((await admin.put('/api/fiscal/notas/' + id, Object.assign(NFSE(opNfse), { versao: n.versao }))).status, 409, 'nota autorizada não se edita');
    assert.equal((await admin.del('/api/fiscal/notas/' + id)).status, 409, 'nota enviada não se exclui');
    const xml = await admin.get(`/api/fiscal/notas/${id}/xml`); assert.equal(xml.status, 200); assert.match(xml.dados.toString(), /<nota/);
    assert.ok(n.historico.map(h => h.evento).includes('autorizada'));
    assert.equal((await admin.post(`/api/fiscal/notas/${id}/emitir`)).status, 409, 'não reenvia nota autorizada');
    F.nfseId = id;
  });

  await t.test('NF-e: itens validados, total derivado dos itens, corpo sem emitente', async () => {
    const ruim = await admin.post('/api/fiscal/notas', Object.assign(NFE(opNfe), { itens: [{ codigo: '', descricao: 'x', ncm: '2523291', unidade: 'SACO!', qtd: 0, preco: -1 }] }));
    assert.equal(ruim.status, 422); for (const k of ['itens.0.codigo', 'itens.0.descricao', 'itens.0.ncm', 'itens.0.unidade', 'itens.0.qtd', 'itens.0.preco']) assert.ok(ruim.dados.erros[k], k);
    assert.equal((await admin.post('/api/fiscal/notas', Object.assign(NFE(opNfe), { itens: [] }))).dados.erros.itens, 'Inclua pelo menos um item.');
    assert.ok((await admin.post('/api/fiscal/notas', Object.assign(NFE(opNfe), { destUf: 'XX', destCep: '123' }))).dados.erros.destUf);
    const id = (await ok(admin.post('/api/fiscal/notas', NFE(opNfe)))).id;
    const n0 = await ok(admin.get('/api/fiscal/notas/' + id)); assert.equal(n0.valor, 3690 + 295.83, '100×36,90 + 2,5×118,333 (arredondado por item)'); assert.equal(n0.resumo, 'Cimento CP-II 50kg (+ 1 item)');
    const n = await ok(admin.post(`/api/fiscal/notas/${id}/emitir`)); assert.equal(n.status, 'AUTORIZADA');
    const env = F.chamadas.filter(c => c.caminho === '/v1/nfes').pop(); assert.equal(env.corpo.data.items.length, 2); assert.equal(env.corpo.data.operation.cfopOutState, '6102'); assert.equal(env.corpo.data.operation.taxParams.ibsCbs.cClassTrib, '000001'); assert.equal(env.corpo.data.recipient.document, '11444777000161'); assert.equal(env.corpo.data.transport.freightMode, '9');
    assert.ok(!JSON.stringify(env.corpo).includes('11222333000181'));
  });

  await t.test('rejeição: nota volta editável, a correção usa chave nova', async () => {
    F.modo = 'rejeita';
    const id = (await ok(admin.post('/api/fiscal/notas', NFSE(opNfse)))).id;
    let n = await ok(admin.post(`/api/fiscal/notas/${id}/emitir`)); assert.equal(n.status, 'REJEITADA'); assert.match(n.ultimaMensagem, /NCM inexistente/); assert.equal(n.ultimoCodigo, 'validation_failed');
    F.modo = 'autoriza';
    n = await ok(admin.put('/api/fiscal/notas/' + id, Object.assign(NFSE(opNfse), { descricao: 'Intermediação corrigida', versao: n.versao })).then(async () => admin.get('/api/fiscal/notas/' + id)));
    n = await ok(admin.post(`/api/fiscal/notas/${id}/emitir`)); assert.equal(n.status, 'AUTORIZADA'); assert.equal(n.tentativa, 2);
    const chaves = F.chamadas.filter(c => c.caminho === '/v1/nfses' && c.corpo.externalRef === id).map(c => c.chave); assert.deepEqual(chaves, [`imperio:nfse:${id}:c1`, `imperio:nfse:${id}:c2`]);
  });

  await t.test('resultado incerto: a resposta se perde, a nota fica ENVIANDO e o reenvio acha a original sem duplicar', async () => {
    F.modo = 'queda'; const antes = F.emissoes.length;
    const id = (await ok(admin.post('/api/fiscal/notas', NFSE(opNfse)))).id;
    let n = await ok(admin.post(`/api/fiscal/notas/${id}/emitir`)); assert.equal(n.status, 'ENVIANDO'); assert.ok(n.aviso);
    F.modo = 'autoriza';
    n = await ok(admin.post(`/api/fiscal/notas/${id}/emitir`)); assert.equal(n.status, 'AUTORIZADA');
    assert.equal(F.emissoes.length, antes + 1, 'uma só emissão no ID Fiscal');
  });

  await t.test('processando ≠ emitida: só vira AUTORIZADA com a confirmação; autorizada sem authorized:true continua aguardando', async () => {
    F.modo = 'processa';
    const id = (await ok(admin.post('/api/fiscal/notas', NFE(opNfe)))).id;
    let n = await ok(admin.post(`/api/fiscal/notas/${id}/emitir`)); assert.equal(n.status, 'AGUARDANDO_RETORNO'); assert.equal(n.autorizadaEm, null);
    n = await ok(admin.post(`/api/fiscal/notas/${id}/atualizar`)); assert.equal(n.status, 'AUTORIZADA'); assert.ok(n.numero);
    assert.equal((await admin.get(`/api/fiscal/notas/${id}/xml`)).status, 200);
    assert.equal((await ok(admin.get(`/api/fiscal/notas/${id}/pdf`))).subarray(0,4).toString(), '%PDF');
    F.modo = 'autorizada-sem-flag';
    const id2 = (await ok(admin.post('/api/fiscal/notas', NFSE(opNfse)))).id;
    assert.equal((await ok(admin.post(`/api/fiscal/notas/${id2}/emitir`))).status, 'AGUARDANDO_RETORNO');
    assert.equal(fiscal.statusLocal({ status: 'AUTORIZADA', authorized: false }), 'AGUARDANDO_RETORNO'); assert.equal(fiscal.statusLocal({ status: 'PROCESSANDO', authorized: false }), 'AGUARDANDO_RETORNO'); assert.equal(fiscal.statusLocal({ status: 'FALHA' }), 'REJEITADA');
    F.modo = 'autoriza';
  });

  await t.test('clique duplo: só um envio chega ao ID Fiscal', async () => {
    const id = (await ok(admin.post('/api/fiscal/notas', NFSE(opNfse)))).id; const antes = F.chamadas.filter(c => c.caminho === '/v1/nfses').length;
    const rs = await Promise.all([admin.post(`/api/fiscal/notas/${id}/emitir`), admin.post(`/api/fiscal/notas/${id}/emitir`)]);
    assert.equal(F.chamadas.filter(c => c.caminho === '/v1/nfses').length - antes, 1); assert.ok(rs.some(r => r.status === 200) && rs.every(r => [200, 409].includes(r.status)));
  });

  await t.test('cancelamento: justificativa, recusa registrada e confirmação só quando o ID Fiscal confirma', async () => {
    const id = F.nfseId;
    assert.equal((await admin.post(`/api/fiscal/notas/${id}/cancelar`, { motivo: 'curto' })).status, 422);
    F.recusaCancelamento = true; const rec = await admin.post(`/api/fiscal/notas/${id}/cancelar`, { motivo: 'Cancelamento por erro no valor do serviço' });
    assert.equal(rec.status, 422); assert.match(rec.dados.erro, /Prazo de cancelamento expirado/); let n = (await admin.get('/api/fiscal/notas/' + id)).dados; assert.equal(n.status, 'AUTORIZADA'); assert.equal(n.cancelPendente, false);
    F.recusaCancelamento = false; F.modoCancel = 'assincrono';
    n = await ok(admin.post(`/api/fiscal/notas/${id}/cancelar`, { motivo: 'Cancelamento por erro no valor do serviço' })); assert.equal(n.status, 'AUTORIZADA'); assert.equal(n.cancelPendente, true, 'pedido feito, ainda não confirmado');
    n = await ok(admin.post(`/api/fiscal/notas/${id}/atualizar`)); assert.equal(n.status, 'CANCELADA'); assert.ok(n.canceladaEm);
    const evs = F.chamadas.filter(c => c.caminho.endsWith('/cancelar') && c.corpo); assert.equal(evs[evs.length - 1].corpo.reason, 'Cancelamento por erro no valor do serviço'); assert.match(evs[evs.length - 1].chave, new RegExp(`^imperio:nfse:${id}:cancel\\d$`));
    assert.equal((await admin.post(`/api/fiscal/notas/${id}/cancelar`, { motivo: 'Cancelamento repetido da mesma nota' })).status, 409, 'nota cancelada é final');
    F.modoCancel = null;
  });

  await t.test('produção exige confirmação explícita; troca de ambiente é confirmada e auditada', async () => {
    assert.equal((await admin.post('/api/fiscal/config/ambiente', { ambiente: 'PRODUCAO' })).status, 422);
    F.recusaProducao = true; assert.equal((await admin.post('/api/fiscal/config/ambiente', { ambiente: 'PRODUCAO', confirmacao: 'PRODUCAO' })).status, 422, 'o ID Fiscal pode recusar a produção'); F.recusaProducao = false;
    assert.equal((await admin.get('/api/fiscal/config')).dados.ambiente, 'HOMOLOGACAO');
    assert.equal((await ok(admin.post('/api/fiscal/config/ambiente', { ambiente: 'PRODUCAO', confirmacao: 'PRODUCAO' }))).ambiente, 'PRODUCAO');
    const id = (await ok(admin.post('/api/fiscal/notas', NFSE(opNfse)))).id;
    assert.equal((await admin.post(`/api/fiscal/notas/${id}/emitir`, {})).status, 422, 'sem confirmar a produção não envia');
    const n = await ok(admin.post(`/api/fiscal/notas/${id}/emitir`, { confirmarProducao: true })); assert.equal(n.ambiente, 'PRODUCAO'); assert.equal(F.chamadas.filter(c => c.caminho === '/v1/nfses').pop().corpo.environment, 'PRODUCAO');
    await ok(admin.post('/api/fiscal/config/ambiente', { ambiente: 'HOMOLOGACAO' }));
  });

  await t.test('listagem, filtros e exclusão de rascunho', async () => {
    const l = await ok(admin.get('/api/fiscal/notas?tamanho=100')); assert.ok(l.total >= 6); assert.ok(l.porStatus.AUTORIZADA >= 3);
    assert.ok((await ok(admin.get('/api/fiscal/notas?tipo=NFE'))).itens.every(n => n.tipo === 'NFE'));
    assert.ok((await ok(admin.get('/api/fiscal/notas?busca=Construtora'))).total >= 1); assert.equal((await ok(admin.get('/api/fiscal/notas?busca=zzzinexistente'))).total, 0);
    assert.ok((await ok(admin.get('/api/fiscal/notas?status=CANCELADA'))).itens.every(n => n.status === 'CANCELADA'));
    const id = (await ok(admin.post('/api/fiscal/notas', NFSE(opNfse)))).id; assert.equal((await admin.del('/api/fiscal/notas/' + id)).status, 200); assert.equal((await admin.get('/api/fiscal/notas/' + id)).status, 404);
  });

  await t.test('permissões no servidor e backup sem a chave de API', async () => {
    const leitor = await S.usuario('LeitorFiscal', ['fiscal:ver']), emissor = await S.usuario('EmissorFiscal', ['fiscal:ver', 'fiscal:criar', 'fiscal:emitir']), sem = await S.usuario('SemFiscal', ['obras:ver']);
    assert.equal((await sem.get('/api/fiscal/notas')).status, 403); assert.equal((await leitor.get('/api/fiscal/notas')).status, 200);
    assert.equal((await leitor.get('/api/fiscal/config')).status, 403, 'configuração só com fiscal:config'); assert.equal((await leitor.post('/api/fiscal/notas', NFSE(opNfse))).status, 403);
    assert.equal((await leitor.post('/api/fiscal/operacoes', { tipo: 'NFSE', nome: 'Hack', params: OP_NFSE })).status, 403);
    const id = (await ok(emissor.post('/api/fiscal/notas', NFSE(opNfse)))).id; assert.equal((await ok(emissor.post(`/api/fiscal/notas/${id}/emitir`))).status, 'AUTORIZADA');
    assert.equal((await emissor.post(`/api/fiscal/notas/${id}/cancelar`, { motivo: 'Cancelamento sem permissão de cancelar' })).status, 403);
    assert.equal((await emissor.put('/api/fiscal/config', {})).status, 403); assert.equal((await emissor.post('/api/fiscal/config/provisionar', {})).status, 403);
    const bak = await ok(admin.get('/api/backup/exportar')); assert.ok(Array.isArray(bak.tabelas.notasFiscais) && bak.tabelas.notasFiscais.length > 0); assert.equal(bak.tabelas.fiscalConfig[0].apiKeyEnc, null, 'a chave de API não entra no backup'); assert.ok(!JSON.stringify(bak).includes(F.chave));
    const aud = (await ok(admin.get('/api/auditoria?tamanho=200'))).itens.map(a => a.resumo).join('\n'); assert.ok(!aud.includes(F.chave), 'a chave não vai para a auditoria'); assert.match(aud, /Configuração fiscal/);
  });
});
