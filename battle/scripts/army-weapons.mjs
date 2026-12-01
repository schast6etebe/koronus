// Оружие армий: каталог (вкладка «Оружие» таблицы снаряжения), особенности, качество и модификации.
// Урон всегда 1dN + Мощь + бонус оружия; числа оружия (дальность, пробивание, бонус) задаёт шаблон отряда,
// а каталог по названию оружия добавляет особенности. Чистые функции, без Foundry.
import { gearProfile } from './army-gear.mjs';

/** Особенности: id → название (как в таблице). */
export const FEATURES = Object.freeze({
  reliable: 'Надёжное', unreliable: 'Ненадёжное', storm: 'Шквал', heavy: 'Тяжёлое', explosive: 'Разрывное',
  tearing: 'Рвущее', accurate: 'Точное', flame: 'Огонь', overheat: 'Перегрев', melta: 'Плавящее', toxic: 'Яд',
  shock: 'Шок', snare: 'Сеть', blast: 'Площадь', frag: 'Осколки', charge: 'Натиск', balanced: 'Сбалансированное',
  powerField: 'Силовое поле', force: 'Психосила', warp: 'Варп', gauss: 'Гаусс', primitive: 'Примитивное',
  xeno: 'Технологии ксеносов',
  // Своё правило: без этих свойств пехотное оружие по технике — только 1 урон на 10 кубика.
  antiTank: 'Против техники', antiLight: 'Против лёгкой техники',
});
const FEATURE_BY_LABEL = new Map(Object.entries(FEATURES).map(([id, l]) => [l.toLowerCase().replace(/ё/g, 'е'), id]));
const feats = s => String(s || '').split(',').map(x => FEATURE_BY_LABEL.get(x.trim().toLowerCase().replace(/ё/g, 'е'))).filter(Boolean);

