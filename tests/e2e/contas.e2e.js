'use strict';
// Pesquisa nos campos de escolha, destinação dos gastos, forma/conta previstas e baixa em conjunto, pela tela.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { subir, U } = require('../helpers');

(async () => {
  const api = await subir(), a = api.admin, ok = api.ok, b = await chromium.launch(), erros = [];
  const foto = async (p, n) => { if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/${n}.png` }); };
  try {
    const pai = (await ok(a.post('/api/categoriasFin', { nome: 'Ocupação teste', tipo: 'Despesa' }))).id, energia = (await ok(a.post('/api/categoriasFin', { nome: 'Luz da loja', tipo: 'Despesa', principalId: pai }))).id;
    for (let i = 1; i <= 30; i++) await ok(a.post('/api/fornecedores', { nome: `Fornecedor ${String(i).padStart(2, '0')}` }));
    const forn = (await ok(a.post('/api/fornecedores', { nome: 'Cerâmica São João Ltda', categoriaPadraoId: energia }))).id;
    const banco = (await ok(a.post('/api/bancos', { nome: 'Banco A', tipo: 'Banco', saldoInicial: 0 }))).id;
    await ok(a.post('/api/financeiro/formas/nova', { nome: 'PIX Banco A', bancoId: banco })); await ok(a.post('/api/financeiro/formas/nova', { nome: 'Boleto' }));
    for (let i = 1; i <= 10; i++) await ok(a.post('/api/contas', { tipo: 'Pagar', catId: energia, descricao: 'Boleto ' + String(i).padStart(2, '0'), valor: 10 * i, vencimento: U.hoje(), fornId: forn }));

    const p = await (await b.newContext({ viewport: { width: 1440, height: 900 }, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' })).newPage();
    p.setDefaultTimeout(8000); p.on('pageerror', e => erros.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/status of 4/.test(m.text())) erros.push(m.text()); });
    const entrar = async pg => { await pg.goto(api.base + '/#/contas'); await pg.fill('input[name=email]', 'admin@teste.com'); await pg.fill('input[name=senha]', 'SenhaForte123'); await pg.click('#fl button.btn'); await pg.waitForSelector('[data-act=novaConta]'); };
    await entrar(p);
    const digitar = (nome, t) => p.locator(`#modal .bs:has(select[name=${nome}]) .bs-in`).fill(t), valor = nome => p.inputValue(`#modal select[name=${nome}]`);

    // destinação: cadastro pela tela
    await p.goto(api.base + '/#/destinos');
    for (const [nome, tipo] of [['Imobiliária Itaúna', 'Unidade'], ['Imobiliária Igarapé', 'Unidade'], ['Confraternização', 'Evento']]) {
      await p.click('[data-ls="novo:destinos"]'); await p.fill('#frm [name=nome]', nome); await p.selectOption('#frm [name=tipo]', tipo); await p.click('#frmOk'); await p.waitForSelector(`.dst-tr:has-text("${nome}")`);
    }

    // pesquisa: sem acento, no meio do nome, por teclado e com o fornecedor puxando a categoria
    await p.goto(api.base + '/#/contas'); await p.click('[data-act=novaConta][data-v=Pagar]');
    await digitar('fornId', 'sao joao ceram'); assert.equal(await p.locator('.bs-op').count(), 1); await foto(p, 'pesquisa');
    await p.keyboard.press('Enter'); assert.equal(await valor('fornId'), forn); assert.equal(await valor('catId'), energia);
    assert.ok(await p.locator('#frm').isVisible());
    await digitar('catId', 'luz da'); assert.equal(await p.locator('.bs-op').innerText(), 'Ocupação teste › Luz da loja'); await p.locator('.bs-op').click(); assert.equal(await valor('catId'), energia);
    await digitar('fornId', 'nao existe'); assert.match(await p.locator('.bs-lista').innerText(), /Nada encontrado/);
    await p.keyboard.press('Escape'); assert.ok(await p.locator('#frm').isVisible(), 'Esc fecha só a lista'); assert.equal(await valor('fornId'), forn);
    await digitar('fornId', ''); await p.locator('#frm [name=doc]').focus(); assert.equal(await valor('fornId'), '', 'apagar o texto limpa a escolha');
    await digitar('fornId', 'ceramica'); await p.keyboard.press('Enter'); assert.equal(await valor('catId'), energia);
    assert.ok(!await p.isVisible('#boxPago'), 'dados da baixa só com "Já foi paga"');
    await digitar('destinoId', 'itauna'); await p.keyboard.press('Tab'); assert.match(await p.locator('#frm [name=destinoId] option:checked').textContent(), /Itaúna/);
    await digitar('formaPrevista', 'pix'); await p.locator('.bs-op').click(); assert.equal(await valor('bancoPrevistoId'), banco); assert.ok(await p.isDisabled('#frm [name=bancoPrevistoId]'));
    await p.fill('#frm [name=descricao]', 'Aluguel da loja'); await p.fill('#frm [name=valor]', '1.500,00'); await foto(p, 'nova-conta'); await p.click('#frmOk');
    await p.waitForSelector('tr:has-text("Aluguel da loja"):has-text("PIX Banco A"):has-text("Imobiliária Itaúna")');

    // forma e conta antes da baixa
    await p.locator('tr:has-text("Boleto 01") [data-act=cDet]').click(); await p.click('#cEd'); await digitar('formaPrevista', 'bol'); await p.keyboard.press('Enter'); await digitar('bancoPrevistoId', 'banco a'); await p.keyboard.press('Enter'); await foto(p, 'editar-conta'); await p.click('#frmOk');
    await p.waitForSelector('.det-grid:has-text("Banco A")'); await p.click('#modal [data-close]');

    // baixa em conjunto
    for (let i = 1; i <= 10; i++) await p.check(`tr:has-text("Boleto ${String(i).padStart(2, '0')}") [data-lote]`);
    assert.match(await p.locator('.lt-barra').innerText(), /10 selecionadas · saldo R\$\s550,00/); await foto(p, 'selecao');
    await p.click('[data-act=ltBaixar]'); await p.waitForSelector('.lt-linha');
    const l1 = p.locator('.lt-linha:has-text("Boleto 01")'); assert.equal(await l1.locator('select[name=forma]').inputValue(), 'Boleto'); assert.equal(await l1.locator('select[name=bancoId]').inputValue(), banco);
    await p.selectOption('#frm [name=formaTodas]', 'PIX Banco A'); await p.click('#ltAplicar'); await foto(p, 'baixa-lote'); await p.click('#frmOk');
    await p.waitForSelector('tr:has-text("Boleto 01")', { state: 'detached' }); assert.equal(await p.locator('.lt-barra').count(), 0);
    assert.equal((await ok(a.get('/api/contas?tipo=Pagar&situacao=Paga'))).total, 10);

    // identificar depois os já pagos e consultar
    await p.goto(api.base + '/#/destinos'); await p.locator('.dst-tr.sem').click(); await p.click('[data-act=dstIdentificar]'); await p.waitForSelector('[data-lote-todas]'); await p.check('[data-lote-todas]');
    await p.click('[data-act=ltDestino]'); await digitar('destinoId', 'confrat'); await p.keyboard.press('Enter'); await p.click('#frmOk'); await p.waitForSelector('.empty:has-text("Nenhuma conta")');
    await p.goto(api.base + '/#/destinos'); await p.waitForSelector('.dst-tr:has-text("Confraternização"):has-text("550,00")'); await foto(p, 'destinos');
    await p.locator('.dst-tr:has-text("Confraternização")').click(); await p.waitForSelector('tr:has-text("Boleto 10")'); await foto(p, 'destino-detalhe');

    // despesa: destinação e sugestões de texto livre
    await p.goto(api.base + '/#/despesas'); await p.click('[data-act=dpNovo]'); await digitar('destinoId', 'igarape'); await p.keyboard.press('Enter');
    await p.click('#dp [name=forma]'); assert.equal(await p.locator('.bs-op').count(), 2); await p.locator('.bs-op:has-text("Boleto")').click(); assert.equal(await p.inputValue('#dp [name=forma]'), 'Boleto'); await foto(p, 'despesa');
    await p.keyboard.press('Escape');

    // celular: a lista cabe na tela e a página não ganha rolagem lateral
    const m = await (await b.newContext({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' })).newPage(); m.on('pageerror', e => erros.push(e.message));
    await entrar(m); await m.tap('[data-act=novaConta][data-v=Pagar]'); const campo = m.locator('#modal .bs:has(select[name=fornId]) .bs-in'); await campo.scrollIntoViewIfNeeded(); await campo.tap(); await campo.fill('forn');
    const cx = await m.locator('.bs-lista').boundingBox(); assert.ok(cx.x >= 0 && cx.x + cx.width <= 390 && cx.y >= 0 && cx.y + cx.height <= 780, JSON.stringify(cx)); await foto(m, 'celular');
    await m.locator('.bs-op').nth(2).tap(); assert.match(await m.inputValue('#modal .bs:has(select[name=fornId]) .bs-in'), /Fornecedor 03/);
    assert.ok(await m.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    assert.deepEqual(erros, []);
    console.log('Contas, destinação e pesquisa nos campos: ok');
  } catch (e) { console.error('erros da página:', erros); for (const c of b.contexts()) for (const pg of c.pages()) { await foto(pg, 'falha'); console.error((await pg.locator('.toast').first().innerText().catch(() => ''))); } throw e; } finally { await b.close(); await api.fechar(); }
})().catch(e => { console.error(e); process.exit(1); });
