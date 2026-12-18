/* Administração: usuários, perfis (matriz de permissões), auditoria, configurações e backup. */
(function () {
'use strict';
const { $, esc, dt, can, pill, header, toast, modal, closeModal, confirmBox, falha, agir, mostrarErros } = APP;
const state = APP.state, PAGES = APP.pages, ACT = APP.ACT, render = () => APP.render();
const lbl = (l, n, i, full) => `<label class="${full ? 'full' : ''}">${l}${i}<span class="err" data-err="${n}"></span></label>`;
const feito = async m => { closeModal(); await APP.reload(); render(); toast(m); };
const hora = iso => new Date(iso).toLocaleString('pt-BR');
const abas = () => [['Usuários', 'admin:usuarios'], ['Perfis', 'admin:perfis'], ['Auditoria', 'admin:auditoria'], ['Configurações', 'admin:config'], ['Backup', 'admin:backup'], ['Exclusões', '*']].filter(([, p]) => can(p));
const tabsHTML = (atual, ab) => `<div class="chips">${ab.map(([t]) => `<button class="chip ${atual === t ? 'on' : ''}" data-act="tab" data-k="admin" data-v="${t}">${t}</button>`).join('')}</div>`;

PAGES.admin = async () => {
  const ab = abas(); if (!ab.length) return '<div class="card empty">Sem acesso.</div>'; const tab = ab.some(([t]) => t === state.tab.admin) ? state.tab.admin : ab[0][0], h = header('Administração', 'Usuários, perfis de acesso, histórico de alterações, configurações e cópias de segurança.') + tabsHTML(tab, ab);
  if (tab === 'Exclusões') return h + await APP.painelExclusoes();
  if (tab === 'Usuários') return h + await usuarios(); if (tab === 'Perfis') return h + await perfis(); if (tab === 'Auditoria') return h + await auditoria(); if (tab === 'Configurações') return h + await config(); return h + await backup();
};
PAGES.usuarios = async () => header('Usuários', 'Gerencie os acessos e as sessões de cada usuário.') + await usuarios();
PAGES.perfis = async () => header('Perfis de acesso', 'Defina permissões compartilhadas por função.') + await perfis();
async function usuarios() {
  const us = await API.get('/api/usuarios');
  const busca = APP.state.q.trim().toLowerCase();
  const lista = us.filter(u => [u.nome,u.email,u.perfil].some(v=>v.toLowerCase().includes(busca)));
  return `<div class="acts" style="margin-bottom:14px"><button class="btn" data-act="uNovo">+ Novo usuário</button>
    <span class="mut sm">${lista.length} de ${us.length} usuários</span></div>
    <div class="tw"><table><thead><tr><th>Usuário</th><th>Acesso</th><th>Situação</th><th>Último acesso</th><th>Sessões</th><th></th></tr></thead>
    <tbody>${lista.map(u => {
      const gerencia = u.permissoes.every(can);
      return `<tr${u.ativo ? '' : ' class="arq"'}>
        <td><b>${esc(u.nome)}</b><br><span class="sm mut">${esc(u.email)}</span></td>
        <td>${esc(u.perfil)}<br><span class="sm mut">${u.permissoes.includes('*')?'Acesso total':u.permissoes.length+' permissões'}</span></td>
        <td>${u.ativo ? pill('Ativo') : pill('Cancelada').replace('Cancelada', 'Inativo')}${u.senhaTemp ? ' <small class="warn">senha temporária</small>' : ''}</td>
        <td class="sm mut">${u.ultimoLogin ? hora(u.ultimoLogin) : 'nunca'}</td><td>${u.sessoes}</td>
        <td>${gerencia?`<div class="acts"><button class="btn ghost sm" data-act="uEdit" data-id="${u.id}">Editar e gerenciar acesso</button>
        ${u.sessoes && u.id!==APP.ME.id?`<button class="btn red sm" data-act="uSair" data-id="${u.id}">Encerrar sessões</button>`:''}</div>`:'Acesso protegido'}</td></tr>`;
    }).join('')}</tbody></table></div>`;
}
ACT.uSair = id => confirmBox('Encerrar todas as sessões deste usuário? Ele precisará entrar novamente.', () =>
  agir(() => API.post('/api/usuarios/' + id + '/encerrar-sessoes', {}), 'Sessões encerradas.'), 'Encerrar sessões');
const formUsuario = u => APP.formAcesso(u).catch(falha);
async function perfis() {
  const ps = await API.get('/api/perfis');
  return `<div class="acts" style="margin-bottom:14px"><button class="btn" data-act="pfNovo">+ Novo perfil</button></div><p class="sm mut" style="margin-bottom:12px">Você cria os perfis conforme a sua operação (por exemplo: engenheiro, financeiro, almoxarife) escolhendo o que cada um pode ver e fazer. O perfil Administrador é fixo.</p><div class="tw"><table><thead><tr><th>Perfil</th><th>Descrição</th><th>Permissões</th><th>Usuários</th><th></th></tr></thead><tbody>${ps.map(p => `<tr><td><b>${esc(p.nome)}</b> ${p.sistema ? '<small class="mut">(fixo)</small>' : ''}</td><td class="sm">${esc(p.descricao)}</td><td class="sm">${p.permissoes.includes('*') ? 'Acesso total' : p.permissoes.length + ' permissões'}</td><td>${p.usuarios}</td><td>${p.sistema ? '' : `<div class="acts"><button class="btn ghost sm" data-act="pfEdit" data-id="${p.id}">✏️ Editar</button><button class="btn red sm" data-act="pfDel" data-id="${p.id}" aria-label="Excluir perfil">🗑</button></div>`}</td></tr>`).join('')}</tbody></table></div>`;
}
async function formPerfil(p) {
  const grupos = {}; APP.META.catalogo.forEach(c => { (grupos[c.grupo] = grupos[c.grupo] || []).push(c); }); const tem = new Set(p ? p.permissoes : []);
  APP.dialogo(p ? 'Editar perfil' : 'Novo perfil', lbl('Nome do perfil', 'nome', `<input name="nome" required value="${esc(p ? p.nome : '')}" maxlength="60">`) + lbl('Descrição', 'descricao', `<input name="descricao" maxlength="200" value="${esc(p ? p.descricao : '')}">`) +
    `<div class="full"><b class="sm">O que este perfil pode fazer</b><span class="err" data-err="permissoes"></span><div class="perm-grid" style="margin-top:10px">${Object.entries(grupos).map(([g, cs]) => `<fieldset><legend>${esc(g)}</legend>${cs.map(c => `<label><input type="checkbox" data-perm="${c.key}" ${tem.has(c.key) ? 'checked' : ''}> ${esc(c.label)}</label>`).join('')}</fieldset>`).join('')}</div><p class="sm mut">Marcar qualquer ação já inclui "Ver" daquele módulo. A permissão vale no servidor, não só na tela.</p></div>`,
    p ? 'Salvar perfil' : 'Criar perfil', async f => { const permissoes = [...document.querySelectorAll('[data-perm]:checked')].map(c => c.dataset.perm); if (p) await API.put('/api/perfis/' + p.id, { versao: p.versao, nome: f.nome.value, descricao: f.descricao.value, permissoes }); else await API.post('/api/perfis', { nome: f.nome.value, descricao: f.descricao.value, permissoes }); await feito(p ? 'Perfil salvo. Quem usa este perfil precisará entrar de novo.' : 'Perfil criado.'); }, true);
}
async function auditoria() {
  const st = APP.listState('audit'), f = st.filtros, us = can('admin:usuarios') ? await API.get('/api/usuarios') : [];
  const r = await API.get('/api/auditoria', Object.assign({ pagina: st.pagina, tamanho: 30, busca: f.busca }, f)), paginas = Math.max(1, Math.ceil(r.total / r.tamanho));
  return `<div class="filters"><input data-lsf="audit:busca" placeholder="Buscar no resumo…" value="${esc(f.busca || '')}" style="min-width:200px"><select data-lsf="audit:userId" aria-label="Usuário"><option value="">Usuário: todos</option>${us.map(u => `<option value="${u.id}" ${f.userId === u.id ? 'selected' : ''}>${esc(u.nome)}</option>`).join('')}</select><select data-lsf="audit:acao" aria-label="Ação"><option value="">Ação: todas</option>${['criar', 'editar', 'arquivar', 'restaurar', 'excluir', 'baixar', 'estornar', 'cancelar', 'entrada', 'saida', 'ajuste', 'receber', 'fechar', 'reabrir', 'login', 'exportar', 'importar'].map(a => `<option ${f.acao === a ? 'selected' : ''}>${a}</option>`).join('')}</select><label class="sm mut">de <input type="date" data-lsf="audit:de" value="${f.de || ''}"></label><label class="sm mut">até <input type="date" data-lsf="audit:ate" value="${f.ate || ''}"></label><span class="mut sm" style="margin-left:auto">${r.total} registros</span></div>` +
    `<div class="tw"><table><thead><tr><th>Quando</th><th>Quem</th><th>Ação</th><th>O quê</th><th></th></tr></thead><tbody>${r.itens.map(a => `<tr><td class="sm">${hora(a.ts)}</td><td>${esc(a.userNome || 'sistema')}</td><td>${pill(a.acao).replace(/c-\w+/, 'c-blue')}</td><td>${esc(a.resumo)}<br><small class="mut">${esc(a.entidade)}</small></td><td>${a.antes || a.depois ? `<button class="btn ghost sm" data-act="auDet" data-id="${a.id}">Antes/depois</button>` : ''}</td></tr>`).join('')}</tbody></table></div><div class="pager"><button class="btn ghost sm" data-act="auPag" data-v="${st.pagina - 1}" ${st.pagina <= 1 ? 'disabled' : ''}>◀ Anterior</button><span class="sm mut">Página ${st.pagina} de ${paginas}</span><button class="btn ghost sm" data-act="auPag" data-v="${st.pagina + 1}" ${st.pagina >= paginas ? 'disabled' : ''}>Próxima ▶</button></div>`;
}
async function config() {
  const c = await API.get('/api/config');
  return `<div class="card" style="max-width:560px"><form class="form" id="cfg" novalidate>${lbl('Nome da empresa', 'empresaNome', `<input name="empresaNome" value="${esc(c.empresaNome)}">`, 1)}${lbl('Encargos padrão (% sobre o salário)', 'encargosPctPadrao', `<input name="encargosPctPadrao" type="number" min="0" max="300" step="any" value="${esc(c.encargosPctPadrao)}">`)}${lbl('Dia de vencimento da folha (mês seguinte)', 'diaVencFolha', `<input name="diaVencFolha" type="number" min="1" max="28" value="${esc(c.diaVencFolha)}">`)}</form><div class="acts" style="margin-top:16px"><button class="btn" data-act="cfgSalvar">Salvar configurações</button></div></div>`;
}
async function backup() {
  const l = await API.get('/api/backup/lista');
  return `<div class="grid g-2"><div class="card"><h3>Cópia de segurança</h3><p class="sm mut" style="margin-bottom:12px">O sistema já guarda uma cópia automática a cada 6 horas (as 14 últimas). Baixe também uma cópia para guardar fora do computador.</p><div class="acts"><button class="btn" data-act="bkBaixar">⬇ Baixar backup completo (JSON)</button><button class="btn ghost" data-act="bkSnap">Criar cópia agora</button></div>
    <h4 style="margin:16px 0 8px;font-size:.9rem">Cópias guardadas no servidor</h4>${l.length ? `<ul class="vinc" style="margin-left:18px">${l.slice(0, 8).map(b => `<li class="sm">${esc(b.nome)} <span class="mut">(${(b.tamanho / 1024).toFixed(0)} KB)</span></li>`).join('')}</ul>` : '<p class="sm mut">Nenhuma ainda.</p>'}</div>
    <div class="card"><h3>Restaurar um backup</h3><p class="sm mut" style="margin-bottom:12px">Substitui <b>todos</b> os dados pelos do arquivo. Antes disso o sistema guarda uma cópia do estado atual. Todos os usuários precisarão entrar de novo.</p><input type="file" id="bkArq" accept=".json,.gz,application/json,application/gzip"><div class="acts" style="margin-top:12px"><button class="btn red" data-act="bkRestaurar">Restaurar do arquivo</button></div>
    <h3 style="margin-top:22px">Dados de exemplo</h3><p class="sm mut" style="margin-bottom:12px">Carrega obras, vendas, estoque e financeiro fictícios para conhecer o sistema. Só funciona se o sistema ainda estiver vazio.</p><button class="btn ghost" data-act="bkExemplo">Carregar dados de exemplo</button></div></div>`;
}
Object.assign(ACT, {
  uNovo: () => formUsuario(null), uEdit: async id => { const us = await API.get('/api/usuarios').catch(falha); if (us) formUsuario(us.find(u => u.id === id)); },
  pfNovo: () => formPerfil(null), pfEdit: async id => { const ps = await API.get('/api/perfis').catch(falha); if (ps) formPerfil(ps.find(p => p.id === id)); },
  pfDel: id => confirmBox('Excluir este perfil? Só é possível se nenhum usuário o estiver usando.', () => agir(() => API.del('/api/perfis/' + id), 'Perfil excluído.'), 'Excluir'),
  auPag: (id, b) => { APP.listState('audit').pagina = Math.max(1, +b.dataset.v); render(); },
  auDet: async id => { const r = await API.get('/api/auditoria', { pagina: 1, tamanho: 200 }).catch(falha); const a = r && r.itens.find(x => x.id === +id); if (!a) return; const j = v => { try { return JSON.stringify(JSON.parse(v), null, 2); } catch (e) { return v || '—'; } }; modal('Antes e depois', `<p class="sm mut">${esc(a.resumo)}</p><div class="grid g-2"><div><h4>Antes</h4><pre class="sm" style="white-space:pre-wrap;word-break:break-word">${esc(j(a.antes))}</pre></div><div><h4>Depois</h4><pre class="sm" style="white-space:pre-wrap;word-break:break-word">${esc(j(a.depois))}</pre></div></div>`, '<button class="btn ghost" data-close>Fechar</button>', true); },
  cfgSalvar: async () => { const f = $('#cfg'); try { await API.put('/api/config', { empresaNome: f.empresaNome.value, encargosPctPadrao: f.encargosPctPadrao.value, diaVencFolha: f.diaVencFolha.value }); toast('Configurações salvas.'); } catch (e) { if (e.erros && Object.keys(e.erros).length) mostrarErros(f, e.erros); else falha(e); } },
  bkBaixar: () => API.baixar('/api/backup/exportar', 'imperio-backup-' + APP.todayISO() + '.json').then(() => toast('Backup baixado. Guarde o arquivo em local seguro: ele contém todos os dados.')).catch(falha),
  bkSnap: () => agir(() => API.post('/api/backup/snapshot'), 'Cópia criada no servidor.'),
  bkRestaurar: () => { const a = $('#bkArq').files[0]; if (!a) return toast('Escolha o arquivo de backup (.json ou .json.gz).', 'erro'); confirmBox(`Restaurar <b>${esc(a.name)}</b>? Os dados atuais serão substituídos (uma cópia do estado atual é guardada antes).`, async () => { try { const r = await API.upload('/api/backup/importar', {}, a, 'application/json'); toast('Backup restaurado. Entre de novo.'); APP.aoSairDaSessao(); } catch (e) { falha(e); } }, 'Restaurar'); },
  bkExemplo: () => confirmBox('Carregar os dados de exemplo (fictícios)? Só funciona em sistema vazio.', () => agir(() => API.post('/api/admin/exemplo'), 'Dados de exemplo carregados.'), 'Carregar', false),
});
document.addEventListener('change', e => { const s = e.target.closest('[data-lsf]'); if (s && s.tagName === 'INPUT' && s.dataset.lsf.startsWith('audit:')) { const [ent, k] = s.dataset.lsf.split(':'); APP.listState(ent).filtros[k] = s.value; APP.listState(ent).pagina = 1; render(); } });
})();
