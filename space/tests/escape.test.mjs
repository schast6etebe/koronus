import {test} from 'node:test';
import assert from 'node:assert/strict';
import {escapeTurns} from '../rules.mjs';
test('escape turns grow with hull size',()=>{
  assert.equal(escapeTurns('raider'),1);assert.equal(escapeTurns('transport'),1);assert.equal(escapeTurns('frigate'),2);
  assert.equal(escapeTurns('lightCruiser'),3);assert.equal(escapeTurns('cruiser'),4);assert.equal(escapeTurns('grandCruiser'),4);assert.equal(escapeTurns('unknown'),4);
});
