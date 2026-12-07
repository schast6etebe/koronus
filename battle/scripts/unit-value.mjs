// Ценность отряда (своё правило, баланс 0.100.0): цена шаблона и трофеи за уничтожение.
// Обычная гвардия — 10, вся остальная пехота — 20; техника — по таблице ступеней ведущего
// (багги 100, БТР 200, средний танк 350, тяжёлый 600, сверхтяжёлый 1200, титан 4000).
// Трофеи: за уничтоженный вражеский отряд — 10 (обычная пехота) или 20 (остальное) зубов/жертв;
// за технику ещё 10% её ступени металлом. Чистые функции.
import { WALKERS, HEAVY_WALKERS } from './rules.mjs';

export const TIERS = Object.freeze({ buggy: 100, apc: 200, medium: 350, heavy: 600, superHeavy: 1200, titan: 4000 });
// Цены 0.104.0 по лаборатории боя (отсчёт: Леман Русс = 350): обычная пехота 20, специальная 25.
export const REGULAR_PRICE = 20, SPECIAL_PRICE = 25;
// Трофеи — по таблице ведущего, от цен не зависят: обычная пехота 10, остальное 20, техника 20 + 10% ступени металлом.
export const BLOOD_REGULAR = 10, BLOOD_SPECIAL = 20, VEHICLE_BLOOD = 20, METAL_SHARE = 0.1;
// Замеренные цены отдельных шаблонов (без снаряжения).
export const PRICE_FIX = Object.freeze({
  'rt-heavy': 25, 'rt-ogryn': 20, 'rt-russ': 350,
  'rogal-steel-bastion': 40, // 0.112.4: «Расчёт и Баллистика»; лаборатория — эффективность 1,86 при цене 34
  'ork-boyz': 45, 'ork-nobz': 25, 'ork-meganobz': 35, 'ork-tankbustas': 28, 'ork-gretchin': 6,
  'ork-buggy': 120, 'ork-battlewagon': 240, 'ork-deff-dread': 180,
  'chaos-helbrute': 200, 'chaos-defiler': 460,
  // 0.114.0: цены под тиры (unit-tiers.mjs, tools/tier-tune.mjs)
  'manibeg-glorious-blades': 48, 'rogal-wrath-ram': 360, 'rt-chimera': 168, 'rt-melta': 42, 'rt-sentinel': 92,
  'ork-stormboyz': 16, 'ork-troveschik': 22,
});
// Незамеренная техника: шагоходы дешевле ступени (×0,55), тяжёлые шагоходы ×0,4 — так вышло у замеренных.
const VEHICLE_KINDS = new Set(['lightVehicle', 'mediumTank', 'heavyTank', 'artillery', 'superHeavy', 'titan']);
/** Обычная гвардия: культисты и гвардия-предатели (ступени 1–2 Хаоса) и линейная пехота без тяжёлой брони. */
const CHAOS_REGULAR = new Set(['chaos-cultist', 'chaos-traitor-vanguard', 'chaos-traitor-guard', 'chaos-traitor-grenade', 'chaos-traitor-flamer']);
// Ступени по шаблону, где вид в ростере не совпадает с таблицей (своё правило).
const TIER_OF = Object.freeze({
  'carreon-roaming-jackals': TIERS.buggy, 'ork-buggy': TIERS.buggy, 'ork-trukk': TIERS.buggy, 'ork-squiggoth': TIERS.buggy,
  'rt-chimera': TIERS.apc, 'chaos-cargo8': TIERS.apc, 'ork-boebanka': TIERS.apc, 'ork-grot-tanks': TIERS.apc, 'ork-battlewagon': TIERS.apc,
  // Леман Руссы — основной боевой танк: средняя ступень.
  'rt-russ': TIERS.medium, 'rt-vanquisher': TIERS.medium, 'rt-demolisher': TIERS.medium,
  'rogal-wrath-ram': TIERS.heavy, 'manibeg-howling-wolves': TIERS.heavy,
  'rt-baneblade': TIERS.superHeavy, 'chaos-tormentor-devil': TIERS.superHeavy, 'chaos-dragon': TIERS.superHeavy, 'ork-stompa': TIERS.superHeavy,
  'ork-gorkanaft': TIERS.heavy, 'ork-gargant': TIERS.titan,
  // Орочья авиация — по сумме эволюций.
  'ork-burna-bommer': 150, 'ork-blitza-bommer': 250, 'ork-dakkajet': 450,
});
const KIND_TIER = { lightVehicle: TIERS.buggy, mediumTank: TIERS.medium, heavyTank: TIERS.heavy, artillery: TIERS.medium, superHeavy: TIERS.superHeavy, titan: TIERS.titan };

export const isAirTpl = t => t?.category === 'air';
export const isVehicleTpl = t => !!t && (VEHICLE_KINDS.has(t.kind) || isAirTpl(t));
export const isRegularTpl = t => !!t && !isVehicleTpl(t) && t.kind !== 'heavyInfantry' && (t.category === 'line' || CHAOS_REGULAR.has(t.id));
/** Ступень техники по таблице (0 — не техника). */
export function vehicleTier(t) {
  if (!isVehicleTpl(t)) return 0;
  if (TIER_OF[t.id]) return TIER_OF[t.id];
  if (HEAVY_WALKERS.has(t.id)) return TIERS.superHeavy;
  if (WALKERS.has(t.id)) return TIERS.medium;
  if (isAirTpl(t)) return TIERS.heavy;
  return KIND_TIER[t.kind] || TIERS.buggy;
}
/** Цена шаблона до снаряжения. */
export function templatePrice(t) {
  if (!t) return REGULAR_PRICE;
  if (PRICE_FIX[t.id] != null) return PRICE_FIX[t.id];
  if (isVehicleTpl(t)) { const tier = vehicleTier(t); return HEAVY_WALKERS.has(t.id) ? Math.round(tier * 0.4) : WALKERS.has(t.id) ? Math.round(tier * 0.55) : tier; }
  return isRegularTpl(t) ? REGULAR_PRICE : SPECIAL_PRICE;
}
/** Трофей за уничтоженный отряд: {blood, metal}. blood — зубы оркам или жертвы Хаосу. */
export function killReward(t) {
  if (!t) return { blood: BLOOD_REGULAR, metal: 0 };
  if (isVehicleTpl(t)) return { blood: VEHICLE_BLOOD, metal: Math.round(vehicleTier(t) * METAL_SHARE) };
  return { blood: isRegularTpl(t) ? BLOOD_REGULAR : BLOOD_SPECIAL, metal: 0 };
}
/** Сумма трофеев за список уничтоженных шаблонов с множителем (победа/ничья 1, поражение 0.5). */
export function spoilsOf(templates, mult = 1) {
  let blood = 0, metal = 0;
  for (const t of templates) { const r = killReward(t); blood += r.blood; metal += r.metal; }
  return { blood: Math.floor(blood * mult), metal: Math.floor(metal * mult), count: templates.length };
}
