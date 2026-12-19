import test from 'node:test';
import assert from 'node:assert/strict';
import { NPC_TEMPLATES } from '../npc/templates-data.mjs';
import { applyTemplate, listChoices, resolveSkills, skillUpdates, skillReset } from '../npc/apply.mjs';
import { mapSkill } from '../npc/skill-map.mjs';
import { sizeOf, fearOf, regenerationOf, npcTraitEffects, npcFearLevel, traitStatus } from '../npc/traits.mjs';
import { explorer } from '../core/catalog.mjs';
import { skillRows } from '../npc/sheet.mjs';

const T = (name) => NPC_TEMPLATES.find((t) => t.name === name);
const schema = explorer().skills;
const npcActor = (npc) => ({ type: 'npc', getFlag: (ns, k) => (k === 'npc' ? npc : undefined) });

test('умения из книг сопоставлены с умениями системы', () => {
  assert.deepEqual(mapSkill('Бесшумный шаг'), [{ key: 'silentMove', sub: null }]);
  assert.deepEqual(mapSkill('Языкознание', 'Низкий готический'), [{ key: 'speakLanguage', sub: 'lowGothic', unknownSpec: false }]);
  assert.deepEqual(mapSkill('Атлетика').map((m) => m.key), ['climb', 'swim']);
  assert.equal(mapSkill('Управление', 'Воздушная техника')[0].key, 'pilot');
  assert.deepEqual(mapSkill('Парирование'), []);
  let all = 0, mapped = 0;
  for (const t of NPC_TEMPLATES) for (const s of resolveSkills(t)) { all++; if (mapSkill(s.name, s.spec).some((m) => !m.unknownSpec)) mapped++; }
  assert.ok(mapped / all > 0.85, `сопоставлено ${mapped}/${all}`);
});

test('полный шаблон пишет умения в system.skills с уровнем из книги и сбрасывает старые', () => {
  const t = T('Свободный торговец');
  const r = applyTemplate({ skills: { ...schema, dodge: { ...schema.dodge, advance: 3 } } }, t, {});
  assert.equal(r.update['system.skills.barter.advance'], 2); // «Бартер (Тов)+10»
  assert.equal(r.update['system.skills.awareness.advance'], 1);
  assert.equal(r.update['system.skills.navigation.specialities.stellar.taken'], true);
  assert.equal(r.update['system.skills.dodge.advance'], 0);
});

test('умение без пары в системе остаётся проверкой по характеристике', () => {
  const t = NPC_TEMPLATES.find((x) => x.skills.some((s) => s.name === 'Парирование'));
  const r = applyTemplate({}, t, {});
  const row = r.npc.skills.find((s) => s.name === 'Парирование');
  assert.equal(row.key, null); assert.equal(row.char, 'ws');
});

test('таланты пишутся в общие таланты системы, старые удаляются', () => {
  const t = T('Свободный торговец');
  const r = applyTemplate({ talents: { old: { id: 'old', name: 'Старый' } } }, t, {});
  assert.equal(r.update['flags.koronus.talents.-=old'], null);
  const names = Object.entries(r.update).filter(([k]) => k.startsWith('flags.koronus.talents.npc-')).map(([, v]) => v.name);
  assert.ok(names.some((n) => /Владение пистолетами/.test(n)));
});

test('выбор «либо» в умениях (Артист) и «А или Б» в специализации (Мутант-изгой)', () => {
  const art = T('Артист');
  const alt = listChoices(art).find((c) => c.kind === 'skillAlt');
  assert.equal(alt.options.length, 3);
  const picked = resolveSkills(art, { [alt.id]: alt.options[2].value }).map((s) => s.name);
  assert.ok(picked.includes('Исполнитель') && !picked.includes('Акробатика'));
  const mut = T('Мутант-изгой');
  const pick = listChoices(mut).find((c) => c.kind === 'skillSpecPick');
  assert.ok(pick && pick.options.length === 2);
});

test('особенности: размер, страх, регенерация, иммунитеты, ночное зрение, скорость', () => {
  assert.equal(sizeOf(['Размер (Огромный) (7)']), 7);
  assert.equal(sizeOf(['Размер (Большой)']), 6);
  assert.equal(sizeOf(['Размер (Небольшой) (3)']), 3);
  assert.equal(fearOf(['Страх (3)']), 3);
  assert.equal(regenerationOf(['Регенерация (5)']), 5);
  const e = npcTraitEffects(npcActor({ traits: ['Размер (Огромный) (7)', 'Демон (БВ 6)', 'Потустороннее', 'Ночное зрение', 'Страх (3)'], speed: '12/24/36/72' }), { skill: 'concealment' });
  assert.ok(e.some((x) => x.type === 'sizeAdd' && x.value === 3));
  assert.ok(e.some((x) => x.type === 'modifier' && x.skill === 'concealment' && x.value === -30));
  assert.ok(e.some((x) => x.type === 'protection' && x.hazards.includes('fear')));
  assert.ok(e.some((x) => x.type === 'protection' && x.hazards.includes('poison')));
  assert.ok(e.some((x) => x.type === 'vision' && x.ignoreDarkness));
  assert.ok(e.some((x) => x.type === 'movement' && x.value === 12));
  assert.equal(npcFearLevel(npcActor({ traits: ['Страх (3)'] })), 3);
  assert.equal(npcTraitEffects({ type: 'acolyte', getFlag: () => ({ traits: ['Страх (3)'] }) }).length, 0);
  assert.ok(traitStatus('Страх (2)')); assert.equal(traitStatus('Зверь'), null);
});

test('строки листа показывают и шаблонные, и обученные в полном листе умения', () => {
  const sys = { skills: { ...schema, dodge: { ...schema.dodge, advance: 2 } } };
  const rows = skillRows(sys, { skills: [{ name: 'Парирование', spec: '', char: 'ws', bonus: 10, key: null }] });
  assert.ok(rows.some((r) => r.name === 'Парирование'));
  assert.ok(rows.some((r) => r.key === 'dodge' && r.bonus === 10));
  assert.ok(Object.keys(skillReset(sys.skills)).includes('system.skills.dodge.advance'));
  assert.ok(skillUpdates([{ name: 'Уклонение', spec: '', char: 'ag', bonus: 20 }], schema).update['system.skills.dodge.advance'] === 3);
});
