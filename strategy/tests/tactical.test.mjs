import {test} from 'node:test';
import assert from 'node:assert/strict';
const hooks={};globalThis.Hooks={on:(k,f)=>(hooks[k]??=[]).push(f),once:(k,f)=>(hooks[k]??=[]).push(f),callAll:()=>{}};
globalThis.CONST={GRID_TYPES:{HEXODDR:2}};
const chat=[];globalThis.ChatMessage={create:async d=>{chat.push(d);return d;}};
globalThis.ui={notifications:{warn(){},info(){},error(m){throw new Error(m);}}};
const setFlag=async function(ns,k,v){this.flags[ns]??={};this.flags[ns][k]=structuredClone(v);return this;};
const getFlag=function(ns,k){return this.flags?.[ns]?.[k];};
const unsetFlag=async function(ns,k){delete this.flags[ns]?.[k];};
const coll=arr=>Object.assign(arr,{get:id=>arr.find(x=>x.id===id),contents:arr});
let n=0;const id=()=>'id'+(++n);
const gm={id:'gm',isGM:true,active:true},p1={id:'p1',isGM:false,active:true},p2={id:'p2',isGM:false,active:true};
const journals=coll([]),scenes=coll([]),actors=coll([]);
const mkScene=d=>{const s={id:id(),...d,flags:structuredClone(d.flags||{}),getFlag,setFlag,unsetFlag,async update(u){Object.assign(s,u);return s;},async view(){globalThis.canvas={scene:s};for(const f of hooks.canvasReady||[])await f();hooks.canvasReady=[];},async delete(){scenes.splice(scenes.indexOf(s),1);}};scenes.push(s);return s;};
globalThis.Scene={create:async d=>mkScene(d)};
globalThis.Actor={createDocuments:async rows=>rows.map(r=>{const a={id:id(),...r,flags:structuredClone(r.flags),getFlag,setFlag};actors.push(a);return a;}),
  deleteDocuments:async ids=>{for(const i of ids)actors.splice(actors.findIndex(a=>a.id===i),1);}};
let dialogAnswer=null;
const deployed=[];
globalThis.foundry={utils:{escapeHTML:s=>s,deepClone:x=>structuredClone(x),randomID:()=>Math.random().toString(36).slice(2,12)},applications:{api:{DialogV2:{input:async()=>dialogAnswer}}}};
const mapScene=mkScene({name:'Вулканис',width:2400,height:1200,background:{src:''}});
globalThis.canvas={scene:mapScene};
globalThis.game={user:gm,users:Object.assign([gm,p1,p2],{activeGM:gm,get:i=>[gm,p1,p2].find(u=>u.id===i),filter:f=>[gm,p1,p2].filter(f)}),journal:journals,scenes,actors,socket:{on(){},emit(){}},
  koronus:{battle:{api:{deploy:async idd=>{deployed.push(idd);return true;},open(){}}}}};
const dyn=(idd,name,userIds,extra={})=>{const j={id:idd,name,flags:{koronus:{kind:'dynasty',data:{name,userIds,resources:{supplyPoints:50},factionType:'rogue-trader',...extra}}},getFlag,setFlag};journals.push(j);return j;};
dyn('ja','Дом Ауреус',['p1']);dyn('jb','Орки',['p2'],{factionType:'orks'});
const R=await import('../runtime.mjs');const T=await import('../tactical.mjs');const G=await import('../../factions/scripts/ground.mjs');
const run=(op,payload)=>R.runStrategyRequest(op,{sceneId:mapScene.id,...payload},gm);

