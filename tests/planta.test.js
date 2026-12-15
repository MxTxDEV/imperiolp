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
    assert.deepEqual(await b.ok(b.admin.get('/api/modelos-planta')), []);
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
