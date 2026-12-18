// Frota: cadastra um veículo com o CRLV anexado, confere a lista (placa, vencimentos, documentos), o filtro e o alerta.
const { subir, U } = require('../helpers'),
  { chromium } = require('playwright'),
  assert = require('node:assert/strict');
(async () => {
  const api = await subir();
  let browser;
  try {
    browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
    const p = await browser.newPage({ viewport: { width: 1366, height: 850 } });
    const errors = [];
    p.on('pageerror', (e) => { errors.push(e.message); console.log(e.message); });
    p.setDefaultTimeout(10000);
    await p.setContent('<p>CRLV</p>');
    const pdf = await p.pdf();
    await p.goto(api.base + '/#/modulos');
    await p.fill('[name=email]', 'admin@teste.com');
    await p.fill('[name=senha]', 'SenhaForte123');
    await p.click('#fl button.btn');
    // a Frota aparece em Cadastros na tela de Módulos
    await p.locator('a[href="#/frota"]').first().click();
    await p.getByRole('heading', { name: 'Frota' }).waitFor();
    await p.locator('[data-ls="novo:veiculos"]').first().click();
    await p.fill('#frm [name=placa]', 'abc1234');
    await p.selectOption('#frm [name=tipo]', 'Caminhão');
    await p.fill('#frm [name=marca]', 'Mercedes-Benz');
    await p.fill('#frm [name=modelo]', 'Atego 2426');
    await p.fill('#frm [name=renavam]', '14283256657');
    await p.click('#frmOk');
    await p.locator('#frm .err', { hasText: 'RENAVAM inválido' }).waitFor();
    await p.fill('#frm [name=renavam]', '14283256656');
    await p.fill('#frm [name=anoFabricacao]', '2021');
    await p.fill('#frm [name=anoModelo]', '2022');
    await p.fill('#frm [name=licenciamentoVence]', U.addDays(U.hoje(), -2));
    await p.fill('#frm [name=seguroVence]', U.addDays(U.hoje(), 12));
    await p.setInputFiles('.idoc input[type=file]', [{ name: 'CRLV-e.pdf', mimeType: 'application/pdf', buffer: pdf }]);
    await p.selectOption('[data-tipo="0"]', 'CRLV');
    await p.click('#frmOk');
    await p.getByText('Documentos salvos (1)').waitFor();
    assert.equal(await p.locator('[data-salvos] .idoc-item').filter({ hasText: 'CRLV-e.pdf' }).getByText('Abrir').count(), 1);
    await p.click('#modal [data-close]');
    const linha = p.locator('tbody tr').filter({ hasText: 'ABC-1234' });
    await linha.waitFor();
    assert.match(await linha.innerText(), /Atego 2426/);
    assert.equal(await linha.locator('.fr-s-venc').count(), 1, 'CRLV vencido em vermelho');
    assert.equal(await linha.locator('.fr-s-perto').count(), 1, 'seguro perto de vencer');
    assert.match(await linha.locator('.idoc-link').innerText(), /1/);
    // filtro por situação e alerta no sino
    await p.click('[data-fb="abrir:situacao"]');
    await p.locator('.fb-pop .fb-op', { hasText: 'Em manutenção' }).click();
    await p.click('.fb-pop [data-fbp=aplicar]');
    await p.getByText('Nada encontrado com essa busca e esses filtros.').waitFor();
    await p.click('[data-fb=limpar]');
    await linha.waitFor();
    const al = await api.admin.get('/api/alertas');
    assert.ok(al.dados.some((a) => /Licenciamento \(CRLV\) vencido: ABC1234/.test(a.t)));
    if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/frota.png', fullPage: true });
    // celular: a lista não estoura a largura
    await p.setViewportSize({ width: 390, height: 800 });
    const sobra = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    assert.ok(sobra <= 1, 'sem rolagem lateral no celular: ' + sobra);
    assert.deepEqual(errors, []);
    console.log('frota e2e ok');
  } finally {
    if (browser) await browser.close();
    await api.fechar();
  }
})().catch((e) => { console.error(e); process.exit(1); });
