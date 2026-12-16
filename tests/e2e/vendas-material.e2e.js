// Vendas de material na tela: orçamento com vários materiais, totais ao vivo, PDF, confirmação parcelada (baixa no estoque) e cancelamento.
const { chromium } = require('playwright'),
  { subir, massa } = require('../helpers'),
  assert = require('node:assert/strict');
(async () => {
  const api = await subir(), M = await massa(api), { admin, ok } = api;
  await ok(admin.post('/api/estoque/entrada', { matId: M.cim, qtd: 100, precoUnit: 30 }));
  await ok(admin.post('/api/estoque/entrada', { matId: M.areia, qtd: 20, precoUnit: 100 }));
  await ok(admin.put('/api/materiais/' + M.cim, Object.assign((await admin.get('/api/materiais/' + M.cim)).dados, { precoVenda: 42.9 })));
  await ok(admin.post('/api/clientes', { nome: 'Construtora Boa Obra', telefone: '(11) 98888-7777' }));
  const estoque = async id => (await admin.get('/api/materiais/' + id)).dados.estoque;
  let browser;
  try {
    browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } }), errors = [];
    page.setDefaultTimeout(20000);
    page.on('pageerror', e => errors.push(e.message));
    page.on('response', r => r.status() >= 500 && errors.push(r.url() + ' ' + r.status()));
    await page.goto(api.base + '/#/modulos');
    await page.fill('input[name=email]', 'admin@teste.com'); await page.fill('input[name=senha]', 'SenhaForte123'); await page.click('#fl button.btn');
    // aparece nos Módulos, no grupo Comercial
    await page.locator('.mod-tile[href="#/vendas-material"]').click();
    await page.locator('text=Nenhuma venda ainda').waitFor();
    await page.click('[data-act=vmNovo]');
    // cliente do cadastro
    await page.selectOption('[data-vm=clienteId]', { label: 'Construtora Boa Obra' });
    assert.equal(await page.inputValue('[data-vm=clienteNome]'), 'Construtora Boa Obra');
    // dois materiais pela busca; o cimento já vem com o preço de venda sugerido
    await page.fill('#vmBusca', 'cim'); await page.keyboard.press('Enter');
    await page.fill('[data-vi="0"][data-f=qtd]', '30');
    await page.fill('#vmBusca', 'are'); await page.locator('#vmRes button').first().click();
    await page.fill('[data-vi="1"][data-f=qtd]', '2,5'); await page.fill('[data-vi="1"][data-f=preco]', '180');
    assert.equal(await page.inputValue('[data-vi="0"][data-f=preco]'), '42,90');
    await page.fill('#vmDesc', '7'); await page.fill('#vmFrete', '50');
    // 30 × 42,90 = 1.287,00 + 2,5 × 180 = 450,00 − 7 + 50 = 1.780,00
    assert.match(await page.textContent('#vmTotal'), /1\.780,00/);
    assert.match(await page.textContent('#vmMargem'), /Margem/);
    // estoque insuficiente avisa na linha
    await page.fill('[data-vi="1"][data-f=qtd]', '25'); assert.match(await page.textContent('[data-est="1"]'), /só há 20/);
    await page.fill('[data-vi="1"][data-f=qtd]', '2,5');
    await page.fill('[data-vm=condicao]', 'Entrada + 3x no boleto');
    await page.click('[data-act=vmSalvar]');
    await page.locator('text=Orçamento nº 0001').first().waitFor();
    assert.equal(await estoque(M.cim), 100, 'orçamento não mexe no estoque');
    const pdf = await page.request.get(api.base + '/api/vendas-material/' + (await admin.get('/api/vendas-material')).dados.itens[0].id + '/pdf');
    assert.equal(pdf.headers()['content-type'], 'application/pdf');
    if (process.env.SHOTS) require('fs').writeFileSync(process.env.SHOTS + '/orcamento.pdf', await pdf.body());
    if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + '/venda-orcamento.png', fullPage: true });
    // confirmar: entrada recebida + 3 parcelas
    await page.click('[data-act=vmConfirmar]');
    await page.locator('#vmCf').waitFor();
    await page.check('input[name=modo][value=parcelado]');
    await page.fill('input[name=entrada]', '500'); await page.check('input[name=entradaRecebida]');
    await page.fill('input[name=parcelas]', '3');
    assert.match(await page.textContent('#vmPrevia'), /3x/);
    if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + '/venda-confirmar.png' });
    await page.click('#vmCfOk');
    await page.locator('text=Venda confirmada').first().waitFor();
    await page.locator('.vm-card h3:has-text("Recebimentos")').waitFor();
    assert.equal(await page.locator('.vm-card:has(h3:has-text("Recebimentos")) tbody tr').count(), 4);
    assert.equal(await estoque(M.cim), 70); assert.equal(await estoque(M.areia), 17.5);
    assert.equal(await page.locator('[data-vi="0"][data-f=qtd]').isDisabled(), true, 'venda confirmada fica só leitura');
    if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + '/venda-confirmada.png', fullPage: true });
    if (process.env.SHOTS) require('fs').writeFileSync(process.env.SHOTS + '/venda.pdf', await (await page.request.get(api.base + '/api/vendas-material/' + (await admin.get('/api/vendas-material')).dados.itens[0].id + '/pdf')).body());
    // lista com o painel do mês
    await page.click('[data-act=vmVoltar]');
    await page.locator('.vm-row').first().waitFor();
    assert.match(await page.textContent('.g-kpi'), /1\.780,00/);
    assert.match(await page.textContent('.vm-top'), /Cimento/);
    if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + '/vendas-lista.png', fullPage: true });
    // o estoque mostra a saída por venda e leva até ela
    await page.goto(api.base + '/#/estoque'); await page.locator('[data-act=tab][data-v="Movimentações"]').click();
    await page.locator('[data-act=vmAbrirDoEstoque]').first().click();
    await page.locator('text=Venda nº 0001').first().waitFor();
    // cancelar: há entrada recebida, então o sistema recusa e explica
    await page.click('[data-act=vmCancelar]'); await page.fill('#frm input[name=motivo]', 'cliente desistiu'); await page.click('#frmOk');
    await page.locator('.toast.erro:has-text("Estorne os recebimentos")').waitFor();
    // no celular: sem rolagem lateral na página
    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator('.vm-resumo').waitFor();   // a venda continua aberta
    if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + '/venda-celular.png', fullPage: true });
    const largos = await page.evaluate(() => [...document.querySelectorAll('#view *')].filter(e => e.getBoundingClientRect().right > window.innerWidth + 1 && !e.closest('.tw')).slice(0, 6).map(e => e.tagName + '.' + e.className + ' ' + Math.round(e.getBoundingClientRect().right)));
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'sem rolagem lateral no celular: ' + largos.join(' | '));
    assert.deepEqual(errors, []);
    console.log('Vendas de material OK: orçamento com vários materiais, totais ao vivo, PDF, confirmação parcelada com baixa no estoque, lista com painel e ligação com o estoque');
  } finally {
    if (browser) await browser.close();
    api.fechar();
  }
})().catch(e => { console.error(e); process.exit(1); });