test('tactical bridge: strategic battle becomes a hex battle with both armies; results flow back',async()=>{
  await run('initMap',{cols:20,regions:4});
  const map=R.mapOf(mapScene),hex=map.regions[0].capital;
  for(const [jid,name] of [['ja','Гвардия'],['jb','Вааагх']]){
    const data=game.journal.get(jid).flags.koronus.data,t=G.templateChoices(data)[0],d=G.createDesign(data,{templateId:t.id}),e=G.addToRoster(data,d.id);
    await run('placeArmy',{jid,hex,name});const a=R.forceOf(jid,mapScene.id).armies[0];
    await run('buy',{jid,armyId:a.id,entryId:e.id,count:3});
  }
  await run('resolveTurn',{});
  const b=R.mapOf(mapScene).battles[0];assert.ok(b,'обе армии в одном гексе — битва');
  assert.equal(T.tacticalFaction('ja'),'rt1');assert.equal(T.tacticalFaction('jb'),'orks');
  const scene=await T.startTactical(mapScene.id,b.id);
  assert.equal(scene.grid.type,2,'гексовая сцена');
  const setup=scene.getFlag('koronus','battleSetup');assert.equal(setup.sides.a.faction,'rt1');assert.equal(setup.sides.b.faction,'orks');
  assert.equal(setup.sides.a.userId,'p1');assert.equal(setup.sides.b.userId,'p2');
  const roster=scene.getFlag('koronus','battleRoster');assert.equal(roster.a.length,3);assert.equal(roster.b.length,3);
  assert.equal(scene.navigation,true);assert.ok(Object.entries(scene.ownership).filter(([k,v])=>k!=='default'&&v>=2).length>=2,'игроки обеих сторон видят сцену боя');
  assert.equal(deployed.length,6,'все отряды расставлены');
  const act=actors.get(roster.a[0]);assert.equal(act.type,'unit');assert.equal(act.ownership.p1,3);assert.ok(act.getFlag('koronus','unit').power>=0);
  assert.equal(R.mapOf(mapScene).battles[0].tacticalSceneId,scene.id);
  // Бой: орки теряют два отряда, у третьего половина хитов; гвардия потеряла треть хитов одного отряда.
  for(const [i,hp] of [[0,0],[1,0]]){const a=actors.get(roster.b[i]);a.flags.koronus.unit={...a.flags.koronus.unit,hp,status:'destroyed'};}
  {const a=actors.get(roster.b[2]),u=a.flags.koronus.unit;a.flags.koronus.unit={...u,hp:Math.ceil(u.maxHp/2),status:'routed'};}
  {const a=actors.get(roster.a[0]),u=a.flags.koronus.unit;a.flags.koronus.unit={...u,hp:u.maxHp-1};}
  const r=T.readTacticalResult(scene);assert.equal(r.suggested,'ja');assert.equal(r.strength.jb.lost,2);assert.equal(r.strength.jb.routed,1);
  dialogAnswer={winner:'ja',cleanup:true};
  await T.finishTactical(scene);
  const A=R.forceOf('ja',mapScene.id).armies[0],B=R.forceOf('jb',mapScene.id).armies[0];
  assert.equal(A.units.length,3);assert.equal(A.units[0].hp,A.units[0].maxHp-1,'потери гвардии записаны');
  assert.equal(B.units.length,1,'уничтоженные отряды орков исчезли, бегущий остался');
  assert.notEqual(B.hex,hex,'орки отступили');assert.ok(!A.engaged&&!B.engaged);
  assert.equal(R.mapOf(mapScene).battles.length,0);
  assert.equal(actors.length,0,'отряды боя удалены');assert.ok(!scenes.includes(scene),'сцена боя удалена');
  assert.ok(chat.some(m=>/Итог тактического боя/.test(m.content)));
});

