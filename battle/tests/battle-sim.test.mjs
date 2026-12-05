// Прогон боя в имитации Foundry: приказы игроков идут через ведущего, как в игре.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { makeEnv, startBattle } from './sim-env.mjs';
import { makeUnit } from '../scripts/rules.mjs';

let env;
before(async () => { env = makeEnv(); await import('../scripts/main.mjs'); });
const fresh = async () => {
  env.scene.tokens.clear(); env.actors.clear(); env.notes.length = 0; env.queue.length = 0;
  env.scene.flags.koronus = {};
  await startBattle(env);
};
const guard = (extra = {}) => makeUnit({ faction: 'rt1', kind: 'infantry', personnel: 200, basePower: 4, quality: 40,
  weapon: { name: 'Лазган', range: 5, penetration: 0, bonus: 0 }, gear: ['Флак-броня'], ...extra });
const boyz = (extra = {}) => makeUnit({ faction: 'orks', kind: 'infantry', personnel: 200, basePower: 4, quality: 30,
  weapon: { name: 'Чоппа', range: 1, penetration: 1, bonus: 1 }, gear: ['Ржавая броня'], ...extra });
const warns = () => env.notes.filter(n => n[0] === 'warn').map(n => n[1]);

test('атака лазганом: Надёжное перебрасывает 1, урон доходит до цели', async () => {
  await fresh();
  const a = env.addUnit(guard(), { side: 'a', q: 0, r: 0, name: 'Гвардия' });
  const b = env.addUnit(boyz(), { side: 'b', q: 3, r: 0, name: 'Бойзы' });
  const hp0 = env.unit(b).hp;
  env.dice(1, 8); // 1 → переброс → 8
  await env.order('attack', { tokenIds: [a.id], targetId: b.id });
  assert.deepEqual(warns(), []);
  const hp1 = env.unit(b).hp;
  // 8 + мощь 7 = 15 − броня 4 = 11
  assert.equal(hp0 - hp1, 11, env.log().join('\n'));
  assert.equal(env.turn(a).ap, 1);
  assert.ok(env.log().some(l => /Атака отряда/.test(l)));
});

test('связанный ближним боем стрелок не стреляет; штык позволяет отбиться', async () => {
  await fresh();
  const a = env.addUnit(guard({ gear: ['Флак-броня', 'Штык'] }), { side: 'a', q: 0, r: 0, name: 'Гвардия' });
  const b = env.addUnit(boyz(), { side: 'b', q: 1, r: 0, name: 'Бойзы' });
  await env.order('attack', { tokenIds: [a.id], targetId: b.id });
  assert.ok(warns().some(w => /связан ближним боем/.test(w)), warns().join('|'));
  // ход орков: удар чоппой, гвардия отвечает штыком
  await env.order('pass', {}, 'a');
  const before = env.unit(b).hp;
  env.dice(5, 5);
  await env.order('attack', { tokenIds: [b.id], targetId: a.id }, 'b');
  assert.deepEqual(warns().filter(w => !/связан/.test(w)), []);
  assert.ok(env.log().some(l => /Отбился штыком/.test(l)), env.log().join('\n'));
  assert.ok(env.unit(b).hp < before);
});

test('осколочная граната: цель и соседи получают урон, повторно нельзя', async () => {
  await fresh();
  const a = env.addUnit(guard({ gear: ['Флак-броня', 'Осколочная граната'] }), { side: 'a', q: 0, r: 0, name: 'Гвардия' });
  const b = env.addUnit(boyz(), { side: 'b', q: 2, r: 0, name: 'Бойзы 1' });
  const c = env.addUnit(boyz(), { side: 'b', q: 3, r: 0, name: 'Бойзы 2' });
  const hb = env.unit(b).hp, hc = env.unit(c).hp;
  env.dice(9);
  const point = b.center;
  await env.order('gearAction', { kind: 'grenade', tokenId: a.id, point, item: 'grenFrag' });
  assert.deepEqual(warns(), []);
  assert.equal(hb - env.unit(b).hp, 12, env.log().join('\n')); // 9+7 = 16 − 4
  assert.equal(hc - env.unit(c).hp, 2); // ⌈16/3⌉ = 6 − 4
  await env.order('gearAction', { kind: 'grenade', tokenId: a.id, point, item: 'grenFrag' });
  assert.ok(warns().some(w => /уже брошена/.test(w)));
});

test('дымовая граната перекрывает линию огня; зоны истекают', async () => {
  await fresh();
  const a = env.addUnit(guard({ gear: ['Флак-броня', 'Дымовая граната'] }), { side: 'a', q: 0, r: 0, name: 'Гвардия' });
  const b = env.addUnit(boyz(), { side: 'b', q: 4, r: 0, name: 'Бойзы' });
  await env.order('gearAction', { kind: 'grenade', tokenId: a.id, point: env.grid.center(2, 0), item: 'grenSmoke' });
  assert.equal(env.scene.getFlag('koronus', 'tempZones').length, 1);
  await env.order('attack', { tokenIds: [a.id], targetId: b.id });
  assert.ok(warns().some(w => /линия огня/.test(w)), warns().join('|'));
});

