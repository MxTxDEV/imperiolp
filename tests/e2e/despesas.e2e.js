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
    p.on('pageerror', (e) => {
      errors.push(e.message);
      console.log(e.message);
    });
    p.setDefaultTimeout(10000);
    const { ok, admin: a } = api;
    const { id: cat } = await ok(a.post('/api/categoriasFin', { nome: 'Teste', tipo: 'Despesa' }));
    const { id: forn } = await ok(a.post('/api/fornecedores', { nome: 'Depósito', categoriaPadraoId: cat }));
    await p.goto(api.base + '/#/modulos');
    await p.fill('[name=email]', 'admin@teste.com');
    await p.fill('[name=senha]', 'SenhaForte123');
    await p.click('#fl button.btn');
    p.on('response', (r) => {
      if (r.status() >= 400) console.log(r.url(), r.status());
    });
    await p.click('a[href="#/despesas"]');
    await p.click('[data-act=dpNovo]');
    await p.fill('#dp [name=tipo]', 'Cartório');
    await p.click('#dpForn');
    await p.fill('#frm [name=nome]', 'Cartório de exemplo');
    await p.click('#frmOk');
    await p.waitForSelector('#dp');
    assert.equal(await p.inputValue('#dp [name=tipo]'), 'Cartório');
    assert.match(await p.innerText('#dp select[name=fornId] option:checked'), /Cartório/);
    await p.selectOption('#dp select[name=fornId]', forn);
    assert.equal(await p.inputValue('#dp select[name=catId]'), cat);
    const fill = (k, v) =>
      p
        .locator('#dp [name=' + k + ']')
        .first()
        .fill(v);
    await fill('tipo', 'Materiais');
    await fill('descricao', 'Compra de cimento');
    await fill('valor', '3000');
    await p.click('#dpItem');
    await fill('nome', 'Cimento');
    await fill('qtd', '100');
    await fill('unitario', '30');
    await fill('forma', 'Cheque');
    await p.click('#dpMais');
    await p.click('#dpMais');
    await p.click('#dpDividir');
    for (let i = 0; i < 3; i++)
      await p
        .locator('#dp [name=obs]')
        .nth(i)
        .fill('Cheque 00' + (i + 1));
    await fill('historico', 'Materiais para a casa 05');
    if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/desp.png' });
    await p.setInputFiles('#dp input[type=file]', {
      name: 'recibo.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from('recibo'),
    });
    await p.click('#dpSalvar');
    await p.waitForSelector('#modal :text("Envio concluído.")');
    await p.click('#modal .mx');
    await p.click('[data-act=dpDocs]');
    await p.waitForSelector('#modal [data-salvos] :text("recibo.txt")');
    await p.click('#modal .mx');
    await p.click('[data-act=dpEnviar]');
    await p.click('#cfYes');
    await p.waitForSelector('[data-act=dpEnviar]', { state: 'detached' });
    await p.click('[data-act=dpPagar]');
    await p.waitForSelector('td:has-text("Cheque 003")');
    assert.equal(await p.locator('td:has-text("Materiais para a casa 05")').count(), 3);
    for (const ext of ['pdf', 'xlsx']) {
      const [dl] = await Promise.all([
        p.waitForEvent('download'),
        p.click('[data-act=pagarExportar][data-v=' + ext + ']'),
      ]);
      assert.equal(await dl.failure(), null);
    }
    assert.deepEqual(errors, []);
    console.log('Despesas OK');
  } finally {
    await browser?.close();
    await api.fechar();
  }
})();
