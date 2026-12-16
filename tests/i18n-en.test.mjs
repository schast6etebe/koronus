import test from 'node:test';
import assert from 'node:assert/strict';
import {tr} from '../i18n/translator.mjs';
import {EN_UI} from '../i18n/en/ui.mjs';
import {EN_DATA} from '../i18n/en/data.mjs';

test('i18n: точные термины и имена данных', () => {
  assert.equal(tr('Уклонение', true), 'Dodge');
  assert.equal(tr('Силовой меч', true), 'Power Sword');
  assert.equal(tr('Бионическая рука', true), 'Bionic Arm');
  assert.equal(tr('  Навык стрельбы  ', true), '  Ballistic Skill  ');
});
test('i18n: фразы внутри строки, без порчи слов', () => {
  const s = tr('Проверка: Уклонение (+10)', true);
  assert.match(s, /Dodge/);
  assert.doesNotMatch(tr('Силовой мечник', true), /Power Sword/);
});
test('i18n: без force и не-EN ничего не меняется', () => {
  assert.equal(tr('Уклонение'), 'Уклонение');
  assert.equal(tr('Latin only', true), 'Latin only');
});
test('i18n: словари не пустые и без кириллицы в переводе', () => {
  assert.ok(Object.keys(EN_UI).length > 900);
  assert.ok(Object.keys(EN_DATA).length > 900);
  const bad = Object.entries({...EN_UI, ...EN_DATA}).filter(([, en]) => /[А-Яа-яЁё]/.test(en));
  assert.deepEqual(bad, []);
});
test('i18n: скорость — 2000 строк меньше секунды', () => {
  const t0 = Date.now();
  for (let i = 0; i < 2000; i++) tr('Атака оружием Силовой меч: попадание, урон 1d10+4, Пробивание 5 ' + i, true);
  assert.ok(Date.now() - t0 < 1000);
});
