/* Campos de escolha com pesquisa: digite qualquer parte do nome para achar o cadastro (fornecedor, categoria, obra, cliente, material…).
   O <select> original continua na tela, transparente, e é a fonte da verdade: quem lê `.value`, ouve `change`, troca as opções ou
   desabilita o campo segue funcionando sem saber desta camada. Todo select novo é tratado sozinho; `data-simples` deixa um de fora.
   Campos de texto com sugestões (`list=`) ganham a mesma lista, e continuam aceitando texto livre. */
(function () {
'use strict';
const CADASTRO = /(Id|mat|func|cat|obra|cliente|cli)$|^forma/i, MUITAS = 7, MAX = 100;
const norm = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const so = s => s.replace(/[^a-z0-9]/g, '');
/** Todas as palavras digitadas precisam aparecer, em qualquer ordem. Documento vale com ou sem pontuação. */
const acha = (texto, busca) => { const t = norm(texto), u = so(t); return norm(busca).split(/\s+/).filter(Boolean).every(p => t.includes(p) || (/\d/.test(p) && so(p) && u.includes(so(p)))); };
const chaveCampo = s => (s.name || s.dataset.lsf || s.dataset.sel || s.dataset.vm || s.dataset.oc || s.id || Object.keys(s.dataset)[0] || '').split(/[:.]/).pop();
const serve = s => !s.multiple && !s.closest('.bs, .pl-editor, [data-simples]') && (s.options.length > MUITAS || CADASTRO.test(chaveCampo(s)));

/* ---------- lista aberta (uma por vez) ---------- */
let aberta = null, seq = 0;
const fechar = () => aberta && aberta.fechar();
function posicionar(cx, campo) {
  const r = campo.getBoundingClientRect(), vv = window.visualViewport, alto = (vv ? vv.height + vv.offsetTop : innerHeight);
  if (!r.width || r.bottom < 0 || r.top > alto) return fechar();
  const abaixo = alto - r.bottom - 12, acima = r.top - 12, sobe = abaixo < 180 && acima > abaixo, larg = Math.min(Math.max(r.width, 240), document.documentElement.clientWidth - 16);
  cx.style.width = larg + 'px'; cx.style.left = Math.max(8, Math.min(r.left, document.documentElement.clientWidth - larg - 8)) + 'px';
  cx.style.maxHeight = Math.max(120, Math.min(300, sobe ? acima : abaixo)) + 'px';
  cx.style.top = sobe ? 'auto' : r.bottom + 4 + 'px'; cx.style.bottom = sobe ? innerHeight - r.top + 4 + 'px' : 'auto';
}
/** `c`: { input, opcoes() -> [{v,l,fixa,atual}], escolher(opcao), livre } */
function abrir(c, busca) {
  if (aberta && aberta.c === c) return aberta.filtrar(busca);
  fechar();
  const id = 'bs' + ++seq, cx = document.createElement('div'); let itens = [], ativo = -1;
  cx.className = 'bs-lista'; cx.id = id; cx.setAttribute('role', 'listbox'); (c.input.closest('dialog') || document.body).appendChild(cx);
  c.input.setAttribute('aria-expanded', 'true'); c.input.setAttribute('aria-controls', id);
  const marcar = i => {
    ativo = i; [...cx.querySelectorAll('.bs-op')].forEach((o, k) => { o.classList.toggle('on', k === i); if (k === i) o.scrollIntoView({ block: 'nearest' }); });
    if (i >= 0) c.input.setAttribute('aria-activedescendant', id + '-' + i); else c.input.removeAttribute('aria-activedescendant');
  };
  const filtrar = b => {
    const todas = c.opcoes(), lista = b ? todas.filter(o => o.fixa || (o.v !== '' && acha(o.l, b))) : todas;
    itens = lista.slice(0, MAX); aberta.busca = b || '';
    cx.innerHTML = itens.map((o, i) => `<div class="bs-op${o.v === '' && !o.fixa ? ' vazia' : ''}" role="option" id="${id}-${i}" data-i="${i}" aria-selected="${!!o.atual}">${APP.esc(o.l)}</div>`).join('') +
      (lista.length > MAX ? `<p class="bs-nota">Mostrando ${MAX} de ${lista.length}. Digite para reduzir.</p>` : '') + (b && !itens.some(o => !o.fixa) ? (c.livre ? '' : '<p class="bs-nota">Nada encontrado.</p>') : '');
    cx.hidden = !cx.innerHTML;
    marcar(b ? (c.livre ? -1 : itens.findIndex(o => !o.fixa)) : itens.findIndex(o => o.atual)); posicionar(cx, c.input);
  };
  const mexeu = e => { if (!cx.contains(e.target)) posicionar(cx, c.input); }, fora = e => { if (!cx.contains(e.target) && e.target !== c.input) fechar(); };
  aberta = {
    c, filtrar, busca: '', mover: d => { const n = itens.length; if (n) marcar(ativo < 0 ? (d > 0 ? 0 : n - 1) : (ativo + d + n) % n); }, atual: () => itens[ativo], unica: () => { const x = itens.filter(o => !o.fixa); return x.length === 1 ? x[0] : null; },
    fechar() {
      aberta = null; cx.remove(); c.input.setAttribute('aria-expanded', 'false'); c.input.removeAttribute('aria-controls'); c.input.removeAttribute('aria-activedescendant');
      removeEventListener('scroll', mexeu, true); removeEventListener('resize', mexeu); window.visualViewport?.removeEventListener('resize', mexeu); document.removeEventListener('pointerdown', fora, true);
    },
  };
  addEventListener('scroll', mexeu, true); addEventListener('resize', mexeu); window.visualViewport?.addEventListener('resize', mexeu); document.addEventListener('pointerdown', fora, true);
  cx.addEventListener('mousedown', e => e.preventDefault()); // o foco fica no campo
  cx.addEventListener('click', e => { const o = e.target.closest('.bs-op'); if (o) { const x = itens[+o.dataset.i]; fechar(); c.escolher(x); } });
  filtrar(busca);
}
function teclado(c) {
  c.input.addEventListener('keydown', e => {
    const ab = aberta && aberta.c === c;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (ab) aberta.mover(e.key === 'ArrowDown' ? 1 : -1); else abrir(c, ''); }
    else if (e.key === 'Enter' && ab) { const o = aberta.atual(); if (o || !c.livre) { e.preventDefault(); e.stopPropagation(); } fechar(); if (o) c.escolher(o); else c.sair?.(); }
    else if (e.key === 'Escape' && ab) { e.preventDefault(); e.stopPropagation(); fechar(); c.sair?.(); }
  });
}
const preparar = i => { i.autocomplete = 'off'; i.setAttribute('role', 'combobox'); i.setAttribute('aria-autocomplete', 'list'); i.setAttribute('aria-expanded', 'false'); };

/* ---------- <select> ---------- */
const VAL = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value'), IDX = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'selectedIndex');
function melhorar(s) {
  const tinhaFoco = document.activeElement === s, cx = document.createElement('span'), input = document.createElement('input');
  cx.className = 'bs'; input.type = 'text'; input.className = 'bs-in'; input.spellcheck = false; preparar(input);
  if (s.getAttribute('aria-label')) input.setAttribute('aria-label', s.getAttribute('aria-label'));
  if (s.style.cssText) cx.style.cssText = s.style.cssText;
  s.before(cx); cx.append(input, s); s.tabIndex = -1; s.setAttribute('aria-hidden', 'true');
  let escrito = false; // há texto digitado ainda não escolhido
  const vazia = o => !o || (o.value === '' && !/^\+/.test(o.text));
  const mostrar = () => {
    const o = s.options[IDX.get.call(s)], t = vazia(o) ? '' : o.text;
    if (input.value !== t) input.value = t; if (input.defaultValue !== t) input.defaultValue = t;
    input.placeholder = vazia(o) ? (o ? o.text : 'Selecione') : 'Digite para procurar'; input.title = t; input.disabled = s.disabled; input.required = false; escrito = false;
  };
  const c = {
    input,
    opcoes: () => [...s.options].filter(o => !o.disabled && !o.hidden).map(o => ({ v: o.value, l: o.text, o, atual: o.selected, fixa: /^\+/.test(o.text) })),
    escolher(x) { const mudou = !x.o.selected; if (mudou) x.o.selected = true; mostrar(); if (mudou) { s.dispatchEvent(new Event('input', { bubbles: true })); s.dispatchEvent(new Event('change', { bubbles: true })); } if (input.isConnected && document.activeElement === input) input.select(); },
    sair: mostrar,
  };
  for (const [k, d] of [['value', VAL], ['selectedIndex', IDX]]) Object.defineProperty(s, k, { configurable: true, get: () => d.get.call(s), set: v => { d.set.call(s, v); mostrar(); } });
  s.focus = o => input.focus(o);
  s.addEventListener('change', mostrar);
  new MutationObserver(() => { if (!escrito) mostrar(); }).observe(s, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['disabled', 'selected'] });
  s.form?.addEventListener('reset', () => setTimeout(mostrar));
  input.addEventListener('input', e => { e.stopPropagation(); escrito = true; abrir(c, input.value.trim()); });
  input.addEventListener('change', e => e.stopPropagation());
  input.addEventListener('focus', () => { if (!escrito) mostrar(); input.select(); });
  input.addEventListener('click', () => { if (!(aberta && aberta.c === c)) abrir(c, ''); });
  input.addEventListener('blur', () => {
    const ab = aberta && aberta.c === c, unica = ab && aberta.busca && aberta.unica(); if (ab) fechar();
    if (!escrito) return;
    const nada = !input.value.trim() && [...s.options].find(o => vazia(o) && !o.disabled);
    if (unica) c.escolher({ o: unica.o }); else if (nada) c.escolher({ o: nada }); else mostrar();
  });
  teclado(c); mostrar(); if (tinhaFoco) input.focus();
}

