/** Натиск, безоглядная атака и таланты, которые на них опираются.
 * Базовая книга: «Натиск» (+10, полное действие), «Безоглядная атака» (+20 к Ближнему бою,
 * полное действие, без уклонения и парирования до начала следующего хода);
 * «Яростный натиск» (+20 вместо +10), «Неистовый натиск» и «ВОЙНА!» (доп. атака за реакцию),
 * особенность «Свирепый натиск» / «Жестокий натиск» (+3 к урону в ход натиска). */
import {turnState} from './state.mjs';
import {activeCombat} from '../play/mode.mjs';
import {hasTalent} from '../talents/model.mjs';

export const chargeBonus = actor => hasTalent(actor,'Яростный натиск') ? 20 : 10;
export const chargeLabel = actor => hasTalent(actor,'Яростный натиск') ? 'Яростный натиск' : 'Натиск';
const turnOf = actor => turnState(actor, activeCombat()).turn;
/** Безоглядная атака лишает уклонения и парирования до начала следующего хода персонажа. */
export function allOutBlocks(actor, state = turnState(actor, activeCombat())) {
  const flag = actor?.getFlag?.('koronus','allOutAttack');
  return !!flag && !!activeCombat()?.started && flag.combat === activeCombat().id && flag.turn === state.turn;
}
export function chargedThisTurn(actor) {
  const flag = actor?.getFlag?.('koronus','chargeTurn');
  return !!flag && flag === turnOf(actor);
}
export const brutalCharge = actor => hasTalent(actor,'Свирепый натиск') || hasTalent(actor,'Жестокий натиск');
/** Бонус урона к атакам в ход натиска. */
export const brutalChargeBonus = actor => brutalCharge(actor) && chargedThisTurn(actor) ? 3 : 0;
/** Талант, дающий дополнительную атаку за реакцию после попадания этим приёмом. */
export function followUpTalent(actor, style) {
  if (style === 'allOut' && hasTalent(actor,'Неистовый натиск')) return 'Неистовый натиск';
  if (style === 'charge' && hasTalent(actor,'ВОЙНА!')) return 'ВОЙНА!';
  return '';
}
export function assaultPlan(actor, style) {
  if (style === 'allOut') return {style, bonus:20, units:2, label:'Безоглядная атака: +20 к Ближнему бою; до начала следующего хода нельзя уклоняться и парировать.'};
  if (style === 'supportFire') return {style, bonus:-20, units:0, reaction:true, label:'Огневая поддержка: реакция, одиночный выстрел −20 по противнику, совершающему натиск на дружественного тау в 20 м (до натиска).'};
  if (style === 'charge') return {style, bonus:chargeBonus(actor), units:2, label:`${chargeLabel(actor)}: +${chargeBonus(actor)} к Ближнему бою (заявлено перемещение не меньше 4 м по прямой).`};
  return null;
}
export function furiousReady(actor) {
  const ready = actor?.getFlag?.('koronus','furiousReady');
  return ready && ready.turn === turnOf(actor) ? ready : null;
}
/** Записать последствия приёма после броска атаки. */
export async function afterAssault(actor, style, weapon, hit, log) {
  const turn = turnOf(actor), combat = activeCombat();
  if (style === 'allOut' && combat?.started) await actor.setFlag('koronus','allOutAttack',{combat:combat.id,turn});
  if (style === 'charge') await actor.setFlag('koronus','chargeTurn',turn);
  if (style === 'charge' && hit && hasTalent(actor,'Круутский прыжок')) log?.lines.push('Круутский прыжок: натиск мог пройти прыжком над препятствием; после попадания можно свободным действием попытаться сбить цель с ног.');
  if (brutalCharge(actor) && style === 'charge') log?.lines.push('Свирепый натиск: +3 к урону атак в этот ход.');
  const talent = followUpTalent(actor, style);
  if (talent && hit) {
    await actor.setFlag('koronus','furiousReady',{turn,weaponId:weapon.id,style,talent,bonus:style==='allOut'?20:chargeBonus(actor)});
    log?.lines.push(`${talent}: можно потратить реакцию на одну дополнительную атаку с теми же бонусами (кнопка в «Способностях»).`);
  }
}
/** Дополнительная атака: проверяет готовность и возвращает её бонус. */
export async function consumeFurious(actor, weapon) {
  const ready = furiousReady(actor);
  if (!ready) throw Error('Дополнительная атака доступна только сразу после попадания безоглядной атакой или натиском в этот ход.');
  if (ready.weaponId !== weapon.id) throw Error('Дополнительную атаку нужно провести тем же оружием.');
  await actor.setFlag('koronus','furiousReady',null);
  return ready;
}
