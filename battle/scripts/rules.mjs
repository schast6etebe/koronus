/** Pure tactical rules. No Foundry dependencies. */
import { NATURAL_ARMOR } from './stat-fix.mjs';
export const EQUIPMENT = Object.freeze({ light: -2, medium: 0, heavy: 2 });
export const TECHNOLOGY = Object.freeze({ feral: -1, feudal: 0, industrial: 1, technological: 2, imperial: 3 });
export const MOVEMENT = Object.freeze({ lightInfantry: 4, infantry: 3, heavyInfantry: 2, lightVehicle: 6, mediumTank: 5, heavyTank: 4, artillery: 2, other: 3 });
export const FACTIONS = Object.freeze({ orks: 'Орки', chaos: 'Хаос', rt1: 'Династия Рогал', rt2: 'Династия Фон Манибег', rt3: 'Династия Дон Карреон' });
export const UNIT_TYPES = Object.freeze({ lightInfantry: 'Лёгкая пехота', infantry: 'Обычная пехота', heavyInfantry: 'Тяжёлая пехота', lightVehicle: 'Лёгкая техника', mediumTank: 'Средний танк', heavyTank: 'Тяжёлый танк', artillery: 'Артиллерия', other: 'Другой' });
export const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
export function computePower(basePower, equipment, technology) {
  return Number(basePower) + Number(EQUIPMENT[equipment] ?? 0) + Number(TECHNOLOGY[technology] ?? 0);
}
export function computeArmor(basePower) { return Math.max(0, Number(basePower)); }
export function infantryMaxHp(personnel) { return Math.ceil(Math.max(0, Number(personnel)) / 10); }
export function lossTier(hp, maxHp) {
  if (maxHp <= 0 || hp <= 0) return 4;
  return clamp(Math.floor(((maxHp - hp) / maxHp) * 4 + 1e-10), 0, 4);
}
export function scaledDamage(die, power, hp, maxHp, bonus = 0) {
  const raw = Math.max(0, Number(die) + Number(power) + Number(bonus));
  return Math.ceil(raw * (1 - lossTier(hp, maxHp) / 4));
}
/** Morale rules v0.4.2: no implicit rounding; use one decimal in UI.
 * Damage-induced loss is already part of the base morale, not a duplicate penalty.
 * Other penalties (suppression, future weapons) accumulate independently.
 */
// bonus — правка максимальной морали ведущим (поле отряда moraleBonus): сдвигает и максимум, и текущую мораль.
export function maxMorale(quality, maxHp, bonus = 0) {
  return Math.max(0, (Number(quality ?? 35) + Number(maxHp)) / 2 + (Number(bonus) || 0));
}
export function currentMorale(quality, maxHp, hp, extraPenalty = 0, bonus = 0) {
  const missing = Math.max(0, Number(maxHp) - Number(hp));
  // Отрицательный штраф — бонус морали (знамения, гарнизон укрепления).
  return Math.max(0, (Number(quality ?? 35) + Number(maxHp) - missing / 2) / 2 + (Number(bonus) || 0) - (Number(extraPenalty) || 0));
}
export function moraleRetreat(quality, maxHp, hp, extraPenalty=0, fraction=0.2, bonus=0) {
  return Number(hp) > 0 && currentMorale(quality,maxHp,hp,extraPenalty,bonus) <= maxMorale(quality,maxHp,bonus)*fraction + 1e-9;
}
/** Reaction is tracked by the activation count of the defending army, NOT by round. */
export function reactionReady(reaction, battleId, sideActivation) {
  return !reaction || reaction.battleId !== battleId || reaction.usedOnActivation !== sideActivation;
}
export function suppressionPenalty(attackerCount, successfulReaction, causedDamage) {
  return causedDamage ? Math.max(0, attackerCount - (successfulReaction?1:0))*3 : 0;
}
export function finalDamage(totalScaled, armor, penetration = 0, cover = 0) {
  return Math.max(0, Math.ceil(totalScaled) - Math.max(0, Number(armor) + Number(cover) - Number(penetration)));
}
// Шагоходы (своё правило): зоны не замедляют, броня на 1 ниже, +2 урона оружием ближнего боя,
// связывание ближним боем не мешает стрелять. Определяются по шаблону.
export const WALKERS = Object.freeze(new Set(['rt-sentinel', 'chaos-sentry', 'chaos-helbrute', 'chaos-defiler', 'chaos-soulgrinder',
  'astartes-dread', 'mech-kastelan', 'ork-deff-dread', 'ork-gorkanaft', 'ork-stompa', 'ork-gargant']));
