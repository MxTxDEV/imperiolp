const {chromium}=require('playwright'),{subir,massa}=require('../helpers'),{demo}=require('../planta-fixture'),assert=require('node:assert/strict');
(async()=>{
 const api=await subir(),{obra}=await massa(api),url='/api/plantas/'+obra;
 let browser;
 try{
  browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--enable-unsafe-swiftshader']});
  const page=await browser.newPage({viewport:{width:1440,height:900}}),errors=[];
  page.setDefaultTimeout(8000);
  page.on('response',async r=>{if(r.status()>=400)console.error(r.url(),await r.text(),r.request().postData()?.slice(0,1200))});
  page.on('pageerror',e=>{errors.push(e.message);console.error(e)});
  page.on('console',e=>{if(e.type()==='error')console.error(e.text())});
  await page.goto(api.base+'/#/obras?id='+obra);
  await page.fill('input[name=email]','admin@teste.com');await page.fill('input[name=senha]','SenhaForte123');await page.click('#fl button.btn');
  const click=k=>page.click('[data-c="'+k+'"]'),tool=k=>page.click('[data-tool="'+k+'"]');
  const fill=async(k,v)=>{const el=page.locator('[data-key="'+k+'"]').first();await el.fill(String(v));await el.press('Tab')};
  await page.click('[data-planta]');await tool('Parede');await fill('h',3);await fill('t',.1);
  const {x,y,width,height}=await page.locator('.pl-map').boundingBox(),a=x+width/2-210,b=y+height/2-150;
  await page.mouse.click(a,b);
  for(const [dx,dy,n] of [[400,0,4],[400,300,3],[0,300,4],[0,0,3]]){
   await page.mouse.move(a+dx,b+dy);await page.keyboard.type(String(n));await page.keyboard.press('Enter')
  }
  await click('save');await page.waitForFunction(()=>document.querySelector('[data-save]').textContent.includes('Salvo'));
  const read=async()=>api.ok(api.admin.get(url));
  const state=await read();assert.equal(state.p.walls.length,4);
  await click('close');const p=demo();await api.ok(api.admin.put(url,{rev:state.rev,seq:0,p}));
  await page.reload();await page.waitForSelector('[data-maquete] canvas');await page.click('[data-planta]');
  await click('Dividida');await page.waitForSelector('.pl-view canvas');await page.waitForTimeout(1200);
  const shot=async name=>{if(process.env.SHOTS)await page.screenshot({path:process.env.SHOTS+'/'+name+'.png'})};
  await shot('demo');await click('Execução');await page.check('[data-key=hideRoof]');await page.waitForTimeout(600);await shot('interno');
  await click('3D');await click('top');await page.waitForTimeout(600);await shot('top');
  await click('2D');await tool('Selecionar');await page.locator('.pl-map line[data-id]').first().click({force:true});
  await click('Medições');await shot('totais');assert.deepEqual(errors,[]);
  console.log('Editor e maquete OK')
 }finally{await browser?.close();await api.fechar()}
})().catch(e=>{console.error(e);process.exitCode=1})
