/* Aparência: ícones (emoji, linha ou nenhum), cantos, espessura e família da letra.
   Só apresentação. As escolhas ficam neste navegador (como o tema claro/escuro) e viram atributos em <html>;
   o CSS (aparencia.css) faz o resto. Carrega no <head> para a página já nascer com o visual escolhido. */
(function () {
'use strict';
const KEY = 'imperio_aparencia';
const OPC = {
  icones: [['emoji', 'Emoji'], ['linha', 'Linha'], ['nenhum', 'Sem ícones']],
  cantos: [['quadrado', 'Quadrado'], ['pouco', 'Pouco arredondado'], ['medio', 'Médio'], ['redondo', 'Arredondado']],
  peso: [['extrafina', 'Extrafina'], ['fina', 'Fina'], ['normal', 'Normal'], ['grossa', 'Grossa'], ['extragrossa', 'Extragrossa']],
  fonte: [['padrao', 'Padrão'], ['inter', 'Inter'], ['outfit', 'Outfit'], ['manrope', 'Manrope']],
};
const PADRAO = { icones: 'emoji', cantos: 'pouco', peso: 'normal', fonte: 'padrao' };
const PRESETS = [
  ['Moderno', 'ícones em linha, cantos discretos, letra fina', { icones: 'linha', cantos: 'pouco', peso: 'fina', fonte: 'outfit' }],
  ['Clássico', 'como era antes: emoji, cantos redondos', { icones: 'emoji', cantos: 'redondo', peso: 'normal', fonte: 'padrao' }],
];
const valido = (k, v) => OPC[k].some(o => o[0] === v);
let pref = Object.assign({}, PADRAO);
try { const s = JSON.parse(localStorage.getItem(KEY)) || {}; for (const k in OPC) if (valido(k, s[k])) pref[k] = s[k]; } catch (e) { /* sem armazenamento: usa o padrão */ }
function aplicar() { const h = document.documentElement; for (const k in OPC) h.dataset[k] = pref[k]; }
function salvar() { try { localStorage.setItem(KEY, JSON.stringify(pref)); } catch (e) { /* ignora */ } }
aplicar();

/* ---------- ícones em linha (24×24, traço fino, mesma linguagem do caminhãozinho da tela de Módulos) ---------- */
const P = (...d) => d.map(x => `<path d="${x}"/>`).join('');
const C = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}"/>`;
const R = (x, y, w, h, rx = 2) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}"/>`;
const DOC = P('M7 3h7l5 5v13H7z', 'M14 3v5h5', 'M10 13h6', 'M10 17h6');
const CAL = R(4, 5, 16, 15) + P('M4 10h16', 'M8 3v4', 'M16 3v4');
const SOBE = P('M3 17l6-6 4 3 8-8', 'M15 6h6v6');
const OLHO = P('M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z') + C(12, 12, 3);
const LINHA = {
  '✏': P('M4 20h4L19 9l-4-4L4 16z', 'M13.5 6.5l4 4'),
  '✅': C(12, 12, 9) + P('M8 12.5l2.7 2.7L16 9.5'),
  '✔': P('M5 12.5l4.5 4.5L19 7'),
  '⚠': P('M12 3.5l9.5 16.5h-19z', 'M12 10v4.5', 'M12 17.3v.2'),
  '❗': P('M12 4v11', 'M12 19.3v.2'),
  '⏰': C(12, 13, 8) + P('M12 9v4l2.5 2', 'M5 3.5L2.5 6', 'M19 3.5L21.5 6'),
  '⚙': C(12, 12, 6.5) + C(12, 12, 2.5) + P('M12 2.5v3', 'M12 18.5v3', 'M2.5 12h3', 'M18.5 12h3', 'M5.3 5.3l2.1 2.1', 'M16.6 16.6l2.1 2.1', 'M5.3 18.7l2.1-2.1', 'M16.6 7.4l2.1-2.1'),
  '⚡': P('M13 2L4.5 13.5H11L10 22l8.5-11.5H12z'),
  '✨': P('M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z', 'M19 16v4', 'M17 18h4'),
  '💵': R(2.5, 6, 19, 12) + C(12, 12, 2.5) + P('M6 9.5v.1', 'M18 14.5v.1'),
  '💳': R(3, 5.5, 18, 13) + P('M3 10h18', 'M7 15h3'),
  '💰': P('M9 3.5h6l-1.6 3h-2.8z', 'M10.6 6.5C6.5 8.5 5 12.3 5 15c0 3 3 5.5 7 5.5s7-2.5 7-5.5c0-2.7-1.5-6.5-5.6-8.5', 'M12 11v6', 'M10 13h3.2a1.2 1.2 0 0 1 0 2.4H10'),
  '💸': R(2.5, 7, 13, 9) + C(9, 11.5, 2) + P('M17 11.5h5', 'M19.5 9l2.5 2.5L19.5 14'),
  '🏦': P('M3 9.5L12 4l9 5.5', 'M4 9.5h16', 'M6 10v7', 'M10 10v7', 'M14 10v7', 'M18 10v7', 'M3 20h18'),
  '📥': P('M4 14v5h16v-5', 'M12 4v10', 'M8 10l4 4 4-4'),
  '📤': P('M4 14v5h16v-5', 'M12 14V4', 'M8 8l4-4 4 4'),
  '🗄': R(3, 4, 18, 5, 1) + P('M5 9v11h14V9', 'M10 13h4'),
  '🗑': P('M4 7h16', 'M9 7V4h6v3', 'M6 7l1 13h10l1-13', 'M10 11v6', 'M14 11v6'),
  '👷': P('M5 14a7 7 0 0 1 14 0', 'M3.5 14h17', 'M12 7v3', 'M9 8.5v2', 'M15 8.5v2', 'M7 17a5 5 0 0 0 10 0'),
  '📦': P('M12 3l8 4.5v9L12 21l-8-4.5v-9z', 'M4 7.5l8 4.5 8-4.5', 'M12 12v9'),
  '🏠': P('M3.5 11L12 4l8.5 7', 'M6 9.5V20h12V9.5', 'M10 20v-5h4v5'),
  '🏗': P('M6 21V4h13', 'M6 7.5L9.5 4', 'M16 4v3.5', 'M3 21h7') + R(14.5, 7.5, 3, 2.5, .5) + P('M13 21v-6h7v6'),
  '🏢': R(5, 3, 14, 18, 1) + P('M9 7h1', 'M14 7h1', 'M9 11h1', 'M14 11h1', 'M9 15h1', 'M14 15h1', 'M11 21v-3h2v3'),
  '🤝': P('M2.5 10.5L6.5 6.5l4 2.5', 'M21.5 10.5l-4-4-5.5 3.5-3 2.5a1.5 1.5 0 0 0 2 2l2.5-1.5', 'M5 12l5 5.5c.8.9 2.2.9 3 0l5.5-6'),
  '🛒': P('M3 4h2.2l2.3 11h10.2l2.1-8H6.4') + C(9.5, 19, 1.4) + C(17, 19, 1.4),
  '🧮': R(5, 3, 14, 18) + R(8, 6, 8, 4, 1) + P('M8.5 14h.1', 'M12 14h.1', 'M15.5 14h.1', 'M8.5 17.5h.1', 'M12 17.5h.1', 'M15.5 17.5h.1'),
  '📅': CAL, '🗓': CAL, '📆': CAL,
  '📉': P('M3 7l6 6 4-3 8 7', 'M21 12v5h-5'),
  '📈': SOBE, '🚀': SOBE,
  '📊': P('M4 20h16', 'M7 20v-8', 'M12 20V6', 'M17 20v-5'),
  '🔻': P('M6 9h12l-6 8z'), '🔺': P('M6 15h12l-6-8z'),
  '🧩': R(4, 4, 7, 7, 1.5) + R(13, 4, 7, 7, 1.5) + R(4, 13, 7, 7, 1.5) + R(13, 13, 7, 7, 1.5),
  '🔖': P('M7 3h10v18l-5-4-5 4z'),
  '🏷': P('M3 12V4h8l10 10-8 8z') + C(7.5, 8, 1.2),
  '🧾': P('M6 3h12v18l-2-1.5-2 1.5-2-1.5-2 1.5-2-1.5L6 21z', 'M9 8h6', 'M9 12h6', 'M9 16h4'),
  '📓': R(5, 3, 14, 18) + P('M9 3v18', 'M12 8h4', 'M12 12h4'),
  '📑': DOC, '📃': DOC,
  '📋': R(6, 5, 12, 16) + R(9, 3, 6, 4, 1) + P('M9 11h6', 'M9 15h4'),
  '📎': P('M20 11.5l-8.4 8.4a5 5 0 0 1-7-7l8.6-8.6a3.4 3.4 0 0 1 4.8 4.8l-8.5 8.5a1.8 1.8 0 0 1-2.6-2.6L15 7.4'),
  '📐': P('M4 20V4l16 16z', 'M8 16v-4l4 4z'),
  '🪪': R(3, 5, 18, 14) + C(9, 11, 2) + P('M6 16a3 3 0 0 1 6 0', 'M14.5 10h4', 'M14.5 14h3'),
  '👁': OLHO, '🙈': OLHO + P('M3 3l18 18'),
  '🔒': R(5, 11, 14, 10) + P('M8 11V7.5a4 4 0 0 1 8 0V11'),
  '🔔': P('M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15z', 'M10 21a2 2 0 0 0 4 0'),
  '🔍': C(11, 11, 7) + P('M20 20l-4-4'),
  '🔄': P('M20 11a8 8 0 0 0-14.3-4.9L4 8', 'M4 3v5h5', 'M4 13a8 8 0 0 0 14.3 4.9L20 16', 'M20 21v-5h-5'),
  '💾': P('M5 3h11l3 3v15H5z', 'M8 3v5h7V3', 'M8 21v-7h8v7'),
  '🖨': P('M7 9V3h10v6', 'M7 17H4v-8h16v8h-3') + R(7, 14, 10, 7, 1),
  '💡': P('M9 18h6', 'M10 21h4', 'M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0 0 12 3z'),
  '🧠': P('M9 18h6', 'M10 21h4', 'M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0 0 12 3z'),
  '🔮': C(12, 10.5, 6.5) + P('M7 21h10', 'M8.5 16.5L7 21', 'M15.5 16.5L17 21', 'M10 8.5a2.5 2.5 0 0 1 2.5-1.5'),
  '🎯': C(12, 12, 9) + C(12, 12, 5) + C(12, 12, 1.2),
  '🐢': P('M4 17a8 8 0 0 1 16 0', 'M12 17l-3.5-4.5', 'M4 17h16'),
  '💎': P('M6 3.5h12l3.5 5.5L12 21 2.5 9z', 'M2.5 9h19', 'M9 3.5L7.5 9 12 21l4.5-12L15 3.5'),
  '👤': C(12, 8, 4) + P('M4 21a8 8 0 0 1 16 0'),
  '👥': C(9, 8, 3.5) + P('M2.5 20a6.5 6.5 0 0 1 13 0', 'M15.5 4.6a3.5 3.5 0 0 1 0 6.8', 'M18 14a6.5 6.5 0 0 1 3.5 6'),
  '🏖': C(12, 12, 4) + P('M12 2.5v2.5', 'M12 19v2.5', 'M2.5 12H5', 'M19 12h2.5', 'M5.3 5.3l1.8 1.8', 'M16.9 16.9l1.8 1.8', 'M5.3 18.7l1.8-1.8', 'M16.9 7.1l1.8-1.8'),
  '🚚': P('M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2', 'M15 18H9', 'M19 18h2a1 1 0 0 0 1-1v-3.6a1 1 0 0 0-.2-.6l-3.5-4.4a1 1 0 0 0-.8-.4H14') + C(17, 18, 2) + C(7, 18, 2),
  '🌗': C(12, 12, 9) + P('M12 3a9 9 0 0 1 0 18z'),
  '👋': '', // a mãozinha do cumprimento não tem versão em linha que fique bonita: no modo linha ela some
  '🎨': P('M12 3a9 9 0 0 0 0 18c1.5 0 2-1 2-2 0-1.5-1.5-2-1.5-3.5S14 13 15.5 13H18a3 3 0 0 0 3-3c0-4-4-7-9-7z') + C(7.5, 11, 1) + C(10, 7, 1) + C(15, 7, 1),
};
const BMP = Object.keys(LINHA).filter(k => k.codePointAt(0) < 0x10000).join('');
const PADR = `(?:[\\u{1F000}-\\u{1FAFF}]|[${BMP}])\\uFE0F?`;
const RE = new RegExp(PADR + '( ?)', 'gu'), TEM = new RegExp(PADR, 'u');
const PULA = 'script,style,textarea,select,option,title,svg,[contenteditable],.emj,.emj-skip,input';
const svgDe = ch => LINHA[ch] ? `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">${LINHA[ch]}</svg>` : '';
const INTERATIVO = 'button,a,[role=button],summary,label';

