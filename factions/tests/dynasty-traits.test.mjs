import test from 'node:test';
import assert from 'node:assert/strict';
import * as DT from '../scripts/dynasty-traits.mjs';
import * as G from '../scripts/ground.mjs';

test('Рогал: броня, пробитие, мастерство, ход техники', () => {
  const inf = DT.applyDynastyTraits({ kind: 'infantry', quality: 35, weapon: { penetration: 1 } }, 'rt1');
  assert.equal(inf.talents.doctrineArmor.value, 1); assert.equal(inf.weapon.penetration, 2); assert.equal(inf.quality, 40);
  const tank = DT.applyDynastyTraits({ kind: 'heavyTank', movement: 3, weapon: {} }, 'rt1');
  assert.equal(tank.talents.doctrineArmor.value, 2); assert.equal(tank.movement, 4);
  assert.equal(DT.applyDynastyTraits({ kind: 'infantry', quality: 35 }, 'rt2').quality, 35);
});
test('Манибег: без Гибельного клинка, не больше 5 специалистов, элита не в счёт', () => {
  const data = { factionType: 'rogue-trader', dynastySlot: 'rt2', resources: { supplyPoints: 10000 }, barracks: {} };
  assert.ok(!G.templateChoices(data).some(t => t.id === 'rt-baneblade'));
  const d = G.createDesign(data, { templateId: 'rt-heavy' }), e = G.addToRoster(data, d.id); G.setFree(data, e.id, false, { isGM: true });
  G.addUnits(data, e.id, 5); assert.throws(() => G.addUnits(data, e.id, 1), /не больше 5/);
  const g = G.createDesign(data, { templateId: 'rt-guard' }), ge = G.addToRoster(data, g.id); G.setFree(data, ge.id, false, { isGM: true }); G.addUnits(data, ge.id, 3);
  assert.equal(DT.traitsOf('rt2').income, 300);
});
