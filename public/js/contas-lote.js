/* Contas a pagar/receber: seleção de várias contas para baixar de uma vez ou definir a destinação. */
(function () {
'use strict';
const { $, esc, brl, dt, can, state, ACT, todayISO } = APP;
const sel = new Map(); let tipoSel = ''; // a seleção continua ao trocar de página ou de filtro
const cent = v => Math.round(v * 100), total = l => l.reduce((s, c) => s + cent(c.saldo), 0) / 100;
const podeBaixar = c => c.saldo > 0 && c.status !== 'Cancelada';
/** A mesma pessoa pode só baixar, só editar, ou os dois: sem nenhuma das permissões não há caixas de seleção. */
APP.lote = {
  ativo: tab => ['Pagar', 'Receber'].includes(tab) && (can('financeiro:liquidar') || (tab === 'Pagar' && can('financeiro:editar'))),
  /** Atualiza a seleção com o que o servidor acabou de devolver. */
  sincronizar(tab, itens) { if (tipoSel !== tab) { sel.clear(); tipoSel = tab; } for (const c of itens) if (sel.has(c.id)) { if (c.status === 'Cancelada') sel.delete(c.id); else sel.set(c.id, c); } APP.lote.itens = itens; },
  limpar() { sel.clear(); },
  caixa: c => (c.status === 'Cancelada' ? '' : `<input type="checkbox" class="lt-cx" data-lote="${esc(c.id)}" ${sel.has(c.id) ? 'checked' : ''} aria-label="Selecionar ${esc(c.descricao)}">`),
  todas: itens => { const v = itens.filter(c => c.status !== 'Cancelada'); return `<input type="checkbox" class="lt-cx" data-lote-todas ${v.length && v.every(c => sel.has(c.id)) ? 'checked' : ''} aria-label="Selecionar todas desta página">`; },
  barra: () => `<div id="ltBarra">${conteudo()}</div>`,
};
function conteudo() {
  const l = [...sel.values()], pagar = l.filter(podeBaixar); if (!l.length) return '';
  return `<div class="lt-barra" role="region" aria-label="Contas selecionadas"><span role="status"><b>${l.length}</b> selecionada${l.length > 1 ? 's' : ''} · saldo <b>${brl(total(pagar))}</b></span>
    ${can('financeiro:liquidar') && pagar.length ? `<button type="button" class="btn green" data-act="ltBaixar">${tipoSel === 'Pagar' ? 'Pagar' : 'Receber'} ${pagar.length > 1 ? pagar.length + ' contas' : '1 conta'}</button>` : ''}
    ${tipoSel === 'Pagar' && can('financeiro:editar') ? '<button type="button" class="btn ghost" data-act="ltDestino">Definir destinação</button>' : ''}<button type="button" class="btn ghost" data-act="ltLimpar">Limpar</button></div>`;
}
const pintar = () => { const b = $('#ltBarra'); if (b) b.innerHTML = conteudo(); document.querySelectorAll('[data-lote]').forEach(i => { i.checked = sel.has(i.dataset.lote); }); const t = $('[data-lote-todas]'); if (t) { const v = [...document.querySelectorAll('[data-lote]')]; t.checked = v.length > 0 && v.every(i => i.checked); t.indeterminate = !t.checked && v.some(i => i.checked); } };
document.addEventListener('change', e => {
  const i = e.target; if (!i.matches?.('.lt-cx')) return; const itens = APP.lote.itens || [];
  const por = (c, on) => { if (!c || c.status === 'Cancelada') return; if (!on) sel.delete(c.id); else if (sel.has(c.id) || sel.size < 200) sel.set(c.id, c); else APP.toast('Selecione até 200 contas por vez.', 'erro'); };
  if (i.dataset.lote) por(itens.find(c => c.id === i.dataset.lote), i.checked); else itens.forEach(c => por(c, i.checked));
  pintar();
});

function baixar() {
  const l = [...sel.values()].filter(podeBaixar).sort((a, b) => a.vencimento.localeCompare(b.vencimento)), pagar = tipoSel === 'Pagar', S = APP.S;
  if (!l.length) return;
  const vencidas = l.filter(c => c.vencimento < todayISO()).length, linha = c => `<div class="lt-linha" data-id="${esc(c.id)}"><div class="lt-desc"><b>${esc(c.descricao)}</b><small>${esc(c.fornNome || c.clienteNome || 'Sem favorecido')} · vence ${dt(c.vencimento)}</small></div><b class="lt-v">${brl(c.saldo)}</b>
    <label>Forma${APP.sel('forma', APP.FORMAS)}</label><label>Conta${APP.sel('bancoId', APP.opsNome(S.bancos), 'banco_caixa')}</label><button type="button" class="btn ghost sm" data-tirar aria-label="Retirar ${esc(c.descricao)} desta baixa">×</button></div>`;
  const fm = APP.dialogo(`${pagar ? 'Pagar' : 'Receber'} ${l.length} conta${l.length > 1 ? 's' : ''}`, `<p class="full sm mut">Cada conta é baixada pelo saldo inteiro. Para valor parcial, juros, multa ou desconto, use a baixa individual.${vencidas ? ` <b class="down">${vencidas} já venceu(ram): confira se há juros.</b>` : ''}</p>` +
    APP.lbl('Data', 'data', `<input name="data" type="date" value="${todayISO()}" max="${todayISO()}">`) + APP.lbl('Comprovante / documento (opcional)', 'doc', '<input name="doc" maxlength="60">') +
    `<fieldset class="full lt-todas"><legend>Usar a mesma forma e conta em todas</legend><label>Forma${APP.sel('formaTodas', APP.FORMAS)}</label><label>Conta${APP.sel('bancoTodasId', APP.opsNome(S.bancos), 'banco_caixa')}</label><button type="button" class="btn ghost" id="ltAplicar">Aplicar a todas</button></fieldset>
    <div class="full lt-lista">${l.map(linha).join('')}</div><p class="full lt-total" id="ltTotal" role="status"></p>`,
  'Confirmar baixa', async f => {
    const rows = [...f.querySelectorAll('.lt-linha')];
    const itens = rows.map(r => { const c = sel.get(r.dataset.id), [forma, bancoId] = campos(r); APP.validarBaixa({ elements: { forma, bancoId } }); return { id: c.id, saldo: c.saldo, forma: forma.value, bancoId: bancoId.value }; });
    const r = await API.post('/api/contas/baixar-lote', { data: f.data.value, doc: f.doc.value, itens });
    itens.forEach(i => sel.delete(i.id)); await APP.feito(`${r.ids.length} baixa(s) registrada(s): ${brl(r.total)}.`);
  }, true);
  const campos = r => [r.querySelector('select[name=forma]'), r.querySelector('select[name=bancoId]')];
  const por = (forma, bancoId, f, b) => { if (f) { if (![...forma.options].some(o => o.value === f)) forma.add(new Option(f, f)); forma.value = f; forma.dispatchEvent(new Event('change')); } if (b && !bancoId.disabled) bancoId.value = b; };
  const conta = () => { const rows = [...fm.querySelectorAll('.lt-linha')]; $('#ltTotal').innerHTML = `${rows.length} conta(s) · ${pagar ? 'sai do caixa' : 'entra no caixa'} <b>${brl(total(rows.map(r => sel.get(r.dataset.id))))}</b>`; $('#frmOk').disabled = !rows.length; };
  fm.querySelectorAll('.lt-linha').forEach(r => { const c = sel.get(r.dataset.id), [forma, bancoId] = campos(r); APP.camposBaixa({ elements: { forma, bancoId } }, S); por(forma, bancoId, c.formaPrevista, c.bancoPrevistoId); });
  const ft = fm.elements.formaTodas, bt = fm.elements.bancoTodasId; APP.camposBaixa({ elements: { forma: ft, bancoId: bt } }, S);
  $('#ltAplicar').onclick = () => { if (!ft.value) return APP.toast('Escolha a forma de pagamento.', 'erro'); fm.querySelectorAll('.lt-linha').forEach(r => por(...campos(r), ft.value, bt.value)); APP.toast('Forma e conta aplicadas a todas.'); };
  fm.addEventListener('click', e => { const b = e.target.closest('[data-tirar]'); if (b) { b.closest('.lt-linha').remove(); conta(); } });
  conta();
}
function destino() {
  const l = [...sel.values()]; if (!l.length) return;
  if (!APP.S.destinos?.length) return APP.toast('Cadastre primeiro em Financeiro › Destinação dos gastos.', 'erro');
  const desp = l.some(c => c.despesaId);
  APP.dialogo('Definir destinação', APP.campoDestino('', null, 1) + `<p class="full sm mut">${l.length} conta(s) selecionada(s). Vale também para as já pagas; valores e baixas não mudam.${desp ? ' As outras parcelas do mesmo lançamento de despesas acompanham.' : ''}</p>`,
    'Salvar', async f => { const r = await API.post('/api/contas/destinar', { ids: l.map(c => c.id), destinoId: f.destinoId.value || null }); sel.clear(); await APP.feito(`Destinação salva em ${r.alteradas} conta(s).`); });
}
Object.assign(ACT, { ltBaixar: baixar, ltDestino: destino, ltLimpar: () => { sel.clear(); pintar(); } });
/** Campo "Destinação do gasto". Some se ainda não há nenhuma cadastrada; mantém a atual mesmo arquivada. */
APP.campoDestino = (id, nome, full) => {
  const ops = APP.opsNome(APP.S.destinos, '— nenhuma —'); if (id && !ops.some(o => o.v === id)) ops.push({ v: id, l: (nome || 'Destinação') + ' (arquivada)' });
  return ops.length > 1 ? APP.lbl('Destinação do gasto', 'destinoId', APP.sel('destinoId', ops, id || ''), full) : '';
};
/** Campos "Forma de pagamento prevista" e "Conta bancária prevista" (opcionais). */
APP.camposPrevisao = (c = {}) => {
  const cad = APP.S.formasPagamento || [], ops = [{ v: '', l: '— definir depois —' }, ...(cad.length ? cad.map(f => ({ v: f.nome, l: f.nome })) : APP.FORMAS)], bancos = APP.opsNome(APP.S.bancos, '— definir depois —');
  if (c.formaPrevista && !ops.some(o => o.v === c.formaPrevista)) ops.push({ v: c.formaPrevista, l: c.formaPrevista });
  if (c.bancoPrevistoId && !bancos.some(o => o.v === c.bancoPrevistoId)) bancos.push({ v: c.bancoPrevistoId, l: c.bancoPrevistoNome + ' (arquivada)' });
  return APP.lbl('Forma de pagamento prevista', 'formaPrevista', APP.sel('formaPrevista', ops, c.formaPrevista || '')) + APP.lbl('Conta bancária prevista', 'bancoPrevistoId', APP.sel('bancoPrevistoId', bancos, c.bancoPrevistoId || ''));
};
/** A forma com conta vinculada define a conta. */
APP.ligarPrevisao = fm => {
  const f = fm.elements.formaPrevista, b = fm.elements.bancoPrevistoId; let presa = false;
  const ajustar = () => { const fixa = (APP.S.formasPagamento || []).find(x => x.nome === f.value)?.bancoId; if (fixa) b.value = fixa; else if (presa) b.value = ''; presa = !!fixa; b.disabled = presa; };
  f.addEventListener('change', ajustar); ajustar();
};
APP.lerPrevisao = f => ({ formaPrevista: f.formaPrevista.value, bancoPrevistoId: f.bancoPrevistoId.disabled ? null : f.bancoPrevistoId.value || null });
})();
