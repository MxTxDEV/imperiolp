'use strict';
const { chromium } = require('playwright');
const { subir } = require('../helpers');
const { cnpj, certificado, xml } = require('../helpers/recebidas');
const assert = require('node:assert/strict');
(async () => {
  const api = await subir();
  let browser;
  try {
    browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
    const p = await browser.newPage({ viewport: { width: 1280, height: 820 } });
    p.setDefaultTimeout(8000);
    const erros = [];
    p.on('pageerror', (e) => {
      console.log(e);
      erros.push(e.message);
    });
    p.on('response', (r) => {
      if (r.status() >= 400) console.log(r.url(), r.status());
    });
    await p.goto(api.base + '/#/fiscal');
    await p.fill('input[name=email]', 'admin@teste.com');
    await p.fill('input[name=senha]', 'SenhaForte123');
    await p.click('#fl button.btn');
    await p.goto(api.base + '/#/fiscal');
    await p.click('.rx [data-v="Certificado A1"]');
    await p.click('[data-act=rxEditar]');
    assert.equal(await p.locator('#frm [name=ambiente]').count(),0);
    await p.click('.rx-auto');
    assert.ok(await p.isChecked('#frm [name=automatico]'));
    if (process.env.SHOTS) await p.locator('.mbox').screenshot({path:process.env.SHOTS+'/a1.png'});
    await p.click('.rx-auto');
    await p.fill('#frm [name=cnpj]', cnpj);
    await p.selectOption('#frm [name=uf]', 'MG');
    await p.setInputFiles('#frm [name=arquivo]', {
      name: 'teste.pfx',
      mimeType: 'application/x-pkcs12',
      buffer: Buffer.from(certificado(), 'base64'),
    });
    assert.equal(await p.innerText('.rx-upload strong'),'teste.pfx');
    await p.setViewportSize({width:360,height:740});
    assert.ok(await p.locator('.mbox .mb').evaluate(el=>el.scrollWidth<=el.clientWidth));
    if (process.env.SHOTS) await p.locator('.mbox').screenshot({path:process.env.SHOTS+'/a1m.png'});
    await p.setViewportSize({width:1280,height:820});
    await p.fill('#frm [name=senha]', 'teste-local');
    await p.click('#frmOk');
    await p.click('[data-act=rxArquivo]');
    await p.setInputFiles('#frm [name=xml]', { name: 'teste.xml', mimeType: 'application/xml', buffer: Buffer.from(xml) });
    await p.click('#frmOk');
    await p.waitForSelector('[data-act=rxDetalhes]');
    if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/recebidas.png' });
    await p.setViewportSize({ width: 390, height: 844 });
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await p.click('[data-act=rxDetalhes]');
    await p.waitForSelector('#rxDownload');
    await p.click('#modal .mf [data-close]');
    await p.click('[data-v=Emitidas]');
    await p.waitForSelector('.fx-amb');
    assert.deepEqual(erros, []);
    console.log('Recebidas OK');
  } finally {
    await browser?.close();
    await api.fechar();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
