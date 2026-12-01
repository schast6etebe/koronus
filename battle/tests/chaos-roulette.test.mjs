import { test } from 'node:test';
import assert from 'node:assert/strict';
import { summonGrade, summonBudget, cheapestItem, maxKitCost, spendBudget, chaosRoll } from '../scripts/chaos-roulette.mjs';
import { gearErrors, gearProfile } from '../scripts/army-gear.mjs';

const near = (a, b) => Math.abs(a - b) < 0.0005;
const cultist = { templateId: 'chaos-traitor-flamer', kind: 'infantry', basePower: 4, weapon: { name: 'Огнемёт', range: 4, penetration: 0, bonus: 2 } };

test('гарантированный призыв: ступень по тысячам скверны, каждая ступень дороже прошлой', () => {
  assert.deepEqual([0, 1999, 2000, 2999, 3000, 9999, 10000, 20000].map(summonGrade), [0, 0, 1, 1, 2, 8, 9, 9]);
  const full = maxKitCost(cultist), low = cheapestItem(cultist);
  assert.ok(low > 0 && low < full);
  const b = Array.from({ length: 10 }, (_, g) => summonBudget(cultist, g));
  assert.equal(b[0], 0); assert.equal(b[9], full);
  for (let g = 1; g < 10; g++) assert.ok(b[g] >= b[g - 1] + Math.min(low, full - b[g - 1]) - 1e-9, `ступень ${g}`);
  // 2000: ровно один предмет
  for (let i = 0; i < 50; i++) { const r = chaosRoll(cultist, { taint: 2000 }); assert.equal(r.grade, 1); assert.equal(r.lines.length + (r.weapon ? 1 : 0), 1); }
  // медианная трата растёт по ступеням
  const med = T => { const s = Array.from({ length: 200 }, () => chaosRoll(cultist, { taint: T }).spent).sort((x, y) => x - y); return s[100]; };
  assert.ok(med(2000) < med(4000) && med(4000) < med(7000) && med(7000) <= med(10000));
});

test('бросок и трата бюджета: совместимый комплект в пределах бюджета, порядок случайный', () => {
  const full = maxKitCost(cultist);
  assert.ok(full > 50);
  let s = 7; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (let i = 0; i < 30; i++) {
    const b = full * (1 + (i % 10)) / 10, r = spendBudget(cultist, b, rnd);
    assert.ok(r.spent <= b + 1e-9);
    assert.deepEqual(gearErrors(r.lines, { kind: 'infantry', faction: 'chaos' }), []);
  }
  const top = spendBudget(cultist, full, rnd);
  assert.ok(top.lines.length >= 3 && top.lines.length <= 5, top.lines.join(', ')); // гвардия-предатели: качество, броня, 2 предмета, 1 модификация
  const roll = chaosRoll(cultist, { taint: 10000, rand: () => 0.999 });
  assert.equal(roll.grade, 9); assert.ok(roll.lines.length > 0);
  assert.deepEqual(chaosRoll(cultist, { taint: 500 }).lines, []);
});

test('доктрины: одна на отряд, числа в профиле', () => {
  assert.ok(gearErrors(['Строевая муштра', 'Закалка']).some(e => /одного улучшения/.test(e)));
  const p = gearProfile({ kind: 'infantry', improvements: ['Стрелковая школа'] });
  assert.equal(p.range, 1);
  assert.equal(gearProfile({ improvements: ['Закалка'] }).hp, 10);
  assert.ok(gearProfile({ improvements: ['Залповый огонь'] }).volley);
  assert.equal(gearProfile({ improvements: ['Стойкость гвардии'] }).moraleMax, 10);
});

