'use strict';
const fs = require('fs');
const zlib = require('zlib');
const path = require('path');
const cfg = require('../config');
const db = require('../db');
const { q, tx } = db;
const { audit } = require('../audit');
const auth = require('../auth');
const perms = require('../perms');
const U = require('../util');

/* ---------- usuários ---------- */
const userApi = u => ({
  id: u.id, nome: u.nome, email: u.email, roleId: u.roleId, perfil: u.perfil || 'Individual',
  ativo: !!u.ativo, ultimoLogin: u.ultimoLogin, senhaTemp: !!u.senhaTemp, versao: u.versao,
  permissoes: JSON.parse(u.permissoesIndividuais ?? u.permissoes ?? '[]'), sessoes: Number(u.sessoes || 0)
});
const listarUsuarios = async () => (await q.all(`SELECT u.id,u.nome,u.email,u.roleId,u.ativo,u.ultimoLogin,u.senhaTemp,u.versao,
  u.permissoesIndividuais,r.nome perfil,r.permissoes,
  (SELECT count(*) FROM sessions s WHERE s.userId=u.id AND s.expiraEm>?) sessoes
  FROM users u LEFT JOIN roles r ON r.id=u.roleId ORDER BY u.nome`, U.nowIso())).map(userApi);

// A gestão delegada só pode administrar acessos que o próprio operador possui.
function conferirAlcada(ctx, lista) {
  if (lista.some(k => !perms.can(ctx.user, k))) throw U.forbidden();
}
async function acesso(ctx, d, u) {
  const roleId = d.roleId === undefined ? u?.roleId : d.roleId;
  if (roleId === null) {
    const lista = d.permissoes === undefined && u?.permissoesIndividuais ? JSON.parse(u.permissoesIndividuais) : d.permissoes;
    if (!Array.isArray(lista) || lista.includes('*')) throw U.invalid({permissoes:'Escolha as permissões individuais.'});
    let permissoes;
    try { permissoes = perms.normalizar(lista); } catch(e) { throw U.invalid({permissoes:e.message}); }
    conferirAlcada(ctx, permissoes);
    return { roleId, individuais: JSON.stringify(permissoes) };
  }
  const role = await q.one('SELECT permissoes FROM roles WHERE id=? AND ativo=1', roleId);
  if (!role || d.permissoes !== undefined) throw U.invalid({roleId:'Selecione um perfil ativo ou acesso individual.'});
  conferirAlcada(ctx, JSON.parse(role.permissoes));
  return {roleId, individuais:null};
}
async function usuarioGerenciavel(ctx,id) {
  const u = await q.one('SELECT u.*,r.permissoes FROM users u LEFT JOIN roles r ON r.id=u.roleId WHERE u.id=? FOR UPDATE OF u',id);
  if (!u) throw U.notFound('Usuário não encontrado.');
  conferirAlcada(ctx,JSON.parse(u.permissoesIndividuais ?? u.permissoes));
  return u;
}
async function encerrarSessoes(ctx,id) {
  return tx(async()=>{
    await usuarioGerenciavel(ctx,id);
    if(id===ctx.user.id) throw U.bad('Use Sair para encerrar seu próprio acesso.');
    const r=await q.run('DELETE FROM sessions WHERE userId=?',id);
    await audit(ctx,'editar','users',id,'Sessões encerradas pela administração',null,{quantidade:r.changes});
    return {encerradas:r.changes};
  });
}
async function criarUsuario(ctx, d) {
  return tx(async () => {
    const {roleId,individuais}=await acesso(ctx,d);
    const id = await auth.criarUsuario(ctx, { nome:d.nome,email:d.email,senha:d.senha,roleId,individuais,senhaTemp:true });
    if(d.ativo===false) {
      await q.run('UPDATE users SET ativo=0 WHERE id=?',id);
      await audit(ctx,'editar','users',id,'Login bloqueado na criação');
    }
    return id;
  });
}
async function atualizarUsuario(ctx, id, d) {
  return tx(async () => {
    const u=await usuarioGerenciavel(ctx,id);
    if (+d.versao !== u.versao) throw U.conflict('Este usuário foi alterado por outra pessoa. Recarregue.');
    const {roleId, individuais}=await acesso(ctx,d,u);
    const mudou=roleId!==u.roleId || individuais!==u.permissoesIndividuais;
    const erros = {}, nome = 'nome' in d ? String(d.nome || '').trim() : u.nome, ativo = 'ativo' in d ? (d.ativo ? 1 : 0) : u.ativo;
    if (nome.length < 2) erros.nome = 'Informe o nome.';
    if (d.novaSenha) { const m = auth.validaSenha(d.novaSenha, u.email); if (m) erros.novaSenha = m; }
    if (id === ctx.user.id && (!ativo || mudou)) erros.roleId = 'Você não pode desativar ou alterar seu próprio acesso.';
    if (u.ativo && u.roleId==='role_admin' && (!ativo || roleId!=='role_admin') &&
        !await q.val("SELECT COUNT(*) FROM users WHERE ativo=1 AND roleId='role_admin' AND id<>?",id))
      erros.roleId = 'O sistema precisa de pelo menos um administrador ativo.';
    if (Object.keys(erros).length) throw U.invalid(erros);
    await q.run(`UPDATE users SET nome=?, roleId=?, permissoesIndividuais=?, ativo=?, senhaHash=?, senhaTemp=?,
      versao=versao+1, atualizadoEm=?, atualizadoPor=? WHERE id=?`, nome,roleId,individuais,ativo,
      d.novaSenha ? auth.hashSenha(d.novaSenha) : u.senhaHash, d.novaSenha ? 1 : u.senhaTemp, U.nowIso(),ctx.user.id,id);
    if (!ativo || d.novaSenha || mudou) await q.run('DELETE FROM sessions WHERE userId=?', id);
    await audit(ctx,'editar','users',id,`Usuário alterado: ${u.email}${d.novaSenha ? ' (senha redefinida)' : ''}`,
      {nome:u.nome,ativo:!!u.ativo,roleId:u.roleId,individuais:JSON.parse(u.permissoesIndividuais)},
      {nome,ativo:!!ativo,roleId,individuais:JSON.parse(individuais)});
  });
}
/* ---------- perfis ---------- */
const roleApi = async r => ({ id: r.id, nome: r.nome, descricao: r.descricao, permissoes: JSON.parse(r.permissoes), sistema: !!r.sistema, ativo: !!r.ativo, usuarios: await q.val('SELECT COUNT(*) FROM users WHERE roleId = ?', r.id), versao: r.versao });
const listarPerfis = async () => Promise.all((await q.all('SELECT * FROM roles ORDER BY sistema DESC, nome')).map(roleApi));
async function salvarPerfil(ctx, id, d) {
  return tx(async () => {
    const erros = {}, nome = String(d.nome || '').trim(); if (nome.length < 2) erros.nome = 'Dê um nome ao perfil.';
    let lista = []; try { lista = perms.normalizar(Array.isArray(d.permissoes) ? d.permissoes : []); } catch (e) { erros.permissoes = e.message; }
    const atual = id ? await q.one('SELECT * FROM roles WHERE id = ?', id) : null; if (id && !atual) throw U.notFound('Perfil não encontrado.');
    if (atual && atual.sistema) throw U.conflict('O perfil Administrador é fixo e não pode ser alterado.');
    conferirAlcada(ctx, lista);
    if (atual) conferirAlcada(ctx, JSON.parse(atual.permissoes));
    if (atual && +d.versao !== atual.versao) throw U.conflict('Este perfil foi alterado por outra pessoa. Recarregue.');
    if (Object.keys(erros).length) throw U.invalid(erros);
    if (atual) { await q.run('UPDATE roles SET nome = ?, descricao = ?, permissoes = ?, ativo = ?, versao = versao + 1, atualizadoEm = ?, atualizadoPor = ? WHERE id = ?', nome, String(d.descricao || '').slice(0, 200), JSON.stringify(lista), 'ativo' in d ? (d.ativo ? 1 : 0) : atual.ativo, U.nowIso(), ctx.user.id, id); await q.run('DELETE FROM sessions WHERE userId IN (SELECT id FROM users WHERE roleId = ?)', id); await audit(ctx, 'editar', 'roles', id, `Perfil alterado: ${nome}`, JSON.parse(atual.permissoes), lista); return id; }
    const novo = U.newId('rol'); await q.run('INSERT INTO roles (id, nome, descricao, permissoes, sistema, criadoEm, atualizadoEm, criadoPor) VALUES (?,?,?,?,0,?,?,?)', novo, nome, String(d.descricao || '').slice(0, 200), JSON.stringify(lista), U.nowIso(), U.nowIso(), ctx.user.id);
    await audit(ctx, 'criar', 'roles', novo, `Perfil criado: ${nome}`, null, lista); return novo;
  });
}
async function excluirPerfil(ctx, id) {
  return tx(async () => { const r = await q.one('SELECT * FROM roles WHERE id = ?', id); if (!r) throw U.notFound('Perfil não encontrado.'); if (r.sistema) throw U.conflict('O perfil Administrador não pode ser excluído.');
    conferirAlcada(ctx, JSON.parse(r.permissoes));
    const n = await q.val('SELECT COUNT(*) FROM users WHERE roleId = ?', id); if (n) throw U.conflict(`Há ${n} usuário(s) com este perfil. Troque o perfil deles antes.`); await q.run('DELETE FROM roles WHERE id = ?', id); await audit(ctx, 'excluir', 'roles', id, `Perfil excluído: ${r.nome}`); });
}
/* ---------- auditoria ---------- */
async function listarAuditoria(query) {
  const w = [], p = {}; for (const [k, c] of [['entidade', 'entidade'], ['entidadeId', 'entidadeId'], ['userId', 'userId'], ['acao', 'acao']]) if (query[k]) { w.push(`${c} = @${k}`); p[k] = query[k]; }
  if (U.isDate(query.de)) { w.push('ts >= @de'); p.de = query.de; } if (U.isDate(query.ate)) { w.push('ts < @ate'); p.ate = U.addDays(query.ate, 1); }
  if (query.busca) { w.push("sem_acento(resumo) LIKE sem_acento(@b) ESCAPE '\\'"); p.b = '%' + String(query.busca).replace(/[%_\\]/g, x => '\\' + x) + '%'; }
  const ws = w.length ? 'WHERE ' + w.join(' AND ') : '', tam = Math.min(200, Math.max(1, parseInt(query.tamanho) || 50)), pag = Math.max(1, parseInt(query.pagina) || 1);
  const total = await q.val(`SELECT COUNT(*) FROM auditLog ${ws}`, ...(ws ? [p] : [])), itens = await q.all(`SELECT * FROM auditLog ${ws} ORDER BY id DESC LIMIT @lim OFFSET @off`, Object.assign({}, p, { lim: tam, off: (pag - 1) * tam }));
  return { total, pagina: pag, tamanho: tam, itens };
}
/* ---------- configurações ---------- */
const CONFIG_CHAVES = { empresaNome: v => (String(v).trim().length >= 2 && String(v).length <= 120 ? null : 'Nome inválido.'), encargosPctPadrao: v => (Number(v) >= 0 && Number(v) <= 300 ? null : 'Use 0 a 300.'), diaVencFolha: v => (Number.isInteger(Number(v)) && v >= 1 && v <= 28 ? null : 'Dia de 1 a 28.') };
const obterConfig = async () => Object.fromEntries((await q.all('SELECT chave, valor FROM meta')).map(r => [r.chave, r.valor]).filter(([k]) => k in CONFIG_CHAVES));
async function salvarConfig(ctx, d) {
  return tx(async () => { const erros = {}; for (const [k, f] of Object.entries(CONFIG_CHAVES)) if (k in d) { const m = f(d[k]); if (m) erros[k] = m; } if (Object.keys(erros).length) throw U.invalid(erros);
    for (const k of Object.keys(CONFIG_CHAVES)) if (k in d) await q.run('INSERT INTO meta (chave, valor) VALUES (?,?) ON CONFLICT(chave) DO UPDATE SET valor = excluded.valor', k, String(d[k]).trim()); await audit(ctx, 'editar', 'config', null, 'Configurações alteradas', null, d); });
}
/* ---------- backup ---------- */
const TABELAS = ['roles', 'users', 'meta', 'tipos_imoveis', 'situacoes_imoveis', 'imoveis', 'fotos_imoveis', 'socios', 'imoveis_socios', 'empreendimentos', 'clientes', 'unidades', 'fornecedores', 'materiais', 'materialFotos', 'obras', 'funcionarios', 'veiculos', 'passos', 'passoMateriais', 'pedidos', 'pedidoItens', 'vendasMat', 'vendaMatItens', 'movimentacoes', 'categoriasFin', 'bancos', 'formasPagamento', 'contratos', 'contratosImob', 'vendas', 'medicoes', 'folhas', 'folhaItens', 'destinos', 'despesas', 'contas', 'liquidacoes', 'tarefas', 'diario', 'documentos', 'alocacoes', 'operacoesFiscais', 'fiscalConfig', 'fiscalA1', 'fiscalFilas', 'fiscalRecebidas', 'notasFiscais', 'notasFiscaisHist', 'orcamentos', 'orcamentoItens', 'orcamentoForns', 'orcamentoPrecos', 'basesplanta', 'plantas', 'execucoes', 'modelos', 'casas', 'parcelasCasa', 'auditLog'];
const bdir = () => { const d = path.join(cfg.dataDir, 'backups'); fs.mkdirSync(d, { recursive: true }); return d; };
/** Lê todas as tabelas de uma vez só (visão consistente, sem gravações no meio). */
async function lerTudo(comAuditoria) { return tx(async () => { const t = {}; for (const n of TABELAS) { if (n === 'auditLog' && !comAuditoria) continue; t[n] = await q.all(`SELECT * FROM ${n}`);
    // O PostgreSQL recalcula a coluna gerada na restauração.
    if (n === 'imoveis') t[n].forEach(r => { delete r.valorTotalC; });
    if (n === 'fiscalA1') t[n].forEach(r => { r.segredo = null; r.automatico = false; });
    if (n === 'fiscalConfig') t[n].forEach(r => { r.apiKeyEnc = null; }); }   // a chave de API do ID Fiscal nunca vai para backup: depois de restaurar, digite-a de novo
   return t; }); }
