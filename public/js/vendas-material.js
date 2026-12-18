/* Vendas de material: orçamento com vários materiais -> venda confirmada (sai do estoque e lança as contas a receber) -> cancelamento.
   A conta (itens, desconto, frete, total, custo e margem) é a de public/js/venda-calc.js, a mesma do servidor. O PDF sai do servidor. */
(function () {
'use strict';
const { $, esc, brl, dt, can, header, kpi, pill, toast, modal, closeModal, confirmBox, pedirMotivo, falha, todayISO, addDays } = APP;
const state = APP.state, PAGES = APP.pages, ACT = APP.ACT, render = () => APP.render();
const C = VENDA_CALC, cents = v => Math.round(v * 100), brlC = c => brl((c || 0) / 100);
const qtdFmt = n => (+n || 0).toLocaleString('pt-BR', { maximumFractionDigits: 3 });
/** número digitado: vírgula é decimal (ponto é milhar); sem vírgula o ponto é decimal. '' = vazio. */
const pnum = v => { let s = String(v == null ? '' : v).trim().replace(/\s|R\$/g, ''); if (!s) return ''; if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.'); const n = Number(s); return isFinite(n) ? n : NaN; };
const numIn = v => (v === '' || v == null ? '' : String(v).replace('.', ','));
const moedaIn = c => (c == null || c === '' ? '' : (c / 100).toFixed(2).replace('.', ','));
const nro = n => String(n).padStart(4, '0');
const COR = { 'Orçamento': 'blue', 'Confirmada': 'green', 'Cancelada': 'gray' };
const ROTULO = { 'Orçamento': 'Orçamento', 'Confirmada': 'Venda confirmada', 'Cancelada': 'Cancelada' };

let OPC = null, ED = null;   // opções (materiais, clientes, bancos) e a venda aberta (só na memória até salvar)
const opcoes = async (forcar) => { if (!OPC || forcar) OPC = await API.get('/api/vendas-material/opcoes'); return OPC; };
const matPor = id => OPC.materiais.find(m => m.id === id);
const ENT = ['entCep', 'entEndereco', 'entNumero', 'entComplemento', 'entBairro', 'entCidade', 'entUf', 'entReferencia', 'entRecebedor', 'entTelefone', 'entPrevisao'];
const novoED = () => Object.assign({ id: null, numero: null, versao: 0, status: 'Orçamento', clienteId: '', clienteNome: '', clienteContato: '', clienteDoc: '', clienteEndereco: '', data: todayISO(), validade: addDays(todayISO(), 10),
  desconto: '', frete: '', condicao: '', entrega: '', obs: '', entModo: 'Entrega', itens: [], sujo: false, erros: {}, srv: null }, Object.fromEntries(ENT.map(k => [k, ''])));
const doServidor = v => ({ ...Object.fromEntries(ENT.map(k => [k, v[k] || ''])), entModo: v.entModo || 'Entrega', clienteDoc: v.clienteDoc || '', clienteEndereco: v.clienteEndereco || '',
  id: v.id, numero: v.numero, versao: v.versao, status: v.status, clienteId: v.clienteId || '', clienteNome: v.clienteNome, clienteContato: v.clienteContato || '', data: v.data, validade: v.validade || '',
  desconto: v.descontoC ? moedaIn(v.descontoC) : '', frete: v.freteC ? moedaIn(v.freteC) : '', condicao: v.condicao || '', entrega: v.entrega || '', obs: v.obs || '', sujo: false, erros: {}, srv: v,
  itens: v.itens.map(i => ({ matId: i.matId, nome: i.nome, un: i.unidade, cat: i.categoria, foto: i.fotoEm, qtd: numIn(i.qtd), preco: moedaIn(i.precoUnitC), custoUnitC: i.custoUnitC, estoque: i.estoque })) });
const editavel = () => ED.status === 'Orçamento' && can(ED.id ? 'vendasmat:editar' : 'vendasmat:criar');

/** Entrada da conta a partir da tela. No orçamento o custo é o custo médio de hoje; na venda confirmada, o da baixa (vem do servidor). */
function paraCalculo() {
  return { descontoC: pnum(ED.desconto) > 0 ? cents(pnum(ED.desconto)) : 0, freteC: pnum(ED.frete) > 0 ? cents(pnum(ED.frete)) : 0,
    itens: ED.itens.map(i => { const m = OPC && matPor(i.matId); return { qtd: pnum(i.qtd), precoUnitC: pnum(i.preco) > 0 ? cents(pnum(i.preco)) : 0, custoUnitC: ED.status === 'Orçamento' ? (m ? m.custoMedioC : i.custoUnitC) : i.custoUnitC }; }) };
}
const estoqueDe = i => { const m = OPC && matPor(i.matId); return m ? m.estoque : i.estoque; };

/* ============================ LISTA ============================ */
PAGES['vendas-material'] = async () => {
  if (ED) return editor();
  const st = APP.listState('vmat'), f = st.filtros;
  const [r, res] = await Promise.all([API.get('/api/vendas-material', Object.assign({ pagina: st.pagina, tamanho: 25 }, f)), API.get('/api/vendas-material/resumo')]);
  const paginas = Math.max(1, Math.ceil(r.total / r.tamanho)), margem = res.margemC !== undefined;
  const mes = new Date(res.de + 'T12:00:00').toLocaleDateString('pt-BR', { month: 'long' });
  const chips = ['', 'Orçamento', 'Confirmada', 'Cancelada'].map(s => `<button class="chip ${(f.status || '') === s ? 'on' : ''}" data-act="vmFiltro" data-id="${s}">${s ? ROTULO[s] + (s === 'Orçamento' ? 's' : '') : 'Todas'}</button>`).join('');
  const kpis = `<div class="grid g-kpi">${kpi('💰', 'gold', brlC(res.vendidoC), 'Vendido em ' + mes, `${res.vendas} venda(s) · ticket médio ${brlC(res.ticketC)}`)}${margem ? kpi('📈', 'green', brlC(res.margemC), 'Margem em ' + mes, res.margemPct == null ? 'sem vendas no mês' : `${String(res.margemPct).replace('.', ',')}% sobre o vendido`) : ''}${kpi('📝', 'blue', res.orcamentosAbertos, 'Orçamentos em aberto', res.orcamentosAbertos ? brlC(res.orcamentosC) + ' para fechar' : 'nenhum aguardando')}${kpi('⏳', 'orange', brlC(res.aReceberC), 'A receber das vendas', 'parcelas e entradas em aberto')}</div>`;
  const top = res.maisVendidos.length ? `<div class="card vm-top"><h3>Mais vendidos em ${esc(mes)}</h3><ol>${res.maisVendidos.map(m => `<li><span>${esc(m.nome)}</span><span class="sm mut">${qtdFmt(m.qtd)} ${esc(m.unidade)}</span><b>${brlC(m.valorC)}</b></li>`).join('')}</ol></div>` : '';
  return `${header('Vendas de material', 'Monte o orçamento com quantos materiais quiser, mande o PDF ao cliente e confirme a venda: o material sai do estoque e as parcelas entram em contas a receber.')}
  <div class="acts" style="margin-bottom:14px">${can('vendasmat:criar') ? '<button class="btn" data-act="vmNovo">+ Novo orçamento de venda</button>' : ''}</div>
  ${kpis}${top}
  <div class="filters vm-filtros"><div class="chips" style="margin:0">${chips}</div><input data-lsf="vmat:busca" placeholder="Buscar cliente, material ou nº…" value="${esc(f.busca || '')}" aria-label="Buscar vendas"><label class="sm mut">De <input type="date" data-lsf="vmat:de" value="${esc(f.de || '')}" aria-label="Data inicial"></label><label class="sm mut">até <input type="date" data-lsf="vmat:ate" value="${esc(f.ate || '')}" aria-label="Data final"></label></div>
  ${r.itens.length ? `<div class="tw"><table class="vm-lista"><thead><tr><th>Nº</th><th>Data</th><th>Cliente</th><th class="r">Itens</th><th class="r">Total</th>${margem ? '<th class="r">Margem</th>' : ''}<th class="r">Recebido</th><th class="r">A receber</th><th>Situação</th><th></th></tr></thead><tbody>${r.itens.map(v => `<tr class="vm-row${v.status === 'Cancelada' ? ' arq' : ''}" data-act="vmAbrir" data-id="${v.id}" role="button" tabindex="0">
    <td><b>${nro(v.numero)}</b></td><td>${dt(v.data)}${v.status === 'Orçamento' && v.validade ? `<br><span class="sm ${v.vencido ? 'oc-verm' : 'mut'}">${v.vencido ? 'venceu' : 'válido até'} ${dt(v.validade)}</span>` : ''}</td><td><b>${esc(v.clienteNome)}</b></td><td class="r">${v.nItens}</td><td class="r"><b>${brlC(v.totalC)}</b></td>
    ${margem ? `<td class="r">${v.margemC == null ? '—' : `${brlC(v.margemC)}<br><span class="sm mut">${v.margemPct == null ? '' : String(v.margemPct).replace('.', ',') + '%'}</span>`}</td>` : ''}
    <td class="r ${v.recebidoC ? 'up' : 'mut'}">${v.status === 'Confirmada' ? brlC(v.recebidoC) : '—'}</td><td class="r">${v.status === 'Confirmada' ? brlC(v.aReceberC) : '—'}</td>
    <td><span class="pill c-${COR[v.status]}">${ROTULO[v.status]}</span></td><td class="r"><a class="btn ghost sm" href="/api/vendas-material/${v.id}/pdf" target="_blank" rel="noopener" data-act="noop">PDF</a></td></tr>`).join('')}</tbody></table></div>
  <div class="pager"><span class="sm mut">${r.total} registro(s)</span><div class="acts"><button class="btn ghost sm" ${st.pagina <= 1 ? 'disabled' : ''} data-ls="pag:vmat:${st.pagina - 1}">‹ Anterior</button><span class="sm">Página ${st.pagina} de ${paginas}</span><button class="btn ghost sm" ${st.pagina >= paginas ? 'disabled' : ''} data-ls="pag:vmat:${st.pagina + 1}">Próxima ›</button></div></div>`
  : `<div class="card empty">${f.busca || f.status || f.de || f.ate ? 'Nenhuma venda com estes filtros.' : 'Nenhuma venda ainda. Clique em “Novo orçamento de venda” e adicione os materiais.'}</div>`}`;
};
ACT.noop = ACT.noop || (() => {});
ACT.vmFiltro = s => { const st = APP.listState('vmat'); st.filtros.status = s || ''; st.pagina = 1; render(); };
ACT.vmNovo = async () => { try { await opcoes(true); } catch (e) { return falha(e); } ED = novoED(); if (!/^#\/vendas-material/.test(location.hash)) location.hash = '#/vendas-material'; else render(); };
ACT.vmAbrir = async id => { try { await opcoes(true); ED = doServidor(await API.get('/api/vendas-material/' + id)); render(); window.scrollTo(0, 0); } catch (e) { falha(e); } };
const sair = () => { ED = null; render(); };
ACT.vmVoltar = () => { if (ED && ED.sujo && editavel()) return confirmBox('Há alterações que ainda não foram salvas. Sair mesmo assim?', sair, 'Sair sem salvar'); sair(); };
window.addEventListener('hashchange', () => { if (!/^#\/vendas-material/.test(location.hash)) ED = null; });
document.addEventListener('keydown', e => { const tr = e.target.closest && e.target.closest('.vm-row'); if (tr && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); ACT.vmAbrir(tr.dataset.id); } });

/* ============================ EDITOR ============================ */
function editor() {
  const ro = !editavel(), v = ED.srv, titulo = ED.id ? `${ED.status === 'Orçamento' ? 'Orçamento' : 'Venda'} nº ${nro(ED.numero)}` : 'Novo orçamento de venda';
  const sub = ED.status === 'Confirmada' ? `Venda confirmada em ${dt(ED.data)}: o material já saiu do estoque e as parcelas estão em contas a receber.`
    : ED.status === 'Cancelada' ? `Cancelada${v && v.motivoCancelamento ? ': ' + esc(v.motivoCancelamento) : ''}.` : 'O orçamento não mexe no estoque. Quando o cliente fechar, clique em “Confirmar venda”.';
  const msgs = Object.values(ED.erros || {});
  return `${header(`${esc(titulo)} <span class="pill c-${COR[ED.status]}" style="vertical-align:middle">${ROTULO[ED.status]}</span>`, sub, '<button class="btn ghost" data-act="vmVoltar">← Voltar à lista</button>')}
  ${msgs.length ? `<div class="err-box" role="alert"><b>Corrija antes de salvar:</b><ul>${msgs.slice(0, 8).map(m => `<li>${esc(m)}</li>`).join('')}</ul></div>` : ''}
  <div class="vm-ed">
    <div class="vm-main">
      ${cardCliente(ro)}
      <div class="card vm-card"><div class="vm-card-h"><h3>Materiais</h3><span class="sm mut" id="vmNItens">${ED.itens.length} item(ns)</span></div>
        ${ro ? '' : `<div class="vm-busca"><input id="vmBusca" placeholder="🔎 Adicionar material: digite o nome ou a categoria…" autocomplete="off" aria-label="Buscar material para adicionar" aria-controls="vmRes"><div id="vmRes" class="vm-res" hidden></div></div>`}
        <div id="vmItens">${tabelaItens(ro)}</div></div>
      <div class="card vm-card" id="vmEntrega">${cardEntrega(ro)}</div>
      ${cardCondicoes(ro)}
      ${v && v.receber && v.receber.length ? cardReceber(v) : ''}
    </div>
    <aside class="vm-side"><div class="card vm-resumo" id="vmResumo">${resumo(ro)}</div></aside>
  </div>`;
}
function cardCliente(ro) {
  const dis = ro ? 'disabled' : '', avulso = !ED.clienteId;
  return `<div class="card vm-card"><div class="vm-card-h"><h3>Cliente</h3></div><div class="form">
    <label>Cliente do cadastro<select data-vm="clienteId" ${dis}><option value="">— cliente avulso (sem cadastro) —</option>${OPC.clientes.map(c => `<option value="${esc(c.id)}" ${c.id === ED.clienteId ? 'selected' : ''}>${esc(c.nome)}${c.documento ? ' · ' + esc(c.documento) : ''}</option>`).join('')}${ED.clienteId && !OPC.clientes.some(c => c.id === ED.clienteId) ? `<option value="${esc(ED.clienteId)}" selected>${esc(ED.clienteNome)} (arquivado)</option>` : ''}</select></label>
    <label>Nome de quem compra<input data-vm="clienteNome" maxlength="140" value="${esc(ED.clienteNome)}" placeholder="Ex.: João da Silva" ${dis || (avulso ? '' : 'readonly')} data-ek="clienteNome"></label>
    <label>CPF / CNPJ<input data-vm="clienteDoc" maxlength="20" inputmode="numeric" value="${esc(ED.clienteDoc)}" placeholder="${avulso ? 'Opcional' : 'Não informado no cadastro'}" ${dis || (avulso ? '' : 'readonly')} data-ek="clienteDoc"></label>
    <label>Contato (telefone, e-mail)<input data-vm="clienteContato" maxlength="120" value="${esc(ED.clienteContato)}" ${dis}></label>
    <label class="full">Endereço do cliente<input data-vm="clienteEndereco" maxlength="200" value="${esc(ED.clienteEndereco)}" placeholder="${avulso ? 'Rua, número, cidade/UF (opcional)' : 'Não informado no cadastro'}" ${dis || (avulso ? '' : 'readonly')}></label></div></div>`;
}
const UFS = ['AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO'];
/** Entrega ou retirada: endereço completo, referência, quem recebe, previsão e o combinado. */
function cardEntrega(ro) {
  const dis = ro ? 'disabled' : '', ret = ED.entModo === 'Retirada', cli = ED.clienteId && OPC.clientes.find(c => c.id === ED.clienteId);
  const campo = (k, rot, extra = '', cls = '') => `<label class="${cls}">${rot}<input data-vm="${k}" data-ek="${k}" value="${esc(ED[k])}" ${extra} ${dis}></label>`;
  return `<div class="vm-card-h"><h3>${ret ? 'Retirada' : 'Entrega'}</h3>
      <div class="vm-modo-ent" role="radiogroup" aria-label="Entrega ou retirada">${['Entrega', 'Retirada'].map(m => `<label class="${ED.entModo === m ? 'on' : ''}"><input type="radio" name="vmEntModo" data-vm="entModo" value="${m}" ${ED.entModo === m ? 'checked' : ''} ${dis}>${m === 'Entrega' ? '🚚 Entregar' : '🏬 Cliente retira'}</label>`).join('')}</div></div>
    ${!ret && !ro && cli && cli.enderecoTxt ? `<button type="button" class="btn ghost sm vm-usar-end" data-act="vmUsarEndereco">📍 Usar o endereço do cadastro de ${esc(cli.nome)}</button>` : ''}
    <div class="form vm-ent">
      ${ret ? '' : campo('entCep', 'CEP', 'maxlength="9" inputmode="numeric" placeholder="00000-000"') + campo('entEndereco', 'Rua / avenida', 'maxlength="140"', 'vm-ent-rua') + campo('entNumero', 'Número', 'maxlength="20"')
        + campo('entComplemento', 'Complemento', 'maxlength="80" placeholder="Apto, bloco, obra…"') + campo('entBairro', 'Bairro', 'maxlength="80"') + campo('entCidade', 'Cidade', 'maxlength="80"')
        + `<label>UF<select data-vm="entUf" data-ek="entUf" ${dis}><option value="">—</option>${UFS.map(u => `<option ${ED.entUf === u ? 'selected' : ''}>${u}</option>`).join('')}</select></label>`
        + campo('entReferencia', 'Ponto de referência', 'maxlength="160" placeholder="Ex.: ao lado da padaria, portão azul"', 'full')}
      ${campo('entRecebedor', ret ? 'Quem vai retirar' : 'Quem recebe', 'maxlength="100" placeholder="Nome"')}
      ${campo('entTelefone', 'Telefone de quem ' + (ret ? 'retira' : 'recebe'), 'maxlength="16" inputmode="tel" placeholder="(11) 90000-0000"')}
      ${campo('entPrevisao', ret ? 'Data prevista da retirada' : 'Previsão de entrega', `type="date" min="${esc(ED.data)}"`)}
      ${campo('entrega', 'Prazo / combinado', 'maxlength="200" placeholder="' + (ret ? 'Ex.: retirar em horário comercial' : 'Ex.: em até 2 dias úteis, descarregar no portão 2') + '"')}
    </div>`;
}
function cardCondicoes(ro) {
  const dis = ro ? 'disabled' : '';
  return `<div class="card vm-card"><div class="vm-card-h"><h3>Condições</h3></div><div class="form">
    <label>Data<input type="date" data-vm="data" value="${esc(ED.data)}" max="${todayISO()}" ${dis}></label>
    <label>Orçamento válido até<input type="date" data-vm="validade" value="${esc(ED.validade)}" ${dis}></label>
    <label>Condição de pagamento<input data-vm="condicao" maxlength="200" value="${esc(ED.condicao)}" placeholder="Ex.: 30% de entrada + 3x no boleto" ${dis}></label>
    <label class="full">Observações (saem no PDF)<textarea data-vm="obs" rows="2" maxlength="1000" ${dis}>${esc(ED.obs)}</textarea></label></div></div>`;
}
function cardReceber(v) {
  return `<div class="card vm-card"><div class="vm-card-h"><h3>Recebimentos</h3><span class="sm mut">recebido ${brlC(v.recebidoC)} · falta ${brlC(v.aReceberC)}</span></div>
    <div class="tw"><table><thead><tr><th>Parcela</th><th>Vencimento</th><th class="r">Valor</th><th class="r">Recebido</th><th>Situação</th><th></th></tr></thead><tbody>${v.receber.map(c => {
      const sit = c.status === 'Cancelada' ? 'Cancelada' : c.saldoC <= 0 ? 'Paga' : c.recebidoC > 0 ? 'Parcial' : c.vencimento < todayISO() ? 'Vencida' : 'Aberta';
      return `<tr${c.status === 'Cancelada' ? ' class="arq"' : ''}><td>${/\(entrada\)$/.test(c.descricao) ? 'Entrada' : c.parcelas > 1 ? `${c.parcela}/${c.parcelas}` : 'Única'}</td><td>${dt(c.vencimento)}</td><td class="r">${brlC(c.valorC)}</td><td class="r">${brlC(c.recebidoC)}</td><td>${pill(sit)}</td><td class="r">${can('financeiro:ver') ? `<button class="btn ghost sm" data-act="vmConta" data-id="${c.id}">Ver conta</button>` : ''}</td></tr>`; }).join('')}</tbody></table></div></div>`;
}
function tabelaItens(ro) {
  if (!ED.itens.length) return '<div class="oc-vazio">Nenhum material ainda. Use a busca acima para adicionar quantos quiser.</div>';
  const c = C.totais(paraCalculo()), margem = OPC.podeMargem, aberto = ED.status === 'Orçamento';
  return `<div class="tw"><table class="vm-itens"><thead><tr><th>Material</th><th class="r">Quantidade</th><th>Un.</th><th class="r">Preço unit. (R$)</th><th class="r">Total</th>${margem ? '<th class="r">Margem</th>' : ''}${ro ? '' : '<th></th>'}</tr></thead><tbody>${ED.itens.map((i, n) => {
    const est = estoqueDe(i), q = pnum(i.qtd), falta = aberto && typeof q === 'number' && q > est;
    const foto = i.foto !== undefined ? i.foto : (OPC && matPor(i.matId) || {}).fotoEm;
    return `<tr data-linha="${n}"><td><div class="mat-nome">${APP.fotoMaterial(i.matId, foto, 'md')}<span><b>${esc(i.nome)}</b>${i.cat ? `<small class="mut"> · ${esc(i.cat)}</small>` : ''}<br><span class="sm ${falta ? 'oc-verm' : 'mut'}" data-est="${n}">${aberto ? (falta ? `⚠ só há ${qtdFmt(est)} ${esc(i.un)} em estoque` : `${qtdFmt(est)} ${esc(i.un)} em estoque`) : ''}</span></span></div></td>
      <td class="r"><input class="oc-n" data-vi="${n}" data-f="qtd" inputmode="decimal" value="${esc(i.qtd)}" ${ro ? 'disabled' : ''} aria-label="Quantidade de ${esc(i.nome)}"></td><td>${esc(i.un)}</td>
      <td class="r"><input class="oc-n" data-vi="${n}" data-f="preco" inputmode="decimal" value="${esc(i.preco)}" placeholder="0,00" ${ro ? 'disabled' : ''} aria-label="Preço unitário de ${esc(i.nome)}"></td>
      <td class="r"><b data-tot="${n}">${brlC(c.linhas[n].totalC)}</b></td>${margem ? `<td class="r sm" data-mg="${n}">${margemTxt(c.linhas[n])}</td>` : ''}
      ${ro ? '' : `<td class="r"><button class="btn ghost sm" data-act="vmRem" data-id="${n}" aria-label="Remover ${esc(i.nome)}">✕</button></td>`}</tr>`; }).join('')}</tbody></table></div>`;
}
const pctTxt = (a, b) => String(Math.round(a / b * 1000) / 10).replace('.', ',') + '%';
const margemTxt = l => (l.margemC == null || !l.totalC ? '<span class="mut">—</span>' : `<span class="${l.margemC < 0 ? 'oc-verm' : 'oc-verde'}">${brlC(l.margemC)}</span><br><span class="mut">${pctTxt(l.margemC, l.totalC)}</span>`);
function resumo(ro) {
  const c = C.totais(paraCalculo()), margem = OPC.podeMargem, dis = ro ? 'disabled' : '', b = [];
  if (ED.id) b.push(`<a class="btn ghost" href="/api/vendas-material/${ED.id}/pdf" target="_blank" rel="noopener">📄 Ver PDF</a>`);
  if (!ro) b.push(`<button class="btn ghost" data-act="vmSalvar">💾 Salvar orçamento</button>`);
  if (ED.status === 'Orçamento' && can('vendasmat:confirmar')) b.push('<button class="btn green" data-act="vmConfirmar">✅ Confirmar venda</button>');
  if (ED.id && can('vendasmat:criar')) b.push('<button class="btn ghost" data-act="vmDuplicar">⧉ Duplicar</button>');
  if (ED.id && ED.status === 'Orçamento' && can('vendasmat:excluir')) b.push('<button class="btn ghost" data-act="vmExcluir">🗑 Excluir orçamento</button>');
  if (ED.id && ((ED.status === 'Orçamento' && can('vendasmat:editar')) || (ED.status === 'Confirmada' && can('vendasmat:cancelar')))) b.push(`<button class="btn red" data-act="vmCancelar">${ED.status === 'Confirmada' ? '↩ Cancelar venda' : 'Cancelar orçamento'}</button>`);
  return `<h3>Resumo</h3>
    <dl class="vm-tot"><dt>Materiais</dt><dd id="vmSub">${brlC(c.subtotalC)}</dd>
    <dt><label for="vmDesc">Desconto (R$)</label></dt><dd><input id="vmDesc" class="oc-n" data-vm="desconto" inputmode="decimal" value="${esc(ED.desconto)}" placeholder="0,00" ${dis}></dd>
    <dt><label for="vmFrete">Frete / entrega (R$)</label></dt><dd><input id="vmFrete" class="oc-n" data-vm="frete" inputmode="decimal" value="${esc(ED.frete)}" placeholder="0,00" ${dis}></dd></dl>
    <div class="vm-total"><span>Total</span><b id="vmTotal">${brlC(c.totalC)}</b></div>
    ${margem ? `<div class="vm-margem" id="vmMargem">${margemResumo(c)}</div>` : ''}
    <div class="vm-acoes">${b.join('')}</div>`;
}
const margemResumo = c => (c.subtotalC ? `<div><span>Custo ${ED.status === 'Orçamento' ? '(custo médio de hoje)' : 'da baixa'}</span><b>${brlC(c.custoC)}${c.custoConhecido ? '' : '*'}</b></div><div><span>Margem</span><b class="${c.margemC < 0 ? 'oc-verm' : 'oc-verde'}">${brlC(c.margemC)}${c.margemPct == null ? '' : ' · ' + String(c.margemPct).replace('.', ',') + '%'}</b></div>` : '<span class="sm mut">A margem aparece quando houver preço nos materiais.</span>');

/** Atualiza totais, margens e avisos de estoque sem redesenhar a tabela (não perde o foco do campo). */
function atualizarTotais() {
  const c = C.totais(paraCalculo()), aberto = ED.status === 'Orçamento';
  ED.itens.forEach((i, n) => {
    const t = document.querySelector(`[data-tot="${n}"]`); if (t) t.textContent = brlC(c.linhas[n].totalC);
    const mg = document.querySelector(`[data-mg="${n}"]`); if (mg) mg.innerHTML = margemTxt(c.linhas[n]);
    const es = document.querySelector(`[data-est="${n}"]`); if (es && aberto) { const est = estoqueDe(i), q = pnum(i.qtd), falta = typeof q === 'number' && q > est; es.className = 'sm ' + (falta ? 'oc-verm' : 'mut'); es.textContent = falta ? `⚠ só há ${qtdFmt(est)} ${i.un} em estoque` : `${qtdFmt(est)} ${i.un} em estoque`; }
  });
  const set = (id, v) => { const e = $('#' + id); if (e) e.textContent = v; };
  set('vmSub', brlC(c.subtotalC)); set('vmTotal', brlC(c.totalC)); set('vmNItens', ED.itens.length + ' item(ns)');
  const m = $('#vmMargem'); if (m) m.innerHTML = margemResumo(c);
}
const redesenharItens = () => { $('#vmItens').innerHTML = tabelaItens(!editavel()); atualizarTotais(); };

/* ---- busca de material ---- */
function resultados(termo) {
  const t = termo.trim().toLowerCase(), ja = new Set(ED.itens.map(i => i.matId));
  const lista = OPC.materiais.filter(m => !ja.has(m.id) && (!t || (m.nome + ' ' + m.categoria).toLowerCase().includes(t))).slice(0, 12);
  if (!lista.length) return `<div class="vm-res-vazio sm mut">${OPC.materiais.length ? 'Nenhum material com esse nome (ou já está na lista).' : 'Nenhum material cadastrado. Cadastre em Estoque › Materiais.'}</div>`;
  return lista.map(m => `<button type="button" data-act="vmAdd" data-id="${esc(m.id)}"><span class="mat-nome">${APP.fotoMaterial(m.id, m.fotoEm, 'sm')}<span><b>${esc(m.nome)}</b><small class="mut"> · ${esc(m.categoria)}</small></span></span><span class="sm ${m.estoque > 0 ? 'mut' : 'oc-verm'}">${qtdFmt(m.estoque)} ${esc(m.unidade)}${m.precoVendaC ? ' · ' + brlC(m.precoVendaC) : ''}</span></button>`).join('');
}
document.addEventListener('input', e => {
  if (!ED) return;
  const el = e.target;
  if (el.id === 'vmBusca') { const r = $('#vmRes'); r.hidden = false; r.innerHTML = resultados(el.value); return; }
  if (el.dataset.vi != null) { const it = ED.itens[+el.dataset.vi]; if (!it) return; it[el.dataset.f] = el.value; ED.sujo = true; el.classList.remove('oc-erro'); atualizarTotais(); return; }
  if (el.dataset.vm) { ED[el.dataset.vm] = el.value; ED.sujo = true; if (el.dataset.vm === 'desconto' || el.dataset.vm === 'frete') atualizarTotais(); }
});
document.addEventListener('focusin', e => { if (ED && e.target.id === 'vmBusca') { const r = $('#vmRes'); r.hidden = false; r.innerHTML = resultados(e.target.value); } });
document.addEventListener('click', e => { if (ED && !e.target.closest('.vm-busca')) { const r = $('#vmRes'); if (r) r.hidden = true; } });
document.addEventListener('keydown', e => {
  if (!ED || !e.target.closest || !e.target.closest('.vm-busca')) return;
  const r = $('#vmRes');
  if (e.key === 'Escape') { r.hidden = true; e.target.blur(); }
  else if (e.key === 'Enter' && e.target.id === 'vmBusca' && !e.isComposing) { e.preventDefault(); const b = r.querySelector('button'); if (b) ACT.vmAdd(b.dataset.id); }
  else if (['ArrowDown', 'ArrowUp'].includes(e.key)) { e.preventDefault(); const c = [$('#vmBusca'), ...r.querySelectorAll('button')], i = c.indexOf(e.target) + (e.key === 'ArrowDown' ? 1 : -1); c[Math.max(0, Math.min(i, c.length - 1))].focus(); }
});
const redesenharEntrega = () => { const b = $('#vmEntrega'); if (b) b.innerHTML = cardEntrega(!editavel()); };
document.addEventListener('change', e => {
  if (!ED || !e.target.dataset) return;
  const k = e.target.dataset.vm;
  if (k === 'entModo') { ED.entModo = e.target.value; ED.sujo = true; redesenharEntrega(); return; }
  if (k === 'entUf') { ED.entUf = e.target.value; ED.sujo = true; return; }
  if (k !== 'clienteId') return;
  const c = OPC.clientes.find(x => x.id === e.target.value);
  ED.clienteId = c ? c.id : ''; if (c) { ED.clienteNome = c.nome; ED.clienteContato = c.contato; ED.clienteDoc = c.documento; ED.clienteEndereco = c.enderecoTxt || ''; } else { ED.clienteDoc = ''; ED.clienteEndereco = ''; } ED.sujo = true;
  for (const [campo, v] of [['clienteNome', ED.clienteNome], ['clienteContato', ED.clienteContato], ['clienteDoc', ED.clienteDoc], ['clienteEndereco', ED.clienteEndereco]]) {
    const el = document.querySelector(`[data-vm=${campo}]`); if (!el) continue; el.value = v;
    if (campo !== 'clienteContato') { el.readOnly = !!c; el.placeholder = c ? 'Não informado no cadastro' : (campo === 'clienteDoc' ? 'Opcional' : campo === 'clienteEndereco' ? 'Rua, número, cidade/UF (opcional)' : 'Ex.: João da Silva'); }
  }
  if (!c) { const n = document.querySelector('[data-vm=clienteNome]'); if (n) n.focus(); }
  redesenharEntrega();
});

/* ---- ações ---- */
function corpo() {
  return { ...Object.fromEntries(ENT.map(k => [k, ED[k] || ''])), entModo: ED.entModo, clienteDoc: ED.clienteDoc, clienteEndereco: ED.clienteEndereco,
    versao: ED.versao, clienteId: ED.clienteId || null, clienteNome: ED.clienteNome, clienteContato: ED.clienteContato, data: ED.data, validade: ED.validade || null,
    desconto: pnum(ED.desconto) === '' ? null : pnum(ED.desconto), frete: pnum(ED.frete) === '' ? null : pnum(ED.frete), condicao: ED.condicao, entrega: ED.entrega, obs: ED.obs,
    itens: ED.itens.map(i => ({ matId: i.matId, qtd: pnum(i.qtd) === '' ? null : pnum(i.qtd), precoUnit: pnum(i.preco) === '' ? null : pnum(i.preco) })) };
}
function mostrarErros(e) {
  ED.erros = Object.assign({}, e.erros || {});
  render();
  requestAnimationFrame(() => {
    for (const k of Object.keys(ED.erros)) { const m = k.match(/^itens\.(\d+)\.(qtd|precoUnit)$/); const el = m ? document.querySelector(`[data-vi="${m[1]}"][data-f="${m[2] === 'qtd' ? 'qtd' : 'preco'}"]`) : document.querySelector(`[data-ek="${k}"]`); if (el) el.classList.add('oc-erro'); }
    const box = $('.err-box'); if (box) box.scrollIntoView({ block: 'center' });
  });
}
async function salvar(silencioso) {
  try {
    const d = corpo();
    if (ED.id) await API.put('/api/vendas-material/' + ED.id, d); else { const r = await API.post('/api/vendas-material', d); ED.id = r.id; }
    ED = doServidor(await API.get('/api/vendas-material/' + ED.id)); render(); if (!silencioso) toast(`Orçamento nº ${nro(ED.numero)} salvo.`); return true;
  } catch (e) { if (e.erros && Object.keys(e.erros).length) { mostrarErros(e); toast('Corrija os campos destacados.', 'erro'); } else falha(e); return false; }
}
Object.assign(ACT, {
  vmAdd: id => {
    const m = matPor(id); if (!m || ED.itens.some(i => i.matId === id)) return;
    if (ED.itens.length >= OPC.maxItens) return toast(`No máximo ${OPC.maxItens} materiais por venda.`, 'erro');
    ED.itens.push({ matId: m.id, nome: m.nome, un: m.unidade, cat: m.categoria, foto: m.fotoEm, qtd: '1', preco: m.precoVendaC ? moedaIn(m.precoVendaC) : '', custoUnitC: m.custoMedioC, estoque: m.estoque }); ED.sujo = true;
    const b = $('#vmBusca'); b.value = ''; $('#vmRes').hidden = true; redesenharItens();
    const alvo = document.querySelector(`[data-vi="${ED.itens.length - 1}"][data-f="${m.precoVendaC ? 'qtd' : 'preco'}"]`); if (alvo) { alvo.focus(); alvo.select(); }
  },
  vmUsarEndereco: () => {
    const c = ED.clienteId && OPC.clientes.find(x => x.id === ED.clienteId); if (!c) return;
    Object.assign(ED, { entEndereco: '', entNumero: '', entComplemento: '', entBairro: '' }, c.endereco); if (!ED.entRecebedor) ED.entRecebedor = c.nome; if (!ED.entTelefone && c.telefone) ED.entTelefone = c.telefone;
    ED.sujo = true; redesenharEntrega(); toast('Endereço do cadastro copiado. Confira o número e o bairro.');
  },
  vmRem: n => { ED.itens.splice(+n, 1); ED.sujo = true; redesenharItens(); },
  vmSalvar: () => salvar(false),
  vmConta: id => APP.abrirConta && APP.abrirConta(id),
  vmDuplicar: async () => { try { const r = await API.post(`/api/vendas-material/${ED.id}/duplicar`); ED = doServidor(await API.get('/api/vendas-material/' + r.id)); render(); window.scrollTo(0, 0); toast(`Orçamento nº ${nro(r.numero)} criado com os mesmos materiais.`); } catch (e) { falha(e); } },
  vmExcluir: () => confirmBox(`Excluir o orçamento nº ${nro(ED.numero)}? Ele não mexeu no estoque nem no financeiro.`, async () => { try { await API.del('/api/vendas-material/' + ED.id); toast('Orçamento excluído.'); sair(); } catch (e) { falha(e); } }, 'Excluir'),
  vmCancelar: () => {
    const conf = ED.status === 'Confirmada';
    pedirMotivo(conf ? `Cancelar a venda nº ${nro(ED.numero)}` : `Cancelar o orçamento nº ${nro(ED.numero)}`, conf ? 'Os materiais voltam ao estoque e as parcelas em aberto são canceladas. Se já houve recebimento, estorne-o antes no financeiro.' : 'O orçamento fica no histórico como cancelado (perdido).',
      async m => { try { await API.post(`/api/vendas-material/${ED.id}/cancelar`, { motivo: m }); await APP.reload(); ED = doServidor(await API.get('/api/vendas-material/' + ED.id)); render(); toast(conf ? 'Venda cancelada: o material voltou ao estoque.' : 'Orçamento cancelado.'); } catch (e) { falha(e); } }, conf ? 'Cancelar venda' : 'Cancelar orçamento');
  },
  vmConfirmar: async () => {
    if (!ED.itens.length) return toast('Adicione os materiais antes de confirmar.', 'erro');
    if ((!ED.id || ED.sujo) && editavel() && !await salvar(true)) return;
    try { await opcoes(true); } catch (e) { return falha(e); }
    const faltas = ED.itens.filter(i => pnum(i.qtd) > estoqueDe(i));
    if (faltas.length) return toast('Estoque insuficiente: ' + faltas.map(i => `${i.nome} (há ${qtdFmt(estoqueDe(i))} ${i.un})`).join(', ') + '. Dê entrada no estoque ou ajuste as quantidades.', 'erro');
    dialogoConfirmar();
  },
});

/* ---- confirmação: forma de pagamento ---- */
function dialogoConfirmar() {
  const totalC = C.totais(paraCalculo()).totalC, rec = OPC.podeReceber, hoje = todayISO();
  const modos = [rec ? ['avista', 'À vista, recebido agora', 'O valor entra no caixa/banco hoje.'] : null, ['receber', 'À vista, a receber', 'Uma conta a receber com o vencimento escolhido.'], ['parcelado', 'Entrada + parcelas', 'Entrada (opcional) e o restante parcelado.']].filter(Boolean);
  modal(`✅ Confirmar venda nº ${nro(ED.numero)}`, `<form class="form" id="vmCf" novalidate>
    <div class="full vm-cf-total"><span>Total da venda</span><b>${brlC(totalC)}</b><small class="mut">${ED.itens.length} material(is) vão sair do estoque agora.</small></div>
    <fieldset class="full vm-modos"><legend class="sm mut">Como o cliente vai pagar?</legend>${modos.map((m, i) => `<label class="vm-modo"><input type="radio" name="modo" value="${m[0]}" ${i === 0 ? 'checked' : ''}><span><b>${m[1]}</b><small class="mut">${m[2]}</small></span></label>`).join('')}</fieldset>
    <label>Data da venda<input type="date" name="data" value="${hoje}" max="${hoje}"><span class="err" data-err="data"></span></label>
    <label data-m="receber">Vencimento<input type="date" name="vencUnico" value="${hoje}"><span class="err" data-err="entrada.vencimento"></span></label>
    <label data-m="parcelado">Entrada (R$)<input name="entrada" inputmode="decimal" placeholder="0,00"><span class="err" data-err="entrada.valor"></span></label>
    <label data-m="parcelado" class="vm-chk"><input type="checkbox" name="entradaRecebida" ${rec ? '' : 'disabled'}> Entrada recebida agora${rec ? '' : ' (seu perfil não baixa)'}</label>
    <label data-m="parcelado">Parcelas do restante<input type="number" name="parcelas" min="1" max="60" value="3"><span class="err" data-err="parcelas"></span></label>
    <label data-m="parcelado">1º vencimento<input type="date" name="primeiro" value="${addDays(hoje, 30)}"><span class="err" data-err="primeiroVencimento"></span></label>
    <label data-m="parcelado">Intervalo<select name="intervalo"><option value="mensal">Mensal</option><option value="dias">A cada N dias</option></select></label>
    <label data-m="parcelado dias">Dias entre parcelas<input type="number" name="dias" min="1" max="365" value="30"><span class="err" data-err="intervaloDias"></span></label>
    <label data-m="avista entrada">Recebido em<select name="bancoId">${OPC.bancos.map(b => `<option value="${esc(b.id)}">${esc(b.nome)}</option>`).join('')}</select></label>
    <label data-m="avista entrada">Forma<select name="forma">${['PIX', 'Dinheiro', 'Cartão de débito', 'Cartão de crédito', 'Transferência', 'Boleto', 'Cheque'].map(f => `<option>${f}</option>`).join('')}</select></label>
    <div class="full vm-previa" id="vmPrevia"></div></form>`,
    `<button class="btn ghost" data-close>Voltar</button><button class="btn green" id="vmCfOk">Confirmar venda</button>`, true);
  const fm = $('#vmCf');
  APP.camposBaixa(fm,OPC);
  const ler = () => {
    const modo = fm.modo.value, ent = pnum(fm.entrada.value), entC = typeof ent === 'number' && ent > 0 ? cents(ent) : 0, n = Math.max(1, Math.min(60, parseInt(fm.parcelas.value) || 1));
    return { modo, entC, n, recebida: modo === 'avista' || (modo === 'parcelado' && fm.entradaRecebida.checked) };
  };
  const atualizar = () => {
    const s = ler();
    fm.querySelectorAll('[data-m]').forEach(el => { const m = el.dataset.m.split(' '); let vis = m.includes(s.modo); if (m.includes('dias')) vis = s.modo === 'parcelado' && fm.intervalo.value === 'dias'; if (m.includes('entrada') && !m.includes(s.modo)) vis = s.modo === 'parcelado' && s.recebida && s.entC > 0; el.hidden = !vis; });
    let html = '';
    if (s.modo === 'avista') html = `Entra hoje no caixa: <b>${brlC(totalC)}</b>.`;
    else if (s.modo === 'receber') html = `Uma conta a receber de <b>${brlC(totalC)}</b> com vencimento em ${dt(fm.vencUnico.value)}.`;
    else {
      const rest = totalC - s.entC;
      if (rest < 0) html = '<span class="oc-verm">A entrada passa do total.</span>';
      else { const p = rest > 0 ? C.parcelas(rest, s.n) : []; html = `${s.entC ? `Entrada <b>${brlC(s.entC)}</b>${s.recebida ? ' (recebida agora)' : ''}` : 'Sem entrada'}${p.length ? ` + <b>${p.length}x</b> de ${p[0] === p[p.length - 1] ? brlC(p[0]) : `${brlC(p[0])} (última ${brlC(p[p.length - 1])})`}` : ''} = <b>${brlC(totalC)}</b>.`; }
    }
    $('#vmPrevia').innerHTML = html;
  };
  fm.addEventListener('input', atualizar); fm.addEventListener('change', atualizar); atualizar();
  const enviar = async () => {
    const s = ler(), b = $('#vmCfOk'), dat = fm.data.value, corpo = { versao: ED.versao, data: dat };
    if (s.modo === 'avista') corpo.entrada = { valor: totalC / 100, recebida: true, vencimento: dat, bancoId: fm.bancoId.value, forma: fm.forma.value };
    else if (s.modo === 'receber') corpo.entrada = { valor: totalC / 100, vencimento: fm.vencUnico.value };
    else { corpo.entrada = s.entC ? { valor: s.entC / 100, recebida: s.recebida, vencimento: dat, bancoId: fm.bancoId.value, forma: fm.forma.value } : null; corpo.parcelas = s.n; corpo.primeiroVencimento = fm.primeiro.value; corpo.intervalo = fm.intervalo.value; corpo.intervaloDias = parseInt(fm.dias.value) || 30; }
    b.disabled = true;
    try {
      if (corpo.entrada?.recebida) APP.validarBaixa(fm);
      await API.post(`/api/vendas-material/${ED.id}/confirmar`, corpo);
      closeModal(); await APP.reload(); await opcoes(true); ED = doServidor(await API.get('/api/vendas-material/' + ED.id)); render(); window.scrollTo(0, 0);
      toast('Venda confirmada: o material saiu do estoque e as contas a receber foram lançadas.');
    } catch (e) { b.disabled = false; if (e.erros && Object.keys(e.erros).length) { APP.mostrarErros(fm, e.erros); toast('Corrija os campos destacados.', 'erro'); } else falha(e); }
  };
  $('#vmCfOk').onclick = enviar; fm.onsubmit = e => { e.preventDefault(); enviar(); };
}
})();
/* Do estoque (movimentação "Venda") direto para a venda. */
APP.ACT.vmAbrirDoEstoque = id => { location.hash = '#/vendas-material'; setTimeout(() => APP.ACT.vmAbrir(id), 0); };
