// Modelo padrão de obra: abre pela aba Passos de uma obra vazia, edita (renomeia, tira, acrescenta passo com material),
// salva e aplica; confere os passos criados e a janela no celular.
const { subir } = require('../helpers'),
  { chromium } = require('playwright'),
  assert = require('node:assert/strict');
(async () => {
  const api = await subir();
  let browser;
  try {
    const { ok, admin } = api;
    const emp = (await ok(admin.post('/api/empreendimentos', { nome: 'Residencial Teste', unidadesPrevistas: 4, vgv: 1000000 }))).id;
    await ok(admin.post('/api/materiais', { nome: 'Cimento CP-II', unidade: 'saco', minimo: 10 }));
    const obra = (await ok(admin.post('/api/obras', { nome: 'Obra Vazia', empId: emp, orcamento: 50000, inicio: '2027-02-01', previsao: '2027-05-11' }))).id;
    browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
    const p = await browser.newPage({ viewport: { width: 1366, height: 900 } });
    const errors = [];
    p.on('pageerror', (e) => { errors.push(e.message); console.log(e.message); });
    p.setDefaultTimeout(10000);
    await p.goto(api.base + '/#/obras?id=' + obra);
    await p.fill('[name=email]', 'admin@teste.com');
    await p.fill('[name=senha]', 'SenhaForte123');
    await p.click('#fl button.btn');
    await p.getByText('Nenhum passo nesta obra.').waitFor();
    await p.click('.card.empty [data-act=pModelo]');
    await p.getByRole('heading', { name: 'Modelo padrão de obra' }).waitFor();
    const linhas = p.locator('#moLista .mo-row');
    assert.equal(await linhas.count(), 13, 'começa pelo modelo original');
    assert.match(await p.locator('#moResumo').innerText(), /modelo original/);
    // renomeia o primeiro, muda os dias, tira o último e acrescenta um com material
    await linhas.nth(0).locator('[data-k=nome]').fill('Canteiro e ligações');
    await linhas.nth(0).locator('[data-k=dias]').fill('10');
    await linhas.nth(12).locator('[data-mo=del]').click();
    assert.equal(await linhas.count(), 12);
    await p.click('[data-mo=add]');
    const nova = linhas.nth(12);
    await nova.locator('[data-k=nome]').fill('Calçada');
    await nova.locator('summary').click();
    await nova.locator('[data-k=extra]').fill('1.500,00');
    await nova.locator('[data-mo=addMat]').click();
    await linhas.nth(12).locator('[data-m=qtd]').fill('12');
    await linhas.nth(12).locator('[data-mo=up]').click();
    assert.equal(await linhas.nth(11).locator('[data-k=nome]').inputValue(), 'Calçada', 'subiu uma posição');
    // erro aparece na linha certa
    await linhas.nth(1).locator('[data-k=nome]').fill('');
    await p.click('#moSalvar');
    await p.locator('#moLista [data-e="1.nome"]', { hasText: 'Dê um nome' }).waitFor();
    await linhas.nth(1).locator('[data-k=nome]').fill('Fundação');
    if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/modelo-obra.png' });
    await p.click('#moSalvar');
    await p.locator('#toast', { hasText: 'Modelo padrão de obra salvo' }).waitFor();
    // aplica na obra
    await p.click('[data-act=pTpl]');
    await p.locator('.st-name', { hasText: 'Canteiro e ligações' }).waitFor();
    const nomes = await p.locator('.st-name').allInnerTexts();
    assert.equal(nomes.length, 13); assert.equal(nomes[1], 'Fundação'); assert.equal(nomes[11], 'Calçada');
    const ps = (await ok(admin.get('/api/dataset'))).obras.find(o => o.id === obra).passos;
    assert.equal(ps[11].extra, 1500); assert.equal(ps[11].mats[0].qtd, 12); assert.equal(ps[0].ini, '2027-02-01'); assert.equal(ps[12].fim, '2027-05-11');
    // reabre pela barra da aba: mostra o modelo salvo e permite copiar os passos desta obra
    await p.click('.acts [data-act=pModelo]');
    await p.getByRole('heading', { name: 'Modelo padrão de obra' }).waitFor();
    assert.doesNotMatch(await p.locator('#moResumo').innerText(), /modelo original/);
    assert.equal(await p.locator('[data-mo=copiar]').count(), 1);
    await p.setViewportSize({ width: 390, height: 820 });
    const sobra = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    assert.ok(sobra <= 1, 'sem rolagem lateral no celular: ' + sobra);
    if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/modelo-obra-celular.png' });
    await p.keyboard.press('Escape');
    assert.deepEqual(errors, []);
    console.log('Modelo de obra OK');
  } finally {
    if (browser) await browser.close();
    await api.fechar();
  }
})().catch((e) => { console.error(e); process.exit(1); });