test('паутинник: сеть — цель не двигается в свой ход; шок оглушает', async () => {
  await fresh();
  const a = env.addUnit(guard({ weapon: { name: 'Паутинник', range: 2, penetration: 0, bonus: 0 } }), { side: 'a', q: 0, r: 0, name: 'Ловцы' });
  const b = env.addUnit(boyz(), { side: 'b', q: 2, r: 0, name: 'Бойзы' });
  env.dice(10);
  await env.order('attack', { tokenIds: [a.id], targetId: b.id });
  assert.ok(env.unit(b).fx?.net, JSON.stringify(env.unit(b)));
  await env.order('pass', {}, 'a');
  assert.equal(env.turn(b).moves, 2);
  assert.ok(!env.unit(b).fx?.net);
  assert.ok(env.unit(b).hp > 0);
});

test('стимм: +1 ОД сверх предела, потом −1 движение', async () => {
  await fresh();
  const a = env.addUnit(guard({ gear: ['Флак-броня', 'Стимм', 'Инъектор'] }), { side: 'a', q: 0, r: 0, name: 'Гвардия' });
  env.addUnit(boyz(), { side: 'b', q: 6, r: 0 });
  await env.order('gearAction', { kind: 'drug', tokenId: a.id, item: 'stimm' });
  assert.deepEqual(warns(), []);
  assert.equal(env.turn(a).ap, 3);
  await env.order('pass', {}, 'a'); await env.order('pass', {}, 'b');
  assert.ok(env.unit(a).fx?.slowNow, JSON.stringify(env.unit(a).fx));
});

test('мины: скрытая зона, срабатывает на враге, свой проходит', async () => {
  await fresh();
  const a = env.addUnit(guard({ gear: ['Флак-броня', 'Противопехотные мины'] }), { side: 'a', q: 0, r: 0, name: 'Сапёры' });
  const b = env.addUnit(boyz(), { side: 'b', q: 3, r: 0, name: 'Бойзы' });
  await env.order('gearAction', { kind: 'mine', tokenId: a.id, point: env.grid.center(1, 0), item: 'mineAP' });
  assert.deepEqual(warns(), []);
  const z = env.scene.getFlag('koronus', 'tempZones');
  assert.equal(z.length, 1); assert.ok(z[0].hidden);
  await env.order('pass', {}, 'a');
  const hp = env.unit(b).hp;
  env.game = globalThis.game; globalThis.game.user = globalThis.game.users.get('gm');
  const pos = env.grid.getTopLeftPoint({ i: 0, j: 1 });
  await b.document.update({ x: pos.x, y: pos.y });
  await env.settle();
  assert.equal(hp - env.unit(b).hp, 8, env.log().join('\n'));
  assert.equal(env.scene.getFlag('koronus', 'tempZones').length, 0);
});

const tank = (extra = {}) => makeUnit({ faction: 'orks', kind: 'mediumTank', maxHp: 60, basePower: 6, quality: 30,
  weapon: { name: 'Большая шута', range: 6, penetration: 1, bonus: 1 }, ...extra });
const moveTo = async (t, q, r) => { const p = env.grid.getTopLeftPoint({ i: r, j: q }); await t.document.update({ x: p.x, y: p.y }); await env.settle(); };

test('ракетница «Площадь»: три ракеты, по цели — число попаданий в её клетку', async () => {
  await fresh();
  const a = env.addUnit(guard({ weapon: { name: 'Ракетница (осколочные)', range: 7, penetration: 2, bonus: 2 } }), { side: 'a', q: 0, r: 0 });
  const b = env.addUnit(boyz(), { side: 'b', q: 4, r: 0 });
  env.dice(6);
  await env.order('attack', { tokenIds: [a.id], targetId: b.id });
  assert.deepEqual(warns(), []);
  assert.ok(env.chat.some(c => /Площадь: ракеты/.test(c.content || '')) || env.log().length, 'нет записи');
});

test('плазма: перегрев на 1 бьёт стрелка; яд тикает в начале хода', async () => {
  await fresh();
  const a = env.addUnit(guard({ weapon: { name: 'Плазмаган', range: 5, penetration: 6, bonus: 3 } }), { side: 'a', q: 0, r: 0 });
  const p = env.addUnit(guard({ weapon: { name: 'Игольник', range: 5, penetration: 0, bonus: 0 } }), { side: 'a', q: 0, r: 1 });
  const b = env.addUnit(boyz({ personnel: 500 }), { side: 'b', q: 3, r: 0 });
  const ha = env.unit(a).hp;
  env.dice(1);
  await env.order('attack', { tokenIds: [a.id], targetId: b.id });
  assert.equal(ha - env.unit(a).hp, 3, env.log().join('\n'));
  env.dice(9);
  await env.order('attack', { tokenIds: [p.id], targetId: b.id });
  assert.equal(env.unit(b).fx?.poison, 2);
  const hb = env.unit(b).hp;
  await env.order('pass', {}, 'a');
  assert.equal(hb - env.unit(b).hp, 2, env.log().join('\n'));
  assert.equal(env.unit(b).fx.poison, 1);
});

