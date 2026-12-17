import test from 'node:test';
import assert from 'node:assert/strict';
import {traitsFor,traitPicks,TRAIT_ITEMS,applyDynastyTraits} from '../factions/scripts/dynasty-traits.mjs';
test('особенности: старые фракции без выбора берут пункты по слоту', () => {
  assert.deepEqual(traitPicks({dynastySlot:'rt2'}), ['income','specialCap','noBaneblade']);
  const t=traitsFor({dynastySlot:'rt1'});
  assert.equal(t.armor,1); assert.equal(t.quality,5); assert.equal(t.heavyBonus,2); assert.ok(t.fort);
});
test('особенности: новая фракция без пунктов — особенностей нет, даже со слотом', () => {
  assert.equal(traitsFor({traitPicks:[],dynastySlot:'rt1'}), null);
});
test('особенности: пункты из разных династий складываются', () => {
  const t=traitsFor({traitPicks:['quality','income','ambush']});
  assert.equal(t.quality,5); assert.equal(t.income,300); assert.ok(t.ambush); assert.equal(t.armor,undefined);
  assert.equal(t.lines.length,3);
  const u=applyDynastyTraits({kind:'infantry',quality:35},t);
  assert.equal(u.quality,40); assert.equal(u.dynastyTraits,'custom');
});
test('особенности: не для орков и Хаоса', () => {
  assert.equal(traitsFor({factionType:'orks',traitPicks:['quality']}), null);
  assert.equal(TRAIT_ITEMS.length, 10);
});
