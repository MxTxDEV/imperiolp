/* Notas fiscais: NF-e de material e NFS-e de serviço, emitidas pelo ID Fiscal. Abas: Notas, Operações fiscais (tributação) e Configuração.
   Tudo que é fiscal é escolhido por quem emite (a tela nunca sugere nem deduz imposto); a validação definitiva é do servidor. */
(function () {
'use strict';
const { $, esc, brl, dt, can, header, toast, modal, closeModal, confirmBox, falha, mostrarErros, lbl, sel, dialogo } = APP;
const state = APP.state, PAGES = APP.pages, ACT = APP.ACT, render = () => APP.render();
const hora = iso => (iso ? new Date(iso).toLocaleString('pt-BR') : '—');
const dig = s => String(s || '').replace(/\D/g, '');
const mask = (t, v) => (APP.mascaras[t] && v ? APP.mascaras[t](String(v)) : v || '');
const ST = { RASCUNHO: ['Rascunho', 'gray'], ENVIANDO: ['Enviando…', 'blue'], AGUARDANDO_RETORNO: ['Aguardando retorno', 'orange'], AUTORIZADA: ['Autorizada', 'green'], REJEITADA: ['Rejeitada', 'red'], DENEGADA: ['Denegada', 'red'], CANCELADA: ['Cancelada', 'gray'] };
const stPill = s => `<span class="pill c-${(ST[s] || ['', 'gray'])[1]}">${esc((ST[s] || [s])[0])}</span>`;
const TIPO = { NFE: 'NF-e', NFSE: 'NFS-e' };
let META = null;
const meta = async (forcar) => { if (!META || forcar) META = await API.get('/api/fiscal/meta'); return META; };
const ambPill = a => (a === 'PRODUCAO' ? '<span class="pill c-red">PRODUÇÃO</span>' : '<span class="pill c-orange">Homologação</span>');
const opts = (arr, v) => arr.map(o => `<option value="${esc(o[0])}" ${String(o[0]) === String(v) ? 'selected' : ''}>${esc(o[1])}</option>`).join('');
const num2 = n => (+n || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** número digitado: vírgula é decimal (e ponto vira milhar); sem vírgula, o ponto é decimal. */
const pnum = v => { let s = String(v == null ? '' : v).trim().replace(/\s|R\$/g, ''); if (!s) return ''; if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.'); const n = Number(s); return isFinite(n) ? n : NaN; };
const toStr = v => (v == null ? '' : String(v).replace('.', ','));

const abas = () => [['Recebidas', 'fiscal:ver'], ['Emitidas', 'fiscal:ver'], ['Certificado A1','fiscal:config'], ['Operações fiscais', 'fiscal:config'], ['Configuração', 'fiscal:config']].filter(([, p]) => can(p));
PAGES.fiscal = async () => {
  const ab = abas(), tab = ab.some(([t]) => t === state.tab.fiscal) ? state.tab.fiscal : 'Recebidas';
  const tabs = ab.length > 1 ? `<div class="chips">${ab.map(([t]) => `<button class="chip ${tab === t ? 'on' : ''}" data-act="tab" data-k="fiscal" data-v="${t}">${t}</button>`).join('')}</div>` : '';
  const h = header('Fiscal', 'Consulte notas recebidas pelo CNPJ e acompanhe as emissões pelo ID Fiscal.');
  if (tab === 'Recebidas') return h + tabs + await APP.recebidas();
  if (tab === 'Certificado A1') return h + tabs + await APP.certificadoFiscal();
  const m = await meta(true);
  const faixa = `<div class="fx-amb ${m.ambiente === 'PRODUCAO' ? 'prod' : 'homol'}" role="status">${m.ambiente === 'PRODUCAO' ? '<b>PRODUÇÃO</b> — as notas emitidas têm valor fiscal.' : '<b>Homologação</b> — ambiente de teste: as notas não têm valor fiscal.'}</div>`;
  if (tab === 'Operações fiscais') return h + tabs + faixa + await operacoes();
  if (tab === 'Configuração') return h + tabs + faixa + await configuracao();
  return h + tabs + faixa + await notas(m);
};

/* ============================ NOTAS ============================ */
async function notas(m) {
  const st = APP.listState('fiscal'), f = st.filtros, ativo = f.status || '';
  const r = await API.get('/api/fiscal/notas', Object.assign({ pagina: st.pagina, tamanho: 25 }, f)), paginas = Math.max(1, Math.ceil(r.total / r.tamanho)), pc = r.porStatus || {};
  const soma = (...k) => k.reduce((s, x) => s + (pc[x] || 0), 0);
  const chip = (v, l, n) => `<button class="chip ${ativo === v ? 'on' : ''}" data-fxs="${v}">${l}${n != null ? ` <small>${n}</small>` : ''}</button>`;
  const pend = !m.pronto ? `<div class="card fx-aviso"><b>Emissão ainda não está pronta.</b><ul>${m.pendencias.map(p => `<li>${esc(p)}</li>`).join('')}</ul>${can('fiscal:config') ? '<button class="btn sm" data-act="tab" data-k="fiscal" data-v="Configuração">Abrir configuração</button>' : '<span class="sm mut">Peça a um administrador para concluir a configuração fiscal.</span>'}</div>` : '';
  const acoes = (can('fiscal:criar') ? `<button class="btn" data-act="fxNova" data-id="NFE">+ Nova NF-e (material)</button><button class="btn" data-act="fxNova" data-id="NFSE">+ Nova NFS-e (serviço)</button>` : '');
  return `${pend}<div class="acts" style="margin:14px 0">${acoes}</div>
  <div class="filters"><input data-lsf="fiscal:busca" placeholder="Buscar destinatário, descrição, nº ou chave…" value="${esc(f.busca || '')}" style="min-width:260px" aria-label="Buscar notas"><select data-lsf="fiscal:tipo" aria-label="Tipo"><option value="">Tipo: todas</option><option value="NFE" ${f.tipo === 'NFE' ? 'selected' : ''}>NF-e (material)</option><option value="NFSE" ${f.tipo === 'NFSE' ? 'selected' : ''}>NFS-e (serviço)</option></select></div>
  <div class="chips" style="margin:10px 0">${chip('', 'Todas', soma(...Object.keys(ST)))}${chip('EM_ABERTO', 'Em aberto', soma('RASCUNHO', 'ENVIANDO', 'AGUARDANDO_RETORNO', 'REJEITADA'))}${chip('AUTORIZADA', 'Autorizadas', soma('AUTORIZADA'))}${chip('CANCELADA', 'Canceladas', soma('CANCELADA'))}</div>
  ${r.itens.length ? `<div class="tw"><table><thead><tr><th>Tipo</th><th>Destinatário</th><th>Descrição</th><th class="r">Valor</th><th>Nº</th><th>Situação</th><th>Criada em</th><th></th></tr></thead><tbody>${r.itens.map(n => `<tr class="fx-row" data-act="fxAbrir" data-id="${n.id}" role="button" tabindex="0"><td>${TIPO[n.tipo]}</td><td><b>${esc(n.destNome)}</b><br><span class="sm mut">${esc(mask('cpfcnpj', n.destDocumento))}</span></td><td class="sm">${esc(n.resumo)}</td><td class="r">${brl(n.valor)}</td><td>${n.numero ? esc(n.numero) + '<br><span class="sm mut">série ' + esc(n.serie || '1') + '</span>' : '—'}</td><td>${stPill(n.status)}${n.cancelPendente ? '<br><span class="sm mut">cancelamento pedido</span>' : ''}${n.ambiente === 'HOMOLOGACAO' && n.status !== 'RASCUNHO' ? '<br><span class="sm mut">homologação</span>' : ''}</td><td class="sm">${hora(n.criadoEm)}</td><td><button class="btn ghost sm" tabindex="-1">Abrir</button></td></tr>`).join('')}</tbody></table></div>
  <div class="pager"><span class="sm mut">${r.total} nota(s)</span><div class="acts"><button class="btn ghost sm" ${st.pagina <= 1 ? 'disabled' : ''} data-ls="pag:fiscal:${st.pagina - 1}">‹ Anterior</button><span class="sm">Página ${st.pagina} de ${paginas}</span><button class="btn ghost sm" ${st.pagina >= paginas ? 'disabled' : ''} data-ls="pag:fiscal:${st.pagina + 1}">Próxima ›</button></div></div>` : `<div class="card empty">${f.busca || f.tipo || f.status ? 'Nenhuma nota encontrada com estes filtros.' : 'Nenhuma nota ainda. Use “Nova NF-e” ou “Nova NFS-e”.'}</div>`}`;
}
document.addEventListener('click', e => { const b = e.target.closest('[data-fxs]'); if (!b) return; const st = APP.listState('fiscal'); st.filtros.status = b.dataset.fxs; st.pagina = 1; render(); });

const NOMES_ST = { RASCUNHO: 'rascunho', ENVIANDO: 'enviando', AGUARDANDO_RETORNO: 'aguardando retorno' };
async function abrirNota(id) {
  let n; try { n = await API.get('/api/fiscal/notas/' + id); } catch (e) { return falha(e); }
  const m = await meta(), s = n.spec || {}, pode = k => can('fiscal:' + k);
  const linha = (l, v) => v ? `<div class="fx-kv"><span>${l}</span><b>${esc(v)}</b></div>` : '';
  const corpo = n.tipo === 'NFSE'
    ? `${linha('Tomador', `${s.tomadorNome} (${mask('cpfcnpj', s.tomadorDoc)})`)}${linha('Serviço', s.descricao)}${linha('Competência', dt(s.competencia))}${linha('Município da prestação (IBGE)', s.localIbge)}${linha('Informações adicionais', s.infoAdicional)}`
    : `${linha('Destinatário', `${s.destNome} (${mask('cpfcnpj', s.destDoc)})`)}${linha('Endereço', [s.destLogradouro, s.destNumero, s.destBairro, s.destMunicipio + '/' + s.destUf].filter(Boolean).join(', '))}<table class="fx-mini"><thead><tr><th>Item</th><th>NCM</th><th class="r">Qtd</th><th class="r">Preço</th><th class="r">Total</th></tr></thead><tbody>${(s.itens || []).map(i => `<tr><td>${esc(i.codigo)} — ${esc(i.descricao)}</td><td>${esc(i.ncm)}</td><td class="r">${esc(toStr(i.qtd))} ${esc(i.unidade)}</td><td class="r">${esc(toStr(i.preco))}</td><td class="r">${brl(i.totalC / 100)}</td></tr>`).join('')}</tbody></table>${linha('Informações adicionais', s.infoAdicional)}`;
  const emVoo = ['ENVIANDO', 'AGUARDANDO_RETORNO'].includes(n.status), editavel = ['RASCUNHO', 'REJEITADA'].includes(n.status);
  const botoes = [
    editavel && pode('editar') ? `<button class="btn ghost" data-x="editar">Editar</button>` : '',
    n.status === 'RASCUNHO' && pode('excluir') ? `<button class="btn ghost red" data-x="excluir">Excluir rascunho</button>` : '',
    (editavel || n.status === 'ENVIANDO') && pode('emitir') ? `<button class="btn" data-x="emitir" ${m.pronto ? '' : 'disabled title="Conclua a configuração fiscal"'}>${n.status === 'REJEITADA' ? 'Corrigir e reenviar' : n.status === 'ENVIANDO' ? 'Reenviar (mesma chave)' : 'Enviar ao ID Fiscal'}</button>` : '',
    (emVoo || n.status === 'AUTORIZADA') ? `<button class="btn ghost" data-x="atualizar">Atualizar situação</button>` : '',
    n.tipo === 'NFE' && ['AUTORIZADA', 'CANCELADA'].includes(n.status) ? '<button class="btn" data-x="pdf">Baixar PDF (DANFE)</button>' : '',
    ['AUTORIZADA', 'CANCELADA'].includes(n.status) ? `<button class="btn ghost" data-x="xml">Baixar XML</button>` : '',
    n.status === 'AUTORIZADA' && pode('cancelar') ? `<button class="btn ghost red" data-x="cancelar">Cancelar nota</button>` : '',
  ].join('');
  modal(`${TIPO[n.tipo]} — ${esc(n.destNome)}`, `<div class="fx-det">
    <div class="fx-topo">${stPill(n.status)} ${n.ambiente ? ambPill(n.ambiente) : ''} <span class="sm mut">${esc(n.operacaoNome || '')}</span></div>
    ${n.status === 'REJEITADA' || (n.status === 'RASCUNHO' && n.ultimaMensagem) ? `<div class="err-box" role="alert"><b>Retorno:</b> ${esc(n.ultimaMensagem || '')}${n.ultimoCodigo ? ` <span class="sm">[${esc(n.ultimoCodigo)}]</span>` : ''}</div>` : ''}
    ${n.status === 'ENVIANDO' ? '<div class="fx-aviso card sm">O resultado do envio ainda é incerto. Use “Atualizar situação”: o sistema procura a nota no ID Fiscal antes de qualquer reenvio, para nunca duplicar.</div>' : ''}
    ${n.status === 'AGUARDANDO_RETORNO' ? '<div class="fx-aviso card sm">O ID Fiscal recebeu a nota, mas a autoridade fiscal ainda não confirmou. Só vale como emitida depois de “Autorizada”.</div>' : ''}
    ${n.cancelPendente ? '<div class="fx-aviso card sm">Cancelamento pedido — aguardando a confirmação do ID Fiscal. Use “Atualizar situação”.</div>' : ''}
    <div class="fx-kvs">${linha('Valor', brl(n.valor))}${linha('Número / série', n.numero ? `${n.numero} / ${n.serie || '1'}` : '')}${linha('Chave de acesso', n.chaveAcesso)}${linha('Protocolo', n.protocolo)}${linha('Autorizada em', n.autorizadaEm && hora(n.autorizadaEm))}${linha('Cancelada em', n.canceladaEm && hora(n.canceladaEm))}${linha('Motivo do cancelamento', n.cancelMotivo)}</div>
    <div class="fx-sec">${corpo}</div>
    <h4>Histórico</h4><ul class="fx-hist">${n.historico.map(h => `<li><span class="sm mut">${hora(h.ts)} · ${esc(h.por || 'sistema')}</span><br><b>${esc(h.evento)}</b>${h.detalhe ? ' — ' + esc(h.detalhe) : ''}</li>`).join('')}</ul></div>`,
  `<button class="btn ghost" data-close>Fechar</button>${botoes}`, true);
  const mb = $('#modal');
  const depois = async msg => { await APP.reload(); render(); if (msg) toast(msg); };
  const rodar = async (fn, msg, reabrir = true) => { try { const r = await fn(); await depois(msg && (typeof msg === 'function' ? msg(r) : msg)); if (reabrir) abrirNota(id); return r; } catch (e) { falha(e); } };
  mb.querySelectorAll('[data-x]').forEach(b => { b.onclick = () => {
    const x = b.dataset.x;
    if (x === 'editar') { closeModal(); formNota(n.tipo, n); }
    else if (x === 'excluir') confirmBox('Excluir este rascunho? Ele nunca foi enviado, então não deixa rastro fiscal.', async () => { try { await API.del('/api/fiscal/notas/' + id); closeModal(); await depois('Rascunho excluído.'); } catch (e) { falha(e); } }, 'Excluir');
    else if (x === 'emitir') confirmarEnvio(m, n, async conf => rodar(() => API.post(`/api/fiscal/notas/${id}/emitir`, conf ? { confirmarProducao: true } : {}), r => (r && r.aviso) || 'Envio feito. Veja a situação da nota.'));
    else if (x === 'atualizar') rodar(() => API.post(`/api/fiscal/notas/${id}/atualizar`), 'Situação atualizada.');
    else if (x === 'pdf') API.baixar(`/api/fiscal/notas/${id}/pdf`, `DANFE-${n.chaveAcesso || n.numero || id}.pdf`).catch(falha);
    else if (x === 'xml') API.baixar(`/api/fiscal/notas/${id}/xml`, `${TIPO[n.tipo]}-${n.numero || id}.xml`).catch(falha);
    else if (x === 'cancelar') pedirCancelamento(n, rodar);
  }; });
}
function confirmarEnvio(m, n, fazer) {
  if (m.ambiente !== 'PRODUCAO') return confirmBox(`Enviar esta ${TIPO[n.tipo]} ao ID Fiscal em <b>homologação</b>? É um teste, sem valor fiscal.`, () => fazer(false), 'Enviar', false);
  modal('Emitir em PRODUÇÃO', `<p>Esta nota terá <b>valor fiscal</b> e só se desfaz por cancelamento (dentro do prazo da autoridade). Confira destinatário, itens e valor antes de continuar.</p><label class="chk"><input type="checkbox" id="fxProd"> <span>Entendo que a ${TIPO[n.tipo]} será emitida em produção.</span></label>`, `<button class="btn ghost" data-close>Voltar</button><button class="btn red" id="fxProdOk">Emitir em produção</button>`);
  $('#fxProdOk').onclick = () => { if (!$('#fxProd').checked) return toast('Marque a confirmação para emitir em produção.', 'erro'); closeModal(); fazer(true); };
}
function pedirCancelamento(n, rodar) {
  modal('Cancelar nota', `<p class="sm mut">Cancelamento é um evento fiscal: o ID Fiscal pede à autoridade e só então a nota passa a “Cancelada”. Pode ser recusado se o prazo acabou.</p><form class="form" id="frm" novalidate><label class="full">Justificativa (15 a 255 caracteres)<textarea name="motivo" rows="3" maxlength="255"></textarea><span class="err" data-err="motivo"></span></label></form>`, `<button class="btn ghost" data-close>Voltar</button><button class="btn red" id="fxCancelOk">Pedir o cancelamento</button>`);
  $('#fxCancelOk').onclick = async () => { const motivo = $('#frm').motivo.value.trim(); if (motivo.length < 15) { $('[data-err=motivo]').textContent = 'Informe a justificativa (mínimo 15 caracteres).'; return; } closeModal(); await rodar(() => API.post(`/api/fiscal/notas/${n.id}/cancelar`, { motivo }), 'Cancelamento pedido.'); };
}
ACT.fxAbrir = id => abrirNota(id);
ACT.fxNova = tipo => formNota(tipo, null);

/* ---------- formulário da nota (NFS-e e NF-e) ---------- */
const UNID = { saco: 'SC', 'm³': 'M3', 'm²': 'M2', un: 'UN', unidade: 'UN', kg: 'KG', milheiro: 'MIL', lata: 'LT', rolo: 'RL', par: 'PAR', barra: 'BR', litro: 'L' };
const unidadeDe = u => UNID[String(u || '').toLowerCase()] || String(u || 'UN').normalize('NFD').replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 6) || 'UN';
function blocoPessoa(pre, titulo, obrigaEnd, v, extraIE) {
  v = v || {};
  const clientes = (APP.S && APP.S.clientes) || [];
  return `<div class="full fx-h"><h4>${titulo}</h4></div>
    <label class="full">Preencher com um cliente cadastrado<select data-fxcli><option value="">— digitar os dados —</option>${clientes.filter(c => c.ativo !== false).map(c => `<option value="${esc(c.id)}">${esc(c.nome)}${c.documento ? ' — ' + esc(c.documento) : ''}</option>`).join('')}</select></label>
    ${lbl('CPF ou CNPJ', pre + 'Doc', `<input name="${pre}Doc" inputmode="numeric" maxlength="18" value="${esc(mask('cpfcnpj', v[pre + 'Doc']))}" autocomplete="off">`)}
    ${lbl('Nome ou razão social', pre + 'Nome', `<input name="${pre}Nome" maxlength="60" value="${esc(v[pre + 'Nome'])}" autocomplete="off">`)}
    ${extraIE ? lbl('Inscrição estadual (vazio = não contribuinte; ISENTO)', pre + 'IE', `<input name="${pre}IE" maxlength="20" value="${esc(v[pre + 'IE'])}" autocomplete="off">`) : ''}
    ${lbl('E-mail', pre + 'Email', `<input name="${pre}Email" type="email" value="${esc(v[pre + 'Email'])}" autocomplete="off">`)}
    ${lbl('Telefone', pre + 'Tel', `<input name="${pre}Tel" inputmode="tel" value="${esc(mask('phone', v[pre + 'Tel']))}" autocomplete="off">`)}
    <div class="full fx-sub">Endereço${obrigaEnd ? '' : ' (opcional na NFS-e; se começar a preencher, complete)'}</div>
    ${lbl('CEP', pre + 'Cep', `<input name="${pre}Cep" inputmode="numeric" maxlength="9" value="${esc(mask('cep', v[pre + 'Cep']))}" autocomplete="off">`)}
    ${lbl('Logradouro', pre + 'Logradouro', `<input name="${pre}Logradouro" maxlength="60" value="${esc(v[pre + 'Logradouro'])}" autocomplete="off">`)}
    ${lbl('Número', pre + 'Numero', `<input name="${pre}Numero" maxlength="60" value="${esc(v[pre + 'Numero'])}" autocomplete="off">`)}
    ${lbl('Complemento', pre + 'Compl', `<input name="${pre}Compl" maxlength="60" value="${esc(v[pre + 'Compl'])}" autocomplete="off">`)}
    ${lbl('Bairro', pre + 'Bairro', `<input name="${pre}Bairro" maxlength="60" value="${esc(v[pre + 'Bairro'])}" autocomplete="off">`)}
    ${lbl('Código IBGE do município (7 dígitos)', pre + 'Ibge', `<input name="${pre}Ibge" inputmode="numeric" maxlength="7" value="${esc(v[pre + 'Ibge'])}" autocomplete="off">`)}`;
}
const linhaItem = (n, i) => { i = i || {}; return `<div class="fx-item" data-n="${n}">
  <label>Código<input name="i${n}_codigo" maxlength="60" value="${esc(i.codigo)}" autocomplete="off"><span class="err" data-err="i${n}_codigo"></span></label>
  <label class="grow">Descrição do produto<input name="i${n}_descricao" maxlength="120" value="${esc(i.descricao)}" autocomplete="off"><span class="err" data-err="i${n}_descricao"></span></label>
  <label>NCM (8 dígitos)<input name="i${n}_ncm" inputmode="numeric" maxlength="8" value="${esc(i.ncm)}" autocomplete="off"><span class="err" data-err="i${n}_ncm"></span></label>
  <label>Unid.<input name="i${n}_unidade" maxlength="6" value="${esc(i.unidade)}" autocomplete="off" style="text-transform:uppercase"><span class="err" data-err="i${n}_unidade"></span></label>
  <label>Quantidade<input name="i${n}_qtd" inputmode="decimal" value="${esc(toStr(i.qtd))}" autocomplete="off"><span class="err" data-err="i${n}_qtd"></span></label>
  <label>Preço unitário (R$)<input name="i${n}_preco" inputmode="decimal" value="${esc(toStr(i.preco))}" autocomplete="off"><span class="err" data-err="i${n}_preco"></span></label>
  <button type="button" class="btn ghost sm fx-rm" data-rm="${n}" aria-label="Remover item">✕</button></div>`; };

async function formNota(tipo, nota) {
  const m = await meta(), ops = (await API.get('/api/fiscal/operacoes', { tipo })).filter(o => o.ativo), v = nota ? nota.spec : {};
  if (!ops.length) return confirmBox(`Não há operação fiscal de ${TIPO[tipo]} cadastrada. A tributação precisa ser definida antes (ela nunca é deduzida pelo sistema).${can('fiscal:config') ? ' Abrir “Operações fiscais” agora?' : ' Peça a um administrador para cadastrar.'}`, () => { if (can('fiscal:config')) { state.tab.fiscal = 'Operações fiscais'; render(); } }, can('fiscal:config') ? 'Abrir' : 'Entendi', false);
  const opSel = lbl('Operação fiscal (define a tributação)', 'operacaoId', `<select name="operacaoId">${ops.map(o => `<option value="${esc(o.id)}" ${o.id === v.operacaoId || (nota && o.id === nota.operacaoId) ? 'selected' : ''}>${esc(o.nome)}</option>`).join('')}</select>`, 1);
  let corpo;
  if (tipo === 'NFSE') {
    corpo = opSel + blocoPessoa('tomador', 'Tomador do serviço', false, v, false) + `<div class="full fx-h"><h4>Serviço</h4></div>
      ${lbl('Descrição do serviço', 'descricao', `<textarea name="descricao" rows="3" maxlength="2000">${esc(v.descricao)}</textarea>`, 1)}
      ${lbl('Município da prestação (IBGE)', 'localIbge', `<input name="localIbge" inputmode="numeric" maxlength="7" value="${esc(v.localIbge || m.emitenteIbge || '')}">`)}
      ${lbl('Competência', 'competencia', `<input name="competencia" type="date" value="${esc(v.competencia || APP.todayISO())}">`)}
      ${lbl('Valor do serviço (R$)', 'valor', `<input name="valor" inputmode="decimal" placeholder="0,00" value="${esc(v.valor != null ? num2(v.valor) : '')}" autocomplete="off">`)}
      ${lbl('Informações adicionais', 'infoAdicional', `<textarea name="infoAdicional" rows="2" maxlength="2000">${esc(v.infoAdicional)}</textarea>`, 1)}`;
  } else {
    const itens = (v.itens && v.itens.length ? v.itens : [{}]);
    const mats = (APP.S && APP.S.materiais || []).filter(x => x.ativo !== false);
    corpo = opSel + blocoPessoa('dest', 'Destinatário', true, v, true) + `
      ${lbl('Município (nome)', 'destMunicipio', `<input name="destMunicipio" maxlength="60" value="${esc(v.destMunicipio)}">`)}
      ${lbl('UF', 'destUf', `<select name="destUf"><option value="">—</option>${m.ufs.map(u => `<option ${u === (v.destUf || m.emitenteUf) ? 'selected' : ''}>${u}</option>`).join('')}</select>`)}
      <div class="full fx-h"><h4>Itens</h4></div>
      <div class="full"><span class="err" data-err="itens"></span><div id="fxItens">${itens.map((it, n) => linhaItem(n, it)).join('')}</div>
      <div class="acts" style="margin-top:8px"><button type="button" class="btn ghost sm" id="fxAddItem">+ Item</button>${mats.length ? `<select id="fxMat" aria-label="Adicionar material do estoque"><option value="">+ material do estoque…</option>${mats.map(x => `<option value="${esc(x.id)}">${esc(x.nome)}</option>`).join('')}</select>` : ''}<span class="grow"></span><b>Total da nota: <span id="fxTotal">R$ 0,00</span></b></div>
      <p class="sm mut" style="margin-top:6px">Nota avulsa: não baixa o estoque. O NCM e as unidades são os do produto fiscal; o total é a soma dos itens (cada item arredondado em centavos).</p></div>
      ${lbl('Frete', 'freteModo', `<select name="freteModo">${opts(Object.entries(m.modFrete), v.freteModo || '9')}</select>`)}
      ${lbl('Informações adicionais', 'infoAdicional', `<textarea name="infoAdicional" rows="2" maxlength="2000">${esc(v.infoAdicional)}</textarea>`, 1)}`;
  }
  const fm = dialogo((nota ? 'Editar ' : 'Nova ') + TIPO[tipo], corpo, nota ? 'Salvar alterações' : 'Salvar rascunho', async f => {
    const body = coletar(tipo, f); if (nota) body.versao = nota.versao;
    try {
      const r = nota ? await API.put('/api/fiscal/notas/' + nota.id, body) : await API.post('/api/fiscal/notas', body);
      closeModal(); await APP.reload(); render(); toast(nota ? 'Nota atualizada.' : 'Rascunho salvo. Abra a nota para enviá-la ao ID Fiscal.'); if (!nota && r.id) abrirNota(r.id);
    } catch (e) { if (e.erros) e.erros = Object.fromEntries(Object.entries(e.erros).map(([k, m2]) => [k.replace(/^itens\.(\d+)\./, 'i$1_'), m2])); throw e; }
  }, true);
  // preenchimento a partir do cadastro de clientes
  const cli = fm.querySelector('[data-fxcli]'), pre = tipo === 'NFSE' ? 'tomador' : 'dest';
  if (cli) cli.onchange = () => { const c = (APP.S.clientes || []).find(x => x.id === cli.value); if (!c) return; const set = (k, val) => { const el = fm.elements[pre + k]; if (el && val) el.value = val; }; set('Doc', mask('cpfcnpj', dig(c.documento))); set('Nome', c.nome); set('Email', c.email); set('Tel', mask('phone', dig(c.telefone))); if (tipo === 'NFE') { set('Municipio', c.cidade); } if (c.uf && fm.elements.destUf) fm.elements.destUf.value = c.uf; };
  if (tipo === 'NFE') {
    const box = fm.querySelector('#fxItens'); let prox = box.querySelectorAll('.fx-item').length;
    const total = () => { let t = 0; box.querySelectorAll('.fx-item').forEach(r => { const n = r.dataset.n, q = pnum(fm.elements[`i${n}_qtd`].value), p = pnum(fm.elements[`i${n}_preco`].value); if (q > 0 && p > 0) t += Math.round(q * p * 100 + 1e-9); }); fm.querySelector('#fxTotal').textContent = brl(t / 100); };
    fm.querySelector('#fxAddItem').onclick = () => { box.insertAdjacentHTML('beforeend', linhaItem(prox++, {})); total(); };
    const matSel = fm.querySelector('#fxMat'); if (matSel) matSel.onchange = () => { const x = (APP.S.materiais || []).find(y => y.id === matSel.value); if (!x) return; box.insertAdjacentHTML('beforeend', linhaItem(prox, { codigo: x.id, descricao: x.nome.slice(0, 120), unidade: unidadeDe(x.un), preco: x.custo || '' })); prox++; matSel.value = ''; total(); };
    box.addEventListener('click', e => { const b = e.target.closest('[data-rm]'); if (b && box.querySelectorAll('.fx-item').length > 1) { b.closest('.fx-item').remove(); total(); } });
    fm.addEventListener('input', e => { if (e.target.name && /^i\d+_(qtd|preco)$/.test(e.target.name)) total(); }); total();
  }
}
function coletar(tipo, f) {
  const o = { tipo, operacaoId: f.operacaoId.value };
  for (const el of f.elements) { if (!el.name || el.dataset.fxcli !== undefined || /^i\d+_/.test(el.name) || el.name === 'operacaoId') continue; o[el.name] = el.name === 'valor' ? pnum(el.value) : el.value.trim(); }
  if (tipo === 'NFE') {
    o.itens = [...f.querySelectorAll('.fx-item')].map(r => { const n = r.dataset.n, g = k => f.elements[`i${n}_${k}`].value.trim(); return { codigo: g('codigo'), descricao: g('descricao'), ncm: g('ncm'), unidade: g('unidade'), qtd: pnum(g('qtd')), preco: pnum(g('preco')) }; });
    o.itens.forEach(i => { if (i.qtd === '' || Number.isNaN(i.qtd)) i.qtd = null; if (i.preco === '' || Number.isNaN(i.preco)) i.preco = null; });
  } else if (o.valor === '' || Number.isNaN(o.valor)) o.valor = null;
  return o;
}

/* ============================ OPERAÇÕES FISCAIS ============================ */
const NFSE_OPS = { tribISSQN: [['1', 'Operação tributável'], ['4', 'Não incidência']], tpRetISSQN: [['1', 'ISS não retido'], ['2', 'Retido pelo tomador'], ['3', 'Retido pelo intermediário']], opSimpNac: [['1', 'Não optante pelo Simples Nacional'], ['2', 'Optante — MEI'], ['3', 'Optante — ME/EPP']], regApTribSN: [['', '— (só para ME/EPP)'], ['1', 'Tributos federais e municipal pelo Simples Nacional'], ['2', 'Federais pelo Simples; ISSQN fora do Simples'], ['3', 'Tributos federais e municipal fora do Simples']], regEspTrib: [['0', 'Nenhum'], ['1', 'Ato cooperado (cooperativa)'], ['2', 'Estimativa'], ['3', 'Microempresa municipal'], ['4', 'Notário ou registrador'], ['5', 'Profissional autônomo'], ['6', 'Sociedade de profissionais'], ['9', 'Outros']] };
PAGES['operacoes-fiscais'] = async () => header('Operações fiscais', 'Cadastros para emissão de NF-e e NFS-e.') + await operacoes();
async function operacoes() {
  const ops = await API.get('/api/fiscal/operacoes');
  const resumo = o => (o.tipo === 'NFSE' ? `Cód. ${esc(o.params.cTribNac)} · ISS ${o.params.pAliq ? esc(o.params.pAliq) + '%' : 'definido pelo município'} · ${o.params.tpRetISSQN === '1' ? 'não retido' : 'retido'}` : `${esc(o.params.naturezaOperacao)} · CFOP ${esc(o.params.cfopInState)}/${esc(o.params.cfopOutState)}`);
  return `<p class="sm mut" style="margin:14px 0 12px;max-width:760px">A operação fiscal guarda a <b>tributação</b> (códigos, alíquotas, CST/CSOSN, CFOP). Os valores vêm do seu contador — o sistema não sugere nem deduz imposto, e só emite com a operação completa e válida.</p>
  <div class="acts" style="margin-bottom:14px"><button class="btn" data-act="fxOpNova" data-id="NFSE">+ Operação de NFS-e (serviço)</button><button class="btn" data-act="fxOpNova" data-id="NFE">+ Operação de NF-e (material)</button></div>
  ${ops.length ? `<div class="tw"><table><thead><tr><th>Operação</th><th>Tipo</th><th>Resumo</th><th>Situação</th><th></th></tr></thead><tbody>${ops.map(o => `<tr${o.ativo ? '' : ' class="arq"'}><td><b>${esc(o.nome)}</b></td><td>${TIPO[o.tipo]}</td><td class="sm">${resumo(o)}</td><td>${o.ativo ? '<span class="pill c-green">Ativa</span>' : '<span class="pill c-gray">Arquivada</span>'}</td><td class="r"><button class="btn ghost sm" data-act="fxOpEdit" data-id="${o.id}">Editar</button> <button class="btn ghost sm" data-act="${o.ativo ? 'fxOpArq' : 'fxOpRest'}" data-id="${o.id}">${o.ativo ? 'Arquivar' : 'Restaurar'}</button></td></tr>`).join('')}</tbody></table></div>` : '<div class="card empty">Nenhuma operação fiscal ainda. Cadastre uma de NFS-e e/ou uma de NF-e para poder emitir.</div>'}`;
}
function formOperacao(tipo, op) {
  const m = META, p = op ? op.params : {}, t = (p.taxParams || {}), ic = t.icms || {}, pis = t.pis || {}, cof = t.cofins || {}, ib = t.ibsCbs || {};
  const nome = lbl('Nome da operação', 'nome', `<input name="nome" maxlength="80" value="${esc(op ? op.nome : '')}" placeholder="${tipo === 'NFSE' ? 'Ex.: Intermediação imobiliária' : 'Ex.: Venda de material de construção'}">`, 1);
  const E = k => `params.${k}`;
  const inp = (k, l, v, extra) => lbl(l, E(k), `<input name="${E(k)}" value="${esc(v == null ? '' : v)}" autocomplete="off" ${extra || ''}>`);
  const sl = (k, l, ops, v) => lbl(l, E(k), `<select name="${E(k)}">${opts(ops, v)}</select>`);
  let corpo;
  if (tipo === 'NFSE') corpo = nome + inp('cTribNac', 'Código de tributação nacional (6 dígitos)', p.cTribNac, 'inputmode="numeric" maxlength="6"') + inp('cTribMun', 'Código de tributação municipal (se o município exigir)', p.cTribMun, 'maxlength="3"') + inp('cNBS', 'NBS (9 dígitos, se exigida)', p.cNBS, 'inputmode="numeric" maxlength="9"') + sl('tribISSQN', 'Tributação do ISSQN', [['', '— escolha —']].concat(NFSE_OPS.tribISSQN), p.tribISSQN) + sl('tpRetISSQN', 'Retenção do ISS', [['', '— escolha —']].concat(NFSE_OPS.tpRetISSQN), p.tpRetISSQN) + inp('pAliq', 'Alíquota do ISS em % (vazio = o município define)', p.pAliq == null ? '' : toStr(p.pAliq), 'inputmode="decimal"') + sl('opSimpNac', 'Situação no Simples Nacional', [['', '— escolha —']].concat(NFSE_OPS.opSimpNac), p.opSimpNac) + sl('regApTribSN', 'Regime de apuração do Simples (ME/EPP)', NFSE_OPS.regApTribSN, p.regApTribSN || '') + sl('regEspTrib', 'Regime especial de tributação', NFSE_OPS.regEspTrib, p.regEspTrib || '0');
  else corpo = nome + inp('naturezaOperacao', 'Natureza da operação', p.naturezaOperacao, 'maxlength="60" placeholder="Ex.: Venda de mercadoria"') + inp('cfopInState', 'CFOP — destinatário no mesmo estado (5xxx)', p.cfopInState, 'inputmode="numeric" maxlength="4"') + inp('cfopOutState', 'CFOP — destinatário em outro estado (6xxx)', p.cfopOutState, 'inputmode="numeric" maxlength="4"')
    + `<div class="full fx-h"><h4>ICMS</h4></div>` + sl('icmsKind', 'Tipo', [['', '— escolha —'], ['CST', 'CST (regime normal)'], ['CSOSN', 'CSOSN (Simples Nacional)']], ic.kind) + lbl('CST / CSOSN', E('icmsCst'), `<select name="${E('icmsCst')}"><option value="">— escolha —</option>${[['CST', m.icmsCst], ['CSOSN', m.icmsCsosn]].map(([g, l]) => `<optgroup label="${g}">${l.map(c => `<option value="${g}:${c}" ${(ic.kind === g && String(ic.kind === 'CST' ? ic.cst : ic.csosn) === c) ? 'selected' : ''}>${c}</option>`).join('')}</optgroup>`).join('')}</select>`) + inp('icmsOrigin', 'Origem da mercadoria (0 a 8)', ic.origin, 'maxlength="1" inputmode="numeric"') + inp('icmsRate', 'Alíquota do ICMS % (CST 00 e 20)', ic.rate == null ? '' : toStr(ic.rate), 'inputmode="decimal"') + inp('icmsReducao', 'Redução da base % (CST 20)', ic.baseReductionPercent == null ? '' : toStr(ic.baseReductionPercent), 'inputmode="decimal"')
    + `<div class="full fx-h"><h4>PIS e COFINS</h4></div>` + lbl('PIS', E('pis'), `<span class="fx-duo"><select name="pisCst"><option value="">CST…</option>${m.pisCofinsCst.map(c => `<option ${c === pis.cst ? 'selected' : ''}>${c}</option>`).join('')}</select><input name="pisRate" placeholder="alíquota %" inputmode="decimal" value="${esc(pis.rate == null ? '' : toStr(pis.rate))}"></span>`) + lbl('COFINS', E('cofins'), `<span class="fx-duo"><select name="cofinsCst"><option value="">CST…</option>${m.pisCofinsCst.map(c => `<option ${c === cof.cst ? 'selected' : ''}>${c}</option>`).join('')}</select><input name="cofinsRate" placeholder="alíquota %" inputmode="decimal" value="${esc(cof.rate == null ? '' : toStr(cof.rate))}"></span>`)
    + `<div class="full fx-h"><h4>IBS e CBS (reforma tributária)</h4></div>` + sl('ibsCbsCst', 'CST do IBS/CBS', [['', '— escolha —']].concat(m.ibsCbsCst.map(c => [c, c])), ib.cst) + inp('ibsCbsClass', 'Classificação tributária — cClassTrib (6 dígitos)', ib.cClassTrib, 'inputmode="numeric" maxlength="6"') + lbl('Alíquotas IBS UF · IBS município · CBS (%) — as três juntas', E('ibsCbsRates'), `<span class="fx-trio"><input name="pIbsUf" placeholder="IBS UF" inputmode="decimal" value="${esc(ib.pIbsUf == null ? '' : toStr(ib.pIbsUf))}"><input name="pIbsMun" placeholder="IBS mun." inputmode="decimal" value="${esc(ib.pIbsMun == null ? '' : toStr(ib.pIbsMun))}"><input name="pCbs" placeholder="CBS" inputmode="decimal" value="${esc(ib.pCbs == null ? '' : toStr(ib.pCbs))}"></span>`, 1);
  dialogo((op ? 'Editar' : 'Nova') + ' operação de ' + TIPO[tipo], `<p class="full sm mut">Preencha com os dados definidos pelo seu contador. O sistema não sugere imposto.</p>` + corpo, op ? 'Salvar' : 'Criar operação', async f => {
    const params = {}; const g = k => f.elements[E(k)];
    if (tipo === 'NFSE') for (const k of ['cTribNac', 'cTribMun', 'cNBS', 'tribISSQN', 'tpRetISSQN', 'pAliq', 'opSimpNac', 'regApTribSN', 'regEspTrib']) params[k] = k === 'pAliq' ? pnum(g(k).value) : g(k).value.trim();
    else {
      Object.assign(params, { naturezaOperacao: g('naturezaOperacao').value, cfopInState: g('cfopInState').value, cfopOutState: g('cfopOutState').value });
      const [kind, cod] = (g('icmsCst').value || ':').split(':'), kindSel = g('icmsKind').value;
      const icms = { kind: kindSel, origin: g('icmsOrigin').value.trim() }; if (kindSel === 'CSOSN') icms.csosn = kind === 'CSOSN' ? cod : ''; else { icms.cst = kind === 'CST' ? cod : ''; icms.rate = pnum(g('icmsRate').value); icms.baseReductionPercent = pnum(g('icmsReducao').value); }
      const pc = k => ({ cst: f.elements[k + 'Cst'].value, rate: pnum(f.elements[k + 'Rate'].value) });
      params.taxParams = { icms, pis: pc('pis'), cofins: pc('cofins'), ibsCbs: { cst: g('ibsCbsCst').value, cClassTrib: g('ibsCbsClass').value.trim(), pIbsUf: pnum(f.elements.pIbsUf.value), pIbsMun: pnum(f.elements.pIbsMun.value), pCbs: pnum(f.elements.pCbs.value) } };
    }
    const body = { nome: f.elements.nome.value, tipo, params }; if (op) body.versao = op.versao;
    if (op) await API.put('/api/fiscal/operacoes/' + op.id, body); else await API.post('/api/fiscal/operacoes', body);
    closeModal(); await APP.reload(); render(); toast('Operação fiscal salva.');
  }, true);
}
ACT.fxOpNova = tipo => meta().then(() => formOperacao(tipo, null));
ACT.fxOpEdit = async id => { await meta(); const o = (await API.get('/api/fiscal/operacoes').catch(falha) || []).find(x => x.id === id); if (o) formOperacao(o.tipo, o); };
ACT.fxOpArq = id => confirmBox('Arquivar esta operação? As notas já emitidas não mudam; ela só deixa de aparecer para novas notas.', async () => { try { await API.post(`/api/fiscal/operacoes/${id}/arquivar`); render(); toast('Operação arquivada.'); } catch (e) { falha(e); } }, 'Arquivar', false);
ACT.fxOpRest = async id => { try { await API.post(`/api/fiscal/operacoes/${id}/restaurar`); render(); toast('Operação restaurada.'); } catch (e) { falha(e); } };

/* ============================ CONFIGURAÇÃO ============================ */
async function configuracao() {
  const c = await API.get('/api/fiscal/config'), m = META, e = c.emitente || {};
  const inp = (k, l, v, extra, full) => lbl(l, 'emitente.' + k, `<input name="emitente.${k}" value="${esc(v == null ? '' : v)}" autocomplete="off" ${extra || ''}>`, full);
  const passo = (ok, t, d) => `<li class="${ok ? 'ok' : ''}"><b>${ok ? '✔' : '○'} ${t}</b><br><span class="sm mut">${d}</span></li>`;
  return `<div class="fx-cfg">
  <ol class="fx-passos">${passo(c.chaveConfigurada && c.chaveLegivel, '1. Conexão com o ID Fiscal', 'Endereço e chave de API fornecidos pelo operador do ID Fiscal.')}${passo(!!c.emitente.documento, '2. Dados do emitente', 'A empresa que emite as notas (CNPJ, endereço, regime tributário).')}${passo(c.provisionado, '3. Cadastro no ID Fiscal', 'Envia o emitente e o certificado digital A1 ao ID Fiscal.')}${passo(c.pronto, '4. Pronto para emitir', c.pronto ? 'Em ' + (c.ambiente === 'PRODUCAO' ? 'produção' : 'homologação') + '.' : esc(c.pendencias[0] || ''))}</ol>
  <form class="form" id="cfgFiscal" novalidate>
    <div class="card fx-card"><h3>Conexão com o ID Fiscal</h3><div class="form">
      ${lbl('Endereço do ID Fiscal', 'url', `<input name="url" value="${esc(c.url || '')}" placeholder="https://idfiscal.suaempresa.com.br" autocomplete="off">`, 1)}
      ${lbl(`Chave de API ${c.chaveConfigurada ? `<span class="sm mut">(guardada cifrada: ${esc(c.chaveFinal || 'ilegível — digite de novo')}; deixe vazio para manter)</span>` : ''}`, 'apiKey', `<input name="apiKey" type="password" autocomplete="new-password" placeholder="${c.chaveConfigurada ? 'manter a chave atual' : 'cole a chave de API'}">`, 1)}</div></div>
    <div class="card fx-card"><h3>Emitente (a sua empresa)</h3><div class="form">
      ${inp('documento', 'CNPJ', mask('cpfcnpj', e.documento), 'inputmode="numeric" maxlength="18"')}${inp('razao', 'Razão social', e.razao, 'maxlength="60"')}${inp('fantasia', 'Nome fantasia', e.fantasia, 'maxlength="60"')}
      ${inp('ie', 'Inscrição estadual (ou ISENTO)', e.ie, 'maxlength="20"')}${inp('im', 'Inscrição municipal', e.im, 'maxlength="15"')}
      ${lbl('Regime tributário', 'emitente.regime', `<select name="emitente.regime"><option value="">— escolha —</option>${Object.entries(m.regimes).map(([k, l]) => `<option value="${k}" ${k === e.regime ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`)}
      ${inp('cep', 'CEP', mask('cep', e.cep), 'inputmode="numeric" maxlength="9"')}${inp('logradouro', 'Logradouro', e.logradouro, 'maxlength="60"')}${inp('numero', 'Número', e.numero, 'maxlength="60"')}${inp('complemento', 'Complemento', e.complemento, 'maxlength="60"')}${inp('bairro', 'Bairro', e.bairro, 'maxlength="60"')}${inp('municipio', 'Município', e.municipio, 'maxlength="60"')}${inp('ibge', 'Código IBGE do município (7 dígitos)', e.ibge, 'inputmode="numeric" maxlength="7"')}
      ${lbl('UF', 'emitente.uf', `<select name="emitente.uf"><option value="">—</option>${m.ufs.map(u => `<option ${u === e.uf ? 'selected' : ''}>${u}</option>`).join('')}</select>`)}${inp('telefone', 'Telefone', mask('phone', e.telefone), 'inputmode="tel"')}${inp('email', 'E-mail', e.email, 'type="email"')}</div></div>
    <div class="acts"><button type="button" class="btn" data-act="fxCfgSalvar">Salvar configuração</button><button type="button" class="btn ghost" data-act="fxCfgTestar" ${c.chaveLegivel ? '' : 'disabled'}>Testar conexão</button></div>
  </form>
  <div class="card fx-card"><h3>Cadastro no ID Fiscal e certificado digital</h3>
    <p class="sm mut">Envia o emitente ao ID Fiscal${c.provisionado ? ' (já cadastrado em ' + hora(c.provisionadoEm) + '; reenviar atualiza)' : ''}. O certificado A1 (.pfx/.p12) é enviado ao ID Fiscal para emissão. Para consultar notas recebidas, use a aba <b>Certificado A1</b>${c.certEnviadoEm ? ` — último envio em ${hora(c.certEnviadoEm)}` : ''}.</p>
    <form class="form" id="provFiscal" novalidate>
      <label class="full">Certificado A1 (.pfx ou .p12)<input type="file" name="certArq" accept=".pfx,.p12,application/x-pkcs12"><span class="err" data-err="certificado"></span></label>
      ${lbl('Senha do certificado', 'senha', `<input name="senha" type="password" autocomplete="new-password">`)}
      ${lbl('Próximo número da NF-e (só se já emitiu antes, série 1)', 'proximaNfe', `<input name="proximaNfe" inputmode="numeric" placeholder="deixe vazio se nunca emitiu">`)}
      ${lbl('Próximo número da NFS-e (só se já emitiu antes)', 'proximaNfse', `<input name="proximaNfse" inputmode="numeric" placeholder="deixe vazio se nunca emitiu">`)}
    </form><div class="acts"><button class="btn" data-act="fxProv" ${c.emitente.documento && c.chaveLegivel ? '' : 'disabled title="Salve a conexão e o emitente antes"'}>Cadastrar emitente no ID Fiscal</button></div>
    <p class="sm mut" style="margin-top:8px">A numeração só avança: informar um número menor que o já usado não tem efeito. Se o CNPJ já emitiu notas por outro sistema, informe aqui o próximo número para não repetir numeração.</p></div>
  <div class="card fx-card"><h3>Ambiente</h3><p>Ambiente atual: ${ambPill(c.ambiente)}</p>
    <p class="sm mut">Homologação é teste, sem valor fiscal. A passagem para produção depende também do ID Fiscal (que pode exigir homologação validada) e exige confirmação aqui.</p>
    <div class="acts">${c.ambiente === 'PRODUCAO' ? '<button class="btn ghost" data-act="fxAmb" data-id="HOMOLOGACAO">Voltar para homologação</button>' : '<button class="btn red" data-act="fxAmb" data-id="PRODUCAO" ' + (c.provisionado ? '' : 'disabled title="Cadastre o emitente no ID Fiscal antes"') + '>Mudar para PRODUÇÃO…</button>'}</div></div></div>`;
}
const lerFiscalForm = () => { const f = $('#cfgFiscal'), emit = {}; for (const el of f.elements) { if (el.name && el.name.startsWith('emitente.')) emit[el.name.slice(9)] = el.value.trim(); } return { url: f.url.value.trim(), apiKey: f.apiKey.value.trim() || undefined, emitente: emit }; };
const comErros = async (f, fn, ok) => { try { const r = await fn(); if (ok) toast(typeof ok === 'function' ? ok(r) : ok); return r; } catch (e) { if (e.erros && Object.keys(e.erros).length) { mostrarErros(f, e.erros); toast('Corrija os campos destacados.', 'erro'); } else falha(e); } };
Object.assign(ACT, {
  fxCfgSalvar: async () => { const f = $('#cfgFiscal'), atual = await API.get('/api/fiscal/config'); const r = await comErros(f, () => API.put('/api/fiscal/config', Object.assign(lerFiscalForm(), { versao: atual.versao })), 'Configuração salva.'); if (r) { META = null; render(); } },
  fxCfgTestar: async () => { try { const r = await API.post('/api/fiscal/config/testar'); modal('Conexão com o ID Fiscal', `<p>✔ ${esc(r.mensagem)}</p><p class="sm mut">${r.empresas} empresa(s) visível(is) para esta chave. Emitente ${r.emitenteCadastrado ? '<b>já cadastrado</b>' : '<b>ainda não cadastrado</b>'} no ID Fiscal.</p>`, '<button class="btn" data-close>Ok</button>'); } catch (e) { falha(e); } },
  fxProv: async () => {
    const f = $('#provFiscal'), arq = f.certArq.files[0]; const corpo = { senha: f.senha.value, proximaNfe: f.proximaNfe.value.trim(), proximaNfse: f.proximaNfse.value.trim() };
    if (arq) { if (arq.size > 250000) return toast('Arquivo grande demais para um certificado A1.', 'erro'); corpo.certificado = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1] || ''); r.onerror = rej; r.readAsDataURL(arq); }); }
    const r = await comErros(f, () => API.post('/api/fiscal/config/provisionar', corpo), arq ? 'Emitente cadastrado e certificado enviado ao ID Fiscal.' : 'Emitente cadastrado no ID Fiscal.'); if (r) { META = null; render(); }
  },
  fxAmb: id => {
    if (id === 'HOMOLOGACAO') return confirmBox('Voltar para o ambiente de homologação (teste)?', async () => { try { await API.post('/api/fiscal/config/ambiente', { ambiente: id }); META = null; render(); toast('Ambiente: homologação.'); } catch (e) { falha(e); } }, 'Voltar', false);
    modal('Mudar para PRODUÇÃO', `<p>Notas emitidas em produção têm <b>valor fiscal</b>. Antes, confirme que testou a emissão em homologação com o seu contador.</p><form class="form" id="frm" novalidate><label class="full">Digite <b>PRODUCAO</b> para confirmar<input name="confirmacao" autocomplete="off"><span class="err" data-err="confirmacao"></span></label></form>`, `<button class="btn ghost" data-close>Voltar</button><button class="btn red" id="ambOk">Mudar para produção</button>`);
    $('#ambOk').onclick = async () => { try { await API.post('/api/fiscal/config/ambiente', { ambiente: id, confirmacao: $('#frm').confirmacao.value.trim() }); closeModal(); META = null; render(); toast('Ambiente: PRODUÇÃO.'); } catch (e) { if (e.erros && e.erros.confirmacao) mostrarErros($('#frm'), e.erros); else falha(e); } };
  },
});
})();
