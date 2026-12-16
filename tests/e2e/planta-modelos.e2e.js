// Galeria de modelos de planta: escolher pela imagem, filtrar por andares, escolher o andar e editar.
const { chromium } = require('playwright'),
  { subir, massa } = require('../helpers'),
  { polygon } = require('../planta-fixture'),
  G = require('../../public/js/planta/motor'),
  assert = require('node:assert/strict');
(async () => {
  const api = await subir(),
    { obra } = await massa(api);
  // um modelo da equipe com dois andares (sobrado)
  const { id } = await api.ok(api.admin.post('/api/modelos-planta', { nome: 'Sobrado da equipe', andar: 'Térreo', p: polygon(G.rect([0, 0], [6, 5])) }));
  await api.ok(api.admin.post('/api/modelos-planta', { modelo: id, andar: '1º andar', p: polygon(G.rect([0, 0], [4, 3])) }));
  let browser;
  try {
    browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } }),
      errors = [];
    page.setDefaultTimeout(20000);
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('response', (r) => r.status() >= 400 && errors.push(r.url() + ' ' + r.status()));
    await page.goto(api.base + '/#/obras?id=' + obra);
    await page.fill('input[name=email]', 'admin@teste.com');
    await page.fill('input[name=senha]', 'SenhaForte123');
    await page.click('#fl button.btn');
    await page.click('[data-planta]');
    // planta vazia: "Usar um modelo" abre a galeria com as imagens
    await page.click('[data-c="templates"]');
    const gal = page.locator('.pl-galeria');
    await gal.waitFor();
    assert.equal(await gal.locator('.pl-gal-card').count(), 39);
    await page.waitForFunction(() => [...document.querySelectorAll('.pl-gal-card img')].slice(0, 4).every((i) => i.complete && i.naturalWidth > 0));
    if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + '/galeria.png' });
    // filtros por andares
    await gal.locator('[data-filtro="2"]').click();
    assert.equal(await gal.locator('.pl-gal-card').count(), 1);
    assert.match(await gal.locator('.pl-gal-card').textContent(), /Sobrado da equipe.*2 andares/s);
    // modelo com dois andares: escolhe qual andar editar pela imagem
    await gal.locator('.pl-gal-card').click();
    assert.equal(await gal.locator('[data-andar]').count(), 2);
    assert.match(await gal.locator('.pl-gal-passo').textContent(), /Escolha o andar/);
    if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + '/andares.png' });
    await gal.locator('[data-andar="1"]').click();
    await gal.waitFor({ state: 'detached' });
    assert.equal(await page.locator('.pl-map line[data-id]').count(), 4);
    assert.match(await page.locator('[data-msg]').textContent(), /Sobrado da equipe · 1º andar/);
    // trocar por um modelo pronto (pede confirmação porque já há desenho) com o desenho original de fundo
    page.once('dialog', (d) => d.accept());
    await page.click('[data-c="Modelos"]');
    await page.click('.pl-fields [data-c="templates"]');
    await gal.waitFor();
    await gal.locator('[data-filtro="1"]').click();
    await gal.locator('[data-busca]').fill('253');
    assert.equal(await gal.locator('.pl-gal-card').count(), 1);
    await gal.locator('.pl-gal-card').click();
    await gal.waitFor({ state: 'detached' });
    await page.waitForFunction(() => document.querySelectorAll('.pl-map line[data-id]').length > 30);
    assert.ok((await page.locator('.pl-map image').count()) >= 1, 'desenho original de fundo');
    assert.match(await page.locator('.pl-map').textContent(), /Dormitório/);
    if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + '/modelo-aplicado.png' });
    // salva a obra com o modelo
    await page.click('[data-c="save"]');
    await page.waitForFunction(() => /Salvo|salv/i.test(document.querySelector('[data-save]')?.textContent || ''));
    const salvo = await api.ok(api.admin.get('/api/plantas/' + obra));
    assert.ok(salvo.p.walls.length > 30 && salvo.p.ref?.src.startsWith('data:image/jpeg'));
    // salvar a planta atual como novo andar de um modelo da equipe
    await page.click('[data-c="Modelos"]');
    await page.click('[data-c="template"]');
    const dlg = page.locator('dialog:has-text("Salvar cópia como modelo")');
    await dlg.locator('select[name=modelo]').selectOption(id);
    assert.equal(await dlg.locator('input[name=andar]').inputValue(), '2º andar');
    await dlg.locator('.primary').click();
    await dlg.waitFor({ state: 'detached' });
    const lista = await api.ok(api.admin.get('/api/modelos-planta'));
    assert.deepEqual(lista.find((m) => m.id === id).andares.map((a) => a.nome), ['Térreo', '1º andar', '2º andar']);
    assert.deepEqual(errors, []);
    console.log('Galeria de modelos OK: 38 prontos com imagem, filtro por andares, escolha do andar, fundo original e salvar andar');
  } finally {
    await browser?.close();
    await api.fechar();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
