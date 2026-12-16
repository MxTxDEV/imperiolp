const { subir } = require('../helpers'),
  { chromium } = require('playwright'),
  assert = require('node:assert/strict'),
  fs = require('fs');
(async () => {
  const api = await subir();
  let browser;
  try {
    browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
    const p = await browser.newPage({ viewport: { width: 1366, height: 850 } });
    const errors = [];
    p.on('pageerror', (e) => {
      errors.push(e.message);
      console.log(e.message);
    });
    p.setDefaultTimeout(10000);
    await p.setContent('<p>Escritura</p>');
    const pdf = await p.pdf();
    await p.goto(api.base + '/#/imoveis');
    await p.fill('[name=email]', 'admin@teste.com');
    await p.fill('[name=senha]', 'SenhaForte123');
    await p.click('#fl button.btn');
    await p.locator('[data-ls="novo:imoveis"]').first().click();
    await p.fill('#frm [name=nome]', 'Casa do Lago');
    const files = [
      { name: 'Escritura.pdf', mimeType: 'application/pdf', buffer: pdf },
      { name: 'vistoria.png', mimeType: 'image/png', buffer: fs.readFileSync('public/img/marca.png') },
      { name: 'Projeto.dwg', mimeType: 'application/octet-stream', buffer: Buffer.from('Arquivo de teste') },
    ];
    const input = '.idoc input[type=file]';
    await p.setInputFiles(input, files);
    await p.selectOption('[data-tipo="0"]', 'Escritura');
    await p.click('#frmOk');
    await p.getByText('Documentos salvos (3)').waitFor();
    const lista = p.locator('[data-salvos]'),
      linha = (nome) => lista.locator('.idoc-item').filter({ hasText: nome });
    assert.equal(await lista.getByText('Abrir').count(), 2);
    const [download] = await Promise.all([
      p.waitForEvent('download'),
      linha('Projeto.dwg').getByText('Baixar').click(),
    ]);
    assert.deepEqual(fs.readFileSync(await download.path()), files[2].buffer);
    const [img] = await Promise.all([p.waitForEvent('popup'), linha('vistoria.png').getByText('Abrir').click()]);
    await img.waitForFunction(() => document.querySelector('img')?.naturalWidth > 0);
    await img.close();
    const [pdfTab] = await Promise.all([p.waitForEvent('popup'), linha('Escritura.pdf').getByText('Abrir').click()]);
    await pdfTab.waitForLoadState('domcontentloaded');
    assert.equal(await pdfTab.evaluate(() => document.contentType), 'application/pdf');
    if (process.env.SHOTS) {
      await pdfTab.waitForTimeout(1500);
      await pdfTab.screenshot({ path: process.env.SHOTS + '/abrirpdf.png' });
    }
    await pdfTab.close();
    await p.click('.mf [data-close]');
    await p.reload();
    await p.click('.idoc-link');
    await p.getByText('Documentos salvos (3)').waitFor();
    await p.setViewportSize({ width: 390, height: 810 });
    if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/anexos.png' });
    assert.ok(await p.locator('.mbox').evaluate((e) => e.scrollWidth <= e.clientWidth));
    p.once('dialog', (d) => d.accept());
    await linha('Projeto.dwg').getByText('Excluir').click();
    await p.getByText('Documentos salvos (2)').waitFor();
    await p.setInputFiles(input, files[2]);
    await p.click('#idocEnviar');
    await p.getByText('Documentos salvos (3)').waitFor();
    await p.click('.mf [data-close]');
    await p.goto(api.base + '/#/documentos');
    await p.getByText('Imóvel próprio: Casa do Lago', { exact: true }).first().waitFor();
    await p.click('[data-act=docNovo]');
    await p.selectOption('[name=entidade]', 'imoveis');
    assert.match(await p.innerText('[name=entidadeId]'), /Casa do Lago/);
    assert.deepEqual(errors, []);
    console.log('Documentos de imóveis OK');
  } finally {
    await browser?.close();
    await api.fechar();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
