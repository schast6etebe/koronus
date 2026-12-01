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
  const t = traitsOf(slot); if (!u || !t || !(t.armor || t.pen || t.quality || t.vehMove)) return u;
  const inf = INF.includes(u.kind), big = !inf || u.kind === 'heavyInfantry', b = big && t.heavyBonus ? t.heavyBonus : null;
  if (t.armor) { u.talents = { ...(u.talents || {}), doctrineArmor: { effect: 'armor', value: b ?? t.armor } }; }
  if (t.pen && u.weapon) u.weapon = { ...u.weapon, penetration: (Number(u.weapon.penetration) || 0) + (b ?? t.pen) };
  if (t.quality) u.quality = (Number(u.quality) || 35) + t.quality;
  if (t.vehMove && !inf) u.movement = (Number(u.movement) || 3) + t.vehMove;
  u.dynastyTraits = slot;
  return u;
}
/** Отряд — специалист (для лимита Манибега): пехота, кроме обычной гвардии; элита не считается. */
export const isSpecialist = (u, isRegular) => INF.includes(u?.kind) && !isRegular(u) && !u?.elite;
