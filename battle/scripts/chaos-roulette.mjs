// Гарантированный призыв Хаоса (своё правило, 0.106.0; заменил рулетку): комплект отряда зависит только от скверны.
// Ступень = тысяча скверны − 1 (0…9): до 2000 — голый отряд; 2000 — 1 дешёвый случайный предмет;
// 3000+ — бюджет «ступень/9» полного комплекта, и каждая ступень не меньше предыдущей + самый дешёвый предмет.
// Предметы внутри бюджета — случайные. Благословение — отдельная механика (выбор в проекте, уровень даёт ведущий).
import { ARMY_GEAR, gearErrors } from './army-gear.mjs';
import { unitBaseArmor } from './rules.mjs';
import { findWeapon } from './army-weapons.mjs';

export const TAINT_MAX = 10000, GRADES = 9, SUMMON_STEP = 1000;
const clampT = v => Math.max(0, Math.min(TAINT_MAX, Number(v) || 0));

/** Ступень призыва при скверне taint: 0 (до 2000) … 9 (10 000). */
export function summonGrade(taint) { return Math.max(0, Math.min(GRADES, Math.floor(clampT(taint) / SUMMON_STEP) - 1)); }

const has = (g, kind) => !g.kinds || g.kinds.includes(kind);
// Что логически может носить отряд (своё правило): потолок брони, допустимые группы снаряжения.
// Демоны, звери и чудовища снаряжения не носят — у них только благословение.
// Пределы по типу (своё правило 0.100.0): сколько предметов снаряжения и модификаций, до какого качества оружия.
const A = (armorMax, groups, extra = {}) => Object.freeze({ armorMax, groups: new Set(groups), ...extra });
const HUMAN = ['stealth', 'gas', 'detect', 'medical', 'command', 'mobility', 'grenade', 'drug', 'mine', 'bionic', 'other'];
export const ARCHETYPES = Object.freeze({
  rabble: A(4, HUMAN, { gearMax: 1, modMax: 1, quality: 'good' }),                                         // культисты, мутанты, псайкеры-отступники, марионетки
  guard: A(6, [...HUMAN, 'shield'], { gearMax: 2, modMax: 1, quality: 'best' }),                           // Гвардия-предатели: до панцирной брони, без силовой
  brute: A(6, ['gas', 'detect', 'medical', 'command', 'grenade', 'drug', 'bionic', 'other', 'shield'], { gearMax: 1, modMax: 0, quality: 'good' }), // огрины, здоровяки
  legion: A(8, [...HUMAN, 'shield', 'field'], { gearMax: 3, modMax: 2, quality: 'relic' }),                 // Легионеры: силовая броня, поля
  vehicle: A(0, [], { gearMax: 2, modMax: 1, quality: 'best', vehicleGear: new Set(['voxBead', 'voxCaster', 'auspex', 'sealedHull', 'vSmoke', 'vHunterKiller', 'vDozer', 'vExtraArmor', 'vCamo', 'vSearchlight', 'vTrackGuards', 'vPintleStubber', 'vPintleStorm', 'vMinePlough', 'vRoughTerrain', 'vCeramite', 'vDaemonic', 'vDestroyerBlades', 'vHavoc']) }),
  daemon: A(0, [], { none: true }),
});
const ARCH_BY_ID = {
  rabble: ['chaos-cultist', 'chaos-mutant', 'chaos-renegade-psyker', 'chaos-warlock-puppet'],
  guard: ['chaos-traitor-vanguard', 'chaos-traitor-guard', 'chaos-traitor-grenade', 'chaos-traitor-flamer'],
  brute: ['chaos-traitor-ogryn', 'chaos-brute-mutant', 'chaos-blood-butcher'],
  legion: ['chaos-space-marine', 'chaos-dark-apostle', 'chaos-warpsmith-arkturian'],
  vehicle: ['chaos-cargo8', 'chaos-sentry', 'chaos-helbrute', 'chaos-eater-dropship', 'chaos-defiler', 'chaos-hellblade', 'chaos-helltalon', 'chaos-steel-devil', 'chaos-soulgrinder', 'chaos-tormentor-devil'],
};
const ARCH_OF = Object.fromEntries(Object.entries(ARCH_BY_ID).flatMap(([a, ids]) => ids.map(id => [id, a])));
/** Архетип отряда: по шаблону; неизвестные — демоны (ничего не носят). */
export const archetypeOf = unit => ARCH_OF[unit?.templateId] || (VEHICLES.has(unit?.kind) ? 'vehicle' : 'daemon');
const VEHICLES = new Set(['lightVehicle', 'mediumTank', 'heavyTank', 'artillery']);
const GEAR_SKIP = new Set(['grenStikk', 'grenPlasma', 'xenoAuspex', 'eldarField', 'holoField', 'teleporter', 'auspexLocke', 'trackingDevice', 'earlyWarning', 'targetLock', 'mechadendrites', 'mounts', 'warDogs', 'cyberMastiffs', 'holyIcon', 'litany', 'holyOil']);
const ARMOR_OK = new Set(['armorPrimitive', 'armorFlak', 'armorMesh', 'armorCarapace', 'armorHeavyCarapace', 'armorPower', 'armorTerminator']);
const RANGED_MODS = new Set(['scope', 'collimator', 'bayonet', 'mag', 'underbarrel', 'designator', 'gyro', 'twin']);
const VEHICLE_MODS = new Set(['gyro', 'twin']);
/** Линейки оружия: улучшение — только вверх по своей линейке (огнемёт → тяжёлый огнемёт). Цена — 15 за ступень. */
export const WEAPON_LINES = Object.freeze([
  ['Ручной огнемёт', 'Огнемёт', 'Тяжёлый огнемёт'],
  ['Лазган', 'Хеллган'],
  ['Болт-пистолет', 'Болтер', 'Штурм-болтер', 'Тяжёлый болтер'],
  ['Плазменный пистолет', 'Плазмаган', 'Плазменная пушка'],
  ['Инферно-пистолет', 'Мельтаган', 'Мульти-мельта'],
  ['Цепной меч', 'Цепной топор', 'Эвисцератор'],
  ['Силовой меч', 'Силовой кулак'],
  ['Гранатомёт (осколочные)', 'Гранатомёт (крак)'],
  ['Автоган', 'Тяжёлый стаббер'],
]);
export const WEAPON_STEP_PRICE = 15; // ×3, как каталог снаряжения
/** Варианты замены оружия отряда: [{name, price, weapon}] — числа шаблона сдвигаются на разницу по таблице. */
export function weaponUpgrades(unit) {
  const cur = findWeapon(unit?.weapon?.name, { melee: Number(unit?.weapon?.range) <= 1 });
  const line = cur && WEAPON_LINES.find(l => l.includes(cur.name));
  if (!line) return [];
  const i = line.indexOf(cur.name), w = unit.weapon;
  return line.slice(i + 1).map((name, k) => {
    const nx = findWeapon(name);
    return { name: `Оружие: ${name}`, weaponName: name, price: WEAPON_STEP_PRICE * (k + 1), group: 'weapon', id: `weapon:${name}`,
      weapon: { ...w, name, range: Math.max(1, (Number(w.range) || 0) + nx.range - cur.range), penetration: Math.max(0, (Number(w.penetration) || 0) + nx.pen - cur.pen), bonus: (Number(w.bonus) || 0) + nx.bonus - cur.bonus } };
  });
}

