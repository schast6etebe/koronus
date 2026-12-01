import {test} from 'node:test';
import assert from 'node:assert/strict';
const hooks={};globalThis.Hooks={on:(k,f)=>(hooks[k]??=[]).push(f),once:()=>{},callAll:()=>{}};
globalThis.foundry={utils:{escapeHTML:s=>s,deepClone:x=>structuredClone(x)}};
globalThis.Roll=class{async evaluate(){this.total=50;return this;}};
const chat=[];globalThis.ChatMessage={create:async d=>{chat.push(d);return d;}};
globalThis.ui={notifications:{warn(){},info(){},error(m){throw new Error(m);}}};
const setFlag=async function(ns,k,v){this.flags[ns]??={};this.flags[ns][k]=structuredClone(v);return this;};
const getFlag=function(ns,k){return this.flags?.[ns]?.[k];};
const coll=arr=>Object.assign(arr,{get:id=>arr.find(x=>x.id===id),contents:arr});
const gm={id:'gm',isGM:true,active:true},p1={id:'p1',isGM:false,active:true},p2={id:'p2',isGM:false,active:true};
const journals=coll([]),scenes=coll([]);
const scene={id:'sc',name:'Планета',width:2400,height:1200,flags:{},getFlag,setFlag,background:{src:''}};scenes.push(scene);
globalThis.canvas={scene};
globalThis.game={user:gm,users:Object.assign([gm,p1,p2],{activeGM:gm,get:i=>[gm,p1,p2].find(u=>u.id===i),filter:f=>[gm,p1,p2].filter(f)}),journal:journals,scenes,socket:{on(){},emit(){}},actors:Object.assign([],{get:()=>null})};
const ship=(id,fleetId)=>({id,designId:'d',name:id,fleetId,hull:40,crew:100,morale:100,components:{},crippled:false,hulk:false,transit:null});
const dyn=(id,name,userIds,ships)=>{const j={id,name,flags:{koronus:{kind:'dynasty',data:{name,userIds,factionType:'rogue-trader',resources:{supplyPoints:100,profitFactor:40,teeth:8},
  route:[{id:'start',name:'Старт',status:'start'},{id:'s1',name:'Узел',status:'supply'},{id:'p',name:'Планета',status:'current'}],
  shipyard:{designs:[],roster:[],ships,fleets:[{id:`${id}-f`,name:`Флот ${name}`,location:'p',transit:null},{id:`${id}-far`,name:'Охрана узла',location:'s1',transit:null}]}}}},getFlag,setFlag};journals.push(j);return j;};
const A=dyn('ja','Ауреус',['p1'],[ship('a1','ja-f'),ship('a2','ja-f'),ship('a3','ja-far')]);
const B=dyn('jb','Вейн',['p2'],[ship('b1','jb-f')]);
const R=await import('../runtime.mjs');const O=await import('../orbit.mjs');
const run=async(op,payload,user=gm)=>{game.user=user;try{return await R.runStrategyRequest(op,{sceneId:'sc',...payload},user);}finally{game.user=gm;}};

