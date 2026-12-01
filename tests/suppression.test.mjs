import {test,beforeEach} from 'node:test';
import assert from 'node:assert/strict';
import {a,b,ta,tb,queue,W,makeActor,makeToken} from './helpers/equipment-world.mjs';
import {newWeapon} from '../character/scripts/combat.mjs';
import {suppressionAction,pinnedActionLimit,pinningRecovery,canSuppress,inSuppressionCone} from '../combat/suppression.mjs';
import {hasCondition} from '../weapons/states.mjs';
import {modifiersFor,requireResolved} from '../features/model.mjs';
let combat,mg;
const list=rows=>Object.assign(rows,{get(id){return this.find(c=>c.id===id);}});
const member=(actor,id)=>({id,actor,actorId:actor.id,name:actor.name,flags:{koronus:{}},getFlag(ns,k){return this.flags[ns]?.[k]},async setFlag(ns,k,v){this.flags[ns][k]=v}});
beforeEach(()=>{
  combat={id:'cs',round:1,turn:0,started:true,combatants:list([member(a,'ca'),member(b,'cb')]),get turns(){return this.combatants},get combatant(){return this.turns[this.turn]},getFlag(){},async setFlag(){},async update(p){Object.assign(this,p)}};
  game.combat=combat;game.combats=new Map([[combat.id,combat]]);
  mg={...newWeapon('mg','ranged'),name:'Автомат',weaponClass:'Основное',equipped:true,carried:true,trained:true,range:30,ammo:100,ammoMax:100,damage:'1d10+3',mode:'single',modes:{single:true,semi:true,auto:true},shots:{semi:3,auto:10}};
  a.flags.koronus.combatData.weapons=[mg];
});
test('cone is 45 degrees toward the aim point',()=>{
  const o={x:0,y:0},aim={x:100,y:0};
  assert.ok(inSuppressionCone({x:500,y:150},o,aim,1000));assert.ok(!inSuppressionCone({x:500,y:300},o,aim,1000));assert.ok(!inSuppressionCone({x:-100,y:0},o,aim,1000));
  assert.ok(canSuppress(mg));assert.ok(!canSuppress({...mg,modes:{single:true}}));
});
test('suppressing fire: full action, burst ammo, −20 BS, failed −20 WP pins the target',async()=>{
  queue.push(90,99);
  const out=await suppressionAction(a,{weaponId:'mg',source:ta.uuid,target:tb.uuid},'ev');
  const text=out.lines.join(' ');
  assert.match(text,/область 45°/);assert.match(text,/−20/);
  assert.equal(W.record(a).weapons[0].ammo,90);
  assert.ok(hasCondition(b,'pinned'),text);
  assert.equal(pinnedActionLimit(b),1);
  assert.equal(requireResolved(modifiersFor(b,{stat:'bs'})).value,-20);
  await assert.rejects(()=>suppressionAction(a,{weaponId:'mg',source:ta.uuid,target:tb.uuid},'ev2'),/Атака|действия/);
});
test('narrative suppression uses picked participants; Last Man Standing ignores basic weapons',async()=>{
  b.flags.koronus.talents={l:{name:'Последний герой'}};queue.push(90);
  const out=await suppressionAction(a,{weaponId:'mg',narrativeTargets:[b.uuid]},'ev');
  assert.match(out.lines.join(' '),/Последний герой/);assert.ok(!hasCondition(b,'pinned'));
});
test('pinned character recovers with a WP test at the end of the turn, +30 if not shot at',async()=>{
  queue.push(90,99);await suppressionAction(a,{weaponId:'mg',source:ta.uuid,target:tb.uuid},'ev');
  const log=W.createEventLog();queue.push(1);assert.equal(await pinningRecovery(b,log,combat),true);assert.ok(!hasCondition(b,'pinned'));
});
