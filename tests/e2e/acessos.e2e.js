const { subir } = require('../helpers'),
  { chromium } = require('playwright'),
  assert = require('node:assert/strict');
(async () => {
  const api = await subir();
  let browser;
  try {
    browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
    const p = await browser.newPage({ viewport: { width: 1366, height: 850 } });
    const errors = [];
    p.on('pageerror', (e) => {
      errors.push(e.message);
      console.log(e.message);
    });
    p.setDefaultTimeout(10000);
    await p.goto(api.base + '/#/admin');
    await p.fill('[name=email]', 'admin@teste.com');
    await p.fill('[name=senha]', 'SenhaForte123');
    await p.click('#fl button.btn');
    await p.click('[data-act=uNovo]');
    await p.fill('#frm [name=nome]', 'Paulo');
    await p.fill('#frm [name=email]', 'paulo@teste.com');
    await p.fill('#frm [name=senha]', 'Temporaria123');
    await p.fill('.acesso input[type=search]', 'imoveis');
    const ver = '[data-ac="imoveis:ver"]',
      editar = '[data-ac="imoveis:editar"]';
    await p.check(editar);
    assert.ok(await p.isChecked(ver));
    await p.uncheck(ver);
    assert.ok(!(await p.isChecked(editar)));
    await p.check(editar);
    if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/acesso.png' });
    await p.click('#frmOk');
    await p.getByText('Paulo', { exact: true }).waitFor();
    await p.setViewportSize({ width: 390, height: 810 });
    await p.locator('tr').filter({ hasText: 'Paulo' }).locator('[data-act=uEdit]').click();
    await p.waitForSelector('.acesso');
    assert.ok(await p.isChecked(editar));
    await p.locator('.acesso strong').scrollIntoViewIfNeeded();
    if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/acessom.png' });
    assert.ok(await p.locator('.mbox').evaluate((e) => e.scrollWidth <= e.clientWidth));
    await p.click('[data-zerar]');
    await p.click('#frmOk');
    await p.getByText('0 permissões', { exact: true }).waitFor();
    assert.deepEqual(errors, []);
    console.log('Acessos OK');
  } finally {
    await browser?.close();
    await api.fechar();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
