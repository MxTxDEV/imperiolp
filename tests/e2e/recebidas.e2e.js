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
    const mat = await api.ok(api.admin.post('/api/materiais', { nome: 'Cimento', unidade: 'saco', minimo: 1 }));
    await p.goto(api.base + '/#/fiscal');
    await p.fill('input[name=email]', 'admin@teste.com');
    await p.fill('input[name=senha]', 'SenhaForte123');
    await p.click('#fl button.btn');
    await p.goto(api.base + '/#/fiscal');
    await p.click('.rx [data-v="Certificado A1"]');
    await p.click('[data-act=rxEditar]');
    assert.equal(await p.locator('#frm [name=ambiente]').count(), 0);
    await p.click('.rx-auto');
    assert.ok(await p.isChecked('#frm [name=automatico]'));
    if (process.env.SHOTS) await p.locator('.mbox').screenshot({ path: process.env.SHOTS + '/a1.png' });
    await p.click('.rx-auto');
    await p.fill('#frm [name=cnpj]', cnpj);
    await p.selectOption('#frm [name=uf]', 'MG');
    await p.setInputFiles('#frm [name=arquivo]', {
      name: 'teste.pfx',
      mimeType: 'application/x-pkcs12',
      buffer: Buffer.from(certificado(), 'base64'),
    });
    assert.equal(await p.innerText('.rx-upload strong'), 'teste.pfx');
    await p.setViewportSize({ width: 360, height: 740 });
    assert.ok(await p.locator('.mbox .mb').evaluate((el) => el.scrollWidth <= el.clientWidth));
    if (process.env.SHOTS) await p.locator('.mbox').screenshot({ path: process.env.SHOTS + '/a1m.png' });
    await p.setViewportSize({ width: 1280, height: 820 });
    await p.fill('#frm [name=senha]', 'teste-local');
    await p.click('#frmOk');
    await p.click('[data-act=rxArquivo]');
    await p.setInputFiles('#frm [name=xml]', {
      name: 'teste.xml',
      mimeType: 'application/xml',
      buffer: Buffer.from(
        xml
          .replace('12345678000190', '04252011000110')
          .replace(
            '<total>',
            '<det><prod><xProd>Cimento</xProd><NCM>25232910</NCM><qCom>1</qCom><uCom>saco</uCom><vUnCom>123.45</vUnCom><vProd>123.45</vProd></prod></det><cobr><dup><vDup>123.45</vDup><dVenc>2026-04-13</dVenc></dup></cobr><total>',
          ),
      ),
    });
    await p.click('#frmOk');
    await p.waitForSelector('[data-act=rxDetalhes]');
    if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/recebidas.png' });
    const [download] = await Promise.all([p.waitForEvent('download'), p.click('[data-act=rxPdf]')]);
    assert.match(download.suggestedFilename(), /^DANFE-\d{44}\.pdf$/);
    assert.equal(await download.failure(), null);
    if (process.env.SHOTS) await download.saveAs(process.env.SHOTS + '/danfe.pdf');
    const acao = async (k) => {
      await p.click('.rx-mais');
      await p.click('[data-rx="' + k + '"]');
    };
    await p.selectOption('[name=periodo]', 'semana');
    await p.fill('[name=referencia]', '2026-03-01');
    const busca = p.waitForResponse((r) => r.url().includes('de=2026-02-23') && r.url().includes('ate=2026-03-01'));
    await p.click('.rx-filtros [type=submit]');
    await busca;
    await acao('contas');
    await p.waitForSelector('#frm .rx-resumo');
    await p.click('#frmOk');
    await p.waitForSelector('.rx-nota :text("Lançado")');
    await acao('entrada');
    await p.selectOption('[name=mat]', mat.id);
    await p.click('#frmOk');
    await p.waitForSelector('.rx-nota :text("Completa")');
    await p.setViewportSize({ width: 390, height: 844 });
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/rec-m.png', fullPage: true });
    await acao('devolver');
    await p.fill('[name=qtd]', '1');
    await p.fill('[name=motivo]', 'Produto danificado');
    await p.click('#frmOk');
    await p.waitForSelector('.rx-resumo button');
    await p.click('#modal .mf [data-close]');
    await p.click('.rx-nota b:text-is("Loja & Cia")');
    await p.waitForSelector('#rxDownload');
    await p.waitForSelector('#rxPdf');
    await p.waitForSelector('.rx-produtos article:has-text("25232910")');
    if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/produtos-mobile.png' });
    await p.setViewportSize({ width: 1280, height: 820 });
    if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/produtos-desktop.png' });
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