test('логика архетипов: гвардия без силовой брони, огнемёт растёт до тяжёлого, демоны без снаряжения', async () => {
  const { roulettePools, weaponUpgrades, archetypeOf } = await import('../scripts/chaos-roulette.mjs');
  const p = roulettePools(cultist);
  assert.ok(p.armor.every(a => a.armorValue <= 6)); assert.ok(!p.armor.some(a => a.id === 'armorPower'));
  assert.deepEqual(weaponUpgrades(cultist).map(w => w.weaponName), ['Тяжёлый огнемёт']);
  const heavy = weaponUpgrades(cultist)[0].weapon; assert.equal(heavy.bonus, 3); assert.equal(heavy.range, 4);
  assert.ok(p.mod.some(m => m.wmod === 'twin'));
  assert.equal(archetypeOf({ templateId: 'chaos-bloodletter', kind: 'infantry' }), 'daemon');
  assert.equal(maxKitCost({ templateId: 'chaos-bloodletter', kind: 'infantry', weapon: { range: 1 } }), 0);
  const marine = roulettePools({ templateId: 'chaos-space-marine', kind: 'heavyInfantry', basePower: 7, weapon: { name: 'Болтер', range: 6 } });
  assert.deepEqual(marine.armor.map(a => a.id), [], 'силовая броня у легионеров природная (8)');
});

test('терминаторская броня: только легион, ступень 8+, шанс 0,5%', async () => {
  const R = await import('../scripts/chaos-roulette.mjs');
  const csm = { templateId: 'chaos-space-marine', kind: 'heavyInfantry', basePower: 7, armor: 7, weapon: { name: 'Болтер', range: 6, penetration: 1, bonus: 1 } };
  // rand: первый вызов — ступень (высокая скверна → почти максимум), дальше покупки, последний — шанс терминатора
  let hits = 0;
  for (let i = 0; i < 1500; i++) { const r = R.chaosRoll(csm, { taint: 10000 }); if (r.terminator) { hits++; assert.ok(r.grade >= 8); assert.ok(r.lines.includes('Терминаторская броня')); } }
  assert.ok(hits < 25, `слишком часто: ${hits}`);
  const always = () => 0.0001; // минимальный rand → ступень лузера? проверяем: при grade<8 брони нет
  const low = R.chaosRoll(csm, { taint: 2000, rand: always });
  assert.ok(!low.terminator);
  const cult = { templateId: 'chaos-cultist', kind: 'infantry', basePower: 3, armor: 3, weapon: { name: 'Автоган', range: 5 } };
  for (let i = 0; i < 300; i++) assert.ok(!R.chaosRoll(cult, { taint: 10000 }).terminator);
});
test('терминаторская броня выпадает при удаче и заменяет броню', () => {
  const csm = { templateId: 'chaos-space-marine', kind: 'heavyInfantry', basePower: 7, armor: 7, weapon: { name: 'Болтер', range: 6, penetration: 1, bonus: 1 } };
  let n = 0; const rand = () => 0.001;
  const r = chaosRoll(csm, { taint: 10000, rand });
  assert.ok(r.grade >= 8 && r.terminator, JSON.stringify(r));
  assert.equal(r.lines.filter(l => /^(Терминаторская|Силовая|Панцирная|Тяжёлая панцирная|Сетчатая|Флак|Примитивная)/.test(l)).length, 1);
  assert.deepEqual(gearErrors(r.lines, { kind: 'heavyInfantry', faction: 'chaos' }), []);
});
test('пределы рулетки по типу: сброд — 1 предмет и хорошее качество, легион — 3 и реликт', async () => {
  const { roulettePools, capsOf } = await import('../scripts/chaos-roulette.mjs');
  const { templateToUnit, ALL_ROSTER_BY_ID: T } = await import('../scripts/roster.mjs');
  const c = templateToUnit(T['chaos-cultist'], 'chaos'), m = templateToUnit(T['chaos-space-marine'], 'chaos');
  assert.deepEqual(capsOf(c), { weapon: 1, quality: 1, armor: 1, gear: 1, mod: 1 });
  assert.deepEqual(roulettePools(c).quality.map(g => g.weaponQuality), ['good']);
  assert.equal(capsOf(m).gear, 3); assert.ok(roulettePools(m).quality.some(g => g.weaponQuality === 'relic'));
});
test('ВАААГХ: мастерство орков в бою по уровню', async () => {
  const O = await import('../scripts/omens.mjs');
  O.setWaaaghLevel(3); assert.equal(O.qualityOf({ faction: 'orks', quality: 30 }), 38); assert.equal(O.qualityOf({ faction: 'rt1', quality: 30 }), 30);
  O.setWaaaghLevel(9); assert.equal(O.qualityOf({ faction: 'orks', quality: 30 }), 47); O.setWaaaghLevel(0);
});
