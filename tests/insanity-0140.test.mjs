import {test,beforeEach} from 'node:test';
import assert from 'node:assert/strict';
const callbacks=new Map(),docs=new Map(),rollQueue=[];
globalThis.Hooks={once:(k,f)=>{callbacks.set(k,[...(callbacks.get(k)||[]),f]);},on:(k,f)=>{callbacks.set(k,[...(callbacks.get(k)||[]),f]);},off(){}};
globalThis.CONFIG={statusEffects:[]};
const gm={id:'gm',isGM:true,active:true},player={id:'pl',isGM:false};
globalThis.game={user:gm,users:{activeGM:gm,filter:()=>[gm],get:()=>gm},settings:{register(){},get:()=>true},socket:{emit(){},on(){}},combat:null,time:{worldTime:1000}};
globalThis.canvas={ready:false};
globalThis.ui={notifications:{warn(){},info(){}}};
globalThis.foundry={utils:{escapeHTML:s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;'),getProperty:(o,p)=>p.split('.').reduce((v,k)=>v?.[k],o)}};
globalThis.fromUuid=async uuid=>docs.get(uuid);
globalThis.ChatMessage={getSpeaker:({actor})=>({actor:actor?.id}),async create(data){return data;}};
globalThis.Roll=class{
 constructor(formula){this.formula=formula;}
 async evaluate(){const entry=rollQueue.shift();if(entry===undefined)throw new Error('Unexpected roll '+this.formula);this.total=entry;this.dice=[{results:[{result:entry}]}];return this;}
};
function patch(obj,change){for(const [key,value] of Object.entries(change)){const path=key.split('.'),last=path.pop();let node=obj;for(const k of path)node=node[k]??={};node[last]=structuredClone(value);}}
function makeActor(id='hero'){
 const a={id,uuid:'Actor.'+id,documentName:'Actor',type:'acolyte',name:id,items:[],flags:{koronus:{}},effects:[],
  system:{insanity:0,corruption:0,experience:{total:1000,used:0},characteristics:Object.fromEntries(['strength','toughness','agility','weaponSkill','ballisticSkill','willpower','intelligence','perception','fellowship'].map(k=>[k,{base:40,advance:0,modifier:0}])),wounds:{value:10,max:10},fatigue:{value:0},skills:{}},
  get statuses(){return new Set();},getFlag(ns,k){return this.flags[ns]?.[k];},async setFlag(ns,k,v){this.flags[ns]??={};this.flags[ns][k]=structuredClone(v);},async update(v){patch(this,v);},testUserPermission(){return true;}};
 docs.set(a.uuid,a);return a;
}
const catalog=await import('../insanity/catalog.mjs');
const runtime=await import('../insanity/runtime.mjs');
const effects=await import('../insanity/effects.mjs');
const points=await import('../insanity/points.mjs');
const ui_=await import('../insanity/ui.mjs');
for(const cb of callbacks.get('init')||[])cb();for(const cb of callbacks.get('ready')||[])cb();
let hero;
beforeEach(()=>{docs.clear();rollQueue.length=0;game.user=gm;game.combat=null;game.time.worldTime=1000;hero=makeActor();});

test('table 10-5: degrees and trauma-test modifiers follow the book',()=>{
 const rows=[[0,'Нормальный',0],[9,'Нормальный',0],[10,'Беспокойный',10],[39,'Беспокойный',10],[40,'Ненормальный',0],[59,'Ненормальный',0],[60,'Помешанный',-10],[79,'Помешанный',-10],[80,'Душевнобольной',-20],[99,'Душевнобольной',-20]];
 for(const [n,name,mod] of rows){const band=catalog.insanityBand(n);assert.equal(band.name,name,String(n));assert.equal(band.modifier,mod,String(n));}
 assert.equal(catalog.insanityBand(100).name,'Сумасшедший');assert.equal(catalog.insanityBand(100).removed,true);
 assert.equal(catalog.nextThreshold(0),10);assert.equal(catalog.nextThreshold(39),40);assert.equal(catalog.nextThreshold(95),100);assert.equal(catalog.nextThreshold(100),null);
});
test('table 10-6: roll ranges pick the right psychic trauma',()=>{
 const pick=n=>catalog.traumaRow(n).id;
 assert.equal(pick(1),'withdrawn');assert.equal(pick(40),'withdrawn');assert.equal(pick(41),'ritual');assert.equal(pick(70),'ritual');assert.equal(pick(71),'nervous');assert.equal(pick(100),'nervous');
 assert.equal(pick(101),'phobia');assert.equal(pick(120),'phobia');assert.equal(pick(121),'jumpy');assert.equal(pick(130),'jumpy');assert.equal(pick(131),'dreams');assert.equal(pick(140),'dreams');
 assert.equal(pick(141),'mute');assert.equal(pick(150),'mute');assert.equal(pick(151),'drained');assert.equal(pick(160),'drained');assert.equal(pick(161),'hysteria');assert.equal(pick(170),'hysteria');assert.equal(pick(171),'apathy');assert.equal(pick(240),'apathy');
});
test('every 10 points queue a trauma test; 40/60/80 also queue a disorder; nothing repeats after a reduction',async()=>{
 await runtime.observeInsanity(hero,0,25);
 assert.deepEqual(runtime.insanityState(hero).pending.map(p=>p.id),['trauma-10','trauma-20']);
 await runtime.observeInsanity(hero,25,61);
 assert.deepEqual(runtime.insanityState(hero).pending.map(p=>p.id),['trauma-10','trauma-20','trauma-30','trauma-40','disorder-40','trauma-50','trauma-60','disorder-60']);
 await runtime.observeInsanity(hero,61,20);await runtime.observeInsanity(hero,20,61);
 assert.equal(runtime.insanityState(hero).pending.length,8);
 assert.equal(runtime.insanityPendingCount(hero),8);
});
test('changes that come from origin or mutations only move the watermark, without tests',async()=>{
 await runtime.observeInsanity(hero,0,35,{silent:true});
 const state=runtime.insanityState(hero);assert.deepEqual(state.pending,[]);assert.equal(state.highest,35);
 await runtime.observeInsanity(hero,35,45);assert.deepEqual(runtime.insanityState(hero).pending.map(p=>p.id),['trauma-40','disorder-40']);
});
test('a successful trauma test leaves no trauma; modifier comes from the degree reached',async()=>{
 hero.system.insanity=15;await runtime.observeInsanity(hero,0,15);
 rollQueue.push(50);
 const log=await runtime.insanityCheck(hero,{id:'trauma-10'},'e1');
 assert.ok(log.lines[0].includes('50/50'),log.lines[0]);
 assert.ok(log.lines[0].includes('успех'));
 const state=runtime.insanityState(hero);assert.equal(state.traumas.length,0);assert.equal(state.pending.length,0);assert.equal(state.history[0].success,true);
 await assert.rejects(()=>runtime.insanityCheck(hero,{id:'trauma-10'},'again'),/уже проведён/);
});
test('a failed test rolls table 10-6 with +10 per degree and waits for the end of the scene',async()=>{
 hero.system.insanity=45;await runtime.observeInsanity(hero,39,45);
 // «Ненормальный»: модификатор 0, цель 40. Бросок 71 → провал на 31 → 3 ступени; к100=20 → 50 → «Навязчивое действие»; 3к10=17 часов.
 rollQueue.push(71,20,17);
 const log=await runtime.insanityCheck(hero,{id:'trauma-40'},'e2');
 const trauma=runtime.insanityState(hero).traumas[0];
 assert.equal(trauma.total,50);assert.equal(trauma.tableId,'ritual');assert.equal(trauma.amount,17);assert.equal(trauma.unit,'hours');assert.equal(trauma.started,false);
 assert.ok(log.lines.some(line=>line.includes('20 + 30')));
 assert.deepEqual(effects.activeTraumas(hero),[]);
 assert.deepEqual(effects.insanityEffects(hero,{stat:'fel'}),[]);
 await runtime.insanityManage(hero,{operation:'startTraumas'},'e3',gm);
 const started=runtime.insanityState(hero).traumas[0];
 assert.equal(started.started,true);assert.equal(started.until,1000+17*3600);
 assert.deepEqual(effects.insanityEffects(hero,{}).map(e=>`${e.stat}:${e.value}`).sort(),['fel:-10','int:-10','per:-10']);
 game.time.worldTime=1000+17*3600;assert.deepEqual(effects.insanityEffects(hero,{}),[]);
});
test('the −10 to all characteristics is a real attribute effect; the in-combat penalty needs a started combat',async()=>{
 const state=runtime.insanityState(hero);
 state.traumas.push({id:'a',name:'Отстранённость',started:true,until:null,effects:catalog.TRAUMA_TABLE.find(r=>r.id==='drained').effects},{id:'b',name:'Обострённая реакция',started:true,until:null,effects:catalog.TRAUMA_TABLE.find(r=>r.id==='jumpy').effects});
 await hero.setFlag('koronus','insanityState',state);
 const all=effects.insanityEffects(hero,{});
 assert.equal(all.filter(e=>e.type==='attribute'&&e.value===-10).length,9);
 assert.equal(all.some(e=>e.skill==='*'),false);
 game.combat={started:true};
 assert.equal(effects.insanityEffects(hero,{}).filter(e=>e.skill==='*'&&e.value===-10).length,1);
});
test('trauma effects reach real checks through the feature model',async()=>{
 const {modifiersFor}=await import('../features/model.mjs');
 const state=runtime.insanityState(hero);
 state.traumas.push({id:'n',name:'На нервах',started:true,until:null,effects:catalog.TRAUMA_TABLE.find(r=>r.id==='nervous').effects});
 await hero.setFlag('koronus','insanityState',state);
 assert.equal(modifiersFor(hero,{stat:'per'}).value,10);
 assert.equal(modifiersFor(hero,{stat:'fel'}).value,0);
});
test('disorders: new one by grade, aggravation only from the weaker form, players choose only when the GM allows',async()=>{
 await runtime.observeInsanity(hero,0,41);
 await assert.rejects(()=>runtime.insanityManage(hero,{operation:'disorder',id:'disorder-40',type:'phobia',sub:'насекомые'},'d0',player),/определяет ведущий/);
 await assert.rejects(()=>runtime.insanityManage(hero,{operation:'disorder',id:'disorder-40',type:'flesh'},'d1',gm),/не бывает в форме/);
 await runtime.insanityManage(hero,{operation:'disorder',id:'disorder-40',type:'phobia',sub:'  насекомые <b> '},'d2',gm);
 let state=runtime.insanityState(hero);
 assert.equal(state.disorders.length,1);assert.equal(state.disorders[0].grade,'mild');assert.equal(state.disorders[0].sub,'насекомые b');
 await runtime.observeInsanity(hero,41,61);
 // Новое серьёзное «Плоть слаба!» допустимо без слабой формы, а усугубить можно только то, что уже есть.
 await assert.rejects(()=>runtime.insanityManage(hero,{operation:'disorder',id:'disorder-60',aggravate:'nope'},'d3',gm),/Выберите расстройство/);
 await runtime.insanityManage(hero,{operation:'disorder',id:'disorder-60',aggravate:state.disorders[0].id},'d4',gm);
 state=runtime.insanityState(hero);assert.equal(state.disorders[0].grade,'serious');assert.equal(state.pending.some(p=>p.kind==='disorder'),false);
 await runtime.observeInsanity(hero,61,81);
 // Острое: усугубляется только серьёзное; слабое (если бы было) — нет.
 state=runtime.insanityState(hero);
 state.disorders.push({id:'weak',type:'voices',sub:'',grade:'mild'});await hero.setFlag('koronus','insanityState',state);
 await assert.rejects(()=>runtime.insanityManage(hero,{operation:'disorder',id:'disorder-80',aggravate:'weak'},'d5',gm),/слабее на одну ступень/);
 await runtime.insanityManage(hero,{operation:'playerChoose'},'d6',gm);
 await runtime.insanityManage(hero,{operation:'disorder',id:'disorder-80',type:'flesh'},'d7',player);
 state=runtime.insanityState(hero);assert.ok(state.disorders.some(row=>row.type==='flesh'&&row.grade==='acute'));assert.equal(state.playerChoose,false);
});
test('disorder test: Willpower with +10 / 0 / −10 by grade',async()=>{
 const state=runtime.insanityState(hero);
 state.disorders.push({id:'m',type:'phobia',sub:'',grade:'mild'},{id:'s',type:'phobia',sub:'',grade:'serious'},{id:'a',type:'phobia',sub:'',grade:'acute'});
 await hero.setFlag('koronus','insanityState',state);
 for(const [id,target] of [['m',50],['s',40],['a',30]]){
  rollQueue.push(35);const log=await runtime.insanityManage(hero,{operation:'disorderTest',id},'t'+id,player);
  assert.ok(log.lines[0].includes(`35/${target}`),log.lines[0]);
 }
});
test('temporary phobia from the table lives only for its term and goes away with the trauma',async()=>{
 const state=runtime.insanityState(hero);
 state.traumas.push({id:'p',name:'Временная фобия',amount:2,unit:'days',started:false,phobia:true,effects:[]});await hero.setFlag('koronus','insanityState',state);
 await runtime.insanityManage(hero,{operation:'startTraumas'},'p1',player);
 let now=runtime.insanityState(hero);assert.equal(now.disorders.length,1);assert.equal(now.disorders[0].temporary,true);assert.equal(now.disorders[0].grade,'serious');
 await runtime.insanityManage(hero,{operation:'endTrauma',id:'p'},'p2',player);
 assert.equal(runtime.insanityState(hero).disorders.length,0);
});
test('XP reduction: 100 ОО per point, GM only, degree and disorders stay',async()=>{
 hero.system.insanity=45;await runtime.observeInsanity(hero,0,45);
 await assert.rejects(()=>runtime.insanityManage(hero,{operation:'reduce',points:2},'r0',player),/разрешает ведущий/);
 await assert.rejects(()=>runtime.insanityManage(hero,{operation:'reduce',points:99},'r1',gm),/от 1 до 45/);
 await runtime.insanityManage(hero,{operation:'reduce',points:3},'r2',gm);
 assert.equal(hero.system.insanity,42);assert.equal(hero.system.experience.used,300);
 assert.equal(hero.getFlag('koronus','xpHistory').at(-1).cost,300);
 hero.system.insanity=30;
 assert.equal(runtime.insanityDegree(hero).name,'Ненормальный');
 hero.system.experience.used=950;
 await assert.rejects(()=>runtime.insanityManage(hero,{operation:'reduce',points:1},'r3',gm),/Нужно 100 ОО, доступно 50/);
});
test('writes go to the stored value, so origin and mutation extras are not baked in twice',()=>{
 hero._source={system:{insanity:5}};hero.system.insanity=8;
 assert.equal(points.insanityExtras(hero),3);
 assert.deepEqual(points.insanityPatch(hero,2),{'system.insanity':7});
 assert.deepEqual(points.insanityPatch(hero,-50),{'system.insanity':0});
});
test('update hooks queue tests only for direct gains and stay silent for origin changes',async()=>{
 const pre=callbacks.get('preUpdateActor')||[],post=callbacks.get('updateActor')||[];
 const opts={};hero.system.insanity=5;
 for(const cb of pre)cb(hero,{'system.insanity':25},opts);
 assert.equal(opts.koronusInsanityBefore,5);assert.equal(opts.koronusInsanitySilent,false);
 const origin={};for(const cb of pre)cb(hero,{'flags.koronus.originConfirmed.homeWorld':'Мир-улей'},origin);
 assert.equal(origin.koronusInsanitySilent,true);
 hero.system.insanity=25;
 for(const cb of post)cb(hero,{},opts,'gm');
 await new Promise(resolve=>setTimeout(resolve,30));
 assert.deepEqual(runtime.insanityState(hero).pending.map(p=>p.id),['trauma-10','trauma-20']);
});
test('panel renders pending work for the GM and hides the choice from a player',async()=>{
 await runtime.observeInsanity(hero,0,41);hero.system.insanity=41;
 const gmHtml=ui_.insanityPanel(hero,true);
 assert.ok(gmHtml.includes('Бросить тест на травму'));assert.ok(gmHtml.includes('Назначить расстройство'));assert.ok(gmHtml.includes('Ненормальный'));assert.ok(gmHtml.includes('Не автоматизировано'));
 game.user=player;const playerHtml=ui_.insanityPanel(hero,true);
 assert.equal(playerHtml.includes('Назначить расстройство'),false);assert.ok(playerHtml.includes('определяет ведущий'));
 const escaped=makeActor('x');escaped.system.insanity=40;
 const state=runtime.insanityState(escaped);state.disorders.push({id:'q',type:'phobia',sub:'<img src=x>',grade:'mild'});await escaped.setFlag('koronus','insanityState',state);
 assert.equal(ui_.insanityPanel(escaped,true).includes('<img src=x>'),false);
});
