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
      console.log(e.message);
      errors.push(e.message);
    });
    p.on('response', (r) => {
      if (r.status() >= 400) console.log(r.url(), r.status());
    });
    p.setDefaultTimeout(10000);
    await p.goto(api.base + '/#/modulos');
    await p.fill('[name=email]', 'admin@teste.com');
    await p.fill('[name=senha]', 'SenhaForte123');
    await p.click('#fl button.btn');
    const grupo = p.locator('.mod-grp').filter({ has: p.getByRole('heading', { name: 'Cadastros', exact: true }) });
    await grupo.waitFor();
    if (process.env.SHOTS) await grupo.screenshot({ path: process.env.SHOTS + '/cadastros.png' });
    for (const [rota, botao] of Object.entries({
      socios: '[data-ls="novo:socios"]',
      clientes: '[data-ls="novo:clientes"]',
      unidades: '[data-ls="novo:unidades"]',
      materiais: '[data-ls="novo:materiais"]',
      categoriasFin: '[data-ls="novo:categoriasFin"]',
      bancos: '[data-ls="novo:bancos"]',
      usuarios: '[data-act=uNovo]',
      perfis: '[data-act=pfNovo]',
      'operacoes-fiscais': '[data-act=fxOpNova]',
      'situacoes-imoveis': '[data-act=novaSituacao]',
      'tipos-imoveis': '[data-act=novoTipoImovel]',
    })) {
      await grupo.locator('a[href="#/' + rota + '"]').click();
      await p.locator(botao).first().click();
      await p.waitForSelector('#modal input');
      if (rota === 'tipos-imoveis') break;
      await p.keyboard.press('Escape');
      await p.click('#modulesLink');
    }
    await p.fill('#frm [name=nome]', 'Lote de esquina');
    await p.click('#frmOk');
    const linha = (nome) => p.locator('tr').filter({ hasText: nome });
    await linha('Lote de esquina').getByText('Renomear').click();
    await p.fill('#frm [name=nome]', 'Lote especial');
    await p.click('#frmOk');
    await linha('Lote especial').waitFor();
    await p.setViewportSize({ width: 390, height: 810 });
    if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/tipos.png' });
    await linha('Lote especial').getByText('Excluir').click();
    await p.click('#cfYes');
    await linha('Lote especial').waitFor({ state: 'detached' });
    await p.click('#modulesLink');
    await grupo.locator('a[href="#/situacoes-imoveis"]').click();
    await p.click('[data-act=novaSituacao]');
    await p.fill('#frm [name=nome]', 'Em vistoria');
    await p.click('#frmOk');
    await linha('Em vistoria').getByText('Renomear').click();
    await p.fill('#frm [name=nome]', 'Vistoriado');
    await p.click('#frmOk');
    await linha('Vistoriado').waitFor();
    await linha('Disponível').getByText('Excluir').click();
    await p.selectOption('[name=substituta]', 'Vistoriado');
    await p.click('#frmOk');
    await linha('Disponível').waitFor({ state: 'detached' });
    await p.click('#view a[href="#/imoveis"]');
    await p.click('[data-fb="abrir:status"]');
    await p.locator('.fb-pop .fb-op', { hasText: 'Vistoriado' }).waitFor();
    await p.keyboard.press('Escape');
    await p.click('[data-ls="novo:imoveis"]');
    assert.equal(await p.inputValue('#frm [name=status]'), 'Vistoriado');
    assert.deepEqual(errors, []);
    console.log('Cadastros OK');
  } finally {
    await browser?.close();
    await api.fechar();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
