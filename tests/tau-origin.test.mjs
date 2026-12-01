import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers/equipment-world.mjs';
import {explorer} from '../core/catalog.mjs';
import {ORIGIN_ROWS,originBranches,originEffects,initialWounds} from '../origins/catalog.mjs';
import {applyOriginDerived} from '../origins/runtime.mjs';
import {xenosFate,xenosCheckOptions,xenosCheckEffects,TAU_APTITUDES} from '../origins/xenos.mjs';
import {withOriginAssets,withoutOriginAssets} from '../origins/assets.mjs';
import {activeTalents} from '../combat/actions.mjs';
import {trainedWith} from '../talents/model.mjs';

let serial=0;
globalThis.foundry={utils:{randomID:()=>`tau-${++serial}`}};
function actor(aptitude='Умелый охотник'){
  const system=explorer();
  system.bio.originPath.career.value='Воин Огня тау';
  const flags={koronus:{originConfirmed:{career:'Воин Огня тау'},originSelections:{career:{aptitude,mainGun:'rifle'}},originWoundsDie:3}};
  const a={system,flags,items:[],getFlag(namespace,key){return this.flags[namespace]?.[key]}};
  a._source={system:structuredClone(system)};
  return a;
}

test('Tau creation offers all six aptitudes and grants race, career, fixed fate and wounds',()=>{
  const a=actor();
  assert.ok(ORIGIN_ROWS.find(r=>r.key==='career').options.includes('Воин Огня тау'));
  assert.deepEqual(originBranches(a,'career').find(b=>b.id==='aptitude').options.slice(0,6).map(o=>o.label),TAU_APTITUDES);
  const origin=originEffects(a);
  assert.equal(origin.stats.weaponSkill,-5);
  assert.equal(origin.stats.agility,5);
  assert.equal(origin.stats.intelligence,5);
  assert.ok(origin.specialities.some(([group,id])=>group==='commonLore'&&id==='tauEmpire'));
  assert.ok(origin.talents.some(t=>t.name==='Владение оружием касты Огня'));
  assert.equal(xenosFate(a,NaN),1);
  assert.equal(initialWounds(a,3),9);
  a.system=structuredClone(a._source.system);
  applyOriginDerived(a);
  assert.equal(a.system.fate.max,1);
  assert.equal(a.system.wounds.max,9);
  assert.equal(a.system.skills.commonLore.specialities.tauEmpire.taken,true);
});

test('Tau possessions and their weight belong to the career and can be undone without touching other items',()=>{
  const a=actor();
  const kit=withOriginAssets(a,'career');
  assert.ok(kit.weapons.some(w=>w.name==='Импульсная винтовка'&&w.quality==='good'));
  assert.ok(kit.weapons.some(w=>w.name==='Импульсный пистолет'&&w.quality==='best'));
  assert.equal(kit.weapons.filter(w=>w.name==='Фотонная граната тау').length,3);
  assert.ok(kit.armorItems.some(i=>i.profileId==='tauCombatArmor'&&!i.equipped));
  assert.equal(kit.gear.find(i=>i.profileId==='tauPositionRelay').weight,4.5);
  assert.equal(kit.gear.find(i=>i.profileId==='tauBlackSunFilter').weight,0.5);
  assert.equal(trainedWith(a,kit.weapons.find(w=>w.name==='Импульсный пистолет')),true);
  kit.gear.push({id:'personal',name:'Личная вещь'});
  a.flags.koronus.combatData=kit;
  const cleared=withoutOriginAssets(a,'career');
  assert.equal(cleared.weapons.length,0);
  assert.equal(cleared.armorItems.length,0);
  assert.deepEqual(cleared.gear.map(i=>i.id),['personal']);
});

test('Tau conditional checks and activatable aptitude appear only while career is confirmed',()=>{
  const a=actor();
  assert.ok(activeTalents(a).some(t=>t.name==='Выявленная склонность (Умелый охотник)'&&t.activation==='full'));
  assert.ok(xenosCheckOptions(a,{skill:'commonLore',stat:'int'}).some(o=>o.id==='imperiumLore'));
  assert.ok(xenosCheckEffects(a,{skill:'commonLore',stat:'int',imperiumLore:true}).some(e=>e.value===-10));
  assert.ok(xenosCheckEffects(a,{stat:'bs',tauOrder:true,tauOrderDanger:true}).some(e=>e.value===30));
  assert.ok(!xenosCheckEffects(a,{stat:'bs',tauOrder:true,tauOrderDanger:true}).some(e=>e.value===10));
  a.flags.koronus.originConfirmed.career='';
  assert.ok(!activeTalents(a).some(t=>t.name.includes('Выявленная склонность')));
  assert.equal(xenosCheckEffects(a,{skill:'commonLore',stat:'int',imperiumLore:true}).length,0);
});