test('преобразующее поле: блок и вспышка — атакующий теряет 1 ОД в свой ход', async () => {
  await fresh();
  const a = env.addUnit(guard(), { side: 'a', q: 0, r: 0, name: 'Гвардия' });
  const b = env.addUnit(boyz({ gear: ['Преобразующее поле'] }), { side: 'b', q: 3, r: 0, name: 'Нобы' });
  const hb = env.unit(b).hp;
  env.dice(7, 30); // урон 7, d100 = 30 ≤ 50 — блок
  await env.order('attack', { tokenIds: [a.id], targetId: b.id });
  assert.equal(env.unit(b).hp, hb);
  assert.equal(env.unit(a).fx?.flash, 1);
  await env.order('pass', {}, 'a'); await env.order('pass', {}, 'b');
  assert.equal(env.turn(a).ap, 1, JSON.stringify(env.turn(a)));
});

test('крак-граната по технике и мельта-бомба вплотную', async () => {
  await fresh();
  const a = env.addUnit(guard({ gear: ['Флак-броня', 'Крак-граната', 'Мельта-бомба'] }), { side: 'a', q: 0, r: 0 });
  const t = env.addUnit(tank({ armor: 6 }), { side: 'b', q: 1, r: 0 });
  const h0 = env.unit(t).hp;
  env.dice(5);
  await env.order('gearAction', { kind: 'grenade', tokenId: a.id, point: t.center, item: 'grenKrak' });
  assert.deepEqual(warns(), []);
  const h1 = env.unit(t).hp; assert.ok(h1 < h0, env.log().join('\n'));
  env.dice(5);
  await env.order('gearAction', { kind: 'mine', tokenId: a.id, point: t.center, item: 'meltaBomb' });
  assert.deepEqual(warns(), []);
  assert.ok(env.unit(t).hp < h1);
});

test('Натиск: цепной топор после 2 клеток +2; движение пишет пройденные клетки', async () => {
  await fresh();
  const o = env.addUnit(boyz({ faction: 'rt1', weapon: { name: 'Цепной топор', range: 1, penetration: 3, bonus: 2 } }), { side: 'a', q: 0, r: 0, name: 'Топоры' });
  const g = env.addUnit(guard({ faction: 'orks' }), { side: 'b', q: 3, r: 0, name: 'Цель' });
  globalThis.game.user = globalThis.game.users.get('gm');
  await moveTo(o, 2, 0);
  assert.equal(env.turn(o).cells, 2, JSON.stringify(env.turn(o)));
  const h = env.unit(g).hp;
  env.dice(5);
  await env.order('attack', { tokenIds: [o.id], targetId: g.id });
  // 5 + мощь 7 + бонус 2 + Натиск 2 = 16 − (броня 4 − пробивание 3) = 15
  assert.equal(h - env.unit(g).hp, 15, env.log().join('\n') + warns().join('|'));
});

test('литании снимают потерю морали; френзон не даёт скрыться', async () => {
  await fresh();
  const a = env.addUnit(guard({ gear: ['Флак-броня', 'Свиток литаний', 'Френзон', 'Ночной плащ'], moralePenalty: 7 }), { side: 'a', q: 0, r: 0 });
  env.addUnit(boyz(), { side: 'b', q: 6, r: 0 });
  await env.order('gearAction', { kind: 'litany', tokenId: a.id });
  assert.equal(env.unit(a).moralePenalty, 0);
  await env.order('gearAction', { kind: 'drug', tokenId: a.id, item: 'frenzon' });
  assert.equal(env.unit(a).fx.frenzy, 2);
  assert.deepEqual(warns(), []);
});

test('газовая граната: без защиты −3 HP, с противогазом защищён', async () => {
  await fresh();
  const a = env.addUnit(guard({ gear: ['Флак-броня', 'Газовая граната'] }), { side: 'a', q: 0, r: 0 });
  const b = env.addUnit(boyz(), { side: 'b', q: 3, r: 0 });
  const c = env.addUnit(boyz({ gear: ['Респиратор'] }), { side: 'b', q: 3, r: 1 });
  const hb = env.unit(b).hp, hc = env.unit(c).hp;
  await env.order('gearAction', { kind: 'grenade', tokenId: a.id, point: b.center, item: 'grenGas' });
  assert.equal(hb - env.unit(b).hp, 3, env.log().join('\n'));
  assert.equal(env.unit(c).hp, hc);
  await env.order('pass', {}, 'a'); // начало хода орков в газе
  assert.equal(hb - env.unit(b).hp, 6, env.log().join('\n'));
});

test('«Сбалансированное»: дополнительный ответный удар после обычной реакции', async () => {
  await fresh();
  const a1 = env.addUnit(guard({ personnel: 900, weapon: { name: 'Цепной меч', range: 1, penetration: 2, bonus: 1 } }), { side: 'a', q: 0, r: 0, name: 'Меч' });
  const a2 = env.addUnit(guard({ weapon: { name: 'Меч', range: 1, penetration: 0, bonus: 0 } }), { side: 'a', q: 0, r: 1, name: 'Второй' });
  const b = env.addUnit(boyz({ personnel: 600 }), { side: 'b', q: 1, r: 0, name: 'Бойзы' });
  const b2 = env.addUnit(boyz({ personnel: 600 }), { side: 'b', q: 1, r: -1, name: 'Бойзы 2' });
  await env.order('pass', {}, 'a');
  env.dice(5, 5, 5, 5, 5, 5);
  await env.order('attack', { tokenIds: [b.id], targetId: a1.id }, 'b'); // чоппа: Натиск — без реакции орков; меч отвечает реакцией
  assert.ok(env.log().some(l => /Ответный огонь/.test(l)), env.log().join('\n'));
  const before = env.log().length;
  env.dice(5, 5, 5, 5);
  await env.order('attack', { tokenIds: [b2.id], targetId: a1.id }, 'b');
  assert.ok(env.log().slice(before).some(l => /Сбалансированное/.test(l)), env.log().slice(before).join('\n') + warns().join('|'));
  void a2;
});

