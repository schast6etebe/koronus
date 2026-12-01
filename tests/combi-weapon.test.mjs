import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanWeapon, readCombat } from '../character/scripts/combat.mjs';
import { combineError, combineWeapons, swapBarrel, splitWeapons, isCombi } from '../weapons/combi.mjs';
import { ammoCost } from '../weapons/rules.mjs';

const W = (id, o) => cleanWeapon({ id, kind: 'ranged', ...o });
const bolter = W('b', { name: 'Болтер', weaponClass: 'Основное', damage: '1d10+5', penetration: 4, weight: 7, mode: 'auto', modes: { single: true, semi: true, auto: true }, shots: { single: 1, semi: 2, auto: 4 }, ammo: 24, ammoMax: 24, reload: 2 });
const melta = W('m', { name: 'Мельтаган', weaponClass: 'Основное', damage: '2d10+8', penetration: 12, weight: 15, ammo: 5, ammoMax: 5, reload: 2, traits: [] });
const pistol = W('p', { name: 'Лазпистолет', weaponClass: 'Пистолет', weight: 1.5 });

test('комбиоружие: ограничения книги', () => {
  assert.equal(combineError(bolter, melta), null);
  assert.match(combineError(bolter, pistol), /два лёгких/);
  assert.match(combineError(bolter, W('h', { name: 'Тяж', weaponClass: 'Тяжёлое' })), /два лёгких/);
  assert.match(combineError(bolter, cleanWeapon({ id: 'c', kind: 'melee', name: 'Меч' })), /стрелкового/);
});

test('комбиоружие: объединить, сменить ствол, разобрать', () => {
  let list = combineWeapons([bolter, melta, pistol], 'b', 'm');
  assert.equal(list.length, 2);
  let c = readCombat({ weapons: list }).weapons.find(w => w.id === 'b');
  assert.ok(isCombi(c)); assert.equal(c.weight, 14.5); assert.equal(c.name, 'Болтер'); assert.equal(c.mode, 'auto');
  // подствольный: 1/-/-, 1 выстрел, свой урон
  let u = cleanWeapon(swapBarrel(c));
  assert.equal(u.id, 'b'); assert.equal(u.name, 'Мельтаган'); assert.equal(u.damage, '2d10+8'); assert.equal(u.ammoMax, 1); assert.equal(u.mode, 'single');
  assert.deepEqual(u.modes, { single: true, semi: false, auto: false }); assert.equal(u.weight, 14.5); assert.equal(u.combi.role, 'under');
  assert.equal(ammoCost(u), 1);
  // обратно на главный — состояние главного цело
  const back = cleanWeapon(swapBarrel(u));
  assert.equal(back.name, 'Болтер'); assert.equal(back.ammo, 24); assert.equal(back.combi.role, 'main');
  // разобрать из подствольного положения
  list = splitWeapons(list.map(w => (w.id === 'b' ? u : w)), 'b');
  const r = readCombat({ weapons: list }).weapons;
  assert.equal(r.length, 3);
  const b2 = r.find(w => w.id === 'b'), m2 = r.find(w => w.id === 'm');
  assert.ok(!isCombi(b2)); assert.equal(b2.name, 'Болтер'); assert.equal(b2.weight, 7);
  assert.equal(m2.name, 'Мельтаган'); assert.equal(m2.weight, 15); assert.equal(m2.ammoMax, 5);
});
