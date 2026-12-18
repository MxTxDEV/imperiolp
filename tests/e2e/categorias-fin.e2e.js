'use strict';
const { subir } = require('../helpers');
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
(async () => {
  const api = await subir();
  let browser;
  try {
    browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
    const p = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    const erros = [];
    p.on('pageerror', (e) => {
      console.log(e.message);
      erros.push(e.message);
    });
    p.setDefaultTimeout(6000);
    await p.goto(api.base + '/#/categoriasFin');
    await p.fill('[name=email]', 'admin@teste.com');
    await p.fill('[name=senha]', 'SenhaForte123');
    await p.click('#fl button.btn');
    await p.waitForSelector('tr:has-text("Chalé")');
    if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/plano.png' });
    await p
      .locator('tr')
      .filter({ has: p.locator('b:text-is("Receitas Operacionais")') })
      .locator('[data-act=novaSubcat]')
      .click();
    assert.equal(await p.textContent('[name=principalId] option:checked'), 'Receitas Operacionais');
    await p.fill('#frm [name=nome]', 'Modelo de teste');
    await p.click('#frmOk');
    await p.waitForSelector('tr:has-text("Modelo de teste")');
    await p.locator('tr:has-text("Chalé") [data-act=lancarCategoria]').click();
    assert.equal(await p.textContent('#frm [name=subcatId] option:checked'), 'Chalé');
    await p.selectOption('#frm [name=catId]', { label: 'Receitas Financeiras' });
    await p.selectOption('#frm [name=subcatId]', { label: 'Juros Recebidos' });
    await p.fill('#frm [name=descricao]', 'Recebimento');
    await p.fill('#frm [name=valor]', '100,00');
    await p.click('#frmOk');
    await p.waitForSelector('#frm', { state: 'detached' });
    await p.click('[data-ls="novo:categoriasFin"]');
    await p.fill('#frm [name=nome]', 'Estorno compartilhado');
    await p.selectOption('#frm [name=tipo]', 'Receita e Despesa');
    await p.selectOption('#frm [name=dreDespesa]', 'Outras Despesas');
    await p.selectOption('#frm [name=dreReceita]', 'Outras Receitas');
    await p.click('#frmOk');
    await p.waitForSelector('tr:has-text("Estorno compartilhado")');
    await p.fill('#catPesquisa [name=nome]', 'ESTORNO');
    await p.selectOption('#catPesquisa select', 'Despesa');
    await p.waitForSelector('tr:has-text("Chalé")', { state: 'detached' });
    assert.equal(await p.locator('#view tbody tr').count(), 1);
    if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/catfin.png' });
    for (const natureza of ['Receita', 'Despesa']) {
      await p.click('[data-act=lancarCategoria]');
      await p.click('#cat' + natureza);
      assert.equal(await p.textContent('#frm [name=catId] option:checked'), 'Estorno compartilhado');
      await p.fill('#frm [name=descricao]', natureza + ' de teste');
      await p.fill('#frm [name=valor]', natureza === 'Receita' ? '90,00' : '30,00');
      await p.click('#frmOk');
      await p.waitForSelector('#frm', { state: 'detached' });
    }
    await p.goto(api.base + '/#/contas');
    for (const tipo of ['Pagar', 'Receber']) {
      await p.click('[data-act=novaConta][data-v=' + tipo + ']');
      await p.selectOption('#frm [name=catId]', { label: 'Estorno compartilhado' });
      await p.keyboard.press('Escape');
    }
    await p.click('[data-act=tab][data-v=DRE]');
    await p.waitForSelector('#periodoDre');
    await p.waitForSelector('tr:has-text("Receitas Financeiras › Juros Recebidos")');
    assert.equal(await p.locator('tbody tr:has-text("Estorno compartilhado")').count(), 2);
    await p.setViewportSize({ width: 390, height: 820 });
    await p.click('[data-act=tab][data-v=Categorias]');
    await p.waitForSelector('#catPesquisa');
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.deepEqual(erros, []);
    console.log('Categorias financeiras OK');
  } finally {
    await browser?.close();
    await api.fechar();
  }
})();
