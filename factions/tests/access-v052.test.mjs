import test from 'node:test';
import assert from 'node:assert/strict';
import {restrictedFactionChanges} from '../scripts/access.mjs';
test('GM-only fields protected, ordinary lore records remain editable',()=>{
  const before={orkMechanics:{waaaghLevel:7},chaosMechanics:{taintLevel:3000},diplomacy:[],specialRules:'old',chronicles:[]};
  assert.deepEqual(restrictedFactionChanges(before,{orkMechanics:{waaaghLevel:6}}),['orkMechanics']);
  assert.deepEqual(restrictedFactionChanges(before,{chaosMechanics:{taintLevel:5000}}),['chaosMechanics']);
  assert.deepEqual(restrictedFactionChanges(before,{specialRules:'new',chronicles:[{text:'hello'}]}),[]);
});
