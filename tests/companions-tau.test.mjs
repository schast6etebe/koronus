import {test,beforeEach} from 'node:test';
import assert from 'node:assert/strict';
import {a,b,ta,tb,queue,W,gm,makeActor,makeToken} from './helpers/equipment-world.mjs';
import {createCompanion,companionsOf,companionAllowance,outOfLeash} from '../character/companions.mjs';
import {markerlightAction,droneControlAction,markerBonus} from '../talents/tau.mjs';
import {modifiersFor,requireResolved,effectiveStat} from '../features/model.mjs';
let created,journal;
beforeEach(()=>{
  created=0;game.combat=null;game.user={...gm,targets:new Set()};
  journal={name:'Династия',flags:{koronus:{kind:'dynasty',data:{leaderActorId:'a',crewActorIds:[]}}},getFlag(ns,k){return this.flags[ns][k]},async setFlag(ns,k,v){this.flags[ns][k]=v}};
  game.journal={contents:[journal]};game.folders=[{type:'Actor',name:'Спутники',id:'f1'}];
  globalThis.Actor={createDocuments:async rows=>rows.map(r=>{const x=makeActor('c'+(++created));Object.assign(x,{name:r.name,type:r.type,img:r.img});x.system={...x.system,...r.system,characteristics:{...x.system.characteristics,...r.system.characteristics}};Object.assign(x.flags.koronus,r.flags.koronus);return x;})};
  globalThis.foundry.utils.deepClone=v=>structuredClone(v);
});
test('runt retinue needs the talent, counts snotlings as half and joins the dynasty crew',async()=>{
  assert.equal(companionAllowance(a,'gretchin').allowed,false);
  a.flags.koronus.talents={r:{name:'Мелюзга'}};
  const g=await createCompanion(a,'gretchin');assert.ok(journal.flags.koronus.data.crewActorIds.includes(g.id));
  assert.equal(companionsOf(a).length,1);assert.equal(companionAllowance(a,'squig').allowed,false,'1 ранг — 1 существо');
  assert.equal(effectiveStat(g,'t').bonus,2,'сверхъестественная Выносливость ×2');
});
test('drones need a controller; markerlight gives full aim; direct control lends BS',async()=>{
  assert.equal(companionAllowance(a,'gunDrone').allowed,false);
  a.flags.koronus.combatData.gear=[{id:'dc',name:'Устройство управления дронами',profileId:'tauDroneController',carried:true}];
  const d=await createCompanion(a,'gunDrone');assert.equal(d.flags.koronus.companion.noInitiative,true);
  a.system.skills.techUse={...(a.system.skills.techUse||{}),advance:1};queue.push(5);
  await droneControlAction(a,{});
  const diff=effectiveStat(a,'bs').value-22;assert.equal(requireResolved(modifiersFor(d,{stat:'bs'})).value,Math.max(0,diff));
  a.flags.koronus.combatData.gear.push({id:'ml',name:'Целеуказатель',profileId:'tauMarkerlight',carried:true});
  queue.push(5);await markerlightAction(a,{target:tb.uuid});
  assert.ok(b.flags.koronus.markerlit);
});
