import {test} from 'node:test';
import assert from 'node:assert/strict';
// --- минимальная имитация Foundry ---
const hooks={};globalThis.Hooks={on:(k,f)=>(hooks[k]??=[]).push(f),once:(k,f)=>(hooks[k]??=[]).push(f),callAll:()=>{}};
let rollQueue=[];
globalThis.Roll=class{constructor(f){this.formula=f;}async evaluate(){const v=rollQueue.length?rollQueue.shift():5;if(process.env.DBG)console.log("roll",this.formula,v);this.total=v;return this;}};
globalThis.CONST={GRID_TYPES:{SQUARE:1},TOKEN_DISPLAY_MODES:{HOVER:30}};
globalThis.foundry={utils:{escapeHTML:s=>s,deepClone:x=>structuredClone(x),randomID:()=>Math.random().toString(36).slice(2),getProperty:(o,k)=>k.split('.').reduce((a,b)=>a?.[b],o),setProperty:(o,k,v)=>{const p=k.split('.');const l=p.pop();let n=o;for(const x of p)n=n[x]??={};n[l]=v;}}};
const chat=[];globalThis.ChatMessage={create:async d=>{chat.push(d);return d;},getSpeaker:()=>({})};
globalThis.ui={notifications:{warn(){},error(m){throw new Error(m);},info(){}}};
const setFlag=function(ns,k,v){this.flags[ns]??={};this.flags[ns][k]=structuredClone(v);return this;};
const getFlag=function(ns,k){return this.flags?.[ns]?.[k];};
const coll=arr=>Object.assign(arr,{get:id=>arr.find(x=>x.id===id),contents:arr});
let n=0;const id=()=>'id'+(++n);
const gm={id:'gm',isGM:true,active:true};
const actors=coll([]);
globalThis.Actor={create:async d=>{const a={id:id(),...d,flags:structuredClone(d.flags),getFlag,setFlag,isOwner:true,testUserPermission:()=>true,
  async update(ch){for(const [k,v] of Object.entries(ch)){const p=k.split('.');const l=p.pop();let o=this;for(const x of p)o=o[x]??={};o[l]=structuredClone(v);}return this;},
  async delete(){actors.splice(actors.indexOf(this),1);}};actors.push(a);return a;},
  deleteDocuments:async ids=>{for(const i of ids)actors.splice(actors.findIndex(a=>a.id===i),1);}};
const tokens=coll([]);
const scene={id:'sc',width:3000,height:2000,grid:{size:100,type:1},tokens,flags:{},getFlag,setFlag,async unsetFlag(ns,k){delete this.flags[ns][k];},
  drawings:coll([]),
  async createEmbeddedDocuments(type,rows){const out=[];for(const r of rows){
    if(type==='Drawing'){const d={id:id(),...r,async update(ch){Object.assign(this,ch);},async delete(){scene.drawings.splice(scene.drawings.indexOf(this),1);}};scene.drawings.push(d);out.push(d);continue;}
    const t={id:id(),...r,parent:scene,get actor(){return actors.get(this.actorId);},
    async update(ch){Object.assign(this,ch);return this;},async delete(){tokens.splice(tokens.indexOf(this),1);}};tokens.push(t);out.push(t);}return out;},
  async deleteEmbeddedDocuments(type,ids){for(const i of ids)tokens.splice(tokens.findIndex(t=>t.id===i),1);}};
globalThis.canvas={scene};
let combat=null;
globalThis.Combat={create:async()=>{combat={id:'c1',scene,started:false,round:0,turn:0,combatants:coll([]),
  async createEmbeddedDocuments(t,rows){for(const r of rows)this.combatants.push({id:id(),...r,get actor(){return actors.get(this.actorId);},async update(c){Object.assign(this,c);}});},
  async rollAll(){this.combatants.forEach((c,i)=>c.initiative=10-i);},async startCombat(){this.started=true;this.round=1;this.turn=0;},
  get combatant(){return this.combatants[this.turn];},async nextTurn(){this.turn=(this.turn+1)%this.combatants.length;},async delete(){combat=null;game.combat=null;}};game.combat=combat;return combat;}};
