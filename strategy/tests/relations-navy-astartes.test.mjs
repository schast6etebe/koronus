import {test} from 'node:test';
import assert from 'node:assert/strict';
// --- минимальная имитация Foundry (как в relations-imperial) ---
const hooks={};globalThis.Hooks={on:(k,f)=>(hooks[k]??=[]).push(f),once:(k,f)=>(hooks[k]??=[]).push(f),callAll:()=>{}};
let rid=0;globalThis.foundry={utils:{escapeHTML:s=>s,deepClone:x=>structuredClone(x),randomID:()=>`id${++rid}`}};
const chat=[];globalThis.ChatMessage={create:async d=>{chat.push(d);return d;}};
globalThis.ui={notifications:{warn(){},info(){},error(m){throw new Error(m);}}};
const setFlag=async function(ns,k,v){this.flags[ns]??={};this.flags[ns][k]=structuredClone(v);return this;};
const getFlag=function(ns,k){return this.flags?.[ns]?.[k];};
const coll=arr=>Object.assign(arr,{get:id=>arr.find(x=>x.id===id),contents:arr});
const gm={id:'gm',isGM:true,active:true},p1={id:'p1',isGM:false,active:true},p2={id:'p2',isGM:false,active:true};
const journals=coll([]),scenes=coll([]);
const scene={id:'sc',name:'Вулканис',width:2400,height:1200,flags:{},getFlag,setFlag,background:{src:''}};scenes.push(scene);
globalThis.canvas={scene};
globalThis.game={user:gm,users:Object.assign([gm,p1,p2],{activeGM:gm,get:i=>[gm,p1,p2].find(u=>u.id===i),filter:f=>[gm,p1,p2].filter(f)}),journal:journals,scenes,socket:{on(){},emit(){}},actors:coll([])};
const dyn=(id,name,userIds,extra={})=>{const j={id,name,flags:{koronus:{kind:'dynasty',data:{name,userIds,resources:{supplyPoints:50},factionType:'rogue-trader',...extra}}},getFlag,setFlag};journals.push(j);return j;};
const A=dyn('ja','Дом Ауреус',['p1']),B=dyn('jb','Орки',['p2'],{factionType:'orks'});
const R=await import('../runtime.mjs');
let rollTotal=10;globalThis.Roll=class{constructor(f){this.f=f;}async evaluate(){this.total=rollTotal;return this;}};
const run=async(op,payload,user=gm)=>{game.user=user;try{return await R.runStrategyRequest(op,{sceneId:'sc',...payload},user);}finally{game.user=gm;}};
const RE=await import('../relation-effects.mjs');
const OM=await import('../omens.mjs');
const GA=await import('../garrison.mjs');
const {runTurn,army,bleed}=await import('../turn.mjs');
const {stepCost,blankMap,region,REGION_FEATURES}=await import('../map.mjs');
const {toIndex,neighbors}=await import('../hexgrid.mjs');
const BO=await import('../../battle/scripts/omens.mjs');
const {RELATION_EFFECTS,RELATION_HEROES,heroLimit}=await import('../../factions/scripts/relations.mjs');
const rel=(j,key,level)=>{j.flags.koronus.data.relations={...(j.flags.koronus.data.relations||{}),[key]:{level}};};
const seq=vals=>{let i=0;return ()=>vals[i++%vals.length];};
const inf=(hp=10,extra={})=>({id:`u${++rid}`,kind:'infantry',hp,maxHp:10,status:'active',name:'Пехота',...extra});


test('orbital strike: once per cycle, astartes units from an army land in a visible hex',async()=>{
  await run('initMap',{cols:24,regions:6});
  const map=R.mapOf(scene),r=map.regions[0];
  await run('region',{regionId:r.id,patch:{owner:'ja',building:'base'}});
  await run('placeArmy',{jid:'ja',hex:r.capital,name:'Орден'});
  const a=R.forceOf('ja','sc').armies[0];
  await run('editArmy',{jid:'ja',armyId:a.id,units:[inf(10,{templateId:'rel-astartes-tactical'}),inf(10)]});
  const target=neighbors(map.grid,r.capital)[0];
  await assert.rejects(()=>run('orbitalStrike',{jid:'ja',armyId:a.id,hex:target},p1),/\+3/);
  rel(A,'astartes',3);
  await run('orbitalStrike',{jid:'ja',armyId:a.id,hex:target},p1);
  const f=R.forceOf('ja','sc');assert.equal(f.armies.length,2);
  const drop=f.armies.find(x=>x.name==='Удар с орбиты');assert.equal(drop.hex,target);assert.equal(drop.units.length,1);
  assert.equal(f.armies.find(x=>x.id===a.id).units.length,1,'обычный отряд остался');
  await assert.rejects(()=>run('orbitalStrike',{jid:'ja',armyId:drop.id,hex:r.capital},p1),/в этом цикле/);
  rel(A,'chaos',1);
  await assert.rejects(()=>run('orbitalStrike',{jid:'ja',armyId:drop.id,hex:r.capital},p1),/Хаосом/);
  A.flags.koronus.data.relations={};
});

