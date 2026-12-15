/* Orçamentos de materiais: escolhe-se primeiro os MATERIAIS, depois os FORNECEDORES, e então se lançam os preços e o frete de cada um.
   A tela mostra ao vivo quem compensa mais; o PDF sai do servidor. A conta é a de public/js/orcamento-calc.js (a mesma do servidor). */
(function () {
'use strict';
const { $, esc, brl, dt, can, header, toast, modal, closeModal, confirmBox, falha } = APP;
const state = APP.state, PAGES = APP.pages, ACT = APP.ACT, render = () => APP.render();
const C = ORC_CALC, cents = v => Math.round(v * 100), reais = c => c / 100;
const brlC = c => brl(c / 100);
const qtdFmt = n => (+n || 0).toLocaleString('pt-BR', { maximumFractionDigits: 3 });
/** número digitado: vírgula é decimal (ponto é milhar); sem vírgula o ponto é decimal. '' = vazio. */
const pnum = v => { let s = String(v == null ? '' : v).trim().replace(/\s|R\$/g, ''); if (!s) return ''; if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.'); const n = Number(s); return isFinite(n) ? n : NaN; };
const numIn = v => (v === '' || v == null ? '' : String(v).replace('.', ','));
const hora = iso => (iso ? new Date(iso).toLocaleDateString('pt-BR') : '—');

let OPC = null, ED = null;   // opções (materiais, fornecedores, obras) e o orçamento em edição (só na memória até salvar)
const opcoes = async () => { if (!OPC) OPC = await API.get('/api/orcamentos/opcoes'); return OPC; };
const novoED = () => ({ id: null, versao: 0, status: 'Em cotação', numero: null, titulo: '', obraId: '', validade: '', obs: '', itens: [], forns: [], passo: 1, sujo: false, erros: {} });
const doServidor = o => ({ id: o.id, versao: o.versao, status: o.status, numero: o.numero, titulo: o.titulo, obraId: o.obraId || '', validade: o.validade || '', obs: o.obs || '', passo: 3, sujo: false, erros: {},
  itens: o.itens.map(i => ({ matId: i.matId, nome: i.nome, un: i.unidade, qtd: numIn(i.qtd) })),
  forns: o.fornecedores.map(f => ({ fornId: f.fornId, nome: f.nome, frete: f.freteC == null ? '' : numIn(reais(f.freteC).toFixed(2)), prazoDias: f.prazoDias == null ? '' : String(f.prazoDias), condicao: f.condicao || '', obs: f.obs || '',
    precos: Object.fromEntries(o.itens.filter(i => f.precos[i.id] != null).map(i => [i.matId, numIn((f.precos[i.id] / 100).toFixed(2))])) })) });

/** Entrada do cálculo a partir do que está na tela (valores vazios/inválidos = "não cotou"/"não informado"). */
function paraCalculo() {
  const itens = ED.itens.map(i => ({ id: i.matId, qtd: pnum(i.qtd) > 0 ? pnum(i.qtd) : 0 }));
  const fornecedores = ED.forns.map(f => { const fr = pnum(f.frete), pz = pnum(f.prazoDias); const precos = {}; for (const i of ED.itens) { const p = pnum(f.precos[i.matId]); if (typeof p === 'number' && p > 0) precos[i.matId] = cents(p); } return { id: f.fornId, nome: f.nome, freteC: typeof fr === 'number' ? cents(fr) : null, prazoDias: typeof pz === 'number' ? pz : null, precos }; });
  return { itens, fornecedores };
}

/* ============================ LISTA ============================ */
PAGES.orcamentos = async () => {
  if (ED) return editor();
  const st = APP.listState('orc'), f = st.filtros;
  const r = await API.get('/api/orcamentos', Object.assign({ pagina: st.pagina, tamanho: 25 }, f)), paginas = Math.max(1, Math.ceil(r.total / r.tamanho));
  return `${header('Orçamentos de materiais', 'Escolha os materiais, depois os fornecedores, lance preços e frete e veja quem compensa mais. O PDF sai pronto para enviar.')}
  <div class="acts" style="margin-bottom:14px">${can('orcamentos:criar') ? '<button class="btn" data-act="orcNovo">+ Novo orçamento</button>' : ''}</div>
  <div class="filters"><input data-lsf="orc:busca" placeholder="Buscar por título, obra ou nº…" value="${esc(f.busca || '')}" style="min-width:240px" aria-label="Buscar orçamentos"><select data-lsf="orc:status" aria-label="Situação"><option value="">Situação: todas</option><option ${f.status === 'Em cotação' ? 'selected' : ''}>Em cotação</option><option ${f.status === 'Fechado' ? 'selected' : ''}>Fechado</option></select></div>
  ${r.itens.length ? `<div class="tw"><table><thead><tr><th>Nº</th><th>Orçamento</th><th>Materiais</th><th>Fornecedores</th><th>Compensa mais</th><th>Situação</th><th>Atualizado</th><th></th></tr></thead><tbody>${r.itens.map(o => `<tr class="oc-row" data-act="orcAbrir" data-id="${o.id}" role="button" tabindex="0">
    <td><b>${String(o.numero).padStart(4, '0')}</b></td><td><b>${esc(o.titulo)}</b>${o.obraNome ? `<br><span class="sm mut">${esc(o.obraNome)}</span>` : ''}</td><td>${o.nItens}</td><td>${o.nFornecedores}</td>
    <td>${o.melhor ? `<b>${esc(o.melhor.nome)}</b><br><span class="sm">${brl(o.melhor.total)}</span>${o.combinacao ? `<br><span class="sm oc-ouro">dividindo a compra: ${brl(o.combinacao.total)} (−${brl(o.combinacao.economia)})</span>` : ''}` : '<span class="sm mut">aguardando preços e frete</span>'}</td>
    <td><span class="pill c-${o.status === 'Fechado' ? 'green' : 'blue'}">${esc(o.status)}</span></td><td class="sm">${hora(o.atualizadoEm)}</td>
    <td class="r"><a class="btn ghost sm" href="/api/orcamentos/${o.id}/pdf" target="_blank" rel="noopener" data-act="noop">PDF</a></td></tr>`).join('')}</tbody></table></div>
  <div class="pager"><span class="sm mut">${r.total} orçamento(s)</span><div class="acts"><button class="btn ghost sm" ${st.pagina <= 1 ? 'disabled' : ''} data-ls="pag:orc:${st.pagina - 1}">‹ Anterior</button><span class="sm">Página ${st.pagina} de ${paginas}</span><button class="btn ghost sm" ${st.pagina >= paginas ? 'disabled' : ''} data-ls="pag:orc:${st.pagina + 1}">Próxima ›</button></div></div>`
  : `<div class="card empty">${f.busca || f.status ? 'Nenhum orçamento com estes filtros.' : 'Nenhum orçamento ainda. Clique em “Novo orçamento” para começar pelos materiais.'}</div>`}`;
};
ACT.noop = () => {};
ACT.orcNovo = async () => { try { await opcoes(); } catch (e) { return falha(e); } ED = novoED(); render(); };
ACT.orcAbrir = async id => { try { await opcoes(); ED = doServidor(await API.get('/api/orcamentos/' + id)); render(); } catch (e) { falha(e); } };
const sair = () => { ED = null; render(); };
ACT.orcVoltar = () => { if (ED && ED.sujo) return confirmBox('Há alterações que ainda não foram salvas. Sair mesmo assim?', sair, 'Sair sem salvar'); sair(); };
window.addEventListener('hashchange', () => { if (!/^#\/orcamentos/.test(location.hash)) ED = null; });

/* ============================ EDITOR ============================ */
const PASSOS = [[1, 'Materiais'], [2, 'Fornecedores'], [3, 'Preços e comparação']];
const bloqueado = () => ED.status === 'Fechado' || !can(ED.id ? 'orcamentos:editar' : 'orcamentos:criar');

function editor() {
  const ro = bloqueado();
  const passos = `<ol class="oc-passos">${PASSOS.map(([n, t]) => `<li><button class="oc-passo ${ED.passo === n ? 'on' : ''} ${ED.passo > n ? 'feito' : ''}" data-act="orcPasso" data-id="${n}"><span>${n}</span>${t}</button></li>`).join('')}</ol>`;
  const titulo = ED.id ? `Orçamento nº ${String(ED.numero).padStart(4, '0')}` : 'Novo orçamento';
  const msgs = Object.values(ED.erros || {});
  return `${header(esc(titulo), ro && ED.status === 'Fechado' ? 'Orçamento <b>fechado</b>: só leitura. Reabra para alterar.' : 'Preencha os passos. Nada é enviado a ninguém: o orçamento é o seu comparativo interno e o PDF.', `<button class="btn ghost" data-act="orcVoltar">← Voltar à lista</button>`)}
  ${passos}${msgs.length ? `<div class="err-box" role="alert"><b>Corrija antes de salvar:</b><ul>${msgs.slice(0, 8).map(m => `<li>${esc(m)}</li>`).join('')}</ul></div>` : ''}
  <div id="ocPasso">${ED.passo === 1 ? passo1() : ED.passo === 2 ? passo2() : passo3()}</div>
  <div class="oc-barra">${barra()}</div>`;
}
const barra = () => {
  const ro = bloqueado(), p = ED.passo, b = [];
  if (p > 1) b.push('<button class="btn ghost" data-act="orcPasso" data-id="' + (p - 1) + '">‹ Passo anterior</button>');
  b.push('<span class="grow"></span>');
  if (ED.id) b.push(`<a class="btn ghost" href="/api/orcamentos/${ED.id}/pdf" target="_blank" rel="noopener">Ver PDF</a><a class="btn ghost" href="/api/orcamentos/${ED.id}/pdf?baixar=1">Baixar PDF</a>`);
  if (!ro) b.push('<button class="btn ghost" data-act="orcSalvar">Salvar</button>');
  if (p < 3) b.push('<button class="btn" data-act="orcPasso" data-id="' + (p + 1) + '">Continuar ›</button>');
  else if (!ro) b.push('<button class="btn" data-act="orcSalvarPdf">Salvar e gerar PDF</button>' + (ED.id && can('orcamentos:editar') ? '<button class="btn ghost" data-act="orcFechar">Fechar orçamento</button>' : ''));
  if (ED.status === 'Fechado' && can('orcamentos:editar')) b.push('<button class="btn" data-act="orcReabrir">Reabrir para editar</button>');
  return b.join('');
};

function seletor(tipo, nome) {
  return `<div class="oc-busca">
    <button type="button" class="oc-abrir" aria-expanded="false" aria-controls="ocMenu${tipo}">Selecionar ${nome}</button>
    <div class="oc-menu" id="ocMenu${tipo}" hidden>
      <input id="ocBusca${tipo}" placeholder="Buscar ${nome}…" autocomplete="off" aria-label="Buscar ${nome}">
      <div id="ocRes${tipo}" class="oc-res"></div>
    </div>
  </div>`;
}
function fecharLista() {
  const btn = $('.oc-abrir[aria-expanded="true"]');
  if (!btn) return;
  btn.setAttribute('aria-expanded', 'false');
  btn.nextElementSibling.hidden = true;
}
document.addEventListener('click', e => {
  const btn = e.target.closest('.oc-abrir');
  if (!btn) {
    if (!e.target.closest('.oc-busca')) fecharLista();
    return;
  }
  const menu = btn.nextElementSibling;
  if (!menu.hidden) return fecharLista();
  btn.setAttribute('aria-expanded', 'true');
  menu.hidden = false;
  const campo = menu.querySelector('input');
  campo.value = '';
  listarOpcoes(campo);
  menu.scrollIntoView({block:'nearest'});
  if (matchMedia('(pointer:fine)').matches) campo.focus();
});
document.addEventListener('focusin', e => {
  if (!e.target.closest('.oc-busca')) fecharLista();
});
document.addEventListener('keydown', e => {
  const grupo = e.target.closest('.oc-busca');
  if (!grupo || grupo.querySelector('.oc-menu').hidden) return;
  const btn = grupo.querySelector('.oc-abrir');
  if (e.key === 'Escape') {
    fecharLista();
    btn.focus();
  } else if (['ArrowDown', 'ArrowUp'].includes(e.key)) {
    e.preventDefault();
    const campos = [...grupo.querySelectorAll('input, .oc-res button')];
    const i = campos.indexOf(e.target) + (e.key === 'ArrowDown' ? 1 : -1);
    campos[Math.max(0, Math.min(i, campos.length - 1))].focus();
  } else if (e.key === 'Enter' && e.target.matches('input') && !e.isComposing) {
    e.preventDefault();
    grupo.querySelector('.oc-res button')?.click();
  }
});

/* ---- passo 1: materiais ---- */
function passo1() {
  const ro = bloqueado(), o = OPC;
  const obras = `<option value="">— sem obra —</option>${o.obras.map(x => `<option value="${esc(x.id)}" ${x.id === ED.obraId ? 'selected' : ''}>${esc(x.nome)}</option>`).join('')}`;
  return `<div class="card oc-card"><h3>1. Escolha os materiais</h3>
    <div class="form"><label class="full">Título do orçamento<input data-oc="titulo" maxlength="120" value="${esc(ED.titulo)}" placeholder="Ex.: Material da fundação — Torre A" ${ro ? 'disabled' : ''}></label>
    <label>Obra (opcional)<select data-oc="obraId" ${ro ? 'disabled' : ''}>${obras}</select></label><label>Propostas válidas até (opcional)<input type="date" data-oc="validade" value="${esc(ED.validade)}" ${ro ? 'disabled' : ''}></label></div>
    ${ro ? '' : seletor('Mat', 'material')}
    <div id="ocItens">${tabelaItens()}</div>
    <div class="form" style="margin-top:14px"><label class="full">Observações do orçamento (aparecem no PDF)<textarea data-oc="obs" rows="2" maxlength="1000" ${ro ? 'disabled' : ''}>${esc(ED.obs)}</textarea></label></div></div>`;
}
function tabelaItens() {
  if (!ED.itens.length) return '<div class="oc-vazio">Nenhum material ainda. Abra a lista acima para adicionar.</div>';
  const ro = bloqueado(), ref = Object.fromEntries(OPC.materiais.map(m => [m.id, m]));
  return `<div class="tw"><table class="oc-tab"><thead><tr><th>Material</th><th class="r">Quantidade</th><th>Un.</th><th class="r">Custo médio (ref.)</th><th class="r">Em estoque</th><th></th></tr></thead><tbody>${ED.itens.map((i, n) => { const m = ref[i.matId]; return `<tr><td><b>${esc(i.nome)}</b></td><td class="r"><input class="oc-n" data-oi="${n}" data-ek="itens.${n}.qtd" inputmode="decimal" value="${esc(i.qtd)}" ${ro ? 'disabled' : ''} aria-label="Quantidade de ${esc(i.nome)}"></td><td>${esc(i.un)}</td><td class="r sm mut">${m && m.custoMedio ? brl(m.custoMedio) : '—'}</td><td class="r sm mut">${m ? qtdFmt(m.estoque) : '—'}</td><td class="r">${ro ? '' : `<button class="btn ghost sm" data-act="orcRemItem" data-id="${n}" aria-label="Remover ${esc(i.nome)}">✕</button>`}</td></tr>`; }).join('')}</tbody></table></div>`;
}

/* ---- passo 2: fornecedores ---- */
function passo2() {
  const ro = bloqueado();
  return `<div class="card oc-card"><h3>2. Escolha os fornecedores</h3>
    <p class="sm mut">Até ${OPC.maxFornecedores} fornecedores. O <b>frete</b> é o valor total que cada um cobra para entregar este orçamento inteiro (0 = frete grátis; vazio = ainda não informado).</p>
    ${ro ? '' : seletor('Forn', 'fornecedor')}
    <div id="ocForns">${listaForns()}</div></div>`;
}
function listaForns() {
  if (!ED.forns.length) return '<div class="oc-vazio">Nenhum fornecedor ainda. Abra a lista acima para adicionar.</div>';
  const ro = bloqueado();
  return `<div class="oc-forns">${ED.forns.map((f, n) => `<div class="oc-forn"><div class="oc-forn-h"><b>${esc(f.nome)}</b>${ro ? '' : `<button class="btn ghost sm" data-act="orcRemForn" data-id="${n}" aria-label="Remover ${esc(f.nome)}">✕</button>`}</div>
    <div class="form"><label>Frete (R$)<input data-of="${n}" data-f="frete" data-ek="fornecedores.${n}.frete" inputmode="decimal" placeholder="0,00 = grátis" value="${esc(f.frete)}" ${ro ? 'disabled' : ''}></label>
    <label>Prazo de entrega (dias)<input data-of="${n}" data-f="prazoDias" data-ek="fornecedores.${n}.prazoDias" inputmode="numeric" value="${esc(f.prazoDias)}" ${ro ? 'disabled' : ''}></label>
    <label class="full">Condição de pagamento<input data-of="${n}" data-f="condicao" maxlength="120" placeholder="Ex.: 28 dias no boleto" value="${esc(f.condicao)}" ${ro ? 'disabled' : ''}></label>
    <label class="full">Observação<input data-of="${n}" data-f="obs" maxlength="300" value="${esc(f.obs)}" ${ro ? 'disabled' : ''}></label></div></div>`).join('')}</div>`;
}

/* ---- passo 3: preços e comparação ---- */
function passo3() {
  if (!ED.itens.length || !ED.forns.length) return `<div class="card oc-card"><h3>3. Preços e comparação</h3><div class="oc-vazio">Escolha ao menos um material (passo 1) e um fornecedor (passo 2) para lançar os preços.</div></div>`;
  const ro = bloqueado();
  return `<div class="card oc-card"><h3>3. Lance o preço unitário de cada fornecedor</h3>
    <p class="sm mut">Deixe em branco o que o fornecedor <b>não cotou</b> (não é o mesmo que zero). Em dourado: o menor preço unitário de cada material.</p>
    <div class="tw"><table class="oc-tab oc-mat"><thead><tr><th>Material</th><th class="r">Qtd</th>${ED.forns.map(f => `<th class="r oc-th-f">${esc(f.nome)}</th>`).join('')}</tr></thead><tbody>${ED.itens.map((i, r) => `<tr data-r="${r}"><td><b>${esc(i.nome)}</b><br><span class="sm mut">${esc(i.un)}</span></td><td class="r">${esc(i.qtd || '—')}</td>${ED.forns.map((f, n) => `<td class="r"><input class="oc-n" data-op="${n}:${r}" data-ek="fornecedores.${n}.precos.${i.matId}" inputmode="decimal" placeholder="R$" value="${esc(f.precos[i.matId] || '')}" ${ro ? 'disabled' : ''} aria-label="Preço de ${esc(i.nome)} em ${esc(f.nome)}"></td>`).join('')}</tr>`).join('')}</tbody></table></div></div>
    <div id="ocComp">${comparacao()}</div>`;
}
function comparacao() {
  const c = C.comparar(paraCalculo()), f = id => c.fornecedores.find(x => x.id === id), un = c.melhorUnico, cb = c.combinacao;
  const melhorCb = cb && !cb.mesmoQueUnico && cb.economiaVsUnicoC > 0;
  const recom = un ? `<div class="oc-rec"><span class="oc-rec-t">COMPENSA MAIS</span><b>${esc(un.nome)} — ${brlC(un.totalC)}</b> <span class="mut">(frete incluso)</span>${un.economiaC ? `<div class="sm mut">${brlC(un.economiaC)} mais barato que o fornecedor mais caro entre os completos.</div>` : ''}${melhorCb ? `<div class="sm oc-ouro"><b>Dividindo a compra</b> (cada material de quem cobra menos, ${cb.usados.length} fretes): ${brlC(cb.totalC)} — economiza ${brlC(cb.economiaVsUnicoC)}, mas exige ${cb.usados.length} pedidos.</div>` : '<div class="sm mut">Nenhuma divisão da compra sai mais barata que este fornecedor único.</div>'}</div>`
    : `<div class="oc-rec vazio"><b>Ainda não há fornecedor com todos os preços e o frete informados.</b>${cb ? `<div class="sm mut">Com o que já foi cotado, a melhor combinação sai por ${brlC(cb.totalC)}.</div>` : ''}</div>`;
  const linhas = c.fornecedores.slice().sort((a, b) => (a.posicao || 99) - (b.posicao || 99)).map(x => `<tr class="${x.posicao === 1 ? 'oc-top' : ''}"><td>${x.posicao ? `<b>${x.posicao}º</b>` : '—'}</td><td><b>${esc(x.nome)}</b></td><td class="r">${x.cotados ? brlC(x.subtotalC) + (x.faltam ? '*' : '') : '—'}</td><td class="r">${x.freteInformado ? (x.freteC === 0 ? '<span class="oc-verde">Grátis</span>' : brlC(x.freteC)) : '<span class="oc-verm">não informado</span>'}</td><td class="r"><b>${x.valido ? brlC(x.totalC) : '<span class="oc-verm">incompleto</span>'}</b></td><td class="r sm">${x.valido ? (x.posicao === 1 ? '<span class="oc-verde"><b>menor total</b></span>' : `+ ${brlC(x.difC)} (+${String(x.difPct).replace('.', ',')}%)`) : `<span class="mut">${x.faltam ? 'faltam ' + x.faltam + ' preço(s)' : ''}</span>`}</td><td class="r sm">${x.prazoDias != null ? x.prazoDias + ' dia(s)' : '—'}</td></tr>`).join('');
  const detalheCb = melhorCb ? `<div class="oc-cb"><b>Melhor combinação</b><ul>${cb.atribuicao.map(a => `<li>${esc(ED.itens.find(i => i.matId === a.itemId).nome)} → <b>${esc(f(a.fornId).nome)}</b> (${brlC(a.totalC)})</li>`).join('')}</ul><span class="sm mut">Fretes: ${cb.usados.map(u => `${esc(u.nome)} ${u.freteC === 0 ? 'grátis' : brlC(u.freteC)}`).join(' · ')}</span></div>` : '';
  return `<div class="card oc-card"><h3>Quem compensa mais</h3>${recom}
    <div class="tw"><table class="oc-tab"><thead><tr><th></th><th>Fornecedor</th><th class="r">Materiais</th><th class="r">Frete</th><th class="r">Total com frete</th><th class="r">Diferença</th><th class="r">Prazo</th></tr></thead><tbody>${linhas}</tbody></table></div>
    ${c.fornecedores.some(x => x.faltam) ? '<p class="sm mut">* parcial: o fornecedor não cotou todos os materiais e por isso não entra no ranking de fornecedor único (mas entra na combinação, se informou o frete).</p>' : ''}
    ${detalheCb}${c.avisos.length ? `<ul class="sm mut oc-avisos">${c.avisos.map(a => `<li>${esc(a)}</li>`).join('')}</ul>` : ''}</div>`;
}
/** Marca o menor preço unitário de cada material (sem redesenhar a tabela: não perde o foco do campo). */
function destacar() {
  const c = C.comparar(paraCalculo());
  document.querySelectorAll('.oc-mat tbody tr').forEach((tr, r) => { const melhores = c.linhas[r] ? c.linhas[r].melhores : []; tr.querySelectorAll('td').forEach((td, k) => { if (k >= 2) td.classList.toggle('oc-best', melhores.includes(ED.forns[k - 2].fornId)); }); });
}

/* ---- ações ---- */
const exigeEditar = () => !bloqueado();
Object.assign(ACT, {
  orcPasso: id => { ED.passo = +id; render(); window.scrollTo(0, 0); },
  orcRemItem: n => { ED.itens.splice(+n, 1); ED.sujo = true; $('#ocItens').innerHTML = tabelaItens(); },
  orcRemForn: n => { ED.forns.splice(+n, 1); ED.sujo = true; $('#ocForns').innerHTML = listaForns(); },
  orcAddMat: id => { if (!exigeEditar()) return; const m = OPC.materiais.find(x => x.id === id); if (!m || ED.itens.some(i => i.matId === id)) return; if (ED.itens.length >= OPC.maxItens) return toast(`No máximo ${OPC.maxItens} materiais por orçamento.`, 'erro'); ED.itens.push({ matId: m.id, nome: m.nome, un: m.unidade, qtd: '' }); ED.sujo = true; $('#ocItens').innerHTML = tabelaItens(); const b = $('#ocBuscaMat'); b.value = ''; fecharLista(); const novo = document.querySelector(`[data-oi="${ED.itens.length - 1}"]`); if (novo) novo.focus(); },
  orcAddForn: id => { if (!exigeEditar()) return; const x = OPC.fornecedores.find(y => y.id === id); if (!x || ED.forns.some(f => f.fornId === id)) return; if (ED.forns.length >= OPC.maxFornecedores) return toast(`No máximo ${OPC.maxFornecedores} fornecedores por orçamento.`, 'erro'); ED.forns.push({ fornId: x.id, nome: x.nome, frete: '', prazoDias: x.prazo ? String(x.prazo) : '', condicao: '', obs: '', precos: {} }); ED.sujo = true; $('#ocForns').innerHTML = listaForns(); $('#ocBuscaForn').value = ''; fecharLista(); const novo = document.querySelector(`[data-of="${ED.forns.length - 1}"][data-f=frete]`); if (novo) novo.focus(); },
  orcSalvar: () => salvar(false), orcSalvarPdf: () => salvar(true),
  orcFechar: () => confirmBox('Fechar este orçamento? Ele fica só para leitura (e continua gerando o PDF). Dá para reabrir depois.', async () => { if (!await salvar(false, true)) return; try { await API.post(`/api/orcamentos/${ED.id}/fechar`); ED = doServidor(await API.get('/api/orcamentos/' + ED.id)); render(); toast('Orçamento fechado.'); } catch (e) { falha(e); } }, 'Fechar orçamento', false),
  orcReabrir: async () => { try { await API.post(`/api/orcamentos/${ED.id}/reabrir`); ED = doServidor(await API.get('/api/orcamentos/' + ED.id)); render(); toast('Orçamento reaberto.'); } catch (e) { falha(e); } },
});

function corpo() {
  return { versao: ED.versao, titulo: ED.titulo, obraId: ED.obraId || null, validade: ED.validade || null, obs: ED.obs,
    itens: ED.itens.map(i => ({ matId: i.matId, qtd: pnum(i.qtd) === '' ? null : pnum(i.qtd) })),
    fornecedores: ED.forns.map(f => ({ fornId: f.fornId, frete: pnum(f.frete) === '' ? null : pnum(f.frete), prazoDias: pnum(f.prazoDias) === '' ? null : pnum(f.prazoDias), condicao: f.condicao, obs: f.obs, precos: Object.fromEntries(Object.entries(f.precos).map(([k, v]) => [k, pnum(v) === '' ? null : pnum(v)])) })) };
}
/** Traduz o erro do servidor em frases, marca os campos e leva a pessoa ao passo certo. */
function mostrarErros(e) {
  const nomeItem = k => { const m = k.match(/^itens\.(\d+)\./); return m && ED.itens[+m[1]] ? ED.itens[+m[1]].nome : ''; }, nomeForn = k => { const m = k.match(/^fornecedores\.(\d+)\./); return m && ED.forns[+m[1]] ? ED.forns[+m[1]].nome : ''; };
  ED.erros = Object.fromEntries(Object.entries(e.erros || {}).map(([k, v]) => [k, (nomeItem(k) || nomeForn(k)) ? `${nomeItem(k) || nomeForn(k)}: ${v}` : v]));
  const chaves = Object.keys(e.erros || {}); ED.passo = chaves.some(k => /^(titulo|obraId|validade|itens)/.test(k)) ? 1 : chaves.some(k => /\.precos\./.test(k)) ? 3 : chaves.length ? 2 : ED.passo;
  render();
  setTimeout(() => chaves.forEach(k => { const el = document.querySelector(`[data-ek="${k}"]`); if (el) el.classList.add('oc-erro'); }), 0);
}
async function salvar(abrirPdf, silencioso) {
  if (!ED.titulo.trim()) { ED.erros = { titulo: 'Dê um título ao orçamento.' }; ED.passo = 1; render(); return false; }
  const b = $('#view'); b.querySelectorAll('.oc-barra .btn').forEach(x => { x.disabled = true; });
  try {
    if (ED.id) await API.put('/api/orcamentos/' + ED.id, corpo()); else { const r = await API.post('/api/orcamentos', corpo()); ED.id = r.id; }
    const passo = ED.passo; ED = doServidor(await API.get('/api/orcamentos/' + ED.id)); ED.passo = passo;
    if (!silencioso) { render(); toast('Orçamento salvo.'); }
    if (abrirPdf) window.open(`/api/orcamentos/${ED.id}/pdf`, '_blank', 'noopener');
    return true;
  } catch (e) { if (e.erros && Object.keys(e.erros).length) mostrarErros(e); else { falha(e); render(); } return false; }
}

/* ---- campos: atualizam o estado sem redesenhar (não perdem o foco) ---- */
document.addEventListener('input', e => {
  const el = e.target; if (!ED || !el.closest || !el.closest('#view')) return;
  if (el.dataset.oc) { ED[el.dataset.oc] = el.value; ED.sujo = true; return; }
  if (el.dataset.oi != null) { ED.itens[+el.dataset.oi].qtd = el.value; ED.sujo = true; el.classList.remove('oc-erro'); return; }
  if (el.dataset.of != null) { ED.forns[+el.dataset.of][el.dataset.f] = el.value; ED.sujo = true; el.classList.remove('oc-erro'); return; }
  if (el.dataset.op) { const [n, r] = el.dataset.op.split(':').map(Number); ED.forns[n].precos[ED.itens[r].matId] = el.value; ED.sujo = true; el.classList.remove('oc-erro'); $('#ocComp').innerHTML = comparacao(); destacar(); return; }
  if (el.id === 'ocBuscaMat' || el.id === 'ocBuscaForn') listarOpcoes(el);
});
const normalizar = texto => texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
function listarOpcoes(el) {
    const mat = el.id === 'ocBuscaMat', box = el.nextElementSibling, t = normalizar(el.value.trim());
    const usados = new Set(mat ? ED.itens.map(i => i.matId) : ED.forns.map(f => f.fornId));
    const cadastro = mat ? OPC.materiais : OPC.fornecedores;
    const lista = cadastro.filter(x => !usados.has(x.id) && normalizar(x.nome).includes(t));
    box.scrollTop = 0;
    box.innerHTML = lista.length ? lista.map(x => `<button type="button" data-act="${mat ? 'orcAddMat' : 'orcAddForn'}" data-id="${esc(x.id)}"><b>${esc(x.nome)}</b>${mat ? `<span class="sm mut">${esc(x.unidade)}${x.custoMedio ? ' · custo médio ' + brl(x.custoMedio) : ''}</span>` : (x.prazo ? `<span class="sm mut">prazo ${x.prazo} dia(s)</span>` : '')}</button>`).join('') : '<div class="sm mut" style="padding:8px 10px">Nada encontrado no cadastro.</div>';
}
document.addEventListener('change', e => { if (ED && e.target.dataset && e.target.dataset.oc) { ED[e.target.dataset.oc] = e.target.value; ED.sujo = true; } });
})();
