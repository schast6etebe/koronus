import {test} from 'node:test';
import assert from 'node:assert/strict';
// --- минимальная имитация Foundry ---
const hooks={};globalThis.Hooks={on:(k,f)=>(hooks[k]??=[]).push(f),once:(k,f)=>(hooks[k]??=[]).push(f),callAll:()=>{}};
globalThis.foundry={utils:{escapeHTML:s=>s,deepClone:x=>structuredClone(x)}};
let rolls=[];globalThis.Roll=class{constructor(f){this.formula=f;}async evaluate(){this.total=rolls.length?rolls.shift():50;return this;}};
const actors=[{id:'act1',name:'Пиромант',img:'p.webp',testUserPermission:(u)=>u.id==='p1'||u.isGM,system:{},getFlag(){} },{id:'act2',name:'Убийца',img:'u.webp',testUserPermission:(u)=>u.id==='p2'||u.isGM,system:{},getFlag(){}}];
const chat=[];globalThis.ChatMessage={create:async d=>{chat.push(d);return d;}};
globalThis.ui={notifications:{warn(){},info(){},error(m){throw new Error(m);}}};
const setFlag=async function(ns,k,v){this.flags[ns]??={};this.flags[ns][k]=structuredClone(v);return this;};
const getFlag=function(ns,k){return this.flags?.[ns]?.[k];};
const coll=arr=>Object.assign(arr,{get:id=>arr.find(x=>x.id===id),contents:arr});
const gm={id:'gm',isGM:true,active:true},p1={id:'p1',isGM:false,active:true},p2={id:'p2',isGM:false,active:true};
const journals=coll([]),scenes=coll([]);
const scene={id:'sc',name:'Вулканис',width:2400,height:1200,flags:{},getFlag,setFlag,background:{src:''}};scenes.push(scene);
globalThis.canvas={scene};
globalThis.game={user:gm,users:Object.assign([gm,p1,p2],{activeGM:gm,get:i=>[gm,p1,p2].find(u=>u.id===i),filter:f=>[gm,p1,p2].filter(f)}),journal:journals,scenes,socket:{on(){},emit(){}},actors:Object.assign(actors,{get:i=>actors.find(a=>a.id===i)})};
const dyn=(id,name,userIds,extra={})=>{const j={id,name,flags:{koronus:{kind:'dynasty',data:{name,userIds,resources:{supplyPoints:10},factionType:'rogue-trader',...extra}}},getFlag,setFlag};journals.push(j);return j;};
const A=dyn('ja','Дом Ауреус',['p1']),B=dyn('jb','Орки',['p2'],{factionType:'orks'});
const R=await import('../runtime.mjs');
const {toIndex}=await import('../hexgrid.mjs');
// Ошибку видит тот, кто просил: в тесте «текущий пользователь» — автор запроса.
const run=async(op,payload,user=gm)=>{game.user=user;try{return await R.runStrategyRequest(op,{sceneId:'sc',...payload},user);}finally{game.user=gm;}};


