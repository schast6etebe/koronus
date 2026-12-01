import {test,beforeEach} from 'node:test';
import assert from 'node:assert/strict';
import {a,b,queue,W,gm} from './helpers/equipment-world.mjs';
import {featureCheck} from '../features/runtime.mjs';
import {glowyBubbleCover,stalkerBloodActive,fearRatingOf,veteranReflexes} from '../talents/expansion.mjs';
import {veteranPilotTarget} from '../weapons/runtime.mjs';
import {modifiersFor,requireResolved} from '../features/model.mjs';
beforeEach(()=>{game.combat=null;game.user={...gm,targets:new Set()};});
test('Glowy Bubble: cover equal to PR against shots in combat; −30 Disguise',()=>{
  b.flags.koronus.talents={g:{name:'Светящийся пузырь'}};b.system.psy={rating:3};
  assert.equal(glowyBubbleCover(b,{kind:'ranged'}),0,'вне боя');
  game.combat={id:'x',started:true,round:1,turn:0};assert.equal(glowyBubbleCover(b,{kind:'ranged'}),3);assert.equal(glowyBubbleCover(b,{kind:'melee'}),0);
  assert.equal(requireResolved(modifiersFor(b,{skill:'disguise',stat:'fel'})).value,-30);
});
test('Blood of the Stalker adds a degree to successful stealth for the session',async()=>{
  a.flags.koronus.talents={k:{name:'Кровь охотника'}};const {useTalent}=await import('../talents/runtime.mjs');
  await useTalent(a,{id:'stalkerBlood'},'sb',gm);assert.ok(stalkerBloodActive(a,'concealment'));assert.ok(!stalkerBloodActive(a,'awareness'));
  a.system.skills.concealment={...(a.system.skills.concealment||{}),advance:1};queue.push(5);const log=W.createEventLog();const r=await featureCheck(a,{skill:'concealment'},log);
  assert.match(log.lines.join(' '),/Кровь охотника: \+1/);
});
test('Organic Machine adds a chosen mutation per rank',async()=>{
  a.flags.koronus.talents={o:{name:'Органическая машина'}};const {useTalent}=await import('../talents/runtime.mjs');
  await useTalent(a,{id:'organicMachine',choice:'Прочная шкура'},'om',gm);
  assert.ok((a.flags.koronus.extraMutations||[]).some(x=>x.name==='Прочная шкура'));
  await assert.rejects(()=>useTalent(a,{id:'organicMachine',choice:'Ночник'},'om2',gm),/уже сделаны/);
});
test('Ded Sneaky fear level and Veteran Reflexes need a battlesuit',()=>{
  a.flags.koronus.talents={f:{name:'Страх (2)'}};assert.equal(fearRatingOf(a),2);
  a.flags.koronus.talents={v:{name:'Рефлексы ветерана'}};assert.equal(veteranReflexes(a),false);
  a.flags.koronus.combatData.armorItems=[{id:'s',profileId:'tauXV8',equipped:true}];assert.equal(veteranReflexes(a),true);
  a.system.skills.pilot={...(a.system.skills.pilot||{}),specialities:{personal:{advance:1,taken:true}}};assert.equal(typeof veteranPilotTarget(a),'number');
});