const journals=coll([]);
globalThis.game={user:gm,users:Object.assign([gm],{activeGM:gm,get:i=>i==='gm'?gm:null,filter:f=>[gm].filter(f)}),actors,journal:journals,combat:null,socket:{on(){},emit(){}},time:{worldTime:0}};
// --- данные фракций ---
const {createDesign,addComponent,addToRoster,setCount}=await import('../../factions/scripts/ships.mjs');
const {syncInstances,createFleet,transferShips,pickShips}=await import('../../factions/scripts/fleets.mjs');
function faction(name,hullId,weapons,count){
  const data={userIds:[],resources:{supplyPoints:0},route:[{id:'start',name:'Старт',status:'start'}]};
  const d=createDesign(data,{hullId,name});for(const w of weapons)addComponent(data,d.id,w);
  const e=addToRoster(data,d.id);setCount(data,e.id,count,{isGM:true});syncInstances(data);
  const f=createFleet(data,{name:'Флотилия 1',location:'start'});transferShips(data,pickShips(data,{designId:d.id,count}),f.id);
  const j={id:id(),name,flags:{koronus:{kind:'dynasty',data}},getFlag,setFlag};journals.push(j);return {j,f};
}
const R=await import('../runtime.mjs');
await import('../ordnance-runtime.mjs');
await import('../zones-runtime.mjs');
const Z=await import('../zones.mjs');
const {featureStatus}=await import('../../factions/scripts/ships.mjs');
async function battle(a,b){
  await R.spaceRequest('setup',{sides:{a:{journalId:a.j.id,fleetIds:[a.f.id]},b:{journalId:b.j.id,fleetIds:[b.f.id]}}});
  await R.spaceRequest('spawn',{});await R.spaceRequest('start',{});
  return {me:tokens.find(t=>R.shipState(t.actor)?.side==='a'),foe:tokens.find(t=>R.shipState(t.actor)?.side==='b')};
}
const turnOf=tok=>{combat.turn=combat.combatants.findIndex(c=>c.tokenId===tok.id);};

