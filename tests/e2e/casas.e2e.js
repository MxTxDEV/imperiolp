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
    page.setDefaultTimeout(14000);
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
    for (const nome of ['jonathan', 'carlos']) ids[nome] = (await api.ok(api.admin.post('/api/funcionarios', { nome }))).id;
    await page.goto(api.base + '/#/modulos');
    await page.fill('input[name=email]', 'admin@teste.com');
    await page.fill('input[name=senha]', 'SenhaForte123');
    await page.click('#fl button.btn');
    await page.click('.mod-tile[href="#/casas"]');
    const fill = (n, v) => page.fill('.casas [name="' + n + '"]', v),
      submit = () => page.click('.casas form:last-of-type button[type=submit] >> nth=-1');
    const voltar = async coluna => {
      await page.locator('.page-h a[href="#/casas"]').click();
      await page.waitForSelector('.lane-' + coluna + ' .c70-ticket');
      assert.equal(await page.locator('.c70-ticket').count(),1);
      if (coluna === 1) {
        await page.selectOption('.c70-tipo', 'Casa 100%');
        await page.waitForSelector('.c70-ticket', { state: 'detached' });
        await page.selectOption('.c70-tipo', 'Casa 70% com adicionais');
        await page.waitForSelector('.c70-ticket');
        if (process.env.SHOTS) await page.screenshot({path: process.env.SHOTS + '/tipos-casas.png'});
      }
      await page.click('.lane-' + coluna + ' .c70-ticket a');
    };
    await page.selectOption('.c70-start [name=modalidade]', 'Casa 70% com adicionais');
    await fill('projeto', 'Casa modelo');
    await submit();
    await page.click('[data-c=room]');
    for (const [k, v] of Object.entries({ w: '4', d: '3', h: '3', t: '0,1' })) await page.fill('.pl-room [name=' + k + ']', v);
    await page.click('.pl-room .primary');
    await page.click('[data-c=neighbor]');
    const wall = await page.locator('.pl-map line[data-id]').first().boundingBox();
    await page.mouse.click(wall.x + wall.width / 2, wall.y + wall.height / 2);
    await page.fill('.pl-room [name=roomName]', 'Quarto');
    await page.fill('.pl-room .pl-pair input:not([readonly])', '3');
    if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + '/neighbor.png' });
    await page.click('.pl-room .primary');
    await page.waitForSelector('.pl-room', { state: 'detached' });
    assert.equal(await page.locator('.pl-map line[data-id]').count(), 7);
    await page.click('[data-c=addFloor]');
    await page.click('dialog [value=copy]');
    await page.click('[data-c=save]');
    await page.waitForFunction(() => document.querySelector('[data-save]').textContent.includes('Salvo'));
    await page.click('[data-c=close]');
    if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + '/projeto.png' });
    await page.waitForSelector('[data-previa] svg');
    assert.match(await page.locator('[data-previa]').innerText(), /2 pavimentos/);
    await voltar(1);
    await fill('adicionais', 'Piso especial');
    await fill('cliente', 'Cliente');
    await fill('escopo', 'Casa');
    await page.click('[data-incluir]');
    await page.fill('.c70-item input:first-child', 'Montagem');
    await page.fill('.c70-item input:last-of-type', '100,00');
    assert.equal(await page.inputValue('[name=valor]'), '100,00');
    await submit();
    await page.waitForSelector('a[download]');
    await voltar(2);
    const download = page.waitForEvent('download');
    await page.click('a[download]');
    assert.match((await download).suggestedFilename(), /proposta.*pdf/);
    page.once('dialog', (dialog) => dialog.accept());
    await fill('contrato', 'Contrato 1');
    await page.selectOption('.casas [name=cat]', 'cat_venda');
    await submit();
    await page.waitForSelector('[name=endereco]');
    await voltar(3);
    await fill('endereco', 'Rua teste');
    await fill('previsao', '2030-01-01');
    for (const n of ['jonathan', 'carlos']) {
      const id = ids[n];
      await page.selectOption('.casas [name=' + n + ']', id);
    }
    await submit();
    await page.waitForSelector('.casas [data-act=cBaixa]');
    await voltar(5);
    await page.waitForSelector('.casas section h3.down');
    await page.click('.casas [data-act=cBaixa]');
    await page.click('#frmOk');
    await page.waitForSelector('[name=agenda]');
    await voltar(4);
    if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + '/fluxo.png' });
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
      if (i === 8 && process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + '/casa.png', fullPage: true });
      if (await page.locator('.casas select[name=func]').count()) await page.selectOption('.casas select[name=func]', ids.carlos);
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
    await page.locator('a[href="#/casas"]').first().click();
    await page.getByText('Entrega concluída').waitFor();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.selectOption('.c70-jump','6');
    assert.equal(await page.locator('.c70-lane').count(),7);
    await page.click('.lane-6 [data-excluir]');
    await page.getByText('Baixas financeiras',{exact:false}).waitFor();
    assert.ok(await page.isDisabled('#apagarRegistro'));
    await page.fill('#confirmarExclusao','EXCLUIR');
    await page.click('#apagarRegistro');
    await page.getByText('Nenhum projeto nesta seleção.').waitFor();
    await page.goto(api.base + '/#/admin');
    await page.getByRole('button',{name:'Exclusões'}).click();
    await page.selectOption('#buscarExclusao select','funcionarios');
    await page.getByRole('button',{name:'Revisar exclusão'}).first().click();
    await page.click('#modal .mf [data-close]');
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
