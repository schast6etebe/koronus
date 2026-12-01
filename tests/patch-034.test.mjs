import test from 'node:test';
import assert from 'node:assert/strict';
import {explorer} from '../core/catalog.mjs';
import {startingCharacteristicUpdate} from '../core/starting-characteristics.mjs';
import {newWeapon,weaponModifier} from '../character/scripts/combat.mjs';
import {attackModifier} from '../weapons/rules.mjs';
import {manualParryTarget} from '../weapons/manual-parry.mjs';
import {statusFigure} from '../defenses/armor.mjs';

const actor=()=>({system:explorer(),flags:{koronus:{}},getFlag(ns,key){return this.flags[ns]?.[key]}});

test('a new human sheet starts at 25 and career rolling accepts both new and older untouched defaults',async()=>{
  const original=globalThis.Roll;
  globalThis.Roll=class{async evaluate(){return {total:7}}};
  try{
    for(const oldBase of [25,30]){
      const a=actor();for(const row of Object.values(a.system.characteristics))row.base=oldBase;
      a._source={system:structuredClone(a.system)};
      const result=await startingCharacteristicUpdate(a);
      assert.equal(result.kind,'rolled');
      assert.equal(Object.keys(result.update).filter(key=>key.endsWith('.base')).length,9);
      assert.equal(result.update['system.characteristics.weaponSkill.base'],32);
    }
    assert.ok(Object.values(explorer().characteristics).every(row=>row.base===25));
  }finally{globalThis.Roll=original;}
});

test('attack uses a per-roll GM bonus up to 100 while ignoring saved weapon modifier fields',()=>{
  const gun={...newWeapon('p'),weaponClass:'Основное',range:30,mode:'single',modifier:50,modifiers:[{name:'старый',value:20}],customParameters:{attack:10}};
  assert.equal(weaponModifier(gun),0);
  assert.equal(attackModifier(gun,{distance:30,trained:true,braced:true,modifier:100}),100);
});

test('manual parry target needs no token and includes the held weapon properties',()=>{
  const a=actor(),sword={...newWeapon('s','melee'),traits:['balanced','defensive'],equipped:true,weaponClass:'Холодное'};
  const result=manualParryTarget(a,sword,10);
  assert.equal(result.base,25);
  assert.equal(result.weaponBonus,25);
  assert.equal(result.target,60);
  assert.equal(manualParryTarget(a,sword,150).gm,100);
});

test('protection figure distinguishes active, disabled and overloaded fields alongside armor zones',()=>{
  const zones=['head','body','leftArm','rightArm','leftLeg','rightLeg'].map(id=>({id,name:id,rating:4}));
  const active=statusFigure(zones,[1,4,7],3,{active:true,carried:true,rating:45},50);
  assert.equal((active.match(/<title>/g)||[]).length,6);
  assert.match(active,/ПОЛЕ: АКТИВНО · 45/);
  assert.match(active,/БВ 3 \+ броня 4 = 7/);
  assert.match(statusFigure(zones,[1,4,7],3,{active:false,overloaded:true,rating:45}),/ПОЛЕ: ПЕРЕГРУЗКА/);
  assert.match(statusFigure(zones,[1,4,7],3,{active:false,rating:45}),/ПОЛЕ: ВЫКЛЮЧЕНО/);
});
