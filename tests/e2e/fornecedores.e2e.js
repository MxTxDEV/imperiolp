'use strict';
const { subir } = require('../helpers');
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
(async () => {
  const api = await subir();
  let browser;
  try {
    const { admin: a, ok } = api;
    const base = '/api/categoriasFin';
    const { id } = await ok(a.post(base, { nome: 'Construção', tipo: 'Despesa' }));
    const sub = await ok(a.post(base, { nome: 'Cimento', tipo: 'Despesa', principalId: id }));
    await ok(a.post('/api/fornecedores', { nome: 'Loja B', categoriaPadraoId: sub.id }));
    browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
    const p = await browser.newPage({ viewport: { width: 1280, height: 820 } });
    p.setDefaultTimeout(8000);
    const erros = [];
    p.on('pageerror', (e) => {
      console.log(e.message);
      erros.push(e.message);
    });
    await p.goto(api.base + '/#/fornecedores');
    await p.fill('[name=email]', 'admin@teste.com');
    await p.fill('[name=senha]', 'SenhaForte123');
    await p.click('#fl button.btn');
    await p.click('[data-ls="novo:fornecedores"]');
    if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/formforn.png' });
    await p.fill('#frm [name=nome]', 'Loja A');
    await p.fill('#frm [name=fantasia]', 'Depósito A');
    await p.fill('#frm [name=documento]', '52998224725');
    await p.fill('#frm [name=endereco]', 'Rua A');
    await p.selectOption('#frm [name=categoriaPadraoId]', '__nova');
    await p.fill('#frm [name=novaCategoria]', 'Equipamentos');
    await p.click('#frmOk');
    await p.waitForSelector('tr:has-text("Equipamentos")');
    await p.goto(api.base + '/#/contas');
    await p.click('[data-act=novaConta][data-v=Pagar]');
    await p.selectOption('#frm [name=fornId]', { label: 'Loja B' });
    assert.equal(await p.inputValue('#frm [name=subcatId]'), sub.id);
    await p.selectOption('#frm [name=fornId]', { label: 'Loja A' });
    assert.equal(await p.textContent('#frm [name=catId] option:checked'), 'Equipamentos');
    await p.selectOption('#frm [name=catId]', id);
    await p.fill('#frm [name=descricao]', 'Compra fornecedor');
    await p.fill('#frm [name=valor]', '200,00');
    await p.click('#frmOk');
    await p.waitForSelector('tr:has-text("Compra fornecedor"):has-text("Construção")');
    assert.deepEqual(erros, []);
    console.log('Fornecedores OK');
  } finally {
    await browser?.close();
    await api.fechar();
  }
})();
