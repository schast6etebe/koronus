import {test,beforeEach} from 'node:test';
import assert from 'node:assert/strict';
import {a,b,ta,tb,queue,W,gm} from './helpers/equipment-world.mjs';
import {featureCheck} from '../features/runtime.mjs';
import {talentEntries} from '../talents/model.mjs';
import {freeDisengage} from '../talents/group.mjs';
beforeEach(()=>{game.combat=null;game.user={...gm,targets:new Set()};a.system.skills.charm={...(a.system.skills.charm||{}),advance:1};});
test('Litany of Hate passes the speaker’s Hatred to targeted allies for the session',async()=>{
  a.flags.koronus.talents={l:{name:'Литания ненависти'},h:{name:'Ненависть (Орки)'}};
  game.user.targets=new Set([tb]);queue.push(5);
  const {useTalent}=await import('../talents/runtime.mjs');const out=await useTalent(a,{id:'litanyHate'},'lh',gm);
  assert.ok(talentEntries(b).some(t=>t.base==='ненависть'&&t.spec==='орки'),out.lines.join(' '));
});
test('Air of Authority and Master Orator report audience size on success',async()=>{
  a.flags.koronus.talents={x:{name:'Аура власти'},y:{name:'Мастер-оратор'}};a.system.skills.command={...(a.system.skills.command||{}),advance:1};
  queue.push(5,4);const log=W.createEventLog();await featureCheck(a,{skill:'command'},log);
  const t=log.lines.join(' ');assert.match(t,/Аура власти: приказ действует на \d+/);assert.match(t,/вдесятеро/);
});
test('Tactical Flexibility grants a free disengage this round',async()=>{
  a.flags.koronus.talents={t:{name:'Тактическая гибкость'}};a.system.skills.scholasticLore={...(a.system.skills.scholasticLore||{}),advance:1};
  const list=rows=>Object.assign(rows,{get(id){return this.find(c=>c.id===id);}});
  const m=(actor,id)=>({id,actor,actorId:actor.id,flags:{koronus:{}},getFlag(){},async setFlag(){}});
  game.combat={id:'cg',round:2,turn:0,started:true,combatants:list([m(a,'ca'),m(b,'cb')]),get turns(){return this.combatants},get combatant(){return this.turns[this.turn]},getFlag(){},async setFlag(){}};
  queue.push(5);const {useTalent}=await import('../talents/runtime.mjs');await useTalent(a,{id:'tacticalFlex'},'tf',gm);
  assert.ok(freeDisengage(a));game.combat.round=3;assert.ok(!freeDisengage(a));
});
