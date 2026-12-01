import {vigilActive} from '../navigator/view.mjs';
import {handsRequired} from '../character/scripts/combat.mjs';
import {assigned} from '../core/talents.mjs';
import {featureEffects} from '../features/model.mjs';
import {reloadCost} from '../weapons/rules.mjs';
const norm = s => String(s || '').toLowerCase().replaceAll('ё', 'е').replace(/[\s_-]/g, '');
const aliases = {
  quickDraw: ['Быстрое выхватывание', 'Quick Draw'],
  rapidReload: ['Быстрая перезарядка', 'Rapid Reload'],
  wallOfSteel: ['Стена стали', 'Wall of Steel'],
  stepAside: ['Шаг в сторону', 'Step Aside']
};
export function hasTalent(actor, id) {
  const names = [id, ...(aliases[id] || [])].map(norm);
  return [...Object.values(assigned(actor)), ...Array.from(actor?.items || []).filter(i => ['talent', 'trait'].includes(i.type))]
    .some(t => names.includes(norm(t.id)) || names.includes(norm(t.name))) ||
    featureEffects(actor).effects.some(e => e.type === 'talent' && names.includes(norm(e.id)));
}
export const reactionBonuses = actor => ({parry: hasTalent(actor, 'wallOfSteel'), dodge: hasTalent(actor, 'stepAside'), extra: hasTalent(actor,'Гиперактивные нимуны'), vigil: vigilActive(actor)});
export function readyCost(actor, weapon, method = 'draw') {
  if (!['draw', 'dropDraw', 'stowDraw', 'stow'].includes(method)) throw Error('Неизвестный способ смены оружия.');
  const quick = weapon && hasTalent(actor, 'quickDraw') &&
    (['Пистолет', 'Pistol', 'Основное', 'Basic', 'Лёгкое'].includes(weapon.weaponClass) || (weapon.kind === 'melee' && handsRequired(weapon) === 1));
  return method === 'stow' ? 1 : (quick ? 0 : 1) + (method === 'stowDraw' ? 1 : 0);
}
export const reloadUnits = (actor, weapon) => hasTalent(actor, 'rapidReload') ? Math.floor(reloadCost(weapon) / 2) : reloadCost(weapon);
