import assert from 'node:assert/strict';
import {maxMorale,currentMorale,moraleRetreat,reactionReady,suppressionPenalty,makeUnit} from '../scripts/rules.mjs';

assert.equal(maxMorale(35,50),42.5);
assert.equal(currentMorale(35,50,50,0),42.5);
assert.equal(currentMorale(35,50,25,0),36.25);
assert.equal(currentMorale(35,50,25,6),30.25);
assert.equal(moraleRetreat(35,50,25,28),true);
assert.equal(moraleRetreat(35,50,25,27),false);
assert.equal(suppressionPenalty(1,false,true),3);
assert.equal(suppressionPenalty(3,true,true),6);
assert.equal(suppressionPenalty(3,false,false),0);
assert.equal(reactionReady({battleId:'b',usedOnActivation:0},'b',0),false);
assert.equal(reactionReady({battleId:'b',usedOnActivation:0},'b',1),true);
assert.equal(reactionReady({battleId:'b',usedOnActivation:0},'c',0),true);
assert.equal(makeUnit({quality:35,maxHp:50,hp:50}).moralePenalty,0);

const MOD='koronus';
const hooks=new Map(),events=[];
let panel=null;class App{ render(){panel=this;return this;} }
const actors=[],tokens=[];
const makeActor=(id,faction)=>{
  const unit=makeUnit({faction,kind:'infantry',personnel:500,quality:35,maxHp:50,hp:50,basePower:4,technology:'imperial',weapon:{name:'Автоган',range:5,penetration:0,bonus:0},gear:['Флак-броня']});
  const actor={id,name:id,unit,getFlag:(mod,key)=>mod===MOD&&key==='unit'?unit:null,setFlag:async(mod,key,next)=>Object.assign(unit,next)};
  actors.push(actor);return actor;
};
const makeToken=(actor,id,x)=>{
  const flags={};
  const document={id,actorId:actor.id,x,y:100,width:1,height:1,getFlag:(mod,key)=>flags[key],setFlag:async(mod,key,val)=>{flags[key]=val;}};
  const token={id,actor,name:actor.name,document,isVisible:true,controlled:false};
  tokens.push(token);return token;
};
const a1=makeToken(makeActor('a1','orks'),'t-a1',100);
const a2=makeToken(makeActor('a2','orks'),'t-a2',150);
const a3=makeToken(makeActor('a3','orks'),'t-a3',200);
const b=makeToken(makeActor('b','chaos'),'t-b',300);
const flags={battleActive:true,round:1,battleEvents:[],battleSetup:{sides:{a:{faction:'orks',name:'Orks'},b:{faction:'chaos',name:'Chaos'}},activeSide:'a',initiative:{winner:'a'},battleId:'battle-1',sideActivations:{a:0,b:0}},battleRoster:{a:['a1','a2','a3'],b:['b']}};
const scene={getFlag:(mod,key)=>flags[key],setFlag:async(mod,key,val)=>{flags[key]=val;},tokens:tokens.map(t=>t.document),regions:[]};
globalThis.canvas={ready:false,scene,grid:{size:100},tokens:{controlled:[a1],placeables:tokens}};
globalThis.game={koronus:{battle:{}},ready:false,user:{isGM:true,targets:new Set([b])},modules:new Map([[MOD,{api:null}]]),settings:{register(){},get:()=>false},keybindings:{register(){}},system:{id:'rogue-trader-3rd'}};
globalThis.foundry={utils:{randomID:()=>`event-${events.length}`},applications:{api:{ApplicationV2:App,HandlebarsApplicationMixin:Cls=>Cls,DialogV2:{confirm:async()=>true}}}};
globalThis.ui={notifications:{warn:()=>{},info:()=>{}}};
globalThis.Hooks={once:(name,fn)=>hooks.set(name,fn),on:(name,fn)=>hooks.set(name,fn)};
globalThis.ChatMessage={getSpeaker:()=>({}),create:async msg=>{events.push(msg);return msg;}};
globalThis.Roll=class {async evaluate(){return {total:6};}};
await import('../scripts/main.mjs');
hooks.get('init')();
const api=game.koronus.battle.api;
api.open();
async function shoot(attacker){
  canvas.tokens.controlled=[attacker];
  await panel.constructor.DEFAULT_OPTIONS.actions.attack.call(panel);
}
await shoot(a1);
assert.equal(b.actor.unit.hp,41,'first shot inflicts nine damage with armor 4');
assert.equal(a1.actor.unit.hp,41,'first attack receives automatic return fire');
assert.equal(b.actor.unit.moralePenalty,0,'reacting target has no suppression');
assert.equal(b.document.getFlag(MOD,'reaction').usedOnActivation,0);
assert.ok(flags.battleEvents.some(e=>e.kind==='reaction'));
await shoot(a2);
assert.equal(b.actor.unit.hp,32);
assert.equal(a2.actor.unit.hp,50,'cannot react twice');
assert.equal(b.actor.unit.moralePenalty,3);
await shoot(a3);
assert.equal(b.actor.unit.hp,23);
assert.equal(b.actor.unit.moralePenalty,6);
await panel.constructor.DEFAULT_OPTIONS.actions.nextSide.call(panel); // start B turn -> its reaction refreshes
assert.equal(flags.battleSetup.activeSide,'b');
assert.equal(flags.battleSetup.sideActivations.b,1);
await panel.constructor.DEFAULT_OPTIONS.actions.nextSide.call(panel); // start A turn
assert.equal(flags.battleSetup.activeSide,'a');
assert.equal(flags.round,2);
await shoot(a2);
assert.equal(a2.actor.unit.hp,47,'B reacts again with reduced damage due to its own casualties');
assert.equal(b.actor.unit.moralePenalty,6,'morale penalty is persistent');
assert.equal(b.document.getFlag(MOD,'reaction').usedOnActivation,1);
// GM can simulate a morale-breaking special effect and retains a notification/log.
foundry.applications.api.DialogV2.input=async()=>new Map([['penalty',100]]);
canvas.tokens.controlled=[b];
await panel.constructor.DEFAULT_OPTIONS.actions.setMorale.call(panel);
assert.equal(b.actor.unit.status,'routed','low morale turns a living squad into a routed squad');
assert.ok(flags.battleEvents.some(e=>e.kind==='rout'));
assert.equal(b.actor.unit.hp,14,'routing must not heal or kill the squad');
console.log('Morale math, response fire, side-based reset, fleeing and GM control tests passed');

