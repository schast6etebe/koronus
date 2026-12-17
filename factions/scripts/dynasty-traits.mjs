// Особенности династий вольных торговцев (своё правило, 0.110.0). Слот династии: rt1 Рогал, rt2 Фон Манибег, rt3 Дон Карреон.
// Чистые данные и функции: применяются к новым отрядам из проектов, к закупке и к поставке.
export const DYNASTY_TRAITS = Object.freeze({
  rt1: { name: 'Династия Рогал', armor: 1, pen: 1, heavyBonus: 2, quality: 5, vehMove: 1,
    lines: ['Броня +1 и пробитие брони +1 у всех новых отрядов; у тяжёлой пехоты и техники — +2.', 'Мастерство отрядов +5.', 'Техника ходит в бою на 1 гекс дальше.'] },
  rt2: { name: 'Династия Фон Манибег', income: 300, specialCap: 5, banned: ['rt-baneblade'],
    lines: ['Поставка 300 снабжения за цикл вместо 200.', 'Не больше 5 отрядов специалистов (всё, кроме обычной гвардии и техники); элитные отряды в лимит не входят.', '«Гибельный клинок» недоступен.'] },
  rt3: { name: 'Династия Дон Карреон',
    lines: ['«Кража данных» героев: до 2 ступеней пеленга врага, раз в 10 ходов на героя.', 'Засады Карреона замечают на 20% реже.'] },
});
export const traitsOf = slot => DYNASTY_TRAITS[slot] || null;
const INF = ['lightInfantry', 'infantry', 'heavyInfantry'];
/** Новый отряд династии: бонусы Рогала (броня, пробитие, мастерство, ход техники). Возвращает тот же объект. */
export function applyDynastyTraits(u, slot) {
  const t = typeof slot === 'object' ? slot : traitsOf(slot); if (!u || !t || !(t.armor || t.pen || t.quality || t.vehMove)) return u;
  const inf = INF.includes(u.kind), big = !inf || u.kind === 'heavyInfantry', b = big && t.heavyBonus ? t.heavyBonus : null;
  if (t.armor) { u.talents = { ...(u.talents || {}), doctrineArmor: { effect: 'armor', value: b ?? t.armor } }; }
  if (t.pen && u.weapon) u.weapon = { ...u.weapon, penetration: (Number(u.weapon.penetration) || 0) + (b ?? t.pen) };
  if (t.quality) u.quality = (Number(u.quality) || 35) + t.quality;
  if (t.vehMove && !inf) u.movement = (Number(u.movement) || 3) + t.vehMove;
  u.dynastyTraits = typeof slot === 'object' ? 'custom' : slot;
  return u;
}
/** Отряд — специалист (для лимита Манибега): пехота, кроме обычной гвардии; элита не считается. */
export const isSpecialist = (u, isRegular) => INF.includes(u?.kind) && !isRegular(u) && !u?.elite;

// 0.120.0: особенности — отдельные пункты, ведущий выбирает их галочками для любой фракции вольных торговцев.
// Старые миры: если у фракции выбор ещё не сохранён, пункты и уникальные отряды берутся по слоту (первые три династии).
export const TRAIT_ITEMS = Object.freeze([
  { id: 'armor', section: 'army', from: 'rt1', label: 'Броня +1 у новых отрядов (тяжёлая пехота и техника +2)' },
  { id: 'pen', section: 'army', from: 'rt1', label: 'Пробитие брони +1 у новых отрядов (тяжёлая пехота и техника +2)' },
  { id: 'quality', section: 'army', from: 'rt1', label: 'Мастерство отрядов +5' },
  { id: 'vehMove', section: 'army', from: 'rt1', label: 'Техника ходит в бою на 1 гекс дальше' },
  { id: 'fort', section: 'map', from: 'rt1', label: 'Укрепления ×2 (гарнизон из отрядов фракции) — глобальная карта' },
  { id: 'income', section: 'economy', from: 'rt2', label: 'Поставка 300 снабжения за цикл вместо 200' },
  { id: 'specialCap', section: 'limits', from: 'rt2', label: 'Недостаток: не больше 5 отрядов специалистов (элита не в счёт)' },
  { id: 'noBaneblade', section: 'limits', from: 'rt2', label: 'Недостаток: «Бейнблейд» недоступен' },
  { id: 'dataTheft', section: 'map', from: 'rt3', label: '«Кража данных» героев: до 2 ступеней пеленга врага, раз в 10 ходов — глобальная карта' },
  { id: 'ambush', section: 'map', from: 'rt3', label: 'Засады фракции замечают на 20% реже — глобальная карта' },
]);
/** Разделы особенностей (0.121.0): без привязки к названиям династий. */
export const TRAIT_SECTIONS = Object.freeze({ army: 'Армия', economy: 'Экономика', map: 'Глобальная карта', limits: 'Ограничения' });
export const SLOT_NAMES = Object.freeze({ rt1: 'Рогал', rt2: 'Фон Манибег', rt3: 'Дон Карреон' });
/** Пункты по старому слоту (для миров до 0.120.0). */
export const slotPicks = slot => TRAIT_ITEMS.filter(t => t.from === slot).map(t => t.id);
/** Выбранные пункты фракции: сохранённый выбор или старый слот. */
export function traitPicks(data, slot = data?.dynastySlot) {
  if (Array.isArray(data?.traitPicks)) return data.traitPicks.filter(id => TRAIT_ITEMS.some(t => t.id === id));
  return slot ? slotPicks(slot) : [];
}
/** Особенности фракции одним объектом — в том же виде, что DYNASTY_TRAITS[slot]. */
export function traitsFor(data, slot = data?.dynastySlot) {
  if ((data?.factionType || 'rogue-trader') !== 'rogue-trader') return null;
  const p = new Set(traitPicks(data, slot)); if (!p.size) return null;
  const t = { name: 'Особенности фракции', picks: [...p], lines: TRAIT_ITEMS.filter(x => p.has(x.id)).map(x => x.label), banned: [] };
  if (p.has('armor')) t.armor = 1; if (p.has('pen')) t.pen = 1; if (t.armor || t.pen) t.heavyBonus = 2;
  if (p.has('quality')) t.quality = 5; if (p.has('vehMove')) t.vehMove = 1;
  if (p.has('fort')) t.fort = true; if (p.has('income')) t.income = 300; if (p.has('specialCap')) t.specialCap = 5;
  if (p.has('noBaneblade')) t.banned.push('rt-baneblade'); if (p.has('dataTheft')) t.dataTheft = true; if (p.has('ambush')) t.ambush = true;
  return t;
}