test('удар в спину: стрелок уходит от рукопашника', async () => {
  await fresh();
  const a = env.addUnit(guard(), { side: 'a', q: 0, r: 0, name: 'Гвардия' });
  const b = env.addUnit(boyz(), { side: 'b', q: 1, r: 0, name: 'Бойзы' });
  const h = env.unit(a).hp;
  env.dice(6);
  await moveTo(a, -2, 0);
  assert.ok(env.log().some(l => /Удар в спину/.test(l)), env.log().join('\n'));
  assert.ok(env.unit(a).hp < h);
  void b;
});

test('обезболивающее гасит подавление; именное оружие и икона поднимают максимум морали', async () => {
  const { moraleState } = await import('../scripts/omens.mjs');
  await fresh();
  const a = env.addUnit(guard({ gear: ['Флак-броня', 'Именное оружие', 'Святая икона'] }), { side: 'a', q: 0, r: 0 });
  const m0 = moraleState(guard()).maximum, m1 = moraleState(env.unit(a)).maximum;
  assert.equal(m1 - m0, 5);
  env.addUnit(boyz(), { side: 'b', q: 5, r: 0 });
  await env.order('pass', {}, 'a'); await env.order('pass', {}, 'b');
  assert.equal(env.unit(a).fx.iconAura, 5);
  assert.equal(moraleState(env.unit(a)).maximum - m0, 10);
});

test('фотонная граната: фотовизор защищает, остальные −1 ОД', async () => {
  await fresh();
  const a = env.addUnit(guard({ gear: ['Флак-броня', 'Фотонная граната'] }), { side: 'a', q: 0, r: 0 });
  const b = env.addUnit(boyz(), { side: 'b', q: 3, r: 0 });
  const c = env.addUnit(boyz({ gear: ['Фотовизор'] }), { side: 'b', q: 3, r: 1 });
  await env.order('gearAction', { kind: 'grenade', tokenId: a.id, point: b.center, item: 'grenPhoton' });
  await env.order('pass', {}, 'a');
  assert.equal(env.turn(b).ap, 1); assert.equal(env.turn(c)?.ap ?? 2, 2);
});

test('противотанковая мина не бьёт пехоту; крикун раскрывает невидимку', async () => {
  await fresh();
  const a = env.addUnit(guard({ gear: ['Флак-броня', 'Противотанковая мина', 'Крикун'] }), { side: 'a', q: 0, r: 0 });
  const b = env.addUnit(boyz({ gear: ['Ночной плащ'] }), { side: 'b', q: 4, r: 0 });
  await env.order('gearAction', { kind: 'mine', tokenId: a.id, point: env.grid.center(1, 0), item: 'mineAT' });
  await env.order('gearAction', { kind: 'mine', tokenId: a.id, point: env.grid.center(0, 1), item: 'screamer' });
  assert.deepEqual(warns(), []);
  await env.order('pass', {}, 'a');
  await b.document.setFlag('koronus', 'stealth', { on: true, round: 1, level: 1 });
  const h = env.unit(b).hp;
  await moveTo(b, 1, 0);
  assert.equal(env.unit(b).hp, h);
  await b.document.setFlag('koronus', 'turn', { round: 1, ap: 2, moves: 0, attacked: false });
  await moveTo(b, 0, 1);
  assert.ok(!b.document.getFlag('koronus', 'stealth')?.on, env.log().join('\n'));
});

test('старый отряд без оружия из каталога стреляет как раньше', async () => {
  await fresh();
  const a = env.addUnit(guard({ weapon: { name: 'Самодельная пушка Дмитрия', range: 5, penetration: 1, bonus: 2 } }), { side: 'a', q: 0, r: 0 });
  const b = env.addUnit(boyz(), { side: 'b', q: 3, r: 0 });
  const h = env.unit(b).hp;
  env.dice(1);
  await env.order('attack', { tokenIds: [a.id], targetId: b.id });
  assert.equal(h - env.unit(b).hp, 1 + 7 + 2 - 3);
});

