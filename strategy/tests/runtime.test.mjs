import {test} from 'node:test';
import assert from 'node:assert/strict';
// --- минимальная имитация Foundry ---
const hooks={};globalThis.Hooks={on:(k,f)=>(hooks[k]??=[]).push(f),once:(k,f)=>(hooks[k]??=[]).push(f),callAll:()=>{}};
globalThis.foundry={utils:{escapeHTML:s=>s,deepClone:x=>structuredClone(x),randomID:()=>Math.random().toString(36).slice(2,12)}};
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
const dyn=(id,name,userIds,extra={})=>{const j={id,name,flags:{koronus:{kind:'dynasty',data:{name,userIds,resources:{supplyPoints:100},factionType:'rogue-trader',...extra}}},getFlag,setFlag};journals.push(j);return j;};
const A=dyn('ja','Дом Ауреус',['p1']),B=dyn('jb','Орки',['p2'],{factionType:'orks'});
const R=await import('../runtime.mjs');
const {toIndex}=await import('../hexgrid.mjs');
// Ошибку видит тот, кто просил: в тесте «текущий пользователь» — автор запроса.
const run=async(op,payload,user=gm)=>{game.user=user;try{return await R.runStrategyRequest(op,{sceneId:'sc',...payload},user);}finally{game.user=gm;}};

