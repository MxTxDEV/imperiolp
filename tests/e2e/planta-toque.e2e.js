// Plantas no iPad/celular: pinça de dois dedos (2D e 3D) não desenha nada, toque simples marca ponto,
// e portas/janelas encaixam sozinhas no meio da parede e alinhadas com vãos de paredes paralelas.
const { chromium } = require('playwright'),
  { subir, massa } = require('../helpers'),
  assert = require('node:assert/strict');
(async () => {
  const api = await subir(),
    { obra } = await massa(api);
  let browser;
  try {
    browser = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--enable-unsafe-swiftshader'] });
    const ctx = await browser.newContext({ viewport: { width: 1180, height: 820 }, hasTouch: true }),
      page = await ctx.newPage(),
      errors = [];
    page.setDefaultTimeout(20000);
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(api.base + '/#/obras?id=' + obra);
    await page.fill('input[name=email]', 'admin@teste.com');
    await page.fill('input[name=senha]', 'SenhaForte123');
    await page.click('#fl button.btn');
    await page.click('[data-planta]');
    await page.click('[data-c="room"]');
    await page.locator('.pl-room [data-room="4"]').click(); // sala 4,00 × 5,00
    await page.locator('.pl-room .primary').click();
    const cdp = await ctx.newCDPSession(page),
      map = page.locator('.pl-map'),
      mb = await map.boundingBox(),
      cx = mb.x + mb.width / 2,
      cy = mb.y + mb.height / 2,
      touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) }),
      zoom = async () => Number((await page.evaluate(() => document.body.innerText.match(/([\d.,]+) px\/m/)[1])).replace('.', '').replace(',', '.'));
    async function pinch(from, to, x = cx, y = cy) {
      await touch('touchStart', [[x - from, y], [x + from, y]]);
      for (let i = 1; i <= 8; i++) {
        const r = from + ((to - from) * i) / 8;
        await touch('touchMove', [[x - r, y], [x + r, y]]);
        await page.waitForTimeout(25);
      }
      await touch('touchEnd', []);
      await page.waitForTimeout(250);
    }
    await page.click('[data-tool="Parede"]');
    const z0 = await zoom();
    await pinch(40, 160);
    assert.ok((await zoom()) > z0 * 3, 'abrir os dedos aproxima');
    assert.equal(await map.locator('.pl-anchor').count(), 0, 'a pinça não marca ponto');
    await pinch(160, 40);
    assert.ok(Math.abs((await zoom()) / z0 - 1) < 0.15, 'fechar os dedos afasta de volta');
    await touch('touchStart', [[cx, cy + 120]]);
    await touch('touchEnd', []);
    await page.waitForTimeout(250);
    assert.equal(await map.locator('.pl-anchor').count(), 1, 'toque simples marca ponto');
    await page.keyboard.press('Escape');
    await page.click('[data-c="fit"]');
    // encaixe: janela solta perto do meio da parede de cima fica no meio
    await page.click('[data-tool="Janela"]');
    const walls = async () =>
      page.evaluate(() => [...document.querySelectorAll('.pl-map line[data-id]')].map((l) => l.getBoundingClientRect().toJSON()).sort((a, b) => a.top - b.top));
    let [top] = await walls();
    await page.mouse.move(top.x + top.width / 2 + 9, top.y + top.height / 2);
    assert.match(await page.locator('.pl-live').textContent(), /meio da parede/);
    await page.mouse.click(top.x + top.width / 2 + 9, top.y + top.height / 2);
    // janela de cima fora do meio (Alt solta o encaixe); na parede de baixo, perto da mesma linha, ela alinha com a de cima
    await page.click('[data-c="vao3"]'); // banheiro 0,60
    [top] = await walls();
    const xs = top.x + top.width * 0.78;
    await page.keyboard.down('Alt');
    await page.mouse.click(xs, top.y + top.height / 2);
    await page.keyboard.up('Alt');
    const bottom = (await walls()).at(-1);
    await page.mouse.move(xs + 8, bottom.y + bottom.height / 2);
    assert.match(await page.locator('.pl-live').textContent(), /alinhada com a janela/);
    await page.mouse.click(xs + 8, bottom.y + bottom.height / 2);
    const gx = await page.evaluate(() => [...document.querySelectorAll('.pl-map [data-id]')].length);
    assert.ok(gx > 4, 'janelas inseridas');
    // Alt solta o encaixe
    await page.click('[data-c="vao0"]');
    const left = (await walls()).sort((a, b) => a.left - b.left)[0];
    await page.keyboard.down('Alt');
    await page.mouse.move(left.x + left.width / 2, left.y + left.height / 2 + 9);
    assert.doesNotMatch(await page.locator('.pl-live').textContent(), /meio da parede/);
    await page.keyboard.up('Alt');
    // 3D: pinça muda a escala sem girar nem selecionar
    await page.click('[data-c="3D"]');
    await page.waitForTimeout(600);
    const cv = await page.locator('.pl-view canvas').boundingBox();
    const shot = async () => (await page.locator('.pl-view canvas').screenshot()).length;
    const antes = await shot();
    await pinch(40, 160, cv.x + cv.width / 2, cv.y + cv.height / 2);
    assert.notEqual(await shot(), antes, 'a pinça muda a vista 3D');
    assert.deepEqual(errors, []);
    console.log('Planta no toque OK: pinça 2D/3D, toque simples, encaixe de portas e janelas');
  } finally {
    await browser?.close();
    await api.fechar();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