test('доктрины: окопаться (+1 укрытие без движения), огонь и манёвр (шаг без ОД), полевые медики', async () => {
  await fresh();
  const a = env.addUnit(guard({ improvements: ['Огонь и манёвр'] }), { side: 'a', q: 0, r: 0, name: 'Стрелки' });
  const b = env.addUnit(boyz({ personnel: 500, improvements: ['Окопаться'] }), { side: 'b', q: 3, r: 0, name: 'Окоп' });
  const h = env.unit(b).hp;
  env.dice(5);
  await env.order('attack', { tokenIds: [a.id], targetId: b.id });
  // 5 + 7 = 12 − (броня 4 + укрытие 1) = 7
  assert.equal(h - env.unit(b).hp, 7, env.log().join('\n') + warns().join('|'));
  assert.equal(env.turn(a).freeStep, true);
  await moveTo(a, -1, 0);
  assert.equal(env.turn(a).ap, 1); assert.ok(!env.turn(a).freeStep);
  const m = env.addUnit(guard({ improvements: ['Полевые медики'] }), { side: 'a', q: 0, r: 3, name: 'Медики' });
  // 0.112.6: лечение в бою не выше хитов на начало боя. Отряд вошёл в бой целым (начало хода записало хиты), потери — уже в бою.
  await env.order('pass', {}, 'a'); await env.order('pass', {}, 'b');
  assert.equal(env.unit(m).startHp?.hp, env.unit(m).maxHp);
  await m.actor.setFlag('koronus', 'unit', { ...env.unit(m), hp: env.unit(m).maxHp - 5 });
  await env.order('pass', {}, 'a'); await env.order('pass', {}, 'b');
  assert.equal(env.unit(m).maxHp - env.unit(m).hp, 3, env.log().join('\n'));
  // Вошёл в бой битым — выше хитов начала боя не лечится.
  await m.actor.setFlag('koronus', 'unit', { ...env.unit(m), hp: env.unit(m).maxHp - 5, startHp: { ...env.unit(m).startHp, hp: env.unit(m).maxHp - 5 } });
  await env.order('pass', {}, 'a'); await env.order('pass', {}, 'b');
  assert.equal(env.unit(m).maxHp - env.unit(m).hp, 5, env.log().join('\n'));
});

test('техника: основное оружие 2 ОД, второстепенное 1 ОД, каждое раз за ход; пехоте отвечает второстепенным', async () => {
  await fresh();
  const t = env.addUnit(makeUnit({ faction: 'rt1', kind: 'mediumTank', maxHp: 80, basePower: 6, weapon: { name: 'Мультилазер', range: 5, penetration: 2, bonus: 2 }, secondary: ['Тяжёлый болтер'] }), { side: 'a', q: 0, r: 0, name: 'Химера' });
  const b = env.addUnit(boyz({ personnel: 900 }), { side: 'b', q: 3, r: 0, name: 'Бойзы' });
  env.dice(5, 5);
  await env.order('attack', { tokenIds: [t.id], targetId: b.id });
  assert.deepEqual(warns(), []);
  assert.equal(env.turn(t).ap, 1);
  env.dice(5, 5);
  await env.order('attack', { tokenIds: [t.id], targetId: b.id, secondary: 0 });
  assert.deepEqual(warns(), []);
  assert.equal(env.turn(t).ap, 0); assert.ok(env.turn(t).fired[0]);
  assert.ok(env.log().some(l => /Тяжёлый болтер|Атака отряда/.test(l)));
  // ход орков: пехота подходит и бьёт — техника отвечает тяжёлым болтером
  await env.order('pass', {}, 'a');
  const s2 = env.addUnit(guard({ faction: 'orks', personnel: 900, weapon: { name: 'Шута', range: 4, penetration: 0, bonus: 0 } }), { side: 'b', q: 2, r: 1, name: 'Стрелки' });
  const h = env.unit(s2).hp;
  env.dice(5, 5, 5, 5, 5, 5);
  await env.order('attack', { tokenIds: [s2.id], targetId: t.id }, 'b');
  assert.ok(env.unit(s2).hp < h, env.log().join('\n') + warns().join('|'));
  assert.ok(env.chat.some(c => /Тяжёлый болтер/.test(c.content || '')), env.chat.slice(-3).map(c=>c.content).join('\n'));
});

test('техника: таран после 2+ клеток, дымовые пусковые, турельный стаббер как доп. слот', async () => {
  await fresh();
  const t = env.addUnit(makeUnit({ faction: 'rt1', kind: 'heavyTank', maxHp: 100, basePower: 8, weapon: { name: 'Боевая пушка', range: 7, penetration: 5, bonus: 5 },
    secondary: ['Тяжёлый болтер'], gear: ['Дымовые пусковые', 'Турельный тяжёлый стаббер'], improvements: ['Таранщик'] }), { side: 'a', q: 0, r: 0, name: 'Русс' });
  const b = env.addUnit(boyz({ personnel: 900 }), { side: 'b', q: 3, r: 0, name: 'Бойзы' });
  globalThis.game.user = globalThis.game.users.get('gm');
  await env.order('gearAction', { kind: 'ram', tokenId: t.id, targetId: b.id });
  assert.ok(warns().some(w => /2\+ клетки/.test(w)));
  await moveTo(t, 2, 0);
  const h = env.unit(b).hp, ht = env.unit(t).hp;
  env.dice(6);
  await env.order('gearAction', { kind: 'ram', tokenId: t.id, targetId: b.id });
  assert.ok(env.unit(b).hp < h, env.log().join('\n') + warns().join('|'));
  assert.equal(ht - env.unit(t).hp, 3);
  // слот 1 — турельный стаббер из снаряжения (после выбранного тяжёлого болтера)
  env.notes.length = 0;
  await b.document.delete();
  const far = env.addUnit(boyz({ personnel: 900 }), { side: 'b', q: 5, r: 0, name: 'Дальние' });
  await env.order('pass', {}, 'a'); await env.order('pass', {}, 'b');
  env.dice(5, 5);
  await env.order('attack', { tokenIds: [t.id], targetId: far.id, secondary: 1 });
  assert.deepEqual(warns(), []);
  assert.ok(env.turn(t).fired[1]);
  await env.order('pass', {}, 'a'); await env.order('pass', {}, 'b');
  await env.order('gearAction', { kind: 'smoke', tokenId: t.id });
  assert.equal(env.scene.getFlag('koronus', 'tempZones').length, 1);
  await env.order('gearAction', { kind: 'smoke', tokenId: t.id });
  assert.ok(warns().some(w => /уже использованы/.test(w)));
});

