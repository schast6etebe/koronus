import {test} from 'node:test';
import assert from 'node:assert/strict';
// --- минимальная имитация Foundry ---
const hooks={};globalThis.Hooks={on:(k,f)=>(hooks[k]??=[]).push(f),once:(k,f)=>(hooks[k]??=[]).push(f),callAll:()=>{}};
globalThis.foundry={utils:{escapeHTML:s=>s,deepClone:x=>structuredClone(x)}};
const chat=[];globalThis.ChatMessage={create:async d=>{chat.push(d);return d;}};
globalThis.ui={notifications:{warn(){},info(){},error(m){throw new Error(m);}}};
const setFlag=async function(ns,k,v){this.flags[ns]??={};this.flags[ns][k]=structuredClone(v);return this;};
const getFlag=function(ns,k){return this.flags?.[ns]?.[k];};
const coll=arr=>Object.assign(arr,{get:id=>arr.find(x=>x.id===id),contents:arr});
const gm={id:'gm',isGM:true,active:true},p1={id:'p1',isGM:false,active:true},p2={id:'p2',isGM:false,active:true};
const journals=coll([]),scenes=coll([]);
const scene={id:'sc',name:'Вулканис',width:2400,height:1200,flags:{},getFlag,setFlag,background:{src:''}};scenes.push(scene);
globalThis.canvas={scene};
globalThis.game={user:gm,users:Object.assign([gm,p1,p2],{activeGM:gm,get:i=>[gm,p1,p2].find(u=>u.id===i),filter:f=>[gm,p1,p2].filter(f)}),journal:journals,scenes,socket:{on(){},emit(){}}};
const dyn=(id,name,userIds,extra={})=>{const j={id,name,flags:{koronus:{kind:'dynasty',data:{name,userIds,resources:{supplyPoints:1000},factionType:'rogue-trader',...extra}}},getFlag,setFlag};journals.push(j);return j;};
const A=dyn('ja','Дом Ауреус',['p1']),B=dyn('jb','Орки',['p2'],{factionType:'orks'});
const R=await import('../runtime.mjs');
const {toIndex}=await import('../hexgrid.mjs');
globalThis.Roll=class{async evaluate(){this.total=10;return this;}};
const run=async(op,payload,user=gm)=>{game.user=user;try{return await R.runStrategyRequest(op,{sceneId:'sc',...payload},user);}finally{game.user=gm;}};
const RE=await import('../relation-effects.mjs');
const {runTurn,visibleHexes}=await import('../turn.mjs');
const {ringMeasure}=await import('../signal.mjs');
const {supplyPercent}=await import('../../factions/scripts/relations.mjs');
const rel=(j,key,level)=>{j.flags.koronus.data.relations={...(j.flags.koronus.data.relations||{}),[key]:{level}};};

test('Administratum: supply %, frozen profit, 12-turn cycle, construction time and cost',async()=>{
  assert.equal(supplyPercent({relations:{administratum:{level:1}}}).pct,5);
  assert.equal(supplyPercent({relations:{administratum:{level:3}}}).pct,10,'+10 вместо +5');
  assert.equal(supplyPercent({relations:{administratum:{level:-3},votann:{level:-1}}}).pct,-15);
  assert.equal(RE.frozenProfit({relations:{administratum:{level:-2}},resources:{profitFactor:47}}),4);
  assert.equal(RE.cycleLengthFor({relations:{administratum:{level:-3}}},10),12);assert.equal(RE.cycleLengthFor({},10),10);
  assert.deepEqual([RE.buildPlan({},'depot').turns,RE.buildPlan({},'fort',{fortLevel:2}).turns],[2,4]);
  assert.equal(RE.buildPlan({relations:{administratum:{level:-1}}},'depot').turns,3);
  const p=RE.buildPlan({relations:{administratum:{level:-2}}},'depot',{costs:{depot:5}});assert.deepEqual([p.turns,p.cost],[4,10]);
  assert.equal(RE.buildPlan({},'depot',{quick:true}).turns,0);assert.equal(RE.buildPlan({relations:{administratum:{level:-1}}},'depot',{quick:true}).turns,1);
  // Цикл по фракции.
  const map={turn:11,cycle:{length:10},regions:[],income:{a:5,b:5},battles:[],grid:{cols:2,rows:2},terrain:['p','p','p','p']};
  const rep=runTurn(map,[{jid:'a',armies:[]},{jid:'b',armies:[]}],{cycleLen:{a:12}});
  assert.deepEqual(rep.income.map(x=>x.jid),['a'],'на 12-м ходу пополнение только у блокированной');
});

