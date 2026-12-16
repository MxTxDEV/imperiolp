import { roomDialog, opening, alinhar } from './assistente.js';
import { render, line, sheet, fmt } from './desenho.js';
import { galeria, salvarComo, comoDataUrl } from './modelos.js';
const G = window.PlantaMotor,
  { esc, can } = APP,
  clone = structuredClone;
const tools = {
  Selecionar: 'M4 3l16 9-7 2-3 7Z',
  Mover: 'M12 2v20M2 12h20M9 5l3-3 3 3M9 19l3 3 3-3M5 9l-3 3 3 3M19 9l3 3-3 3',
  Parede: 'M3 17L17 3l4 4L7 21ZM6 14l4 4M14 6l4 4',
  Cômodo: 'M3 4h18v16H3zM6 7h12v10H6z',
  Perímetro: 'M4 3h9v8h7v10H4z',
  Porta: 'M3 21V3a18 18 0 0 1 18 18H3',
  Janela: 'M3 4h18v16H3zM12 4v16M3 12h18',
  Abertura: 'M8 4H3v16h5M16 4h5v16h-5M8 12h8',
  Pilar: 'M5 4h14v16H5zM5 4l14 16M19 4L5 20',
  Varanda: 'M3 20h18M4 20V5h16v15M8 5v15M12 5v15M16 5v15',
  Escada: 'M2 20h5v-5h5v-5h5V5h5M3 22h19V7',
  Telhado: 'M2 12l10-8 10 8M5 10v10h14V10M9 20v-5h6v5',
  Texto: 'M4 7V4h16v3M12 4v16M8 20h8',
  Cota: 'M3 5v14M21 5v14M3 12h18M7 9l-4 3 4 3M17 9l4 3-4 3',
  Medir: 'M2 16L16 2l6 6L8 22ZM6 12l3 3M10 8l3 3M14 4l3 3',
  Apagar: 'M3 15L15 3l6 6L9 21H8zM8 10l6 6M9 21h12',
};
// Medidas mais usadas no mercado (pedido do Italo): ponto de partida já pronto para clicar e desenhar; tudo continua editável no painel.
const PADRAO_PAREDE = { h: 2.8, t: 0.15 };
const comPadrao = (s) => ({ ...s, h: s.h ?? PADRAO_PAREDE.h, t: s.t ?? PADRAO_PAREDE.t });
const MODELOS_VAO = {
  Porta: [['Porta interna', 0.8, 2.1, 0], ['Porta de entrada', 0.9, 2.1, 0], ['Porta de banheiro', 0.7, 2.1, 0], ['Porta de correr', 1.2, 2.1, 0], ['Porta dupla', 1.6, 2.1, 0]],
  Janela: [['Quarto e sala', 1.2, 1.2, 1.0], ['Sala ampla', 1.5, 1.2, 1.0], ['Cozinha', 1.2, 1.0, 1.1], ['Banheiro (basculante)', 0.6, 0.6, 1.5], ['Porta-janela', 1.5, 2.1, 0]],
  Abertura: [['Passagem', 0.8, 2.1, 0], ['Passagem larga', 1.2, 2.1, 0], ['Passa-pratos', 1.0, 0.6, 1.1]],
};
const MODELOS_PAREDE = [['Parede externa', 2.8, 0.15, false], ['Parede interna', 2.8, 0.12, true], ['Muro', 2.0, 0.15, false]];
const m2 = (n) => n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const button = (cmd, label, cls = '') => `<button type="button" class="${cls}" data-c="${cmd}">${esc(label)}</button>`;
const options = (arr, value) =>
  arr
    .map((v) => {
      const [k, n] = Array.isArray(v) ? v : [v, v];
      return `<option value="${esc(k)}" ${k === value ? 'selected' : ''}>${esc(n)}</option>`;
    })
    .join('');