/** Что вообще может выпасть отряду: по категориям, с учётом архетипа. */
export function roulettePools(unit) {
  const kind = unit?.kind || 'infantry', melee = Number(unit?.weapon?.range) <= 1, arch = ARCHETYPES[archetypeOf(unit)];
  if (arch.none) return { weapon: [], quality: [], armor: [], gear: [], mod: [] };
  // Своя броня отряда (как в бою: броня = мощь шаблона): выпадает только броня лучше своей и не выше потолка архетипа.
  const baseArmor = unitBaseArmor(unit), vehicle = Boolean(arch.vehicleGear);
  return {
    weapon: weaponUpgrades(unit),
    quality: ARMY_GEAR.filter(g => g.group === 'quality' && g.weaponQuality !== 'poor' && QUALITY_RANK[g.weaponQuality] <= QUALITY_RANK[arch.quality || 'relic']),
    armor: vehicle ? [] : ARMY_GEAR.filter(g => g.group === 'armor' && ARMOR_OK.has(g.id) && has(g, kind) && g.armorValue > baseArmor && g.armorValue <= arch.armorMax),
    gear: vehicle ? ARMY_GEAR.filter(g => arch.vehicleGear.has(g.id))
      : ARMY_GEAR.filter(g => arch.groups.has(g.group) && !GEAR_SKIP.has(g.id) && g.kind !== 'upgrade' && has(g, kind)),
    mod: ARMY_GEAR.filter(g => g.group === 'weaponMod' && has(g, kind) && (vehicle ? VEHICLE_MODS.has(g.wmod) : melee ? g.wmod === 'monoedge' : RANGED_MODS.has(g.wmod))),
  };
}
const QUALITY_RANK = { good: 1, best: 2, relic: 3 };
// Пределы: одно оружие, одно качество, одна броня; снаряжение и модификации — по типу отряда.
export function capsOf(unit) { const a = ARCHETYPES[archetypeOf(unit)]; return { weapon: 1, quality: 1, armor: 1, gear: a.gearMax ?? 0, mod: a.modMax ?? 0 }; }
const lineOf = g => g.group === 'weapon' ? null : g.name;
const errsWith = (unit, taken, g) => gearErrors([...taken.filter(Boolean), lineOf(g)].filter(Boolean), { kind: unit?.kind, faction: 'chaos', templateId: unit?.templateId });

