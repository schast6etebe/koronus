import test from 'node:test';
import assert from 'node:assert/strict';
import {buildActorEdit,ORIGIN_FIELDS} from '../scripts/edits.mjs';

function actorData() {return {characteristics:{weaponSkill:{base:35,advance:5,modifier:0}},
  skills:{awareness:{modifier:0,advance:10}},wounds:{value:10,max:15},
  fate:{value:2},fatigue:{value:0},corruption:0,insanity:0,psy:{rating:0},
  bio:{notes:'old',originPath:{homeWorld:{value:'Hive'},birthright:{value:'Noble'},legacy:{value:''}}}};}
test('writes base characteristic to native RT field, not to a module copy',()=>{
  assert.deepEqual(buildActorEdit(actorData(),'system.characteristics.weaponSkill.base','42'),{'system.characteristics.weaponSkill.base':42});
});
test('read-write native wounds, corruption, psy and skill modifier',()=>{
  const data=actorData();
  assert.deepEqual(buildActorEdit(data,'system.wounds.value','0'),{'system.wounds.value':0});
  assert.deepEqual(buildActorEdit(data,'system.insanity','15'),{'system.insanity':15});
  assert.deepEqual(buildActorEdit(data,'system.psy.rating','2'),{'system.psy.rating':2});
  assert.deepEqual(buildActorEdit(data,'system.skills.awareness.modifier','-10'),{'system.skills.awareness.modifier':-10});
});
test('writes original path and journal notes',()=>{
  assert.deepEqual(buildActorEdit(actorData(),'system.bio.originPath.homeWorld.value','Forge World'),{'system.bio.originPath.homeWorld.value':'Forge World'});
  assert.deepEqual(buildActorEdit(actorData(),'system.bio.notes','Logbook'),{'system.bio.notes':'Logbook'});
  assert.equal(ORIGIN_FIELDS.length,13) // 0.133.0: +5 шагов Only War;
  assert.deepEqual(buildActorEdit(actorData(),'system.bio.originPath.legacy.value','Ведьмина кровь'),{'system.bio.originPath.legacy.value':'Ведьмина кровь'});
});
test('missing data, bypass and overflows are rejected',()=>{
  const data=actorData();
  for(const path of ['system.skills.newSkill.modifier','system.experience.used','flags.gwcs.override','system.characteristics.weaponSkill.total','system.wounds.max','system.__proto__.x'])
    assert.throws(()=>buildActorEdit(data,path,10));
  assert.throws(()=>buildActorEdit(data,'system.wounds.value','x'));
  assert.throws(()=>buildActorEdit(data,'system.wounds.value','10.4'));
  assert.throws(()=>buildActorEdit(data,'system.wounds.value',Infinity));
  assert.throws(()=>buildActorEdit({},'system.wounds.value',3));
});
