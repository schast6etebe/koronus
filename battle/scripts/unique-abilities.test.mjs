import test from 'node:test';import assert from 'node:assert/strict';
import {abilityOf,attacksPerTurn,auraFor} from './unique-abilities.mjs';
const sb={templateId:'rogal-steel-bastion'},gl={templateId:'manibeg-golden-lions'},hb={templateId:'carreon-hematite-blade'};
test('двойная атака',()=>{assert.equal(attacksPerTurn(sb),2);assert.equal(attacksPerTurn(hb),2);assert.equal(attacksPerTurn(gl),1);assert.equal(attacksPerTurn({}),1);});
test('ауры: радиус, себя, не складываются',()=>{
  assert.deepEqual(auraFor([{unit:sb,distance:5,self:false}]),{damage:2,range:2,armor:0});
  assert.deepEqual(auraFor([{unit:sb,distance:0,self:true}]),{damage:2,range:2,armor:0});
  assert.deepEqual(auraFor([{unit:gl,distance:0,self:true}]),{damage:2,range:0,armor:0});
  assert.deepEqual(auraFor([{unit:gl,distance:0,self:true},{unit:sb,distance:2,self:false}]),{damage:2,range:2,armor:0});
  assert.deepEqual(auraFor([{unit:gl,distance:2,self:false}]),{damage:2,range:0,armor:1});
  assert.deepEqual(auraFor([{unit:gl,distance:4,self:false}]),{damage:0,range:0,armor:0});});
test('Гематитовый клинок',()=>{const a=abilityOf(hb);assert.equal(a.quality,55);assert.equal(a.vsInfantry,3);assert.ok(a.extraReaction&&a.shootEngaged);assert.equal(a.ward.reduce,3);});
