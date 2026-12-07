// Градация отрядов по тирам (правило пользователя, 0.114.0). Сила = результат лаборатории снаряжения
// (tools/gear-lab.mjs, умный ИИ, лучшая сборка против эталонных противников на равный бюджет; 0 — наравне).
//  Тир 1 — «затычки»: массовые, полезные, но невыгодные: сила −0,20 … +0,10.
//  Тир 2 — уверенные середнячки: +0,15 … +0,35.
//  Тир 3 — сильные и выгодные: выше +0,40.
export const TIER_BANDS = Object.freeze({ 1: [-0.2, 0.1], 2: [0.15, 0.35], 3: [0.4, 0.7] });
export const TIER_TARGET = Object.freeze({ 1: -0.05, 2: 0.25, 3: 0.5 });
export const TIER_NAMES = Object.freeze({ 1: 'Тир 1 — массовые', 2: 'Тир 2 — середнячки', 3: 'Тир 3 — элита' });
const T = (tier, ids) => ids.map(id => [id, tier]);
export const UNIT_TIERS = Object.freeze(Object.fromEntries([
  // Вольные торговцы
  ...T(1, ['rt-guard', 'rt-sapper', 'manibeg-glorious-blades']),
  ...T(2, ['rt-rocket', 'rt-melta', 'rt-heavy', 'rt-sniper', 'rt-ogryn', 'rt-sentinel', 'rt-chimera', 'rt-hydra', 'rt-cerberus', 'rt-basilisk',
    'rogal-iron-grip', 'carreon-silent-hand', 'carreon-roaming-jackals']),
  ...T(3, ['rt-russ', 'rt-vanquisher', 'rt-demolisher', 'rogal-steel-bastion', 'rogal-wrath-ram', 'manibeg-golden-lions', 'manibeg-howling-wolves', 'carreon-hematite-blade']),
  // Орки
  ...T(1, ['ork-boyz', 'ork-gretchin', 'ork-snoriki', 'ork-squighandler', 'ork-grot-tanks', 'ork-buggy', 'ork-trukk']),
  ...T(2, ['ork-nobz', 'ork-stormboyz', 'ork-kommandos', 'ork-tankbustas', 'ork-flash-gitz', 'ork-troveschik', 'ork-painboy', 'ork-mek', 'ork-wyrdboy', 'ork-wartruck', 'ork-boebanka']),
  ...T(3, ['ork-meganobz', 'ork-battlewagon', 'ork-deff-dread', 'ork-squiggoth']),
  // Хаос (цена — средняя рулетка скверны; подстройка отдельно)
  ...T(1, ['chaos-cultist', 'chaos-traitor-guard', 'chaos-mutant', 'chaos-cherub']),
]));
export const tierOf = id => UNIT_TIERS[id] || null;
/** Попадает ли сила в полосу своего тира: 0 — да, −1 — слабее, +1 — сильнее. */
export function bandCheck(id, score) {
  const t = tierOf(id); if (!t) return null; const [lo, hi] = TIER_BANDS[t];
  return score < lo ? -1 : score > hi ? 1 : 0;
}