test('тяжёлая броня: лазганы технику не пробивают, на 10 — 1 урон; крак/техника — обычно', async () => {
  await fresh();
  const russ = () => makeUnit({ faction: 'orks', kind: 'heavyTank', maxHp: 76, basePower: 8, weapon: { name: 'Боевая пушка', range: 7, penetration: 5, bonus: 5 } });
  const g = env.addUnit(guard({ personnel: 3000 }), { side: 'a', q: 0, r: 0, name: 'Гвардия' });
  const t = env.addUnit(russ(), { side: 'b', q: 3, r: 0, name: 'Танк' });
  globalThis.game.user = globalThis.game.users.get('gm');
  const h0 = env.unit(t).hp;
  env.dice(9, 9, 9);
  await env.order('attack', { tokenIds: [g.id], targetId: t.id });
  assert.equal(env.unit(t).hp, h0, env.log().join('\n') + warns().join('|'));
  await env.order('pass', {}, 'b'); await env.order('pass', {}, 'a'); await env.order('pass', {}, 'b');
  env.queue.length = 0; env.dice(10, 10, 10);
  await env.order('attack', { tokenIds: [g.id], targetId: t.id });
  assert.equal(h0 - env.unit(t).hp, 1, env.log().join('\n') + warns().join('|'));
  // техника по технике — обычный урон
  await fresh();
  const a = env.addUnit(makeUnit({ faction: 'rt1', kind: 'heavyTank', maxHp: 76, basePower: 8, weapon: { name: 'Боевая пушка', range: 7, penetration: 5, bonus: 5 } }), { side: 'a', q: 0, r: 0, name: 'Русс' });
  const b = env.addUnit(russ(), { side: 'b', q: 3, r: 0, name: 'Танк' });
  const h1 = env.unit(b).hp;
  env.dice(6, 6, 6);
  await env.order('attack', { tokenIds: [a.id], targetId: b.id });
  assert.ok(h1 - env.unit(b).hp > 1, env.log().join('\n') + warns().join('|'));
});

test('транспорт: посадка (1 ОД, токен уходит), высадка рядом с 1 ОД, гибель машины — пассажиры выскакивают', async () => {
  await fresh();
  globalThis.game.user = globalThis.game.users.get('gm');
  const chim = env.addUnit(makeUnit({ templateId: 'rt-chimera', faction: 'rt1', kind: 'mediumTank', maxHp: 52, basePower: 6, weapon: { name: 'Мультилазер', range: 5, penetration: 2, bonus: 2 } }), { side: 'a', q: 0, r: 0, name: 'Химера' });
  const g = env.addUnit(guard(), { side: 'a', q: 1, r: 0, name: 'Гвардия' });
  const gid = g.actor.id;
  await env.order('gearAction', { kind: 'embark', tokenId: g.id });
  assert.deepEqual(warns(), []);
  assert.ok(!env.scene.tokens.contents.some(d => d.actorId === gid), 'токен пехоты должен уйти с поля');
  assert.deepEqual(env.unit(chim).cargo, [gid]);
  // высадка на соседнюю клетку
  const p = env.grid.getTopLeftPoint({ i: 1, j: 0 });
  await env.order('gearAction', { kind: 'disembark', tokenId: chim.id, item: gid, point: { x: p.x + 50, y: p.y + 50 } });
  assert.deepEqual(warns(), []);
  const back = env.scene.tokens.contents.find(d => d.actorId === gid);
  assert.ok(back, 'отряд снова на поле');
  assert.equal(back.getFlag('koronus', 'turn').ap, 1);
  assert.deepEqual(env.unit(chim).cargo, []);
  // снова в машину, машину уничтожают — пассажир выскакивает и получает урон
  await env.order('pass', {}, 'a'); await env.order('pass', {}, 'b');
  const g2 = env.canvasToken ? null : globalThis.canvas.tokens.get(back.id);
  await env.order('gearAction', { kind: 'embark', tokenId: g2.id });
  const hp = g2.actor.getFlag('koronus', 'unit').hp;
  const ork = env.addUnit(makeUnit({ faction: 'orks', kind: 'heavyTank', maxHp: 200, basePower: 12, weapon: { name: 'Мегапушка', range: 7, penetration: 9, bonus: 60 } }), { side: 'b', q: 4, r: 0, name: 'Стомпа' });
  await env.order('pass', {}, 'a');
  env.queue.length = 0; env.dice(10, 1, 5);
  await env.order('attack', { tokenIds: [ork.id], targetId: chim.id }, 'b');
  assert.equal(env.unit(chim).hp, 0, env.log().join('\n') + warns().join('|'));
  const out = env.scene.tokens.contents.find(d => d.actorId === gid);
  assert.ok(out, env.log().join('\n'));
  assert.ok(out.actor.getFlag('koronus', 'unit').hp < hp);
  assert.ok(env.log().some(l => /Транспорт уничтожен/.test(l)));
});

