const { test } = require('node:test'),
  assert = require('node:assert/strict');
const G = require('../public/js/planta/motor'),
  { polygon, wall, demo } = require('./planta-fixture');
const { subir, massa } = require('./helpers');
const rect = () => polygon(G.rect([0, 0], [4, 3]));
for (const [name, pts, area] of [
  ['4 × 3', G.rect([0, 0], [4, 3]), 12],
  ['quadrada', G.rect([0, 0], [4, 4]), 16],
  [
    'L',
    [
      [0, 0],
      [5, 0],
      [5, 2],
      [2, 2],
      [2, 4],
      [0, 4],
    ],
    14,
  ],
  [
    'U',
    [
      [0, 0],
      [6, 0],
      [6, 5],
      [4, 5],
      [4, 2],
      [2, 2],
      [2, 5],
      [0, 5],
    ],
    24,
  ],
  [
    'recuo',
    [
      [0, 0],
      [6, 0],
      [6, 4],
      [4, 4],
      [4, 3],
      [3, 3],
      [3, 4],
      [0, 4],
    ],
    23,
  ],
  [
    'diagonal',
    [
      [0, 0],
      [4, 0],
      [4, 3],
    ],
    6,
  ],
])
  test(name, () => {
    const m = G.model(polygon(pts));
    assert.equal(G.area(pts), area);
    assert.equal(m.rooms.length, 1);
    assert.ok(m.rooms[0].area < area && m.rooms[0].area > area * 0.85);
    assert.ok(m.pieces.some((e) => e.path));
  });