export const isWalker = unit => WALKERS.has(String(unit?.templateId || ''));
// Тяжёлые шагоходы и титаны: броня как у тяжёлой техники (без −1).
export const HEAVY_WALKERS = Object.freeze(new Set(['chaos-defiler', 'chaos-soulgrinder', 'mech-kastelan', 'ork-gorkanaft', 'ork-stompa', 'ork-gargant']));
export const walkerArmorMod = unit => (isWalker(unit) && !HEAVY_WALKERS.has(String(unit?.templateId || '')) ? -1 : 0);
// Броня техники (своё правило): оружие без свойства «Против техники» технику не пробивает —
// только на 10 кубика атаки 1 урон без брони («тысяча лазганов»). «Против лёгкой техники» бьёт лёгкую технику как обычно.
// Главное орудие любой машины всегда считается «Против техники»; второстепенное — по своим свойствам.
// Гаусс (лор некронов: луч разбирает цель на молекулы): по любой технике на 9–10 кубика — полный урон.
export const gaussBreaks = (features, die) => (features instanceof Set ? features : new Set(features || [])).has('gauss') && Number(die) >= 9;
export function armorShrugs({ features, targetInfantry, targetKind, vehicleMain = false }) {
  if (targetInfantry || vehicleMain) return false;
  const f = features instanceof Set ? features : new Set(features || []);
  if (f.has('antiTank')) return false;
  if (f.has('antiLight') && targetKind === 'lightVehicle') return false;
  return true;
}
export function cellsBetween(xa, ya, xb, yb, size) {
  return Math.ceil(Math.max(Math.abs(xb - xa), Math.abs(yb - ya)) / size - 1e-10);
}
export function moveLimit(move, previousMoves) {
  if (previousMoves === 0) return Math.max(0, Math.floor(move));
  if (previousMoves === 1) return Math.max(0, Math.floor(move / 2));
  return 0;
}
export function getTurnState(saved, round, maxAp = 2) {
  if (saved?.round === round) return { round, ap: clamp(Number(saved.ap ?? maxAp), 0, maxAp + (Number(saved.bonusAp) || 0)), ...(saved.bonusAp ? {bonusAp: Number(saved.bonusAp)} : {}), moves: Number(saved.moves ?? 0), attacked: Boolean(saved.attacked), ...(saved.attacks ? {attacks: Number(saved.attacks) || 0} : {}), ...(saved.hawk ? {hawk: true} : {}), ...(saved.jumped ? {jumped: true} : {}), ...(saved.cells ? {cells: Number(saved.cells) || 0} : {}), ...(saved.freeStep ? {freeStep: Number(saved.freeStep) > 1 ? Number(saved.freeStep) : true} : {}), ...(saved.rammed ? {rammed: true} : {}), ...(saved.fired ? {fired: {...saved.fired}} : {}) };
  return { round, ap: maxAp, moves: 0, attacked: false };
}
export function activeUpgradesAfterOrkMerge(upgradesA, upgradesB) {
  const a = [...new Set(upgradesA)], b = [...new Set(upgradesB)];
  const equal = a.length === b.length && a.every(x => b.includes(x));
  const permanent = a.length >= b.length ? a : b;
  return { permanent, activeSlots: equal ? permanent.length : Math.max(0, permanent.length - 1), lostOne: !equal && permanent.length > 0 };
}
export function canMerge(a, b) {
  if (!a || !b) return 'Не выбраны два отряда.';
  if (a.faction !== b.faction) return 'Отряды принадлежат разным фракциям.';
  if (a.faction !== 'orks') return 'В альфа-версии полевое объединение реализовано только для орков.';
  if (a.kind !== b.kind || !['infantry', 'heavyInfantry', 'lightInfantry'].includes(a.kind)) return 'Нужны совместимые пехотные отряды одного типа.';
  if (a.maxHp !== b.maxHp) return 'Для объединения требуется одинаковая исходная вместимость отрядов.';
  if (a.hp <= 0 || b.hp <= 0) return 'Уничтоженные отряды объединять нельзя.';
  if (a.hp + b.hp > a.maxHp) return 'Оставшаяся численность превышает вместимость одного отряда. Потери нельзя просто списать.';
  if (a.basePower !== b.basePower || a.technology !== b.technology || a.equipment !== b.equipment) return 'Параметры базовой подготовки несовместимы.';
  return null;
}
export const INFANTRY_KINDS = Object.freeze(['infantry', 'lightInfantry', 'heavyInfantry']);
/** Своя броня отряда без снаряжения: пехота — природная (по шаблону), техника — мощь шаблона. */
export function unitBaseArmor(u) {
  if (!INFANTRY_KINDS.includes(u?.kind || 'infantry')) return computeArmor(u?.basePower);
  return Math.max(0, Number(u?.naturalArmor ?? NATURAL_ARMOR[String(u?.templateId || '')] ?? 0) || 0);
}
export function makeUnit(data) {
  const kind = data.kind || 'infantry';
  const personnel = Math.max(1, Math.floor(Number(data.personnel) || 500));
  const maxHp = Math.max(1, Math.floor(Number(data.maxHp) || (['infantry','lightInfantry','heavyInfantry'].includes(kind) ? infantryMaxHp(personnel) : 20)));
  const basePower = Math.max(0, Math.floor(Number(data.basePower) || 4));
  const equipment = data.equipment in EQUIPMENT ? data.equipment : 'medium';
  const technology = data.technology in TECHNOLOGY ? data.technology : 'imperial';
  const upgrades = [...new Set(data.upgrades || [])];
  return {
    version: 1,
    templateId: String(data.templateId || ''),
    talents:{...(data.talents||{})},
    hpPerTen: Math.max(1, Math.floor(Number(data.hpPerTen ?? 1))),
    faction: data.faction in FACTIONS ? data.faction : 'rt1',
    kind, personnel, maxHp,
    hp: clamp(Number(data.hp ?? maxHp), 0, maxHp),
    quality: clamp(Math.floor(Number(data.quality ?? 35)), 1, 100),
    basePower, equipment, technology,
    power: computePower(basePower, equipment, technology),
    // 0.103.0: у пехоты своей брони нет (кроме природной); броня приходит из снаряжения. Техника — мощь шаблона.
    armor: unitBaseArmor({ ...data, kind, basePower }),
    armorRuleVersion: 3,
    cover: clamp(Number(data.cover ?? 0), 0, 100),
    blocksSight: Boolean(data.blocksSight),
    movement: Math.max(0, Math.floor(Number(data.movement ?? MOVEMENT[kind] ?? 3))),
    weapon: {
      name: String(data.weapon?.name || 'Автоган'),
      range: Math.max(0, Math.floor(Number(data.weapon?.range ?? 5))),
      penetration: Math.max(0, Number(data.weapon?.penetration ?? 0)),
      bonus: Number(data.weapon?.bonus ?? 0)
    },
    upgrades,
    activeUpgrades: data.activeUpgrades || [...upgrades],
    recoveryPending: Boolean(data.recoveryPending),
    mergedFrom: [...(data.mergedFrom || [])],
    moralePenalty: Math.max(0, Number(data.moralePenalty ?? 0) || 0),
    moraleBonus: Number(data.moraleBonus) || 0,
    // Описательные списки (заготовки до пакетов улучшений): особенности, снаряжение, улучшения.
    features: (data.features || []).map(String).filter(Boolean),
    gear: (data.gear || []).map(String).filter(Boolean),
    ...(data.baseGear?.length ? {baseGear: data.baseGear.map(String).filter(Boolean)} : {}),
    improvements: (data.improvements || []).map(String).filter(Boolean),
    ...(data.name ? {name: String(data.name).slice(0, 80)} : {}),
    chaosBlessing: data.faction==='chaos' && data.chaosBlessing ? {...data.chaosBlessing} : null,
    chaosWardHp: Math.max(0,Number(data.chaosWardHp)||0),
    orkWardHp: data.faction==='orks'?Math.max(0,Number(data.orkWardHp)||0):0,
    omen: data.omen && typeof data.omen==='object' ? {...data.omen} : null,
    ...(Number(data.mechHpBoost)>0&&Number(data.mechHpBoost)!==1?{mechHpBoost:Number(data.mechHpBoost)}:{}),
    ...(data.mechSuspended?{mechSuspended:true}:{}),
    firstAttackUsed: Boolean(data.firstAttackUsed),
    // Состояние снаряжения в бою (сохраняется при правке отряда ведущим).
    ...Object.fromEntries(['mark','skullLost','detoxUsed','gasImmuneUntil','gasEffects','medUsed','bannerRound','moraleBoost','vulnerable','fx','used','fieldOverloaded','firstHitTaken','gasState','secondary','chaosRoll','cargo','embarkedIn','model','elite'].filter(k=>data[k]!==undefined&&data[k]!==null).map(k=>[k,data[k]])),
    status: data.status || 'active'
  };
}