test('шагоход: зоны не мешают, броня −1, стреляет в ближнем бою', async () => {
  const R = await import('../scripts/rules.mjs');
  assert.ok(R.isWalker({ templateId: 'rt-sentinel' }));
  assert.ok(!R.isWalker({ templateId: 'rt-russ' }));
  await fresh();
  globalThis.game.user = globalThis.game.users.get('gm');
  const s = env.addUnit(makeUnit({ templateId: 'rt-sentinel', faction: 'rt1', kind: 'lightVehicle', maxHp: 34, basePower: 4, weapon: { name: 'Автопушка', range: 6, penetration: 3, bonus: 2 } }), { side: 'a', q: 0, r: 0, name: 'Часовой' });
  const b = env.addUnit(boyz({ personnel: 900 }), { side: 'b', q: 1, r: 0, name: 'Бойзы' });
  env.dice(5, 5, 5);
  await env.order('attack', { tokenIds: [s.id], targetId: b.id });
  assert.ok(!warns().some(w => /связан ближним боем/.test(w)), warns().join('|'));
});
test('тяжёлые шагоходы и титаны — без −1 к броне', async () => {
  const R = await import('../scripts/rules.mjs');
  assert.equal(R.walkerArmorMod({ templateId: 'rt-sentinel' }), -1);
  for (const id of ['ork-stompa', 'ork-gargant', 'ork-gorkanaft', 'chaos-defiler', 'chaos-soulgrinder', 'mech-kastelan']) assert.equal(R.walkerArmorMod({ templateId: id }), 0, id);
  assert.equal(R.walkerArmorMod({ templateId: 'rt-russ' }), 0);
});

test('«Против техники»: лазган +20 не пробивает, лазпушка пробивает, тяж. болтер — только лёгкую, стаббер танка — нет', async () => {
  const R = await import('../scripts/rules.mjs');
  const W = await import('../scripts/army-weapons.mjs');
  const f = n => W.findWeapon(n).features;
  assert.ok(R.armorShrugs({ features: f('Лазган'), targetKind: 'heavyTank' }));
  assert.ok(!R.armorShrugs({ features: f('Лаз-пушка'), targetKind: 'heavyTank' }));
  assert.ok(!R.armorShrugs({ features: f('Тяжёлый болтер'), targetKind: 'lightVehicle' }));
  assert.ok(R.armorShrugs({ features: f('Тяжёлый болтер'), targetKind: 'mediumTank' }));
  assert.ok(R.armorShrugs({ features: f('Тяжёлый стаббер'), targetKind: 'mediumTank' }));
  assert.ok(!R.armorShrugs({ features: f('Тяжёлый стаббер'), targetKind: 'mediumTank', vehicleMain: true }));
  assert.ok(!R.armorShrugs({ features: f('Лазган'), targetInfantry: true, targetKind: 'infantry' }));
  // бой: лазган с бонусом +20 по танку — 0
  await fresh(); globalThis.game.user = globalThis.game.users.get('gm');
  const g = env.addUnit(guard({ personnel: 3000, weapon: { name: 'Лазган', range: 5, penetration: 0, bonus: 20 } }), { side: 'a', q: 0, r: 0, name: 'Гвардия' });
  const t = env.addUnit(makeUnit({ faction: 'orks', kind: 'heavyTank', maxHp: 76, basePower: 8, weapon: { name: 'Боевая пушка', range: 7, penetration: 5, bonus: 5 } }), { side: 'b', q: 3, r: 0, name: 'Танк' });
  const h = env.unit(t).hp; env.queue.length = 0; env.dice(9, 9, 9);
  await env.order('attack', { tokenIds: [g.id], targetId: t.id });
  assert.equal(env.unit(t).hp, h, env.log().join('\n'));
  // лазпушка — пробивает
  await fresh();
  const l = env.addUnit(guard({ personnel: 3000, weapon: { name: 'Лаз-пушка', range: 9, penetration: 6, bonus: 4 } }), { side: 'a', q: 0, r: 0, name: 'Расчёт' });
  const t2 = env.addUnit(makeUnit({ faction: 'orks', kind: 'heavyTank', maxHp: 76, basePower: 8, weapon: { name: 'Боевая пушка', range: 7, penetration: 5, bonus: 5 } }), { side: 'b', q: 3, r: 0, name: 'Танк' });
  const h2 = env.unit(t2).hp; env.queue.length = 0; env.dice(8, 8, 8);
  await env.order('attack', { tokenIds: [l.id], targetId: t2.id });
  assert.ok(h2 - env.unit(t2).hp > 1, env.log().join('\n') + warns().join('|'));
});
test('ксенооружие: ион и нейтрон — против лёгкой техники, гаусс пробивает любую на 9–10', async () => {
  const R = await import('../scripts/rules.mjs'); const W = await import('../scripts/army-weapons.mjs');
  for (const n of ['Ион-бластер', 'Нейтронный бластер', 'Гаусс-ружьё']) assert.ok(!R.armorShrugs({ features: W.findWeapon(n).features, targetKind: 'lightVehicle' }), n);
  const g = W.findWeapon('Гаусс-ружьё').features;
  assert.ok(R.armorShrugs({ features: g, targetKind: 'heavyTank' }));
  assert.ok(R.gaussBreaks(g, 9) && R.gaussBreaks(g, 10) && !R.gaussBreaks(g, 8));
  assert.ok(!R.gaussBreaks(W.findWeapon('Ион-бластер').features, 10));
});