test('strategy runtime: map, armies, orders, permissions, purchase, turn, intel, battle',async()=>{
  await run('initMap',{cols:24,regions:6});
  let map=R.mapOf(scene);assert.equal(map.regions.length,6);assert.equal(map.terrain.length,map.grid.cols*map.grid.rows);
  const g=map.grid,h=(c,r)=>toIndex(g,c,r);
  // Регион с базой у Ауреуса, армии обеих сторон.
  const home=map.regions[0];
  await run('region',{regionId:home.id,patch:{owner:'ja',building:'base'}});
  map=R.mapOf(scene);const cap=map.regions[0].capital;
  await run('placeArmy',{jid:'ja',hex:cap,name:'Первая'});
  await run('placeArmy',{jid:'jb',hex:h(20,8),name:'Вааагх'});
  const armyA=R.forceOf('ja','sc').armies[0];
  // Набор по ростеру: игрок своей фракции, на базе, платный ростер списывает снабжение.
  const G=await import('../../factions/scripts/ground.mjs');
  const dA=A.flags.koronus.data,tA=G.templateChoices(dA)[0],desA=G.createDesign(dA,{templateId:tA.id}),eA=G.addToRoster(dA,desA.id);eA.free=false;
  const dB=B.flags.koronus.data,tB=G.templateChoices(dB)[0],desB=G.createDesign(dB,{templateId:tB.id}),eB=G.addToRoster(dB,desB.id);
  await run('buy',{jid:'ja',armyId:armyA.id,entryId:eA.id,count:2},p1);
  assert.equal(R.forceOf('ja','sc').armies[0].units.length,2);
  assert.equal(R.forceOf('ja','sc').armies[0].units[0].designId,desA.id);
  assert.equal(A.flags.koronus.data.resources.supplyPoints,100-2*G.priceOf(dA,tA));
  await assert.rejects(()=>run('buy',{jid:'ja',armyId:armyA.id,entryId:eA.id},p2),/не ваша фракция/);
  const armyB=R.forceOf('jb','sc').armies[0];
  await assert.rejects(()=>run('buy',{jid:'jb',armyId:armyB.id,entryId:eB.id},p2),/главной базе/);
  // Резерв ⇄ армия на базе.
  await run('embark',{jid:'ja',armyId:armyA.id,unitIds:[R.forceOf('ja','sc').armies[0].units[1].id]},p1);
  assert.equal(G.barracksOf(A.flags.koronus.data).reserve.length,1);
  // Из армии в резерв — отдых до глобального хода: высадить сразу нельзя.
  await assert.rejects(()=>run('deploy',{jid:'ja',armyId:armyA.id,designId:desA.id,count:1},p1),/отдыхают/);
  {const d=structuredClone(A.flags.koronus.data);G.reserveTurn(d);A.flags.koronus.data=d;}
  await run('deploy',{jid:'ja',armyId:armyA.id,designId:desA.id,count:1},p1);
  assert.equal(G.barracksOf(A.flags.koronus.data).reserve.length,0);assert.equal(R.forceOf('ja','sc').armies[0].units.length,2);
  await run('createArmy',{jid:'ja',regionId:map.regions[0].id,name:'Вторая'},p1);
  assert.equal(R.forceOf('ja','sc').armies.length,2);
  await assert.rejects(()=>run('createArmy',{jid:'jb',regionId:map.regions[0].id},p2),/главной базе/);
  await run('editArmy',{jid:'jb',armyId:armyB.id,units:[{id:'u1',kind:'infantry',hp:10,maxHp:10,name:'Бойз'}]});
  // Приказ: только по соседям; чужому игроку нельзя.
  await assert.rejects(()=>run('order',{jid:'ja',armyId:armyA.id,path:[h(20,8)]},p1),/соседним/);
  await assert.rejects(()=>run('order',{jid:'jb',armyId:armyB.id,path:[]},p1),/не ваша фракция/);
  const {planRoute}=await import('../map.mjs');
  map=R.mapOf(scene);
  const route=planRoute(map,R.forceOf('jb','sc').armies[0],h(20,8),cap);
  await run('order',{jid:'jb',armyId:armyB.id,path:route.map(s=>s.hex)},p2);
  await run('ready',{jid:'jb',on:true},p2);assert.equal(R.forceOf('jb','sc').ready,true);
  // Ходы до встречи.
  for(let k=0;k<12&&!(R.mapOf(scene).battles||[]).length;k++)await run('resolveTurn',{});
  map=R.mapOf(scene);
  assert.equal(map.battles.length,1,'орки дошли до базы и встретили армию');
  // Отмена последнего хода: карта и армии возвращаются к снимку, затем ход повторяется.
  {const before=R.turnUndoOf(scene);assert.equal(before.turn,map.turn);const hexB=before.factions.jb.strategy.armies[0].hex;
    await run('undoTurn',{});assert.equal(R.mapOf(scene).turn,map.turn-1);assert.equal(R.forceOf('jb','sc').armies[0].hex,hexB);assert.equal((R.mapOf(scene).battles||[]).length,0);
    assert.equal(R.turnUndoOf(scene),null);await run('resolveTurn',{});map=R.mapOf(scene);assert.equal(map.battles.length,1);}
  assert.equal(R.forceOf('jb','sc').ready,false,'после хода готовность сбрасывается');
  // Разведка: орки видят армию Ауреуса без состава; игрок 1 своих орков не видит в своих данных.
  const intelB=R.forceOf('jb','sc').intel;assert.ok(intelB.armies.some(x=>x.jid==='ja'&&x.size));
  assert.equal(JSON.stringify(A.flags.koronus.strategy).includes('Бойз'),false,'состав орков не попадает в журнал Ауреуса');
  // Итог битвы: победа Ауреуса, орки отступают.
  const b=map.battles[0];
  await run('battleResult',{battleId:b.id,winner:'ja',losses:{ja:0.1,jb:0.5}});
  map=R.mapOf(scene);assert.equal(map.battles.length,0);
  const orc=R.forceOf('jb','sc').armies[0];assert.ok(!orc||orc.hex!==b.hex);
  assert.ok(chat.some(m=>/Итог битвы/.test(m.content)));
  // Экспорт/импорт сохраняет владельцев при keepState.
  const text=await run('exportMap',{});await run('importMap',{text});
  assert.equal(R.mapOf(scene).regions[0].owner,'ja');
});

