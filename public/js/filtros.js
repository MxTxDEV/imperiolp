/* Barra de filtros das listas de cadastro (listPage): busca digitada na própria lista e filtros em janelinhas.
   - Escolha (situação, tipo, obra, motorista…): várias opções de uma vez, com caixa para digitar e achar a opção.
   - Texto (cidade, bairro, marca…): sugere os valores já cadastrados e aceita "contém".
   - Números e dinheiro: mínimo e máximo. Datas: de/até com atalhos.
   - "+ Filtro" libera qualquer campo do cadastro; "Limpar filtros" zera tudo.
   O servidor (crud.js) é quem filtra: aqui só se montam os parâmetros (`campo=a|b`, `_min/_max`, `_de/_ate`, `_txt`). */
(function () {
'use strict';
const { esc, dt, num, can, debounce } = APP;
const VAZIO = '__vazio';
const ESCOLHA = new Set(['enum', 'ref', 'bool']), FAIXA = new Set(['int', 'num', 'money']), TEXTO = new Set(['text', 'uf', 'email']);
const SUF = ['', '_de', '_ate', '_min', '_max', '_txt'];
const hoje = () => APP.todayISO();
const somaDias = (iso, n) => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
const ICONE_BUSCA = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>';

/** Descrição de um campo filtrável: o do cadastro, com o que a tela mandou por cima (rótulo, opções). */
function campo(ent, k, extra) {
  const d = APP.META.entidades[ent].campos[k] || {};
  const f = Object.assign({ k }, d, extra || {});
  if (!f.t || (extra && extra.opcoes)) f.t = extra && extra.ref ? 'ref' : 'enum';
  if (!f.label) f.label = k;
  return f;
}
function filtraveis(ent) {
  return Object.entries(APP.META.entidades[ent].campos).filter(([, d]) => !d.virtual && !(d.perm && !can(d.perm)) &&
    (ESCOLHA.has(d.t) || FAIXA.has(d.t) || d.t === 'date' || (TEXTO.has(d.t) && !d.readonly)) &&
    !(d.t === 'ref' && !APP.refOpts(d.ref).length)).map(([k]) => k);
}
function opcoes(f) {
  if (f.t === 'bool') return [{ v: '1', l: 'Sim' }, { v: '0', l: 'Não' }];
  const base = f.t === 'ref' ? APP.refOpts(f.ref) : (f.opcoes || []).map(o => ({ v: o, l: o }));
  return f.obrig || (f.t === 'enum' && !f.vazio) ? base : [...base, { v: VAZIO, l: '(sem ' + f.label.toLowerCase() + ')' }];
}
const ativo = (F, k) => SUF.some(s => F[k + s] !== undefined && F[k + s] !== '');
const chaveDe = p => p.replace(/_(de|ate|min|max|txt)$/, '');
const fmtFaixa = (f, v) => (f.t === 'money' ? 'R$ ' : '') + num(v);
function resumo(f, F) {
  const p = [], v = F[f.k];
  if (v) {
    const vals = String(v).split('|'), ops = ESCOLHA.has(f.t) ? opcoes(f) : [];
    const nome = x => x === VAZIO ? '(vazio)' : (ops.find(o => String(o.v) === x) || {}).l || x;
    p.push(nome(vals[0]) + (vals.length > 1 ? ' +' + (vals.length - 1) : ''));
  }
  if (F[f.k + '_txt']) p.push('contém “' + F[f.k + '_txt'] + '”');
  const de = F[f.k + '_de'], ate = F[f.k + '_ate'];
  if (de && ate) p.push(dt(de) + ' a ' + dt(ate)); else if (de) p.push('desde ' + dt(de)); else if (ate) p.push('até ' + dt(ate));
  const mi = F[f.k + '_min'], ma = F[f.k + '_max'];
  if (mi !== undefined && mi !== '' && ma !== undefined && ma !== '') p.push(fmtFaixa(f, mi) + ' a ' + fmtFaixa(f, ma));
  else if (mi !== undefined && mi !== '') p.push('≥ ' + fmtFaixa(f, mi)); else if (ma !== undefined && ma !== '') p.push('≤ ' + fmtFaixa(f, ma));
  return p.join(', ');
}

/** HTML da barra. `cfg.filtros` são os filtros que aparecem sempre; os outros entram por "+ Filtro". */
APP.barraFiltros = (ent, cfg, st, sub) => {
  const E = APP.META.entidades[ent], F = st.filtros, base = (cfg.filtros || []).map(x => typeof x === 'string' ? { k: x } : x);
  st.extras = st.extras || [];
  const usados = Object.keys(F).filter(p => F[p] !== '' && F[p] !== undefined).map(chaveDe);
  const keys = [...new Set([...base.map(b => b.k), ...st.extras, ...usados])].filter(k => E.campos[k] || base.some(b => b.k === k));
  const chips = keys.map(k => {
    const f = campo(ent, k, base.find(b => b.k === k)), r = resumo(f, F);
    return `<button type="button" class="fb-chip${r ? ' on' : ''}" data-fb="abrir:${esc(k)}" aria-haspopup="dialog" aria-expanded="false">${esc(f.label)}${r ? ': <b>' + esc(r) + '</b>' : ''}<span class="fb-seta" aria-hidden="true">▾</span></button>`;
  }).join('');
  const mais = filtraveis(ent).some(k => !keys.includes(k));
  const algum = keys.some(k => ativo(F, k)) || !!APP.state.q;
  const dica = (E.busca || []).slice(0, 4).join(', ').toLowerCase();
  return `<div class="fb" data-fb-ent="${ent}">
  <div class="fb-linha">
    <label class="fb-busca">${ICONE_BUSCA}<input type="search" class="fb-q" data-fb-q="${ent}" value="${esc(APP.state.q || '')}" placeholder="Buscar em ${esc(E.plural.toLowerCase())}${dica ? ' (' + esc(dica) + '…)' : ''}" aria-label="Buscar em ${esc(E.plural)}" autocomplete="off" enterkeyhint="search"></label>
    <span class="fb-total" role="status">${esc(sub)}</span>
  </div>
  <div class="fb-chips">${chips}${mais ? '<button type="button" class="fb-chip fb-mais" data-fb="mais" aria-haspopup="dialog">+ Filtro</button>' : ''}${E.arquivavel ? `<button type="button" class="fb-chip${st.arq === '1' ? ' on' : ''}" data-ls="arq:${ent}" aria-pressed="${st.arq === '1'}">🗄 Arquivados</button>` : ''}${algum ? '<button type="button" class="fb-limpar" data-fb="limpar">Limpar filtros</button>' : ''}</div>
</div>`;
};

/* ---------- janelinha (popover) ---------- */
let pop = null, fecharPop = () => {};
function fechar() { fecharPop(); }
function posicionar(el, ancora) {
  document.body.appendChild(el);
  if (window.matchMedia('(max-width: 640px)').matches) { el.classList.add('fb-pop-sheet'); return; }
  const r = ancora.getBoundingClientRect(), w = el.offsetWidth;
  el.style.top = (r.bottom + window.scrollY + 6) + 'px';
  el.style.left = Math.max(8, Math.min(r.left + window.scrollX, window.scrollX + document.documentElement.clientWidth - w - 8)) + 'px';
}
function abrirPop(ancora, html, ligar) {
  fechar();
  pop = document.createElement('div'); pop.className = 'fb-pop'; pop.setAttribute('role', 'dialog'); pop.innerHTML = html;
  posicionar(pop, ancora); ancora.setAttribute('aria-expanded', 'true');
  const fora = e => { if (pop && !pop.contains(e.target) && !ancora.contains(e.target)) fechar(); };
  const tecla = e => { if (e.key === 'Escape') { fechar(); ancora.focus(); } };
  setTimeout(() => document.addEventListener('mousedown', fora), 0); document.addEventListener('keydown', tecla);
  fecharPop = () => { document.removeEventListener('mousedown', fora); document.removeEventListener('keydown', tecla); ancora.setAttribute('aria-expanded', 'false'); if (pop) pop.remove(); pop = null; fecharPop = () => {}; };
  ligar(pop);
  const foco = pop.querySelector('[data-foco]') || pop.querySelector('input,button'); if (foco) foco.focus();
}
const cab = titulo => `<div class="fb-pop-h"><b>${esc(titulo)}</b><button type="button" class="fb-x" data-fbp="fechar" aria-label="Fechar">×</button></div>`;
const rodape = removivel => `<div class="fb-pop-f">${removivel ? '<button type="button" class="fb-lnk" data-fbp="remover">Remover filtro</button>' : ''}<span></span><button type="button" class="btn ghost sm" data-fbp="limpar">Limpar</button><button type="button" class="btn sm" data-fbp="aplicar">Aplicar</button></div>`;

function aplicar(ent, f, valores) {
  const st = APP.listState(ent);
  for (const s of SUF) delete st.filtros[f.k + s];
  for (const [p, v] of Object.entries(valores)) if (v !== '' && v !== undefined && v !== null) st.filtros[f.k + p] = String(v);
  st.pagina = 1; fechar(); APP.render();
}
function janelaFiltro(ent, k, ancora) {
  const st = APP.listState(ent), cfg = APP.lists[ent] || {}, base = (cfg.filtros || []).map(x => typeof x === 'string' ? { k: x } : x);
  const f = campo(ent, k, base.find(b => b.k === k)), F = st.filtros, removivel = !base.some(b => b.k === k);
  let corpo;
  if (ESCOLHA.has(f.t) || TEXTO.has(f.t)) {
    corpo = `<input type="search" class="fb-pop-q" data-foco placeholder="${TEXTO.has(f.t) ? 'Digite para procurar ou filtrar por trecho…' : 'Digite para procurar…'}" aria-label="Procurar ${esc(f.label)}" autocomplete="off">
      ${TEXTO.has(f.t) ? '<label class="fb-op fb-contem" hidden><input type="checkbox" data-contem> <span></span></label>' : ''}
      <div class="fb-ops" role="group" aria-label="${esc(f.label)}"></div><p class="fb-vazio mut sm" hidden>Nada encontrado.</p>`;
  } else if (FAIXA.has(f.t)) {
    corpo = `<div class="fb-faixa"><label>Mínimo${f.t === 'money' ? ' (R$)' : ''}<input type="number" step="any" inputmode="decimal" data-min data-foco value="${esc(F[k + '_min'] || '')}"></label><label>Máximo${f.t === 'money' ? ' (R$)' : ''}<input type="number" step="any" inputmode="decimal" data-max value="${esc(F[k + '_max'] || '')}"></label></div>`;
  } else {
    const h = hoje(), ano = h.slice(0, 4), mes = h.slice(0, 7);
    const atalhos = [['Vencidos', '', somaDias(h, -1)], ['Próximos 30 dias', h, somaDias(h, 30)], ['Últimos 30 dias', somaDias(h, -30), h], ['Este mês', mes + '-01', somaDias(somaDias(mes + '-28', 4).slice(0, 8) + '01', -1)], ['Este ano', ano + '-01-01', ano + '-12-31']];
    corpo = `<div class="fb-faixa"><label>De<input type="date" data-de data-foco value="${esc(F[k + '_de'] || '')}"></label><label>Até<input type="date" data-ate value="${esc(F[k + '_ate'] || '')}"></label></div>
      <div class="fb-atalhos">${atalhos.map(([l, de, ate]) => `<button type="button" class="fb-chip" data-de="${de}" data-ate="${ate}">${l}</button>`).join('')}</div>`;
  }
  abrirPop(ancora, cab(f.label) + corpo + rodape(removivel), el => {
    el.setAttribute('aria-label', 'Filtrar por ' + f.label);
    const marcados = new Set(F[k] ? String(F[k]).split('|') : []);
    let contem = F[k + '_txt'] || '';
    const lista = el.querySelector('.fb-ops'), q = el.querySelector('.fb-pop-q'), vazio = el.querySelector('.fb-vazio'), contemBox = el.querySelector('.fb-contem');
    const linha = o => `<label class="fb-op"><input type="checkbox" value="${esc(o.v)}" ${marcados.has(String(o.v)) ? 'checked' : ''}><span>${esc(o.l)}</span>${o.n ? `<small>${o.n}</small>` : ''}</label>`;
    const norm = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const desenhar = itens => {
      // os já marcados ficam sempre visíveis, no topo
      const vistos = new Set(itens.map(o => String(o.v)));
      const fixos = [...marcados].filter(v => !vistos.has(v)).map(v => ({ v, l: v === VAZIO ? '(vazio)' : (opcoes(f).find(o => String(o.v) === v) || {}).l || v }));
      const todos = [...fixos, ...itens];
      lista.innerHTML = todos.map(linha).join(''); vazio.hidden = todos.length > 0;
    };
    if (lista && ESCOLHA.has(f.t)) {
      const ops = opcoes(f), filtra = () => { const t = norm(q.value.trim()); desenhar(t ? ops.filter(o => norm(o.l).includes(t)) : ops); };
      q.oninput = filtra; filtra();
    } else if (lista) {
      const carregar = debounce(async () => {
        const t = q.value.trim();
        if (contemBox) { contemBox.hidden = !t; contemBox.querySelector('span').textContent = 'Tudo que contém “' + t + '”'; contemBox.querySelector('input').checked = !!t && contem === t; }
        try { desenhar((await API.get(`/api/${ent}/valores`, { campo: k, q: t })).map(o => ({ v: o.v, l: o.v, n: o.n }))); } catch (e) { lista.innerHTML = `<p class="mut sm">${esc(e.message)}</p>`; }
      }, 220);
      if (contem) q.value = contem;
      q.oninput = carregar; carregar();
      contemBox.querySelector('input').onchange = e => { contem = e.target.checked ? q.value.trim() : ''; };
    }
    if (lista) lista.onchange = e => { const c = e.target; if (c.type !== 'checkbox') return; if (c.checked) marcados.add(c.value); else marcados.delete(c.value); };
    el.querySelectorAll('.fb-atalhos [data-ate]').forEach(b => { b.onclick = () => { el.querySelector('[data-de]').value = b.dataset.de; el.querySelector('input[data-ate]').value = b.dataset.ate; }; });
    const valores = () => {
      if (lista) return { '': [...marcados].join('|'), _txt: TEXTO.has(f.t) ? contem : '' };
      if (FAIXA.has(f.t)) return { _min: el.querySelector('[data-min]').value, _max: el.querySelector('[data-max]').value };
      return { _de: el.querySelector('input[data-de]').value, _ate: el.querySelector('input[data-ate]').value };
    };
    el.addEventListener('click', e => {
      const a = e.target.closest('[data-fbp]')?.dataset.fbp; if (!a) return;
      if (a === 'fechar') fechar();
      else if (a === 'aplicar') aplicar(ent, f, valores());
      else if (a === 'limpar') aplicar(ent, f, {});
      else if (a === 'remover') { st.extras = (st.extras || []).filter(x => x !== k); aplicar(ent, f, {}); }
    });
    el.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.tagName === 'INPUT' && e.target.type !== 'checkbox') { e.preventDefault(); if (lista && e.target === q && TEXTO.has(f.t) && q.value.trim() && !marcados.size) contem = q.value.trim(); aplicar(ent, f, valores()); } });
  });
}
function janelaMais(ent, ancora) {
  const st = APP.listState(ent), E = APP.META.entidades[ent];
  const mostrados = new Set([...((APP.lists[ent] || {}).filtros || []).map(x => typeof x === 'string' ? x : x.k), ...(st.extras || [])]);
  const livres = filtraveis(ent).filter(k => !mostrados.has(k)).map(k => ({ k, l: E.campos[k].label })).sort((a, b) => a.l.localeCompare(b.l, 'pt-BR'));
  abrirPop(ancora, cab('Filtrar por…') + '<input type="search" class="fb-pop-q" data-foco placeholder="Procurar campo…" aria-label="Procurar campo" autocomplete="off"><div class="fb-campos"></div>', el => {
    const q = el.querySelector('.fb-pop-q'), box = el.querySelector('.fb-campos');
    const norm = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const desenhar = () => { const t = norm(q.value.trim()); box.innerHTML = livres.filter(c => norm(c.l).includes(t)).map(c => `<button type="button" class="fb-campo" data-k="${esc(c.k)}">${esc(c.l)}</button>`).join('') || '<p class="mut sm">Nenhum campo.</p>'; };
    q.oninput = desenhar; desenhar();
    el.addEventListener('click', e => {
      if (e.target.closest('[data-fbp="fechar"]')) return fechar();
      const b = e.target.closest('[data-k]'); if (!b) return;
      st.extras = [...(st.extras || []), b.dataset.k]; APP._fbAbrir = { ent, k: b.dataset.k }; fechar(); APP.render();
    });
    q.addEventListener('keydown', e => { if (e.key === 'Enter') { const b = box.querySelector('[data-k]'); if (b) b.click(); } });
  });
}

