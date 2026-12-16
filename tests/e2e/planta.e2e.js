const { chromium } = require('playwright'),
  { subir, massa } = require('../helpers'),
  { demo } = require('../planta-fixture'),
  assert = require('node:assert/strict');
(async () => {
  const api = await subir(),
    { obra } = await massa(api),
    url = '/api/plantas/' + obra;
  let browser;
  try {
    browser = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--enable-unsafe-swiftshader'] });
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } }),
      errors = [];
    page.setDefaultTimeout(20000);
    // A janela de impressão chama window.print() sozinha; no Chromium sem tela isso
    // segura a página e o page.pdf() do teste falha com "Page is already being printed".
    await page.context().addInitScript(() => { window.print = () => {}; });
    page.on('response', async (r) => {
      if (r.status() >= 400) console.error(r.url(), r.status());
    });
    page.on('pageerror', (e) => {
      errors.push(e.message);
      console.error(e);
    });
    page.on('console', (e) => {
      if (e.type() === 'error') console.error(e.text());
    });
    await page.goto(api.base + '/#/obras?id=' + obra);
    await page.fill('input[name=email]', 'admin@teste.com');
    await page.fill('input[name=senha]', 'SenhaForte123');
    await page.click('#fl button.btn');
    const click = (k) => page.click('[data-c="' + k + '"]'),
      tool = (k) => page.click('[data-tool="' + k + '"]');
    const fill = async (k, v) => {
      const el = page.locator('[data-key="' + k + '"]').first();
      await el.fill(String(v));
      await el.press('Tab');
    };
    await page.click('[data-planta]');
    await page.setViewportSize({ width: 390, height: 780 });
    await click('room');
    const room = page.locator('.pl-room');
    // cômodos prontos: um clique preenche nome e medidas de mercado; altura e espessura já vêm no padrão (2,80 × 0,15)
    await room.locator('[data-room="0"]').click();
    assert.equal(await room.locator('[name=w]').inputValue(), '3,00');
    assert.equal(await room.locator('[name=roomName]').inputValue(), 'Quarto');
    assert.equal(await room.locator('[name=h]').inputValue(), '2.8');
    await room.locator('[name=roomName]').fill('Sala');
    for (const [k, v] of Object.entries({ w: '4', d: '3', h: '3', t: '0,1' })) await room.locator('[name=' + k + ']').fill(v);
    await room.locator('.primary').click();
    assert.equal(await page.locator('.pl-map line[data-id]').count(), 4);
    assert.match(await page.locator('.pl-map').textContent(), /Sala/);
    if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + '/movel.png' });
    await click('undo');
    await page.setViewportSize({ width: 1440, height: 900 });
    await click('Dividida');
    await tool('Perímetro');
    const map = page.locator('.pl-map');
    const point = (x, y) => map.click({ position: { x, y } });
    await point(80, 120);
    assert.equal(await map.locator('.pl-anchor').count(), 1, 'O primeiro clique deve marcar o início mesmo sem medidas');
    await point(265, 120);
    // planta nova já tem a parede padrão de mercado: desenha direto, sem pedir medidas
    assert.equal(await page.getByRole('dialog', { name: 'Medidas das paredes' }).count(), 0, 'parede padrão dispensa a janela de medidas');
    assert.equal(await map.locator('line[data-id]').first().getAttribute('stroke-width'), '0.15');
    await page.fill('[data-distance]', '3,2');
    await click('dir2');
    assert.equal(await map.locator('line[data-id]').count(), 2);
    if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + '/trechos.png' });
    await click('undo');
    await click('undo');
    await click('2D');
    await tool('Parede');
    await fill('h', 3);
    await fill('t', 0.1);
    const { x, y, width, height } = await page.locator('.pl-map').boundingBox(),
      a = x + width / 2 - 210,
      b = y + height / 2 - 150;
    await page.mouse.click(a, b);
    for (const [dx, dy, n] of [
      [160, 0, 4],
      [160, 150, 3],
      [0, 150, 4],
      [0, 0, 3],
    ]) {
      await page.mouse.move(a + dx, b + dy);
      await page.keyboard.type(String(n));
      await page.keyboard.press('Enter');
    }
    await click('save');
    await page.waitForFunction(() => document.querySelector('[data-save]').textContent.includes('Salvo'));
    const read = async () => api.ok(api.admin.get(url));
    let state = await read();
    assert.equal(state.p.walls.length, 4);
    const G = require('../../public/js/planta/motor');
    assert.equal(G.len(state.p.walls[0]), 4);
    assert.equal(G.len(state.p.walls[1]), 3);
    assert.equal(G.model(state.p).rooms.length, 1);
    await tool('Porta');
    // porta já vem pronta (porta interna 0,80 × 2,10, peitoril 0); outro modelo é um clique
    assert.deepEqual(await Promise.all(['width', 'h', 'sill'].map((k) => page.locator('[data-key="' + k + '"]').first().inputValue())), ['0.8', '2.1', '0']);
    await click('vao1');
    assert.equal(await page.locator('[data-key="width"]').first().inputValue(), '0.9');
    await fill('width', 0.8);
    await fill('h', 2);
    await page.mouse.move(a + 180, b);
    assert.ok(await page.locator('.pl-live:not(.bad)').isVisible());
    await page.mouse.click(a + 180, b);
    await page.mouse.move(a + 181, b);
    assert.ok(await page.locator('.pl-live.bad').isVisible());
    await tool('Janela');
    assert.equal(await page.locator('[data-key="sill"]').first().inputValue(), '1', 'janela já vem com peitoril padrão');
    await fill('width', 1);
    await fill('h', 1);
    await fill('sill', 1);
    await page.mouse.click(a + 390, b);
    await tool('Selecionar');
    const wallBox = await map.locator('line[data-id="' + state.p.walls[1].id + '"]').boundingBox();
    await page.mouse.click(wallBox.x + wallBox.width / 2, wallBox.y + wallBox.height / 2);
    await fill('length', 3.4);
    await click('save');
    await page.waitForFunction(() => document.querySelector('[data-save]').textContent.includes('Salvo'));
    state = await read();
    assert.equal(state.p.gaps.length, 2);
    assert.equal(G.len(state.p.walls[1]), 3.4);
    assert.equal(G.model(state.p).rooms.length, 1);
    for (const kind of ['JSON', 'SVG', 'PNG', 'Excel']) {
      const pending = page.waitForEvent('download');
      await page.selectOption('[data-export]', kind);
      const file = await pending;
      assert.equal(await file.failure(), null);
      if (process.env.SHOTS) await file.saveAs(process.env.SHOTS + '/' + file.suggestedFilename());
    }
    const pdf = await page.pdf({ pageRanges: '1' });
    await page.setInputFiles('[data-import]', { name: 'base.pdf', mimeType: 'application/pdf', buffer: pdf });
    await page.waitForFunction(() => document.querySelector('.pl-map image'));
    await page.keyboard.press('Escape');
    await click('removeRef');
    await click('save');
    await page.waitForFunction(() => document.querySelector('[data-save]').textContent.includes('Salvo'));
    state = await read();
    await click('close');
    const p = demo();
    await api.ok(api.admin.put(url, { rev: state.rev, seq: 0, p }));
    await page.reload();
    await page.waitForSelector('[data-maquete] canvas');
    await page.click('[data-planta]');
    for (const kind of ['Planta PDF', 'Materiais PDF']) {
      const next = page.waitForEvent('popup');
      await page.selectOption('[data-export]', kind);
      const popup = await next;
      await popup.waitForSelector('footer');
      assert.match(await popup.title(), /Obra Teste/);
      assert.match(await popup.locator('body').innerText(), /Quarto 1/);
      if (kind === 'Planta PDF') {
        assert.match(await popup.locator('body').innerText(), /9,10 × 6,10 m/);
        assert.ok(await popup.locator('body').getByText('Elevações das paredes com vãos', { exact: true }).count());
      }
      const pdf = await popup.pdf({ preferCSSPageSize: true, printBackground: true });
      assert.ok(pdf.length > 1000);
      if (process.env.SHOTS) require('fs').writeFileSync(process.env.SHOTS + '/' + kind.split(' ')[0] + '.pdf', pdf);
      await popup.close();
    }
    await click('Dividida');
    await page.waitForSelector('.pl-view canvas');
    await page.waitForTimeout(1200);
    const shot = async (name) => {
      if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + '/' + name + '.png' });
    };
    await shot('demo');
    await click('Execução');
    await page.check('[data-key=hideRoof]');
    await page.waitForTimeout(600);
    await shot('interno');
    await click('3D');
    await click('top');
    await page.waitForTimeout(600);
    await shot('top');
    await click('2D');
    await tool('Selecionar');
    await page.locator('.pl-map line[data-id]').first().click({ force: true });
    await click('Medições');
    await shot('totais');
    await click('Execução');
    await page.check('[data-key=manual]');
    await click("save");
    await page.waitForFunction(() => document.querySelector("[data-save]").textContent.includes("Salvo"));
    await click('clear');
    await page.selectOption('[data-piece]', 'terra');
    await click('done');
    await page.waitForFunction(() => document.querySelector('[data-msg]').textContent.includes('Registro'));
    const saved = await read();
    assert.equal(saved.events[0].elemento, 'terra');
    await page.locator('[data-time]').fill('40');
    await click('resetTime');
    assert.equal((await read()).rev, saved.rev);
    await click('close');
    await page.waitForSelector('[data-maquete] canvas');
    await page.waitForFunction(() => document.querySelector('.hg-foot')?.textContent.includes('Execução registrada'));
    // Telhado por partes: cobrir a construção, escolher o tipo, cadastrar a telha e conferir as quantidades.
    await page.click('[data-planta]');
    await page.waitForSelector('.pl-editor');
    await click('Telhado');
    await click('cover');
    assert.ok(
      await page
        .locator('.pl-map g[data-id] text')
        .filter({ hasText: /Duas águas/ })
        .count(),
      'projeção do telhado na planta',
    );
    await page.locator('select[data-key=roofKind]').selectOption('Quatro águas');
    await fill('slope', 35);
    await fill('eaves', 0.6);
    const answers = ['Cerâmica teste', '0,33', '0,19'],
      answer = (d) => d.accept(answers.shift());
    page.on('dialog', answer);
    await click('newTile');
    page.off('dialog', answer);
    await page.locator('details:has-text("Cerâmica teste") summary').click();
    await fill('loss', 8);
    await fill('cost', 4.5);
    await fill('min', 30);
    await fill('rafter', 0.5);
    await page.locator('select[data-key=tile]').first().selectOption({ label: 'Cerâmica teste' });
    const fields = await page.locator('.pl-fields').innerText();
    for (const k of ['Cumeeira (m)', 'Espigões (m)', 'Telhas (un.)', 'Ripas (m)', 'Caibros (m)'])
      assert.match(fields, new RegExp(k.replace(/[()]/g, '\\$&')));
    await click('Dividida');
    await page.waitForSelector('.pl-view canvas');
    await click('iso');
    await page.waitForTimeout(600);
    await click('save');
    await page.waitForFunction(() => document.querySelector('[data-save]').textContent.includes('Salvo'));
    state = await read();
    const roof = state.p.items.find((i) => i.kind === 'Telhado');
    assert.equal(roof.roofKind, 'Quatro águas');
    assert.equal(state.p.tiles[0].useL, 0.33);
    const model = G.model(state.p);
    assert.ok(model.totals['Telhas (un.)'] > 0 && model.totals['Espigões (m)'] > 0);
    const popup = page.waitForEvent('popup');
    await page.selectOption('[data-export]', 'Materiais PDF');
    const sheet = await popup;
    await sheet.waitForSelector('footer');
    const text = await sheet.locator('body').innerText();
    assert.match(text, /Telha · Cerâmica teste/);
    assert.match(text, /Custo de telhas/);
    await sheet.close();
    await click('close');
    if (process.env.SHOTS) {
      const { polygon, wall } = require('../planta-fixture');
      const cases = [
        G.rect([0, 0], [4, 3]),
        G.rect([0, 0], [4, 4]),
        [
          [0, 0],
          [5, 0],
          [5, 2],
          [2, 2],
          [2, 4],
          [0, 4],
        ],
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
        [
          [0, 0],
          [4, 0],
          [4, 3],
        ],
        G.rect([0, 0], [6, 4]),
      ];
      const previews = await page.evaluate(
        async (cases) => {
          const { cena } = await import('/js/planta/cena.js'),
            { sheet } = await import('/js/planta/desenho.js'),
            G = window.PlantaMotor;
          const host = document.createElement('div');
          host.style.cssText = 'width:400px;height:340px';
          document.body.append(host);
          const scene = cena(host, () => {});
          await new Promise((ok) => setTimeout(ok, 200));
          const previews = cases.map((p) => {
            const m = G.model(p),
              view = new Map(m.pieces.map((e) => [e.id, 1]));
            view.set('fundfloor', 1);
            scene.update(p, m, view, { seams: true, hideRoof: m.rooms.length > 1 });
            return [sheet(p, m, '', true), scene.canvas.toDataURL()];
          });
          scene.dispose();
          host.remove();
          return previews;
        },
        cases.map((pts, i) => {
          const p = polygon(pts);
          if (i === 6) {
            p.walls.push(wall([3, 0], [3, 4], true), wall([0, 2], [6, 2], true));
            G.split(p);
          }
          return p;
        }),
      );
      const gallery = await browser.newPage({ viewport: { width: 1440, height: 1100 } });
      await gallery.setContent(
        '<style>body{display:grid;grid-template-columns:repeat(2,1fr)}div{display:flex;align-items:center}svg,img{width:305px;height:245px}</style>' +
          previews.map(([svg, url]) => '<div>' + svg + '<img src="' + url + '"></div>').join(''),
      );
      await gallery.screenshot({ path: process.env.SHOTS + '/formas.png', fullPage: true });
    }
    assert.deepEqual(errors, []);
    console.log('Editor e maquete OK');
  } finally {
    await browser?.close();
    await api.fechar();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
