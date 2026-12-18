'use strict';
const { chromium } = require('playwright');
const { subir, U } = require('../helpers');
const assert = require('node:assert/strict');
(async () => {
  if (!process.argv[2]) throw Error('Informe o caminho da planilha de formas de pagamento.');
  const api = await subir();
  let browser;
  try {
    const { admin,ok } = api;
    await ok(admin.post('/api/contas',{ tipo:'Pagar',descricao:'Teste de baixa',catId:'cat_outrasdsp',valor:100,vencimento:U.hoje() }));
    browser = await chromium.launch({ executablePath:process.env.CHROMIUM });
    const page = await browser.newPage();
    page.setDefaultTimeout(9000);
    page.on('pageerror',console.error);
    page.on('response',r=>{if (r.status()>=400) console.error(r.status(),r.url());});
    await page.goto(api.base+'/#/bancos');
    await page.fill('input[name=email]','admin@teste.com');
    await page.fill('input[name=senha]','SenhaForte123');
    await page.click('#fl button.btn');
    await page.goto(api.base+'/#/bancos');
    for (const n of [1,2]) {
      if (n===2) await page.goto(api.base+'/#/formas');
      await page.click('#formasBanco');
      await page.setInputFiles('#arquivoFormas',process.argv[2]);
      await page.waitForSelector('#importarFormas',{state:'visible'}).catch(async e=>{console.log(await page.innerText('#previaFormas'));throw e;});
      await page.uncheck('#unificarGrafias');
      assert.match(await page.innerText('#resumoFormas'),/7 contas/);
      await page.check('#unificarGrafias');
      assert.match(await page.innerText('#resumoFormas'),/6 contas/);
      const resultado = page.waitForResponse(r=>r.url().endsWith('/api/financeiro/formas'));
      await page.click('#importarFormas');
      const r = await (await resultado).json();
      assert.deepEqual(r,n===1 ? {contas:6,novas:15} : {contas:0,novas:0});
      await page.waitForSelector('#arquivoFormas',{state:'detached'});
    }
    const { formasPagamento:formas,bancos } = await ok(admin.get('/api/dataset'));
    assert.equal(formas.length,15);
    assert.equal(formas.filter(f=>!f.bancoId).length,6);
    assert.equal(bancos.length,7);
    assert.equal(formas[2].bancoId,formas[7].bancoId);
    await page.goto(api.base+'/#/contas');
    await page.click('[data-act=cBaixa]');
    const forma = page.locator('#frm select[name=forma]'), banco = page.locator('#frm select[name=bancoId]');
    for (const f of formas) {
      await forma.selectOption(f.nome);
      assert.equal(await banco.inputValue(),f.bancoId||'');
      assert.equal(await banco.isDisabled(),!!f.bancoId);
    }
    await forma.selectOption(formas[0].nome);
    await page.click('#frmOk');
    await page.waitForSelector('#frmOk',{state:'detached'});
    const { q } = require('../../server/db');
    assert.deepEqual(await q.one('SELECT forma,bancoId FROM liquidacoes'),{forma:formas[0].nome,bancoId:formas[0].bancoId});
    await page.click('[data-act=novaConta]');
    await page.check('#jaP');
    await forma.selectOption(formas[4].nome);
    assert.equal(await banco.inputValue(),'');
    assert.ok(await banco.isEnabled());
    console.log('Importação e baixa OK');
  } finally { await browser?.close(); await api.fechar(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