test('Экклезиархия на карте: чудо, покаяние, храм и вера за цикл',async()=>{
  const sc2={id:'sc2',name:'Храмовый мир',width:2400,height:1200,flags:{},getFlag,setFlag,background:{src:''}};scenes.push(sc2);
  const run2=async(op,payload,user=gm)=>{game.user=user;try{return await R.runStrategyRequest(op,{sceneId:'sc2',...payload},user);}finally{game.user=gm;}};
  await run2('initMap',{cols:24,regions:6});let map=R.mapOf(sc2);
  await run2('region',{regionId:map.regions[0].id,patch:{owner:'ja',building:'temple'}});
  map=R.mapOf(sc2);const cap=map.regions[0].capital;
  await run2('placeArmy',{jid:'ja',hex:cap,name:'Паломники'});
  const f=R.forceOf('ja','sc2'),a=f.armies[0];
  a.units=[{id:'u1',name:'Отряд',hp:10,maxHp:10,quality:35,status:'active'},{id:'u2',name:'Отряд 2',hp:6,maxHp:10,quality:35,status:'active'}];
  const all=structuredClone(A.flags.koronus.strategy);all.sc2.armies=f.armies;A.flags.koronus.strategy=all;
  const d=A.flags.koronus.data;d.relations={ecclesiarchy:{level:2}};d.church={faith:12};
  await assert.rejects(()=>run2('miracle',{jid:'ja',id:'crusade',armyId:a.id},p1),/\+3/);
  await run2('miracle',{jid:'ja',id:'martyrs',armyId:a.id},p1);
  assert.equal(A.flags.koronus.data.church.faith,5);assert.equal(R.forceOf('ja','sc2').armies[0].units[1].hp,8);
  await run2('miracle',{jid:'ja',id:'bless',armyId:a.id},p1);assert.ok(R.forceOf('ja','sc2').armies[0].church.bless);
  await run2('penance',{jid:'ja',armyId:a.id,on:true},p1);
  // 10 ходов: покаяние (−10% хитов, вера раз за цикл), храм +1 веры в начале цикла.
  for(let i=0;i<10;i++)await run2('resolveTurn',{});
  const faith=A.flags.koronus.data.church.faith;assert.ok(faith>=3,`вера ${faith}`);
  assert.equal(R.forceOf('ja','sc2').armies[0].units[0].hp,1,'покаяние не убивает');
});

test('Святая земля, свита миссионера, отлучение',async()=>{
  const sc3={id:'sc3',name:'Святыня',width:2400,height:1200,flags:{},getFlag,setFlag,background:{src:''}};scenes.push(sc3);
  const run3=async(op,payload,user=gm)=>{game.user=user;try{return await R.runStrategyRequest(op,{sceneId:'sc3',...payload},user);}finally{game.user=gm;}};
  await run3('initMap',{cols:24,regions:6});let map=R.mapOf(sc3);
  await run3('region',{regionId:map.regions[0].id,patch:{owner:'ja',building:'temple'}});map=R.mapOf(sc3);const cap=map.regions[0].capital;
  const d=A.flags.koronus.data;d.relations={ecclesiarchy:{level:3}};
  game.actors=coll([{id:'mis',name:'Брат Ансельм',flags:{koronus:{relationHero:{type:'missionary',faction:'ecclesiarchy',jid:'ja'}}},getFlag,testUserPermission:()=>true}]);
  await run3('heroAdd',{jid:'ja',actorId:'mis',name:'Брат Ансельм',role:'missionary',hex:cap});
  await run3('placeArmy',{jid:'ja',hex:cap,name:'Паства'});
  const f=R.forceOf('ja','sc3'),h=f.heroes[0],a=f.armies[0];
  // Ранение на 1 ход на святой земле: встаёт сразу, но без движения.
  await run3('heroWound',{jid:'ja',heroId:h.id,turns:1});
  let hh=R.forceOf('ja','sc3').heroes[0];assert.equal(hh.woundedUntil,map.turn);assert.equal(hh.noMoveTurn,map.turn);
  await assert.rejects(()=>run3('heroOrder',{jid:'ja',heroId:h.id,path:[map.grid.cols+cap]}),/не двигается/);
  await run3('heroWound',{jid:'ja',heroId:h.id,turns:3});hh=R.forceOf('ja','sc3').heroes[0];assert.equal(hh.woundedUntil,map.turn+2,'на ход раньше');
  await run3('heroWound',{jid:'ja',heroId:h.id,turns:0});
  // +3: миссионер со свитой — отдельный отряд армии; отсоединился — свита ушла.
  await run3('heroAttach',{jid:'ja',heroId:h.id,armyId:a.id});
  let units=R.forceOf('ja','sc3').armies[0].units;assert.equal(units.length,1);assert.ok(units[0].missionaryOf);assert.match(units[0].name,/свита/);
  await run3('heroAttach',{jid:'ja',heroId:h.id,armyId:''});assert.equal(R.forceOf('ja','sc3').armies[0].units.length,0);
  // Отлучение: имперские отряды не нанимаются.
  const G=await import('../../factions/scripts/ground.mjs');d.relations={ecclesiarchy:{level:-3}};
  assert.equal(G.templateChoices(d).length,0,'все имперские закрыты');d.relations={};assert.ok(G.templateChoices(d).length>0);
  d.relations={};
});
