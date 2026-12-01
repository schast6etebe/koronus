import test from 'node:test';
import assert from 'node:assert/strict';
import {explorer} from '../core/catalog.mjs';
import {STAT_KEYS} from '../character/scripts/progression.mjs';
import {startingBases,racialStartingBonuses,draftRaceBonuses,startingCharacteristicUpdate,startingRollLines} from '../core/starting-characteristics.mjs';
import {applyOriginDerived} from '../origins/runtime.mjs';

const careers=['Вольный торговец','Архимилитант','Эксплоратор','Миссионер','Навигатор','Сенешаль','Пустотный волк','Великий астропат','Орксар','Круут-наёмник','Воин Огня тау'];
const expected={
  'Орксар':[35,15,35,30,20,15,20,20,15],
  'Круут-наёмник':[30,25,25,25,30,20,25,25,20],
  'Воин Огня тау':[20,25,20,25,30,30,25,25,25]
};
function actor(career){
  const system=explorer();system.bio.originPath.career.value=career;
  const flags={koronus:{originConfirmed:{career:''}}};
  return {system,_source:{system:structuredClone(system)},flags,getFlag(ns,key){return this.flags[ns]?.[key]}};
}

test('every player career uses its printed characteristic baselines',()=>{
  for(const career of careers){
    const values=Object.values(startingBases(career));
    assert.deepEqual(values,expected[career]||Array(9).fill(25),career);
    assert.deepEqual(Object.values(racialStartingBonuses(career)),values.filter(n=>n!==25).map(n=>n-25));
  }
});

test('first role selection rolls nine 2d10, then reuses the dice on role changes',async()=>{
  const oldRoll=globalThis.Roll;
  let n=0;
  globalThis.Roll=class{constructor(formula){assert.equal(formula,'2d10');}async evaluate(){this.total=2+(n++%19);return this;}};
  try{
    const a=actor('Воин Огня тау');
    a.system.characteristics.ballisticSkill.advance=10;
    const result=await startingCharacteristicUpdate(a);
    assert.equal(result.rolls.length,9);
    assert.equal(result.update['system.characteristics.weaponSkill.base'],27);
    assert.equal(result.update['system.characteristics.ballisticSkill.base'],28);
    assert.equal(result.update['flags.koronus.startingCharacteristicRolls'].fel,10);
    for(const [id,key] of Object.entries(STAT_KEYS))a.system.characteristics[key].base=result.update[`system.characteristics.${key}.base`];
    a.flags.koronus.startingCharacteristicRolls=result.dice;
    a._source.system=structuredClone(a.system);
    applyOriginDerived(a);
    assert.equal(a.system.characteristics.weaponSkill.base+a.system.characteristics.weaponSkill.modifier,22);
    assert.equal(a.system.characteristics.ballisticSkill.advance,10);
    assert.equal(startingRollLines(result.dice,'Воин Огня тау')[0],'Навык ближнего боя: 20 + 2 = 22');
    a.system.bio.originPath.career.value='Орксар';
    const switched=await startingCharacteristicUpdate(a);
    assert.equal(switched.kind,'saved');assert.equal(n,9);
    a._source.system.bio.originPath.career.value='Орксар';
    a.system=structuredClone(a._source.system);
    applyOriginDerived(a);
    assert.equal(a.system.characteristics.weaponSkill.base+a.system.characteristics.weaponSkill.modifier,37);
    assert.equal(a.system.characteristics.ballisticSkill.advance,10);
    a.flags.koronus.originConfirmed.career='Орксар';
    a.system=structuredClone(a._source.system);
    applyOriginDerived(a);
    assert.equal(a.system.characteristics.weaponSkill.base+a.system.characteristics.weaponSkill.modifier,37,'confirmation must not double the racial base');
    a.flags.koronus.originConfirmed.career='';
    a._source.system.bio.originPath.career.value='Навигатор';
    a.system=structuredClone(a._source.system);
    applyOriginDerived(a);
    assert.equal(a.system.characteristics.weaponSkill.base+a.system.characteristics.weaponSkill.modifier,27);
  }finally{globalThis.Roll=oldRoll;}
});