test('cômodos e interseções', () => {
  const p = rect();
  assert.ok(Math.abs(G.model(p).rooms[0].area - 3.9 * 2.9) < 1e-6);
  p.walls.push(wall([2, 0], [2, 3], true), wall([0, 1], [4, 1], true), wall([0, 0], [2, 0]));
  G.split(p);
  assert.equal(p.walls.length, 12);
  assert.equal(G.model(p).rooms.length, 4);
  assert.equal(G.model(demo()).rooms.length, 5);
});
test('área dos fragmentos, vãos e progresso', () => {
  const p = rect(),
    w = p.walls[0];
  p.gaps.push({ id: 'porta', wall: w.id, d: 0.1, h: 2, width: 0.8, sill: 0, kind: 'Porta' });
  const m = G.model(p),
    plates = m.pieces.filter((e) => e.panel);
  assert.ok(Math.abs(plates.flatMap((e) => e.parts).reduce((v, [x, y, X, Y]) => v + (X - x) * (Y - y), 0) - (42 - 1.6)) < 1e-6);
  const { result } = G.progress(p, m, [{ k: 'placas', f: 0.35 }], [], 'Andamento real', null);
  assert.equal(plates.filter((e) => result.get(e.id)).length, Math.round(0.35 * plates.length));
  p.gaps.push({ ...p.gaps[0], id: 'janela', kind: 'Janela' });
  assert.throws(() => G.model(p), /sobreposta/);
});
test('revisões, permissões, execução protegida e obra antiga', async (t) => {
  const api = await subir();
  t.after(api.fechar);
  const { admin, ok } = api,
    { obra } = await massa(api),
    url = '/api/plantas/' + obra,
    p = demo();
  assert.equal((await ok(admin.get(url))).p, null);
  const limited = await api.usuario('restrito', ['painel:ver']);
  assert.equal((await limited.get(url)).status, 403);
  const viewer = await api.usuario('leitura', ['obras:ver']);
  assert.equal((await viewer.put(url, { p, rev: 0, seq: 0 })).status, 403);
  p.settings.manual = true;
  p.ref = {
    a: [0, 0],
    width: 5,
    height: 4,
    opacity: 0.4,
    rotation: 0,
    src: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFgAI/ScL1WQAAAABJRU5ErkJggg==',
  };
  await ok(admin.put(url, { p, rev: 0, seq: 0 }));
  assert.deepEqual((await ok(admin.get(url))).p, p);
  assert.equal((await admin.put(url, { p, rev: 0, seq: 0 })).status, 409);
  const piece = G.model(p).pieces.find((e) => e.panel);
  await ok(admin.post(url + '/execucoes', { rev: 1, seq: 0, ids: [piece.id], feito: true }));
  piece.wall.h = 3.5;
  assert.equal((await admin.put(url, { p, rev: 1, seq: 1 })).status, 409);
  await ok(admin.put(url, { p, rev: 1, seq: 1, confirmar: true }));
  assert.equal((await ok(admin.get(url))).events[0].valido, false);
  assert.equal((await ok(admin.get(url + '/versoes'))).length, 2);
  const old = await ok(admin.get(url + '/versoes/1'));
  assert.equal(old.walls[0].h, 3);
  assert.deepEqual(old.ref, p.ref);
  const backup = await ok(admin.get('/api/backup/exportar'));
  assert.equal(backup.tabelas.basesplanta.length, 1);
  assert.equal(backup.tabelas.execucoes.length, 1);
  await ok(admin.post('/api/backup/importar', backup));
});
test('isolamento entre instalações independentes da empresa', async () => {
  const a = await subir();
  let obra;
  try {
    obra = (await massa(a)).obra;
    await a.ok(a.admin.put('/api/plantas/' + obra, { p: rect(), rev: 0, seq: 0 }));
    await a.ok(a.admin.post('/api/modelos-planta', { nome: 'Privado', p: rect() }));
    await a.ok(a.admin.put('/api/catalogo-planta', { versao: 0, settings: { h: 3 }, panels: rect().panels }));
    const backup = await a.ok(a.admin.get('/api/backup/exportar'));
    assert.equal(backup.tabelas.plantas.length, 1);
  } finally {
    await a.fechar();
  }
  const b = await subir();
  try {
    assert.equal((await b.admin.get('/api/plantas/' + obra)).status, 404);
    const modelos = await b.ok(b.admin.get('/api/modelos-planta'));
    assert.deepEqual(modelos.filter((m) => !m.pronto), []);
    assert.ok(modelos.length && modelos.every((m) => m.pronto));
    const other = (await massa(b)).obra;
    assert.equal((await b.ok(b.admin.get('/api/plantas/' + other))).catalog.versao, 0);
  } finally {
    await b.fechar();
  }
});
test('quatro coberturas, juntas de pilares e simulação independente', () => {
  for (const roof of ['Uma água', 'Duas águas', 'Quatro águas', 'Laje']) {
    const p = rect();
    p.settings.roof = roof;
    p.settings.eaves = 0.2;
    const m = G.model(p);
    assert.equal(m.pieces.filter((e) => e.path).length, { 'Uma água': 1, 'Duas águas': 2, 'Quatro águas': 4, Laje: 1 }[roof]);
    assert.equal(m.pieces.filter((e) => e.item).length, 6);
    assert.ok(m.totals['Cobertura (m²)'] >= 4.5 * 3.5 - 1e-6);
    p.settings.manual = true;
    const phases = ['terra', 'fundacao', 'placas', 'telhado'].map((k) => ({ k, f: 0 })),
      events = [{ elemento: 'terra', feito: true }];
    const view = (time) => G.progress(p, m, phases, events, 'Andamento real', time);
    assert.equal(view(null).pct, 25);
    assert.equal(view(1).pct, 100);
    assert.equal(view(0).pct, 0);
    assert.equal(view(null).pct, 25);
  }
});
test('divisão conserva vãos, união conserva posições, encontro dentro de porta é recusado', () => {
  const p = rect(),
    w = p.walls[0];
  p.gaps.push({ id: 'porta', kind: 'Porta', d: 2.5, width: 0.8, h: 2, sill: 0, wall: w.id });
  p.walls.push(wall([2, 0], [2, 1], true));
  G.split(p);
  assert.equal(p.gaps[0].d, 0.5);
  assert.equal(p.gaps[0].wall, p.walls[1].id);
  p.walls.pop();
  G.join(p, p.walls[0], p.walls[1]);
  assert.equal(p.gaps[0].d, 2.5);
  p.walls.push(wall([3, 0], [3, 1], true));
  assert.throws(() => G.split(p), /Interseção/);
});
test('modulação entre pilares usa os vãos livres', () => {
  const p = rect();
  p.settings.between = true;
  const m = G.model(p),
    parts = m.pieces.filter((e) => e.panel && e.wall === p.walls[0]).flatMap((e) => e.parts);
  assert.ok(parts.every(([a, , b]) => a >= 0.06 - 1e-6 && b <= 3.94 + 1e-6 && (b <= 1.94 + 1e-6 || a >= 2.06 - 1e-6)));
  assert.equal(m.pieces.length, new Set(m.pieces.map((e) => e.id)).size);
});
test('holograma legado, pesos parciais e preservação das fases não iniciadas', () => {
  const vm = require('node:vm'),
    fs = require('node:fs'),
    window = {};
  vm.runInNewContext(fs.readFileSync(require.resolve('../public/js/holo.js'), 'utf8'), { window });
  const est = window.HOLO.estado(
    [
      { nome: 'Placas', status: 'Em andamento', peso: 3, pct: 40 },
      { fase: 'placas', peso: 1, status: 'Pendente' },
    ],
    () => true,
  );
  assert.ok(Math.abs(est[2].f - 0.3) < 1e-6);
  assert.equal(est[2].late, true);
  assert.match(window.HOLO.view(est, { titulo: 'Legado', planta: 'Em L', ang: 0, passos: [] }), /hg-svg/);
  const p = rect(),
    m = G.model(p),
    real = G.progress(p, m, est, [], 'Andamento real', null);
  const panels = m.pieces.filter((e) => e.panel);
  assert.equal(panels.filter((e) => real.result.get(e.id)).length, Math.round(0.3 * panels.length));
  for (const e of m.pieces.filter((e) => e.phase !== 'placas')) assert.equal(real.result.get(e.id), 0);
});
// ---- Telhado desenhado por partes ----
const roofItem = (extra = {}) => ({
  id: G.id(),
  kind: 'Telhado',
  a: [0, 0],
  b: [4, 3],
  h: 3,
  roofKind: 'Duas águas',
  slope: 30,
  eaves: 0.5,
  ...extra,
});
const withRoof = (...items) => {
  const p = rect();
  delete p.settings.roof;
  p.items = items;
  return p;
};
const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-6, (msg || '') + ' ' + a + ' ≠ ' + b);
test('telhado: área, cumeeira, espigões e calhas de cada tipo', () => {
  const f = Math.hypot(1, 0.3);
  const casos = {
    Laje: { faces: 1, area: 20, ridge: 0, hips: 0, eave: 0 },
    'Uma água': { faces: 1, area: 20 * f, ridge: 0, hips: 0, eave: 5 },
    'Duas águas': { faces: 2, area: 20 * f, ridge: 5, hips: 0, eave: 10 },
    'Quatro águas': { faces: 4, area: 20 * f, ridge: 1, hips: 4 * 2 * Math.hypot(Math.SQRT2, 0.3), eave: 18 },
  };
  for (const [roofKind, c] of Object.entries(casos)) {
    const m = G.model(withRoof(roofItem({ roofKind })));
    assert.equal(m.pieces.filter((e) => e.path).length, c.faces, roofKind);
    near(m.totals['Cobertura (m²)'], c.area, roofKind);
    near(m.totals['Cobertura em planta (m²)'], 20, roofKind);
    near(m.totals['Cumeeira (m)'], c.ridge, roofKind);
    near(m.totals['Espigões (m)'], c.hips, roofKind);
    near(m.totals['Calhas e beirais baixos (m)'], c.eave, roofKind);
    assert.ok(!m.warnings.some((w) => w.startsWith('Cobertura pendente')));
  }
});
test('telhado: alturas seguem a inclinação, o lado alto e a direção da cumeeira', () => {
  const alt = (item) => G.model(withRoof(item)).roof.sections[0].z;
  // Duas águas: cumeeira ao longo do lado maior (5 m); metade de 4 m a 30% sobe 0,6 m.
  near(alt(roofItem())(2, 1.5), 3.6);
  near(alt(roofItem())(2, -0.5), 3);
  near(alt(roofItem({ ridge: 'y' }))(2, 0), 3 + 0.3 * 2.5);
  // Uma água: o lado alto indicado fica 30% acima do baixo, 4 m adiante.
  for (const [high, lo, hi] of [
    ['top', [2, 3.5], [2, -0.5]],
    ['bottom', [2, -0.5], [2, 3.5]],
    ['left', [4.5, 1], [-0.5, 1]],
    ['right', [-0.5, 1], [4.5, 1]],
  ]) {
    const z = alt(roofItem({ roofKind: 'Uma água', high }));
    near(z(...lo), 3, high);
    near(z(...hi), 3 + 0.3 * (high === 'top' || high === 'bottom' ? 4 : 5), high);
  }
  // Quatro águas: a cumeeira fica a metade do lado menor (2 m) acima da base.
  near(alt(roofItem({ roofKind: 'Quatro águas' }))(2, 1.5), 3 + 0.3 * 2);
  near(alt(roofItem({ roofKind: 'Quatro águas' }))(2.5, 2), 3 + 0.3 * 1.5);
  const m = G.model(withRoof(roofItem({ roofKind: 'Quatro águas' })));
  near(m.roof.sections[0].top, 3.6);
  assert.ok(m.pieces.filter((e) => e.path).every((e) => e.base === 3 && e.path.at(-1).join() === e.path[0].join()));
});
test('telhado: onde dois telhados se encontram vale a água mais alta', () => {
  const a = roofItem({ a: [0, 0], b: [6, 4], eaves: 0 }),
    b = roofItem({ a: [0, 0], b: [4, 6], eaves: 0 }),
    f = Math.hypot(1, 0.3);
  const m = G.model(withRoof(a, b));
  // A interseção (16 m²) conta uma só vez, venha de onde vier a água vencedora.
  near(m.totals['Cobertura (m²)'], (24 + 24 - 16) * f);
  assert.ok(m.warnings.some((w) => w.includes('sobrepostos')));
  assert.equal(m.pieces.filter((e) => e.path).length, 4);
  // Telhados encostados, sem sobreposição, somam exatamente.
  const ladoALado = G.model(withRoof(roofItem({ eaves: 0 }), roofItem({ a: [4, 0], b: [7, 3], eaves: 0 })));
  near(ladoALado.totals['Cobertura (m²)'], (12 + 9) * f);
  assert.ok(!ladoALado.warnings.some((w) => w.includes('sobrepostos')));
});
test('telhado: telhas, ripas, caibros, perdas e alertas vêm só do que foi informado', () => {
  const tile = { id: 'tl', name: 'Cerâmica teste', useL: 0.35, useW: 0.2, loss: 5, min: 35, rafter: 0.5 };
  const p = withRoof(roofItem({ tile: 'tl' }));
  p.tiles = [tile];
  const m = G.model(p),
    area = 20 * Math.hypot(1, 0.3);
  assert.equal(m.roof.tiles[0].count, Math.ceil((area / 0.07) * 1.05));
  assert.equal(m.totals['Telhas (un.)'], m.roof.tiles[0].count);
  near(m.totals['Ripas (m)'], area / 0.35);
  near(m.totals['Caibros (m)'], area / 0.5);
  assert.ok(m.warnings.some((w) => w.includes('abaixo do mínimo da telha Cerâmica teste')));
  // Sem telha: nenhuma quantidade de telhas é inventada.
  const sem = G.model(withRoof(roofItem()));
  assert.equal(sem.totals['Telhas (un.)'], undefined);
  assert.ok(sem.warnings.some((w) => w.includes('sem telha escolhida')));
  // Sem espaçamento de caibros, o total de caibros não aparece.
  delete tile.rafter;
  assert.equal(G.model(p).totals['Caibros (m)'], undefined);
});
test('telhado: validação recusa dados inválidos e a cobertura automática segue como antes', () => {
  for (const ruim of [
    { roofKind: 'Cúpula' },
    { slope: 501 },
    { slope: -1 },
    { eaves: 21 },
    { ridge: 'z' },
    { high: 'norte' },
    { tile: 'inexistente' },
    { h: 0 },
  ])
    assert.throws(() => G.model(withRoof(roofItem(ruim))), /Telhado inválido|Dimensões inválidas/, JSON.stringify(ruim));
  const p = withRoof(roofItem({ tile: 't' }));
  p.tiles = [{ id: 't', name: 'x', useL: 0 , useW: 1 }];
  assert.throws(() => G.model(p), /telha/i);
  // Sem telhados desenhados a cobertura automática permanece e ganha nenhuma chave nova.
  const auto = rect();
  const m = G.model(auto);
  assert.equal(m.roof, null);
  assert.equal(m.totals['Cumeeira (m)'], undefined);
  assert.ok(m.totals['Cobertura (m²)'] > 0);
  // Telhados desenhados substituem a automática, com aviso.
  auto.items.push(roofItem());
  assert.ok(G.model(auto).warnings.some((w) => w.includes('automática ignorada')));
});
test('telhado: revisão pela API guarda telhado e telhas, e o histórico de execução acompanha as águas', async (t) => {
  const api = await subir();
  t.after(api.fechar);
  const { admin, ok } = api,
    { obra } = await massa(api),
    url = '/api/plantas/' + obra,
    p = withRoof(roofItem({ tile: 'tl' }));
  p.tiles = [{ id: 'tl', name: 'Telha', useL: 0.4, useW: 0.3, loss: 10, cost: 3.5 }];
  p.settings.manual = true;
  await ok(admin.put(url, { p, rev: 0, seq: 0 }));
  const lido = await ok(admin.get(url));
  assert.deepEqual(lido.p.tiles, p.tiles);
  assert.equal(lido.p.items[0].roofKind, 'Duas águas');
  const faces = G.model(lido.p).pieces.filter((e) => e.phase === 'telhado');
  assert.equal(faces.length, 2);
  await ok(admin.post(url + '/execucoes', { rev: 1, seq: 0, ids: [faces[0].id], feito: true }));
  const ruim = structuredClone(p);
  ruim.items[0].tile = 'fantasma';
  assert.equal((await admin.put(url, { p: ruim, rev: 1, seq: 1 })).status, 400);
  // Mudar a inclinação altera a água executada e exige confirmação.
  const alterada = structuredClone(p);
  alterada.items[0].slope = 45;
  assert.equal((await admin.put(url, { p: alterada, rev: 1, seq: 1 })).status, 409);
});