test('construction: 2 turns, fort levels, Administratum sanctions; completes on turn resolution',async()=>{
  await run('initMap',{cols:24,regions:6});
  let map=R.mapOf(scene);const r=map.regions[0];
  await run('region',{regionId:r.id,patch:{owner:'ja'}});
  // Укрепление 1 ур. есть в каждом регионе; повышение до 2 — 2 + 1 ход.
  await run('construct',{jid:'ja',regionId:r.id,building:'fort'},p1);
  map=R.mapOf(scene);assert.equal(map.regions[0].construction.readyTurn,map.turn+3);
  await assert.rejects(()=>run('construct',{jid:'ja',regionId:r.id,building:'depot'},p1),/уже идёт/);
  for(let i=0;i<3;i++)await run('resolveTurn',{});
  map=R.mapOf(scene);assert.equal(map.regions[0].building,'');assert.equal(map.regions[0].fortLevel,2);
  // Второй слот — на выбор; занятый второй слот не мешает повышать укрепление.
  await run('construct',{jid:'ja',regionId:r.id,building:'depot'},p1);
  map=R.mapOf(scene);assert.equal(map.regions[0].construction.readyTurn-map.turn,2);
  await run('resolveTurn',{});await run('resolveTurn',{});map=R.mapOf(scene);assert.equal(map.regions[0].building,'depot');
  await assert.rejects(()=>run('construct',{jid:'ja',regionId:r.id,building:'temple'},p1),/Второй слот/);
  rel(A,'administratum',-1);
  await run('construct',{jid:'ja',regionId:r.id,building:'fort'},p1);
  map=R.mapOf(scene);assert.equal(map.regions[0].construction.readyTurn-map.turn,5,'2 + уровень 2 + санкции 1');
  rel(A,'administratum',0);
});

test('Arbites: detention limits, garrison and Astropaths visibility and signal block',async()=>{
  let map=R.mapOf(scene);
  game.actors=coll([{id:'act1',name:'Капитан',flags:{},getFlag,testUserPermission:()=>true}]);
  await run('heroAdd',{jid:'ja',actorId:'act1',name:'Капитан',role:'warlord',hex:map.regions[0].capital});
  const hero=R.forceOf('ja','sc').heroes[0];
  await assert.rejects(()=>run('detainHero',{jid:'ja',heroId:hero.id}),/не задерживают/);
  rel(A,'arbites',-1);await run('detainHero',{jid:'ja',heroId:hero.id});
  assert.ok(R.forceOf('ja','sc').heroes[0].woundedUntil>R.mapOf(scene).turn);
  await assert.rejects(()=>run('detainHero',{jid:'ja',heroId:hero.id}),/уже задержано/);
  await assert.rejects(()=>run('garrison',{jid:'ja',regionId:map.regions[0].id},p1),/\+3/);
  rel(A,'arbites',3);await run('garrison',{jid:'ja',regionId:map.regions[0].id},p1);
  assert.equal(R.mapOf(scene).garrisons.ja.region,map.regions[0].id);
  assert.equal(RE.outlawAssassinBonus({relations:{arbites:{level:-3}}}),10);
  assert.equal(RE.outlawSabotagePenalty({relations:{arbites:{level:-2}}},'mines',true),-10);
  assert.equal(RE.outlawSabotagePenalty({relations:{arbites:{level:-2}}},'mines',false),0);
  assert.deepEqual(RE.outlawBattle({relations:{arbites:{level:-3}}}),{units:2,skill:10});
  // Астропаты.
  const g={cols:20,rows:20};const m2={grid:g,vision:2,regions:[],terrain:Array(400).fill('p')};
  const n0=visibleHexes(m2,'x',[],{heroes:[{hex:210}]}).size,n1=visibleHexes(m2,'x',[],{heroes:[{hex:210}],heroVision:1}).size;assert.ok(n1>n0);
  assert.equal(RE.ringShift({relations:{astropaths:{level:-2}}}),1);assert.equal(RE.ringShift({relations:{astropaths:{level:2}}}),-1);
  assert.equal(RE.astralHeroBonus({relations:{astropaths:{level:3}}},'terror'),10);assert.equal(RE.astralHeroBonus({relations:{astropaths:{level:3}}},'build'),0);
  assert.equal(RE.warpPowerMultiplier({relations:{astropaths:{level:3}}}),1.5);
  assert.equal(RE.leakRecipient({a:3,b:1,c:1},()=>0.99),'c');assert.equal(RE.leakRecipient({a:3,b:1},()=>0),'b');
});