test('tactical bridge: garrison of the capital fights, Military +3 reinforcements, omens on units; garrison losses flow back',async()=>{
  await run('initMap',{cols:20,regions:4});
  const map0=R.mapOf(mapScene),r=map0.regions[1],cap=r.capital;
  const A=game.journal.get('ja').flags.koronus.data;A.relations={military:{level:3}};
  A.barracks={designs:[{id:'gd',name:'Гвардейцы',templateId:'rt-guard'}],roster:[],reserve:[],availability:{},prices:{}};
  await run('region',{regionId:r.id,patch:{owner:'ja',building:'fort',fortLevel:2}});
  for(let i=0;i<3;i++)await run('garrisonAdd',{jid:'ja',regionId:r.id,slot:'infantry',designId:'gd'});
  // Орки идут в столицу; их армия под знамением «Самоистязание» (−1 хит каждому отряду).
  const data=game.journal.get('jb').flags.koronus.data,t=G.templateChoices(data)[0],d=G.createDesign(data,{templateId:t.id}),e=G.addToRoster(data,d.id);
  await run('placeArmy',{jid:'jb',hex:cap,name:'Штурм'});const foe=R.forceOf('jb',mapScene.id).armies.find(x=>x.name==='Штурм');
  await run('buy',{jid:'jb',armyId:foe.id,entryId:e.id,count:2});
  {const all=structuredClone(game.journal.get('jb').flags.koronus.strategy);const x=all[mapScene.id].armies.find(a=>a.id===foe.id);x.omen={id:'hpLoss',label:'Самоистязание',until:999};await game.journal.get('jb').setFlag('koronus','strategy',all);}
  await run('resolveTurn',{});
  const b=R.mapOf(mapScene).battles.find(x=>x.garrison===r.id);assert.ok(b,'бой с гарнизоном столицы');
  actors.length=0;
  const scene=await T.startTactical(mapScene.id,b.id);
  const roster=scene.getFlag('koronus','battleRoster'),link=scene.getFlag('koronus','strategyLink');
  const side=link.units.find(u=>u.garrisonRegion)?.side;assert.ok(side,'гарнизон в бою');
  assert.equal(roster[side].length,3+3,'3 отряда гарнизона + 1 + 2 ур. доп. отрядов военного союза');
  const gUnit=actors.get(link.units.find(u=>u.garrisonRegion).actorId).getFlag('koronus','unit');
  assert.equal(gUnit.omen.wallPct,60);assert.equal(gUnit.omen.moraleShift,0.6);
  const ol=link.units.find(u=>u.jid==='jb'),orc=actors.get(ol.actorId).getFlag('koronus','unit');
  const was=R.forceOf('jb',mapScene.id).armies.find(x=>x.id===foe.id).units.find(u=>u.id===ol.unitId).hp;assert.equal(orc.hp,was-1,'знамение: −1 хит');
  // Гарнизон теряет один отряд.
  const gl=link.units.find(u=>u.garrisonRegion),ga=actors.get(gl.actorId);ga.flags.koronus.unit={...ga.flags.koronus.unit,hp:0,status:'destroyed'};
  dialogAnswer={winner:'ja',cleanup:true};await T.finishTactical(scene);
  const after=R.mapOf(mapScene).regions.find(x=>x.id===r.id);
  assert.equal(after.garrison.units.length,2,'погибший отряд гарнизона убран');assert.equal(after.owner,'ja');
  assert.equal(R.forceOf('jb',mapScene.id).armies.find(x=>x.id===foe.id)?.omen,undefined,'знамение снято после битвы');
  A.relations={};
});