/** Cópia de segurança em arquivo (JSON compactado) dentro do volume de dados; pode ser enviada de volta em "Importar backup". */
async function snapshot(prefixo) {
  const nome = `${prefixo}-${new Date().toISOString().replace(/[:.]/g, '-')}.json.gz`, f = path.join(bdir(), nome);
  const dados = { formato: 'imperio-backup', versao: 1, geradoEm: U.nowIso(), tabelas: await lerTudo(false) };
  fs.writeFileSync(f, zlib.gzipSync(Buffer.from(JSON.stringify(dados)))); return { nome, arquivo: f, tamanho: fs.statSync(f).size };
}
async function limparBackupsAutomaticos(manter = 14) { try { const fs2 = fs.readdirSync(bdir()).filter(f => f.startsWith('auto-')).sort(); fs2.slice(0, Math.max(0, fs2.length - manter)).forEach(f => fs.rmSync(path.join(bdir(), f), { force: true })); } catch (_) { /* melhor esforço */ } }
async function listarBackups() { return fs.readdirSync(bdir()).filter(f => f.endsWith('.json.gz')).sort().reverse().map(f => ({ nome: f, tamanho: fs.statSync(path.join(bdir(), f)).size })); }
async function exportarJson(ctx) {
  const dados = { formato: 'imperio-backup', versao: 1, geradoEm: U.nowIso(), tabelas: {} };
  dados.tabelas = await lerTudo(true);
  await audit(ctx, 'exportar', 'backup', null, 'Backup completo exportado'); return dados;
}
/** Restaura um backup JSON. Faz um snapshot automático antes e valida tudo; se algo falhar, nada muda. */
async function importarJson(ctx, dados) {
  if (!dados || dados.formato !== 'imperio-backup' || !dados.tabelas) throw U.bad('Arquivo de backup inválido.');
  for (const t of Object.keys(dados.tabelas)) if (!TABELAS.includes(t)) throw U.bad('Tabela desconhecida no backup: ' + t);
  if (dados.tabelas.bancos && !dados.tabelas.formasPagamento) dados.tabelas.formasPagamento = [];
  if (dados.tabelas.imoveis && !dados.tabelas.situacoes_imoveis)
    dados.tabelas.situacoes_imoveis = require('./situacoes-imoveis').iniciais.map((nome,i) => ({nome,padrao:i===0}));
  if (dados.tabelas.situacoes_imoveis && dados.tabelas.situacoes_imoveis.filter(s => s.padrao === true).length !== 1)
    throw U.bad('O backup precisa de uma situação padrão para imóveis.');
  if (dados.tabelas.fiscalConfig && !dados.tabelas.fiscalA1) dados.tabelas.fiscalA1 = [];
  if (dados.tabelas.fiscalA1) for (const c of dados.tabelas.fiscalA1) { c.segredo=null; c.automatico=false; c.autorContas=null; c.ambiente='PRODUCAO'; }
  const snap = await snapshot('antes-da-importacao');
  await tx(async () => {
    await db.exec('SET CONSTRAINTS ALL DEFERRED');
    for (const t of [...TABELAS].reverse()) if (t in dados.tabelas) { if (t === 'auditLog') continue; await q.run(`DELETE FROM ${t}`); }
    for (const t of TABELAS) {
      const linhas = dados.tabelas[t]; if (!linhas || t === 'auditLog') continue;
      const cols = (await q.all('SELECT column_name FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = ?', t)).map(c => c.column_name);
      for (const l of linhas) { const ks = Object.keys(l); if (ks.some(k => !cols.includes(k))) throw U.bad(`Coluna desconhecida em ${t}.`); await q.run(`INSERT INTO ${t} (${ks.join(',')}) VALUES (${ks.map(() => '?').join(',')})`, ...ks.map(k => l[k])); }
    }
    try { await db.exec('SET CONSTRAINTS ALL IMMEDIATE'); } catch (e) { if (e.code === '23503') throw U.bad('O backup tem registros ligados a algo que não existe.'); throw e; }
    for (const t of ['alocacoes', 'notasFiscaisHist']) await q.run(`SELECT setval(pg_get_serial_sequence('"${t}"', 'id'), COALESCE((SELECT MAX(id) FROM ${t}), 0) + 1, false)`);
    if (!await q.val("SELECT COUNT(*) FROM roles WHERE id = 'role_admin'")) throw U.bad('O backup não tem o perfil Administrador.');
    await q.run('DELETE FROM sessions'); await audit(ctx, 'importar', 'backup', null, 'Backup restaurado (snapshot anterior: ' + snap.nome + ')');
  });
  return { snapshot: snap.nome };
}
module.exports = { encerrarSessoes, listarUsuarios, criarUsuario, atualizarUsuario, listarPerfis, salvarPerfil, excluirPerfil, listarAuditoria, obterConfig, salvarConfig, snapshot, listarBackups, exportarJson, importarJson, limparBackupsAutomaticos, userApi, TABELAS };