/** Цена полного комплекта: самое дорогое из каждой категории до предела, с учётом совместимости. */
export function maxKitCost(unit) {
  const pools = roulettePools(unit), taken = [], CAPS = capsOf(unit);
  let cost = 0;
  for (const [cat, list] of Object.entries(pools)) {
    let n = 0;
    for (const g of [...list].sort((a, b) => b.price - a.price)) {
      if (n >= CAPS[cat]) break;
      if (errsWith(unit, taken, g).length) continue;
      taken.push(lineOf(g)); cost += g.price; n++;
    }
  }
  return Math.round(cost * 100) / 100;
}
/**
 * Тратит бюджет случайно: случайная категория, где есть что купить, и случайный предмет в ней.
 * Покупки идут, пока остатка хватает хоть на что-то совместимое; сгорает только остаток, на который купить уже нечего.
 * Возвращает {lines, weapon, spent}: weapon — новое оружие (или null).
 */
export function spendBudget(unit, budget, rand = Math.random, maxItems = Infinity) {
  const pools = roulettePools(unit), taken = [], count = {}, CAPS = capsOf(unit);
  let left = Math.max(0, Number(budget) || 0), spent = 0, weapon = null;
  const pick = arr => arr[Math.floor(rand() * arr.length) % arr.length];
  for (let guard = 0; guard < 400 && guard < maxItems; guard++) {
    const options = Object.entries(pools).map(([cat, list]) => [cat, list.filter(g => (count[cat] || 0) < CAPS[cat] && g.price <= left
      && !taken.includes(lineOf(g) ?? g.id) && !errsWith(unit, taken, g).length)]).filter(([, l]) => l.length);
    if (!options.length) break;
    // Категория — случайно; в «одноместных» (оружие, качество, броня) берётся лучшее, на что хватает остатка,
    // иначе случайная дешёвая покупка навсегда закрыла бы дорогую и 100% не давали бы полного комплекта.
    const [cat, list] = pick(options), g = CAPS[cat] === 1 ? list.reduce((a, b) => (b.price > a.price ? b : a)) : pick(list);
    if (cat === 'weapon') { weapon = g.weapon; taken.push(g.id); } else taken.push(g.name);
    count[cat] = (count[cat] || 0) + 1; left -= g.price; spent += g.price;
  }
  return { lines: taken.filter(x => !String(x).startsWith('weapon:')), weapon, spent: Math.round(spent * 100) / 100 };
}
/** Полный призыв: ступень по скверне, бюджет и комплект. */
// Терминаторская броня легионеров (своё правило): не сразу — только на ступени 8+ (9000+ скверны), и то с шансом 0,5%.
// Заменяет выпавшую броню; несовместимое с ней снаряжение снимается.
export const TERMINATOR_GRADE = 8, TERMINATOR_CHANCE = 0.005;
/** Самый дешёвый предмет, который отряд может получить. */
export function cheapestItem(unit) {
  const ps = Object.values(roulettePools(unit)).flat().filter(g => !errsWith(unit, [], g).length).map(g => g.price);
  return ps.length ? Math.min(...ps) : 0;
}
/** Бюджет ступени: max(полный × ступень/9, бюджет прошлой ступени + самый дешёвый предмет), не больше полного. */
export function summonBudget(unit, grade) {
  const g = Math.max(0, Math.min(GRADES, Math.floor(Number(grade) || 0))); if (!g) return 0;
  const full = maxKitCost(unit), low = cheapestItem(unit); let b = 0;
  for (let k = 1; k <= g; k++) b = Math.max(full * k / GRADES, b + low);
  return Math.round(Math.min(full, b) * 100) / 100;
}
export function chaosRoll(unit, { taint = 0, rand = Math.random } = {}) {
  const grade = summonGrade(taint), full = maxKitCost(unit), budget = summonBudget(unit, grade);
  // Случайные покупки иногда упираются в несовместимость; из 20 попыток берётся самая полная, чтобы ступень не «проседала».
  let best = { lines: [], spent: 0, weapon: null };
  if (grade) for (let i = 0; i < 20; i++) { const r = spendBudget(unit, budget, rand, grade === 1 ? 1 : Infinity); if (r.spent > best.spent) best = r; if (best.spent >= budget - 1e-9) break; }
  let { lines, spent, weapon } = best;
  let terminator = false;
  if (archetypeOf(unit) === 'legion' && grade >= TERMINATOR_GRADE && rand() < TERMINATOR_CHANCE) {
    const term = ARMY_GEAR.find(g => g.id === 'armorTerminator');
    const kept = lines.filter(l => ARMY_GEAR.find(g => g.name === l)?.group !== 'armor');
    lines = [term.name];
    for (const l of kept) if (!gearErrors([...lines, l], { kind: unit?.kind, faction: 'chaos' }).length) lines.push(l);
    terminator = true;
  }
  return { grade, budget, full, spent, lines, weapon, ...(terminator ? { terminator } : {}) };
}
