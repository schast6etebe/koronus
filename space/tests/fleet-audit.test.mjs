import {test} from 'node:test';
import assert from 'node:assert/strict';
// --- минимальная имитация Foundry ---
const hooks={};globalThis.Hooks={on:(k,f)=>(hooks[k]??=[]).push(f),once:(k,f)=>(hooks[k]??=[]).push(f),callAll:()=>{}};
let rollQueue=[];
globalThis.Roll=class{constructor(f){this.formula=f;}async evaluate(){const v=rollQueue.length?rollQueue.shift():5;this.total=v;return this;}};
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
  async update(ch){for(const [k,v] of Object.entries(ch)){const p=k.split('.');const l=p.pop();let o=this;for(const x of p)o=o[x]??={};o[l]=structuredClone(v);}return this;}};actors.push(a);return a;},
  deleteDocuments:async ids=>{for(const i of ids)actors.splice(actors.findIndex(a=>a.id===i),1);}};
const tokens=coll([]);
const scene={id:'sc',width:3000,height:2000,grid:{size:100,type:1},tokens,flags:{},getFlag,setFlag,async unsetFlag(ns,k){delete this.flags[ns][k];},
  async createEmbeddedDocuments(type,rows){for(const r of rows){const t={id:id(),...r,parent:scene,get actor(){return actors.get(this.actorId);},
    async update(ch){Object.assign(this,ch);return this;},async delete(){tokens.splice(tokens.indexOf(this),1);}};tokens.push(t);}},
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

const cellOfT=t=>({x:Math.round(t.x/100),y:Math.round(t.y/100)});
async function battle(){
  for(const t of [...tokens])await t.delete();actors.splice(0);journals.splice(0);scene.flags={};combat=null;game.combat=null;
  const A=faction('Династия','lunar',['marsBroadside','titanforgeBattery'],1),B=faction('Пираты','sword',['marsMacro'],1);
  await R.spaceRequest('setup',{sides:{a:{journalId:A.j.id,fleetIds:[A.f.id]},b:{journalId:B.j.id,fleetIds:[B.f.id]}}});
  await R.spaceRequest('spawn',{});await R.spaceRequest('start',{});
  const me=tokens.find(t=>R.shipState(t.actor).side==='a'),foe=tokens.find(t=>R.shipState(t.actor).side==='b');
  Object.assign(me,{x:1000,y:1500,rotation:0});Object.assign(foe,{x:2800,y:200,rotation:180});
  const mine=()=>{combat.turn=combat.combatants.findIndex(c=>c.tokenId===me.id);const s=R.shipState(me.actor);s.turn={};return me.actor.update({'flags.koronus.spaceShip':s});};
  await mine();return {A,B,me,foe,mine};
}
const go=(t,input)=>R.spaceRequest('maneuver',{actorId:t.actorId,input});
test('fleet audit: free sideways turn with crew 35, no dice rolled',async()=>{
  const {me}=await battle();const sp=R.liveStats(R.shipState(me.actor)).speed,half=Math.ceil(sp/2);
  rollQueue=[999];await go(me,{full:true,turns:[{at:half,delta:45}]});
  assert.deepEqual(rollQueue,[999],'бросков не было');
  const c=cellOfT(me);assert.equal(me.rotation,45);assert.equal(c.x-10,sp-half,'корабль ушёл вбок');assert.equal(c.y,15-sp);
  await assert.rejects(()=>go(me,{full:true,turns:[]}),/уже выполнен/);
});
test('fleet audit: early turn failure keeps the base turn; hard turn success; speed change rolls',async()=>{
  const {me,mine}=await battle();const sp=R.liveStats(R.shipState(me.actor)).speed,half=Math.ceil(sp/2);
  rollQueue=[99];await go(me,{full:true,turns:[{at:1,delta:-45}]});
  assert.equal(me.rotation,315,'провал — всё равно поворот влево');assert.equal(cellOfT(me).x,10-(sp-half));
  assert.match(chat.at(-1).content,/базовый поворот/);
  Object.assign(me,{x:1000,y:1500,rotation:0});await mine();
  rollQueue=[5];await go(me,{full:true,turns:[{at:half,delta:90}]});assert.equal(me.rotation,90);assert.equal(rollQueue.length,0);
  Object.assign(me,{x:1000,y:1500,rotation:0});await mine();
  rollQueue=[5];await go(me,{full:true,turns:[],speedDelta:1});assert.equal(rollQueue.length,0,'смена скорости бросает тест');
  assert.ok(15-cellOfT(me).y>sp,'разгон удлинил путь');
  Object.assign(me,{x:1000,y:1500,rotation:0});await mine();
  await assert.rejects(()=>go(me,{full:true,turns:[{at:1,delta:90}]}),/половины/);
  await assert.rejects(()=>go(me,{full:true,turns:[{at:1,delta:45}],special:'evasive'}),/обычного манёвра/);
});
test('fleet audit: evasive along a turning path, end turn auto-maneuvers, sharp turn penalises fire',async()=>{
  const {me,foe,mine}=await battle();const sp=R.liveStats(R.shipState(me.actor)).speed,half=Math.ceil(sp/2);
  rollQueue=[5];await go(me,{full:false,turns:[{at:Math.ceil(Math.floor(sp/2)/2),delta:45}],special:'evasive'});
  assert.ok(R.shipState(me.actor).effects.evasive<=-10);assert.equal(me.rotation,45);
  Object.assign(me,{x:1000,y:1500,rotation:0});await mine();
  rollQueue=[5];await go(me,{full:true,turns:[{at:half,delta:135}]});assert.equal(R.shipState(me.actor).turn.firePenalty,-20);
  Object.assign(me,{x:1000,y:1500,rotation:0});await mine();
  const before=me.y;await R.spaceRequest('endTurn',{actorId:me.actorId});assert.equal(me.y,before-sp*100,'автоманёвр прямо полным ходом');
});
test('fleet audit: disengage is refused near the enemy and works far away; ram needs a target ahead',async()=>{
  const {me,foe,mine}=await battle();
  Object.assign(foe,{x:1000,y:1100});await assert.rejects(()=>go(me,{full:true,turns:[],special:'disengage'}),/ближе 8/);
  Object.assign(foe,{x:2900,y:100});await mine();
  rollQueue=[5,99];await go(me,{full:true,turns:[],special:'disengage'});
  assert.ok(R.shipState(me.actor).disengaged,'корабль вышел из боя');
});
test('fleet audit: ram and fire-fighting',async()=>{
  const {me,foe,mine}=await battle();const sp=R.liveStats(R.shipState(me.actor)).speed;
  Object.assign(foe,{x:1000,y:(15-sp-1)*100});
  rollQueue=[];await go(me,{full:true,turns:[]});
  rollQueue=[5,6,3];await R.spaceRequest('ram',{actorId:me.actorId,targetTokenId:foe.id});
  assert.match(chat.at(-1).content,/таран/);const f=R.shipState(foe.actor);assert.ok(f.hull<f.base.maxHull,'цель получила урон');
  const s=R.shipState(me.actor);s.components[0].state='fire';await me.actor.update({'flags.koronus.spaceShip':s});
  rollQueue=[5];await R.spaceRequest('extinguish',{actorId:me.actorId});assert.equal(R.shipState(me.actor).components[0].state,'ok');
  await assert.rejects(()=>R.spaceRequest('extinguish',{actorId:me.actorId}),/уже работали/);
  await R.spaceRequest('finish',{});assert.equal(tokens.length,0);
});
