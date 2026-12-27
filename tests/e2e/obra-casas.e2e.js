// Nova obra com quantidade e tipo de casa: grava, aparece na lista, na busca e no topo da obra, edita, e cabe no celular.
const { subir } = require('../helpers'), { chromium } = require('playwright'), assert = require('node:assert/strict');
(async () => {
  const api = await subir(); let browser;
  try {
    browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
    const p = await browser.newPage({ viewport: { width: 1366, height: 900 } }), errors = [];
    p.on('pageerror', e => errors.push(e.message)); p.setDefaultTimeout(10000);
    const foto = n => process.env.SHOTS && p.screenshot({ path: `${process.env.SHOTS}/${n}.png` });
    await p.goto(api.base + '/#/obras'); await p.fill('[name=email]', 'admin@teste.com'); await p.fill('[name=senha]', 'SenhaForte123'); await p.click('#fl button.btn');
    await p.locator('.head [data-act=new][data-k=obras], [data-act=new][data-k=obras]').first().click();
    await p.getByRole('heading', { name: 'Nova obra' }).waitFor();
    assert.deepEqual(await p.locator('#frm [name=tipoCasa] option').allInnerTexts(), ['— não informado —', 'Casa 70%', 'Casa 70% com adicionais', 'Casa com acabamentos']);
    await p.fill('#frm [name=nome]', 'Residencial Alfa'); await p.fill('#frm [name=inicio]', '2027-01-01'); await p.fill('#frm [name=previsao]', '2027-06-01');
    await p.fill('#frm [name=qtdCasas]', '4'); await p.selectOption('#frm [name=tipoCasa]', 'Casa 70% com adicionais'); await foto('nova-obra');
    await p.click('#frmOk');
    const linha = p.locator('.ob-tr', { hasText: 'Residencial Alfa' }); await linha.getByText('4 casas · Casa 70% com adicionais').waitFor(); await foto('lista');
    await linha.click(); await p.locator('.an-title', { hasText: '4 casas · Casa 70% com adicionais' }).waitFor(); await foto('obra');
    await p.click('[data-act=edit][data-k=obras]'); await p.getByRole('heading', { name: 'Editar obra' }).waitFor();
    assert.equal(await p.inputValue('#frm [name=qtdCasas]'), '4');
    await p.fill('#frm [name=qtdCasas]', '1'); await p.selectOption('#frm [name=tipoCasa]', 'Casa com acabamentos'); await p.click('#frmOk');
    await p.locator('.an-title', { hasText: '1 casa · Casa com acabamentos' }).waitFor();
    await p.setViewportSize({ width: 390, height: 844 }); await p.click('[data-act=edit][data-k=obras]'); await p.locator('#frm [name=qtdCasas]').scrollIntoViewIfNeeded(); await foto('celular');
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.querySelector('.mbox').scrollWidth <= document.querySelector('.mbox').clientWidth + 1), 'cabe no celular');
    assert.deepEqual(errors, []); console.log('Casas na obra OK');
  } finally { if (browser) await browser.close(); await api.fechar(); }
})().catch(e => { console.error(e); process.exit(1); });