function trocar(no) {
  const pai = no.parentNode, t = no.nodeValue; if (!pai) return;
  const frag = document.createDocumentFragment(); let i = 0, m; RE.lastIndex = 0;
  while ((m = RE.exec(t))) {
    if (m.index > i) frag.appendChild(document.createTextNode(t.slice(i, m.index)));
    const cru = m[0].replace(/ $/, ''), ch = cru.replace(/️/g, ''), sp = document.createElement('span');
    sp.className = 'emj'; sp.dataset.e = ch; if (LINHA[ch]) sp.dataset.l = '1';
    const tx = document.createElement('i'); tx.className = 'emj-t'; tx.textContent = cru; sp.appendChild(tx);
    if (LINHA[ch]) sp.insertAdjacentHTML('beforeend', svgDe(ch));
    if (m[1]) sp.appendChild(document.createTextNode(' '));
    frag.appendChild(sp); i = m.index + m[0].length;
  }
  if (i < t.length) frag.appendChild(document.createTextNode(t.slice(i)));
  pai.replaceChild(frag, no);
  // caixinha que só tem o ícone: no modo "sem ícones" some; botão só com ícone continua mostrando o ícone em linha
  if (pai.nodeType !== 1) return;
  const semTexto = ![...pai.childNodes].some(n => n.nodeType === 3 && n.nodeValue.trim());
  if (pai.matches(INTERATIVO)) { if (semTexto && !(pai.textContent || '').replace(/[\s\d\uFE0F]/g, '').replace(/\p{Extended_Pictographic}/gu, '').length) pai.classList.add('emj-solo'); }
  else if (semTexto && ![...pai.children].some(n => !n.classList.contains('emj'))) pai.classList.add('emj-only');
}
function varrer(raiz) {
  if (!raiz) return;
  if (raiz.nodeType === 3) { if (TEM.test(raiz.nodeValue) && raiz.parentElement && !raiz.parentElement.closest(PULA)) trocar(raiz); return; }
  if (raiz.nodeType !== 1 || raiz.closest(PULA)) return;
  const w = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT, { acceptNode: n => (TEM.test(n.nodeValue) && !n.parentElement.closest(PULA) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT) });
  const lista = []; while (w.nextNode()) lista.push(w.currentNode); lista.forEach(trocar);
}
let fila = new Set(), agendado = false;
const processar = () => { agendado = false; const f = fila; fila = new Set(); f.forEach(varrer); };
function observar() {
  varrer(document.body);
  new MutationObserver(ms => {
    for (const m of ms) { if (m.type === 'characterData') fila.add(m.target); else m.addedNodes.forEach(n => fila.add(n)); }
    if (!agendado && fila.size) { agendado = true; queueMicrotask(processar); }
  }).observe(document.body, { childList: true, subtree: true, characterData: true });
}