/* ---------- eventos ---------- */
document.addEventListener('click', e => {
  const b = e.target.closest('[data-fb]'); if (!b) return;
  const ent = (b.closest('[data-fb-ent]') || document.querySelector('[data-fb-ent]'))?.dataset.fbEnt; if (!ent) return;
  const [a, k] = b.dataset.fb.split(':');
  if (a === 'abrir') { if (pop && b.getAttribute('aria-expanded') === 'true') return fechar(); janelaFiltro(ent, k, b); }
  else if (a === 'mais') janelaMais(ent, b);
  else if (a === 'limpar') {
    const st = APP.listState(ent); st.filtros = {}; st.pagina = 1; APP.state.q = ''; const top = document.querySelector('#q'); if (top) top.value = ''; fechar(); APP.render();
  }
});
const buscar = debounce(inp => {
  const ent = inp.dataset.fbQ, st = APP.listState(ent);
  APP.state.q = inp.value; const top = document.querySelector('#q'); if (top) top.value = inp.value;
  st.pagina = 1; APP._fbFoco = { ent, pos: inp.selectionStart }; APP.render();
}, 300);
document.addEventListener('input', e => { if (e.target.matches && e.target.matches('.fb-q')) buscar(e.target); });
// Depois de cada desenho: devolve o foco à busca (a lista é redesenhada a cada letra) e abre o filtro recém-adicionado.
APP.hooks.push(() => {
  fechar();
  const barra = document.querySelector('.fb');
  const topo = document.querySelector('.search'); if (barra && topo) topo.hidden = true; // render() reexibe nas outras telas
  if (APP._fbFoco) { const i = document.querySelector(`.fb-q[data-fb-q="${APP._fbFoco.ent}"]`); if (i) { i.focus(); const p = Math.min(APP._fbFoco.pos ?? i.value.length, i.value.length); i.setSelectionRange(p, p); } APP._fbFoco = null; }
  if (APP._fbAbrir) { const { ent, k } = APP._fbAbrir; APP._fbAbrir = null; const b = document.querySelector(`[data-fb-ent="${ent}"] [data-fb="abrir:${k}"]`); if (b) janelaFiltro(ent, k, b); }
});
})();
