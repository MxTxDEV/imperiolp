const {test}=require('node:test'),assert=require('node:assert/strict');
const G=require('../public/js/planta/motor'),{polygon,wall,demo}=require('./planta-fixture');
const {subir,massa}=require('./helpers');
const rect=()=>polygon(G.rect([0,0],[4,3]));
for(const [name,pts,area] of [
 ['4 × 3',G.rect([0,0],[4,3]),12],['quadrada',G.rect([0,0],[4,4]),16],
 ['L',[[0,0],[5,0],[5,2],[2,2],[2,4],[0,4]],14],
 ['U',[[0,0],[6,0],[6,5],[4,5],[4,2],[2,2],[2,5],[0,5]],24],
 ['recuo',[[0,0],[6,0],[6,4],[4,4],[4,3],[3,3],[3,4],[0,4]],23],
 ['diagonal',[[0,0],[4,0],[4,3]],6]
])test(name,()=>{
 const m=G.model(polygon(pts));assert.equal(G.area(pts),area);assert.equal(m.rooms.length,1);
 assert.ok(m.rooms[0].area<area&&m.rooms[0].area>area*.85);assert.ok(m.pieces.some(e=>e.path))
});
test('cômodos e interseções',()=>{
 const p=rect();assert.ok(Math.abs(G.model(p).rooms[0].area-3.9*2.9)<1e-6);
 p.walls.push(wall([2,0],[2,3],true),wall([0,1],[4,1],true),wall([0,0],[2,0]));
 G.split(p);assert.equal(p.walls.length,12);assert.equal(G.model(p).rooms.length,4);
 assert.equal(G.model(demo()).rooms.length,5)
});
test('área dos fragmentos, vãos e progresso',()=>{
 const p=rect(),w=p.walls[0];
 p.gaps.push({id:'porta',wall:w.id,d:.1,h:2,width:.8,sill:0,kind:'Porta'});
 const m=G.model(p),plates=m.pieces.filter(e=>e.panel);
 assert.ok(Math.abs(plates.flatMap(e=>e.parts).reduce((v,[x,y,X,Y])=>v+(X-x)*(Y-y),0)-(42-1.6))<1e-6);
 const {result}=G.progress(p,m,[{k:'placas',f:.35}],[],'Andamento real',null);
 assert.equal(plates.filter(e=>result.get(e.id)).length,Math.round(.35*plates.length));
 p.gaps.push({...p.gaps[0],id:'janela',kind:'Janela'});assert.throws(()=>G.model(p),/sobreposta/)
});
test('revisões, permissões, execução protegida e obra antiga',async t=>{
 const api=await subir();t.after(api.fechar);
 const {admin,ok}=api,{obra}=await massa(api),url='/api/plantas/'+obra,p=demo();
 assert.equal((await ok(admin.get(url))).p,null);
 const limited=await api.usuario('restrito',['painel:ver']);
 assert.equal((await limited.get(url)).status,403);
 const viewer=await api.usuario('leitura',['obras:ver']);
 assert.equal((await viewer.put(url,{p,rev:0,seq:0})).status,403);
 p.settings.manual=true;
 await ok(admin.put(url,{p,rev:0,seq:0}));assert.deepEqual((await ok(admin.get(url))).p,p);
 assert.equal((await admin.put(url,{p,rev:0,seq:0})).status,409);
 const piece=G.model(p).pieces.find(e=>e.panel);
 await ok(admin.post(url+'/execucoes',{rev:1,seq:0,ids:[piece.id],feito:true}));
 piece.wall.h=3.5;
 assert.equal((await admin.put(url,{p,rev:1,seq:1})).status,409);
 await ok(admin.put(url,{p,rev:1,seq:1,confirmar:true}));
 assert.equal((await ok(admin.get(url))).events[0].valido,false);
 assert.equal((await ok(admin.get(url+'/versoes'))).length,2);
 assert.equal((await ok(admin.get(url+'/versoes/1'))).walls[0].h,3)
});
