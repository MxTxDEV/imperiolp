const { chromium } = require('playwright'),
  { subir, massa } = require('../helpers'),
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
    const read = () => api.ok(api.admin.get(url));
    const open = async () => {
      await page.click('[data-planta]');
      await page.waitForSelector('.pl-editor');
    };
    const count = () => page.locator('[data-floor] option').count();
    const add = async choice => {
      await click('addFloor');
      await page.click('dialog [value="' + choice + '"]');
    };
    await open();
    await click('room');
    await page.click('.pl-room [data-room="0"]');
    await page.click('.pl-room .primary');
    await tool('Escada');
    const map = page.locator('.pl-map');
    const { width, height } = await map.boundingBox();
    for (const [x,y] of [[-40,-90],[40,90]]) {
      await map.click({position:{x:width/2+x,y:height/2+y}});
    }
    await add('copy');
    assert.equal(await count(), 2);
    assert.equal(await map.locator('line[data-id]').count(), 4);
    assert.equal(await map.locator('.pl-landing').count(), 1);
    await click('Dividida');
    await page.waitForSelector('.pl-view canvas');
    await page.waitForTimeout(1700);
    if (process.env.SHOTS) await page.screenshot({path:process.env.SHOTS+'/pisos.png'});
    assert.equal((await read()).rev, 0);
    await click('close');
    await page.waitForSelector('.pl-editor',{state:'detached'});
    const saved = await read();
    assert.equal(saved.rev, 1);
    assert.equal(saved.p.floors[0].walls.length, 4);
    assert.equal(saved.p.floors[0].items.length, 0);
    assert.equal(saved.p.items[0].kind,'Escada');
    await open();
    await page.setViewportSize({width:390,height:820});
    await add('blank');
    assert.equal(await count(),3);
    assert.equal(await map.locator('line[data-id]').count(),0);
    if (process.env.SHOTS) await page.screenshot({path:process.env.SHOTS+'/pisos-mobile.png'});
    await click('undo');
    assert.equal(await count(),2);
    await click('redo');
    assert.equal(await count(),3);
    page.on('dialog', d => d.accept());
    await page.reload();
    await open();
    assert.equal(await count(),3);
    await page.selectOption('[data-floor]', '0');
    assert.equal(await map.locator('line[data-id]').count(),4);
    await click('discard');
    await page.waitForSelector('.pl-editor',{state:'detached'});
    assert.deepEqual((await read()).p,saved.p);
    await open();
    assert.equal(await count(),2);
    assert.deepEqual(errors, []);
    console.log('Pavimentos e rascunho OK');
  } finally {
    await browser?.close();
    await api.fechar();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
