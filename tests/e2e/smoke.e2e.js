'use strict';
// Teste de ponta a ponta no navegador (precisa do Playwright instalado). Sobe um servidor temporário com os dados de exemplo,
// entra pela tela de login, visita todas as telas e executa os fluxos principais conferindo o resultado.
//   npm run test:e2e
process.env.LOG_QUIET = '1';
const os = require('os'), path = require('path'), assert = require('node:assert/strict');
process.env.DATA_DIR = path.join(os.tmpdir(), 'imperio-e2e-' + process.pid);
const { chromium } = require('playwright');
const db = require('../../server/db');
(async () => {
  await db.open(); const auth = require('../../server/auth'); await auth.criarUsuario({ user: null }, { nome: 'Admin E2E', email: 'e2e@teste.com', senha: 'SenhaE2E12345', roleId: 'role_admin' });
  const u = await db.q.one('SELECT id FROM users'); await require('../../server/seed').carregarExemplo({ user: { id: u.id, nome: 'Admin E2E', permissoes: ['*'] } }); await db.close();
  const { iniciar } = require('../../server/index'); const srv = await iniciar({ port: 0, semBackupAutomatico: true }), URL = 'http://127.0.0.1:' + srv.port + '/';
  const b = await chromium.launch({executablePath:process.env.CHROMIUM}), erros = [];
  try {
    const p = await (await b.newContext({ viewport: { width: 1440, height: 900 }, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' })).newPage(); p.on('pageerror', e => erros.push(e.message));
    await p.goto(URL); await p.waitForSelector('#fl');
    /* tela de acesso: marca carregada, mostrar/ocultar senha, aviso de credencial errada sem travar o botão */
    assert.ok(await p.evaluate(() => [...document.images].length >= 1 && [...document.images].every(i => i.complete && i.naturalWidth > 0) && !!document.querySelector('#scene svg')), 'logo e cena animada da tela de login carregadas');
    await p.fill('input[name=email]', 'e2e@teste.com'); await p.fill('input[name=senha]', 'errada12345');
    assert.equal(await p.getAttribute('input[name=senha]', 'type'), 'password'); await p.click('.pw-t'); assert.equal(await p.getAttribute('input[name=senha]', 'type'), 'text'); await p.click('.pw-t');
    await p.click('#fl button.btn'); await p.waitForFunction(() => document.querySelector('#fe') && document.querySelector('#fe').textContent.length > 0);
    assert.ok(await p.evaluate(() => !document.querySelector('#fl button.btn').disabled && document.activeElement.name === 'senha'), 'credencial errada: botão destravado e foco na senha');
    await p.fill('input[name=senha]', 'SenhaE2E12345'); await p.click('#fl button.btn'); await p.waitForSelector('.mod-tile');
    const ir = async h => { await p.evaluate(h => { location.hash = '#/' + h; }, h); await p.waitForTimeout(700); };
    for (const h of ['modulos', 'dashboard', 'obras', 'empreendimentos', 'vendas', 'estoque', 'compras', 'orcamentos', 'contratos', 'contas', 'financeiro', 'fiscal', 'folha', 'funcionarios', 'fornecedores', 'tarefas', 'diario', 'documentos', 'admin']) { await ir(h); assert.ok((await p.locator('#view').innerText()).length > 40, 'tela vazia: ' + h); }
    /* andamento fica dentro de Obras: o link antigo leva para Obras e a linha da tabela abre a obra */
    await ir('andamento'); assert.ok(/^#\/obras/.test(await p.evaluate(() => location.hash)), 'link antigo do andamento vai para Obras');
    assert.ok(!(await p.locator('.mod-tile[href="#/andamento"]').count()), 'Andamento não está mais no menu');
    await p.locator('.ob-tr').first().click(); await p.waitForTimeout(700);
    assert.ok(/\?id=/.test(await p.evaluate(() => location.hash)) && await p.locator('.an-head').count() && await p.locator('[data-act=tab][data-k=and]').count() >= 5, 'clicar na obra abre o andamento dela');
    await p.click('[data-act=tab][data-v="Equipe e tarefas"]'); await p.waitForTimeout(300); assert.match(await p.locator('#view').innerText(), /Equipe alocada/);
    await p.click('[data-act=obVoltar]'); await p.waitForTimeout(500); assert.ok(await p.locator('.ob-t').count(), 'voltar mostra a tabela de obras');
    await ir('obras'); await p.click('[data-act=new][data-k=obras]'); assert.ok(await p.locator('#frm input[name=nome]').evaluate(el => el === document.activeElement));
    for (const [width,height] of [[1088,795],[360,740]]) {
      await p.setViewportSize({width,height});
      const checks = p.locator('#frm label.chk');
      assert.equal(await checks.count(),3);
      if(width===1088) assert.ok(await p.locator("#modal .mb").evaluate(el=>el.scrollHeight<=el.clientHeight), "todas as opções visíveis no desktop");
      await p.check("#abrirPlanta"); await p.uncheck("#abrirPlanta");
      assert.ok(await checks.evaluateAll(labels => labels.every(el => el.clientWidth > 180 && el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight)));
      assert.ok(await p.locator('.mbox').evaluate(el=>el.scrollWidth<=el.clientWidth && el.getBoundingClientRect().bottom<=innerHeight));
      if(process.env.SHOTS) await p.screenshot({path:process.env.SHOTS+'/cadastro-'+width+'.png'});
    }
    await p.setViewportSize({width:1440,height:900});
    await p.fill('input[name=nome]', 'Obra E2E'); await p.fill('input[name=inicio]', '2026-12-01'); await p.fill('input[name=previsao]', '2026-01-01'); await p.click('#frmOk'); await p.waitForTimeout(500);
    assert.ok((await p.locator('[data-err=previsao]').innerText()).length > 5, 'erro inline de data'); await p.keyboard.press('Escape');
    await ir('estoque'); await p.click('[data-act=mov][data-v=Entrada] >> nth=0'); await p.fill('input[name=qtd]', '5'); await p.fill('input[name=precoUnit]', ''); await p.click('#frmOk'); await p.waitForTimeout(400);
    assert.ok((await p.locator('[data-err=precoUnit]').innerText()).length > 5, 'entrada exige preço'); await p.keyboard.press('Escape');
    await ir('contas'); await p.locator('[data-act=cBaixa]').first().click(); await p.click('#frmOk'); await p.waitForTimeout(700); assert.match(await p.locator('#toast').innerText(), /Baixa registrada/);
    for (const width of [1440,390,320]) {
      await p.setViewportSize({width,height:800});
      await p.click('#modulesLink');
      await p.waitForSelector('#modulesLink[aria-current=page]');
      assert.equal(await p.locator('#side,#btnMenu,#scrim,#btnPin').count(),0);
      assert.ok(await p.locator('#btnUser').isVisible());
      assert.ok(await p.evaluate(()=>document.querySelector('.top').scrollWidth<=innerWidth));
      if(process.env.SHOTS) { await p.waitForTimeout(900); await p.screenshot({path:process.env.SHOTS+'/modulos-'+width+'.png'}); }
      await p.click('.mod-tile[href="#/estoque"]');
      await p.waitForSelector('#view[data-page=estoque]');
      assert.ok(await p.locator('#q').isVisible());
      assert.ok(await p.evaluate(()=>document.querySelector('.top').scrollWidth<=innerWidth));
    }
    /* Aparência: só visual — ícones em linha, sem ícones (botões do topo não somem), cantos e letra, e a escolha persiste */
    await p.setViewportSize({ width: 1280, height: 800 }); await ir('modulos');
    await p.click('#btnAparencia'); await p.click('[data-ap=icones][data-v=linha]'); await p.click('[data-ap=cantos][data-v=quadrado]'); await p.click('[data-ap=peso][data-v=fina]');
    assert.ok(await p.evaluate(() => { const s = document.querySelector('.mod-ic .emj svg'); return !!s && getComputedStyle(s).display !== 'none'; }), 'ícones em linha aparecem nos módulos');
    assert.equal(await p.evaluate(() => getComputedStyle(document.querySelector('.mod-tile')).borderTopLeftRadius), '0px', 'cantos quadrados');
    await p.click('[data-ap=icones][data-v=nenhum]'); await p.keyboard.press('Escape');
    assert.ok(await p.evaluate(() => ['btnBell', 'btnTheme'].every(id => { const s = document.querySelector('#' + id + ' .emj svg'); return s && getComputedStyle(s).display !== 'none'; })), 'sem ícones: botões do topo continuam com ícone');
    await p.reload(); await p.waitForSelector('.mod-tile');
    assert.deepEqual(await p.evaluate(() => [document.documentElement.dataset.icones, document.documentElement.dataset.cantos, document.documentElement.dataset.peso]), ['nenhum', 'quadrado', 'fina'], 'aparência persiste');
    await ir('orcamentos');
    await p.click('[data-act=orcNovo]');
    for (const tipo of ['Mat', 'Forn']) {
      if (tipo === 'Forn') await p.click('.oc-passo[data-id="2"]');
      await p.click('.oc-abrir');
      const opcoes = p.locator('#ocRes' + tipo + ' button');
      await opcoes.first().waitFor({timeout:4000});
      const id = await opcoes.first().getAttribute('data-id');
      await p.fill('#ocBusca' + tipo, 'xyz_inexistente');
      assert.equal(await opcoes.count(), 0);
      await p.fill('#ocBusca' + tipo, '');
      await opcoes.first().click();
      assert.ok(await p.locator('.oc-menu').isHidden());
      await p.click('.oc-abrir');
      assert.equal(await opcoes.evaluateAll(bs => bs.map(b => b.dataset.id)).then(ids => ids.includes(id)), false);
      await p.keyboard.press('Escape');
      assert.ok(await p.locator('.oc-menu').isHidden());
    }
    assert.equal(erros.length, 0, 'erros de JS: ' + erros.join(' | ')); console.log('E2E ok: 19 telas, validação inline, estoque, baixa de conta e navegação por Módulos e aparência.');
  } finally { await b.close(); await srv.close(); require('fs').rmSync(process.env.DATA_DIR, { recursive: true, force: true }); }
})().catch(e => { console.error('E2E falhou:', e.message); process.exit(1); });
