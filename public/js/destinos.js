/* Destinação dos gastos: cadastro livre (unidades, setores, eventos, projetos…) e quanto foi gasto em cada um. */
(function () {
'use strict';
const { esc, brl, dt, can, header, kpi, pill, state, todayISO, ACT } = APP;
const P = () => (state.destPeriodo = state.destPeriodo || { atalho: 'ano', de: todayISO().slice(0, 4) + '-01-01', ate: todayISO().slice(0, 4) + '-12-31' });
const fimMes = m => { const [a, n] = m.split('-').map(Number); return m + '-' + String(new Date(a, n, 0).getDate()).padStart(2, '0'); };
const ATALHOS = { mes: ['Este mês', () => [todayISO().slice(0, 7) + '-01', fimMes(todayISO().slice(0, 7))]], passado: ['Mês passado', () => { const d = new Date(todayISO().slice(0, 7) + '-15T12:00:00'); d.setMonth(d.getMonth() - 1); const m = d.toISOString().slice(0, 7); return [m + '-01', fimMes(m)]; }], ano: ['Este ano', () => [todayISO().slice(0, 4) + '-01-01', todayISO().slice(0, 4) + '-12-31']], tudo: ['Todo o período', () => ['', '']] };
const filtro = () => { const p = P(); return `<div class="filters dst-per">${Object.entries(ATALHOS).map(([k, [l]]) => `<button type="button" class="chip ${p.atalho === k ? 'on' : ''}" data-act="dstPer" data-v="${k}" aria-pressed="${p.atalho === k}">${l}</button>`).join('')}<label class="sm mut">De <input type="date" data-dst="de" value="${p.de}"></label><label class="sm mut">até <input type="date" data-dst="ate" value="${p.ate}"></label></div>`; };
const consulta = () => ({ de: P().de || undefined, ate: P().ate || undefined });
const barra = (v, max) => `<div class="dst-bar" aria-hidden="true"><i style="width:${max > 0 ? Math.max(0, Math.min(100, v / max * 100)).toFixed(1) : 0}%"></i></div>`;

async function detalhe(id) {
  const r = await API.get('/api/relatorios/destinos/' + encodeURIComponent(id), consulta()), max = Math.max(0, ...r.categorias.map(c => c.total)), cad = id !== 'sem' && id !== 'obras';
  const contaObra = r.contas.some(c => c.obraNome);
  return header(esc(r.nome), [r.tipo, r.resp && 'Responsável: ' + r.resp, r.obs].filter(Boolean).map(esc).join(' · ') || (id === 'sem' ? 'Pagamentos sem obra e sem destinação. Para identificar, marque-os em Contas a pagar e use "Definir destinação".' : 'Gastos ligados a obras, sem outra destinação.'),
    `<button class="btn ghost" data-act="dstVoltar">◀ Todas</button>${cad && can('financeiro:editar') ? `<button class="btn ghost" data-ls="edit:destinos:${esc(id)}">✏️ Editar</button>` : ''}${id === 'sem' && can('financeiro:editar') ? '<button class="btn" data-act="dstIdentificar">Identificar em Contas a pagar</button>' : ''}`) + filtro() +
    `<div class="grid g-kpi">${kpi('💰', 'gold', brl(r.total), 'Total do período')}${kpi('✅', 'green', brl(r.pago), 'Pago')}${kpi('🗓️', 'orange', brl(r.aberto), 'A pagar')}</div>` +
    (r.contas.length ? `<h2 class="dst-h">Por categoria</h2><div class="tw"><table><thead><tr><th>Categoria</th><th class="dst-n">Pago</th><th class="dst-n">A pagar</th><th class="dst-n">Total</th><th class="dst-cb"></th></tr></thead><tbody>${r.categorias.map(c => `<tr><td><b>${esc(c.nome)}</b></td><td class="dst-n">${brl(c.pago)}</td><td class="dst-n">${brl(c.aberto)}</td><td class="dst-n"><b>${brl(c.total)}</b></td><td class="dst-cb">${barra(c.total, max)}</td></tr>`).join('')}</tbody></table></div>
    <h2 class="dst-h">Pagamentos <small class="mut">${r.totalContas}${r.totalContas > r.contas.length ? ` · mostrando ${r.contas.length}, reduza o período para ver os demais` : ''}</small></h2><div class="tw"><table><thead><tr><th>Pago em / vence em</th><th>Descrição</th><th>Favorecido</th>${contaObra ? '<th>Obra</th>' : ''}<th>Categoria</th><th class="dst-n">Pago</th><th class="dst-n">A pagar</th><th></th></tr></thead><tbody>${r.contas.map(c => `<tr><td>${c.pagoEm ? dt(c.pagoEm) : 'vence ' + dt(c.vencimento)}</td><td><b>${esc(c.descricao)}</b></td><td>${esc(c.fornNome || '—')}</td>${contaObra ? `<td>${esc(c.obraNome || '—')}</td>` : ''}<td class="sm">${esc(c.catNome)}</td><td class="dst-n">${c.pago ? brl(c.pago) : '—'}</td><td class="dst-n">${c.aberto ? brl(c.aberto) : '—'}</td><td><div class="acts"><button class="btn ghost sm" data-act="cDet" data-id="${esc(c.id)}">Detalhes</button></div></td></tr>`).join('')}</tbody></table></div>`
      : '<div class="card empty">Nenhum gasto neste período.</div>');
}
APP.pages.destinos = async () => {
  if (state.tab.destinos === 'Cadastro') return APP.listPage({ ent: 'destinos', titulo: 'Destinação dos gastos', sub: 'Unidades, setores, eventos e outras finalidades usadas nos lançamentos.', antes: abas('Cadastro'), filtros: ['tipo'] });
  if (state.destAberta) { try { return await detalhe(state.destAberta); } catch (e) { if (e.status !== 404) throw e; state.destAberta = ''; } }
  const r = await API.get('/api/relatorios/destinos', consulta()), todos = [...r.destinos].filter(d => !state.q || APP.achaTexto(d.nome + ' ' + d.tipo + ' ' + d.resp, state.q)).sort((a, b) => b.total - a.total || a.nome.localeCompare(b.nome, 'pt-BR'));
  const soma = k => r.destinos.reduce((s, d) => s + Math.round(d[k] * 100), 0) / 100, max = Math.max(0, r.sem.total, ...r.destinos.map(d => d.total));
  const linha = (d, cls = '') => `<tr class="dst-tr ${cls}" data-act="dstAbrir" data-id="${esc(d.id)}" role="button" tabindex="0" aria-label="Abrir ${esc(d.nome)}"><td><b>${esc(d.nome)}</b>${d.resp ? `<br><small class="mut">${esc(d.resp)}</small>` : ''}</td><td>${d.tipo ? pill(d.tipo) : ''}${d.ativo === false ? ' <small class="mut">arquivada</small>' : ''}</td><td class="dst-n">${brl(d.pago)}</td><td class="dst-n">${brl(d.aberto)}</td><td class="dst-n"><b>${brl(d.total)}</b></td><td class="dst-cb">${cls === 'obras' ? '' : barra(d.total, max)}</td></tr>`;
  return header('Destinação dos gastos', 'Quanto foi gasto em cada unidade, setor, evento ou finalidade. Pago: o que saiu do caixa no período. A pagar: contas que vencem no período.', can('financeiro:criar') ? '<button class="btn" data-ls="novo:destinos">+ Nova destinação</button>' : '') + abas('Gastos') + filtro() +
    `<div class="grid g-kpi">${kpi('🎯', 'gold', brl(soma('total')), 'Total nas destinações')}${kpi('✅', 'green', brl(soma('pago')), 'Pago')}${kpi('🗓️', 'orange', brl(soma('aberto')), 'A pagar')}${kpi('🔍', r.sem.total ? 'red' : 'blue', brl(r.sem.total), 'Sem identificação', `<span class="${r.sem.contas ? 'down' : 'mut'}">${r.sem.contas} conta(s)</span>`)}</div>` +
    (r.destinos.length ? '' : `<div class="card empty">Nenhuma destinação cadastrada ainda. Cadastre, por exemplo, as imobiliárias, a fábrica, veículos ou um evento, e escolha a destinação ao lançar cada despesa.</div>`) +
    `<div class="tw"><table><thead><tr><th>Destinação</th><th>Tipo</th><th class="dst-n">Pago</th><th class="dst-n">A pagar</th><th class="dst-n">Total</th><th class="dst-cb"></th></tr></thead><tbody>${todos.map(d => linha(d)).join('')}${linha({ ...r.sem, nome: 'Sem identificação' }, 'sem')}${linha({ ...r.obras, nome: 'Obras' }, 'obras')}</tbody></table></div>`;
};
const abas = t => `<div class="chips">${['Gastos', 'Cadastro'].map(x => `<button class="chip ${t === x ? 'on' : ''}" data-act="tab" data-k="destinos" data-v="${x}">${x === 'Gastos' ? 'Gastos por destinação' : 'Cadastro'}</button>`).join('')}</div>`;
const abrir = id => { state.destAberta = id; window.scrollTo(0, 0); APP.render(); };
Object.assign(ACT, {
  dstAbrir: id => abrir(id), dstVoltar: () => abrir(''),
  dstPer: (_, b) => { const [de, ate] = ATALHOS[b.dataset.v][1](); state.destPeriodo = { atalho: b.dataset.v, de, ate }; APP.render(); },
  dstIdentificar: () => { state.tab.contas = 'Pagar'; const f = APP.listState('contas'); f.filtros = { situacao: '', destinoId: '__vazio' }; f.pagina = 1; location.hash = '#/contas'; },
});
document.addEventListener('change', e => { const i = e.target.closest?.('[data-dst]'); if (!i) return; const p = { ...P(), atalho: '', [i.dataset.dst]: i.value }; if (p.de && p.ate && p.de > p.ate) return APP.toast('A data inicial é depois da final.', 'erro'); state.destPeriodo = p; APP.render(); });
document.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('.dst-tr')) { e.preventDefault(); e.target.click(); } });
addEventListener('hashchange', () => { state.destAberta = ''; });
})();