const w = (group, name, bonus, range, pen, features, aliases = []) => Object.freeze({ group, name, bonus, range, pen, features: Object.freeze(feats(features)), aliases });
export const WEAPONS = Object.freeze([
  w('las', 'Лазган', 0, 5, 0, 'Надёжное', ['лаз-карабин', 'лазкарабин', 'лазерное ружьё', 'лазган / лаз-карабин']),
  w('las', 'Хеллган', 1, 5, 2, 'Надёжное', ['хот-шот', 'хот-шот лазган']),
  w('las', 'Длинноствольный лазган', 1, 9, 1, 'Надёжное, Точное', ['снайперский лазган']),
  w('las', 'Мультилазер', 2, 7, 2, 'Надёжное, Шквал, Тяжёлое, Против лёгкой техники'),
  w('las', 'Лаз-пушка', 4, 9, 6, 'Тяжёлое, Против техники', ['лазпушка', 'лазерная пушка']),
  w('solid', 'Автоган', 0, 5, 0, ''),
  w('solid', 'Дробовик', 0, 3, 0, 'Разрывное', ['стаббер', 'дробовик / стаббер']),
  w('solid', 'Тяжёлый стаббер', 1, 6, 1, 'Шквал, Тяжёлое'),
  w('solid', 'Автопушка', 2, 7, 3, 'Тяжёлое, Против лёгкой техники'),
  w('bolt', 'Болт-пистолет', 1, 3, 2, 'Разрывное', ['болтпистолет']),
  w('bolt', 'Болтер', 2, 5, 2, 'Разрывное'),
  w('bolt', 'Штурм-болтер', 2, 4, 2, 'Разрывное, Шквал', ['штурмболтер', 'штурмовой болтер']),
  w('bolt', 'Тяжёлый болтер', 3, 7, 3, 'Разрывное, Шквал, Тяжёлое, Против лёгкой техники'),
  w('bolt', 'Спаренный тяжёлый болтер', 4, 7, 3, 'Разрывное, Шквал, Тяжёлое, Против лёгкой техники', ['спаренные тяжёлые болтеры']),
  w('melta', 'Инферно-пистолет', 3, 1, 8, 'Плавящее, Против техники'),
  w('melta', 'Мельтаган', 4, 2, 9, 'Плавящее, Против техники', ['мельта']),
  w('melta', 'Мульти-мельта', 5, 3, 10, 'Плавящее, Тяжёлое', ['мультимельта']),
  w('plasma', 'Плазменный пистолет', 2, 3, 5, 'Перегрев, Против техники'),
  w('plasma', 'Плазмаган', 3, 5, 6, 'Перегрев, Против техники', ['плазменное ружьё']),
  w('plasma', 'Плазменная пушка', 5, 7, 7, 'Перегрев, Тяжёлое, Против техники'),
  w('flame', 'Ручной огнемёт', 0, 1, 1, 'Огонь'),
  w('flame', 'Огнемёт', 1, 2, 2, 'Огонь'),
  w('flame', 'Тяжёлый огнемёт', 2, 2, 3, 'Огонь, Тяжёлое, Против лёгкой техники'),
  w('launcher', 'Гранатомёт (осколочные)', 1, 6, 1, 'Осколки', ['гранатомёт']),
  w('launcher', 'Гранатомёт (крак)', 3, 6, 5, 'Против техники'),
  w('launcher', 'Ракетница (осколочные)', 2, 7, 2, 'Площадь', ['ракетница', 'ракетная установка']),
  w('launcher', 'Ракетница (крак)', 4, 7, 7, 'Тяжёлое, Против техники'),
  w('launcher', 'Пусковая «Хэвок»', 3, 7, 4, 'Площадь, Против лёгкой техники', ['хэвок']),
  w('launcher', 'Охотник-убийца', 5, 9, 8, 'Точное, Против техники', ['ракета «охотник-убийца»', 'ракета охотник-убийца']),
  // Главные орудия моделей Лемана Русса (своё правило).
  w('las', 'Спаренные лазпушки', 4, 9, 8, 'Точное, Плавящее, Против техники', ['аннигилятор']),
  w('solid', 'Автопушки «Экстерминатор»', 4, 7, 3, 'Шквал, Против лёгкой техники'),
  w('plasma', 'Плазменная пушка «Палач»', 6, 6, 7, 'Площадь, Перегрев, Против техники'),
  w('solid', 'Картечница «Каратель»', 3, 5, 1, 'Шквал, Разрывное'),
  w('crew', 'Миномёт', 2, 10, 1, 'Осколки, Тяжёлое'),
  w('primitive', 'Самопал', 0, 3, 0, 'Примитивное, Ненадёжное', ['мушкет', 'самопал / мушкет']),
  w('primitive', 'Лук', 0, 3, 0, 'Примитивное', ['арбалет', 'лук / арбалет']),
  w('exotic', 'Игольник', 0, 5, 0, 'Яд, Точное', ['игольная винтовка']),
  w('exotic', 'Паутинник', 0, 2, 0, 'Сеть'),
  w('primitive', 'Метательные ножи и копья', 0, 2, 0, 'Примитивное', ['метательные ножи', 'метательные копья', 'дротики']),
  w('melee', 'Меч, топор, копьё', 0, 1, 0, 'Примитивное', ['копьё', 'дубина', 'примитивное оружие']),
  w('melee', 'Двуручное оружие', 1, 1, 1, 'Примитивное, Натиск', ['двуручный меч', 'двуручный топор']),
  w('chain', 'Цепной меч', 1, 1, 2, 'Рвущее, Сбалансированное'),
  w('chain', 'Цепной топор', 2, 1, 3, 'Рвущее, Натиск'),
  w('chain', 'Эвисцератор', 3, 1, 4, 'Рвущее, Натиск'),
  w('power', 'Силовой меч', 2, 1, 5, 'Силовое поле, Сбалансированное', ['силовой топор']),
  w('power', 'Силовой кулак', 4, 1, 7, 'Силовое поле, Натиск, Против техники', ['силовой молот', 'силовой кулак / молот']),
  w('power', 'Громовой молот', 4, 1, 7, 'Шок, Натиск, Против техники'),
  w('shock', 'Шоковая булава', 0, 1, 0, 'Шок', ['шоковая дубинка', 'шоковая булава / дубинка']),
  w('force', 'Пси-посох', 2, 1, 4, 'Психосила', ['пси-клинок', 'психосиловой меч', 'пси-посох / пси-клинок']),
  w('ork', 'Слага', 0, 2, 0, 'Ненадёжное'),
  w('ork', 'Шута', 0, 4, 0, 'Шквал, Ненадёжное'),
  w('ork', 'Большая шута', 1, 6, 1, 'Шквал, Ненадёжное, Тяжёлое'),
  w('ork', 'Рокит-ланча', 3, 6, 6, 'Ненадёжное, Против техники', ['рокет-ланча', 'ракетная ланча']),
  w('ork', 'Бёрна', 1, 2, 2, 'Огонь'),
  w('ork', 'Кустом мега-бласта', 3, 5, 5, 'Перегрев, Ненадёжное, Против техники', ['мега-бласта']),
  w('ork', 'Чоппа', 1, 1, 1, 'Натиск'),
  w('ork', 'Силовая клешня', 4, 1, 7, 'Натиск, Против техники'),
  w('tau', 'Импульсное ружьё', 1, 8, 2, 'Технологии ксеносов'),
  w('tau', 'Импульсный карабин', 1, 6, 2, 'Технологии ксеносов, Шквал'),
  w('tau', 'Рельсовая винтовка', 3, 10, 6, 'Технологии ксеносов, Точное, Тяжёлое, Против техники'),
  w('tau', 'Нейтронный бластер', 1, 4, 4, 'Технологии ксеносов, Против лёгкой техники'),
  w('eldar', 'Пистолет-сюрикен', 0, 2, 2, 'Технологии ксеносов', ['сюрикеновый пистолет']),
  w('eldar', 'Сюрикеновая катапульта', 1, 4, 2, 'Технологии ксеносов, Шквал'),
  w('eldar', 'Фузионный бластер', 4, 2, 9, 'Технологии ксеносов, Плавящее, Против техники'),
  w('eldar', 'Силовой меч аспекта', 2, 1, 5, 'Технологии ксеносов, Силовое поле, Сбалансированное'),
  w('eldar', 'Цепной меч аспекта', 1, 1, 2, 'Технологии ксеносов, Рвущее, Сбалансированное'),
  w('dark', 'Сплинтер-пистолет', 0, 2, 0, 'Технологии ксеносов, Яд'),
  w('dark', 'Сплинтер-ружьё', 0, 5, 0, 'Технологии ксеносов, Яд', ['осколочное ружьё']),
  w('dark', 'Тёмное копьё', 5, 8, 9, 'Технологии ксеносов, Тяжёлое, Против техники'),
  w('dark', 'Клейв', 3, 1, 5, 'Технологии ксеносов, Сбалансированное'),
  w('kroot', 'Крутская винтовка', 1, 6, 1, 'Точное'),
  w('votann', 'Ион-бластер', 1, 6, 3, 'Технологии ксеносов, Против лёгкой техники'),
  w('votann', 'Магна-рельс', 4, 9, 8, 'Технологии ксеносов, Тяжёлое, Против техники'),
  w('necron', 'Гаусс-ружьё', 1, 5, 3, 'Технологии ксеносов, Гаусс, Против лёгкой техники', ['гаусс-флаер']),
  w('xeno', 'Цифровое оружие', 1, 1, 2, 'Технологии ксеносов, Точное'),
  w('daemon', 'Проклятый болтер', 2, 5, 3, 'Разрывное, Варп'),
  w('daemon', 'Демонический клинок', 3, 1, 4, 'Варп, Натиск'),
]);
const norm = s => String(s ?? '').toLowerCase().replace(/ё/g, 'е').replace(/[«»"]/g, '').replace(/\s+/g, ' ').trim();
const BY_NAME = new Map(WEAPONS.flatMap(x => [x.name, ...x.aliases].map(n => [norm(n), x])));
const wordsOf = s => norm(s).replace(/[()]/g, ' ').split(/[\s,]+/).filter(Boolean);
/** Слова совпадают с точностью до окончания («Лазганы» = «Лазган», «Тяжёлые» = «Тяжёлый»). */
const sameWord = (a, b) => { let i = 0; while (i < a.length && i < b.length && a[i] === b[i]) i++; return i >= 3 && i >= Math.max(a.length, b.length) - 2; };
const KEYS = [...BY_NAME.entries()].map(([k, v]) => ({ words: wordsOf(k), w: v }));
function bestFor(part) {
  const pw = wordsOf(part);
  let best = null, score = 0;
  for (const k of KEYS) if (k.words.every(cw => pw.some(x => sameWord(cw, x)))) { const sc = k.words.join('').length; if (sc > score) { best = k.w; score = sc; } }
  return best;
}
/**
 * Оружие каталога по названию. Понимает множественное число и составные названия шаблонов:
 * «Лазганы», «Тяжёлые стабберы», «Лазганы и цепные мечи» (melee — выбрать рукопашное или стрелковое).
 */
export function findWeapon(name, { melee = null } = {}) {
  const n = norm(name);
  if (!n) return null;
  if (BY_NAME.has(n)) return BY_NAME.get(n);
  const found = n.split(/\s+и\s+|\s*\/\s*|;/).map(bestFor).filter(Boolean);
  if (!found.length) return null;
  if (melee !== null) return found.find(w => (w.range <= 1) === melee) || null; // не подменять стрелковое рукопашным
  return found[0];
}

export const QUALITY = Object.freeze({ poor: 'Плохое', common: 'Обычное', good: 'Хорошее', best: 'Лучшее', relic: 'Реликтовое' });
const MELEE_GROUPS = new Set(['melee', 'chain', 'power', 'shock', 'force']);

/** Профиль оружия отряда: особенности (каталог + свои из шаблона), куб, перебросы, бонусы модификаций и боеприпасов. */
export function weaponProfile(unit) {
  const gp = gearProfile(unit), weapon = unit?.weapon || {};
  const cat = findWeapon(weapon.name, { melee: Number(weapon.range) <= 1 && weapon.attackMode !== 'ranged' });
  const f = new Set([...(cat?.features || []), ...feats((weapon.features || []).join?.(',') ?? weapon.features)]);
  const melee = Number(weapon.range) <= 1 && weapon.attackMode !== 'ranged';
  const mods = gp.weaponMods;
  const notes = [];
  if (mods.has('twin')) f.add('heavy');
  if (gp.antiHeavy && f.delete('heavy')) notes.push(gp.glove ? 'перчатка-амортизатор' : 'гиростабилизатор');
  if (mods.has('monoedge') && melee) f.delete('primitive');
  if (mods.has('scope') && Number(weapon.range) >= 5) f.add('accurate');
  if (gp.ammo === 'tracer') f.add('accurate');
  if (gp.ammo === 'dumdum' && (!cat || cat.group === 'solid')) f.add('explosive');
  if (gp.charge && melee) f.add('charge');
  if (gp.shockGlove && melee) f.add('shock');
  if (gp.personal === 'care') f.delete('unreliable');
  // Качество: плохое — d9 и «Ненадёжное» (с «Надёжным» снимают друг друга), хорошее — снимает «Ненадёжное» или даёт «Надёжное»,
  // лучшее — d12 и «Надёжное». Своё правило 0.104.0: хорошее и лучшее +1 к урону, реликтовое +2.
  const q = gp.weaponQuality || 'common';
  let die = 10, reroll = 0;
  if (q === 'poor') {
    die = 9;
    if (gp.personal === 'care') { /* полковой уход: просто d9 */ }
    else if (f.has('reliable')) f.delete('reliable');
    else f.add('unreliable');
  } else if (q === 'good') {
    if (f.has('unreliable')) f.delete('unreliable');
    else if (f.has('reliable')) reroll = 2;
    else f.add('reliable');
  } else if (q === 'best' || q === 'relic') { die = 12; f.delete('unreliable'); f.add('reliable'); }
  if (f.has('reliable')) reroll = Math.max(reroll, 1);
  if (f.has('tearing')) reroll = Math.max(reroll, 2);
  const group = cat?.group || null;
  const bolter = group === 'bolt' || /болт/i.test(String(weapon.name || ''));
  const artillery = unit?.kind === 'artillery' || group === 'crew';
  const damage = (q === 'relic' ? 2 : q === 'good' || q === 'best' ? 1 : 0) + (f.has('xeno') ? 1 : 0) + (mods.has('twin') ? 1 : 0) + (gp.ammo === 'hellfire' && bolter ? 1 : 0);
  let pen = (q === 'relic' ? 1 : 0) + (mods.has('monoedge') && melee ? 1 : 0) + (f.has('warp') ? 2 : 0) + (gp.ammo === 'ap' && !melee ? 2 : 0)
    + (gp.ammo === 'hellfire' && bolter ? 1 : 0) + (gp.shell === 'ap' && artillery ? 3 : 0);
  if (gp.shell === 'ap' && artillery) f.delete('frag');
  if (gp.shell === 'he' && artillery && !f.has('blast')) f.add('frag');
  return Object.freeze({
    weapon: cat, group, melee, features: f, die, reroll, quality: q,
    damageBonus: damage, penBonus: pen, primitive: f.has('primitive'),
    rangeBonus: mods.has('gyro') && !melee ? 1 : 0,
    storm: f.has('storm'), mag: mods.has('mag') && !f.has('storm'),
    bayonet: mods.has('bayonet'), collimator: mods.has('collimator'),
    noReaction: f.has('charge') && !gp.charge, // «Натиск» оружия: без реакции (кавалерия — сохраняет реакцию)
    shellSmoke: gp.shell === 'smoke' && artillery, shellFire: gp.shell === 'incendiary' && artillery,
    incendiaryAmmo: gp.ammo === 'incendiary' && !melee,
    notes,
  });
}
/** Итоговое пробивание оружия: «Примитивное» — всегда 0. */
export const weaponPen = (base, wp) => (wp?.primitive ? 0 : Math.max(0, (Number(base) || 0) + (wp?.penBonus || 0)));

/**
 * Бросок урона по правилам оружия. rollDie(n) → число 1..n (может быть async).
 * Перебросы «Надёжного»/«Рвущего» — один раз; «Шквал» — два броска, берётся больший.
 * Возвращает {die, rolls, misfire (Ненадёжное: 1 — урона нет), overheat (Перегрев: 1)}.
 */
export async function rollWeapon(wp, rollDie, { storm = false, lucky = false } = {}) {
  const n = wp?.die || 10, rr = wp?.reroll || 0, rolls = [];
  const one = async () => { let r = Number(await rollDie(n)); rolls.push(r); if (rr && r <= rr) { r = Number(await rollDie(n)); rolls.push(r); } return r; };
  let die = await one();
  if (storm || wp?.storm) die = Math.max(die, await one());
  let luckyUsed = false;
  if (lucky && die <= 3) { die = Number(await rollDie(n)); rolls.push(die); luckyUsed = true; }
  const f = wp?.features || new Set();
  return { die, rolls, misfire: f.has('unreliable') && die === 1, overheat: f.has('overheat') && die === 1, luckyUsed };
}

/**
 * Модификаторы атаки от особенностей. ctx: {die, distance, range, moved, cells, targetInfantry, targetVehicle,
 * targetPowerField, psyker, targetFaction, notches, holyOil, chaosTarget}.
 */
export function strikeMods(wp, ctx = {}) {
  const f = wp?.features || new Set(), notes = [];
  let damage = 0, coverMod = 0, armorAdd = 0, morale = 0, ignoreCover = false, ignoreArmor = false;
  const add = (n, text) => { damage += n; notes.push(text); };
  if (f.has('heavy') && ctx.moved) add(-2, 'Тяжёлое после движения −2');
  if (f.has('explosive') && ctx.targetInfantry) add(1, 'Разрывное +1');
  if (f.has('melta') && ctx.targetVehicle && ctx.distance <= Math.ceil((Number(ctx.range) || 0) / 2)) add(2, 'Плавящее +2');
  if (f.has('charge') && (ctx.cells || 0) >= 2) add(2, 'Натиск +2');
  if (f.has('force') && ctx.psyker) add(2, 'Психосила +2');
  if (wp?.collimator && !wp.melee && ctx.distance <= 3) add(1, 'Коллиматор +1');
  if (ctx.notches) add(1, 'Охотничьи зарубки +1');
  if (ctx.holyOil && ctx.chaosTarget) add(1, 'Освящённое масло +1');
  if (ctx.targetPowerField && wp?.melee) add(-1, 'Силовое поле цели −1');
  if (f.has('accurate')) { coverMod -= 1; notes.push('Точное: укрытие −1'); }
  if (f.has('flame') || (wp?.incendiaryAmmo && ctx.distance <= 3)) { ignoreCover = true; morale += 3; notes.push('Огонь: без укрытия, +3 к потере морали'); }
  if (f.has('warp')) { morale += 2; notes.push('Варп: +2 к потере морали'); }
  if (f.has('primitive')) { armorAdd += 1; notes.push('Примитивное: броня цели +1'); }
  if (f.has('gauss') && ctx.die === 10) { ignoreArmor = true; notes.push('Гаусс: броня не учитывается'); }
  return { damage, coverMod, armorAdd, morale, ignoreCover, ignoreArmor, notes };
}
/** Эффекты попадания: яд (не по технике), шок (отдельный d10 1–3), сеть. */
export function hitEffects(wp, { targetVehicle = false, shockRoll = 10 } = {}) {
  const f = wp?.features || new Set();
  return { poison: f.has('toxic') && !targetVehicle, stun: f.has('shock') && shockRoll <= 3, snare: f.has('snare') };
}
/** «Площадь»: 3 ракеты падают в случайные клетки зоны из 7 (центр — индекс 0). */
export const blastCells = (rand = Math.random) => [0, 1, 2].map(() => Math.floor(rand() * 7));
/** «Осколки»: соседи получают ⅓ урона с округлением вверх. */
export const fragSplash = dmg => Math.ceil(Math.max(0, Number(dmg) || 0) / 3);
export { MELEE_GROUPS };