test('punitive expedition: once per game, warning countdown, lands an Astartes army',async()=>{
  const map=R.mapOf(scene),r=map.regions[0];
  await assert.rejects(()=>run('punitiveDeclare',{jid:'ja',regionId:r.id,turns:5}),/−3/);
  rel(A,'astartes',-3);
  let created=null;globalThis.JournalEntry={create:async d=>{created={id:'jast',name:d.name,flags:structuredClone(d.flags),getFlag,setFlag};journals.push(created);return created;}};
  await run('punitiveDeclare',{jid:'ja',regionId:r.id,turns:3});
  let m=R.mapOf(scene);assert.equal(m.punitive[0].arrive-m.turn,5,'не меньше 5 ходов');
  await assert.rejects(()=>run('punitiveDeclare',{jid:'ja',regionId:r.id,turns:5}),/раз за игру/);
  for(let i=0;i<4;i++)await run('resolveTurn',{});
  assert.ok(chat.some(c=>/корабль у/.test(c.content)));assert.equal(R.mapOf(scene).punitive[0].status,'pending');
  await run('resolveTurn',{});
  m=R.mapOf(scene);assert.equal(m.punitive[0].status,'orbit','корабль у системы — ждёт выбора династии');
  await assert.rejects(()=>run('punitiveChoice',{jid:'jb',id:m.punitive[0].id,choice:'allow'},p2),/./,'чужая династия не выбирает');
  await run('punitiveChoice',{jid:'ja',id:m.punitive[0].id,choice:'allow'},p1);
  m=R.mapOf(scene);assert.equal(m.punitive[0].status,'landed');assert.ok(created,'создана NPC-фракция Космодесанта');
  assert.equal(created.flags.koronus.data.factionType,'astartes');
  const land=R.forceOf('jast','sc').armies.find(x=>x.name==='Карательная экспедиция');
  assert.ok(land&&land.units.length===8,'пустой резерв — стандартный состав ордена');
  A.flags.koronus.data.relations={};
});

test('mechanicus expedition: intercept in space — won repels, lost lands skitarii',async()=>{
  const map=R.mapOf(scene),r=map.regions[0];
  await run('region',{regionId:r.id,patch:{owner:'ja'}});
  rel(A,'mechanicus',-3);
  let created=null;globalThis.JournalEntry={create:async d=>{created={id:'jmech',name:d.name,flags:structuredClone(d.flags),getFlag,setFlag};journals.push(created);return created;}};
  await run('punitiveDeclare',{jid:'ja',regionId:r.id,turns:5,by:'mechanicus'});
  await assert.rejects(()=>run('punitiveDeclare',{jid:'ja',regionId:r.id,turns:5,by:'mechanicus'}),/раз за игру/);
  for(let i=0;i<5;i++)await run('resolveTurn',{});
  let p=R.mapOf(scene).punitive.find(x=>x.by==='mechanicus');assert.equal(p.status,'orbit');
  await run('punitiveChoice',{jid:'ja',id:p.id,choice:'intercept'},p1);
  assert.equal(R.mapOf(scene).punitive.find(x=>x.id===p.id).status,'intercept');
  await assert.rejects(()=>run('punitiveResult',{id:p.id,won:true},p1),/./,'итог отмечает ведущий');
  await run('punitiveResult',{id:p.id,won:false});
  p=R.mapOf(scene).punitive.find(x=>x.id===p.id);assert.equal(p.status,'landed');
  assert.equal(created.flags.koronus.data.factionType,'mechanicus');
  const sk=R.forceOf('jmech','sc').armies.find(x=>x.name==='Скитарии Марса');assert.equal(sk.units.length,12);
  assert.ok(sk.units.some(u=>u.kind==='heavyTank'),'«Кастеляны» в составе');
  A.flags.koronus.data.relations={};
});

test('betrayal: Chaos ties drive Astartes to −3 and remove order units, ships and the brother',async()=>{
  const {astartesBetrayal}=await import('../../factions/scripts/relation-heroes.mjs');
  const doc=A,data=structuredClone(A.flags.koronus.data);
  data.relations={astartes:{level:3},chaos:{level:0,link:true}};
  data.barracks={designs:[],roster:[],reserve:[{templateId:'rel-astartes-dread',id:'x'},{templateId:'rt-guard',id:'y'}],availability:{},prices:{}};
  game.actors.push({id:'bro',name:'Брат',flags:{koronus:{relationHero:{type:'astartesHero',jid:'ja'}}},getFlag});
  data.crewActorIds=['bro','other'];
  const strategy=structuredClone(A.flags.koronus.strategy||{});strategy.sc.armies[0].units.push({templateId:'rel-astartes-tactical',hp:5,maxHp:5,id:'z'});await A.setFlag('koronus','strategy',strategy);
  const lines=await astartesBetrayal(doc,data);
  assert.equal(data.relations.astartes.level,-3);assert.deepEqual(data.barracks.reserve.map(u=>u.id),['y']);assert.deepEqual(data.crewActorIds,['other']);
  assert.ok(!A.flags.koronus.strategy.sc.armies.some(a=>a.units.some(u=>u.templateId?.startsWith('rel-astartes'))));
  assert.ok(lines.length>=3);
});
