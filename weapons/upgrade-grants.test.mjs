import test from 'node:test';import assert from 'node:assert/strict';
import {grantedBy,effectiveIds} from './registry.mjs';
import * as U from './upgrades.mjs';
test('свойства от улучшений видны как полученные от улучшения',()=>{
  const w={kind:'melee',quality:'common',traits:[],upgrades:['orkSparkyBits']};
  assert.deepEqual(grantedBy(w,'shocking'),['orkSparkyBits']);assert.ok(effectiveIds(w).has('shocking'));
  assert.deepEqual(grantedBy({...w,upgrades:[]},'shocking'),[]);});
test('галочка «Орочье» открывает орочий обвес',()=>{
  const fn=Object.values(U).find(f=>typeof f==='function'&&/Орочий обвес/.test(f.toString()));
  const w={kind:'ranged',name:'Самоделка',quality:'common',traits:[],upgrades:[],weaponClass:'Лёгкое'};
  assert.match(String(fn(w,'orkBigBarrel')),/Орочий обвес/);
  assert.ok(!/Орочий обвес/.test(String(fn({...w,orkMade:true},'orkBigBarrel')||'')));});
