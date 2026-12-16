// Vendas de material na tela: orçamento com vários materiais, totais ao vivo, PDF, confirmação parcelada (baixa no estoque) e cancelamento.
const { chromium } = require('playwright'),
  { subir, massa } = require('../helpers'),
  assert = require('node:assert/strict');
(async () => {
  const api = await subir(), M = await massa(api), { admin, ok } = api;
  await ok(admin.post('/api/estoque/entrada', { matId: M.cim, qtd: 100, precoUnit: 30 }));
  await ok(admin.post('/api/estoque/entrada', { matId: M.areia, qtd: 20, precoUnit: 100 }));
  await ok(admin.put('/api/materiais/' + M.cim, Object.assign((await admin.get('/api/materiais/' + M.cim)).dados, { precoVenda: 42.9 })));
  await ok(admin.post('/api/clientes', { nome: 'Construtora Boa Obra', telefone: '(11) 98888-7777', documento: '11.222.333/0001-81', tipo: 'PJ', cep: '04567-000', endereco: 'Rua das Palmeiras, 450', cidade: 'São Paulo', uf: 'SP' }));
  // "foto" de um saco de cimento desenhada em pixels (JPEG de verdade, como o navegador mandaria)
  const jpeg = require('jpeg-js'), W = 420, H = 420, px = Buffer.alloc(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const o = 4 * (y * W + x), dentro = x > 90 && x < 330 && y > 50 && y < 380 && !((x < 110 || x > 310) && (y < 70 || y > 360)), faixa = dentro && y > 170 && y < 260;
    const c = faixa ? [32, 82, 160] : dentro ? [196, 196, 190 - (y % 40 < 2 ? 30 : 0)] : [246, 246, 244]; px[o] = c[0]; px[o + 1] = c[1]; px[o + 2] = c[2]; px[o + 3] = 255;
  }
  const fotoCimento = jpeg.encode({ width: W, height: H, data: px }, 88).data;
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
    // foto no cadastro do material (Estoque › editar)
    await page.goto(api.base + '/#/estoque');
    await page.locator(`[data-act=edit][data-k=materiais][data-id="${M.cim}"]`).click();
    await page.locator('.mat-foto-ed').waitFor();
    await page.setInputFiles('#matFotoArq', { name: 'cimento.jpg', mimeType: 'image/jpeg', buffer: fotoCimento });
    await page.locator('.mat-foto-prev img').waitFor();
    if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + '/material-foto.png' });
    await page.click('#frmOk'); await page.locator('text=Alterações salvas').waitFor();
    assert.ok((await admin.get('/api/materiais/' + M.cim)).dados.fotoEm, 'a foto foi gravada');
    await page.locator(`img.mat-foto`).first().waitFor();
    // aparece nos Módulos, no grupo Comercial
    await page.goto(api.base + '/#/modulos');
    await page.locator('.mod-tile[href="#/vendas-material"]').click();
    await page.locator('text=Nenhuma venda ainda').waitFor();
    await page.click('[data-act=vmNovo]');
    // cliente do cadastro
    await page.selectOption('[data-vm=clienteId]', { label: 'Construtora Boa Obra · 11.222.333/0001-81' });
    assert.equal(await page.inputValue('[data-vm=clienteNome]'), 'Construtora Boa Obra');
    assert.equal(await page.inputValue('[data-vm=clienteDoc]'), '11.222.333/0001-81');
    assert.match(await page.inputValue('[data-vm=clienteEndereco]'), /Rua das Palmeiras/);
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
    assert.equal(await page.locator('#vmItens img.mat-foto').count(), 1, 'a foto do cimento aparece na linha');
    // entrega: copia o endereço do cadastro e completa
    await page.click('[data-act=vmUsarEndereco]');
    assert.equal(await page.inputValue('[data-vm=entEndereco]'), 'Rua das Palmeiras, 450');
    await page.fill('[data-vm=entEndereco]', 'Avenida Paulista'); await page.fill('[data-vm=entNumero]', '1500'); await page.fill('[data-vm=entComplemento]', 'Obra Torre B');
    await page.fill('[data-vm=entBairro]', 'Bela Vista'); await page.fill('[data-vm=entCep]', '01310-200'); await page.fill('[data-vm=entReferencia]', 'Ao lado da estação Trianon-Masp');
    await page.fill('[data-vm=entRecebedor]', 'José (mestre de obras)'); await page.fill('[data-vm=entTelefone]', '(11) 97777-1234');
    await page.fill('[data-vm=entrega]', 'Em até 2 dias úteis após a confirmação');
    // retirada esconde o endereço; voltar para entrega mantém o que foi digitado
    await page.locator('.vm-modo-ent label:has-text("retira")').click(); assert.equal(await page.locator('[data-vm=entEndereco]').count(), 0);
    await page.locator('.vm-modo-ent label:has-text("Entregar")').click(); assert.equal(await page.inputValue('[data-vm=entNumero]'), '1500');
    await page.fill('[data-vm=condicao]', 'Entrada + 3x no boleto');
    await page.fill('[data-vm=obs]', 'Descarregar na lateral da obra (portão 2).');
    await page.click('[data-act=vmSalvar]');
    await page.locator('text=Orçamento nº 0001').first().waitFor();
    assert.equal(await estoque(M.cim), 100, 'orçamento não mexe no estoque');
    const pdf = await page.request.get(api.base + '/api/vendas-material/' + (await admin.get('/api/vendas-material')).dados.itens[0].id + '/pdf');
    assert.equal(pdf.headers()['content-type'], 'application/pdf');
    const pdfTxt = (await pdf.body()).toString('latin1');
    assert.ok(pdfTxt.includes('/DCTDecode') && pdfTxt.includes('Avenida Paulista, 1500 - Obra Torre B') && pdfTxt.includes('VALOR TOTAL POR EXTENSO'), 'PDF com foto, entrega e extenso');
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