test('relation heroes on the map: roles locked to hired heroes, gated actions and modifiers',async()=>{
  let map=R.mapOf(scene);const cap=map.regions[0].capital;
  const mk=(id,type)=>({id,name:id,flags:{koronus:{relationHero:{type,jid:'ja'}}},getFlag,testUserPermission:()=>true,system:{}});
  game.actors=coll([mk('adept','adeptAdmin'),mk('judge','arbitrator'),{id:'plain',name:'Простой',flags:{},getFlag,testUserPermission:()=>true}]);
  await assert.rejects(()=>run('heroAdd',{jid:'ja',actorId:'plain',name:'Простой',role:'arbitrator',hex:cap}),/только герой/);
  await run('heroAdd',{jid:'ja',actorId:'adept',name:'Адепт',role:'warlord',hex:cap});
  const adept=R.forceOf('ja','sc').heroes.find(h=>h.actorId==='adept');assert.equal(adept.role,'adeptAdmin','роль подставлена сама');
  rel(A,'administratum',1);
  await assert.rejects(()=>run('heroAction',{jid:'ja',heroId:adept.id,action:'inventory',testTarget:99}),/не ниже \+2/);
  rel(A,'administratum',2);
  await run('heroAction',{jid:'ja',heroId:adept.id,action:'inventory',testTarget:99});
  map=R.mapOf(scene);assert.ok(map.regions.find(r=>r.capital===cap)?.surveyed?.includes('ja')||map.regions.some(r=>r.surveyed?.includes('ja')));
  await run('resolveTurn',{});
  await assert.rejects(()=>run('heroAction',{jid:'ja',heroId:adept.id,action:'requisition',testTarget:99}),/\+3/);
  // Астропаты −3: пеленг закрыт.
  rel(A,'astropaths',-3);
  await run('heroAdd',{jid:'ja',actorId:'judge',name:'Арбитр',role:'arbitrator',hex:cap});
  const judge=R.forceOf('ja','sc').heroes.find(h=>h.actorId==='judge');
  rel(A,'arbites',1);
  await run('heroAction',{jid:'ja',heroId:judge.id,action:'investigate',testTarget:99});
  assert.ok(chat.some(c=>/Расследование/.test(c.content||'')));
  // Культист: только против династий с нужным уровнем.
  const {ACTIONS}=await import('../heroes.mjs');assert.deepEqual(ACTIONS.whisper.relation,{key:'chaos',max:-1});
});

test('audit: cycle income applies Votann and Administratum percentages once per cycle',async()=>{
  await run('initMap',{cols:24,regions:6});
  await run('settings',{patch:{income:{ja:20,jb:20},participants:['ja','jb'],cycle:{length:2}}});
  rel(A,'votann',-2);rel(A,'administratum',1);
  const before=Number(A.flags.koronus.data.resources.supplyPoints)||0;
  await run('resolveTurn',{});await run('resolveTurn',{});
  const after=Number(A.flags.koronus.data.resources.supplyPoints)||0;
  assert.equal(after-before,20+Math.round(20*0/100),'проценты складываются: −5 +5 = 0');
  rel(A,'votann',3);const b2=Number(A.flags.koronus.data.resources.supplyPoints)||0;
  await run('resolveTurn',{});await run('resolveTurn',{});
  assert.equal((Number(A.flags.koronus.data.resources.supplyPoints)||0)-b2,23,'+10 Вотанн +5 Администратум = +15%');
});

test('Имперская Гвардия: простые эффекты по уровню',async()=>{
  const RE=await import('../relation-effects.mjs');
  const m=l=>RE.guardMods({relations:{imperialGuard:{level:l}}});
  assert.deepEqual(m(0),{morale:0,skill:0,reinforce:0,deserters:0});
  assert.deepEqual(m(3),{morale:5,skill:1,reinforce:2,deserters:0});
  assert.deepEqual(m(-2),{morale:-5,skill:-1,reinforce:0,deserters:0});
  assert.deepEqual(m(-3),{morale:-10,skill:-1,reinforce:0,deserters:1});
});
