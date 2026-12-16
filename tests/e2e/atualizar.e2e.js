const { chromium } = require('playwright');
const { subir } = require('../helpers');
const assert = require('node:assert/strict');

(async () => {
  const api = await subir();
  let browser;
  try {
    browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
    const page = await browser.newPage();
    page.setDefaultTimeout(16000);
    const erros = [];
    page.on('pageerror', (e) => erros.push(e.message));
    const { build } = await api.ok(api.admin.get('/api/versao'));
    assert.match(build, /^[0-9a-f]{24}$/);
    assert.equal((await api.ok(api.admin.get('/api/saude'))).build, build);
    await page.goto(api.base + '/#/obras');
    await page.fill('[name=email]', 'admin@teste.com');
    await page.fill('[name=senha]', 'SenhaForte123');
    await page.click('#fl button.btn');
    await page.click('#casas70');
    await page.waitForSelector('[name=projeto]');
    assert.equal(await page.locator('meta[name=imperio-build]').getAttribute('content'), build);
    await api.ok(api.admin.post('/api/casas', { nome: 'Projeto externo' }));
    await page.getByText('Projeto externo', { exact: true }).waitFor();
    await page.fill('[name=projeto]', 'Em edição');
    await api.ok(api.admin.post('/api/casas', { nome: 'Segundo projeto' }));
    const verificar = () => page.evaluate(() => window.dispatchEvent(new Event('online')));
    await verificar();
    await page.waitForTimeout(500);
    assert.equal(await page.inputValue('[name=projeto]'), 'Em edição');
    // Simula um novo servidor e a entrega do HTML correspondente.
    await page.route('**/api/versao', async (route) => {
      const response = await route.fetch();
      await route.fulfill({ response, json: { ...(await response.json()), build: 'nova' } });
    });
    await page.route(api.base + '/', async (route) => {
      const response = await route.fetch();
      await route.fulfill({ response, body: (await response.text()).replace(build, 'nova') });
    });
    await verificar();
    await page.getByText(/Nova versão disponível/).waitFor();
    assert.equal(await page.inputValue('[name=projeto]'), 'Em edição');
    await page.click('.casas form[data-casa=""] button');
    await page.waitForSelector('.pl-editor');
    await verificar();
    await page.waitForTimeout(500);
    assert.ok(await page.isVisible('.pl-editor'));
    await page.click('[data-c=close]');
    await page.waitForSelector('.pl-editor', { state: 'detached' });
    await page.waitForSelector('meta[content=nova]', { state: 'attached' });
    await page.getByText('Em edição', { exact: true }).waitFor();
    assert.ok(page.url().includes('#/casas?id='));
    assert.deepEqual(erros, []);
    console.log('Atualização automática OK');
  } finally {
    await browser?.close();
    await api.fechar();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