/** Degree-of-success convention for the Tactical prototype: 1 at the threshold, +1 per full 10 below it; failures 0. */
export function degreesOfSuccess(roll, threshold) {
  const r = Number(roll), t = clamp(Number(threshold), 0, 100);
  if (!Number.isFinite(r) || r < 1 || r > 100 || r > t) return 0;
  return 1 + Math.floor((t - r) / 10);
}
export function initiativeResult(roll, commanderSkill, attacking=false) {
  const threshold = clamp(Number(commanderSkill) + (attacking ? 10 : 0), 0, 100);
  return {roll:Number(roll), commanderSkill:Number(commanderSkill), attackBonus:attacking ? 10 : 0,
    threshold, degrees:degreesOfSuccess(roll,threshold), success:Number(roll)<=threshold};
}
export function sideForFaction(setup, faction) {
  if (!setup?.sides) return null;
  return ['a','b'].find(s => setup.sides[s]?.faction === faction) || null;
}
export function zoneTotals(effects) {
  return (effects || []).reduce((acc,e) => ({coverBonus:acc.coverBonus + Math.max(0,Number(e.coverBonus)||0),
    movePenalty:acc.movePenalty+Math.max(0,Number(e.movePenalty)||0)}), {coverBonus:0,movePenalty:0});
}