/* ---------- painel ---------- */
const PESO = { extrafina: 200, fina: 300, normal: 500, grossa: 700, extragrossa: 850 };
const RAIO = { quadrado: 0, pouco: 3, medio: 6, redondo: 10 };
const FAM = { padrao: '"Sora","Inter",sans-serif', inter: '"Inter",sans-serif', outfit: '"Outfit",sans-serif', manrope: '"Manrope",sans-serif' };
function previa(k, v) {
  if (k === 'icones') return v === 'emoji' ? '<span class="emj-skip">🗑️ ✏️ 📦</span>' : v === 'linha' ? `<span class="emj-skip">${svgDe('🗑')}${svgDe('✏')}${svgDe('📦')}</span>` : '<span class="mut" style="font-size:.78rem">só texto</span>';
  if (k === 'cantos') return `<span class="ap-box" style="border-radius:${RAIO[v]}px"></span>`;
  if (k === 'peso') return `<span class="ap-aa" style="font-weight:${PESO[v]}">Aa</span>`;
  return `<span class="ap-aa" style="font-family:${FAM[v]};font-weight:500">Aa</span>`;
}
const TIT = { icones: 'Ícones', cantos: 'Cantos dos botões e cartões', peso: 'Espessura da letra', fonte: 'Fonte' };
function corpo() {
  const grupo = k => `<div class="ap-g"><h4>${TIT[k]}</h4><div class="ap-ops" role="group" aria-label="${TIT[k]}">${OPC[k].map(([v, nome]) => `<button type="button" class="ap-op" data-ap="${k}" data-v="${v}" aria-pressed="${pref[k] === v}"><span class="ap-pv">${previa(k, v)}</span>${nome}</button>`).join('')}</div></div>`;
  return `<div class="ap-presets">${PRESETS.map(([n, d], i) => `<button type="button" class="btn ghost sm" data-ap-preset="${i}" title="${d}">${n}</button>`).join('')}<button type="button" class="btn ghost sm" data-ap-preset="padrao">Restaurar padrão</button></div>
  ${Object.keys(OPC).map(grupo).join('')}<p class="ap-note">Vale só para este navegador e muda apenas o visual — nenhuma função do sistema é alterada.</p>`;
}
function marcar() { document.querySelectorAll('[data-ap]').forEach(b => b.setAttribute('aria-pressed', String(pref[b.dataset.ap] === b.dataset.v))); }
function abrir() {
  if (!window.APP || !APP.modal) return;
  APP.modal('Aparência', corpo(), '<button class="btn" data-close>Pronto</button>');
}
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('[data-ap],[data-ap-preset]'); if (!b) return;
  if (b.dataset.ap) pref[b.dataset.ap] = b.dataset.v;
  else { const p = b.dataset.apPreset === 'padrao' ? PADRAO : PRESETS[+b.dataset.apPreset][2]; pref = Object.assign({}, p); }
  aplicar(); salvar(); marcar();
});
function iniciar() {
  observar();
  const bt = document.getElementById('btnAparencia'); if (bt) bt.addEventListener('click', abrir);
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
window.APARENCIA = { abrir, pref: () => Object.assign({}, pref) };
})();