test('modelos prontos do magicplan: plantas editáveis, com imagem, e modelo salvo com vários andares', async () => {
  const prontos = require('../server/dados/modelos-planta.json');
  assert.equal(prontos.length, 38);
  for (const m of prontos) {
    assert.ok(m.andares.length >= 1 && m.nome && m.origem);
    for (const a of m.andares) {
      const p = { ...structuredClone(a.p), settings: { h: 2.8, t: 0.15 } };
      G.validate(p);
      const copia = structuredClone(p);
      G.split(copia);
      assert.deepEqual(copia.walls, p.walls, m.nome + ': paredes já divididas nos encontros');
      assert.ok(G.model(p).rooms.length >= 1, m.nome + ': ao menos um cômodo fechado');
      assert.ok(p.walls.every((w) => w.h === 2.8 && w.t > 0));
      assert.match(a.img, /^\d{2}\.jpg$/);
      assert.ok(a.fundo.width > 0 && a.fundo.height > 0);
    }
  }
  const a = await subir();
  try {
    const lista = await a.ok(a.admin.get('/api/modelos-planta'));
    assert.equal(lista.filter((m) => m.pronto).length, 38);
    const img = await a.admin.get(lista[0].andares[0].img);
    assert.equal(img.status, 200);
    assert.equal(img.headers.get('content-type'), 'image/jpeg');
    assert.equal((await a.admin.get('/api/modelos-planta/imagem/..%2Fmodelos-planta.json')).status, 404);
    // a planta pronta é aceita pelo servidor como revisão de uma obra
    const { obra } = await massa(a);
    const p = { ...structuredClone(lista[0].andares[0].p), settings: { h: 2.8, t: 0.15 }, panels: rect().panels };
    await a.ok(a.admin.put('/api/plantas/' + obra, { p, rev: 0, seq: 0 }));
    // modelo da equipe com dois andares
    const { id } = await a.ok(a.admin.post('/api/modelos-planta', { nome: 'Sobrado', andar: 'Térreo', p: rect() }));
    await a.ok(a.admin.post('/api/modelos-planta', { modelo: id, andar: '1º andar', p: rect() }));
    const sobrado = (await a.ok(a.admin.get('/api/modelos-planta'))).find((m) => m.id === id);
    assert.deepEqual(sobrado.andares.map((x) => x.nome), ['Térreo', '1º andar']);
    assert.equal((await a.admin.post('/api/modelos-planta', { modelo: 'nao-existe', p: rect() })).status, 404);
  } finally {
    await a.fechar();
  }
});