/* ---------- <input list> ---------- */
function sugerir(i) {
  const dl = document.getElementById(i.getAttribute('list')); if (!dl) return;
  i.dataset.sugestoes = dl.id; i.removeAttribute('list'); preparar(i);
  const c = {
    input: i, livre: true,
    opcoes: () => [...(document.getElementById(i.dataset.sugestoes)?.options || [])].map(o => ({ v: o.value, l: o.value, atual: o.value === i.value })),
    escolher(x) { i.value = x.v; i.dispatchEvent(new Event('input', { bubbles: true })); fechar(); i.dispatchEvent(new Event('change', { bubbles: true })); },
  };
  i.addEventListener('input', e => { if (e.isTrusted) abrir(c, i.value.trim()); });
  i.addEventListener('click', () => { if (!i.readOnly && !(aberta && aberta.c === c)) abrir(c, ''); });
  i.addEventListener('blur', () => { if (aberta && aberta.c === c) fechar(); });
  teclado(c);
}

function varrer(raiz) {
  if (raiz.nodeType !== 1) return;
  const s = raiz.matches('select') ? [raiz] : raiz.querySelectorAll('select'), l = raiz.matches('input[list]') ? [raiz] : raiz.querySelectorAll('input[list]');
  for (const x of s) if (serve(x)) melhorar(x);
  for (const x of l) if (!x.closest('.pl-editor')) sugerir(x);
}
new MutationObserver(ms => {
  for (const m of ms) {
    for (const n of m.addedNodes) if (n.isConnected) varrer(n);
    if (m.target.nodeName === 'SELECT' && m.target.isConnected && serve(m.target)) melhorar(m.target); // ganhou opções depois
  }
  if (aberta && !aberta.c.input.isConnected) fechar();
}).observe(document.body, { childList: true, subtree: true });
varrer(document.body);
APP.achaTexto = acha;
})();
