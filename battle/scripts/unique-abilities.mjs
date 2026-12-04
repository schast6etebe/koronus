// Уникальные особенности именных отрядов династий (правила ведущего, 0.112.0). Чистые данные и функции.
// Ауры пересчитываются в начале каждого хода (main.mjs) и лежат в unit.fx.abilityAura {damage, range, armor}.
export const UNIQUE_ABILITIES = Object.freeze({
  'rogal-steel-bastion': { name: 'Расчёт и Баллистика', quality: 55, doubleAttack: true, secondWeapon: true,
    aura: { radius: 5, damage: 2, range: 2, self: true },
    text: 'Двойная атака: может атаковать дважды за свой ход. Носит 2 вида оружия (второе — в проекте отряда). Аура 5 клеток: себе и союзникам +2 к урону и +2 к дальности атаки.' },
  'manibeg-golden-lions': { name: 'Честь и Слава — наш щит!', quality: 55, armor: 2,
    aura: { radius: 3, armor: 1, damage: 2, self: true, selfSkip: ['armor'] },
    text: 'Аура 3 клетки: свои отряды в зоне +1 к броне и +2 к урону. Сам отряд: +2 к естественной броне и +2 к урону (броня ауры на него не действует).' },
  'carreon-hematite-blade': { name: 'Мы — несущие смерть', quality: 55, extraReaction: true, vsInfantry: 3, doubleAttack: true, shootEngaged: true,
    ward: { reduce: 3 },
    text: 'Вторая реакция. +3 урона по пехоте. Двойная атака. Может стрелять, когда рядом враг ближнего боя. Когда отряд атакуют, игрок может потратить реакцию на тест мастерства (d100 ≤ 55): урон −3, не чаще раза за ход.' },
});
// Для симуляций: KOR_NO_ABILITIES=1 выключает особенности (сравнение «с особенностью / без»).
const OFF = Boolean(globalThis.process?.env?.KOR_NO_ABILITIES);
export const abilityOf = u => (OFF ? null : UNIQUE_ABILITIES[u?.templateId] || null);
/** Сколько атак за ход: 2 с «двойной атакой», иначе 1. */
export const attacksPerTurn = u => (abilityOf(u)?.doubleAttack ? 2 : 1);
/**
 * Аура для отряда: sources — [{unit, distance, self}] своих живых отрядов. Берётся наибольшее значение
 * каждой прибавки (ауры одного вида не складываются).
 */
export function auraFor(sources) {
  const out = { damage: 0, range: 0, armor: 0 };
  for (const s of sources) {
    const a = abilityOf(s.unit)?.aura; if (!a || s.distance > a.radius || (s.self && !a.self)) continue;
    for (const k of Object.keys(out)) if (!(s.self && a.selfSkip?.includes(k))) out[k] = Math.max(out[k], Number(a[k]) || 0);
  }
  return out;
}
