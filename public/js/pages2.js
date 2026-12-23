/* Telas operacionais: Estoque, Compras, Contas a pagar/receber, Vendas e clientes, Folha, Funcionários, Fornecedores, Contratos, Diário e Documentos. */
(function () {
'use strict';
const { $, esc, brl, brlS, num, dt, pct, by, nm, daysTo, can, low, pill, bar, header, kpi, toast, modal, closeModal, confirmBox, pedirMotivo, falha, agir, openForm, todayISO, addDays, parseMoney, mostrarErros, listPage } = APP;
const S = new Proxy({}, { get: (_, k) => APP.S[k] }), state = APP.state, PAGES = APP.pages, ACT = APP.ACT, render = () => APP.render();
const fil = (k, d = 'Todos') => state.f[k] || d;
const lbl = (l, name, input, full) => `<label class="${full ? 'full' : ''}">${l}${input}<span class="err" data-err="${name}"></span></label>`;
const sel = (name, ops, v, extra) => `<select name="${name}" ${extra || ''}>${ops.map(o => `<option value="${esc(o.v)}" ${String(o.v) === String(v) ? 'selected' : ''}>${esc(o.l)}</option>`).join('')}</select>`;
const opsNome = (arr, vazio) => (vazio ? [{ v: '', l: vazio }] : []).concat((arr || []).map(x => ({ v: x.id, l: x.nome })));
/** Diálogo com formulário: valida no servidor e mostra os erros ao lado de cada campo. */
function dialogo(titulo, corpo, okLabel, submit, wide, sobra) {
  modal(titulo, `<form class="form" id="frm" novalidate>${corpo}</form>${sobra || ''}`, `<button class="btn ghost" data-close>Cancelar</button><button class="btn" id="frmOk">${okLabel}</button>`, wide);
  const fm = $('#frm'), run = async () => { const b = $('#frmOk'); b.disabled = true; try { await submit(fm); } catch (e) { b.disabled = false; if (e.erros && Object.keys(e.erros).length) { mostrarErros(fm, e.erros); toast('Corrija os campos destacados.', 'erro'); } else falha(e); } };
  $('#frmOk').onclick = run; fm.onsubmit = e => { e.preventDefault(); run(); }; return fm;
}
const feito = async msg => { closeModal(); await APP.reload(); render(); toast(msg); };
APP.dialogo = dialogo; APP.lbl = lbl; APP.sel = sel; APP.opsNome = opsNome; APP.feito = feito;
const FORMAS = ['PIX', 'Boleto', 'Transferência', 'Dinheiro', 'Cartão', 'Cheque', 'Débito automático'].map(x => ({ v: x, l: x }));
APP.FORMAS = FORMAS;

/* ============ ESTOQUE ============ */
function matOpts(id) { return opsNome(S.materiais.filter(m => true)).map(o => ({ v: o.v, l: o.l + ' — ' + num((by(S.materiais, o.v) || {}).qtd) + ' ' + ((by(S.materiais, o.v) || {}).un || '') })); }
function openEntrada(matId) {
  if (!S.materiais.length) return toast('Cadastre um material primeiro.', 'erro'); const m0 = by(S.materiais, matId) || S.materiais[0];
  const fm = dialogo('📥 Entrada de material', lbl('Material', 'matId', sel('matId', matOpts(), m0.id), 1) + lbl('Quantidade', 'qtd', '<input name="qtd" type="number" min="0" step="any" required value="1">') + lbl('Preço unitário pago (R$)', 'precoUnit', `<input name="precoUnit" inputmode="decimal" required value="${APP.fmtMoneyIn(m0.custo || '')}">`) +
    lbl('Data', 'data', `<input name="data" type="date" value="${todayISO()}" max="${todayISO()}">`) + lbl('Nota fiscal / documento', 'doc', '<input name="doc" maxlength="60" placeholder="Ex.: NF 12345">') + lbl('Fornecedor', 'fornId', sel('fornId', opsNome(S.fornecedores, '— nenhum —'), m0.forn), 1) +
    `<label class="full chk"><input type="checkbox" name="geraConta" id="gConta"> <span>Gerar a conta a pagar deste fornecedor</span></label><div id="boxConta" class="full form" hidden style="grid-template-columns:1fr 1fr;gap:14px">${lbl('Vencimento', 'vencimento', `<input name="vencimento" type="date" value="${addDays(todayISO(), 30)}">`)}${lbl('Parcelas', 'parcelas', '<input name="parcelas" type="number" min="1" max="60" value="1">')}${APP.despesaFornecedor(m0.forn,'cat_estoque','Padrão de compras')}${APP.campoDestino()}</div>`,
    'Registrar entrada', async f => { const r = await API.post('/api/estoque/entrada', { matId: f.matId.value, qtd: Number(f.qtd.value), precoUnit: parseMoney(f.precoUnit.value), data: f.data.value, doc: f.doc.value, fornId: f.fornId.value || null, geraConta: f.geraConta.checked, catId:f.catId.value, destinoId: f.destinoId?.value || null, vencimento: f.vencimento.value, parcelas: Number(f.parcelas.value) || 1 }); await feito('Entrada registrada.' + (r.contas && r.contas.length ? ' Conta a pagar criada.' : '')); });
  fm.fornId.onchange=()=>{fm.catId.value=APP.categoriaFornecedor(fm.fornId.value)||'cat_estoque';};
  $('#gConta').onchange = e => { $('#boxConta').hidden = !e.target.checked; }; fm.matId.onchange = () => { const m = by(S.materiais, fm.matId.value); if (m) { fm.fornId.value = m.forn || ''; fm.fornId.onchange(); fm.precoUnit.value = APP.fmtMoneyIn(m.custo || ''); } };
}
function openSaida(matId, obraId) {
  if (!S.materiais.length) return toast('Cadastre um material primeiro.', 'erro'); const obras = S.obras.filter(o => o.status !== 'Concluída'); if (!obras.length) return toast('Não há obra em aberto para receber material.', 'erro'); const m0 = by(S.materiais, matId) || S.materiais[0];
  dialogo('📤 Saída de material (consumo na obra)', lbl('Material', 'matId', sel('matId', matOpts(), m0.id), 1) + lbl('Quantidade', 'qtd', '<input name="qtd" type="number" min="0" step="any" required value="1">') + lbl('Data', 'data', `<input name="data" type="date" value="${todayISO()}" max="${todayISO()}">`) + lbl('Obra que recebe o material', 'obraId', sel('obraId', opsNome(obras), obraId || obras[0].id), 1) + lbl('Observação', 'motivo', '<input name="motivo" maxlength="200" placeholder="Ex.: Laje do 5º pavimento">', 1) + '<p class="sm mut full">O custo entra na obra pelo custo médio do material.</p>',
    'Registrar saída', async f => { await API.post('/api/estoque/saida', { matId: f.matId.value, qtd: Number(f.qtd.value), data: f.data.value, obraId: f.obraId.value, motivo: f.motivo.value }); await feito('Saída registrada e custo lançado na obra.'); });
}
function openAjuste(matId) {
  if (!S.materiais.length) return; const m0 = by(S.materiais, matId) || S.materiais[0];
  dialogo('🧮 Ajuste de inventário', lbl('Material', 'matId', sel('matId', matOpts(), m0.id), 1) + lbl('Quantidade do ajuste', 'qtd', '<input name="qtd" type="number" step="any" required placeholder="+ sobra  /  − perda">') + lbl('Data', 'data', `<input name="data" type="date" value="${todayISO()}" max="${todayISO()}">`) + lbl('Motivo (obrigatório)', 'motivo', '<input name="motivo" required maxlength="200" placeholder="Ex.: perda na chuva, contagem do inventário">', 1) + '<p class="sm mut full">Use valor positivo para sobra e negativo para perda. O ajuste fica registrado no histórico.</p>',
    'Registrar ajuste', async f => { await API.post('/api/estoque/ajuste', { matId: f.matId.value, qtd: Number(f.qtd.value), data: f.data.value, motivo: f.motivo.value }); await feito('Ajuste registrado.'); });
}
Object.assign(APP, { openEntrada, openSaida, openAjuste });
PAGES.estoque = () => {
  const tab = state.tab.estoque || 'Materiais', canC = can('estoque:criar'), head = header('Estoque e Insumos', 'A quantidade e o custo médio só mudam por movimentações (entrada, saída, ajuste), todas registradas e estornáveis.',
    `<button class="btn ghost" data-ls="csv:materiais">⬇ CSV</button>${canC ? '<button class="btn ghost" data-act="mov" data-v="Saída">📤 Saída</button><button class="btn ghost" data-act="mov" data-v="Entrada">📥 Entrada</button>' : ''}${can('materiais' === 'x' ? '' : 'estoque:editar') ? '<button class="btn ghost" data-act="mov" data-v="Ajuste">🧮 Ajuste</button>' : ''}${canC ? '<button class="btn" data-act="new" data-k="materiais">+ Novo material</button>' : ''}`)
    + `<div class="grid g-kpi">${kpi('📦', 'blue', S.materiais.length, 'Itens cadastrados')}${kpi('⚠️', 'red', S.materiais.filter(low).length, 'Abaixo do mínimo')}${kpi('💰', 'gold', brlS(S.materiais.reduce((s, m) => s + m.qtd * m.custo, 0)), 'Valor em estoque')}</div>
    <div class="chips">${['Materiais', 'Movimentações', 'Sugestões de compra'].map(t => `<button class="chip ${tab === t ? 'on' : ''}" data-act="tab" data-k="estoque" data-v="${t}">${{ 'Materiais': '📦', 'Movimentações': '🔄', 'Sugestões de compra': '🛒' }[t]} ${t}</button>`).join('')}</div>`;
  if (tab === 'Movimentações') return movimentacoes(head); if (tab === 'Sugestões de compra') return sugestoes(head);
  const cat = fil('estCat'), only = state.f.estLow, qq = state.q.toLowerCase(), cats = ['Todos', ...new Set(S.materiais.map(m => m.cat))];
  const locais = APP.META.entidades.materiais?.campos.local.opcoes || [], loc = fil('estLoc', ''), noLocal = m => !loc || (loc === '__outro' ? !locais.includes(m.local) : m.local === loc);
  const rows = S.materiais.filter(m => (cat === 'Todos' || m.cat === cat) && noLocal(m) && (!only || low(m)) && (!qq || (m.nome + m.cat + m.local).toLowerCase().includes(qq)));
  return head + `<div class="filters"><select data-sel="estCat" aria-label="Categoria">${cats.map(c => `<option ${c === cat ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select><select data-sel="estLoc" aria-label="Local de armazenagem"><option value="">Local: todos</option>${locais.map(l => `<option ${l === loc ? 'selected' : ''}>${esc(l)}</option>`).join('')}<option value="__outro" ${loc === '__outro' ? 'selected' : ''}>Sem local definido</option></select><button class="chip ${only ? 'on' : ''}" data-act="lowonly" aria-pressed="${!!only}">⚠️ Só itens em alerta</button></div>` +
    (rows.length ? `<div class="tw"><table><thead><tr><th>Material</th><th>Estoque</th><th>Mínimo</th><th>Situação</th><th>Custo médio</th><th>Valor</th><th>Fornecedor</th><th></th></tr></thead><tbody>${rows.map(m => `<tr><td><div class="mat-nome">${APP.fotoMaterial(m.id, m.foto, 'sm')}<span><b>${esc(m.nome)}</b><br><small class="mut">${esc(m.cat)}${m.local ? ' · ' + esc(m.local) : ''}</small></span></div></td><td><b>${num(m.qtd)}</b> ${esc(m.un)}<div style="margin-top:6px;width:120px">${bar(pct(m.qtd, m.min * 2), low(m) ? 'r' : 'g')}</div></td><td>${num(m.min)}</td><td>${low(m) ? '<span class="pill c-red">⚠ Repor</span>' : '<span class="pill c-green">OK</span>'}</td><td>${brl(m.custo)}</td><td>${brlS(m.qtd * m.custo)}</td><td>${esc(nm(S.fornecedores, m.forn))}</td>
      <td><div class="acts">${canC ? `<button class="btn green sm" data-act="mov" data-v="Entrada" data-id="${m.id}" aria-label="Entrada de ${esc(m.nome)}">＋</button><button class="btn ghost sm" data-act="mov" data-v="Saída" data-id="${m.id}" aria-label="Saída de ${esc(m.nome)}">－</button>` : ''}${can('estoque:editar') ? `<button class="btn ghost sm" data-act="edit" data-k="materiais" data-id="${m.id}" aria-label="Editar">✏️</button><button class="btn ghost sm" data-act="arq" data-k="materiais" data-id="${m.id}" aria-label="Arquivar">🗄</button>` : ''}${can('estoque:excluir') ? `<button class="btn red sm" data-act="del" data-k="materiais" data-id="${m.id}" aria-label="Excluir">🗑</button>` : ''}</div></td></tr>`).join('')}</tbody></table></div>` : `<div class="card empty">${S.materiais.length ? 'Nenhum material encontrado.' : 'Nenhum material cadastrado.'}</div>`);
};
async function movimentacoes(head) {
  const st = APP.listState('movs'), f = st.filtros;
  const r = await API.get('/api/estoque/movimentacoes', Object.assign({ busca: state.q, pagina: st.pagina, tamanho: 25 }, f)), paginas = Math.max(1, Math.ceil(r.total / r.tamanho));
  return head + `<div class="filters"><select data-lsf="movs:tipo" aria-label="Tipo"><option value="">Tipo: todos</option>${['Entrada', 'Saída', 'Venda', 'Devolução', 'Ajuste', 'Estorno'].map(t => `<option ${f.tipo === t ? 'selected' : ''}>${t}</option>`).join('')}</select><select data-lsf="movs:matId" aria-label="Material"><option value="">Material: todos</option>${S.materiais.map(m => `<option value="${m.id}" ${f.matId === m.id ? 'selected' : ''}>${esc(m.nome)}</option>`).join('')}</select><select data-lsf="movs:obraId" aria-label="Obra"><option value="">Obra: todas</option>${S.obras.map(o => `<option value="${o.id}" ${f.obraId === o.id ? 'selected' : ''}>${esc(o.nome)}</option>`).join('')}</select><span class="mut sm" style="margin-left:auto">${r.total} movimentações</span></div>` +
    (r.itens.length ? `<div class="tw"><table><thead><tr><th>Data</th><th>Tipo</th><th>Material</th><th>Quantidade</th><th>Custo un.</th><th>Valor</th><th>Obra / observação</th><th>Por</th><th></th></tr></thead><tbody>${r.itens.map(v => `<tr${v.estornada ? ' class="arq"' : ''}><td>${dt(v.data)}</td><td>${pill(v.tipo)}${v.estornada ? ' <small class="mut">estornada</small>' : ''}</td><td><b>${esc(v.matNome)}</b></td><td>${v.sinal > 0 ? '+' : '−'}${num(v.qtd)} ${esc(v.unidade)}</td><td>${brl(v.custoUnit)}</td><td>${brl(v.valor)}</td><td>${esc((v.obraNome ? v.obraNome + ' · ' : '') + (v.fornNome ? v.fornNome + ' · ' : '') + (v.doc ? v.doc + ' · ' : '') + (v.motivo || ''))}</td><td class="mut sm">${esc(v.por || '—')}</td><td>${v.vendaMatId && v.tipo === 'Venda' && !v.estornada ? (can('vendasmat:ver') ? `<button class="btn ghost sm" data-act="vmAbrirDoEstoque" data-id="${v.vendaMatId}">Ver venda nº ${String(v.vendaNumero).padStart(4, '0')}</button>` : '') : can('estoque:estornar') && !v.estornada && v.tipo !== 'Estorno' ? `<button class="btn ghost sm" data-act="movEstorno" data-id="${v.id}">↩ Estornar</button>` : ''}</td></tr>`).join('')}</tbody></table></div><div class="pager"><button class="btn ghost sm" data-act="movPag" data-v="${st.pagina - 1}" ${st.pagina <= 1 ? 'disabled' : ''}>◀ Anterior</button><span class="sm mut">Página ${st.pagina} de ${paginas}</span><button class="btn ghost sm" data-act="movPag" data-v="${st.pagina + 1}" ${st.pagina >= paginas ? 'disabled' : ''}>Próxima ▶</button></div>` : '<div class="card empty">Nenhuma movimentação encontrada.</div>');
}
async function sugestoes(head) {
  if (!can('compras:ver')) return head + '<div class="card empty">Seu perfil não vê as sugestões de compra.</div>';
  const r = await API.get('/api/estoque/sugestoes');
  return head + `<p class="sm mut" style="margin-bottom:12px">O que falta comprar para os passos que ainda não foram baixados: precisa − estoque − o que já está em pedido.</p>` + (r.length ? `<div class="tw"><table><thead><tr><th>Material</th><th>Precisa</th><th>Em estoque</th><th>Já pedido</th><th>Falta</th><th>Custo estimado</th></tr></thead><tbody>${r.map(s => `<tr><td><b>${esc(s.nome)}</b></td><td>${num(s.precisa)} ${esc(s.unidade)}</td><td>${num(s.estoque)}</td><td>${num(s.jaPedido)}</td><td><b class="down">${num(s.falta)}</b></td><td>${brl(s.custoEstimado)}</td></tr>`).join('')}</tbody></table></div>${can('compras:criar') ? '<div class="acts" style="margin-top:14px"><button class="btn" data-act="pedidoSug">🛒 Criar pedido de compra com estas sugestões</button></div>' : ''}` : '<div class="card empty">✓ Os passos pendentes estão cobertos pelo estoque e pelos pedidos.</div>');
}
Object.assign(ACT, { mov: (id, b) => (b.dataset.v === 'Entrada' ? openEntrada(id) : b.dataset.v === 'Saída' ? openSaida(id) : openAjuste(id)), lowonly: () => { state.f.estLow = !state.f.estLow; render(); },
  movEstorno: id => pedirMotivo('Estornar movimentação', 'Cria o movimento oposto: o estoque e o custo da obra voltam. O original continua no histórico.', m => agir(() => API.post(`/api/estoque/movimentacoes/${id}/estornar`, { motivo: m }), 'Movimentação estornada.'), 'Estornar'),
  movPag: (id, b) => { APP.listState('movs').pagina = Math.max(1, +b.dataset.v); render(); }, pedidoSug: async () => { const r = await API.get('/api/estoque/sugestoes').catch(falha); if (r) openPedido({ itens: r.map(s => ({ matId: s.matId, qtd: s.falta, precoUnit: s.custoUnit })), fornId: (r[0] || {}).fornId }); } });
$('#view').addEventListener('change', e => { const s = e.target.closest('[data-sel]'); if (s) { state.f[s.dataset.sel] = s.value; render(); } });

/* ============ COMPRAS ============ */
function openPedido(pre, id) {
  const itens = (pre && pre.itens && pre.itens.length ? pre.itens : [{ matId: (S.materiais[0] || {}).id, qtd: 1, precoUnit: (S.materiais[0] || {}).custo || 0 }]);
  const linha = i => `<div class="mrow"><select name="mat">${S.materiais.map(m => `<option value="${m.id}" ${m.id === i.matId ? 'selected' : ''}>${esc(m.nome)} (${esc(m.un)})</option>`).join('')}</select><input name="q" type="number" min="0" step="any" value="${i.qtd}" aria-label="Quantidade"><input name="p" inputmode="decimal" value="${APP.fmtMoneyIn(i.precoUnit)}" aria-label="Preço unitário"><button type="button" class="btn red sm" data-rm aria-label="Remover item">✕</button></div>`;
  const fm = dialogo(id ? 'Editar pedido de compra' : 'Novo pedido de compra', lbl('Fornecedor', 'fornId', sel('fornId', opsNome(S.fornecedores, '— escolha —'), pre && pre.fornId), 1) + lbl('Obra de destino (opcional)', 'obraId', sel('obraId', opsNome(S.obras, '— nenhuma (estoque geral) —'), pre && pre.obraId)) + lbl('Data', 'data', `<input name="data" type="date" value="${(pre && pre.data) || todayISO()}">`) + lbl('Parcelas do pagamento', 'parcelas', `<input name="parcelas" type="number" min="1" max="60" value="${(pre && pre.parcelas) || 1}">`) + lbl('Vencimento da 1ª parcela', 'primeiroVenc', `<input name="primeiroVenc" type="date" value="${(pre && pre.primeiroVenc) || addDays(todayISO(), 30)}">`) +
    `<div class="full itens-ped"><b class="sm">Itens (material · quantidade · preço unitário)</b><div id="itens" style="margin-top:8px">${itens.map(linha).join('')}</div><button type="button" class="btn ghost sm" id="addI">+ Adicionar item</button><span class="err" data-err="itens"></span><p class="sm mut" id="totP" style="margin-top:8px"></p></div>` + lbl('Observações', 'obs', `<input name="obs" maxlength="500" value="${esc((pre && pre.obs) || '')}">`, 1), id ? 'Salvar pedido' : 'Criar pedido (rascunho)',
    async f => { const its = [...document.querySelectorAll('#itens .mrow')].map(r => ({ matId: r.querySelector('select').value, qtd: Number(r.querySelector('[name=q]').value), precoUnit: parseMoney(r.querySelector('[name=p]').value) })); const d = { fornId: f.fornId.value, obraId: f.obraId.value || null, data: f.data.value, parcelas: Number(f.parcelas.value) || 1, primeiroVenc: f.primeiroVenc.value, itens: its, obs: f.obs.value }; if (id) { d.versao = pre.versao; await API.put('/api/pedidos/' + id, d); } else await API.post('/api/pedidos', d); await feito('Pedido salvo.'); }, true);
  const tot = () => { const t = [...document.querySelectorAll('#itens .mrow')].reduce((s, r) => s + (Number(r.querySelector('[name=q]').value) || 0) * (Number(parseMoney(r.querySelector('[name=p]').value)) || 0), 0); $('#totP').innerHTML = 'Total do pedido: <b>' + brl(t) + '</b>'; }; tot();
  $('#addI').onclick = () => { $('#itens').insertAdjacentHTML('beforeend', linha({ matId: (S.materiais[0] || {}).id, qtd: 1, precoUnit: 0 })); tot(); }; $('#itens').addEventListener('click', e => { if (e.target.closest('[data-rm]')) { e.target.closest('.mrow').remove(); tot(); } }); fm.addEventListener('input', tot);
}
PAGES.compras = async () => {
  const st = APP.listState('ped'), f = st.filtros, r = await API.get('/api/pedidos', Object.assign({ pagina: st.pagina, tamanho: 25 }, f)), paginas = Math.max(1, Math.ceil(r.total / r.tamanho));
  return header('Compras', 'Pedido → envio → recebimento (entra no estoque e gera a conta a pagar). O recebimento pode ser estornado inteiro.', `<button class="btn ghost" data-act="verSug">💡 Ver sugestões de compra</button>${can('compras:criar') ? '<button class="btn" data-act="pedNovo">+ Novo pedido</button>' : ''}`) +
    `<div class="filters"><select data-lsf="ped:status" aria-label="Situação"><option value="">Situação: todas</option>${['Rascunho', 'Enviado', 'Recebido parcial', 'Recebido', 'Cancelado'].map(t => `<option ${f.status === t ? 'selected' : ''}>${t}</option>`).join('')}</select><select data-lsf="ped:fornId" aria-label="Fornecedor"><option value="">Fornecedor: todos</option>${S.fornecedores.map(x => `<option value="${x.id}" ${f.fornId === x.id ? 'selected' : ''}>${esc(x.nome)}</option>`).join('')}</select></div>` +
    (r.itens.length ? `<div class="tw"><table><thead><tr><th>Nº</th><th>Data</th><th>Fornecedor</th><th>Itens</th><th>Total</th><th>Recebido</th><th>Situação</th><th></th></tr></thead><tbody>${r.itens.map(p => `<tr><td><b>#${p.numero}</b></td><td>${dt(p.data)}</td><td>${esc(p.fornNome)}</td><td>${p.itens.length}</td><td>${brl(p.total)}</td><td>${brl(p.recebido)}</td><td>${pill(p.status)}</td><td><button class="btn ghost sm" data-act="pedVer" data-id="${p.id}">Abrir</button></td></tr>`).join('')}</tbody></table></div><div class="pager"><button class="btn ghost sm" data-act="pedPag" data-v="${st.pagina - 1}" ${st.pagina <= 1 ? 'disabled' : ''}>◀</button><span class="sm mut">Página ${st.pagina} de ${paginas}</span><button class="btn ghost sm" data-act="pedPag" data-v="${st.pagina + 1}" ${st.pagina >= paginas ? 'disabled' : ''}>▶</button></div>` : '<div class="card empty">Nenhum pedido de compra.</div>');
};
async function verPedido(id) {
  let p; try { p = await API.get('/api/pedidos/' + id); } catch (e) { return falha(e); } const ed = can('compras:editar');
  modal(`Pedido #${p.numero} — ${esc(p.fornNome)}`, `<p class="sm mut">${pill(p.status)} · ${dt(p.data)} · ${p.parcelas}x a partir de ${dt(p.primeiroVenc)}${p.obraId ? ' · obra ' + esc(nm(S.obras, p.obraId)) : ''}</p><div class="tw"><table><thead><tr><th>Material</th><th>Pedido</th><th>Preço un.</th><th>Recebido</th><th>Total</th></tr></thead><tbody>${p.itens.map(i => `<tr><td>${esc(i.matNome)}</td><td>${num(i.qtd)} ${esc(i.unidade)}</td><td>${brl(i.precoUnit)}</td><td>${num(i.qtdRecebida)}</td><td>${brl(i.qtd * i.precoUnit)}</td></tr>`).join('')}</tbody></table></div><p style="margin-top:10px"><b>Total ${brl(p.total)}</b> · recebido ${brl(p.recebido)}</p>
  ${p.recebimentos.length ? `<h3 style="margin:14px 0 8px;font-size:1rem">Recebimentos</h3>${p.recebimentos.map(r => `<div class="row sm" style="padding:6px 0"><span>${dt(r.data)} · ${esc(r.doc || 'sem NF')} · ${brl(r.valor)}</span>${can('estoque:estornar') ? `<button class="btn ghost sm" data-pe="estorno:${r.recId}">↩ Estornar recebimento</button>` : ''}</div>`).join('')}` : ''}${p.obs ? `<p class="sm mut">${esc(p.obs)}</p>` : ''}`,
    `<button class="btn ghost" data-close>Fechar</button>${ed && p.status === 'Rascunho' ? '<button class="btn ghost" id="pEd">✏️ Editar</button><button class="btn" id="pEnv">Enviar ao fornecedor</button>' : ''}${ed && ['Enviado', 'Recebido parcial'].includes(p.status) ? '<button class="btn green" id="pRec">📥 Receber material</button>' : ''}${ed && p.status !== 'Cancelado' && p.status !== 'Recebido' ? '<button class="btn red" id="pCan">Cancelar pedido</button>' : ''}`, true);
  const x = n => $(n); if (x('#pEd')) x('#pEd').onclick = () => { closeModal(); openPedido(p, p.id); }; if (x('#pEnv')) x('#pEnv').onclick = () => { closeModal(); agir(() => API.post(`/api/pedidos/${id}/enviar`), 'Pedido enviado.'); }; if (x('#pRec')) x('#pRec').onclick = () => receberPedido(p);
  if (x('#pCan')) x('#pCan').onclick = () => { closeModal(); pedirMotivo('Cancelar pedido', 'Só é possível se não houver recebimento vigente.', m => agir(() => API.post(`/api/pedidos/${id}/cancelar`, { motivo: m }), 'Pedido cancelado.'), 'Cancelar pedido'); };
  $('#modal').querySelectorAll('[data-pe]').forEach(b => b.onclick = () => { const rec = b.dataset.pe.split(':')[1]; closeModal(); pedirMotivo('Estornar recebimento', 'O estoque volta e a conta a pagar gerada é cancelada (se ainda não houver pagamento).', m => agir(() => API.post(`/api/pedidos/${id}/recebimentos/${rec}/estornar`, { motivo: m }), 'Recebimento estornado.'), 'Estornar'); });
}
function receberPedido(p) {
  dialogo(`Receber material — pedido #${p.numero}`, p.itens.filter(i => i.qtd - i.qtdRecebida > 0).map(i => lbl(`${esc(i.matNome)} <small class="mut">(pendente ${num(i.qtd - i.qtdRecebida)} ${esc(i.unidade)})</small>`, 'itens', `<input type="number" min="0" step="any" max="${i.qtd - i.qtdRecebida}" value="${i.qtd - i.qtdRecebida}" data-item="${i.id}">`, 1)).join('') + lbl('Nota fiscal', 'doc', '<input name="doc" maxlength="60">') + lbl('Data do recebimento', 'data', `<input name="data" type="date" value="${todayISO()}" max="${todayISO()}">`) + lbl('Vencimento da conta a pagar', 'primeiroVenc', `<input name="primeiroVenc" type="date" value="${p.primeiroVenc || addDays(todayISO(), 30)}">`) + APP.despesaFornecedor(p.fornId,'cat_estoque','Padrão de compras') + APP.campoDestino() + '<p class="sm mut full">O estoque entra pelo preço do pedido e a conta a pagar é criada com as parcelas combinadas.</p>',
    'Confirmar recebimento', async f => { const itens = [...document.querySelectorAll('[data-item]')].map(i => ({ itemId: i.dataset.item, qtd: Number(i.value) })).filter(i => i.qtd > 0); await API.post(`/api/pedidos/${p.id}/receber`, { itens, doc: f.doc.value, data: f.data.value, primeiroVenc: f.primeiroVenc.value, catId:f.catId.value, destinoId: f.destinoId?.value || null }); await feito('Material recebido, estoque e conta a pagar atualizados.'); });
}
Object.assign(ACT, { verSug: () => { state.tab.estoque = 'Sugestões de compra'; location.hash = '#/estoque'; }, pedNovo: () => openPedido(), pedVer: id => verPedido(id), pedPag: (id, b) => { APP.listState('ped').pagina = Math.max(1, +b.dataset.v); render(); } });
APP.openPedido = openPedido;

/* ============ CONTAS A PAGAR / RECEBER ============ */
const cats = tipo => APP.categoriasPara(tipo === 'Pagar' ? 'Despesa' : 'Receita');
/** Um campo só, com o caminho completo ("Principal › Subcategoria"): digitar o nome da subcategoria já a encontra. */
function camposCategoria(tipo, id, anterior) {
  const natureza = tipo === 'Pagar' ? 'Despesa' : 'Receita', opcoes = opsNome(APP.opcoesCategorias(natureza), 'Selecione a categoria');
  if (id && anterior && !opcoes.some(o => o.v === id)) opcoes.push({ v: id, l: anterior });
  if (opcoes.length < 2) return `<p class="full mut">Cadastre uma categoria de ${natureza.toLowerCase()} para lançar esta conta.</p>`;
  return lbl('Categoria de ' + natureza.toLowerCase(), 'catId', sel('catId', opcoes, id, 'required'), 1);
}
function novaConta(tipo, pre) {
  if (!cats(tipo).length) {
    const natureza = tipo === 'Pagar' ? 'Despesa' : 'Receita';
    modal('Categoria necessária', `<p>Cadastre uma categoria de ${natureza.toLowerCase()} ou altere uma existente para Receita e Despesa.</p>`,
      '<button class="btn ghost" data-close>Fechar</button><button class="btn" id="gerirCat">Categorias financeiras</button>');
    $('#gerirCat').onclick=()=>{closeModal();location.hash='#/categoriasFin';};
    return;
  }
  pre = pre || {}; const pagar = tipo === 'Pagar';
  const fm = dialogo(pagar ? 'Nova conta a pagar' : 'Nova conta a receber', lbl('Descrição', 'descricao', `<input name="descricao" required maxlength="200" value="${esc(pre.descricao || '')}" placeholder="${pagar ? 'Ex.: Empreiteiro — fundação' : 'Ex.: Entrada da unidade 101'}">`, 1) + lbl('Valor total (R$)', 'valor', '<input name="valor" inputmode="decimal" required placeholder="0,00">') + lbl('Vencimento', 'vencimento', `<input name="vencimento" type="date" required value="${pre.vencimento || addDays(todayISO(), 10)}">`) +
    lbl('Competência', 'competencia', `<input name="competencia" type="date" required value="${todayISO()}">`) +
    lbl('Parcelas', 'parcelas', '<input name="parcelas" type="number" min="1" max="60" value="1">') + camposCategoria(tipo,pre.catId) + lbl('Obra', 'obraId', sel('obraId', opsNome(S.obras, '— nenhuma —'), pre.obraId)) +
    (pagar ? lbl('Fornecedor', 'fornId', sel('fornId', opsNome(S.fornecedores, '— nenhum —'), pre.fornId)) : lbl('Cliente', 'clienteId', sel('clienteId', opsNome(S.clientes, '— nenhum —'), pre.clienteId)) + lbl('Empreendimento', 'empId', sel('empId', opsNome(S.empreendimentos, '— nenhum —'), pre.empId))) + lbl('Documento / NF', 'doc', '<input name="doc" maxlength="60">') + (pagar ? APP.campoDestino(pre.destinoId) : '') +
    `<div class="full form lt-prev" id="boxPrev">${APP.camposPrevisao()}</div><label class="full chk"><input type="checkbox" name="jaPago" id="jaP"> <span>${pagar ? 'Já foi paga' : 'Já foi recebida'} (lançar a baixa agora)</span></label><div id="boxPago" class="full form" hidden style="grid-template-columns:1fr 1fr;gap:14px">${lbl('Data da baixa', 'data', `<input name="dataPago" type="date" value="${todayISO()}" max="${todayISO()}">`)}${lbl('Forma', 'forma', sel('forma', FORMAS))}${lbl('Caixa / banco', 'bancoId', sel('bancoId', opsNome(S.bancos), 'banco_caixa'), 1)}</div><p class="sm mut full">Despesa só entra no custo da obra se a categoria for marcada com "entra no custo da obra".</p>`,
    'Lançar', async f => { const d = { tipo, descricao: f.descricao.value, valor: parseMoney(f.valor.value), vencimento: f.vencimento.value, competencia: f.competencia.value, parcelas: Number(f.parcelas.value) || 1, catId: f.catId.value, obraId: f.obraId.value || null, doc: f.doc.value, fornId: pagar ? f.fornId.value || null : null, clienteId: pagar ? null : f.clienteId.value || null, empId: pagar ? null : f.empId.value || null }; if (f.destinoId) d.destinoId = f.destinoId.value || null; if (!f.jaPago.checked) Object.assign(d, APP.lerPrevisao(f)); if (f.jaPago.checked) { APP.validarBaixa(f); d.jaPago = { data: f.dataPago.value, forma: f.forma.value, bancoId:f.bancoId.value }; } await API.post('/api/contas', d); await feito('Conta lançada.'); }, true);
  if(pagar) {
    let sugerida = null;
    fm.fornId.onchange=()=>{
      const id=APP.categoriaFornecedor(fm.fornId.value), categoria=cats(tipo).find(c=>c.id===id);
      if (!categoria && (fm.catId.value || null) !== sugerida) return;
      sugerida=categoria ? id : null;
      fm.catId.value=categoria ? id : '';
    };
    if(pre.fornId && !pre.catId) fm.fornId.onchange();
  }
  APP.camposBaixa(fm,S);
  APP.ligarPrevisao(fm);
  $('#jaP').onchange = e => { $('#boxPago').hidden = !e.target.checked; $('#boxPrev').hidden = e.target.checked; };
}
function abrirBaixa(id, depois) {
  API.get('/api/contas/' + id).then(c => {
    const pagar = c.tipo === 'Pagar', bancos = (S.bancos || []).map(b => ({ v: b.id, l: b.nome }));
    const fm = dialogo((pagar ? '💸 Pagar: ' : '💵 Receber: ') + esc(c.descricao), `<p class="sm mut full">Saldo da conta: <b>${brl(c.saldo)}</b> · vencimento ${dt(c.vencimento)}</p>` + lbl('Valor baixado (R$)', 'valor', `<input name="valor" inputmode="decimal" value="${APP.fmtMoneyIn(c.saldo)}">`) + lbl('Data', 'data', `<input name="data" type="date" value="${todayISO()}" max="${todayISO()}">`) + lbl('Desconto (R$)', 'desconto', '<input name="desconto" inputmode="decimal" placeholder="0,00">') + lbl('Juros (R$)', 'juros', '<input name="juros" inputmode="decimal" placeholder="0,00">') + lbl('Multa (R$)', 'multa', '<input name="multa" inputmode="decimal" placeholder="0,00">') + lbl('Forma', 'forma', sel('forma', FORMAS)) + lbl('Caixa / banco', 'bancoId', sel('bancoId', bancos, 'banco_caixa')) + lbl('Comprovante / documento', 'doc', '<input name="doc" maxlength="60">', 1) + '<p class="sm full" id="prevB"></p>',
      'Confirmar baixa', async f => { APP.validarBaixa(f); await API.post(`/api/contas/${id}/liquidar`, { valor: parseMoney(f.valor.value), data: f.data.value, desconto: parseMoney(f.desconto.value) || 0, juros: parseMoney(f.juros.value) || 0, multa: parseMoney(f.multa.value) || 0, forma: f.forma.value, bancoId: f.bancoId.value, doc: f.doc.value }); await APP.reload(); render(); toast('Baixa registrada.'); closeModal(); if (depois) depois(); });
    APP.camposBaixa(fm,S);
    if (c.formaPrevista) {
      const forma=fm.elements.forma;
      if (![...forma.options].some(o=>o.value===c.formaPrevista)) forma.add(new Option(c.formaPrevista,c.formaPrevista));
      forma.value=c.formaPrevista;
      forma.dispatchEvent(new Event('change'));
    }
    if (c.bancoPrevistoId && !fm.elements.bancoId.disabled) fm.elements.bancoId.value=c.bancoPrevistoId;
    const prev = () => { const v = +parseMoney(fm.valor.value) || 0, d = +parseMoney(fm.desconto.value) || 0, j = +parseMoney(fm.juros.value) || 0, m = +parseMoney(fm.multa.value) || 0; $('#prevB').innerHTML = `${pagar ? 'Sai do caixa' : 'Entra no caixa'}: <b>${brl(v - d + j + m)}</b> <span class="mut">(valor − desconto + juros + multa)</span>`; }; prev(); fm.addEventListener('input', prev);
  }).catch(falha);
}
function abrirConta(id, depois) {
  API.get('/api/contas/' + id).then(c => {
    const liq = c.liquidacoes;
    modal(esc(c.descricao), `<p class="sm mut">${pill(c.tipo === 'Pagar' ? 'Despesa' : 'Receita')} ${pill(c.situacao)} · ${esc(c.catNome)} · vencimento ${dt(c.vencimento)} · competência ${dt(c.competencia)}${c.parcelas > 1 ? ` · parcela ${c.parcela}/${c.parcelas}` : ''}</p>
    <div class="det-grid"><div><small>Valor</small><b>${brl(c.valor)}</b></div><div><small>Pago/recebido</small><b class="up">${brl(c.pago)}</b></div><div><small>Saldo</small><b>${brl(c.saldo)}</b></div><div><small>Obra</small><b>${esc(c.obraNome || '—')}</b></div><div><small>${c.tipo === 'Pagar' ? 'Fornecedor' : 'Cliente'}</small><b>${esc(c.fornNome || c.clienteNome || '—')}</b></div><div><small>Documento</small><b>${esc(c.doc || '—')}</b></div>${c.tipo === 'Pagar' ? `<div><small>Destinação do gasto</small><b>${esc(c.destinoNome || '—')}</b></div>` : ''}<div><small>Forma prevista</small><b>${esc(c.formaPrevista || '—')}</b></div><div><small>Conta prevista</small><b>${esc(c.bancoPrevistoNome || '—')}</b></div></div>
    ${c.despesaId ? `<p class="dp-text"><b>${esc(c.formaPrevista)} · ${c.parcela}/${c.parcelas}</b> ${esc(c.obs)}<br>${esc(c.historico)}</p>` : ''}
    ${c.motivoCancelamento ? `<p class="sm down">Cancelada: ${esc(c.motivoCancelamento)}</p>` : ''}<h3 style="margin:14px 0 8px;font-size:1rem">Baixas</h3>
    ${liq.length ? `<div class="tw"><table><thead><tr><th>Data</th><th>Valor</th><th>Desc.</th><th>Juros</th><th>Multa</th><th>Caixa</th><th>Forma / caixa</th><th>Por</th><th></th></tr></thead><tbody>${liq.map(l => `<tr${l.estornada ? ' class="arq"' : ''}><td>${dt(l.data)}</td><td>${brl(l.valor)}</td><td>${brl(l.desconto)}</td><td>${brl(l.juros)}</td><td>${brl(l.multa)}</td><td><b>${brl(l.caixa)}</b></td><td>${esc(l.forma)} · ${esc(l.bancoNome || '')}</td><td class="sm mut">${esc(l.por || '')}</td><td>${l.estornada ? `<small class="mut" title="${esc(l.motivoEstorno)}">estornada: ${esc(l.motivoEstorno)}</small>` : can('financeiro:estornar') ? `<button class="btn ghost sm" data-lq="${l.id}">↩ Estornar</button>` : ''}</td></tr>`).join('')}</tbody></table></div>` : '<p class="sm mut">Nenhuma baixa.</p>'}`,
      `<button class="btn ghost" data-close>Fechar</button>${c.status !== 'Cancelada' && can('financeiro:editar') ? (c.travada ? (c.saldo > 0 ? '<button class="btn ghost" id="cPrev">✏️ Forma e conta</button>' : '') : '<button class="btn ghost" id="cEd">✏️ Editar</button>') : ''}${!c.despesaId && c.status !== 'Cancelada' && can('financeiro:estornar') ? '<button class="btn red" id="cCan">Cancelar conta</button>' : ''}${c.saldo > 0 && c.status !== 'Cancelada' && can('financeiro:liquidar') ? `<button class="btn green" id="cBx">${c.tipo === 'Pagar' ? '💸 Pagar' : '💵 Receber'}</button>` : ''}`, true);
    const fim = () => { if (depois) depois(); };
    $('#modal').querySelectorAll('[data-lq]').forEach(b => b.onclick = () => pedirMotivo('Estornar baixa', 'A baixa continua no histórico, marcada como estornada, e o saldo da conta volta.', async m => { try { await API.post(`/api/liquidacoes/${b.dataset.lq}/estornar`, { motivo: m }); await APP.reload(); render(); toast('Baixa estornada.'); abrirConta(id, depois); } catch (e) { falha(e); abrirConta(id, depois); } }, 'Estornar'));
    if ($('#cBx')) $('#cBx').onclick = () => abrirBaixa(id, fim); if ($('#cCan')) $('#cCan').onclick = () => pedirMotivo('Cancelar conta', 'Só é possível sem baixas vigentes. A conta fica registrada como cancelada.', async m => { try { await API.post(`/api/contas/${id}/cancelar`, { motivo: m }); await APP.reload(); render(); toast('Conta cancelada.'); fim(); } catch (e) { falha(e); } }, 'Cancelar conta');
    if ($('#cPrev')) $('#cPrev').onclick = () => APP.ligarPrevisao(dialogo('Forma e conta previstas', APP.camposPrevisao(c) + '<p class="sm mut full">Fica salvo para a hora da baixa: nada é pago agora. Os outros dados desta parcela vêm do lançamento de origem e são alterados lá.</p>', 'Salvar',
      async f => { await API.put(`/api/contas/${id}/previsao`, { versao: c.versao, ...APP.lerPrevisao(f) }); await APP.reload(); render(); toast('Forma e conta previstas salvas.'); abrirConta(id, depois); }));
    if ($('#cEd')) $('#cEd').onclick = () => { const fm = dialogo('Editar conta', lbl('Descrição', 'descricao', `<input name="descricao" value="${esc(c.descricao)}" maxlength="200">`, 1) + lbl('Vencimento', 'vencimento', `<input name="vencimento" type="date" value="${c.vencimento}">`) + lbl('Competência', 'competencia', `<input name="competencia" type="date" value="${c.competencia}">`) + camposCategoria(c.tipo,c.catId,c.catNome) + lbl('Obra', 'obraId', sel('obraId', opsNome(S.obras, '— nenhuma —'), c.obraId)) + lbl('Documento', 'doc', `<input name="doc" value="${esc(c.doc)}" maxlength="60">`) + (c.tipo === 'Pagar' ? APP.campoDestino(c.destinoId, c.destinoNome) : '') + (c.saldo > 0 ? APP.camposPrevisao(c) : '') + (c.pago === 0 && !c.vendaId && !c.medicaoId && !c.folhaId && !c.pedidoId ? lbl('Valor (R$)', 'valor', `<input name="valor" inputmode="decimal" value="${APP.fmtMoneyIn(c.valor)}">`) : '<p class="sm mut full">O valor não pode ser alterado (há baixas ou vem de outra operação).</p>'),
      'Salvar', async f => { const d = { versao: c.versao, descricao: f.descricao.value, vencimento: f.vencimento.value, competencia: f.competencia.value, catId: f.catId.value, obraId: f.obraId.value || null, doc: f.doc.value }; if (f.valor) d.valor = parseMoney(f.valor.value); if (f.destinoId) d.destinoId = f.destinoId.value || null; if (f.formaPrevista) Object.assign(d, APP.lerPrevisao(f)); await API.put('/api/contas/' + id, d); await APP.reload(); render(); toast('Conta atualizada.'); abrirConta(id, depois); }, true); if (c.saldo > 0) APP.ligarPrevisao(fm); };
  }).catch(falha);
}
Object.assign(APP, { novaConta, abrirBaixa, abrirConta });
PAGES.contas = async () => {
  const tab = state.tab.contas || 'Pagar';
  if (tab === 'Caixas e bancos') return APP.listPage({ ent: 'bancos', acoesTopo:APP.botaoFormas, titulo: 'Contas', sub: 'Caixa e bancos usados nas baixas', antes: contasTabs(tab), cols: ['nome', 'tipo', { h: 'Saldo atual', f: r => { const s = (APP.saldos || []).find(b => b.id === r.id); return s ? `<b class="${s.saldo < 0 ? 'down' : 'up'}">${brl(s.saldo)}</b>` : '—'; } }] });
  if (tab === 'Categorias') return categoriasFinanceiras(contasTabs(tab));
  if (tab === 'DRE') return dreGerencial();
  const st = APP.listState('contas'), f = st.filtros, r0 = await API.get('/api/financeiro/resumo'); APP.saldos = r0.saldos;
  const q = { tipo: tab === 'Todas' ? '' : (tab === 'Receber' ? 'Receber' : 'Pagar'), situacao: f.situacao === undefined ? 'EmAberto' : f.situacao, obraId: f.obraId, destinoId: tab === 'Receber' ? undefined : f.destinoId, venc_de: f.de, venc_ate: f.ate, busca: state.q, pagina: st.pagina, tamanho: 25, ordem: 'vencimento' };
  const r = await API.get('/api/contas', q), paginas = Math.max(1, Math.ceil(r.total / r.tamanho)), P = r0.pagar, R = r0.receber, lote = APP.lote.ativo(tab); if (lote) APP.lote.sincronizar(tab, r.itens); else APP.lote.limpar();
  ACT.pagarExportar=(_,b)=>API.baixar('/api/relatorios/pagar.'+b.dataset.v+API.qs(q),'contas-a-pagar.'+b.dataset.v).catch(falha);
  return header('Contas a pagar e a receber', 'Cada conta tem baixas parciais, juros, multa e desconto; o saldo e a situação são sempre calculados a partir das baixas.', `${can('financeiro:criar') ? '<button class="btn ghost" data-act="novaConta" data-v="Receber">+ A receber</button><button class="btn" data-act="novaConta" data-v="Pagar">+ A pagar</button>' : ''}`) +
    `<div class="grid g-kpi">${kpi('💳', P.vencido ? 'red' : 'blue', brlS(P.aberto), 'A pagar em aberto', `<span class="${P.vencido ? 'down' : 'mut'}">${P.vencido ? brlS(P.vencido) + ' vencido' : 'nada vencido'}</span>`)}${kpi('🗓️', 'orange', brlS(P.prox7), 'A pagar em 7 dias')}${kpi('💵', R.vencido ? 'red' : 'green', brlS(R.aberto), 'A receber em aberto', `<span class="${R.vencido ? 'down' : 'mut'}">${R.vencido ? brlS(R.vencido) + ' vencido' : 'nada vencido'}</span>`)}${kpi('🏦', 'gold', brlS(r0.saldos.reduce((s, b) => s + b.saldo, 0)), 'Saldo em caixa e bancos')}${kpi('📆', 'purple', brlS(r0.caixaMes.saldo), 'Resultado de caixa do mês', `<span class="mut">entrou ${brlS(r0.caixaMes.entradas)} · saiu ${brlS(r0.caixaMes.saidas)}</span>`)}</div>` + contasTabs(tab) +
    (tab==='Pagar'?'<div class="dp-tools"><a class="btn ghost" href="#/despesas">Lançamento de Despesas</a><button data-act="pagarExportar" data-v="xlsx" class="btn ghost">Excel</button><button data-act="pagarExportar" data-v="pdf" class="btn ghost">PDF</button></div>':'') +
    `<div class="filters"><select data-lsf="contas:situacao" aria-label="Situação">${[['EmAberto', 'Em aberto'], ['Vencida', 'Vencidas'], ['Paga', 'Pagas/recebidas'], ['Cancelada', 'Canceladas'], ['', 'Todas']].map(([v, l]) => `<option value="${v}" ${(f.situacao === undefined ? 'EmAberto' : f.situacao) === v ? 'selected' : ''}>${l}</option>`).join('')}</select><select data-lsf="contas:obraId" aria-label="Obra"><option value="">Obra: todas</option>${S.obras.map(o => `<option value="${o.id}" ${f.obraId === o.id ? 'selected' : ''}>${esc(o.nome)}</option>`).join('')}</select>${tab === 'Receber' ? '' : `<select data-lsf="contas:destinoId" aria-label="Destinação do gasto"><option value="">Destinação: todas</option><option value="__vazio" ${f.destinoId === '__vazio' ? 'selected' : ''}>Sem obra e sem destinação</option>${(S.destinos || []).map(o => `<option value="${o.id}" ${f.destinoId === o.id ? 'selected' : ''}>${esc(o.nome)}</option>`).join('')}</select>`}<label class="sm mut">Vencimento de <input type="date" data-lsf="contas:de" value="${f.de || ''}"></label><label class="sm mut">até <input type="date" data-lsf="contas:ate" value="${f.ate || ''}"></label><span class="mut sm" style="margin-left:auto">${r.total} contas · saldo ${brl(r.somaSaldo)}</span></div>` +
    (lote ? APP.lote.barra() : '') +
    (r.itens.length ? `<div class="tw lt-tab"><table><thead><tr>${lote ? `<th class="lt-th">${APP.lote.todas(r.itens)}</th>` : ''}<th>Vencimento</th><th>Descrição</th><th>${tab === 'Receber' ? 'Cliente' : 'Favorecido / cliente'}</th>${tab==='Receber'?'':'<th>Forma prevista / observação da parcela</th><th>Histórico geral</th>'}<th>Obra${tab === 'Receber' ? '' : ' / destinação'}</th><th>Categoria</th><th>Valor</th><th>Saldo</th><th>Situação</th><th></th></tr></thead><tbody>${r.itens.map(c => `<tr${c.status === 'Cancelada' ? ' class="arq"' : ''}>${lote ? `<td class="lt-th">${APP.lote.caixa(c)}</td>` : ''}<td>${dt(c.vencimento)}</td><td><b>${esc(c.descricao)}</b>${c.doc ? `<br><small class="mut">${esc(c.doc)}</small>` : ''}</td><td>${esc(c.fornNome || c.clienteNome || '—')}</td>${tab==='Receber'?'':`<td class="dp-text"><b>${esc(c.formaPrevista||'—')} ${c.parcelas>1?c.parcela+'/'+c.parcelas:''}</b>${c.bancoPrevistoNome ? '<br><small class="mut">'+esc(c.bancoPrevistoNome)+'</small>' : ''}<br>${esc(c.obs)}</td><td class="dp-text">${esc(c.historico||'—')}</td>`}<td>${esc([c.obraNome, c.destinoNome].filter(Boolean).join(' · ') || '—')}</td><td class="sm">${esc(c.catNome)}</td><td><b class="${c.tipo === 'Receber' ? 'up' : 'down'}">${c.tipo === 'Receber' ? '+' : '−'} ${brl(c.valor)}</b></td><td>${brl(c.saldo)}</td><td>${pill(c.situacao)}</td>
      <td><div class="acts">${can('financeiro:liquidar') && c.saldo > 0 && c.status !== 'Cancelada' ? `<button class="btn green sm" data-act="cBaixa" data-id="${c.id}">${c.tipo === 'Pagar' ? 'Pagar' : 'Receber'}</button>` : ''}<button class="btn ghost sm" data-act="cDet" data-id="${c.id}">Detalhes</button></div></td></tr>`).join('')}</tbody></table></div><div class="pager"><button class="btn ghost sm" data-act="cPag" data-v="${st.pagina - 1}" ${st.pagina <= 1 ? 'disabled' : ''}>◀ Anterior</button><span class="sm mut">Página ${st.pagina} de ${paginas}</span><button class="btn ghost sm" data-act="cPag" data-v="${st.pagina + 1}" ${st.pagina >= paginas ? 'disabled' : ''}>Próxima ▶</button></div>` : '<div class="card empty">Nenhuma conta com esses filtros.</div>');
};
const contasTabs = tab => `<div class="chips">${['Pagar', 'Receber', 'Todas', 'Caixas e bancos', 'Categorias', 'DRE'].map(t => `<button class="chip ${tab === t ? 'on' : ''}" data-act="tab" data-k="contas" data-v="${t}">${{ Pagar: '💳 A pagar', Receber: '💵 A receber', Todas: '📋 Todas', 'Caixas e bancos': '🏦 Caixas e bancos', Categorias: '🏷️ Categorias', DRE: 'DRE gerencial' }[t]}</button>`).join('')}</div>`;
Object.assign(ACT, { novaConta: (id, b) => novaConta(b.dataset.v), cBaixa: id => abrirBaixa(id), cDet: id => abrirConta(id), cPag: (id, b) => { APP.listState('contas').pagina = Math.max(1, +b.dataset.v); render(); }, lanDet: id => { const l = S.lancamentos.find(x => x.id === id); if (l) abrirConta(l.contaId); } });
document.addEventListener('change', e => { const s = e.target.closest('[data-lsf]'); if (s && s.type === 'date') { const [ent, k] = s.dataset.lsf.split(':'); APP.listState(ent).filtros[k] = s.value; APP.listState(ent).pagina = 1; render(); } });

/* ============ VENDAS E CLIENTES ============ */
function reservarUnidade(u) {
  dialogo('Reservar unidade ' + esc(u.codigo), lbl('Cliente', 'clienteId', sel('clienteId', opsNome(S.clientes, '— escolha —')), 1) + lbl('Reserva válida até', 'reservaAte', `<input name="reservaAte" type="date" value="${addDays(todayISO(), 7)}" min="${todayISO()}">`) + '<p class="sm mut full">Cliente não cadastrado? Cadastre em "Clientes" nesta mesma tela.</p>', 'Reservar', async f => { await API.post(`/api/unidades/${u.id}/reservar`, { clienteId: f.clienteId.value, reservaAte: f.reservaAte.value }); await feito('Unidade reservada.'); });
}
function venderUnidade(u) {
  const fm = dialogo('Vender unidade ' + esc(u.codigo) + ' — ' + esc(u.empNome), lbl('Cliente', 'clienteId', sel('clienteId', opsNome(S.clientes, '— escolha —'), u.clienteId), 1) + lbl('Data da venda', 'data', `<input name="data" type="date" value="${todayISO()}">`) + lbl('Valor da venda (R$)', 'valorTotal', `<input name="valorTotal" inputmode="decimal" value="${APP.fmtMoneyIn(u.valorTabela || '')}">`) + lbl('Entrada (R$)', 'entradaValor', '<input name="entradaValor" inputmode="decimal" placeholder="0,00">') + lbl('Vencimento da entrada', 'entradaVencimento', `<input name="entradaVencimento" type="date" value="${todayISO()}">`) + lbl('Nº de parcelas do restante', 'parcelas', '<input name="parcelas" type="number" min="0" max="360" value="12">') + lbl('Vencimento da 1ª parcela', 'primeiroVencimento', `<input name="primeiroVencimento" type="date" value="${addDays(todayISO(), 30)}">`) + '<p class="sm full" id="prevV"></p>',
    'Confirmar venda', async f => { await API.post('/api/vendas', { unidadeId: u.id, clienteId: f.clienteId.value, data: f.data.value, valorTotal: parseMoney(f.valorTotal.value), entradaValor: parseMoney(f.entradaValor.value) || 0, entradaVencimento: f.entradaVencimento.value, parcelas: Number(f.parcelas.value), primeiroVencimento: f.primeiroVencimento.value }); await feito('Venda registrada. As parcelas foram lançadas em contas a receber.'); }, true);
  const prev = () => { const t = +parseMoney(fm.valorTotal.value) || 0, e = +parseMoney(fm.entradaValor.value) || 0, n = Number(fm.parcelas.value) || 0; $('#prevV').innerHTML = n ? `Restante ${brl(t - e)} em ${n}x de aproximadamente <b>${brl((t - e) / n)}</b>` : ''; }; prev(); fm.addEventListener('input', prev);
}
PAGES.vendas = () => {
  const tab = state.tab.vendas || 'Unidades', tabs = `<div class="chips">${['Unidades', 'Vendas', 'Clientes'].map(t => `<button class="chip ${tab === t ? 'on' : ''}" data-act="tab" data-k="vendas" data-v="${t}">${{ Unidades: '🏠', Vendas: '🤝', Clientes: '👥' }[t]} ${t}</button>`).join('')}</div>`;
  if (tab === 'Clientes') return APP.listPage({ ent: 'clientes', titulo: 'Clientes', antes: tabs, cols: [{ k: 'nome', h: 'Nome', o: 'nome', f: r => `<b>${esc(r.nome)}</b>` }, 'tipo', 'documento', 'telefone', 'email', 'cidade'] });
  if (tab === 'Vendas') return listaVendas(tabs);
  const emp = state.f.vendasEmp || '';
  return APP.listPage({ ent: 'unidades', titulo: 'Unidades e reservas', antes: tabs, filtros: [{ k: 'empId', label: 'Empreendimento', ref: 'empreendimentos' }, { k: 'status', label: 'Situação', opcoes: ['Disponível', 'Reservada', 'Vendida', 'Bloqueada'] }], cols: [{ h: 'Unidade', o: 'codigo', f: r => `<b>${esc(r.codigo)}</b><br><small class="mut">${esc(r.empNome)}</small>` }, 'tipo', 'area', 'valorTabela', { h: 'Situação', f: r => pill(r.status) + (r.reservaAte ? `<br><small class="mut">até ${dt(r.reservaAte)}</small>` : '') }, { h: 'Cliente', f: r => esc(r.clienteNome || '—') }], formNovo: { valores: { empId: emp || undefined } },
    extra: r => (r.status === 'Disponível' && can('vendas:criar') ? `<button class="btn ghost sm" data-act="uReservar" data-id="${r.id}">🔖 Reservar</button>` : '') + (['Disponível', 'Reservada'].includes(r.status) && can('vendas:criar') ? `<button class="btn green sm" data-act="uVender" data-id="${r.id}">🤝 Vender</button>` : '') + (r.status === 'Reservada' && can('vendas:editar') ? `<button class="btn ghost sm" data-act="uLiberar" data-id="${r.id}">Liberar</button>` : '') + (r.vendaId ? `<button class="btn ghost sm" data-act="vParcelas" data-id="${r.vendaId}">Parcelas</button>` : '') }).then(h => { if (emp && !APP.listState('unidades').filtros.empId) { APP.listState('unidades').filtros.empId = emp; state.f.vendasEmp = ''; render(); } return h; });
};
async function listaVendas(tabs) {
  const st = APP.listState('vendas'), r = await API.get('/api/vendas', { pagina: st.pagina, tamanho: 25, status: st.filtros.status }), paginas = Math.max(1, Math.ceil(r.total / r.tamanho));
  return header('Vendas', 'Cada venda gera a entrada e as parcelas em contas a receber. Para cancelar (distrato) é preciso estornar antes os recebimentos.', '') + tabs + `<div class="filters"><select data-lsf="vendas:status" aria-label="Situação"><option value="">Todas</option><option ${st.filtros.status === 'Ativa' ? 'selected' : ''}>Ativa</option><option ${st.filtros.status === 'Cancelada' ? 'selected' : ''}>Cancelada</option></select></div>` +
    (r.itens.length ? `<div class="tw"><table><thead><tr><th>Data</th><th>Unidade</th><th>Cliente</th><th>Valor</th><th>Recebido</th><th>A receber</th><th>Situação</th><th></th></tr></thead><tbody>${r.itens.map(v => `<tr${v.status === 'Cancelada' ? ' class="arq"' : ''}><td>${dt(v.data)}</td><td><b>${esc(v.codigo)}</b><br><small class="mut">${esc(v.empNome)}</small></td><td>${esc(v.clienteNome)}</td><td>${brl(v.valorTotal)}</td><td class="up">${brl(v.recebido)}</td><td>${brl(v.aReceber)}</td><td>${pill(v.status)}</td><td><div class="acts"><button class="btn ghost sm" data-act="vParcelas" data-id="${v.id}">Parcelas</button>${v.status === 'Ativa' && can('vendas:editar') ? `<button class="btn red sm" data-act="vCancelar" data-id="${v.id}">Cancelar</button>` : ''}</div></td></tr>`).join('')}</tbody></table></div><div class="pager"><button class="btn ghost sm" data-act="vPag" data-v="${st.pagina - 1}" ${st.pagina <= 1 ? 'disabled' : ''}>◀</button><span class="sm mut">Página ${st.pagina} de ${paginas}</span><button class="btn ghost sm" data-act="vPag" data-v="${st.pagina + 1}" ${st.pagina >= paginas ? 'disabled' : ''}>▶</button></div>` : '<div class="card empty">Nenhuma venda registrada.</div>');
}
Object.assign(ACT, {
  uReservar: async id => { const r = await API.get('/api/unidades/' + id).catch(falha); if (r) reservarUnidade(r); }, uVender: async id => { const r = await API.get('/api/unidades/' + id).catch(falha); if (r) venderUnidade(r); },
  uLiberar: id => agir(() => API.post(`/api/unidades/${id}/liberar`), 'Reserva liberada.'), vPag: (id, b) => { APP.listState('vendas').pagina = Math.max(1, +b.dataset.v); render(); },
  vCancelar: id => pedirMotivo('Cancelar venda (distrato)', 'A unidade volta a ficar disponível e as parcelas em aberto são canceladas. Só é possível se não houver recebimento vigente.', m => agir(() => API.post(`/api/vendas/${id}/cancelar`, { motivo: m }), 'Venda cancelada.'), 'Cancelar venda'),
  vParcelas: async id => { const r = await API.get('/api/contas', { vendaId: id, tamanho: 200, ordem: 'vencimento' }).catch(falha); if (!r) return; modal('Parcelas da venda', `<div class="tw"><table><thead><tr><th>Vencimento</th><th>Descrição</th><th>Valor</th><th>Recebido</th><th>Situação</th><th></th></tr></thead><tbody>${r.itens.map(c => `<tr><td>${dt(c.vencimento)}</td><td>${esc(c.descricao)}</td><td>${brl(c.valor)}</td><td>${brl(c.pago)}</td><td>${pill(c.situacao)}</td><td><div class="acts">${can('financeiro:liquidar') && c.saldo > 0 ? `<button class="btn green sm" data-vp="b:${c.id}">Receber</button>` : ''}<button class="btn ghost sm" data-vp="d:${c.id}">Detalhes</button></div></td></tr>`).join('')}</tbody></table></div><p class="sm mut" style="margin-top:10px">Total ${brl(r.somaValor)} · recebido ${brl(r.somaPago)} · saldo ${brl(r.somaSaldo)}</p>`, '<button class="btn ghost" data-close>Fechar</button>', true); $('#modal').querySelectorAll('[data-vp]').forEach(b => b.onclick = () => { const [a, x] = b.dataset.vp.split(':'); if (a === 'b') abrirBaixa(x, () => ACT.vParcelas(id)); else abrirConta(x, () => ACT.vParcelas(id)); }); } });

/* ============ CONTRATOS, FUNCIONÁRIOS, FORNECEDORES, DIÁRIO ============ */
const contratosTerc = antes => APP.listPage({ ent: 'contratos', titulo: 'Contratos', antes, sub: 'Contratos de terceirizados: empreitadas e prestadores de serviço. Valores pagos, medidos e a pagar são calculados a partir das medições e das contas.', filtros: [{ k: 'obraId', label: 'Obra', ref: 'obras' }, { k: 'status', label: 'Situação', opcoes: ['Rascunho', 'Vigente', 'Encerrado', 'Rescindido'] }],
  cols: [{ k: 'nome', h: 'Contrato', o: 'nome', f: r => `<b>${esc(r.nome)}</b><br><small class="mut">${esc(r.empresa)} · ${esc(r.tipo)}</small>` }, { h: 'Obra', f: r => esc(nm(S.obras, r.obraId)) }, { h: 'Situação', f: r => pill(r.status) }, { h: 'Valor', o: 'valor', f: r => brl(r.valor) }, { h: 'Lançado', f: r => brl(r.comprometido) }, { h: 'Pago', f: r => `<span class="up">${brl(r.pago)}</span>${bar(pct(r.pago, r.valor), 'g')}` }, { h: 'Término', o: 'fim', f: r => dt(r.fim) }],
  extra: r => `<button class="btn green sm" data-act="ctDet" data-id="${r.id}">📐 Medições</button>` });
const contratosImob = antes => APP.listPage({ ent: 'contratosImob', titulo: 'Contratos', antes, sub: 'Contratos de vendas ou compras da imobiliária.',
  filtros: [{ k: 'situacao', label: 'Situação', opcoes: APP.META.entidades.contratosImob.campos.situacao.opcoes }],
  cols: [{ k: 'data', h: 'Data', o: 'data', f: r => dt(r.data) }, { k: 'comprador', h: 'Comprador', o: 'comprador', f: r => `<b>${esc(r.comprador)}</b>` }, { h: 'Telefone', f: r => esc(String(r.telefone || '').replace(/^(\d{2})(\d{4,5})(\d{4})$/, '($1) $2-$3') || '—') },
    { k: 'vendedor', h: 'Vendedor', o: 'vendedor', f: r => esc(r.vendedor || '—') }, { k: 'objeto', h: 'Objeto da compra', o: 'objeto', f: r => esc(r.objeto) },
    { h: 'Valor', o: 'valor', f: r => brl(r.valor) }, { h: 'Situação', f: r => pill(r.situacao) }].concat(can('documentos:ver') ? [APP.colunaDocumentosContrato] : []) });
/** Contratos tem duas categorias; cada pessoa vê as abas a que o perfil dá acesso. */
PAGES.contratos = () => {
  const abas = [['terc', 'Terceirizados (empreitadas e prestadores)', 'contratos'], ['imob', 'Vendas ou compras da imobiliária', 'contratosimob']].filter(a => can(a[2] + ':ver'));
  if (!abas.length) return '<div class="card empty">Sem acesso.</div>';
  const k = abas.some(a => a[0] === state.tab.contratos) ? state.tab.contratos : abas[0][0];
  const chips = abas.length > 1 ? `<div class="chips">${abas.map(([id, rot]) => `<button class="chip ${id === k ? 'on' : ''}" data-act="tab" data-k="contratos" data-v="${id}">${rot}</button>`).join('')}</div>` : '';
  return k === 'imob' ? contratosImob(chips) : contratosTerc(chips);
};
PAGES.funcionarios = () => {
  const ver = can('funcionarios:salario'), f = S.funcionarios, ativos = f.filter(x => x.status === 'Ativo').length;
  return APP.listPage({ ent: 'funcionarios', acoesTopo: can('funcionarios:criar') ? '<button class="btn ghost" data-act="importarFuncionarios">Importar planilha</button>' : '', titulo: 'Funcionários', sub: 'Equipe própria, terceiros e corretores, alocação por obra (com histórico) e situação.', antes: `<div class="grid g-kpi">${kpi('👷', 'blue', f.length, 'Cadastrados')}${kpi('✅', 'green', ativos, 'Ativos')}${kpi('🏖️', 'orange', f.filter(x => x.status === 'Férias' || x.status === 'Afastado').length, 'Férias / afastados')}${ver ? kpi('💵', 'gold', brlS(f.filter(x => ['Ativo', 'Férias'].includes(x.status)).reduce((s, x) => s + x.salario, 0)), 'Folha mensal (salário base)') : ''}</div>`, filtros: [{ k: 'status', label: 'Situação', opcoes: ['Ativo', 'Férias', 'Afastado', 'Desligado'] }, { k: 'obraId', label: 'Obra', ref: 'obras' }, { k: 'vinculo', label: 'Vínculo', opcoes: ['CLT', 'Terceiro', 'Autônomo', 'Estagiário'] }],
    cols: [{ k: 'nome', h: 'Nome', o: 'nome', f: r => `<span class="avatar">${APP.initials(r.nome)}</span><b>${esc(r.nome)}</b>` }, 'cargo', 'vinculo', { k: 'unidade', h: 'Empresa / unidade', o: 'unidade', f: r => esc(r.unidade || '—') }, { h: 'Situação', f: r => pill(r.status) }, 'obraId'].concat(ver ? ['salario'] : []).concat(['admissao', 'telefone']) });
};
const vinculados = (k,h) => can(k+':ver') ? [{h, f:r=>r[k]?.map(v=>esc(v.nome)+(v.ativo?'':' (arquivado)')).join(', ')||'—'}] : [];
PAGES.materiais = () => listPage({ ent: 'materiais', titulo: 'Materiais', sub: 'Cadastre os insumos e defina o estoque mínimo.',
  filtros: [{ k:'categoria', label:'Categoria', opcoes:APP.META.entidades.materiais.campos.categoria.opcoes }] });
PAGES.clientes = () => listPage({ ent: 'clientes', titulo: 'Clientes', sub: 'Dados cadastrais e contatos de pessoas e empresas.' });
PAGES.unidades = () => listPage({ ent:'unidades', titulo:'Unidades', sub:'Unidades e valores de tabela por empreendimento.',
  cols: ['empId','codigo','tipo','area','valorTabela','status'],
  filtros: [{ k: 'empId', label: 'Empreendimento', ref: 'empreendimentos' }, { k: 'status', label: 'Situação', opcoes: ['Disponível','Reservada','Vendida','Bloqueada'] }] });
function categoriasFinanceiras(antes = '') {
  const st = APP.listState('categoriasFin');
  const natureza = APP.META.entidades.categoriasFin.campos.tipo.opcoes;
  const filtros = `<form id="catPesquisa" class="filters">
    <label>Nome da categoria <input name="nome" type="search" placeholder="Buscar pelo nome" value="${esc(state.q)}"></label>
    <label>Natureza ${sel('tipo', [{v:'',l:'Todas'},...natureza.map(v=>({v,l:v}))],st.filtros.tipo)}</label>
    <button class="btn" type="submit">Pesquisar</button>
    <button class="btn ghost" type="button" data-act="limparCategorias">Limpar</button>
  </form>`;
  return listPage({ent:'categoriasFin', tamanho:200, titulo:'Categorias financeiras', antes:antes+filtros,
    sub:'Use + Subcategoria na categoria principal. Em Lançar, escolha a classificação da conta.',
    formNovo:{valores:{tipo:st.filtros.tipo || 'Receita'}},
    extra:r=>r.ativo && can('financeiro:criar') ? `${!r.principalId ? `<button class="btn sm ghost" data-act="novaSubcat" data-id="${esc(r.id)}">+ Subcategoria</button>` : ''}
      <button class="btn sm ghost" data-act="lancarCategoria" data-id="${esc(r.id)}">Lançar</button>` : '',
    cols:[{h:'Categoria / subcategoria',o:'nome',f:r=>r.principalId ?
      `<div class="cat-filha">${state.q || st.ordem || st.filtros.tipo ? `<small class="mut">${esc(APP.refName('categoriasFin',r.principalId))}</small>` : ''}<div>${esc(r.nome)}</div></div>` :
      `<b>${esc(r.nome)}</b> <small class="mut">Principal</small>`},'tipo',{h:'Grupo DRE',f:r=>[
      r.tipo !== 'Despesa' ? esc(r.dreReceita) : '',
      r.tipo !== 'Receita' ? esc(r.dreDespesa) : ''
    ].filter(Boolean).join('<br>')},'apropriaObra']});
}
ACT.novaSubcat = id => {
  const p=S.categorias.find(c=>c.id===id);
  if(p) openForm('categoriasFin',null,{valores:{principalId:id,tipo:p.tipo,dreReceita:p.dreReceita,dreDespesa:p.dreDespesa}});
};
ACT.lancarCategoria = id => {
  const categoria = S.categorias.find(c=>c.id===id);
  if (!categoria) return toast('Categoria indisponível. Atualize a lista.', 'erro');
  const abrir = tipo => novaConta(tipo, {catId:id});
  if (categoria.tipo==='Receita') return abrir('Receber');
  if (categoria.tipo==='Despesa') return abrir('Pagar');
  modal('Natureza do lançamento', `<p>${esc(categoria.nome)}</p>`,
    '<button class="btn ghost" data-close>Cancelar</button><button class="btn ghost" id="catDespesa">Despesa</button><button class="btn" id="catReceita">Receita</button>');
  $('#catDespesa').onclick=()=>abrir('Pagar');
  $('#catReceita').onclick=()=>abrir('Receber');
};
function pesquisarCategorias(nome,tipo) {
  const st=APP.listState('categoriasFin');
  st.pagina=1;
  st.filtros.tipo=tipo;
  state.q=$('#q').value=nome.trim();
  render();
}
ACT.limparCategorias=()=>pesquisarCategorias('','');
document.addEventListener('submit',e=>{
  const f=e.target;
  if(f.id!=='catPesquisa')return;
  e.preventDefault();
  pesquisarCategorias(f.elements.nome.value,f.elements.tipo.value);
});
document.addEventListener('change',e=>{
  if(e.target.matches('#catPesquisa select')) e.target.form.requestSubmit();
});

let periodoDre;
async function dreGerencial() {
  const hoje=todayISO();
  const {de,ate}=periodoDre || {de:hoje.slice(0,4)+'-01-01',ate:hoje};
  const r=await API.get('/api/financeiro/dre',{de,ate});
  return header('DRE gerencial','Por competência, com o valor original das contas a receber e a pagar, incluindo as já baixadas. Exclui cancelamentos e grupos marcados para não exibir.') +
    contasTabs('DRE') +
    `<form class="filters" id="periodoDre">
      <label>De <input type="date" name="de" value="${de}" required></label>
      <label>Até <input type="date" name="ate" value="${ate}" required></label>
      <button class="btn" type="submit">Aplicar período</button>
    </form>
    <div class="grid g-kpi">${kpi('↗','green',brl(r.receitas),'Receitas')}${kpi('↘','red',brl(r.despesas),'Despesas')}${kpi('=','blue',brl(r.resultado),'Resultado')}</div>` +
    (r.itens.length ? `<div class="tw"><table><thead><tr><th>Natureza</th><th>Grupo DRE</th><th>Categoria</th><th>Valor</th></tr></thead>
    <tbody>${r.itens.map(l=>`<tr><td>${pill(l.natureza)}</td><td>${esc(l.grupo)}</td><td>${esc(l.nome)}</td><td class="${l.natureza==='Receita'?'up':'down'}">${l.natureza==='Receita'?'+':'−'} ${brl(l.valor)}</td></tr>`).join('')}</tbody></table></div>` :
      '<div class="card empty">Nenhum lançamento na DRE deste período.</div>');
}
document.addEventListener('submit',e=>{
  if(e.target.id!=='periodoDre')return;
  e.preventDefault();
  const {de,ate}=e.target.elements;
  if(de.value>ate.value)return toast('Confira a ordem das datas.','erro');
  periodoDre={de:de.value,ate:ate.value};
  render();
});
ACT.abrirDre=()=>{state.tab.contas='DRE';location.hash='#/contas';};
PAGES.categoriasFin = () => categoriasFinanceiras();
PAGES.bancos = () => listPage({ ent:'bancos', acoesTopo:APP.botaoFormas, titulo:'Caixas e bancos', sub:'Contas disponíveis para pagamentos e recebimentos.' });
PAGES.socios = () => APP.listPage({ ent:'socios', titulo:'Sócios', sub:'Pessoas e empresas que participam dos imóveis próprios.', cols:[...APP.META.entidades.socios.lista,...vinculados('imoveis','Imóveis próprios')] });
APP.valoresImovel = fm => {
  const compra = fm.elements.valorAquisicao, gasto = fm.elements.valorGasto;
  const grupo = document.createElement('section');
  grupo.className = 'full im-valores';
  grupo.setAttribute('aria-label', 'Investimento no imóvel');
  grupo.innerHTML = `<div class="im-total"><span>Valor total</span><output aria-live="polite"></output></div>
    <small>Compra + gastos acumulados. Informe os gastos sem incluir o preço de compra.</small>`;
  fm.elements.status.closest('label').after(grupo);
  grupo.prepend(compra.closest('label'), gasto.closest('label'));
  const total = grupo.querySelector('output');
  const valido = v => Number.isFinite(v) && v >= 0 && v <= 1e11 && Math.abs(v * 100 - Math.round(v * 100)) < 1e-6;
  const ler = el => el.value.trim() ? parseMoney(el.value) : 0;
  const campos = [compra, gasto];
  for (const el of campos) {
    const formatar = () => {
      const valor = ler(el);
      if (valido(valor)) el.value = valor.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    };
    formatar();
    el.addEventListener('blur', formatar);
    el.addEventListener('focus', () => { if (ler(el) === 0) el.select(); });
  }
  function calcular() {
    const valores = campos.map(ler);
    total.value = valores.every(valido) ? brl(valores.reduce((s,v) => s + Math.round(v * 100), 0) / 100) : 'Confira os valores';
  }
  grupo.addEventListener('input', calcular);
  calcular();
};
APP.tipoImovel = fm => {
  const select = fm.elements.tipo;
  select.add(new Option('+ Cadastrar novo tipo', ''));
  const bloco = document.createElement('label');
  bloco.innerHTML = '<span>Novo tipo de imóvel</span><input name="novoTipo" maxlength="80" placeholder="Ex. Chácara"><span class="err" data-err="novoTipo"></span>';
  select.closest('label').after(bloco);
  const campo = fm.elements.novoTipo;
  function alternar() {
    campo.disabled = !!select.value;
    bloco.style.display = campo.disabled ? 'none' : '';
    if (!campo.disabled) campo.focus();
  }
  select.onchange = alternar;
  alternar();
};
ACT.novoTipoImovel = () => dialogo('Novo tipo de imóvel',
  lbl('Nome do tipo', 'nome', '<input name="nome" required maxlength="80" placeholder="Ex. Chácara">', 1),
  'Cadastrar tipo', async fm => {
    await API.post('/api/imoveis/tipos', { nome: fm.elements.nome.value });
    await feito('Tipo cadastrado.');
  });
PAGES['tipos-imoveis'] = async () => {
  const tipos = await API.get('/api/imoveis/tipos');
  const busca = state.q.toLowerCase().trim();
  const itens = tipos.filter(t => t.nome.toLowerCase().includes(busca));
  const novo = can('imoveis:criar') ? '<button class="btn" data-act="novoTipoImovel">+ Novo tipo</button>' : '';
  return header('Tipos de imóveis próprios', 'A contagem inclui os imóveis arquivados. Renomear um tipo atualiza todos os imóveis vinculados.',
    '<a href="#/imoveis" class="btn ghost">Imóveis próprios</a>' + novo) +
    (itens.length ? `<div class="tw"><table><thead><tr><th>Tipo</th><th>Imóveis vinculados</th><th>Ações</th></tr></thead>
    <tbody>${itens.map(({nome,total}) => `<tr><td><b>${esc(nome)}</b></td><td><span class="tipo-quantidade">${num(total)}</span><span class="tipo-legenda"> ${Number(total)===1?"imóvel":"imóveis"}</span></td><td>
    ${nome==='Terreno' ? '<span class="sm mut">Tipo padrão</span>' : `<div class="acts">
      ${can('imoveis:editar') ? `<button class="btn ghost sm" data-act="renomearTipo" data-id="${esc(nome)}">Renomear</button>` : ''}
      ${can('imoveis:excluir') && !Number(total) ? `<button class="btn red sm" data-act="excluirTipo" data-id="${esc(nome)}">Excluir</button>` : ''}
    </div>`}</td></tr>`).join('')}</tbody></table></div>` : '<div class="card empty">Nenhum tipo encontrado.</div>');
};
const tipoUrl = nome => '/api/tipos-imoveis' + API.qs({ nome });
ACT.renomearTipo = nome => dialogo('Renomear tipo de imóvel',
  lbl('Nome do tipo', 'nome', `<input name="nome" maxlength="80" required value="${esc(nome)}">`,1) +
  '<p class="full sm mut">A alteração vale para todos os imóveis que usam esse tipo.</p>', 'Salvar', async fm => {
    const novo = fm.elements.nome.value.trim();
    await API.put(tipoUrl(nome), {nome:novo});
    const st=APP.listState('imoveis');
    if(st.filtros.tipo){ const v=String(st.filtros.tipo).split('|').filter(x=>x!==nome); if(v.length) st.filtros.tipo=v.join('|'); else delete st.filtros.tipo; }
    await feito('Tipo atualizado.');
  });
ACT.excluirTipo = nome => confirmBox(`Excluir o tipo <b>${esc(nome)}</b>?`, () => agir(async () => {
  await API.del(tipoUrl(nome));
  const st=APP.listState('imoveis');
  if(st.filtros.tipo){ const v=String(st.filtros.tipo).split('|').filter(x=>x!==nome); if(v.length) st.filtros.tipo=v.join('|'); else delete st.filtros.tipo; }
},'Tipo excluído.'),'Excluir');
const situacoesUrl = '/api/situacoes-imoveis';
PAGES['situacoes-imoveis'] = async () => {
  const lista = await API.get(situacoesUrl);
  const itens = lista.filter(s => s.nome.toLowerCase().includes(state.q.trim().toLowerCase()));
  const novo = can('imoveis:criar') ? '<button class="btn" data-act="novaSituacao">+ Nova situação</button>' : '';
  return header('Situações de imóveis próprios', 'A contagem inclui imóveis arquivados. A situação padrão é selecionada ao criar um imóvel.',
    '<a href="#/imoveis" class="btn ghost">Imóveis próprios</a>' + novo) +
    (itens.length ? `<div class="tw"><table><thead><tr><th>Situação</th><th>Imóveis vinculados</th><th>Ações</th></tr></thead>
    <tbody>${itens.map(({nome,total,padrao}) => `<tr><td><b>${esc(nome)}</b>${padrao ? ' <span class="sm mut">Padrão</span>' : ''}</td>
    <td><span class="tipo-quantidade">${num(total)}</span> ${Number(total)===1?'imóvel':'imóveis'}</td><td><div class="acts">
      ${can('imoveis:editar') ? `<button class="btn ghost sm" data-act="renomearSituacao" data-id="${esc(nome)}">Renomear</button>` : ''}
      ${can('imoveis:excluir') && (can('imoveis:editar') || (!padrao && !Number(total))) ? `<button class="btn red sm" data-act="excluirSituacao" data-id="${esc(nome)}" data-total="${Number(total)}" data-padrao="${padrao}" ${lista.length===1?'disabled title="Cadastre outra situação primeiro"':''}>Excluir</button>` : ''}
    </div></td></tr>`).join('')}</tbody></table></div>` : '<div class="card empty">Nenhuma situação encontrada.</div>');
};
function editarSituacao(nome) {
  dialogo(nome ? 'Renomear situação' : 'Nova situação de imóvel',
    lbl('Nome da situação','nome',`<input name="nome" maxlength="80" required placeholder="Ex. Em negociação" value="${esc(nome)}">`,1) +
    (nome ? '<p class="full sm mut">O novo nome aparecerá em todos os imóveis vinculados.</p>' : ''),
    nome ? 'Salvar' : 'Cadastrar', async fm => {
      const dados = {nome:fm.elements.nome.value};
      if (nome) await API.put(situacoesUrl + API.qs({nome}),dados);
      else await API.post(situacoesUrl,dados);
      await feito(nome ? 'Situação atualizada.' : 'Situação cadastrada.');
    });
}
ACT.novaSituacao = () => editarSituacao('');
ACT.renomearSituacao = editarSituacao;
ACT.excluirSituacao = (nome,btn) => {
  const total = Number(btn.dataset.total), padrao = btn.dataset.padrao === 'true';
  const excluir = substituta => API.del(situacoesUrl + API.qs({nome,substituta}));
  if (!total && !padrao) return confirmBox(`Excluir a situação <b>${esc(nome)}</b>?`, () => agir(() => excluir(), 'Situação excluída.'), 'Excluir');
  const opcoes = S.situacoesImoveis.filter(s => s !== nome).map(s => ({v:s,l:s}));
  dialogo('Excluir situação', `<p class="full">Você vai excluir <b>${esc(nome)}</b>.
    ${total ? `A nova situação será aplicada a ${num(total)} ${total===1?'imóvel vinculado':'imóveis vinculados'}.` : ''}
    ${padrao ? 'A substituta será o padrão para novos imóveis.' : ''}</p>` +
    lbl('Situação substituta','substituta',sel('substituta',[{v:'',l:'Escolha uma situação'},...opcoes],'','required'),1),
    'Substituir e excluir', async fm => {
      if (!fm.reportValidity()) return;
      await excluir(fm.elements.substituta.value);
      await feito('Situação substituída e excluída.');
    });
};
PAGES.imoveis = () => APP.listPage({
  ent: 'imoveis', titulo: 'Imóveis próprios', sub: 'Digite na busca (sem se preocupar com acento) e combine filtros: tipo, situação, cidade, valor e o que mais precisar em “+ Filtro”.',
  cols: [APP.colunaFotos, ...(can('documentos:ver') ? [APP.colunaDocumentos] : []),
    ...APP.META.entidades.imoveis.lista.filter(k => k !== 'participacaoEmpresa').map(k =>
      k === 'valorTotal' ? { h: 'Valor total (R$)', o: k, f: r => `<strong class="im-soma">${brl(r.valorTotal)}</strong>` } : k),
    ...vinculados('socios', 'Sócios'),
    ...(can('socios:ver') ? [{ h: 'Participação da empresa', o: 'participacaoEmpresa',
      f: r => r.participacaoEmpresa != null ? num(r.participacaoEmpresa) + '%' : r.socios?.length ? 'Não informada' : '—' }] : [])],
  acoesTopo: '<a class="btn ghost" href="#/situacoes-imoveis">Gerenciar situações</a><a class="btn ghost" href="#/tipos-imoveis">Gerenciar tipos</a>' +
    (can('imoveis:criar') ? '<button class="btn ghost" data-act="novoTipoImovel">+ Novo tipo</button>' : ''),
  filtros: [...['tipo', 'status'].map(k => ({ k, ...APP.META.entidades.imoveis.campos[k] })), 'cidade', 'valorTotal'],
});
PAGES.fornecedores = () => APP.listPage({ ent: 'fornecedores', titulo: 'Fornecedores', sub: 'Parceiros de materiais e serviços: prazos e contatos.', cols: [{ k: 'nome', h: 'Fornecedor', o: 'nome', f: r => `<span class="avatar">${APP.initials(r.nome)}</span><b>${esc(r.nome)}</b>${r.fantasia?`<br><small class="mut">${esc(r.fantasia)}</small>`:''}` }, 'documento', {h:'Categoria padrão', f:r=>esc(APP.opcoesCategorias('Despesa').find(c=>c.id===r.categoriaPadraoId)?.nome || '—')},'categoria', { h: 'Prazo', o: 'prazo', f: r => r.prazo + ' dias' }, 'telefone', 'email', { h: 'Materiais', f: r => S.materiais.filter(m => m.forn === r.id).length }] });
PAGES.diario = () => APP.listPage({ ent: 'diario', titulo: 'Diário de obra', sub: 'Registro diário de clima, equipe, serviços e ocorrências. Um registro por obra e por dia.', filtros: [{ k: 'obraId', label: 'Obra', ref: 'obras' }, { k: 'clima', label: 'Clima', opcoes: ['Bom', 'Nublado', 'Chuva leve', 'Chuva forte'] }], cols: [{ h: 'Data', o: 'data', f: r => dt(r.data) }, 'obraId', 'clima', 'equipe', { h: 'Serviços', f: r => esc(r.servicos || '—') }, { h: 'Ocorrências', f: r => r.ocorrencias ? `<span class="warn">${esc(r.ocorrencias)}</span>` : '—' }], formNovo: { valores: { data: todayISO() } }, onde: {} });

/* ============ FOLHA ============ */
PAGES.folha = async () => {
  const lista = await API.get('/api/folhas'), sel0 = state.f.folha || (lista[0] && lista[0].competencia), mesAtual = todayISO().slice(0, 7);
  let f = null; if (sel0) f = await API.get('/api/folhas/' + sel0).catch(() => null);
  return header('Folha de pagamento', 'Gere a folha do mês, ajuste e feche: o fechamento cria um título a pagar por obra, que entra no custo da obra.', `${can('folha:criar') ? `<label class="sm mut">Competência <input type="month" id="fComp" value="${mesAtual}"></label><button class="btn" data-act="fGerar">Gerar / atualizar folha</button>` : ''}`) +
    `<div class="chips">${lista.map(x => `<button class="chip ${f && f.competencia === x.competencia ? 'on' : ''}" data-act="fSel" data-id="${x.competencia}">${x.competencia} ${x.status === 'Fechada' ? '🔒' : ''}</button>`).join('') || '<span class="mut sm">Nenhuma folha gerada ainda.</span>'}</div>` +
    (f ? `<div class="an-stats an-stats-c card">${APP_stat('Competência', f.competencia)}${APP_stat('Situação', f.status)}${APP_stat('Funcionários', f.itens.length)}${APP_stat('Custo total', brl(f.total))}</div>
    <div class="tw"><table><thead><tr><th>Funcionário</th><th>Obra</th><th>Salário base</th><th>Encargos</th><th>Adicionais</th><th>Descontos</th><th>Custo total</th><th></th></tr></thead><tbody>${f.itens.map(i => `<tr><td><b>${esc(i.nome)}</b><br><small class="mut">${esc(i.cargo)}</small></td><td>${esc(i.obraNome || 'Administrativo')}</td><td>${brl(i.salarioBase)}</td><td>${brl(i.encargos)}</td><td>${brl(i.adicionais)}</td><td>${brl(i.descontos)}</td><td><b>${brl(i.custoTotal)}</b></td><td>${f.status === 'Aberta' && can('folha:editar') ? `<button class="btn ghost sm" data-act="fItem" data-id="${i.id}">Ajustar</button>` : ''}</td></tr>`).join('')}</tbody></table></div>
    <div class="acts" style="margin-top:14px">${f.status === 'Aberta' && can('folha:fechar') ? `<button class="btn green" data-act="fFechar" data-id="${f.id}">🔒 Fechar folha e gerar contas a pagar</button>` : ''}${f.status === 'Fechada' && can('folha:fechar') ? `<button class="btn ghost" data-act="fReabrir" data-id="${f.id}">Reabrir folha</button><a class="btn ghost" href="#/contas" data-act="">Ver contas geradas</a>` : ''}</div>` : '<div class="card empty">Escolha uma competência e clique em "Gerar folha".</div>');
};
const APP_stat = (l, v) => `<div class="an-stat"><small>${l}</small><b>${v}</b></div>`;
APP.pagesFolhaItens = {};
Object.assign(ACT, { fSel: id => { state.f.folha = id; render(); }, fGerar: () => { const c = $('#fComp').value; agir(async () => { await API.post('/api/folhas/gerar', { competencia: c }); state.f.folha = c; }, 'Folha gerada.'); },
  fFechar: id => confirmBox('Fechar a folha? Serão criados os títulos a pagar (um por obra) e a folha deixa de aceitar ajustes.', () => agir(() => API.post(`/api/folhas/${id}/fechar`), 'Folha fechada. Contas a pagar criadas.'), 'Fechar folha', false),
  fReabrir: id => confirmBox('Reabrir a folha cancela os títulos gerados (só se ainda não houver pagamento).', () => agir(() => API.post(`/api/folhas/${id}/reabrir`), 'Folha reaberta.'), 'Reabrir', false),
  fItem: async id => { const f = await API.get('/api/folhas/' + state.f.folha).catch(falha); if (!f) return; const i = f.itens.find(x => x.id === id); dialogo('Ajustar ' + esc(i.nome), lbl('Encargos (R$)', 'encargos', `<input name="encargos" inputmode="decimal" value="${APP.fmtMoneyIn(i.encargos)}">`) + lbl('Adicionais (R$)', 'adicionais', `<input name="adicionais" inputmode="decimal" value="${APP.fmtMoneyIn(i.adicionais)}">`) + lbl('Descontos (R$)', 'descontos', `<input name="descontos" inputmode="decimal" value="${APP.fmtMoneyIn(i.descontos)}">`), 'Salvar', async x => { await API.put('/api/folha-itens/' + id, { encargos: parseMoney(x.encargos.value) || 0, adicionais: parseMoney(x.adicionais.value) || 0, descontos: parseMoney(x.descontos.value) || 0 }); await feito('Item ajustado.'); }); } });

/* ============ DOCUMENTOS ============ */
const ENT_DOC = () => [...(can('imoveis:ver') ? [['imoveis', 'Imóvel próprio', () => (S.imoveis || []).map(i=>({...i,nome:i.nome+(i.referencia?' · '+i.referencia:'')}))]] : []), ['obras', 'Obra', () => S.obras], ['empreendimentos', 'Empreendimento', () => S.empreendimentos], ['contratos', 'Contrato', () => S.contratos], ['fornecedores', 'Fornecedor', () => S.fornecedores], ['funcionarios', 'Funcionário', () => S.funcionarios], ['clientes', 'Cliente', () => S.clientes], ...(can('frota:ver') ? [['veiculos', 'Veículo', () => S.veiculos || []]] : []), ...(can('contratosimob:ver') ? [['contratosImob', 'Contrato da imobiliária', () => S.contratosImob || []]] : [])];
PAGES.documentos = async () => {
  const st = APP.listState('docs'), f = st.filtros, r = await API.get('/api/documentos', Object.assign({ busca: state.q, pagina: st.pagina, tamanho: 25 }, f)), paginas = Math.max(1, Math.ceil(r.total / r.tamanho));
  const nomeReg = d => { const e = ENT_DOC().find(x => x[0] === d.entidade); const x = e && e[2]().find(z => z.id === d.entidadeId); return e ? `${e[1]}: ${x ? x.nome : '—'}` : d.entidade; };
  return header('Documentos', 'Arquivos vinculados a imóveis, obras e outros cadastros. Documentos com validade geram alerta 30 dias antes.', can('documentos:criar') ? '<button class="btn" data-act="docNovo">⬆ Anexar documento</button>' : '') +
    `<div class="filters"><select data-lsf="docs:entidade" aria-label="Pertence a"><option value="">Pertence a: tudo</option>${ENT_DOC().map(e => `<option value="${e[0]}" ${f.entidade === e[0] ? 'selected' : ''}>${e[1]}</option>`).join('')}</select><select data-lsf="docs:tipo" aria-label="Tipo"><option value="">Tipo: todos</option>${APP.META.documentoTipos.map(t => `<option ${f.tipo === t ? 'selected' : ''}>${t}</option>`).join('')}</select><button class="chip ${f.vencendo === '1' ? 'on' : ''}" data-act="docVenc">⏰ Vencendo em 30 dias</button></div>` +
    (r.itens.length ? `<div class="tw"><table><thead><tr><th>Documento</th><th>Tipo</th><th>Pertence a</th><th>Validade</th><th>Tamanho</th><th>Enviado</th><th></th></tr></thead><tbody>${r.itens.map(d => { const dd = d.validade ? daysTo(d.validade) : null; return `<tr><td><b>${esc(d.nome)}</b></td><td>${esc(d.tipo)}</td><td class="sm">${esc(nomeReg(d))}</td><td>${d.validade ? `${dt(d.validade)} ${dd < 0 ? '<span class="pill c-red">vencido</span>' : dd <= 30 ? `<span class="pill c-orange">${dd}d</span>` : ''}` : '—'}</td><td class="sm">${(d.tamanho / 1024).toFixed(0)} KB</td><td class="sm mut">${dt(d.criadoEm.slice(0, 10))} · ${esc(d.por || '')}</td><td><div class="acts"><button class="btn ghost sm" data-act="docBaixar" data-id="${d.id}" data-v="${esc(d.nome)}">⬇ Baixar</button>${can('documentos:excluir') ? `<button class="btn red sm" data-act="docDel" data-id="${d.id}" aria-label="Excluir documento">🗑</button>` : ''}</div></td></tr>`; }).join('')}</tbody></table></div><div class="pager"><button class="btn ghost sm" data-act="docPag" data-v="${st.pagina - 1}" ${st.pagina <= 1 ? 'disabled' : ''}>◀</button><span class="sm mut">Página ${st.pagina} de ${paginas}</span><button class="btn ghost sm" data-act="docPag" data-v="${st.pagina + 1}" ${st.pagina >= paginas ? 'disabled' : ''}>▶</button></div>` : '<div class="card empty">Nenhum documento anexado.</div>');
};
function novoDocumento() {
  const fm = dialogo('Anexar documento', lbl('Arquivo (PDF, imagem, Word, Excel, CSV ou texto — até 15 MB)', 'arquivo', '<input name="arq" type="file" required accept=".pdf,.png,.jpg,.jpeg,.webp,.gif,.docx,.xlsx,.csv,.txt">', 1) + lbl('Pertence a', 'entidade', sel('entidade', ENT_DOC().map(e => ({ v: e[0], l: e[1] })), 'obras')) + lbl('Registro', 'entidadeId', '<select name="entidadeId"></select>') + lbl('Tipo', 'tipo', sel('tipo', APP.META.documentoTipos.map(t => ({ v: t, l: t })), 'Outro')) + lbl('Validade (opcional)', 'validade', '<input name="validade" type="date">'), 'Enviar', async f => {
    const arq = f.arq.files[0]; if (!arq) throw new API.ApiError(422, { erro: 'Escolha um arquivo.', erros: { arquivo: 'Escolha um arquivo.' } }); if (arq.size > 15 * 1024 * 1024) throw new API.ApiError(422, { erro: 'Arquivo maior que 15 MB.', erros: { arquivo: 'Arquivo maior que 15 MB.' } });
    const tipos = { pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', csv: 'text/csv', txt: 'text/plain' }, mime = tipos[arq.name.split('.').pop().toLowerCase()] || arq.type;
    await API.upload('/api/documentos', { entidade: f.entidade.value, entidadeId: f.entidadeId.value, nome: arq.name, tipo: f.tipo.value, validade: f.validade.value }, arq, mime); await feito('Documento anexado.'); });
  const arquivo = fm.arq, formatos = arquivo.accept, texto = arquivo.parentElement.firstChild;
  const padrao = texto.textContent;
  const regs = () => {
    const e = ENT_DOC().find(x => x[0] === fm.entidade.value);
    const imovel = fm.entidade.value === 'imoveis';
    arquivo.accept = imovel ? '' : formatos;
    texto.textContent = imovel ? 'Arquivo (qualquer formato, até 15 MB)' : padrao;
    fm.entidadeId.innerHTML = e[2]().filter(x=>!imovel||x.ativo).map(x => `<option value="${x.id}">${esc(x.nome)}</option>`).join('') || '<option value="">(nenhum cadastrado)</option>'; }; regs(); fm.entidade.onchange = regs;
}
Object.assign(ACT, { docNovo: novoDocumento, docVenc: () => { const f = APP.listState('docs').filtros; f.vencendo = f.vencendo === '1' ? '' : '1'; render(); }, docPag: (id, b) => { APP.listState('docs').pagina = Math.max(1, +b.dataset.v); render(); }, docBaixar: (id, b) => API.baixar(`/api/documentos/${id}/arquivo`, b.dataset.v).catch(falha),
  docDel: id => confirmBox('Excluir este documento? O arquivo é apagado do servidor.', () => agir(() => API.del('/api/documentos/' + id), 'Documento excluído.'), 'Excluir') });
})();