test('Pavimentos preservam o térreo e descontam o vão da escada apenas no piso superior', () => {
  const ground = rect(), upper = rect();
  ground.items.push({ id: 'escada', kind: 'Escada', a: [1, 0.5], b: [2, 2.5], h: 3 });
  assert.deepEqual(G.levels(ground), [ground]);
  assert.deepEqual(G.levels({ ...ground, floors: [upper] }), [ground, upper]);
  assert.throws(() => G.levels({ ...ground, floors: [{ ...upper, floors: [] }] }));
  const m = G.floorModel(upper, ground);
  assert.equal(m.landings.length, 1);
  assert.ok(Math.abs(G.model(upper).totals['Útil (m²)'] - m.totals['Útil (m²)'] - 2) < 1e-6);
  assert.equal(m.rooms[0].surfaces[0].length, 2);
});

test('Revisão valida todos os pisos e separa a execução de peças copiadas', async t => {
  const api = await subir();
  t.after(api.fechar);
  const { admin, ok } = api, { obra } = await massa(api);
  const url = '/api/plantas/' + obra, p = rect();
  p.settings.manual = true;
  p.floors = [structuredClone(p)];
  const bad = structuredClone(p);
  bad.floors[0].walls[0].h = -1;
  assert.equal((await admin.put(url, { p: bad, rev: 0, seq: 0 })).status, 400);
  await ok(admin.put(url, { p, rev: 0, seq: 0 }));
  const id = G.model(p).pieces.find(e => e.wall).id;
  await ok(admin.post(url + '/execucoes', { rev: 1, seq: 0, ids: ['1/' + id], feito: true }));
  const saved = await ok(admin.get(url));
  assert.deepEqual(saved.events.map(e => e.elemento), ['1/' + id]);
  assert.deepEqual(saved.p.floors, p.floors);
  assert.deepEqual(await ok(admin.get(url + '/versoes/1')), saved.p);
});
