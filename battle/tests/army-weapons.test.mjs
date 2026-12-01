import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WEAPONS, findWeapon, weaponProfile, weaponPen, rollWeapon, strikeMods, hitEffects, fragSplash, blastCells } from '../scripts/army-weapons.mjs';
import { gearErrors, gearProfile, findGear } from '../scripts/army-gear.mjs';

const unit = (weapon, gear = [], extra = {}) => ({ kind: 'infantry', weapon: { range: 5, ...weapon }, gear, ...extra });
const seq = arr => { let i = 0; return () => arr[i++]; };

test('каталог: 77 видов оружия, поиск по названию и псевдониму', () => {
  assert.equal(WEAPONS.length, 77);
  assert.equal(findWeapon('лаз-карабин').name, 'Лазган');
  assert.equal(findWeapon('Болтер мастерской работы').name, 'Болтер');
  assert.equal(findWeapon('Неведомая хрень'), null);
  for (const w of WEAPONS) assert.ok(w.features.every(Boolean), w.name);
});

test('качество: плохое d9 + Ненадёжное, с Надёжным снимаются; хорошее даёт Надёжное; лучшее d12', () => {
  const poorLas = weaponProfile(unit({ name: 'Лазган' }, ['Плохое качество оружия']));
  assert.equal(poorLas.die, 9); assert.ok(!poorLas.features.has('reliable')); assert.ok(!poorLas.features.has('unreliable'));
  const poorAuto = weaponProfile(unit({ name: 'Автоган' }, ['Плохое качество оружия']));
  assert.ok(poorAuto.features.has('unreliable'));
  const careAuto = weaponProfile(unit({ name: 'Автоган' }, ['Плохое качество оружия', 'Полковой уход']));
  assert.equal(careAuto.die, 9); assert.ok(!careAuto.features.has('unreliable'));
  const goodAuto = weaponProfile(unit({ name: 'Автоган' }, ['Хорошее качество оружия']));
  assert.equal(goodAuto.reroll, 1);
  const goodLas = weaponProfile(unit({ name: 'Лазган' }, ['Хорошее качество оружия']));
  assert.equal(goodLas.reroll, 2);
  const goodShoota = weaponProfile(unit({ name: 'Шута' }, ['Хорошее качество оружия']));
  assert.ok(!goodShoota.features.has('unreliable'));
  const best = weaponProfile(unit({ name: 'Плазмаган' }, ['Лучшее качество оружия']));
  assert.equal(best.die, 12); assert.ok(best.features.has('reliable'));
});

test('модификации: гиро снимает Тяжёлое и +1 дальность, спаренные — +1 урон и Тяжёлое, монозаточка', () => {
  const gyro = weaponProfile(unit({ name: 'Тяжёлый болтер' }, ['Гиростабилизатор']));
  assert.ok(!gyro.features.has('heavy')); assert.equal(gyro.rangeBonus, 1);
  const twin = weaponProfile(unit({ name: 'Лазган' }, ['Спаренные стволы']));
  assert.ok(twin.features.has('heavy')); assert.equal(twin.damageBonus, 1);
  const prim = weaponProfile(unit({ name: 'Копьё', range: 1 }));
  assert.equal(weaponPen(2, prim), 0);
  const mono = weaponProfile(unit({ name: 'Копьё', range: 1 }, ['Монозаточка']));
  assert.equal(weaponPen(0, mono), 1);
  assert.ok(weaponProfile(unit({ name: 'Лазган', range: 6 }, ['Оптический прицел'])).features.has('accurate'));
  assert.ok(weaponProfile(unit({ name: 'Импульсное ружьё' })).damageBonus === 1);
  assert.equal(weaponProfile(unit({ name: 'Болтер' }, ['Хеллфайр'])).penBonus, 1);
});