const phases = (o) => HOLO.estado(o.passos);
function status(o, data, p, m, mode, time, index = 0) {
  const prefix = index ? index + '/' : '';
  const r = G.progress(
    p,
    m,
    phases(o),
    data.events.filter(t => t.valido && t.elemento.startsWith(prefix)).map(t => ({ ...t, elemento: t.elemento.slice(prefix.length) })),
    mode,
    time,
  );
  const base = m.pieces.filter((e) => e.phase === 'fundacao');
  if (base.length && base.every((e) => r.result.get(e.id) === 1)) r.result.set('fundfloor', 1);
  else if (mode === 'Comparativo' && time == null) r.result.set('fundfloor', 0.16);
  return r;
}
function building(o, data, floors, mode, time) {
  return floors.map((p, i) => {
    const m = G.floorModel(p, floors[i - 1]);
    return { p, m, progress: status(o, data, p, m, mode, time, i).result };
  });
}
export async function preview(host, o, data) {
  const { cena } = await import('./cena.js'),
    p = data.p,
    m = G.model(p),
    r = status(o, data, p, m, 'Andamento real', null);
  if (!host.isConnected) return { dispose() {} };
  host.classList.add('pl-view');
  const scene = cena(host, () => {
    if (!document.fullscreenElement) APP.planta(o.id);
  });
  if (!scene) return { dispose() {} };
  scene.update(p, m, r.result, { seams: true, levels: building(o, data, G.levels(p), 'Andamento real', null) });
  const parent = host.closest('.hg');
  parent.querySelector('.hg-foot').textContent =
    (p.settings.manual ? 'Execução registrada · ' + r.pct + '% físico' : 'Simulação pelos passos da obra') +
    ' · Fundação ilustrativa. ' +
    m.warnings.filter((t) => t.startsWith('Cobertura')).join(' ');
  parent.querySelectorAll('.hg-ctl button').forEach(
    (b) =>
      (b.onclick = (e) => {
        e.stopPropagation();
        scene.view(
          b.dataset.act === 'hgRot'
            ? +b.dataset.d > 0
              ? 'right'
              : 'left'
            : b.dataset.act === 'hgZoom'
              ? +b.dataset.d > 0
                ? '+'
                : '-'
              : 'fit',
        );
      }),
  );
  return scene;
}
export async function open(o, data) {
  if (document.querySelector('.pl-editor')) return;
  const casa = APP.S.casas.find((c) => c.obra === o.id || c.id === o.id),
    edit = can('obras:editar') && (!casa || casa.fase === 'Orçamento'),
    execute = !casa && can('andamento:editar') && can('andamento:ver'),
    url = '/api/plantas/' + o.id,
    cache = 'planta:' + APP.ME.id + ':' + o.id;
  const root = document.createElement('div'),
    $ = (q) => root.querySelector(q);
  let floors = G.levels(data.p || {
      walls: [],
      items: [],
      gaps: [],
      labels: [],
      settings: comPadrao(clone(data.catalog.settings)),
      panels: clone(data.catalog.panels),
    }),
    index = 0,
    p = floors[0],
    m = G.model(p);
  const project = () => floors.length === 1 ? floors[0] : { ...floors[0], floors: floors.slice(1) };
  const state = () => ({ floors, index });
  let pickingWall = false,
    tool = 'Selecionar',
    sel = [],
    piece,
    mode = 'Projeto final',
    time = null,
    tab = 'Desenho',
    scene,
    layout = '2D',
    dirty = false,
    draftSaved = false,
    saving,
    closed = false;
  let start,
    first,
    drag,
    cursor,
    lastTyped,
    typed = '',
    clip,
    zoom = 72,
    ox = 0,
    oy = 0,
    step = 0.1,
    undo = [],
    redo = [],
    notice = '',
    refMode = false;
  const visual = { seams: true, cuts: false },
    draft = { kind: 'Porta' },
    history = [],
    library = [];
  root.className = 'pl-editor';
  root.tabIndex = -1;
  root.innerHTML = `<header>${button('close', edit ? 'Salvar e sair' : 'Fechar')}${edit ? button('discard', 'Sair sem salvar') : ''}${button('fold', 'Painel')}<strong>${esc(o.nome)}</strong><small data-save></small>${edit ? button('save', 'Salvar') : ''}
 <div class="pl-levels"><select data-floor aria-label="Pavimento"></select>${edit ? button('addFloor', '+ Adicionar andar') : ''}</div>
 ${button('undo', '↶')}${button('redo', '↷')}<div class="push"></div>
 ${['2D', 'Dividida', '3D'].map((k) => button(k, k)).join('')}
 ${button('minus', '−')}${button('fit', 'Enquadrar')}${button('plus', '+')}
 <select data-export aria-label="Exportar">${options(['Exportar', 'Planta PDF', 'PNG', 'SVG', 'Materiais PDF', 'Excel', 'Maquete PNG', 'JSON'])}</select>${button('full', '⛶')}</header>
 <div class="pl-tools">${Object.entries(tools)
   .filter(([k]) => edit || ['Selecionar', 'Mover', 'Medir'].includes(k))
   .map(
     ([k, d]) =>
       `<button title="${k}" data-tool="${k}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linejoin="round" stroke-linecap="round"><path d="${d}"/></svg>${k}</button>`,
   )
   .join('')}</div>
 <div class="pl-stage"><div class="pl-map"><svg xmlns="http://www.w3.org/2000/svg"></svg><span class="pl-tip"></span><div class="pl-guidebar"></div><div class="pl-live" hidden></div></div>
 <div class="pl-three" hidden><div class="pl-view"></div><div class="pl-float">${[
   ['top', 'Superior'],
   ['front', 'Frente'],
   ['side', 'Lado'],
   ['iso', 'Isométrica'],
   ['pan', 'Mover'],
 ]
   .map((a) => button(...a))
   .join('')}</div></div></div>
 <aside><div class="pl-tabs">${['Desenho', 'Telhado', 'Execução', 'Medições', 'Projeto', 'Modelos', 'Versões'].map((k) => button(k, k)).join('')}</div><div class="pl-fields"></div></aside>
 <footer><span data-scale></span><span data-pos></span><span class="push" data-msg role="status"></span></footer>`;
  const map = $('.pl-map'),
    svg = $('.pl-map svg'),
    fields = $('.pl-fields'),
    three = $('.pl-three'),
    host = $('.pl-view');
  const narrow = window.matchMedia('(max-width:680px)');
  const syncPanel = () => root.classList.toggle('fold', narrow.matches);
  syncPanel();
  narrow.addEventListener('change', syncPanel);
  document.body.append(root);
  root.focus();
  const msg = (t) => {
    $('[data-msg]').textContent = notice = t;
  };
  const bar = $('.pl-guidebar'),
    live = $('.pl-live');
  bar.onpointerdown = bar.onpointerup = bar.onwheel = (e) => e.stopPropagation();
  const aligned = (w) => w.a[0] === w.b[0] || w.a[1] === w.b[1];
  function controls() {
    live.hidden = true;
    const chain = ['Parede', 'Perímetro'].includes(tool);
    let content = '';
    const blank = edit && tool === 'Selecionar' && !p.walls.length && !p.items.length && !p.ref;
    bar.classList.toggle('pl-begin', blank);
    if (blank)
      content =
        '<div><small>Planta baixa</small><h3>Como quer começar?</h3></div>' +
        button('room', 'Cômodo por medidas', 'primary') +
        button('outline', 'Desenhar perímetro') +
        button('templates', 'Usar um modelo');
    if (edit && tool === 'Cômodo' && (start || !p.walls.length))
      content = button('room', 'Definir medidas', 'primary') + button('finish', 'Sair');
    if (chain && start) {
      content =
        '<input aria-label="Distância em metros" data-distance inputmode="decimal" placeholder="Metros">' +
        ['←', '↑', '↓', '→'].map((v, i) => button('dir' + i, v)).join('') +
        (first && G.dist(first, start) > 0.001 ? button('connect', 'Fechar traçado') : '') +
        button('finish', 'Concluir');
    }
    if (edit && tool === 'Selecionar' && !sel.length && p.walls.length)
      content = button('neighbor', '+ Cômodo adjacente') + button('port', 'Porta') + button('windowTool', 'Janela');
    if (edit && sel.length === 1 && p.walls.includes(selected()))
      content =
        (aligned(selected()) ? button('adjacent', '+ Cômodo adjacente', 'primary') : '') +
        button('extendA', 'Continuar do início') +
        button('extendB', 'Continuar do fim');
    if (pickingWall) content = '<span>Toque na parede que os cômodos vão compartilhar</span>' + button('finish', 'Cancelar');
    bar.hidden = !content;
    if (bar.dataset.html !== content || bar.anchor !== start) {
      bar.innerHTML = content;
      bar.dataset.html = content;
      bar.anchor = start;
    }
  }
  function indicator() {
    $('[data-save]').textContent = dirty ? (draftSaved ? 'Rascunho local' : 'Não salvo') : data.rev ? 'Salvo · v' + data.rev : edit ? 'Nova planta' : 'Leitura';
    $('[data-c=undo]').disabled = !undo.length;
    $('[data-c=redo]').disabled = !redo.length;
  }
  function changed() {
    dirty = true;
    draftSaved = false;
    try {
      localStorage.setItem(cache, JSON.stringify({ rev: data.rev, p: project(), index }));
      draftSaved = true;
    } catch {
      msg('Sem espaço para recuperação local.');
    }
    indicator();
  }
  async function save() {
    if (saving) await saving;
    if (!dirty || !edit || closed) return;
    const snapshot = floors,
      b = { rev: data.rev, seq: data.seq, p: project() };
    saving = (async () => {
      let r;
      try {
        r = await API.put(url, b);
      } catch (e) {
        if (e.status !== 409 || !e.message.startsWith('Confirme') || !confirm(e.message)) throw e;
        r = await API.put(url, { ...b, confirmar: true });
      }
      Object.assign(data, r);
      dirty = snapshot !== floors;
      if (!dirty) {
        try {
          localStorage.removeItem(cache);
        } catch {}
      } else changed();
      indicator();
      msg('Revisão ' + r.rev + ' salva.');
      updateScene();
    })();
    try {
      await saving;
    } finally {
      saving = null;
    }
  }
  function apply(next, normalize = false) {
    if (!edit || closed) return;
    if (normalize) {
      if (next.walls.some((w) => G.len(w) < 0.001)) throw Error('Parede sem comprimento.');
      G.split(next);
    }
    if (index + 1 < floors.length) {
      for (const t of next.items) if (t.kind === 'Escada') t.h = G.rise(next);
    }
    const nextModel = G.floorModel(next, floors[index - 1]);
    if (
      normalize &&
      nextModel.rooms.length < m.rooms.length &&
      next.walls.length >= p.walls.length &&
      !confirm('A edição abre ou une ambientes fechados. Continuar?')
    )
      return;
    remember();
    floors = floors.map((floor, i) => {
      if (i === index) return next;
      if (floor.settings.manual === next.settings.manual) return floor;
      return { ...floor, settings: { ...floor.settings, manual: next.settings.manual } };
    });
    p = next;
    m = nextModel;
    changed();
    paint();
  }
  function mutate(fn, normalize = false) {
    try {
      const n = clone(p);
      fn(n);
      apply(n, normalize);
    } catch (e) {
      msg(e.message);
      paint();
    }
  }
  function remember() {
    undo.push(state());
    if (undo.length > 60) undo.shift();
    redo = [];
  }
  function activate(i, next = floors) {
    const model = G.floorModel(next[i], next[i - 1]);
    floors = next;
    index = i;
    p = floors[index];
    m = model;
    drag = piece = first = start = cursor = lastTyped = null;
    typed = '';
    pickingWall = refMode = false;
    sel = [];
    tab = 'Desenho';
    tool = 'Selecionar';
    msg('');
    paint();
    if (!map.hidden) fit();
  }
  function loadProject(value, i = 0) {
    const next = G.levels(value);
    next.forEach((f, j) => G.floorModel(f, next[j - 1]));
    remember();
    activate(next[i] ? i : 0, next);
    changed();
  }
  function travel(back) {
    const from = back ? undo : redo, to = back ? redo : undo;
    if (!from.length) return;
    to.push(state());
    const previous = from.pop();
    activate(previous.index, previous.floors);
    changed();
  }
  function addFloor() {
    if (!edit) return;
    if (floors.length >= 30) return msg('Limite de 30 pavimentos.');
    const below = floors.at(-1), name = G.levelName(floors.length);
    const dialog = document.createElement('dialog');
    dialog.className = 'pl-dimensions';
    dialog.innerHTML = `<h3>Adicionar ${name}</h3>
      <p>Acima de ${G.levelName(floors.length - 1)} · desnível de ${fmt(G.rise(below))} m pela altura das paredes.</p>
      <p>A escada do piso inferior abre um vão neste andar. Ao copiar, a cobertura passa para o novo piso.</p>
      <div class="pl-row"><button value="cancel">Cancelar</button><button value="blank">Em branco</button>
      <button value="copy" class="primary">Copiar andar inferior</button></div>`;
    root.append(dialog);
    dialog.onclose = () => dialog.remove();
    dialog.onclick = e => {
      e.stopPropagation();
      const action = e.target.closest('button')?.value;
      if (!action) return;
      dialog.close();
      if (action === 'cancel') return;
      const n = clone(below);
      const base = { ...below, settings: { ...below.settings } };
      delete n.ref;
      if (action === 'blank') {
        n.walls = [];
        n.gaps = [];
        n.labels = [];
        n.items = [];
        delete n.settings.roof;
      } else {
        n.items = n.items.filter(t => t.kind !== 'Escada');
        base.items = base.items.filter(t => t.kind !== 'Telhado');
        delete base.settings.roof;
      }
      const height = G.rise(base);
      base.items = base.items.map(t => t.kind === 'Escada' ? { ...t, h: height } : t);
      remember();
      activate(floors.length, [...floors.slice(0, -1), base, n]);
      changed();
      msg(name + ' criado. Use Desfazer para remover.');
    };
    dialog.showModal();
  }
  const find = (n, id) => [...n.walls, ...n.items, ...n.gaps].find((e) => e.id === id),
    selected = () => find(p, sel[0]);
  function fit() {
    const [x, y, X, Y] = index && !p.walls.length && !p.ref ? G.model(floors[index - 1]).bounds : p.ref && !p.walls.length ? [...p.ref.a, p.ref.a[0] + p.ref.width, p.ref.a[1] + p.ref.height] : m.bounds;
    zoom = Math.max(0.01, Math.min(135, (map.clientWidth - 40) / (X - x + 1.5), (map.clientHeight - 40) / (Y - y + 1.5)));
    ox = map.clientWidth / 2 - ((x + X) * zoom) / 2;
    oy = map.clientHeight / 2 - ((y + Y) * zoom) / 2;
    draw();
    scene?.view('fit');
  }
  function zoomAt(f, x = map.clientWidth / 2, y = map.clientHeight / 2) {
    const z = Math.min(1600, Math.max(0.01, zoom * f));
    ox = x - ((x - ox) * z) / zoom;
    oy = y - ((y - oy) * z) / zoom;
    zoom = z;
    draw();
  }
  function draw() {
    if (map.hidden) return;
    const x = -ox / zoom,
      y = -oy / zoom,
      w = map.clientWidth / zoom,
      h = map.clientHeight / zoom;
    step = [0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100, 500, 1000].find((v) => v * zoom >= 6) || 1000;
    svg.setAttribute('viewBox', [x, y, w, h].join(' '));
    const grid = (size, name, color) =>
      `<pattern id="${name}" width="${size}" height="${size}" patternUnits="userSpaceOnUse"><path d="M${size} 0H0V${size}" fill="none" stroke="${color}" stroke-width="${1.3 / zoom}"/></pattern><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#${name})"/>`;
    const prog = mode === 'Projeto final' && time === null ? null : status(o, data, p, m, mode, time, index).result;
    svg.innerHTML =
      grid(step, 'pl-minor', '#e0e7eb') +
      grid(step * 5, 'pl-major', '#c5d2da') +
      (index && !p.walls.length ? '<g pointer-events="none" opacity=".24">' + floors[index - 1].walls.map(w => line(w.a,w.b,'#526978',w.t)).join('') + '</g>' : '') +
      render(p, m, piece ? [...sel, piece] : sel, { progress: prog, hideRoof: visual.hideRoof, ids: tab === 'Medições' }) +
      (start
        ? `<circle class="pl-anchor" pointer-events="none" cx="${start[0]}" cy="${start[1]}" r="${6 / zoom}" fill="#098779" stroke="white" stroke-width="${2 / zoom}"/>`
        : '') +
      '<g pointer-events="none" class="pl-guide"></g>';
    $('[data-scale]').textContent = `Grade ${fmt(step * 100)} cm · ${fmt(zoom)} px/m · ${fmt(m.totals['Útil (m²)'])} m² úteis`;
    const tip = $('.pl-tip');
    tip.textContent = start
      ? 'Próximo ponto · digite a medida em m + Enter · Esc encerra'
      : tool === 'Selecionar'
        ? p.walls.length
          ? 'Selecione ou arraste · Shift para agrupar'
          : 'Comece com Parede ou Cômodo'
        : tool === 'Mover'
          ? 'Arraste o fundo para navegar'
          : tool === 'Calibrar'
            ? 'Marque dois pontos da imagem'
            : tool + ' · clique para posicionar';
    if (start && ['Parede', 'Perímetro', 'Cômodo'].includes(tool) && (!p.settings.h || !p.settings.t))
      tip.textContent = 'Início marcado · clique no segundo ponto para definir as medidas';
    tip.hidden =
      pickingWall || (!!sel.length && !start) || (edit && tool === 'Selecionar' && !p.walls.length && !p.items.length && !p.ref);
    if (tool === 'Cômodo')
      tip.textContent = start ? 'Indique o canto oposto ou defina as medidas' : 'Marque o primeiro canto do cômodo';
    if (tool === 'Telhado')
      tip.textContent = start ? 'Marque o canto oposto da área a cobrir' : 'Marque o primeiro canto do telhado';
    if (['Porta', 'Janela', 'Abertura'].includes(tool)) tip.textContent = 'Aproxime o cursor da parede para conferir o vão';
    controls();
  }
  function updateScene() {
    if (!scene || three.hidden) return;
    const r = status(o, data, p, m, mode, time, index);
    scene.update(p, m, r.result, { ...visual, index, levels: building(o, data, floors, mode, time), selected: piece || sel[0], final: mode === 'Projeto final' && time == null });
  }
  function select(id, floor = index) {
    if (floor !== index) activate(floor);
    const part = m.pieces.find((e) => e.id === id);
    piece = part?.id;
    sel = [part?.wall?.id || part?.section || id];
    if (part?.panel) msg('Placa ' + part.id + (part.cropped ? ' · recorte' : ''));
    if (tab !== 'Execução' && !(tab === 'Telhado' && part?.section))
      tab = can('andamento:ver') && part && !find(p, sel[0]) ? 'Execução' : 'Desenho';
    if (innerWidth <= 680) root.classList.remove('fold');
    paint();
  }
  async function switchView(k) {
    layout = k;
    map.hidden = k === '3D';
    three.hidden = k === '2D';
    if (!three.hidden && !scene) {
      const mod = await import('./cena.js');
      if (closed) return;
      scene ||= mod.cena(host, select);
    }
    paint();
    if (!map.hidden) fit();
  }
  function paint() {
    $('[data-floor]').innerHTML = options(floors.map((_, i) => [i, G.levelName(i)]), index);
    root.querySelectorAll('[data-tool]').forEach((b) => b.classList.toggle('on', b.dataset.tool === tool));
    root.querySelectorAll('[data-c]').forEach((b) => b.classList.toggle('on', [tab, layout].includes(b.dataset.c)));
    draw();
    panel();
    updateScene();
    indicator();
  }
  function input(group, obj, key, label, type = 'number', list) {
    const v = obj[key] ?? '',
      check = type === 'checkbox',
      attr = `data-group="${group}" data-key="${key}"`;
    return `<label>${esc(label)}${list ? `<select ${attr}>${options(list, v)}</select>` : `<input ${attr} type="${type}" ${type === 'number' ? 'step="any"' : ''} ${check ? (v ? 'checked' : '') : `value="${esc(v)}"`}>`}</label>`;
  }
  const form = (group, obj, rows) => rows.map((row) => input(group, obj, ...row)).join('');
  const wallFields = [
    ['h', 'Altura (m)'],
    ['t', 'Espessura (m)'],
    ['internal', 'Interna', 'checkbox'],
    ['type', 'Tipo', 'text'],
    ['material', 'Material', 'text'],
    ['reverse', 'Montagem inversa', 'checkbox'],
    ['color', 'Cor', 'color'],
    ['note', 'Observações', 'text'],
  ];
  const gapFields = [
    ['width', 'Largura (m)'],
    ['h', 'Altura (m)'],
    ['sill', 'Peitoril (m)'],
    ['reverse', 'Abertura inversa', 'checkbox'],
    ['type', 'Modelo', 'text'],
    ['material', 'Material', 'text'],
    ['color', 'Cor', 'color'],
  ];
  const stat = (name, v) => `<div class="pl-stat"><span>${esc(name)}</span><b>${esc(v)}</b></div>`;
  const panelOptions = () => [['', 'Sem modulação'], ...p.panels.map((t) => [t.id, t.name])];
  const panels = () => [['panel', 'Placa', '', panelOptions()]];
  const roofKinds = ['Laje', 'Uma água', 'Duas águas', 'Quatro águas'],
    clean = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== ''));
  const roofDraft = () => ({
    roofKind: 'Duas águas',
    slope: p.settings.slope ?? 30,
    eaves: p.settings.eaves ?? 0,
    h: p.walls.length ? Math.max(...p.walls.map((w) => w.h)) : (p.settings.level ?? p.settings.h ?? 3),
    ridge: 'auto',
    high: 'top',
    tile: p.tiles?.[0]?.id || '',
  });
  const roofFields = (v) => [
    ['roofKind', 'Tipo de telhado', '', roofKinds],
    ...(v.roofKind === 'Laje' ? [] : [['slope', 'Inclinação (%)']]),
    ['eaves', 'Beiral (m)'],
    ['h', 'Altura da base (m)'],
    ...(v.roofKind === 'Uma água'
      ? [
          [
            'high',
            'Lado mais alto',
            '',
            [
              ['top', 'Topo da planta'],
              ['bottom', 'Base da planta'],
              ['left', 'Esquerda'],
              ['right', 'Direita'],
            ],
          ],
        ]
      : []),
    ...(v.roofKind === 'Duas águas'
      ? [
          [
            'ridge',
            'Cumeeira',
            '',
            [
              ['auto', 'Pelo lado maior'],
              ['x', 'Horizontal'],
              ['y', 'Vertical'],
            ],
          ],
        ]
      : []),
    ['tile', 'Telha', '', [['', 'Sem telha'], ...(p.tiles || []).map((t) => [t.id, t.name])]],
    ['color', 'Cor', 'color'],
  ];
  const roofValues = (a) => ({ roofKind: 'Duas águas', ridge: 'auto', high: 'top', ...a });
  const roofStats = (sec) =>
    sec
      ? stat('Área real do telhado', fmt(sec.net) + ' m²') +
        stat('Projeção com beiral', fmt(sec.netPlan) + ' m²') +
        (sec.ridge ? stat('Cumeeira', fmt(sec.ridge) + ' m') : '') +
        (sec.hips ? stat('Espigões', fmt(sec.hips) + ' m') : '') +
        (sec.eave ? stat('Calhas e beirais baixos', fmt(sec.eave) + ' m') : '') +
        stat('Cota mais alta', fmt(sec.top) + ' m')
      : '';
  function panel() {
    const pos = fields.parentNode.scrollTop,
      s = p.settings,
      a = selected(),
      room = sel[0]?.startsWith('room:') ? m.rooms[+sel[0].split(':')[1]] : null;
    let html = '';
    if (tab === 'Desenho') {
      if (room)
        html =
          '<h3>Ambiente · ' +
          fmt(room.area) +
          ' m²</h3>' +
          input('room', room.label || {}, 'name', 'Nome', 'text') +
          '<datalist id="plRooms">' +
          options([
            'Sala',
            'Cozinha',
            'Quarto',
            'Banheiro',
            'Suíte',
            'Garagem',
            'Varanda',
            'Área de serviço',
            'Corredor',
            'Outro',
          ]) +
          '</datalist>';
      else if (sel.length > 1)
        html =
          '<h3>' +
          sel.length +
          ' elementos</h3>' +
          (sel.length === 2 && sel.every((id) => p.walls.some((w) => w.id === id)) ? button('join', 'Unir trechos') : '');
      else if (a) {
        html = '<h3>' + esc(a.kind || 'Parede') + '</h3>';
        if (!a.kind)
          html += form('element', { ...a, length: +G.len(a).toFixed(5), angle: +((G.angle(a) * 180) / Math.PI).toFixed(3) }, [
            ['length', 'Comprimento (m)'],
            ['angle', 'Ângulo (°)'],
            ...panels(),
            ...wallFields,
          ]);
        else if (a.wall) html += form('element', a, [['d', 'Distância inicial (m)'], ...gapFields]);
        else if (a.kind === 'Texto') html += input('element', a, 'name', 'Texto', 'text');
        else if (a.kind === 'Telhado')
          html +=
            form('element', roofValues(a), roofFields(roofValues(a))) +
            roofStats(m.roof?.sections.find((x) => x.id === a.id)) +
            '<p>Altura da base = onde o beiral encosta na parede. Uma água, duas águas e quatro águas dependem da inclinação informada.</p>';
        else if (a.kind !== 'Cota')
          html += form('element', { ...a, width: Math.abs(a.a[0] - a.b[0]), depth: Math.abs(a.a[1] - a.b[1]) }, [
            ['width', 'Largura (m)'],
            ['depth', 'Profundidade (m)'],
            ...(a.kind === 'Escada' && index < floors.length - 1 ? [] : [['h', 'Altura (m)']]),
            ['color', 'Cor', 'color'],
          ]);
      } else if (tool === 'Telhado')
        html =
          '<h3>Telhado</h3><p>Ajuste os dados e marque dois cantos da área a cobrir. Use um retângulo por parte da casa.</p>' +
          form('draft', draft, roofFields(draft));
      else if (['Porta', 'Janela', 'Abertura'].includes(tool))
        html =
          '<h3>' +
          tool +
          '</h3>' +
          modelosVao(tool) +
          form('draft', draft, gapFields);
      else if (['Pilar', 'Varanda', 'Escada'].includes(tool))
        html =
          '<h3>' +
          tool +
          '</h3>' +
          form(
            'draft',
            draft,
            tool === 'Pilar'
              ? [
                  ['width', 'Largura (m)'],
                  ['depth', 'Profundidade (m)'],
                  ['h', 'Altura (m)'],
                ]
              : tool === 'Escada' && index < floors.length - 1 ? [] : [['h', 'Altura (m)']],
          );
      else
        html =
          '<h3>Padrão de desenho</h3>' +
          (edit ? modelosParede(s) : '') +
          form('settings', s, [
            ...panels(),
            ['h', 'Altura da parede (m)'],
            ['t', 'Espessura (m)'],
            ['internal', 'Parede interna', 'checkbox'],
            ['ortho', 'Travar eixos', 'checkbox'],
            ['free', 'Desativar encaixe', 'checkbox'],
          ]) +
          '<p>Use Shift para travar o eixo. Digite a distância em metros e pressione Enter. Esc encerra o traçado.</p>';

      html +=
        '<div class="pl-row">' +
        (a || sel.length > 1 ? button('copy', 'Copiar') + button('delete', 'Excluir') : '') +
        (clip ? button('paste', 'Colar') : '') +
        '</div>';
      html +=
        '<h3>Superfícies</h3>' +
        Object.entries(m.totals)
          .slice(0, 3)
          .map(([k, v]) => stat(k, fmt(v)))
          .join('');
      if (edit)
        html +=
          '<details ' +
          (refMode ? 'open' : '') +
          '><summary>Referência</summary><input data-import type="file" accept="image/png,image/jpeg,image/webp,application/pdf">' +
          (p.ref
            ? form('ref', p.ref, [
                ['opacity', 'Opacidade (0 a 1)'],
                ['rotation', 'Rotação (°)'],
                ['width', 'Largura (m)'],
                ['lock', 'Bloquear', 'checkbox'],
                ['hidden', 'Ocultar', 'checkbox'],
              ]) +
              button('calibrate', 'Calibrar') +
              button('removeRef', 'Remover')
            : '') +
          '</details>';
    }
    if (tab === 'Projeto') {
      html =
        '<h3>Configuração da obra</h3>' +
        form('settings', s, [
          ['roof', 'Cobertura automática', '', ['', 'Uma água', 'Duas águas', 'Quatro águas', 'Laje']],
          ['slope', 'Inclinação (%)'],
          ['level', 'Altura da base (m)'],
          ['eaves', 'Beiral (m)'],
          ['postX', 'Pilar · largura (m)'],
          ['postY', 'Pilar · profundidade (m)'],
          ['spacing', 'Distância máxima entre eixos (m)'],
          ['between', 'Modular entre pilares automáticos', 'checkbox'],
          ['labor', 'Mão de obra (R$/m² líquido)'],
          ['corners', 'Cantos e encontros', 'text'],
          ['cuts', 'Recortes', 'text'],
          ['lintel', 'Sobre vãos', 'text'],
        ]) +
        '<p>A cobertura automática cobre o perímetro retangular inteiro. Para telhados por partes, com telhas e quantidades, use a aba Telhado; quando houver telhados desenhados, ela é ignorada.</p>';
      html +=
        '<h3>Placas pré-moldadas</h3>' +
        p.panels
          .map(
            (v, i) =>
              `<details ${!v.name ? 'open' : ''}><summary>${esc(v.name || 'Novo modelo')}</summary>${form('model' + i, v, [
                ['name', 'Nome', 'text'],
                ['width', 'Comprimento (m)'],
                ['h', 'Altura (m)'],
                ['t', 'Espessura (m)'],
                ['weight', 'Peso (kg)'],
                ['cost', 'Custo unitário (R$)'],
                ['price', 'Venda (R$)'],
                ['loss', 'Perda (%)'],
                ['material', 'Material', 'text'],
                ['rules', 'Montagem', 'text'],
                ['stock', 'Material em estoque', '', [['', 'Sem vínculo'], ...APP.S.materiais.map((v) => [v.id, v.nome])]],
              ])}</details>`,
          )
          .join('');
      html +=
        '<div class="pl-row">' +
        button('newPanel', 'Nova placa') +
        button('catalog', 'Usar catálogo') +
        (can('admin:config') ? button('publish', 'Salvar padrões da empresa') : '') +
        '</div><p>As regras em texto são orientações para conferência técnica. Por padrão, modulação pelos eixos. A opção entre pilares desconta as projeções dos pilares automáticos.</p>';
    }
    if (tab === 'Telhado') {
      const sections = m.roof?.sections || [],
        picked = a?.kind === 'Telhado' ? a : null;
      html =
        '<h3>Telhado</h3><p>Desenhe um retângulo por parte da cobertura ou cubra a construção inteira. Onde dois telhados se encontram, vale a água mais alta.</p><div class="pl-row">' +
        (edit ? button('cover', 'Cobrir a construção', 'primary') : '') +
        (edit ? `<button type="button" data-tool="Telhado">Desenhar telhado</button>` : '') +
        '</div>' +
        (sections.length
          ? sections
              .map((x) => button('pick' + x.id, x.kind + ' · ' + fmt(x.net) + ' m²', sel.includes(x.id) ? 'on' : ''))
              .join('')
          : '<p>Nenhum telhado desenhado.' + (p.settings.roof ? ' A cobertura automática do Projeto está em uso.' : '') + '</p>');
      if (picked)
        html +=
          '<h3>Telhado selecionado</h3>' +
          form('element', roofValues(picked), roofFields(roofValues(picked))) +
          roofStats(sections.find((x) => x.id === picked.id)) +
          (edit ? button('delete', 'Excluir telhado') : '');
      html +=
        '<h3>Telhas</h3><p>Use as medidas úteis da ficha do fabricante (o que fica exposto depois do encaixe). Sem elas, as quantidades de telhas não são calculadas.</p>' +
        (p.tiles || [])
          .map(
            (v, i) =>
              `<details ${!v.name ? 'open' : ''}><summary>${esc(v.name || 'Nova telha')}</summary>${form('tile' + i, v, [
                ['name', 'Nome', 'text'],
                ['useL', 'Comprimento útil (m)'],
                ['useW', 'Largura útil (m)'],
                ['loss', 'Perda (%)'],
                ['cost', 'Custo unitário (R$)'],
                ['min', 'Inclinação mínima (%)'],
                ['rafter', 'Espaçamento dos caibros (m)'],
                ['stock', 'Material em estoque', '', [['', 'Sem vínculo'], ...APP.S.materiais.map((x) => [x.id, x.nome])]],
              ])}${edit ? button('dropTile' + i, 'Excluir telha') : ''}</details>`,
          )
          .join('') +
        (edit ? '<div class="pl-row">' + button('newTile', 'Nova telha') + '</div>' : '');
      if (m.roof) {
        html += '<h3>Quantidades</h3>';
        for (const k of Object.keys(m.totals).slice(13)) html += stat(k, fmt(m.totals[k]));
        for (const t of m.roof.tiles)
          html += stat(t.tile.name + ' · ' + fmt(t.area) + ' m²', t.count + ' un. · ' + fmt(t.ripas) + ' m de ripas');
      }
    }
    if (tab === 'Desenho' && (tool === 'Escada' || selected()?.kind === 'Escada')) {
      html += index + 1 < floors.length
        ? '<p>Subida para ' + G.levelName(index + 1) + ' · ' + fmt(G.rise(p)) + ' m. O vão acompanha a escada.</p>'
        : '<p>Adicione um andar acima para conectar esta escada.</p>';
    }
    if (tab === 'Medições')
      html =
        '<h3>Estimativas</h3>' +
        report()
          .map(([k, v]) => stat(k, v))
          .join('') +
        '<h3>Memória de cálculo</h3><p>' +
        memory +
        '</p>';
    if (tab === 'Execução') {
      const r = status(o, data, p, m, mode, time, index),
        list = m.pieces.filter((e) => !sel.length || sel.includes(e.wall?.id) || sel.includes(e.id) || e.id === piece);
      html =
        '<h3>Visualização</h3>' +
        input('view', { mode }, 'mode', 'Exibir', '', ['Projeto final', 'Andamento real', 'Comparativo']) +
        form('view', visual, [
          ['hideRoof', 'Ocultar cobertura', 'checkbox'],
          ['hideOuter', 'Ocultar externas', 'checkbox'],
          ['seams', 'Juntas das placas', 'checkbox'],
          ['cuts', 'Realçar recortes', 'checkbox'],
        ]) +
        '<label>Simular · ' +
        (time === null ? 'desligado' : Math.round(time * 100) + '%') +
        '<input data-time type="range" min="0" max="100" value="' +
        (time || 0) * 100 +
        '"></label>' +
        button('resetTime', 'Sair da simulação') +
        '<h3>Acompanhamento</h3>' +
        form('settings', s, [
          ['manual', 'Execução manual', 'checkbox'],
          ['reverse', 'Ordem inversa', 'checkbox'],
        ]) +
        stat(time !== null ? 'Simulação' : s.manual ? 'Avanço físico' : 'Simulação por passos', r.pct + '%') +
        '<p>Percentual físico por fase, separado do avanço oficial dos passos. Fundação ilustrativa.</p>' +
        '<details><summary>Pesos físicos das fases</summary>' +
        form(
          'settings',
          s,
          phases(o).map((f) => [f.k, f.nome + ' (padrão 1)']),
        ) +
        '</details>';
      if (s.manual) {
        html +=
          '<h3>Elementos ' +
          (sel.length ? 'selecionados' : 'da obra') +
          '</h3>' +
          button('clear', 'Listar todos') +
          '<select data-piece>' +
          options(
            [['', 'Escolha uma peça'], ...list.map((e) => [e.id, (e.panel ? 'Placa ' : e.item?.kind || e.phase) + ' · ' + e.id])],
            piece,
          ) +
          '</select>';
        if (execute && time === null)
          html +=
            '<label>Observações<input data-note maxlength="800"></label><label>Foto opcional<input data-photo type="file" accept="image/*"></label><div class="pl-row">' +
            (piece ? button('done', 'Executado') + button('undone', 'Estornar') : '') +
            (a && !a.kind ? button('wallDone', 'Concluir parede') + button('baseDone', 'Executar base') : '') +
            '</div>';
        html +=
          '<details><summary>Histórico de execução</summary>' +
          [...data.events]
            .reverse()
            .map(
              (e) =>
                `<p>${esc(e.nome)} · ${esc(new Date(e.data).toLocaleString('pt-BR'))} · v${e.rev}<br>${e.feito ? 'Executado' : 'Estornado'} · ${esc(e.elemento)} ${e.valido ? '' : '(revisado)'}<br>${esc(e.nota)}${e.imagem ? button('photo' + e.seq, 'Foto') : ''}</p>`,
            )
            .join('') +
          '</details>';
      }
    }
    if (tab === 'Modelos')
      html =
        '<h3>Biblioteca</h3><p class="pl-hint">Plantas prontas para começar: escolha pela imagem e, se o modelo tiver mais de um andar, qual andar editar.</p>' +
        button('templates', 'Abrir galeria de modelos', 'primary') +
        button('template', 'Salvar cópia como modelo') +
        '<div data-results></div>';
    if (tab === 'Desenho' && (tool === 'Escada' || selected()?.kind === 'Escada')) {
      html += index + 1 < floors.length
        ? '<p>Subida para ' + G.levelName(index + 1) + ' · ' + fmt(G.rise(p)) + ' m. O vão acompanha a escada.</p>'
        : '<p>Adicione um andar acima para conectar esta escada.</p>';
    }
    if (tab === 'Medições')
      html =
        '<h3>Quadro de medidas</h3>' +
        G.medidas(p, m)
          .map(
            ([nome, rows]) =>
              `<details><summary>${esc(nome)}</summary>${rows.map(([l, v]) => `<p>${esc(l)}<br><b>${esc(v)}</b></p>`).join('')}</details>`,
          )
          .join('') +
        html;
    if (tab === 'Versões')
      html =
        '<h3>Revisões</h3>' +
        history
          .map(
            (r) =>
              `<p>v${r.rev} · ${esc(new Date(r.data).toLocaleString('pt-BR'))}</p>${button('restore' + r.rev, 'Restaurar como cópia')}`,
          )
          .join('') +
        '<label>Importar projeto JSON<input data-json type="file" accept=".json"></label>';
    const expanded = [...fields.querySelectorAll('details[open] summary')].map((n) => n.textContent);
    const warnings = m.warnings.map((t) => '<p class="warn">' + esc(t) + '</p>').join('');
    if (edit && tab === 'Desenho' && innerWidth <= 680) html = button('fold', 'Voltar ao desenho', 'primary') + html;
    fields.innerHTML =
      html +
      (warnings && p.walls.length
        ? tab === 'Desenho'
          ? '<details><summary>Conferir projeto (' + m.warnings.length + ')</summary>' + warnings + '</details>'
          : warnings
        : '');
    fields.querySelectorAll('details').forEach((d) => {
      if (expanded.includes(d.firstChild.textContent)) d.open = true;
    });
    if (room) fields.querySelector('input').setAttribute('list', 'plRooms');
    if (!can('andamento:ver')) root.querySelector('[data-c=Execução]').disabled = true;
    if (!execute) fields.querySelectorAll('[data-key=manual]').forEach((el) => (el.disabled = true));
    if (!edit)
      fields
        .querySelectorAll(
          'input:not([data-group=view],[data-time],[data-photo],[data-note],[data-search],[data-area],[data-rooms]),select[data-group]:not([data-group=view]),[data-c^=restore],[data-c=delete],[data-c=publish],[data-c=catalog],[data-c=template],[data-c=newPanel]',
        )
        .forEach((el) => (el.disabled = true));
    if (tab === 'Modelos') results();
    fields.parentNode.scrollTop = pos;
  }
  const memory =
    'Útil = polígonos fechados entre faces internas, descontados os vãos de escada do piso inferior. Construída = útil + união das paredes em planta, sem varandas soltas. Paredes internas e externas conforme a classificação na seleção. Bruta = comprimento no eixo × altura. Líquida = bruta − vãos. Cada célula restante conta uma placa, mesmo recortada. Compra = arredondamento para cima por modelo com perdas. Sem reaproveitamento. Desconto de pilares automáticos só se ativado no Projeto. Cobertura = projeção × √(1 + inclinação²). Telhado desenhado: cada retângulo recebe o beiral nos quatro lados e a altura da base informada; onde dois telhados se encontram vale a água mais alta e a área do encontro é estimada. Cumeeira, espigões e calhas saem da geometria. Telhas = área real ÷ (comprimento útil × largura útil), com a perda informada. Ripas = área real ÷ comprimento útil da telha. Caibros = área real ÷ espaçamento informado. Rincões, rufos, estrutura principal e inclinação mínima exigem projeto técnico. Valores parciais sujeitos à validação técnica.';
  function report() {
    const rows = Object.entries(m.totals).map(([k, v]) => [k, fmt(v)]);
    m.rooms.forEach((r, i) => rows.push([r.label?.name || 'Ambiente ' + (i + 1), fmt(r.area) + ' m²']));
    let cost = 0,
      sale = 0,
      priced = true,
      sold = true;
    for (const [v, n] of m.counts) {
      const stock = APP.by(APP.S.materiais, v.stock),
        q = Math.ceil(n * (1 + (v.loss || 0) / 100)),
        unit = v.cost ?? (stock?.custo != null ? stock.custo : null);
      rows.push([v.name + ' · ' + n + ' + ' + (v.loss ?? 'perda não definida') + (v.loss != null ? '%' : ''), q + ' un.']);
      if (stock) rows.push(['Estoque · ' + stock.nome, stock.qtd + ' ' + stock.un]);
      if (unit == null) priced = false;
      else cost += Math.round(unit * 100) * q;
      if (v.price == null) sold = false;
      else sale += Math.round(v.price * 100) * q;
    }
    if (m.roof) {
      let roofCost = 0,
        roofPriced = true;
      for (const t of m.roof.tiles) {
        const stock = APP.by(APP.S.materiais, t.tile.stock),
          unit = t.tile.cost ?? (stock?.custo != null ? stock.custo : null);
        rows.push([
          'Telha · ' +
            t.tile.name +
            ' · ' +
            fmt(t.area) +
            ' m² + ' +
            (t.tile.loss != null ? t.tile.loss + '%' : 'perda não definida'),
          t.count + ' un.',
        ]);
        rows.push(['Ripas · ' + t.tile.name, fmt(t.ripas) + ' m']);
        if (t.caibros != null) rows.push(['Caibros · ' + t.tile.name, fmt(t.caibros) + ' m']);
        if (stock) rows.push(['Estoque · ' + stock.nome, stock.qtd + ' ' + stock.un]);
        if (unit == null) roofPriced = false;
        else roofCost += Math.round(unit * 100) * t.count;
      }
      rows.push(['Custo de telhas', roofPriced && m.roof.tiles.length ? APP.brl(roofCost / 100) : 'Incompleto']);
    }
    rows.push(
      ['Custo de placas', priced && m.counts.size ? APP.brl(cost / 100) : 'Incompleto'],
      ['Venda de placas', sold && m.counts.size ? APP.brl(sale / 100) : 'Incompleto'],
      [
        'Mão de obra',
        p.settings.labor != null
          ? APP.brl(Math.round(p.settings.labor * 100 * m.totals['Área líquida (m²)']) / 100)
          : 'Sem tarifa',
      ],
      ['Orçamento da obra', APP.brl(o.orcamento)],
    );
    return rows;
  }
  function results() {
    const el = $('[data-results]');
    if (!el) return;
    const meus = library.filter((m) => !m.pronto);
    el.innerHTML =
      '<p class="pl-hint">' +
      library.length +
      ' modelos (' +
      (library.length - meus.length) +
      ' prontos, ' +
      meus.length +
      ' salvos pela equipe).</p>';
  }
  async function carregarModelos() {
    library.splice(0, library.length, ...(await API.get('/api/modelos-planta')));
  }
  async function abrirGaleria() {
    if (!library.length) await carregarModelos();
    galeria(root, library, async (mod, i, fundo) => {
      const a = mod.andares[i],
        n = clone(a.p);
      for (const k of ['walls', 'gaps', 'items', 'labels']) n[k] ||= [];
      // modelo pronto não traz configuração: usa a da obra (alturas e placas padrão da empresa)
      n.settings = mod.pronto ? comPadrao(clone(p.settings)) : { ...comPadrao(clone(p.settings)), ...n.settings };
      if (!n.panels?.length) n.panels = clone(p.panels);
      delete n.ref;
      if (fundo && a.img && a.fundo)
        n.ref = { src: await comoDataUrl(a.img), ...a.fundo, opacity: 0.35, rotation: 0, lock: true, hidden: false };
      replace(n, mod.nome + (mod.andares.length > 1 ? ' · ' + (a.nome || i + 1 + 'º andar') : ''));
    });
  }
  function movePoints(n, changes) {
    for (const w of n.walls) for (const k of ['a', 'b']) w[k] = changes.get(G.key(w[k])) || w[k];
  }
  function property(el) {
    const { group, key } = el.dataset,
      v =
        el.type === 'checkbox' ? el.checked : el.type === 'number' ? (el.value === '' ? undefined : el.valueAsNumber) : el.value;
    if (typeof v === 'number' && (!Number.isFinite(v) || (v < 0 && !['angle', 'rotation'].includes(key))))
      throw Error('Revise o valor.');
    if (group === 'view') {
      if (key === 'mode') {
        mode = v;
        time = null;
      } else visual[key] = v;
      paint();
      return;
    }
    if (group === 'draft') {
      if (v === undefined) delete draft[key];
      else draft[key] = v;
      return;
    }
    mutate((n) => {
      if (group === 'room') {
        const r = m.rooms[+sel[0].split(':')[1]];
        if (r.label) n.labels.find((l) => l.id === r.label.id).name = v;
        else n.labels.push({ id: G.id(), name: v, a: r.a });
        return;
      }
      const a =
        group === 'element'
          ? find(n, sel[0])
          : group.startsWith('model')
            ? n.panels[+group.slice(5)]
            : group.startsWith('tile')
              ? n.tiles[+group.slice(4)]
              : n[group];
      if (['length', 'angle'].includes(key)) {
        const d = key === 'length' ? v : G.len(a),
          t = key === 'angle' ? (v * Math.PI) / 180 : G.angle(a);
        if (!(d > 0) || !Number.isFinite(t)) throw Error('Medida inválida.');
        movePoints(n, new Map([[G.key(a.b), [a.a[0] + d * Math.cos(t), a.a[1] + d * Math.sin(t)]]]));
        return;
      }
      if (a.a && a.b && ['width', 'depth'].includes(key)) {
        const i = key === 'width' ? 0 : 1;
        a.b[i] = a.a[i] + Math.sign(a.b[i] - a.a[i]) * v;
        return;
      }
      if (group === 'ref' && key === 'width') a.height *= v / a.width;
      if (key === 'panel' && v) a.t = n.panels.find((m) => m.id === v).t;
      if (v === undefined) delete a[key];
      else a[key] = v;
    }, group === 'element');
  }
  function nearest(a) {
    let best,
      d = Infinity;
    for (const w of p.walls) {
      const t = G.project(w, a),
        b = G.at(w, t),
        r = G.dist(a, b);
      if (r < d) {
        d = r;
        best = { w, t, b, d };
      }
    }
    return best;
  }
  const raw = (e) => {
    const r = map.getBoundingClientRect();
    return [(e.clientX - r.left - ox) / zoom, (e.clientY - r.top - oy) / zoom];
  };
  function snap(e) {
    let a = raw(e);
    if (tool === 'Calibrar') return a;
    if (!p.settings.free && !e.altKey) {
      const ends = p.walls.flatMap((w) => [w.a, w.b, G.at(w, G.len(w) / 2)]),
        near = nearest(a);
      const b = ends.filter((b) => G.dist(a, b) < 10 / zoom).sort((b, c) => G.dist(a, b) - G.dist(a, c))[0];
      if (b) a = [...b];
      else if (near && near.d < 7 / zoom && !drag) a = near.b;
      else a = a.map((v, i) => ends.find((t) => Math.abs(t[i] - v) < 4 / zoom)?.[i] ?? Math.round(v / step) * step);
    }
    if (start && ['Parede', 'Perímetro', 'Cota', 'Medir'].includes(tool)) {
      const j = Math.abs(a[0] - start[0]) > Math.abs(a[1] - start[1]) ? 1 : 0;
      if (e.shiftKey || p.settings.ortho || (!p.settings.free && Math.abs(a[j] - start[j]) < 5 / zoom)) a[j] = start[j];
    }
    return a.map((v) => +v.toFixed(6));
  }
  function configure(k) {
    pickingWall = false;
    fields.parentNode.scrollTop = 0;
    if (!['Mover', 'Selecionar', 'Medir'].includes(k)) {
      mode = 'Projeto final';
      time = null;
    }
    tool = k;
    start = first = cursor = piece = lastTyped = null;
    typed = '';
    sel = [];
    tab = 'Desenho';
    msg('');
    Object.keys(draft).forEach((k) => delete draft[k]);
    draft.kind = k;
    if (k === 'Escada') draft.h = G.rise(p);
    if (k === 'Pilar') Object.assign(draft, { width: p.settings.postX, depth: p.settings.postY, h: p.settings.h });
    if (k === 'Telhado') Object.assign(draft, roofDraft());
    if (MODELOS_VAO[k]) usarModelo(k, 0);
    if (layout === '3D') switchView('Dividida');
    else paint();
    if (innerWidth <= 680)
      root.classList.toggle('fold', !['Porta', 'Janela', 'Abertura', 'Pilar', 'Escada', 'Varanda', 'Telhado'].includes(k));
  }
  function usarModelo(k, i) {
    const [nome, width, h, sill] = MODELOS_VAO[k][i];
    Object.assign(draft, { width, h, sill, type: nome });
  }
  const modelosVao = (k) =>
    `<p class="pl-hint">Modelos prontos (medidas mais usadas no mercado). Escolha um e clique sobre a parede; dá para ajustar as medidas abaixo.</p><div class="pl-presets">${MODELOS_VAO[k]
      .map(([nome, w, h, sill], i) => button('vao' + i, `${nome} · ${m2(w)} × ${m2(h)}${sill ? ' · peitoril ' + m2(sill) : ''}`, draft.type === nome && draft.width === w && draft.h === h && draft.sill === sill ? 'sel' : ''))
      .join('')}</div>`;
  const modelosParede = (st) =>
    `<p class="pl-hint">Paredes prontas (medidas mais usadas no mercado):</p><div class="pl-presets">${MODELOS_PAREDE.map(([nome, h, t, interna], i) =>
      button('pw' + i, `${nome} · ${m2(h)} × ${m2(t)}`, st.h === h && st.t === t && !!st.internal === interna ? 'sel' : ''),
    ).join('')}</div>`;
  function requestDimensions(end) {
    const dialog = document.createElement('dialog');
    dialog.className = 'pl-dimensions';
    dialog.setAttribute('aria-labelledby', 'pl-dim-title');
    dialog.innerHTML = `<form>
      <h3 id="pl-dim-title">Medidas das paredes</h3>
      <p>Os dois pontos estão marcados. Estas medidas também serão usadas nas próximas paredes.</p>
      <label>Altura (m)<input required name="height" inputmode="decimal"></label>
      <label>Espessura (m)<input required name="thickness" inputmode="decimal"></label>
      <p role="alert"></p>
      <div class="pl-row"><button type="button">Voltar</button><button class="primary">Aplicar e desenhar</button></div>
    </form>`;
    const form = dialog.querySelector('form');
    const { height, thickness } = form.elements;
    height.value = p.settings.h ?? PADRAO_PAREDE.h;
    thickness.value = p.settings.t ?? PADRAO_PAREDE.t;
    dialog.onclick = dialog.onkeydown = dialog.onchange = (e) => e.stopPropagation();
    form.querySelector('button').onclick = () => dialog.close();
    dialog.onclose = () => {
      dialog.remove();
      root.focus();
    };
    form.onsubmit = (e) => {
      e.preventDefault();
      const read = (input) => Number(input.value.trim().replace(',', '.'));
      try {
        const h = read(height),
          t = read(thickness);
        if (!(h > 0 && h <= 1000 && t > 0 && t <= 1000)) throw Error('Informe medidas positivas em metros.');
        addPoint(end, { h, t });
        dialog.close();
      } catch (error) {
        form.querySelector('[role=alert]').textContent = error.message;
      }
    };
    root.append(dialog);
    dialog.showModal();
    (height.value ? thickness : height).focus();
  }
  function addPoint(a, dimensions) {
    const s = { ...p.settings, ...dimensions };
    if (['Porta', 'Janela', 'Abertura'].includes(tool)) {
      const near = nearest(a);
      if (!near || near.d > Math.max(0.25, 14 / zoom)) throw Error('Posicione sobre uma parede.');
      if (!draft.h || !draft.width || draft.sill == null) throw Error('Informe largura, altura e peitoril.');
      const placement = opening(near.w, encaixeVao(near.w, near.t, draft).t, draft, p.gaps);
      if (placement.error) throw Error(placement.error);
      const g = { ...draft, id: G.id(), wall: near.w.id, d: placement.d };
      const n = clone(p);
      n.gaps.push(g);
      apply(n);
      return;
    }
    if (tool === 'Texto') {
      const name = prompt('Texto');
      if (name) mutate((n) => n.items.push({ id: G.id(), kind: tool, a, b: a, h: 1, name }));
      return;
    }
    if (tool === 'Pilar') {
      const { width, depth, h } = draft;
      if (!width || !depth || !h) throw Error('Informe as dimensões do pilar.');
      mutate((n) =>
        n.items.push({
          id: G.id(),
          kind: tool,
          a: [a[0] - width / 2, a[1] - depth / 2],
          b: [a[0] + width / 2, a[1] + depth / 2],
          h,
        }),
      );
      return;
    }
    if (!start) {
      lastTyped = null;
      start = first = a;
      paint();
      return;
    }
    const L = G.dist(start, a);
    if (L < 0.001) throw Error('Escolha outro ponto.');
    const n = clone(p),
      chain = ['Parede', 'Perímetro'].includes(tool);
    if (tool === 'Medir') msg('Distância · ' + fmt(L) + ' m');
    else if (tool === 'Calibrar') {
      const d = Number(prompt('Distância real (m)')?.replace(',', '.'));
      if (!d) return configure('Selecionar');
      const r = n.ref;
      r.a = r.a.map((v, i) => start[i] + ((v - start[i]) * d) / L);
      r.width *= d / L;
      r.height *= d / L;
      r.lock = true;
      apply(n);
      configure('Selecionar');
      fit();
      return;
    } else if (chain || tool === 'Cômodo') {
      const pts = chain ? [start, a] : [...G.rect(start, a), start];
      if (!chain && (a[0] === start[0] || a[1] === start[1])) throw Error('Cômodo sem área.');
      if (!s.h || !s.t) return requestDimensions(a);
      n.settings = s;
      pts
        .slice(1)
        .forEach((b, i) =>
          n.walls.push({ id: G.id(), a: pts[i], b, h: s.h, t: s.t, panel: s.panel || '', internal: !!s.internal }),
        );
      apply(n, true);
    } else if (tool === 'Telhado') {
      const { roofKind, slope, eaves, h, ridge, high, tile, color } = draft;
      if (!(h > 0)) throw Error('Informe a altura da base do telhado.');
      const item = { id: G.id(), kind: tool, a: start, b: a, ...clean({ h, roofKind, slope, eaves, ridge, high, tile, color }) };
      n.items.push(item);
      apply(n);
    } else {
      n.items.push({ id: G.id(), kind: tool, a: start, b: a, h: tool === 'Cota' ? 1 : draft.h });
      apply(n);
    }
    start = chain && G.dist(a, first) > 0.0001 ? a : null;
    typed = '';
    paint();
  }
  function numeric(v) {
    const d = Number(v.replace(',', '.'));
    if (!start || !Number.isFinite(d) || d <= 0) throw Error('Informe uma distância positiva.');
    // A direção após digitar uma distância vem do gesto seguinte, mesmo se o cursor
    // ainda estiver longe do extremo que acabou de ser criado.
    const origin = lastTyped || start;
    let t = cursor && G.dist(cursor, origin) > 0.001 ? G.angle({ a: origin, b: cursor }) : 0;
    if (p.settings.ortho) t = Math.round(t / (Math.PI / 2)) * (Math.PI / 2);
    lastTyped = cursor;
    addPoint([start[0] + d * Math.cos(t), start[1] + d * Math.sin(t)]);
  }
  function remove() {
    if (!sel.length || !edit) return;
    if (
      sel.some((id) => p.walls.some((w) => w.id === id)) &&
      !confirm('Excluir os trechos selecionados e suas aberturas? O perímetro pode ficar aberto.')
    )
      return;
    const ids = sel;
    sel = [];
    piece = null;
    mutate((n) => {
      for (const k of ['walls', 'items', 'gaps']) n[k] = n[k].filter((i) => !ids.includes(i.id) && !ids.includes(i.wall));
      n.labels = n.labels.filter((l) => !ids.some((id) => id.startsWith('room:') && m.rooms[+id.slice(5)]?.label?.id === l.id));
    });
  }
  function copy() {
    clip = clone(['walls', 'items', 'gaps'].map((k) => p[k].filter((i) => sel.includes(i.id) || sel.includes(i.wall))));
    panel();
  }
  function paste() {
    if (!clip) return;
    const mapId = new Map(),
      next = [];
    mutate((n) => {
      for (const [j, k] of ['walls', 'items', 'gaps'].entries())
        for (const item of clone(clip[j])) {
          const id = G.id();
          mapId.set(item.id, id);
          item.id = id;
          next.push(id);
          if (item.wall) {
            if (mapId.has(item.wall)) item.wall = mapId.get(item.wall);
            else item.d += item.width;
          } else for (const key of ['a', 'b']) item[key] = item[key].map((v) => v + 0.5);
          n[k].push(item);
        }
      sel = next;
    }, true);
  }
  // Encaixe automático de portas e janelas (Alt solta). Tolerância em metros proporcional ao zoom.
  let semEncaixe = false;
  const encaixeVao = (w, t, g, plan = p) => (semEncaixe ? { t } : alinhar(w, t, g, plan, Math.max(0.05, 16 / zoom)));
  // Roda do mouse e pinça do trackpad (ctrl + roda): zoom contínuo, sem saltos
  map.onwheel = (e) => {
    e.preventDefault();
    const r = map.getBoundingClientRect(),
      dy = Math.max(-60, Math.min(60, e.deltaY * (e.deltaMode === 1 ? 16 : 1)));
    zoomAt(Math.exp(-dy * (e.ctrlKey ? 0.012 : 0.0022)), e.clientX - r.left, e.clientY - r.top);
  };
  // Toque (iPad e celular): dois dedos = pinça para aproximar, afastar e arrastar, com o ponto entre os dedos parado.
  // Um dedo só marca ponto ao soltar, para o primeiro dedo de uma pinça não desenhar nada.
  const toques = new Map();
  let pinca = null,
    tocou = null,
    quadroPinca = 0;
  const doisDedos = () => {
    const [a, b] = [...toques.values()],
      r = map.getBoundingClientRect();
    return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, x: (a.x + b.x) / 2 - r.left, y: (a.y + b.y) / 2 - r.top };
  };
  for (const t of ['gesturestart', 'gesturechange', 'gestureend']) root.addEventListener(t, (e) => e.preventDefault());
  map.oncontextmenu = (e) => e.preventDefault();
  map.onpointerdown = (e) => {
    e.preventDefault();
    root.focus();
    map.setPointerCapture(e.pointerId);
    semEncaixe = e.altKey;
    if (e.pointerType === 'touch') {
      toques.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (toques.size >= 2) {
        drag = null;
        tocou = null;
        live.hidden = true;
        const g = doisDedos();
        pinca = { d: g.d, z: zoom, wx: (g.x - ox) / zoom, wy: (g.y - oy) / zoom };
        return;
      }
    }
    const el = e.target.closest('[data-id]'),
      id = el?.dataset.id;
    if (e.button || (['Selecionar', 'Mover'].includes(tool) && !id)) {
      drag = { pan: true, x: e.clientX, y: e.clientY, ox, oy };
      return;
    }
    if (pickingWall) {
      const wall = p.walls.find((w) => w.id === id);
      if (!wall || !aligned(wall)) {
        msg('Selecione uma parede horizontal ou vertical.');
        return;
      }
      pickingWall = false;
      sel = [id];
      paint();
      commands.adjacent();
      return;
    }
    if (tool === 'Apagar') {
      if (id && find(p, id)) {
        sel = [id];
        remove();
      }
      return;
    }
    if (['Porta', 'Janela', 'Abertura'].includes(tool)) {
      drag = { gap: true };
      return;
    }
    if (['Selecionar', 'Mover'].includes(tool)) {
      if (!id) return;
      if (e.shiftKey) {
        sel = sel.includes(id) ? sel.filter((k) => k !== id) : [...sel, id];
        paint();
        return;
      }
      if (!sel.includes(id) || (piece !== id && id.includes(':'))) select(id);
      if (edit && (find(p, id) || id === 'ref')) drag = { id, end: el.dataset.end, from: raw(e) };
      return;
    }
    if (e.pointerType === 'touch') {
      tocou = { pt: snap(e), x: e.clientX, y: e.clientY };
      return;
    }
    try {
      lastTyped = null;
      addPoint(snap(e));
    } catch (err) {
      msg(err.message);
    }
  };
  map.onpointercancel = (e) => {
    toques.delete(e.pointerId);
    if (!toques.size) pinca = null;
    tocou = null;
    drag = null;
    draw();
  };
  map.onpointerleave = () => (live.hidden = true);
  map.onpointermove = (e) => {
    if (e.pointerType === 'touch' && toques.has(e.pointerId)) {
      toques.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinca) {
        if (toques.size >= 2) {
          const g = doisDedos(),
            z = Math.min(1600, Math.max(0.01, (pinca.z * g.d) / pinca.d));
          zoom = z;
          ox = g.x - pinca.wx * z;
          oy = g.y - pinca.wy * z;
          if (!quadroPinca)
            quadroPinca = requestAnimationFrame(() => {
              quadroPinca = 0;
              draw();
            });
        }
        return;
      }
      if (tocou && Math.hypot(tocou.x - e.clientX, tocou.y - e.clientY) > 12) tocou = null;
    }
    semEncaixe = e.altKey;
    if (bar.contains(e.target)) return;
    if (drag?.pan) {
      ox = drag.ox + e.clientX - drag.x;
      oy = drag.oy + e.clientY - drag.y;
      draw();
      return;
    }
    cursor = snap(e);
    $('[data-pos]').textContent = ' · X ' + fmt(cursor[0]) + ' · Y ' + fmt(cursor[1]) + ' m';
    const g = $('.pl-guide');
    if (!g) return;
    const [x, y] = cursor,
      r = 6 / zoom;
    let hint = '';
    if (bar.contains(e.target)) return;
    live.hidden = true;
    function badge(message, error = false) {
      live.hidden = false;
      live.textContent = message;
      live.classList.toggle('bad', error);
      const rect = map.getBoundingClientRect();
      live.style.left = Math.max(6, Math.min(e.clientX - rect.left + 15, rect.width - live.offsetWidth - 6)) + 'px';
      live.style.top = Math.max(6, e.clientY - rect.top - 46) + 'px';
    }
    const moving = drag?.id && find(p, drag.id);
    if (['Porta', 'Janela', 'Abertura'].includes(tool) || moving?.wall) {
      const near = nearest(raw(e)),
        gap = moving?.wall ? moving : draft;
      if (near && near.d <= Math.max(0.25, 14 / zoom)) {
        const { w } = near,
          al = encaixeVao(w, near.t, gap),
          { d, error } = opening(w, al.t, gap, p.gaps);
        const color = error ? '#ba4040' : '#068374';
        hint = line(w.a, w.b, color, Math.max(w.t, 9 / zoom), 'opacity=".4"');
        if (d != null) hint += line(G.at(w, d), G.at(w, d + gap.width), color, Math.max(w.t, 10 / zoom));
        if (!error && al.de) hint += line(al.de, G.at(w, al.t), '#c08a1e', 1.5 / zoom, `stroke-dasharray="${6 / zoom}"`);
        badge(error || fmt(d) + ' m  |  ' + fmt(gap.width) + ' m  |  ' + fmt(G.len(w) - d - gap.width) + ' m' + (al.nome ? '  ·  ' + al.nome : ''), !!error);
      }
    }
    if (start) {
      const L = G.dist(start, cursor);
      const dx = Math.abs(x - start[0]),
        dy = Math.abs(y - start[1]);
      badge(
        ['Cômodo', 'Varanda', 'Escada', 'Telhado'].includes(tool)
          ? fmt(dx) + ' × ' + fmt(dy) + ' m · ' + fmt(dx * dy) + ' m²'
          : fmt(L) + ' m · ' + Math.round((Math.atan2(start[1] - y, x - start[0]) * 180) / Math.PI) + '°',
      );
      hint = ['Cômodo', 'Varanda', 'Escada', 'Telhado'].includes(tool)
        ? `<polygon points="${G.rect(start, cursor).join(' ')}" fill="#189a9015" stroke="#108778" stroke-width="${2 / zoom}"/>`
        : line(start, cursor, '#13857b', p.settings.t || 2 / zoom);
    }
    if (drag?.id && drag.end) {
      const w = find(p, drag.id);
      hint = line(w[drag.end === 'a' ? 'b' : 'a'], cursor);
    }
    if (drag?.id && !drag.end && !moving?.wall) hint = line(drag.from, cursor);
    if (start || drag || tool !== 'Selecionar')
      hint += `<path d="M${x} ${y - 2000}v4000M${x - 2000} ${y}h4000" fill="none" stroke="#188778" stroke-dasharray="${r}" stroke-width="${1 / zoom}"/><circle cx="${x}" cy="${y}" r="${r}" fill="white" stroke="#188778" stroke-width="${2 / zoom}"/>`;
    g.innerHTML = hint;
  };
  map.onpointerup = (e) => {
    if (e.pointerType === 'touch') {
      toques.delete(e.pointerId);
      if (pinca) {
        if (!toques.size) pinca = null;
        drag = null;
        tocou = null;
        return;
      }
      if (tocou) {
        const t = tocou;
        tocou = null;
        if (Math.hypot(t.x - e.clientX, t.y - e.clientY) <= 12)
          try {
            lastTyped = null;
            addPoint(t.pt);
          } catch (err) {
            msg(err.message);
          }
        return;
      }
    }
    const d = drag;
    drag = null;
    if (!d) return;
    if (d.pan) {
      if (Math.hypot(d.x - e.clientX, d.y - e.clientY) < 3) {
        sel = [];
        piece = null;
        paint();
      }
      return;
    }
    if (d.gap) {
      try {
        addPoint(raw(e));
      } catch (err) {
        msg(err.message);
      }
      return;
    }
    if (G.dist(raw(e), d.from) * zoom < 4) return;
    const a = snap(e),
      shift = (b) => b.map((v, i) => +(v + Math.round((a[i] - d.from[i]) / step) * step).toFixed(6));
    mutate((n) => {
      const changes = new Map();
      if (d.end) changes.set(G.key(find(n, d.id)[d.end]), a);
      else
        for (const id of sel) {
          if (id === 'ref' && n.ref && !n.ref.lock) {
            n.ref.a = shift(n.ref.a);
            continue;
          }
          const obj = find(n, id);
          if (!obj) continue;
          if (obj.wall) {
            if (!sel.includes(obj.wall)) {
              const { w, t } = nearest(a);
              const placement = opening(w, encaixeVao(w, t, obj, n).t, obj, n.gaps);
              if (placement.error) throw Error(placement.error);
              obj.wall = w.id;
              obj.d = placement.d;
            }
          } else if (obj.kind) {
            obj.a = shift(obj.a);
            obj.b = shift(obj.b);
          } else for (const k of ['a', 'b']) changes.set(G.key(obj[k]), shift(obj[k]));
        }
      movePoints(n, changes);
    }, true);
  };
  async function record(cmd) {
    if (time !== null || !p.settings.manual || !execute) return;
    const ids = ['done', 'undone'].includes(cmd)
      ? [piece]
      : m.pieces
          .filter((e) => e.wall?.id === sel[0] && e.phase === (cmd === 'wallDone' ? 'placas' : 'fundacao'))
          .map((e) => e.id);
    const nota = $('[data-note]').value,
      file = $('[data-photo]').files[0],
      foto = file ? (await (await import('./arquivos.js')).image(file, 1150)).src : null;
    if (dirty) return msg('Salve a planta antes de registrar a execução.');
    Object.assign(
      data,
      await API.post(url + '/execucoes', { rev: data.rev, seq: data.seq, ids: ids.map(id => index ? index + '/' + id : id), nota, foto, feito: cmd !== 'undone' }),
    );
    msg('Registro atualizado.');
    paint();
  }
  async function loadTab(k) {
    tab = k;
    fields.parentNode.scrollTop = 0;
    paint();
    if (k === 'Versões') history.splice(0, history.length, ...(await API.get(url + '/versoes')));
    if (k === 'Modelos') await carregarModelos();
    panel();
  }
  function replace(n, origem) {
    const vazia = floors.length === 1 && !p.walls.length && !p.items.length;
    if (!n || !edit || (!vazia && !confirm(origem ? 'Substituir o desenho deste andar?' : 'Substituir todos os andares no rascunho?'))) return;
    sel = [];
    start = null;
    piece = null;
    tab = 'Desenho';
    if (origem) apply({ ...clone(n), settings: { ...n.settings, manual: !!p.settings.manual } });
    else loadProject(n);
    fit();
    if (origem) msg('Modelo aplicado: ' + origem + '. Ajuste o que precisar e salve.');
  }
  function extend(k) {
    const a = selected()[k];
    configure('Parede');
    start = first = a;
    paint();
  }
  function directed(i) {
    const input = $('[data-distance]'),
      d = Number(input.value.replace(',', '.'));
    if (!(d > 0 && d <= 1000)) {
      input.focus();
      throw Error('Informe a distância em metros.');
    }
    const [dx, dy] = [
      [-1, 0],
      [0, -1],
      [0, 1],
      [1, 0],
    ][i];
    lastTyped = null;
    root.focus();
    addPoint([start[0] + d * dx, start[1] + d * dy]);
  }
  const commands = {
    extendA: () => extend('a'),
    extendB: () => extend('b'),
    finish: () => configure('Selecionar'),
    connect: () => addPoint(first),
    outline: () => configure('Perímetro'),
    templates: () => abrirGaleria(),
    port: () => configure('Porta'),
    windowTool: () => configure('Janela'),
    neighbor() {
      pickingWall = true;
      sel = [];
      paint();
    },
    adjacent: () => commands.room(selected()),
    room(wall) {
      let origin = start || [0, 0],
        shared = null;
      if (wall) {
        const horizontal = wall.a[1] === wall.b[1];
        origin = [Math.min(wall.a[0], wall.b[0]), Math.min(wall.a[1], wall.b[1])];
        const mid = [(wall.a[0] + wall.b[0]) / 2, (wall.a[1] + wall.b[1]) / 2];
        mid[horizontal ? 1 : 0] += wall.t / 2 + 0.001;
        shared = { horizontal, length: G.len(wall), reverse: m.rooms.some((r) => G.inside(mid, r.poly[0])) };
      }
      roomDialog(
        root,
        wall || comPadrao(p.settings),
        !!start,
        (dx, dy, h, t, name) => {
          const n = clone(p),
            end = [origin[0] + dx, origin[1] + dy],
            pts = G.rect(origin, end);
          n.settings.h = h;
          n.settings.t = t;
          pts.forEach((a, i) =>
            n.walls.push({
              id: G.id(),
              a,
              b: pts[(i + 1) % 4],
              h,
              t,
              internal: !!n.settings.internal,
              panel: wall ? wall.panel : n.settings.panel || '',
            }),
          );
          G.split(n);
          const center = [origin[0] + dx / 2, origin[1] + dy / 2];
          const rooms = G.model(n).rooms;
          if (
            wall &&
            (rooms.length !== m.rooms.length + 1 ||
              m.rooms.some(
                (r) =>
                  G.inside(center, r.poly[0]) || !rooms.some((v) => G.inside(r.a, v.poly[0]) && Math.abs(v.area - r.area) < 1e-5),
              ))
          )
            throw Error('O ambiente invade a planta. Escolha o outro lado ou outra parede.');
          if (rooms.length <= m.rooms.length) throw Error('Esse contorno não cria um novo ambiente.');
          if (name) {
            const room = rooms.find((r) => G.inside(center, r.poly[0]) && !r.label);
            if (!room) throw Error('Confira o centro do cômodo e as paredes existentes.');
            n.labels.push({ id: G.id(), a: room.a, name });
          }
          apply(n);
          configure('Selecionar');
          fit();
          msg('Cômodo criado. Selecione uma parede para ampliar a planta.');
        },
        shared,
      );
    },
    addFloor,
    async discard() {
      if (saving) return msg('Aguarde o salvamento terminar.');
      if (dirty && !confirm('Descartar as alterações de todos os andares desde o último salvamento?')) return;
      if (dirty) {
        try { localStorage.removeItem(cache); } catch {
          if (!confirm('Não foi possível limpar o rascunho local. Sair mesmo assim?')) return;
        }
      }
      await leave();
    },
    async close() {
      await save();
      if (!dirty) await leave();
    },
    fold() {
      root.classList.toggle('fold');
    },
    save,
    undo: () => travel(true),
    redo: () => travel(false),
    fit,
    plus() {
      if (!map.hidden) zoomAt(1.2);
      scene?.view('+');
    },
    minus() {
      if (!map.hidden) zoomAt(1 / 1.2);
      scene?.view('-');
    },
    full: () => (document.fullscreenElement ? document.exitFullscreen() : root.requestFullscreen()),
    copy,
    paste,
    delete: remove,
    join: () => mutate((n) => G.join(n, ...sel.map((id) => find(n, id)))),

    clear() {
      piece = null;
      sel = [];
      paint();
    },
    pan() {
      host.dataset.pan = String(host.dataset.pan !== 'true');
      $('[data-c=pan]').classList.toggle('on', host.dataset.pan === 'true');
    },
    resetTime() {
      time = null;
      paint();
    },
    calibrate() {
      refMode = true;
      configure('Calibrar');
    },
    removeRef: () => mutate((n) => delete n.ref),
    newPanel() {
      const name = prompt('Nome da placa');
      if (!name) return;
      const values = ['Comprimento', 'Altura', 'Espessura'].map((k) => Number(prompt(k + ' (m)')?.replace(',', '.')));
      mutate((n) => n.panels.push({ id: G.id(), name, width: values[0], h: values[1], t: values[2] }));
    },
    cover() {
      const ring = m.outer.length === 1 ? m.outer[0][0] : null;
      if (!ring) throw Error('Feche o perímetro das paredes antes de cobrir a construção.');
      const [x, y, X, Y] = G.bounds(ring);
      if (Math.abs(G.area(ring) - (X - x) * (Y - y)) > 1e-6)
        throw Error('Perímetro irregular. Use a ferramenta Telhado e cubra cada ala com um retângulo.');
      const item = { id: G.id(), kind: 'Telhado', a: [x, y], b: [X, Y], ...clean(roofDraft()) };
      mutate((n) => n.items.push(item));
      sel = [item.id];
      paint();
    },
    newTile() {
      const name = prompt('Nome da telha');
      if (!name) return;
      const values = ['Comprimento útil', 'Largura útil'].map((k) => Number(prompt(k + ' (m)')?.replace(',', '.')));
      mutate((n) => (n.tiles ||= []).push({ id: G.id(), name, useL: values[0], useW: values[1] }));
    },
    catalog() {
      mutate((n) => {
        const ids = new Set(data.catalog.panels.map((v) => v.id));
        n.panels = n.panels.filter((v) => !ids.has(v.id)).concat(clone(data.catalog.panels));
        Object.assign(n.settings, data.catalog.settings);
      });
    },
    async publish() {
      if (!confirm('Atualizar os padrões da empresa para novas plantas?')) return;
      const { h, t, panel, postX, postY, spacing, between, corners, cuts, lintel, labor } = p.settings;
      data.catalog = await API.put('/api/catalogo-planta', {
        versao: data.catalog.versao,
        panels: p.panels,
        settings: { h, t, panel, postX, postY, spacing, between, corners, cuts, lintel, labor },
      });
      msg('Padrões publicados.');
    },
    async template() {
      await carregarModelos();
      const copy = clone(p);
      delete copy.ref;
      copy.settings.manual = false;
      salvarComo(
        root,
        library.filter((m) => !m.pronto),
        async (dados) => {
          await API.post('/api/modelos-planta', { ...dados, p: copy });
          msg(dados.modelo ? 'Andar adicionado ao modelo.' : 'Modelo salvo.');
          await loadTab('Modelos');
        },
      );
    },
  };
  root.onclick = async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const k = b.dataset.c;
    try {
      if (k?.startsWith('dir')) return directed(+k.slice(3));
      if (b.dataset.tool) return configure(b.dataset.tool);
      if (/^vao\d+$/.test(k) && MODELOS_VAO[tool]) {
        usarModelo(tool, +k.slice(3));
        return paint();
      }
      if (/^pw\d+$/.test(k)) {
        const [, h, t, internal] = MODELOS_PAREDE[+k.slice(2)];
        return mutate((n) => Object.assign(n.settings, { h, t, internal }));
      }
      if (Object.hasOwn(commands, k)) return await commands[k]();
      if (['done', 'undone', 'wallDone', 'baseDone'].includes(k)) return await record(k);
      if (k.startsWith('pick')) {
        sel = [k.slice(4)];
        return paint();
      }
      if (k.startsWith('dropTile')) {
        const t = p.tiles[+k.slice(8)];
        if (!t || !confirm('Excluir a telha ' + t.name + '?')) return;
        return mutate((n) => {
          n.tiles = n.tiles.filter((x) => x.id !== t.id);
          for (const i of n.items) if (i.tile === t.id) delete i.tile;
        });
      }
      if (k.startsWith('restore')) return replace(await API.get(url + '/versoes/' + k.slice(7)));
      if (k.startsWith('photo')) {
        const { foto } = await API.get(url + '/foto/' + k.slice(5));
        const img = new Image();
        img.src = foto;
        b.replaceWith(img);
        return;
      }
      if (['2D', '3D', 'Dividida'].includes(k)) return await switchView(k);
      if (b.closest('.pl-tabs')) return await loadTab(k);
      scene?.view(k);
    } catch (err) {
      msg(err.message);
    }
  };
  root.oninput = (e) => {
    if (e.target.matches('[data-search],[data-area],[data-rooms]')) results();
    if (e.target.matches('[data-time]')) {
      time = +e.target.value / 100;
      draw();
      updateScene();
      msg('Simulação · ' + e.target.value + '%');
    }
  };
  root.onchange = async (e) => {
    const el = e.target,
      file = el.files?.[0];
    try {
      if (el.matches('[data-floor]')) return activate(Number(el.value));
      if (el.dataset.group) return property(el);
      if (el.matches('[data-time]')) return panel();
      if (el.matches('[data-piece]')) {
        piece = el.value;
        paint();
        return;
      }
      if (el.matches('[data-json]') && file) return replace(JSON.parse(await file.text()));
      if (el.matches('[data-import]') && file) {
        const r = await (await import('./arquivos.js')).image(file, 2050);
        refMode = true;
        mutate(
          (n) =>
            (n.ref = {
              src: r.src,
              a: [0, 0],
              width: r.width / 100,
              height: r.height / 100,
              opacity: 0.55,
              rotation: 0,
              lock: true,
              hidden: false,
            }),
        );
        fit();
        configure('Calibrar');
      }
      if (el.matches('[data-export]')) {
        const kind = el.value, suffix = floors.length > 1 ? ' · ' + G.levelName(index) : '';
        el.selectedIndex = 0;
        if (kind === 'Maquete PNG' && three.hidden) await switchView('3D');
        await (
          await import('./arquivos.js')
        ).output(kind, kind === 'JSON' ? project() : p, m, data.company + ' · ' + o.nome + suffix, report(), memory, scene?.canvas, {
          company: data.company,
          name: o.nome + suffix,
          revision: dirty ? 'Rascunho' : data.rev ? 'Revisão ' + data.rev : 'Nova planta',
        });
      }
    } catch (err) {
      msg(err.message);
    }
  };
  root.onkeydown = (e) => {
    e.stopPropagation();
    if (e.target.matches('input,select,textarea')) {
      if (e.target.matches('[data-distance]')) {
        const i = ['ArrowLeft', 'ArrowUp', 'ArrowDown', 'ArrowRight'].indexOf(e.key);
        try {
          if (i >= 0) {
            e.preventDefault();
            directed(i);
          } else if (e.key === 'Enter') numeric(e.target.value);
          else if (e.key === 'Escape') configure('Selecionar');
        } catch (err) {
          msg(err.message);
        }
      }
      return;
    }
    const k = e.key.toLowerCase();
    try {
      if (e.ctrlKey || e.metaKey) {
        const action = { z: e.shiftKey ? 'redo' : 'undo', y: 'redo', c: 'copy', v: 'paste', s: 'save' }[k];
        if (action) {
          e.preventDefault();
          Promise.resolve(commands[action]()).catch((e) => msg(e.message));
        }
        return;
      }
      if (k === 'escape') {
        if (layout === '3D') {
          sel = [];
          piece = null;
          paint();
        } else configure('Selecionar');
        return;
      }
      if (
        start &&
        ['Parede', 'Perímetro'].includes(tool) &&
        ['arrowleft', 'arrowup', 'arrowdown', 'arrowright'].includes(k) &&
        typed
      ) {
        e.preventDefault();
        directed(['arrowleft', 'arrowup', 'arrowdown', 'arrowright'].indexOf(k));
        return;
      }
      if (start && !['Cômodo', 'Varanda', 'Escada', 'Telhado'].includes(tool) && /^[\d.,]$/.test(k)) {
        typed += k;
        if ($('[data-distance]')) $('[data-distance]').value = typed;
        msg(typed + ' m');
        return;
      }
      if (start && k === 'backspace') {
        typed = typed.slice(0, -1);
        if ($('[data-distance]')) $('[data-distance]').value = typed;
        msg(typed + ' m');
        return;
      }
      if (start && k === 'enter' && typed) {
        e.preventDefault();
        numeric(typed);
        return;
      }
      if ((k === 'delete' || k === 'backspace') && sel.length) remove();
      if (edit && k === 'p') configure('Parede');
    } catch (err) {
      msg(err.message);
    }
  };
  for (const [k, label] of Object.entries({
    close: edit ? 'Salvar e sair' : 'Fechar editor',
    full: 'Tela cheia',
    undo: 'Desfazer',
    redo: 'Refazer',
    plus: 'Aproximar',
    minus: 'Afastar',
    fold: 'Mostrar ou ocultar painel',
  })) {
    const b = root.querySelector('[data-c="' + k + '"]');
    b.title = label;
    b.setAttribute('aria-label', label);
  }
  const warn = (e) => {
    if (dirty) {
      e.preventDefault();
      e.returnValue = '';
    }
  };
  window.addEventListener('beforeunload', warn);
  const ro = new ResizeObserver(() => draw());
  ro.observe(map);
  async function leave() {
    if (closed) return;
    if (document.fullscreenElement === root) await document.exitFullscreen();
    dispose();
    await APP.reload();
    APP.render();
  }
  function dispose() {
    closed = true;
    ro.disconnect();
    narrow.removeEventListener('change', syncPanel);
    scene?.dispose();
    root.remove();
    window.removeEventListener('beforeunload', warn);
    delete APP.closePlan;
  }
  APP.closePlan = dispose;
  let local;
  try {
    local = localStorage.getItem(cache);
  } catch {}

  if (local && edit)
    try {
      const d = JSON.parse(local);
      if (confirm('Recuperar rascunho local da revisão ' + d.rev + '? A atual é ' + data.rev + '.')) loadProject(d.p, d.index);
    } catch (e) {
      msg(e.message);
    }
  paint();
  fit();
}