test('0.49: heroes act with skill tests, mines bite, armies explore POIs, split by design, share signal',async()=>{
  await run('initMap',{cols:24,regions:6,objectives:false});
  let map=R.mapOf(scene);const g=map.grid,h=(c,r)=>toIndex(g,c,r);
  const home=map.regions[0];await run('region',{regionId:home.id,patch:{owner:'ja',building:'base'}});
  map=R.mapOf(scene);const cap=map.regions[0].capital;
  const G=await import('../../factions/scripts/ground.mjs');
  const dA=A.flags.koronus.data,t1=G.templateChoices(dA)[0],t2=G.templateChoices(dA)[1];
  const d1=G.createDesign(dA,{templateId:t1.id}),e1=G.addToRoster(dA,d1.id),d2=G.createDesign(dA,{templateId:t2.id}),e2=G.addToRoster(dA,d2.id);
  await run('placeArmy',{jid:'ja',hex:cap,name:'Первая'});const a1=R.forceOf('ja','sc').armies[0];
  await run('buy',{jid:'ja',armyId:a1.id,entryId:e1.id,count:4},p1);await run('buy',{jid:'ja',armyId:a1.id,entryId:e2.id,count:2},p1);
  // Разделение по проектам: 2 отряда первого и 1 второго — в новую армию.
  await run('splitCounts',{jid:'ja',armyId:a1.id,counts:{[d1.id]:2,[d2.id]:1},name:'Авангард'},p1);
  let fa=R.forceOf('ja','sc');assert.equal(fa.armies.length,2);assert.equal(fa.armies[0].units.length,3);assert.equal(fa.armies[1].units.length,3);
  await assert.rejects(()=>run('splitCounts',{jid:'ja',armyId:a1.id,counts:{[d2.id]:5}},p1),/только 1/);
  await run('armyStyle',{jid:'ja',armyId:a1.id,img:'flag.webp',color:0xff0000},p1);assert.equal(R.forceOf('ja','sc').armies[0].img,'flag.webp');
  // Герой на базе, присоединение, действие «Воодушевить» с тестом.
  await assert.rejects(()=>run('heroAdd',{jid:'ja',actorId:'act1',role:'custom',customActions:['psystrike','inspire','mines']},p1),/только у ведущего/);
  await run('heroAdd',{jid:'ja',actorId:'act1',role:'custom',customActions:['psystrike','inspire','mines'],customPassive:'mp'});
  await assert.rejects(()=>run('heroAdd',{jid:'ja',actorId:'act1',role:'warlord'},p1),/уже на карте/);
  await assert.rejects(()=>run('heroAdd',{jid:'jb',actorId:'act1',role:'warlord'},p2),/ваш персонаж|главную базу/);
  let hero=R.forceOf('ja','sc').heroes[0];assert.equal(hero.hex,cap);assert.equal(hero.name,'Пиромант');
  await run('heroAttach',{jid:'ja',heroId:hero.id,armyId:a1.id},p1);
  const army0=R.forceOf('ja','sc').armies[0];army0.units[0].moralePenalty=10;await run('editArmy',{jid:'ja',armyId:army0.id,units:army0.units});
  rolls=[10];await run('heroAction',{jid:'ja',heroId:hero.id,action:'inspire',testTarget:40});
  assert.ok(R.forceOf('ja','sc').armies[0].units[0].moralePenalty<10,'мораль поднята');
  await assert.rejects(()=>run('heroAction',{jid:'ja',heroId:hero.id,action:'mines',target:{hex:cap,mineType:'infantry'}},p1),/уже действовал/);
  // Орки рядом: следующий ход — психический удар и мины.
  await run('placeArmy',{jid:'jb',hex:h(20,8),name:'Вааагх'});
  const orcs=R.forceOf('jb','sc').armies[0];await run('editArmy',{jid:'jb',armyId:orcs.id,units:[{id:'o1',kind:'infantry',hp:20,maxHp:20,name:'Бойз'}],hex:cap+2});
  await run('resolveTurn',{});
  hero=R.forceOf('ja','sc').heroes[0];
  rolls=[5];await run('heroAction',{jid:'ja',heroId:hero.id,action:'psystrike',target:{jid:'jb',armyId:orcs.id},testTarget:60});
  assert.ok(R.forceOf('jb','sc').armies[0].units[0].hp<20,'орки обожжены');
  assert.ok(chat.some(m=>/Против вас действовали/.test(m.content)));
  // Мины: ставит ведущий героем следующего хода; орки идут через них.
  await run('resolveTurn',{});
  const mineHex=cap+1;rolls=[5];await run('heroAction',{jid:'ja',heroId:hero.id,action:'mines',target:{hex:mineHex,mineType:'infantry'},testTarget:50});
  assert.equal(R.mapOf(scene).mines.length,1);
  const before=R.forceOf('jb','sc').armies[0].units[0].hp;
  await run('order',{jid:'jb',armyId:orcs.id,path:[mineHex]},p2);rolls=[10,3];await run('resolveTurn',{});
  assert.ok(R.forceOf('jb','sc').armies[0].units[0].hp<before,'орки подорвались');assert.equal(R.mapOf(scene).mines.length,0);
  // Точка интереса: армия исследует эхо-место с ключом; склеп задан ведущим.
  await run('secret',{tomb:h(10,10),events:false});
  const far=R.forceOf('ja','sc').armies[1];
  await run('poi',{add:{hex:far.hex,type:'echo',key:true,name:'Эхо'}});await run('refreshIntel',{});
  await run('explore',{jid:'ja',armyId:far.id},p1);await run('resolveTurn',{});
  fa=R.forceOf('ja','sc');assert.equal(fa.keys,1,'ключ склепа');assert.ok(fa.signal.length>=1,'улика записана');
  // Передача сведений оркам.
  await run('shareSignal',{jid:'ja',toJid:'jb',ids:[fa.signal[0].id]},p1);assert.equal(R.forceOf('jb','sc').signal.length,1);
  // Склеп: армия на его гексе находит его.
  await run('editArmy',{jid:'ja',armyId:far.id,hex:h(10,10)});await run('resolveTurn',{});
  assert.ok(R.forceOf('ja','sc').signal.some(m=>m.kind==='found'));assert.ok(R.mapOf(scene).clocks.awakening>=10);
});