test('tactical bridge: Savages −2 hunters on neutral land, Military −3 PDF and skill',async()=>{
  await run('initMap',{cols:20,regions:4});
  const map=R.mapOf(mapScene),neutral=map.regions[2].capital;
  const A=game.journal.get('ja').flags.koronus.data;A.relations={savages:{level:-2},military:{level:-3}};
  await run('region',{regionId:map.regions[0].id,patch:{owner:'ja'}});await run('region',{regionId:map.regions[1].id,patch:{owner:'ja'}});
  for(const jid of ['ja','jb']){const data=game.journal.get(jid).flags.koronus.data,t=G.templateChoices(data)[0],d=G.createDesign(data,{templateId:t.id}),e=G.addToRoster(data,d.id);
    await run('placeArmy',{jid,hex:neutral,name:'Поле'});const a=R.forceOf(jid,mapScene.id).armies.find(x=>x.name==='Поле');await run('buy',{jid,armyId:a.id,entryId:e.id,count:1});}
  await run('resolveTurn',{});
  const b=R.mapOf(mapScene).battles.find(x=>x.hex===neutral);actors.length=0;
  const scene=await T.startTactical(mapScene.id,b.id),roster=scene.getFlag('koronus','battleRoster'),setup=scene.getFlag('koronus','battleSetup');
  const side=k=>setup.sides[k].name==='Дом Ауреус'?k:null,own=side('a')||'b',foe=own==='a'?'b':'a';
  assert.equal(roster[foe].length,1+2,'1 отряд орков + дикари (1 + 1 новый регион)');
  assert.equal(setup.sides[own].commanderSkill,35-5,'мятеж офицеров −5');
  assert.ok(chat.some(m=>/охота на пришельцев/.test(m.content)));
  A.relations={};
});

test('tactical bridge: Экклезиархия — святой поход на город, фанатики храма, реликвия, благословение и ярость армии',async()=>{
  await run('initMap',{cols:20,regions:4});
  const map0=R.mapOf(mapScene),r=map0.regions[1],cap=r.capital;
  const J=game.journal.get('ja');J.flags.koronus.data.relations={ecclesiarchy:{level:3}};J.flags.koronus.data.church={faith:30};
  J.flags.koronus.data.barracks={designs:[{id:'gd',name:'Гвардейцы',templateId:'rt-guard'}],roster:[],reserve:[],availability:{},prices:{}};
  await run('region',{regionId:r.id,patch:{owner:'ja',building:'temple',fortLevel:2}});
  await run('garrisonAdd',{jid:'ja',regionId:r.id,slot:'infantry',designId:'gd'});
  await run('miracle',{jid:'ja',id:'crusade',regionId:r.id});
  await assert.rejects(()=>run('miracle',{jid:'ja',id:'relic'}),/Нужно 12 веры, есть 10/);
  J.flags.koronus.data.church.faith=30;await run('miracle',{jid:'ja',id:'relic'});
  assert.ok(R.mapOf(mapScene).regions.find(x=>x.id===r.id).church.crusade,'поход записан на город');
  // Орки штурмуют столицу.
  const data=game.journal.get('jb').flags.koronus.data,t=G.templateChoices(data)[0],d=G.createDesign(data,{templateId:t.id}),e=G.addToRoster(data,d.id);
  await run('placeArmy',{jid:'jb',hex:cap,name:'Штурм2'});const foe=R.forceOf('jb',mapScene.id).armies.find(x=>x.name==='Штурм2');
  await run('buy',{jid:'jb',armyId:foe.id,entryId:e.id,count:2});
  await run('resolveTurn',{});
  const b=R.mapOf(mapScene).battles.find(x=>x.garrison===r.id);assert.ok(b,'бой за столицу');
  actors.length=0;
  const scene=await T.startTactical(mapScene.id,b.id),roster=scene.getFlag('koronus','battleRoster'),link=scene.getFlag('koronus','strategyLink');
  const side=link.units.find(u=>u.garrisonRegion).side,aux=actors.filter(x=>x.flags.koronus.auxiliary?.side===side);
  assert.equal(aux.filter(x=>/святой поход/.test(x.name)).length,10,'10 фанатиков похода');
  assert.equal(aux.filter(x=>/Фанатики храма/.test(x.name)).length,1,'фанатик храма');
  const g=actors.get(link.units.find(u=>u.garrisonRegion).actorId).getFlag('koronus','unit');assert.equal(g.omen.dmgPct,0.1,'реликвия на гарнизоне');
  assert.ok(!R.mapOf(mapScene).regions.find(x=>x.id===r.id).church?.crusade,'поход израсходован');
  J.flags.koronus.data.relations={};J.flags.koronus.data.church={};
});
