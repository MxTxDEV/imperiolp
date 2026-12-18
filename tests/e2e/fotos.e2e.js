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
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('response', (r) => {
      if (r.status() >= 400) console.log(r.url(), r.status());
    });
    p.setDefaultTimeout(10000);
    await p.goto(api.base + '/#/socios');
    await p.fill('[name=email]', 'admin@teste.com');
    await p.fill('[name=senha]', 'SenhaForte123');
    await p.click('#fl button.btn');
    for (const nome of ['Ana', 'João']) {
      await p.locator('[data-ls="novo:socios"]').first().click();
      await p.fill('#frm [name=nome]', nome);
      await p.click('#frmOk');
      await p.getByText(nome, { exact: true }).first().waitFor();
    }
    await p.goto(api.base + '/#/imoveis');
    await p.click('[data-act=novoTipoImovel]');
    await p.fill('#frm [name=nome]', 'Sítio');
    await p.click('#frmOk');
    await p.click('[data-fb="abrir:tipo"]');
    await p.locator('.fb-pop .fb-op', { hasText: 'Sítio' }).waitFor();
    await p.keyboard.press('Escape');
    await p.locator('[data-ls="novo:imoveis"]').first().click();
    await p.fill('#frm [name=nome]', 'Residência Lago Azul');
    await p.selectOption('#frm [name=tipo]', '');
    await p.fill('#frm [name=novoTipo]', 'Chácara');
    await p.fill('#frm [name=referencia]', 'CH-002');
    await p.fill('#frm [name=cno]', '001.234');
    await p.fill('#frm [name=cib]', 'AB-123');
    await p.fill('[name=valorAquisicao]', '120.000,10');
    await p.fill('[name=valorGasto]', '5.500,25');
    assert.match(await p.innerText('.im-total output'), /125\.500,35/);
    await p.locator('.im-valores').scrollIntoViewIfNeeded();
    if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/valores.png' });
    await p.check('#possuiSocios');
    await p.click('#frmOk');
    await p.getByLabel('Ana', { exact: true }).check();
    await p.fill('.im-socios [type=search]', 'joao');
    await p.getByLabel('João', { exact: true }).check();
    const parte = '#frm [name=participacaoEmpresa]';
    await p.click('#frmOk');
    assert.ok(await p.locator('#parteErro').isVisible());
    await p.fill(parte, '60,25');
    assert.match(await p.innerText('[data-restante]'), /39,75%/);
    const file = {
      name: 'fachada.png',
      mimeType: 'image/png',
      buffer: require('fs').readFileSync('public/img/marca.png'),
    };
    await p.setInputFiles('.im-editor [type=file]', [file, { ...file, name: 'sala.png' }]);
    await p.waitForSelector('.im-tile');
    await p.fill('.im-tile:nth-child(2) input', 'Sala de estar');
    await p.click('[data-capa]');
    await p.click('#frmOk');
    await p.waitForSelector('.im-capa img');
    assert.deepEqual((await p.locator('thead th').allTextContents()).slice(4, 9), [
      'Tipo', 'Referência', 'Situação', 'CNO da obra', 'CIB',
    ]);
    assert.deepEqual((await p.locator('tbody td').allTextContents()).slice(4, 9), [
      'Chácara', 'CH-002', 'Disponível', '001.234', 'AB-123',
    ]);
    await p.getByRole('cell', { name: '60,25%', exact: true }).waitFor();
    assert.match(await p.innerText('.im-soma'), /125\.500,35/);
    await p.click('[data-fb="abrir:tipo"]');
    await p.locator('.fb-pop .fb-op', { hasText: 'Chácara' }).click();
    await p.click('.fb-pop [data-fbp=aplicar]');
    await p.locator('[data-fb="abrir:tipo"]', { hasText: 'Chácara' }).waitFor();
    await p.click('.im-capa');
    await p.waitForFunction(() => document.querySelector('.im-palco img')?.naturalWidth > 0);
    assert.match(await p.innerText('.im-info'), /Sala de estar/);
    await p.keyboard.press('ArrowRight');
    assert.match(await p.innerText('.im-info'), /2 de 2/);
    await p.setViewportSize({ width: 390, height: 810 });
    const shot = async (n) => {
      if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/' + n + '.png' });
    };
    await shot('galeria');
    await p.click('[data-gerir]');
    await p.waitForSelector('.im-tile');
    await shot('galeria-edit');
    assert.equal(await p.inputValue('#frm [name=cib]'), 'AB-123');
    assert.equal(await p.inputValue('#frm [name=cno]'), '001.234');
    await p.fill('#frm [name=cno]', '000.456');
    await p.fill('#frm [name=cib]', 'XY-009');
    assert.equal(await p.inputValue(parte), '60,25');
    assert.equal(await p.inputValue('[name=valorAquisicao]'), '120.000,10');
    await p.fill('[name=valorGasto]', '7.000,60');
    assert.match(await p.innerText('.im-total output'), /127\.000,70/);
    await p.locator('.im-valores').scrollIntoViewIfNeeded();
    await shot('valores-celular');
    await p.fill(parte, '55');
    await p.locator('.im-socios').scrollIntoViewIfNeeded();
    await p.waitForSelector('.im-socios [data-lista] input');
    assert.equal(await p.locator('.im-socios [data-lista] input:checked').count(), 2);
    await shot('socios');
    assert.ok(await p.locator('.mbox').evaluate((e) => e.scrollWidth <= e.clientWidth));
    p.once('dialog', (d) => d.accept());
    await p.locator('[data-tirar]').first().click();
    await p.click('#frmOk');
    await p.getByText('1 foto', { exact: true }).waitFor();
    await p.reload();
    await p.getByText(/127\.000,70/).first().waitFor();
    await p.getByRole('cell', { name: '55%', exact: true }).waitFor();
    await p.getByRole('cell', { name: '000.456', exact: true }).waitFor();
    await p.getByRole('cell', { name: 'XY-009', exact: true }).waitFor();
    await p.click('.im-capa');
    await p.waitForFunction(() => document.querySelector('.im-palco img')?.naturalWidth > 0);
    assert.match(await p.innerText('.im-info'), /1 de 1/);
    assert.deepEqual(errors, []);
    console.log('Galeria OK');
  } finally {
    await browser?.close();
    await api.fechar();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
