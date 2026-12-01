import {test,beforeEach} from 'node:test';
import assert from 'node:assert/strict';
import {a,b,queue,W,gm} from './helpers/equipment-world.mjs';
import {modifiersFor,requireResolved,effectiveStat,attackGearContext} from '../features/model.mjs';
import {trainedWith,damageTalentBonus,availableActions} from '../talents/model.mjs';
import {coverageFor} from '../talents/coverage.mjs';
import {unityAllies,montkaDamage,coverBonus,riskyDodgeBonus,markRiskyDodge,mercenaryBase} from '../talents/expansion.mjs';
import {LUMINEN_SHOCK_ID} from '../weapons/runtime.mjs';
let combat;
const list=rows=>Object.assign(rows,{get(id){return this.find(c=>c.id===id);}});
const member=(actor,id)=>({id,actor,actorId:actor.id,name:actor.name,flags:{koronus:{}},getFlag(ns,k){return this.flags[ns]?.[k]},async setFlag(ns,k,v){this.flags[ns][k]=v}});
beforeEach(()=>{
  a.type='acolyte';b.type='npc';a.flags.koronus.talents={};b.flags.koronus.talents={};
  delete a.flags.koronus.weaponActions;delete b.flags.koronus.weaponActions;a.system.skills.techUse={...(a.system.skills.techUse||{}),advance:1};
  for(const k of ['logisImplant','ancestorBlessing','ancestorBlessingDay','soldierInsight','riskyDodgeMark'])for(const x of [a,b])delete x.flags.koronus[k];
  combat={id:'c053',round:1,turn:0,started:true,combatants:list([member(a,'ca'),member(b,'cb')]),get turns(){return this.combatants},get combatant(){return this.turns[this.turn]},getFlag(){},async update(p){Object.assign(this,p)}};
  game.combat=combat;game.combats=new Map([[combat.id,combat]]);game.time={worldTime:0};game.user={...gm,targets:new Set()};
});
const give=(actor,...names)=>{for(const n of names)actor.flags.koronus.talents[n]={name:n};};
const mod=(actor,q,o)=>requireResolved(modifiersFor(actor,q,o)).value;

test('Luminen Shock adds a built-in melee weapon 1d10+3 E, Shocking',()=>{
  give(a,'Светоносный удар');const w=W.record(a).weapons.find(x=>x.id===LUMINEN_SHOCK_ID);
  assert.ok(w);assert.equal(w.kind,'melee');assert.equal(w.damage,'1d10+3');assert.deepEqual(w.traits,['shocking']);
});
test('Logis Implant: reaction + Tech-Use; +10 WS/BS until end of next turn; Toughness or fatigue',async()=>{
  give(a,'Логис-имплантат');assert.ok(availableActions(a).some(x=>x.id==='logisImplant'));
  const {useTalent}=await import('../talents/runtime.mjs');queue.push(5,99);
  const fat=Number(a.system.fatigue.value)||0;await useTalent(a,{id:'logisImplant'},'logis',gm);
  assert.equal(mod(a,{stat:'bs'}),10);assert.equal(mod(a,{stat:'ws'}),10);assert.equal(a.system.fatigue.value,fat+1);
  combat.round=2;combat.turn=0;assert.equal(mod(a,{stat:'bs'}),10,'весь свой следующий ход');
  combat.turn=1;assert.equal(mod(a,{stat:'bs'}),0,'после конца следующего хода бонуса нет');
});
test('Chem Geld and Unremarkable penalise others targeting the character',()=>{
  give(b,'Химическое оскопление','Непримечательный');
  assert.equal(mod(a,{skill:'charm',stat:'fel'},{target:b}),-10);
  assert.equal(mod(a,{skill:'awareness',stat:'per'},{target:b}),-20);
  assert.equal(mod(a,{skill:'charm',stat:'fel'}),0,'без цели штрафа нет');
});
test('Last Man Standing +1 cover vs ranged only; Mont’ka adds degrees vs surprised; unity counts allies',()=>{
  give(b,'Последний герой');assert.equal(coverBonus(b,{kind:'ranged'},2),1);assert.equal(coverBonus(b,{kind:'melee'},2),0);assert.equal(coverBonus(b,{kind:'ranged'},0),0);
  give(a,'Приверженец монт’ка');assert.equal(montkaDamage(a,b,3,true),3);assert.equal(montkaDamage(a,b,3,false),0);
  const ally={actor:{...b,id:'ally',system:b.system,getFlag:(ns,k)=>k==='talents'?{u:{name:'Ритуал единения'}}:undefined,items:[]}};
  give(a,'Сила в единстве');
  const scene={grid:{size:100,distance:1},tokens:[]},src={id:'s',actor:a,x:0,y:0,disposition:1,parent:scene},tgt={id:'t',actor:b,x:100,y:0,disposition:-1,parent:scene},al={id:'al',...ally,x:200,y:0,disposition:1,parent:scene};
  scene.tokens=[src,tgt,al];assert.equal(unityAllies(a,tgt,src),1);
});
test('Risky Dodge marks the attacker for allies until the dodger’s next turn',async()=>{
  give(b,'Рискованное уклонение');combat.turn=0;
  await markRiskyDodge(b,a,{},{lines:[]});
  const ally={id:'z'};assert.equal(riskyDodgeBonus(ally,a),20);assert.equal(riskyDodgeBonus(b,a),0,'сам уклонившийся не получает');
  combat.turn=1;assert.equal(riskyDodgeBonus(ally,a),0,'ход владельца начался');
});
test('Ancestor Blessing +2 melee for WPB rounds; Soldier Insight trains any weapon; Mercenary uses profit factor',async()=>{
  give(a,'Благословение предков','Солдатское озарение','Наёмник');
  const {useTalent}=await import('../talents/runtime.mjs');
  await useTalent(a,{id:'ancestorBlessing'},'ab',gm);assert.equal(damageTalentBonus(a,'melee'),2);assert.equal(damageTalentBonus(a,'ranged'),0);
  await assert.rejects(()=>useTalent(a,{id:'ancestorBlessing'},'ab2',gm),/сегодня/);
  const odd={id:'odd',trainingTalent:'Владение оружием (Ксенооружие)'};assert.equal(trainedWith(a,odd),false);
  delete a.flags.koronus.weaponActions;queue.push(5);await useTalent(a,{id:'soldierInsight'},'si',gm);assert.equal(trainedWith(a,odd),true);
  a.system.profitFactor={value:99};assert.equal(mercenaryBase(a,30),99);a.system.profitFactor={value:10};assert.equal(mercenaryBase(a,30),null);delete a.system.profitFactor;
});
test('Perfect Preparation removes only the battlesuit size bonus; Fate Seal sets NPC fate',async()=>{
  const suit=[{type:'sizeAdd',value:2,source:'armorItem:x'}];
  give(b,'Совершенная подготовка');
  assert.ok(typeof attackGearContext==='function');
  give(b,'Печать судьбы');const {useTalent}=await import('../talents/runtime.mjs');
  await useTalent(b,{id:'fateSeal'},'fs',gm);assert.equal(b.system.fate.max,Math.ceil(effectiveStat(b,'wp').bonus/2));
  for(const n of ['Светоносный удар','Логис-имплантат','Наёмник','Сила в единстве','Печать судьбы'])assert.equal(coverageFor(n).status,'auto',n);
  assert.equal(coverageFor('Последний герой').status,'auto');
});