test('бросок: Надёжное перебрасывает 1, Шквал берёт больший, Ненадёжное — осечка, Перегрев', async () => {
  const las = weaponProfile(unit({ name: 'Лазган' }));
  let r = await rollWeapon(las, seq([1, 7]));
  assert.deepEqual([r.die, r.rolls], [7, [1, 7]]);
  const storm = weaponProfile(unit({ name: 'Штурм-болтер' }));
  r = await rollWeapon(storm, seq([3, 8]));
  assert.equal(r.die, 8);
  r = await rollWeapon(weaponProfile(unit({ name: 'Слага' })), seq([1]));
  assert.ok(r.misfire);
  r = await rollWeapon(weaponProfile(unit({ name: 'Плазмаган' })), seq([1]));
  assert.ok(r.overheat);
  r = await rollWeapon(weaponProfile(unit({ name: 'Автоган' })), seq([2, 9]), { lucky: true });
  assert.ok(r.luckyUsed); assert.equal(r.die, 9);
});

test('модификаторы атаки', () => {
  const heavy = weaponProfile(unit({ name: 'Лаз-пушка' }));
  assert.equal(strikeMods(heavy, { moved: true }).damage, -2);
  const melta = weaponProfile(unit({ name: 'Мельтаган', range: 2 }));
  assert.equal(strikeMods(melta, { targetVehicle: true, distance: 1, range: 2 }).damage, 2);
  const flame = strikeMods(weaponProfile(unit({ name: 'Огнемёт', range: 2 })), {});
  assert.ok(flame.ignoreCover); assert.equal(flame.morale, 3);
  assert.ok(strikeMods(weaponProfile(unit({ name: 'Гаусс-ружьё' })), { die: 10 }).ignoreArmor);
  const axe = weaponProfile(unit({ name: 'Цепной топор', range: 1 }));
  assert.equal(strikeMods(axe, { cells: 2 }).damage, 2);
  assert.ok(axe.noReaction);
  assert.ok(!weaponProfile(unit({ name: 'Цепной топор', range: 1 }, ['Ездовые животные'])).noReaction);
  assert.deepEqual(hitEffects(weaponProfile(unit({ name: 'Игольник' })), { targetVehicle: true }).poison, false);
  assert.equal(hitEffects(weaponProfile(unit({ name: 'Шоковая булава', range: 1 })), { shockRoll: 3 }).stun, true);
  assert.equal(fragSplash(10), 4);
  assert.equal(blastCells(() => 0.99).length, 3);
});

test('снаряжение: ограничения и профиль расходников', () => {
  assert.ok(gearErrors(['Штык', 'Коллиматор', 'Оптический прицел']).some(e => /двух модификаций/.test(e)));
  assert.ok(gearErrors(['Осколочная граната', 'Крак-граната']).some(e => /один вид гранат/.test(e)));
  assert.deepEqual(gearErrors(['Осколочная граната', 'Крак-граната', 'Рюкзак']), []);
  assert.ok(gearErrors(['Перчатка-амортизатор', 'Гиростабилизатор']).some(e => /взаимоисключающие/.test(e)));
  assert.ok(gearErrors(['Ездовые животные', 'Ночной плащ']).some(e => /Кавалерии/.test(e)));
  assert.equal(findGear('Охотничьи зарубки (орки)')?.id, 'personalNotches');
  const p = gearProfile({ kind: 'infantry', gear: ['Крак-граната', 'Подствольный гранатомёт', 'Противопехотные мины', 'Стимм', 'Именное оружие'] });
  assert.equal(p.grenadeRange, 5); assert.equal(p.grenades[0].pen, 5);
  assert.equal(p.mines[0].charges, 2); assert.deepEqual(p.drugs, ['stimm']); assert.equal(p.moraleMax, 5);
  assert.ok(gearProfile({ gear: ['Пустотный костюм'] }).climate);
  assert.ok(gearProfile({ gear: ['Бионические глаза'] }).flashImmune);
});

test('названия шаблонов: множественное число и составные', () => {
  assert.equal(findWeapon('Лазганы').name, 'Лазган');
  assert.equal(findWeapon('Тяжёлые стабберы').name, 'Тяжёлый стаббер');
  assert.equal(findWeapon('Чоппы и пистолеты', { melee: true }).name, 'Чоппа');
  assert.equal(findWeapon('Цепные мечи и болт-пистолеты', { melee: false }).name, 'Болт-пистолет');
  assert.equal(findWeapon('Штурмовая пушка и силовой кулак', { melee: false }), null);
  assert.equal(findWeapon('Адское пламя'), null);
  assert.equal(findWeapon('Клешни и пушки'), null);
});
