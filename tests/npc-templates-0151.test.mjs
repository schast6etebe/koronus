import test from 'node:test';
import assert from 'node:assert/strict';
import { NPC_TEMPLATES } from '../npc/templates-data.mjs';
import { applyTemplate, listChoices, randomPicks, unnaturalExtra, STATS, readNpc, filterTemplates, varianceFor } from '../npc/apply.mjs';
import { readCombat } from '../character/scripts/combat.mjs';

const full = NPC_TEMPLATES.filter((t) => t.kind === 'full');
const overlays = NPC_TEMPLATES.filter((t) => t.kind === 'overlay');
let n = 0;
const newId = () => `w${++n}`;

test('шаблонов из четырёх книг достаточно и id уникальны', () => {
  assert.ok(full.length >= 175, `full=${full.length}`);
  assert.equal(overlays.length, 6);
  assert.equal(new Set(NPC_TEMPLATES.map((t) => t.id)).size, NPC_TEMPLATES.length);
  for (const k of ['base', 'bes', 'bm', 'ow']) assert.ok(NPC_TEMPLATES.some((t) => t.bookKey === k), k);
});

test('у каждого полного шаблона есть имя, 9 характеристик (или «–»), раны и скорость', () => {
  for (const t of full) {
    assert.ok(t.name && t.book, t.id);
    for (const k of STATS) assert.ok(k in t.stats, `${t.name}: ${k}`);
    assert.ok(Object.values(t.stats).some((v) => v > 0), t.name);
    assert.ok(t.wounds >= 1 || ['bm'].includes(t.bookKey) || /техника|шагоход/i.test(t.name), `${t.name} раны ${t.wounds}`);
  }
});

test('применение любого шаблона даёт корректный update, оружие проходит cleanWeapon', () => {
  for (const t of NPC_TEMPLATES) {
    const picks = randomPicks(t, () => 0);
    const r = applyTemplate({ characteristics: {}, wounds: {}, npc: null, combat: {} }, t, picks, { newId });
    const combat = readCombat(r.update['flags.koronus.combatData']);
    for (const w of combat.weapons) {
      assert.match(w.damage, /^\d+d\d+([+-]\d+)?$/, `${t.name}/${w.name}`);
      assert.ok(['Энергетический', 'Взрывной', 'Ударный', 'Режущий'].includes(w.damageType), `${t.name}/${w.name}`);
    }
    assert.ok(r.update['flags.koronus.npc'].templates.length === 1 || t.kind === 'overlay');
  }
});

test('Когтистый дьявол: сверхсила ×2 из 10/53, раны 48', () => {
  const t = full.find((x) => x.name === 'Когтистый дьявол');
  const r = applyTemplate({}, t, {}, { newId });
  assert.equal(r.update['system.characteristics.s.base'], 59);
  assert.equal(r.update['system.wounds.max'], 48);
  assert.equal(r.update['flags.koronus.unnaturalExtra'].s, 1);
  assert.equal(r.update['system.characteristics.bs.base'], 0);
});

test('сверххарактеристика с нецелым множителем даёт точный бонус', () => {
  const extra = unnaturalExtra(55, 7);
  assert.equal(Math.floor(5 * (1 + extra)), 7);
  assert.equal(unnaturalExtra(30, 3), 0);
});

test('выбор оружия и специализации, надстройка Мясник поверх Колониста', () => {
  const col = full.find((x) => x.name === 'Колонист');
  const m = overlays.find((x) => x.name === 'Мясник');
  assert.ok(listChoices(col).some((c) => c.kind === 'skillSpec'));
  assert.ok(listChoices(m).some((c) => c.kind === 'weapon'));
  const a = applyTemplate({}, col, { 'spec:1:0': 'Наземная техника' }, { newId });
  assert.ok(a.npc.skills.some((s) => s.name === 'Вождение' && s.spec === 'Наземная техника' && s.key === 'drive' && s.sub === 'groundVehicle'));
  assert.equal(a.update['system.skills.drive.specialities.groundVehicle.taken'], true);
  const cur = { characteristics: {}, npc: a.npc, combat: a.update['flags.koronus.combatData'] };
  const b = applyTemplate(cur, m, { 'weapon:1': '1' }, { newId });
  assert.equal(b.npc.templates.length, 2);
  assert.equal(b.update['system.characteristics.ws.base'], 35);
  assert.ok(b.update['flags.koronus.combatData'].weapons.some((w) => w.name === 'Арбалет'));
  assert.ok(b.npc.skills.some((s) => s.name === 'Выживание'));
  assert.ok(b.npc.skills.some((s) => s.name === 'Вождение'));
});

test('полный шаблон заменяет прежнее, поиск и фильтр по книге работают', () => {
  const a = applyTemplate({}, full[0], {}, { newId });
  const b = applyTemplate({ npc: a.npc, combat: a.update['flags.koronus.combatData'] }, full[3], {}, { newId });
  assert.equal(b.npc.templates.length, 1);
  assert.ok(filterTemplates(NPC_TEMPLATES, { query: 'орк' }).length >= 3);
  assert.ok(filterTemplates(NPC_TEMPLATES, { book: 'ow' }).every((t) => t.bookKey === 'ow'));
  assert.equal(readNpc(null).templates.length, 0);
});

test('разброс: ББ/ДБ ±5, раны ±10%', () => {
  const v = varianceFor({ characteristics: { ws: { base: 40 }, bs: { base: 30 } }, wounds: { max: 20 } }, () => 0.99);
  assert.equal(v['system.characteristics.ws.base'], 45);
  assert.ok(v['system.wounds.max'] >= 18 && v['system.wounds.max'] <= 22);
});
