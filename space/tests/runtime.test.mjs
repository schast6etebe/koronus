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
test('space battle: setup, spawn, initiative, maneuver, broadside, finish writes back',async()=>{
  const A=faction('Династия','lunar',['marsBroadside','titanforgeBattery'],2),B=faction('Пираты','havoc',['marsMacro'],2);
  await R.spaceRequest('setup',{sides:{a:{journalId:A.j.id,fleetIds:[A.f.id]},b:{journalId:B.j.id,fleetIds:[B.f.id]}}});
  await R.spaceRequest('spawn',{});
  assert.equal(tokens.length,4);assert.equal(R.battleOf().state,'deploy');
  assert.equal(tokens[0].rotation,90);
  await R.spaceRequest('start',{});assert.equal(R.battleOf().state,'active');
  // Ставим пирата прямо по правому борту крейсера на 3 ПЕ.
  const cruiser=tokens[0],pirate=tokens.find(t=>R.shipState(t.actor).side==='b');
  cruiser.x=500;cruiser.y=500;cruiser.rotation=0;pirate.x=800;pirate.y=500;
  combat.turn=combat.combatants.findIndex(c=>c.tokenId===cruiser.id);
  rollQueue=[];await R.spaceRequest('maneuver',{actorId:cruiser.actorId,input:{full:false,maneuver:'standard',turn:0}});
  assert.equal(cruiser.y,500-200,'половинная скорость 2 ПЕ прямо');
  pirate.y=300;
  const s=R.shipState(cruiser.actor),broadside=s.components.find(c=>c.id==='marsBroadside'&&c.slot==='starboard')||s.components.find(c=>c.id==='marsBroadside');
  broadside.slot='starboard';await cruiser.actor.update({'flags.koronus.spaceShip':s});
  rollQueue=[10, 10,10,10, 10,10,10];
  await R.spaceRequest('fire',{actorId:cruiser.actorId,weapons:[broadside.uid],targetTokenId:pirate.id});
  const p=R.shipState(pirate.actor);
  assert.ok(p.hull<p.base.maxHull,'пират получил урон');
  assert.match(chat.at(-1).content,/Попаданий/);
  await assert.rejects(()=>R.spaceRequest('fire',{actorId:cruiser.actorId,weapons:[broadside.uid],targetTokenId:pirate.id}).then(()=>{if(/уже стрелял/.test(chat.at(-1).content))throw new Error('ok');}),/ok/);
  const hullAfter=p.hull;
  await R.spaceRequest('finish',{});
  assert.equal(tokens.length,0);assert.equal(actors.length,0);
  const ship=B.j.flags.koronus.data.shipyard.ships.find(x=>x.id===p.shipId);assert.equal(ship.hull,hullAfter);
});
test('boarding, hit and run, extended action and new weapon traits on the mocked table',async()=>{
  rollQueue=[];
  const A=faction('Абордажники','lunar',['barracks','pyros'],1),B=faction('Жертвы','sword',[],1);
  await R.spaceRequest('setup',{sides:{a:{journalId:A.j.id,fleetIds:[A.f.id]},b:{journalId:B.j.id,fleetIds:[B.f.id]}}});
  await R.spaceRequest('spawn',{});await R.spaceRequest('start',{});
  const me=tokens.find(t=>R.shipState(t.actor).side==='a'),foe=tokens.find(t=>R.shipState(t.actor).side==='b');
  me.x=500;me.y=500;me.rotation=0;foe.x=500;foe.y=200;
  combat.turn=combat.combatants.findIndex(c=>c.tokenId===me.id);
  // Длительное действие до манёвра: «Полный вперёд!» успешно с 2 ступенями.
  rollQueue=[10];await R.spaceRequest('extended',{actorId:me.actorId,action:'flankSpeed',skill:35,param:{}});
  assert.equal(R.shipState(me.actor).effects.flank,3);
  rollQueue=[];await R.spaceRequest('maneuver',{actorId:me.actorId,input:{full:false,maneuver:'standard',turn:0}});
  assert.equal(me.y,500-(2+3)*100);
  // Пирос: крит всегда «Пожар!».
  foe.y=me.y-200;
  const st=R.shipState(me.actor);st.crewRating=60;await me.actor.update({'flags.koronus.spaceShip':st});
  const pyros=st.components.find(c=>c.id==='pyros');
  rollQueue=[1, 10,10,10, 3,3];
  await R.spaceRequest('fire',{actorId:me.actorId,weapons:[pyros.uid],targetTokenId:foe.id});
  assert.ok(R.shipState(foe.actor).components.some(c=>c.state==='fire'),'инферно поджигает узел');
  // Абордаж вместо стрельбы невозможен после залпа.
  await assert.rejects(()=>R.spaceRequest('board',{actorId:me.actorId,targetTokenId:foe.id}),/заменяет стрельбу/);
  // «Ударил-отступил»: пилотирование успешно, схватка выиграна.
  rollQueue=[5, 5,90, 3,4];
  await R.spaceRequest('extended',{actorId:me.actorId,action:'hitRun',skill:40,param:{targetTokenId:foe.id}});
  assert.match(chat.at(-1).content,/Диверсия удалась/);
  await R.spaceRequest('finish',{});
});
test('boarding: grapple, end-of-round opposed Command, losers may surrender, captured ships leave the roster',async()=>{
  rollQueue=[];
  const A=faction('Штурм','lunar',['barracks'],1),B=faction('Купцы','wayfarer',[],1);
  await R.spaceRequest('setup',{sides:{a:{journalId:A.j.id,fleetIds:[A.f.id]},b:{journalId:B.j.id,fleetIds:[B.f.id]}}});
  await R.spaceRequest('spawn',{});await R.spaceRequest('start',{});
  const me=tokens.find(t=>R.shipState(t.actor).side==='a'),foe=tokens.find(t=>R.shipState(t.actor).side==='b');
  me.x=500;me.y=500;me.rotation=0;foe.x=600;foe.y=300;
  combat.turn=combat.combatants.findIndex(c=>c.tokenId===me.id);
  await R.spaceRequest('maneuver',{actorId:me.actorId,input:{full:false,maneuver:'standard',turn:0}});
  rollQueue=[1];await R.spaceRequest('board',{actorId:me.actorId,targetTokenId:foe.id});
  assert.equal(R.shipState(me.actor).boarding.with,foe.actorId);
  await assert.rejects(()=>R.spaceRequest('fire',{actorId:me.actorId,weapons:[],targetTokenId:foe.id}),/не может стрелять/);
  // Конец раунда: штурмующие 5 против 95, 10 ступеней → 10×(1к5 экипажа и духа), проверка духа 100 → сдача.
  rollQueue=[5,95,...Array(20).fill(1),100];
  combat.round=2;for(const h of hooks.updateCombat)await h(combat,{round:2});
  const loser=R.shipState(foe.actor);assert.ok(loser.captured);assert.ok(loser.crew<100);
  await R.spaceRequest('finish',{});
  const entry=B.j.flags.koronus.data.shipyard.roster[0];assert.equal(entry.count,0);assert.match(entry.log[0].reason,/захвачен/);
});