test('pre-existing custom characteristics are not erased on role selection',async()=>{
  const a=actor('Навигатор');a._source.system.characteristics.weaponSkill.base=36;
  const result=await startingCharacteristicUpdate(a);
  assert.equal(result.kind,'custom');
  assert.deepEqual(result.update,{});
  assert.deepEqual(draftRaceBonuses(a),{});
});

test('stored rolls repair untouched older bases without rolling again',async()=>{
  const a=actor('Орксар');
  for(const row of Object.values(a._source.system.characteristics))row.base=30;
  a.flags.koronus.startingCharacteristicRolls=Object.fromEntries(Object.keys(STAT_KEYS).map(id=>[id,7]));
  const result=await startingCharacteristicUpdate(a);
  assert.equal(result.kind,'restored');
  assert.equal(result.rolls.length,0);
  assert.equal(result.update['system.characteristics.weaponSkill.base'],32);
  assert.equal(startingRollLines(result.dice,'Орксар')[0],'Навык ближнего боя: 35 + 7 = 42');
});


test('career changes replace racial modifiers instead of accumulating old ones',()=>{
  const a=actor('Орксар');
  a._source.system.characteristics.weaponSkill.modifier=2; // unrelated permanent bonus
  a._source.system.characteristics.ballisticSkill.advance=10; // paid advancement
  a.system.characteristics.weaponSkill.modifier=2;
  a.system.characteristics.ballisticSkill.advance=10;
  a._source.system.bio.originPath.homeWorld.value='Мир смерти';
  a.system.bio.originPath.homeWorld.value='Мир смерти';
  a.flags.koronus.originConfirmed.homeWorld='Мир смерти';
  a.flags.koronus.originConfirmed.career='Орксар';
  const originalBases=Object.fromEntries(Object.entries(STAT_KEYS).map(([id,key])=>[id,a.system.characteristics[key].base]));
  const change=(career,confirmed='')=>{
    a.system.bio.originPath.career.value=career;
    a.flags.koronus.originConfirmed.career=confirmed;
    // Deliberately reuse prepared data, as happens during sequential updates.
    applyOriginDerived(a);
    assert.deepEqual(Object.fromEntries(Object.entries(STAT_KEYS).map(([id,key])=>[id,a.system.characteristics[key].base])),originalBases);
    assert.equal(a.system.characteristics.ballisticSkill.advance,10);
  };
  const modifiers=()=>Object.fromEntries(Object.entries(STAT_KEYS).map(([id,key])=>[id,a.system.characteristics[key].modifier]));

  change('Орксар','Орксар');
  assert.deepEqual(modifiers(),{ws:12,bs:-10,s:15,t:10,ag:-5,int:-10,per:-5,wp:-10,fel:-15});
  change('Круут-наёмник');
  assert.deepEqual(modifiers(),{ws:7,bs:0,s:5,t:5,ag:5,int:-5,per:0,wp:-5,fel:-10});
  applyOriginDerived(a); // rerendering an unconfirmed role must not add its bonus again
  assert.deepEqual(modifiers(),{ws:7,bs:0,s:5,t:5,ag:5,int:-5,per:0,wp:-5,fel:-10});
  change('Круут-наёмник','Круут-наёмник');
  assert.deepEqual(modifiers(),{ws:7,bs:0,s:5,t:5,ag:5,int:-5,per:0,wp:-5,fel:-10});
  change('Воин Огня тау');
  assert.deepEqual(modifiers(),{ws:-3,bs:0,s:0,t:5,ag:5,int:5,per:0,wp:-5,fel:-5});
  change('Вольный торговец');
  assert.deepEqual(modifiers(),{ws:2,bs:0,s:5,t:5,ag:0,int:0,per:0,wp:-5,fel:-5});
  change('Орксар');
  assert.deepEqual(modifiers(),{ws:12,bs:-10,s:15,t:10,ag:-5,int:-10,per:-5,wp:-10,fel:-15});
});