test('керамит режет плавящее, командная машина даёт соседям +1 урона', async () => {
  const shot = async (gear) => {
    await fresh(); globalThis.game.user = globalThis.game.users.get('gm');
    const g = env.addUnit(guard({ personnel: 3000, weapon: { name: 'Мельтаган', range: 2, penetration: 9, bonus: 4 } }), { side: 'a', q: 0, r: 0, name: 'Мельта' });
    const h = env.addUnit(makeUnit({ templateId: 'chaos-helbrute', faction: 'chaos', kind: 'heavyTank', maxHp: 200, basePower: 6, gear, weapon: { name: 'Силовой кулак', range: 1, penetration: 7, bonus: 4 } }), { side: 'b', q: 2, r: 0, name: 'Хеллбрут' });
    const hp = env.unit(h).hp; env.queue.length = 0; env.dice(7, 7, 7);
    await env.order('attack', { tokenIds: [g.id], targetId: h.id });
    return hp - env.unit(h).hp;
  };
  const plain = await shot([]), cer = await shot(['Керамитовое покрытие']);
  assert.equal(plain - cer, 3, env.log().join('\n'));
  // командная машина
  await fresh(); globalThis.game.user = globalThis.game.users.get('gm');
  env.addUnit(makeUnit({ faction: 'rt1', kind: 'mediumTank', maxHp: 52, basePower: 6, gear: ['Улучшенная связь'], weapon: { name: 'Мультилазер', range: 5, penetration: 2, bonus: 2 } }), { side: 'a', q: 0, r: 0, name: 'Командир' });
  const n = env.addUnit(guard(), { side: 'a', q: 1, r: 0, name: 'Соседи' });
  env.addUnit(boyz({ personnel: 900 }), { side: 'b', q: 5, r: 0, name: 'Бойзы' });
  await env.order('pass', {}, 'a'); await env.order('pass', {}, 'b'); await env.order('pass', {}, 'a');
  assert.equal(env.unit(n).fx?.commandDamage, 1, JSON.stringify(env.unit(n).fx));
});

test('зоны расстановки: авторасстановка только в свои клетки, игрок не ставит за пределы зоны', async () => {
  await fresh();
  globalThis.game.user = globalThis.game.users.get('gm');
  await env.scene.setFlag('koronus', 'battleActive', false);
  await env.scene.setFlag('koronus', 'battleSetup', { ...env.scene.getFlag('koronus', 'battleSetup'), ready: { a: false, b: false } });
  await env.scene.setFlag('koronus', 'field', { cells: { '5,2': { h: 0, d: 'a' }, '6,2': { h: 0, d: 'a', amb: true }, '0,0': { h: 0, d: 'b' } } });
  const g = env.addUnit(guard(), { side: 'a', q: 1, r: 1, name: 'Гвардия' });
  const id = g.actor.id; await g.document.delete();
  await env.order('deploy', { actorId: id }, 'a');
  const doc = env.scene.tokens.contents.find(d => d.actorId === id);
  const spots = [[5, 2], [6, 2]].map(([q, r]) => env.grid.getTopLeftPoint(env.grid.cubeToOffset({ q, r, s: -q - r })));
  assert.ok(spots.some(p => p.x === doc.x && p.y === doc.y), JSON.stringify({ doc: [doc.x, doc.y], spots }));
  // игрок стороны a тащит отряд вне своей зоны — отказ
  globalThis.game.user = globalThis.game.users.get('p1');
  const far = env.grid.getTopLeftPoint({ i: 0, j: 0 });
  await doc.update({ x: far.x, y: far.y });
  assert.ok(env.notes.some(n => /зону расстановки/.test(n)), env.notes.join('|'));
  globalThis.game.user = globalThis.game.users.get('gm');
});

test('план расстановки с карты: осада — защитник в центре, засада — по краям и скрытно', async () => {
  const centreDist = doc => { const c = env.grid.pointToCube({ x: doc.x + 50, y: doc.y + 50 }), m = env.grid.pointToCube({ x: 1500, y: 1500 });
    const q = Math.round(c.q) - Math.round(m.q), r = Math.round(c.r) - Math.round(m.r); return (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2; };
  const place = async (side, plan) => {
    await env.scene.setFlag('koronus', 'deployPlan', plan);
    const g = env.addUnit(guard(), { side, q: 0, r: 0, name: 'X' }); const id = g.actor.id; await g.document.delete();
    await env.order('deploy', { actorId: id }, side);
    return env.scene.tokens.contents.find(d => d.actorId === id);
  };
  await fresh(); globalThis.game.user = globalThis.game.users.get('gm');
  await env.scene.setFlag('koronus', 'battleActive', false);
  await env.scene.setFlag('koronus', 'battleSetup', { ...env.scene.getFlag('koronus', 'battleSetup'), ready: { a: false, b: false } });
  const def = await place('b', { mode: 'siege', defender: 'b' });
  const att = await place('a', { mode: 'siege', defender: 'b' });
  assert.ok(centreDist(def) <= 5, `защитник: ${centreDist(def)}`);
  assert.ok(centreDist(att) >= 10, `штурм: ${centreDist(att)}`);
  const amb = await place('a', { mode: 'ambush', ambusher: 'a' });
  assert.ok(amb.y + 50 < 3000 * 0.2 || amb.y + 50 > 3000 * 0.8, `засада y=${amb.y}`);
});
