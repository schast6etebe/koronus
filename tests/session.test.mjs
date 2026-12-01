import {test,beforeEach} from 'node:test';
import assert from 'node:assert/strict';
import {a,b,queue,W,gm} from './helpers/equipment-world.mjs';
import {currentSession,sessionUsed,markSessionUse,restoreSessionUse,borrowedTalents,dreamArmed} from '../talents/session.mjs';
import {hasTalent} from '../talents/model.mjs';
import {featureCheck} from '../features/runtime.mjs';
let session=1;
beforeEach(()=>{session=1;const old=game.settings;game.settings={...old,get:(ns,k)=>ns==='koronus'&&k==='session'?session:old?.get?.(ns,k),set:async(ns,k,v)=>{if(k==='session')session=v;}};game.combat=null;game.time.worldTime=0;});
test('session resources reset with a new session and can be restored by the GM',async()=>{
  assert.equal(currentSession(),1);await markSessionUse(a,'techTriumph');assert.ok(sessionUsed(a,'techTriumph'));
  session=2;assert.ok(!sessionUsed(a,'techTriumph'));session=1;await restoreSessionUse(a,'techTriumph');assert.ok(!sessionUsed(a,'techTriumph'));
});
test('borrowed talents last for the session only',async()=>{
  await a.setFlag('koronus','borrowedTalents',[{name:'Бесстрашие',from:'B',session:1}]);
  assert.ok(hasTalent(a,'Бесстрашие'));session=2;assert.ok(!hasTalent(a,'Бесстрашие'));
});
test('prophetic dream: armed reroll fires once on a failed test',async()=>{
  a.flags.koronus.talents={d:{name:'Пророческие сны'}};
  const {useTalent}=await import('../talents/runtime.mjs');
  await useTalent(a,{id:'propheticDream'},'d1',gm);await useTalent(a,{id:'propheticDream'},'d2',gm);assert.ok(dreamArmed(a));
  queue.push(99,1);const log=W.createEventLog();const r=await featureCheck(a,{stat:'wp'},log);
  assert.equal(r.success,true);assert.match(log.lines.join(' '),/Пророческие сны/);assert.ok(!dreamArmed(a));
  game.time.worldTime=90000;await useTalent(a,{id:'propheticDream'},'d3',gm);assert.ok(!dreamArmed(a),'новый сон, ещё не взведён');
});
test('tech triumph raises weapon quality once per session',async()=>{
  a.flags.koronus.talents={t:{name:'Торжество технологий'}};a.system.skills.techUse={...(a.system.skills.techUse||{}),advance:3};
  a.flags.koronus.combatData.weapons=[{id:'w1',name:'Лазган',kind:'ranged',quality:'common',traits:[],modes:{single:true},shots:{}}];
  const {useTalent}=await import('../talents/runtime.mjs');queue.push(1);
  await useTalent(a,{id:'techTriumph',weaponId:'w1'},'t1',gm);assert.equal(W.record(a).weapons[0].quality,'good');
  await assert.rejects(()=>useTalent(a,{id:'techTriumph',weaponId:'w1'},'t2',gm),/сессии/);
});
