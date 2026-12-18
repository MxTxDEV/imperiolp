/* Modelo padrão de obra: a lista de passos que entra quando se usa "Usar modelo padrão de obra" (ou "Criar os passos padrão"
   no cadastro da obra). Cada passo tem nome, dias (duração relativa), peso, mão de obra prevista, materiais e observação.
   Ao aplicar, o servidor (obras.js) estica ou encolhe os dias para caber entre o início e a previsão da obra.
   Vale para obras do tipo Padrão; as de Placas seguem as etapas do holograma. */
(function () {
'use strict';
const { $, esc, num, brl, modal, closeModal, toast, falha, parseMoney, by } = APP;
const S = new Proxy({}, { get: (_, k) => APP.S[k] });
let passos = [], personalizado = false, abertos = new Set();

const matOpts = sel => S.materiais.map(x => `<option value="${x.id}" ${x.id === sel ? 'selected' : ''}>${esc(x.nome)} (${esc(x.un)})</option>`).join('');
function linha(p, i) {
  const n = passos.length, mats = p.mats || [];
  return `<div class="mo-row" data-i="${i}">
    <div class="mo-top">
      <span class="mo-n" aria-hidden="true">${i + 1}</span>
      <label class="mo-nome"><span class="sr">Nome do passo ${i + 1}</span><input data-k="nome" value="${esc(p.nome)}" maxlength="140" placeholder="Ex.: Fundação"><span class="err" data-e="${i}.nome"></span></label>
      <label class="mo-num mo-dias">Dias<input data-k="dias" type="number" min="1" max="3650" step="1" inputmode="numeric" value="${esc(p.dias)}"><span class="err" data-e="${i}.dias"></span></label>
      <label class="mo-num">Peso<input data-k="peso" type="number" min="1" max="100" step="1" inputmode="numeric" value="${esc(p.peso)}"><span class="err" data-e="${i}.peso"></span></label>
      <span class="mo-bts">
        <button type="button" class="btn ghost sm" data-mo="up" ${i === 0 ? 'disabled' : ''} aria-label="Subir ${esc(p.nome)}">▲</button>
        <button type="button" class="btn ghost sm" data-mo="down" ${i === n - 1 ? 'disabled' : ''} aria-label="Descer ${esc(p.nome)}">▼</button>
        <button type="button" class="btn red sm" data-mo="del" ${n === 1 ? 'disabled' : ''} aria-label="Tirar ${esc(p.nome)} do modelo">✕</button>
      </span>
    </div>
    <details class="mo-mais" ${abertos.has(i) ? 'open' : ''}><summary>Mão de obra, materiais e observação${mats.length ? ` · ${mats.length} materia${mats.length > 1 ? 'is' : 'l'}` : ''}${p.extra ? ' · ' + brl(p.extra) : ''}</summary>
      <div class="mo-det">
        <label>Mão de obra e serviços previstos (R$)<input data-k="extra" inputmode="decimal" placeholder="0,00" value="${p.extra ? esc(APP.fmtMoneyIn(p.extra)) : ''}"><span class="err" data-e="${i}.extra"></span></label>
        <label>Observação<input data-k="obs" maxlength="500" value="${esc(p.obs || '')}"></label>
        <div class="mo-mats"><b class="sm">Materiais do passo</b>
          ${mats.map((m, j) => `<div class="mrow" data-j="${j}">${m.ativo === false ? `<span class="sm down">${esc(m.nome)} (arquivado: tire ou troque)</span><input type="hidden" data-m="mat" value="${esc(m.matId)}">` : `<select data-m="mat" aria-label="Material">${matOpts(m.matId)}</select>`}<input data-m="qtd" type="number" min="0" step="any" inputmode="decimal" value="${esc(m.qtd)}" aria-label="Quantidade"><button type="button" class="btn ghost sm" data-mo="rmMat" data-j="${j}" aria-label="Tirar material">✕</button></div>`).join('')}
          <button type="button" class="btn ghost sm" data-mo="addMat">+ Material</button>
          <span class="err" data-e="${i}.mats"></span>
        </div>
      </div>
    </details>
  </div>`;
}
/** Lê o que está digitado de volta para `passos` antes de redesenhar. */
function ler() {
  document.querySelectorAll('#moLista .mo-row').forEach(r => {
    const p = passos[+r.dataset.i]; if (!p) return;
    r.querySelectorAll('[data-k]').forEach(inp => { const k = inp.dataset.k; p[k] = k === 'extra' ? (parseMoney(inp.value) || 0) : k === 'dias' || k === 'peso' ? (inp.value === '' ? '' : Number(inp.value)) : inp.value; });
    p.mats = [...r.querySelectorAll('.mrow')].map((mr, j) => { const matId = mr.querySelector('[data-m=mat]').value, ant = (p.mats || [])[j] || {}; return { ...ant, matId, ativo: ant.matId === matId ? ant.ativo : true, qtd: Number(String(mr.querySelector('[data-m=qtd]').value).replace(',', '.')) || 0 }; });
    if (r.querySelector('details').open) abertos.add(+r.dataset.i); else abertos.delete(+r.dataset.i);
  });
}
function resumo() {
  const total = passos.reduce((s, p) => s + (Number(p.dias) || 0), 0), extra = passos.reduce((s, p) => s + (Number(p.extra) || 0), 0);
  return `${passos.length} passo${passos.length === 1 ? '' : 's'} · ${num(total)} dias somados${extra ? ' · mão de obra ' + brl(extra) : ''}${personalizado ? '' : ' · <b>modelo original do sistema</b>'}`;
}
function desenhar() {
  $('#moLista').innerHTML = passos.map(linha).join('');
  $('#moResumo').innerHTML = resumo();
}
function mover(i, d) { const j = i + d; if (j < 0 || j >= passos.length) return; [passos[i], passos[j]] = [passos[j], passos[i]]; const ai = abertos.has(i), aj = abertos.has(j); abertos.delete(i); abertos.delete(j); if (ai) abertos.add(j); if (aj) abertos.add(i); }

let original = [], daObra = null;
APP.abrirModeloObra = async () => {
  let m; try { m = await API.get('/api/modelo-passos'); } catch (e) { return falha(e); }
  passos = m.passos.map(p => ({ ...p })); personalizado = m.personalizado; original = m.original; abertos = new Set();
  const o = APP.curObraId && by(S.obras, APP.curObraId());
  daObra = o && (o.passos || []).length && o.tipoObra !== 'Placas' ? o : null;
  montar();
};
const diasDe = p => Math.max(1, Math.round((Date.parse(p.fim + 'T12:00:00Z') - Date.parse(p.ini + 'T12:00:00Z')) / 864e5) + 1);
function montar() {
  modal('Modelo padrão de obra', `<p class="sm mut">Estes passos entram quando você clica em <b>Usar modelo padrão de obra</b> ou marca <b>Criar os passos padrão</b> ao cadastrar uma obra do tipo Padrão.
    Os <b>dias</b> são proporcionais: o modelo é esticado ou encolhido para caber entre o início e a previsão de cada obra. O <b>peso</b> é a importância do passo na barra de avanço.</p>
    <p class="sm mo-resumo" id="moResumo" role="status"></p><span class="err" data-e="passos"></span>
    <div id="moLista" class="mo-lista"></div>
    <div class="mo-acoes"><button type="button" class="btn ghost sm" data-mo="add">+ Passo</button>${daObra ? `<button type="button" class="btn ghost sm" data-mo="copiar">⧉ Copiar os passos de “${esc(daObra.nome)}”</button>` : ''}<button type="button" class="btn ghost sm" data-mo="original">↺ Voltar ao modelo original</button></div>
    <p class="sm mut">Nada muda nas obras que já têm passos. Só é gravado quando você clica em Salvar.</p>`,
  '<button class="btn ghost" data-close>Cancelar</button><button class="btn" id="moSalvar">Salvar modelo</button>', true);
  desenhar();
  const box = $('#modal');
  box.querySelector('.mb').addEventListener('input', () => { ler(); $('#moResumo').innerHTML = resumo(); });
  box.querySelector('.mb').addEventListener('click', e => {
    const b = e.target.closest('[data-mo]'); if (!b) return; ler();
    const a = b.dataset.mo, i = +(b.closest('.mo-row')?.dataset.i ?? -1);
    if (a === 'add') { passos.push({ nome: '', dias: 7, peso: 1, extra: 0, obs: '', mats: [] }); desenhar(); const ins = box.querySelectorAll('#moLista [data-k=nome]'); ins[ins.length - 1].focus(); return; }
    if (a === 'up' || a === 'down') mover(i, a === 'up' ? -1 : 1);
    else if (a === 'del') { passos.splice(i, 1); abertos = new Set([...abertos].filter(x => x !== i).map(x => x > i ? x - 1 : x)); }
    else if (a === 'addMat') { if (!S.materiais.length) return toast('Cadastre um material no estoque primeiro.', 'erro'); passos[i].mats.push({ matId: S.materiais[0].id, qtd: 1, ativo: true }); abertos.add(i); }
    else if (a === 'rmMat') passos[i].mats.splice(+b.dataset.j, 1);
    else if (a === 'copiar') { passos = daObra.passos.map(p => ({ nome: p.nome, dias: diasDe(p), peso: p.peso || 1, extra: p.extra || 0, obs: p.obs || '', mats: (p.mats || []).map(m => ({ ...m, ativo: true })) })); abertos = new Set(); toast(`Lista trocada pelos passos de ${daObra.nome}. Confira e salve.`); }
    else if (a === 'original') { passos = original.map(p => ({ ...p, mats: [] })); abertos = new Set(); toast('Lista do modelo original carregada. Salve para usar.'); }
    desenhar();
  });
  $('#moSalvar').onclick = async () => {
    ler(); box.querySelectorAll('[data-e]').forEach(x => { x.textContent = ''; });
    const b = $('#moSalvar'); b.disabled = true;
    try {
      await API.put('/api/modelo-passos', { passos: passos.map(p => ({ nome: String(p.nome || '').trim(), dias: p.dias, peso: p.peso, extra: p.extra || 0, obs: p.obs || '', mats: (p.mats || []).filter(m => m.qtd > 0).map(m => ({ matId: m.matId, qtd: m.qtd })) })) });
      closeModal(); toast('Modelo padrão de obra salvo.');
    } catch (e) {
      b.disabled = false;
      if (e.status === 422 && e.erros) {
        for (const [k, msg] of Object.entries(e.erros)) { const el = box.querySelector(`[data-e="${k.replace(/^passos\./, '')}"]`); if (el) { el.textContent = msg; const det = el.closest('details'); if (det) det.open = true; } }
        box.querySelector('[data-e]:not(:empty)')?.scrollIntoView({ block: 'center' });
        toast('Corrija os campos destacados.', 'erro');
      } else falha(e);
    }
  };
}
})();
