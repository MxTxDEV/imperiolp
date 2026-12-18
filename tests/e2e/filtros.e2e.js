// Filtros das listas (Imóveis próprios): busca digitada na lista sem perder o foco, sem acento, várias escolhas,
// cidade com sugestão e "contém", faixa de valor, "+ Filtro", Limpar filtros e celular sem rolagem lateral.
const { subir } = require('../helpers'),
  { chromium } = require('playwright'),
  assert = require('node:assert/strict');
(async () => {
  const api = await subir();
  let browser;
  try {
    const imv = d => api.ok(api.admin.post('/api/imoveis', { tipo: 'Terreno', status: 'Disponível', ...d }));
    await imv({ nome: 'Lote São José', cidade: 'Florianópolis', bairro: 'Córrego Grande', valorAquisicao: 150000 });
    await imv({ nome: 'Casa da Praia', tipo: 'Casa', status: 'Alugado', cidade: 'Garopaba', valorAquisicao: 480000 });
    await imv({ nome: 'Galpão Industrial', tipo: 'Galpão', status: 'Em uso', cidade: 'Florianópolis', valorAquisicao: 900000 });
    browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
    const p = await browser.newPage({ viewport: { width: 1366, height: 850 } });
    const errors = [];
    p.on('pageerror', (e) => { errors.push(e.message); console.log(e.message); });
    p.setDefaultTimeout(10000);
    await p.goto(api.base + '/#/imoveis');
    await p.fill('[name=email]', 'admin@teste.com');
    await p.fill('[name=senha]', 'SenhaForte123');
    await p.click('#fl button.btn');
    await p.getByRole('heading', { name: 'Imóveis próprios' }).waitFor();
    const total = () => p.locator('.fb-total').innerText();
    const linhas = () => p.locator('#view tbody tr').count();
    await p.locator('.fb-total', { hasText: '3 registros' }).waitFor();
    assert.equal(await p.locator('.top .search').isVisible(), false, 'uma busca só: a da lista');

    // busca digitada: sem acento, continua com o foco e o cursor no fim
    const q = p.locator('.fb-q');
    await q.click(); await q.pressSequentially('sao jo', { delay: 60 });
    await p.locator('.fb-total', { hasText: '1 registro para a busca' }).waitFor();
    assert.equal(await p.evaluate(() => document.activeElement?.classList.contains('fb-q')), true, 'foco continua na busca');
    await q.pressSequentially('se', { delay: 40 });
    await p.waitForTimeout(500);
    assert.equal(await q.inputValue(), 'sao jose');
    assert.match(await p.locator('#view tbody').innerText(), /Lote São José/);
    await q.fill('');
    await p.locator('.fb-total', { hasText: '3 registros' }).waitFor();

    // várias escolhas no Tipo, com a caixa de procurar
    await p.click('[data-fb="abrir:tipo"]');
    await p.fill('.fb-pop .fb-pop-q', 'galp');
    await p.locator('.fb-pop .fb-op', { hasText: 'Galpão' }).click();
    await p.fill('.fb-pop .fb-pop-q', '');
    await p.locator('.fb-pop .fb-op', { hasText: 'Casa' }).first().click();
    await p.click('.fb-pop [data-fbp=aplicar]');
    await p.locator('.fb-total', { hasText: '2 registros' }).waitFor();
    assert.match(await p.locator('[data-fb="abrir:tipo"]').innerText(), /Tipo:\s*Galpão \+1/);

    // cidade: sugestão com contagem e "contém"
    await p.click('[data-fb="abrir:cidade"]');
    await p.locator('.fb-pop .fb-op', { hasText: 'Florianópolis' }).waitFor();
    assert.match(await p.locator('.fb-pop .fb-op', { hasText: 'Florianópolis' }).innerText(), /2/);
    await p.fill('.fb-pop .fb-pop-q', 'garo');
    await p.locator('.fb-pop .fb-contem:not([hidden])').waitFor();
    await p.keyboard.press('Enter');
    await p.locator('.fb-total', { hasText: '1 registro' }).waitFor();
    assert.match(await p.locator('#view tbody').innerText(), /Casa da Praia/);
    assert.match(await p.locator('[data-fb="abrir:cidade"]').innerText(), /contém “garo”/);

    // Limpar filtros volta tudo
    await p.click('[data-fb=limpar]');
    await p.locator('.fb-total', { hasText: '3 registros' }).waitFor();

    // faixa de valor
    await p.click('[data-fb="abrir:valorTotal"]');
    await p.fill('.fb-pop [data-min]', '400000');
    await p.click('.fb-pop [data-fbp=aplicar]');
    await p.locator('.fb-total', { hasText: '2 registros' }).waitFor();
    assert.match(await p.locator('[data-fb="abrir:valorTotal"]').innerText(), /≥ R\$/);

    // + Filtro: escolhe Bairro, que abre direto
    await p.click('[data-fb=mais]');
    await p.fill('.fb-pop .fb-pop-q', 'bair');
    await p.click('.fb-pop [data-k=bairro]');
    await p.locator('.fb-pop .fb-op', { hasText: 'Córrego Grande' }).click();
    await p.click('.fb-pop [data-fbp=aplicar]');
    await p.getByText('Nada encontrado com essa busca e esses filtros.').waitFor();
    assert.equal(await linhas(), 0);
    await p.locator('.card.empty [data-fb=limpar]').click();
    await p.locator('.fb-total', { hasText: '3 registros' }).waitFor();
    assert.equal(await linhas(), 3);
    if (process.env.SHOTS) {
      await p.click('[data-fb="abrir:status"]'); await p.waitForTimeout(300);
      await p.screenshot({ path: process.env.SHOTS + '/filtros-desktop.png' });
      await p.keyboard.press('Escape');
    }

    // celular: janelinha vira gaveta e nada estoura a largura
    await p.setViewportSize({ width: 390, height: 800 });
    await p.click('[data-fb="abrir:status"]');
    await p.locator('.fb-pop.fb-pop-sheet').waitFor();
    const sobra = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    assert.ok(sobra <= 1, 'sem rolagem lateral no celular: ' + sobra);
    if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/filtros-celular.png' });
    await p.keyboard.press('Escape');
    assert.equal(await p.locator('.fb-pop').count(), 0);
    assert.match(await total(), /3 registros/);
    assert.deepEqual(errors, []);
    console.log('filtros e2e ok');
  } finally {
    if (browser) await browser.close();
    await api.fechar();
  }
})().catch((e) => { console.error(e); process.exit(1); });
