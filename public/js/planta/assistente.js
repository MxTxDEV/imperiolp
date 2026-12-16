// Distâncias em metros nos eixos. O desenho só muda ao confirmar.
// Cômodos prontos com tamanhos usuais de mercado (pedido do Italo); só preenchem o formulário, tudo editável.
const COMODOS = [['Quarto', 3, 3], ['Suíte', 3.5, 4], ['Banheiro', 1.5, 2.4], ['Cozinha', 3, 3.5], ['Sala', 4, 5], ['Lavanderia', 1.8, 2], ['Garagem', 3, 5.5]];
const m2 = (n) => n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export function roomDialog(root, settings, anchored, commit, shared = null) {
  const dialog = document.createElement('dialog');
  dialog.className = 'pl-dimensions pl-room';
  dialog.setAttribute('aria-labelledby', 'room-title');
  dialog.innerHTML = `<form>
 <h3 id="room-title">Cômodo por medidas</h3>
 <p>${anchored ? 'O ponto marcado será o canto inicial.' : 'O primeiro canto ficará na origem da planta.'} Medidas entre eixos das paredes.</p>
 ${shared ? '' : `<div class="pl-presets" role="group" aria-label="Cômodos prontos">${COMODOS.map(([n, w, d], i) => `<button type="button" data-room="${i}">${n} · ${m2(w)} × ${m2(d)}</button>`).join('')}</div>`}
 <label>Nome do ambiente<input name="roomName" maxlength="60" placeholder="Ex. Sala de estar"></label>
 <div class="pl-pair">
 <label>Largura (m)<input name="w" inputmode="decimal" required></label>
 <label>Comprimento (m)<input name="d" inputmode="decimal" required></label>
 <label>Altura (m)<input name="h" inputmode="decimal" required></label>
 <label>Espessura (m)<input name="t" inputmode="decimal" required></label>
 </div>
 <label>Direção a partir do canto<select name="dir"><option value="1,1">↘ Direita e abaixo</option><option value="-1,1">↙ Esquerda e abaixo</option><option value="1,-1">↗ Direita e acima</option><option value="-1,-1">↖ Esquerda e acima</option></select></label>
 <div class="pl-sketch"><svg viewBox="0 0 240 100" aria-label="Prévia do cômodo" hidden><rect fill="#56c4aa33" stroke="currentColor"/><circle r="4" fill="currentColor"/></svg><output aria-live="polite">Informe as medidas para visualizar o ambiente.</output></div><p role="alert"></p>
 <div class="pl-row"><button type="button">Cancelar</button><button class="primary">Criar cômodo</button></div></form>`;
  const form = dialog.querySelector('form'),
    f = form.elements;
  f.h.value = settings.h ?? '';
  f.t.value = settings.t ?? '';
  if (shared) {
    dialog.querySelector('h3').textContent = 'Cômodo adjacente';
    dialog.querySelector('p').textContent =
      'A parede selecionada será compartilhada. Escolha o lado e informe a medida entre eixos.';
    const fixed = shared.horizontal ? f.w : f.d;
    fixed.value = shared.length;
    for (const el of [fixed, f.h, f.t]) el.readOnly = true;
    f.dir.innerHTML = shared.horizontal
      ? '<option value="1,1">↓ Abaixo</option><option value="1,-1">↑ Acima</option>'
      : '<option value="1,1">→ Direita</option><option value="-1,1">← Esquerda</option>';
    f.dir.selectedIndex = shared.reverse ? 1 : 0;
  }
  const values = () => ['w', 'd', 'h', 't'].map((k) => Number(f[k].value.trim().replace(',', '.')));
  const prontos = dialog.querySelector('.pl-presets');
  if (prontos)
    prontos.onclick = (e) => {
      const b = e.target.closest('[data-room]');
      if (!b) return;
      const [nome, w, d] = COMODOS[+b.dataset.room];
      f.w.value = m2(w);
      f.d.value = m2(d);
      if (!f.roomName.value.trim() || COMODOS.some(([n]) => n === f.roomName.value)) f.roomName.value = nome;
      prontos.querySelectorAll('button').forEach((x) => x.classList.toggle('sel', x === b));
      dialog.dispatchEvent(new Event('input'));
    };
  dialog.onclick = dialog.onkeydown = dialog.onchange = (e) => e.stopPropagation();
  dialog.oninput = (e) => {
    e.stopPropagation();
    const [w, d, , t] = values();
    const svg = dialog.querySelector('svg');
    const valid = w > 0 && d > 0 && w <= 1000 && d <= 1000;
    svg.toggleAttribute('hidden', !valid);
    if (valid) {
      const k = Math.min(205 / w, 78 / d),
        x = (240 - w * k) / 2,
        y = (100 - d * k) / 2;
      const [sx, sy] = f.dir.value.split(',').map(Number);
      const rect = svg.querySelector('rect'),
        dot = svg.querySelector('circle');
      for (const [key, v] of Object.entries({
        x,
        y,
        width: w * k,
        height: d * k,
        'stroke-width': t > 0 && t < Math.min(w, d) ? t * k : 1,
      }))
        rect.setAttribute(key, v);
      dot.setAttribute('cx', sx < 0 ? x + w * k : x);
      dot.setAttribute('cy', sy < 0 ? y + d * k : y);
    }
    dialog.querySelector('output').textContent =
      valid && w > t && d > t && t > 0
        ? 'Área livre sem divisórias · ' + ((w - t) * (d - t)).toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + ' m²'
        : 'Informe medidas válidas para visualizar a área.';
  };
  form.querySelector('.pl-row button').onclick = () => dialog.close();
  form.onsubmit = (e) => {
    e.preventDefault();
    try {
      const [w, d, h, t] = values(),
        [dx, dy] = f.dir.value.split(',').map(Number);
      if (![w, d, h, t].every((v) => v > 0 && v <= 1000) || t >= Math.min(w, d))
        throw Error('Confira as medidas. A espessura deve ser menor que os lados.');
      commit(w * dx, d * dy, h, t, f.roomName.value.trim());
      dialog.close();
    } catch (err) {
      form.querySelector('[role=alert]').textContent = err.message;
    }
  };
  dialog.onclose = () => {
    dialog.remove();
    root.focus();
  };
  root.append(dialog);
  dialog.showModal();
  (f.w.readOnly ? f.d : f.w).focus();
}

export function opening(w, t, g, gaps) {
  const width = g.width;
  if (!(width > 0 && g.h > 0 && g.sill >= 0)) return { error: 'Preencha largura, altura e peitoril.' };
  const length = window.PlantaMotor.len(w);
  if (width > length || g.h + g.sill > w.h + 1e-6) return { error: 'O vão não cabe nesta parede.' };
  const d = Math.min(length - width, Math.max(0, t - width / 2));
  const overlap = gaps.some(
    (other) => other.id !== g.id && other.wall === w.id && d < other.d + other.width - 1e-6 && other.d < d + width - 1e-6,
  );
  return { d, error: overlap ? 'Já existe um vão neste trecho.' : '' };
}