test('zones: geometry, effects, generator stays in the middle third, hazard failures',async()=>{
  const z={id:'a',type:'asteroids',...Z.zoneBox({cx:10,cy:10,r:3})};
  assert.ok(Z.inZone(z,{x:10,y:10}));assert.ok(Z.inZone(z,{x:13,y:10}));assert.ok(!Z.inZone(z,{x:13,y:13}));
  assert.ok(Z.inZone(z,{x:12,y:12}));assert.ok(!Z.inZone(z,{x:12,y:13}));assert.ok(!Z.inZone(z,{x:14,y:10}));
  assert.equal(Z.zoneCells(Z.zoneBox({cx:5,cy:5,r:2})).length,21,'круг радиуса 2 из 21 клетки');
  const out=Z.zoneOutline(Z.zoneBox({cx:5,cy:5,r:1}));assert.ok(out.every(([x,y])=>Number.isInteger(x)&&Number.isInteger(y)),'контур по краям клеток');
  const neb={id:'n',type:'nebula',maxRange:12,...Z.zoneBox({cx:20,cy:10,r:4})};
  const e=Z.zoneEffects([z,neb],{x:20,y:10});assert.equal(e.augur,-30);assert.equal(e.maxRange,12);
  assert.equal(Z.hazardsOnPath([z,neb],[{x:5,y:10},{x:6,y:10},{x:7,y:10}]).length,1);
  let i=0;const field=Z.generateField({cols:30,rows:20,density:'high',rng:()=>((i=(i*9301+49297)%233280)/233280)});
  assert.ok(field.length>=5);for(const f of field)assert.ok(f.cx>=10&&f.cx<20,`центр ${f.cx}`);
  const q=[3,3];const a=await Z.hazardFailure(z,2,async()=>q.shift());assert.equal(a.damage,6);
  const g=await Z.hazardFailure({type:'gravTide'},0,async()=>4);assert.ok(g.trapped);assert.equal(g.damage,4);
  const ice=await Z.hazardFailure({type:'iceRing'},1,async()=>30);assert.equal(ice.damage,0);
});
test('entering a zone on the last step of a maneuver already counts',async()=>{
  const z={id:'q',type:'asteroids',...Z.zoneBox({cx:5,cy:5,r:1})};
  assert.equal(Z.hazardsOnPath([z],[{x:5,y:9},{x:5,y:8},{x:5,y:7},{x:5,y:6}]).length,1);
  assert.ok(Z.zoneEffects([z],{x:5,y:6}).notes.length);
});
test('battle: asteroid field makes even a standard move a routine test, failure costs hull; nebula caps range; gravity tide traps',async()=>{
  rollQueue=[];
  const A=faction('Флот','lunar',['marsMacro'],1),B=faction('Пираты','sword',[],1);
  const {me,foe}=await battle(A,B);
  me.x=500;me.y=1500;me.rotation=0;foe.x=500;foe.y=200;
  await R.spaceRequest('zoneAdd',{type:'asteroids',cx:5,cy:13,r:1});
  turnOf(me);
  // Пилотирование 30+10(манёвр.)+10 = 50: бросок 80 → провал на 3 ступени: 3×(1к5+1).
  rollQueue=[80, 3,3,3];
  await R.spaceRequest('maneuver',{actorId:me.actorId,input:{full:false,maneuver:'standard',turn:0}});
  const s=R.shipState(me.actor);assert.equal(s.hull,s.base.maxHull-9,chat.at(-1).content);
  assert.equal(me.y,1500-200,'обычный ход всё равно выполнен');
  assert.match(chat.at(-1).content,/рутинный/);
  await R.spaceRequest('zoneClear',{});
  // Туманность вокруг цели: дальность ≤ 3.
  await R.spaceRequest('zoneAdd',{type:'nebula',cx:5,cy:2,r:2});
  const battleZones=R.battleOf().zones;const nz=battleZones[0];nz.maxRange=3;await canvas.scene.setFlag('koronus','spaceBattle',{...R.battleOf(),zones:[nz]});
  for(const t of tokens.filter(t=>R.shipState(t.actor))){const st=R.shipState(t.actor);R.refreshZones(st,{x:Math.round(t.x/100),y:Math.round(t.y/100)});await t.actor.update({'flags.koronus.spaceShip':st});}
  assert.ok(R.shipState(foe.actor).zoneNotes.length);
  const gun=R.shipState(me.actor).components.find(c=>c.id==='marsMacro');
  await R.spaceRequest('fire',{actorId:me.actorId,weapons:[gun.uid],targetTokenId:foe.id});
  assert.match(chat.at(-1).content,/Туманность: дальность/);
  await R.spaceRequest('zoneClear',{});
  // Прилив: обычный ход через него, провал → пойман; в следующий ход провал вырваться — корабль стоит.
  await R.spaceRequest('zoneAdd',{type:'gravTide',cx:5,cy:10,r:1});
  combat.round=2;turnOf(me);rollQueue=[99, 2];
  await R.spaceRequest('maneuver',{actorId:me.actorId,input:{full:false,maneuver:'standard',turn:0}});
  assert.ok(R.shipState(me.actor).effects.trapped);
  combat.round=3;const y0=me.y;rollQueue=[99, 3];
  await R.spaceRequest('maneuver',{actorId:me.actorId,input:{full:false,maneuver:'standard',turn:0}});
  assert.equal(me.y,y0,'пойманный корабль стоит');
  await R.spaceRequest('finish',{});
  assert.equal(scene.drawings.length,0,'рисунки зон убраны');
});
test('feature markers: automated, partial and manual features are labelled',()=>{
  assert.equal(featureStatus('Пульсар').status,'auto');
  assert.equal(featureStatus('Путь Воина').status,'manual');
  assert.equal(featureStatus('Орки').status,'part');
  assert.equal(featureStatus('Теснота').status,'auto');assert.equal(featureStatus('Теснота',{hullTrait:true}).status,'manual');
});
