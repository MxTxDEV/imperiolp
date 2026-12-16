const { chromium } = require('playwright'),
  { subir } = require('../helpers'),
  assert = require('node:assert/strict');
(async () => {
  const api = await subir();
  let browser;
  try {
    browser = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--enable-unsafe-swiftshader'] });
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } }),
      errors = [];
    page.setDefaultTimeout(7000);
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
    const ids = {};
    for (const nome of ['jonathan', 'carlos'])
      ids[nome] = (await api.ok(api.admin.post('/api/funcionarios', { nome }))).id;
    await page.goto(api.base + '/#/obras');
    await page.fill('input[name=email]', 'admin@teste.com');
    await page.fill('input[name=senha]', 'SenhaForte123');
    await page.click('#fl button.btn');
    await page.click('#casas70 summary');
    const fill = (n, v) => page.fill('.casas [name="' + n + '"]', v),
      submit = () => page.click('.casas form:last-of-type button[type=submit] >> nth=-1');
    await fill('projeto', 'Casa modelo');
    await submit();
    await page.click('[data-c=room]');
    for (const [k, v] of Object.entries({ w: '4', d: '3', h: '3', t: '0,1' }))
      await page.fill('.pl-room [name=' + k + ']', v);
    await page.click('.pl-room .primary');
    await page.click('[data-c=save]');
    await page.waitForFunction(() => document.querySelector('[data-save]').textContent.includes('Salvo'));
    await page.click('[data-c=close]');
    await fill('cliente', 'Cliente');
    await fill('escopo', 'Casa');
    await fill('valor', '100,00');
    await submit();
    page.once('dialog', (dialog) => dialog.accept());
    await fill('contrato', 'Contrato 1');
    await page.selectOption('.casas [name=cat]', 'cat_venda');
    await submit();
    await fill('endereco', 'Rua teste');
    await fill('previsao', '2030-01-01');
    for (const n of ['jonathan', 'carlos']) {
      const id = ids[n];
      await page.selectOption('.casas [name=' + n + ']', id);
    }
    await submit();
    await page.waitForSelector('.casas [data-act=cBaixa]');
    await page.waitForSelector('.casas section h3.down');
    await page.click('.casas [data-act=cBaixa]');
    await page.click('#frmOk');
    await page.waitForSelector('[name=agenda]');
    await page.fill('[name=agenda]', '2030-01-01');
    await submit();
    await page.waitForSelector('form[data-indice="1"]');
    await page.setViewportSize({ width: 390, height: 820 });
    for (let i = 1; i < 15; i++) {
      if (i === 6 || i === 8) {
        await page.click('.casas [data-act=cBaixa]');
        await page.click('#frmOk');
      }
      await page.waitForSelector('form[data-indice="' + i + '"]');
      if (i === 8 && process.env.SHOTS)
        await page.screenshot({ path: process.env.SHOTS + '/casa.png', fullPage: true });
      if (await page.locator('.casas select[name=func]').count())
        await page.selectOption('.casas select[name=func]', ids.carlos);
      if (i === 14) {
        await page.setInputFiles('[name=arquivo]', {
          name: 'laudo.pdf',
          mimeType: 'application/pdf',
          buffer: Buffer.from('%PDF-teste'),
        });
        await page.check('[name=assinado]');
      }
      await submit();
    }
    await page.waitForSelector('.casas [data-act=docBaixar]');
    assert.deepEqual(errors, []);
    console.log('Casas OK');
  } finally {
    await browser?.close();
    await api.fechar();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