test('orbit: fleets appear over main base, move one sector, claim, fight, retreat; landing needs orbit; artifact evacuation',async()=>{
  await run('initMap',{cols:24,regions:6});
  let map=R.mapOf(scene);const [r0,r1]=map.regions;
  const nb=O.neighborRegions(map,r0.id);assert.ok(nb.length,'есть соседи');const r2=map.regions.find(r=>r.id===nb[0]);
  await run('region',{regionId:r0.id,patch:{owner:'ja',building:'base'}});
  await run('region',{regionId:r2.id,patch:{owner:'ja',building:'landing'}});
  const far=map.regions.find(r=>r.id!==r0.id&&r.id!==r2.id&&!nb.includes(r.id));
  await run('region',{regionId:far.id,patch:{owner:'jb',building:'base'}});
  await run('orbitSync',{});
  map=R.mapOf(scene);let o=O.orbitOf(map);
  assert.equal(Object.keys(o.fleets).length,2,'охрана узла в другой системе на орбиту не попадает');
  assert.equal(o.fleets['ja-f'].region,r0.id);assert.equal(o.sectors[r0.id],'ja');assert.equal(o.fleets['jb-f'].region,far.id);
  // Площадка без своей орбиты не работает.
  assert.equal(O.canLand(map,'ja',map.regions.find(r=>r.id===r2.id)),false);
  await assert.rejects(()=>run('createArmy',{jid:'ja',regionId:r2.id,name:'X'},p1),/под своей орбитой/);
  await assert.rejects(()=>run('orbitOrder',{jid:'ja',fleetId:'ja-f',to:far.id},p1),/соседний/);
  await assert.rejects(()=>run('orbitOrder',{jid:'jb',fleetId:'ja-f',to:r2.id},p2),/не ваш/);
  // Разделение: звено в том же секторе.
  await run('orbitSplit',{jid:'ja',fleetId:'ja-f',shipIds:['a2'],name:'Звено'},p1);
  map=R.mapOf(scene);o=O.orbitOf(map);const wing=Object.entries(o.fleets).find(([,e])=>e.name==='Звено');assert.ok(wing);assert.equal(wing[1].region,r0.id);
  await run('orbitOrder',{jid:'ja',fleetId:wing[0],to:r2.id},p1);
  await run('resolveTurn',{});
  map=R.mapOf(scene);o=O.orbitOf(map);
  assert.equal(o.sectors[r2.id],'ja','сектор закрашен');assert.equal(o.sectors[r0.id],'ja','старый сектор остаётся');
  assert.ok(O.canLand(map,'ja',map.regions.find(r=>r.id===r2.id)),'площадка под своей орбитой');
  await run('createArmy',{jid:'ja',regionId:r2.id,name:'Десант'},p1);
  // Скан: перезарядка.
  await run('orbitScan',{jid:'ja',fleetId:wing[0]},p1);assert.ok(R.forceOf('ja','sc').scouted.length>0);
  await assert.rejects(()=>run('orbitScan',{jid:'ja',fleetId:wing[0]},p1),/перезаряжается/);
  // Враг входит в сектор звена: звено стоит на месте и выбрало отступить — уходит в свой соседний сектор (r0).
  await run('orbitPlace',{fleetId:'jb-f',regionId:O.neighborRegions(map,r2.id).find(x=>x!==r0.id)||r0.id});
  map=R.mapOf(scene);o=O.orbitOf(map);
  if(o.fleets['jb-f'].region===r0.id){await run('orbitPlace',{fleetId:'jb-f',regionId:far.id});}
  await run('orbitStance',{jid:'ja',fleetId:wing[0],stance:'retreat'},p1);
  await run('orbitPlace',{fleetId:'jb-f',regionId:r0.id});await run('orbitOrder',{jid:'jb',fleetId:'jb-f',to:r2.id},p2);
  await run('resolveTurn',{});
  map=R.mapOf(scene);o=O.orbitOf(map);
  // jb пришёл в r0 (там основной флот ja, стоит, защищает) → бой; затем ушёл бы в r2 только следующим ходом.
  // Проверяем бой в r0: поставили jb прямо в r0, а приказ на r2 исполнился — jb в r2, звено отступило в r0.
  assert.equal(o.fleets['jb-f'].region,r2.id);assert.equal(o.fleets[wing[0]].region,r0.id,'звено отступило без боя');
  assert.equal(o.sectors[r2.id],'jb','сектор перешёл');
  assert.equal(O.canLand(map,'ja',map.regions.find(r=>r.id===r2.id)),false);
  // Бой: основной флот ja идёт в r2 и защищающийся jb принимает бой.
  await run('orbitOrder',{jid:'ja',fleetId:'ja-f',to:r2.id},p1);await run('resolveTurn',{});
  map=R.mapOf(scene);o=O.orbitOf(map);assert.equal(o.battles.length,1);assert.ok(O.contested(map,r2.id));
  await assert.rejects(()=>run('orbitOrder',{jid:'jb',fleetId:'jb-f',to:r0.id},p2),/в бою/);
  await run('orbitBattle',{battleId:o.battles[0].id,winner:'ja'});
  map=R.mapOf(scene);o=O.orbitOf(map);assert.equal(o.sectors[r2.id],'ja');assert.equal(o.battles.length,0);assert.notEqual(o.fleets['jb-f'].region,r2.id);
  // Финал: склеп рядом с площадкой — после вскрытия площадка глохнет, база — нет.
  await run('secret',{tomb:map.regions.find(r=>r.id===r2.id).capital});
  await run('finale',{opened:true});map=R.mapOf(scene);
  assert.ok(O.jammedRegions(map).has(r2.id));assert.equal(O.canLand(map,'ja',map.regions.find(r=>r.id===r2.id)),false);
  const army=R.forceOf('ja','sc').armies.find(a=>a.name==='Десант');
  await run('editArmy',{jid:'ja',armyId:army.id,units:[{id:'u',kind:'infantry',hp:10,maxHp:10,name:'Гвардия'}]});
  await run('resolveTurn',{});map=R.mapOf(scene);
  assert.equal(O.finaleOf(map).artifact.carrier?.id,army.id,'армия на гексе склепа подобрала артефакт');
  await assert.rejects(()=>run('evacuate',{jid:'ja'},p1),/Помехи склепа/,"площадка у склепа заглушена");
  await run('editArmy',{jid:'ja',armyId:army.id,hex:map.regions.find(r=>r.id===r0.id).capital});
  await run('evacuate',{jid:'ja'},p1);assert.equal(R.mapOf(scene).finale.evacuated.jid,'ja');
});

test('supply chain: captured node cuts home income and reinforcements; raid moves resources',async()=>{
  const M=await import('../../factions/scripts/model.mjs');
  const v={resources:{supplyPoints:100,profitFactor:40,teeth:9}},r={resources:{supplyPoints:1}};
  const moved=M.raidTransfer(v,r,25);assert.deepEqual(moved,{supplyPoints:25,teeth:2});assert.equal(v.resources.profitFactor,40);assert.equal(r.resources.supplyPoints,26);
  const data=A.flags.koronus.data;assert.equal(M.supplyChain(data).broken,false);
  data.route[1].status='captured';assert.equal(M.supplyChain(data).broken,true);
  const map=R.mapOf(scene);assert.equal(R.chainOf(map,'ja').broken,true);
  const T=await import('../turn.mjs');map.income={ja:10};assert.equal(T.cycleIncome(map,'ja',{broken:true}),T.cycleIncome(map,'ja')-10);
  data.route[1].status='supply';
});
