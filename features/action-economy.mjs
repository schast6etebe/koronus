import {turnState} from '../combat/state.mjs';
import {activeCombat} from "../play/mode.mjs";
const setting = (key, fallback) => {
  try {
    const raw = game.settings.get("koronus", key),
      n = typeof raw === "boolean" ? NaN : Number(raw);
    return n > 0 ? n : fallback;
  } catch {
    return fallback;
  }
};
export const actionEconomy = () => ({
  half: setting("halfActionAP", 1),
  full: setting("fullActionAP", 2),
  budget: setting("turnActionAP", 2),
});
export function actionPointCost(units) {
  const e = actionEconomy();
  return Math.floor(units / 2) * e.full + (units % 2) * e.half;
}
export function remainingActionPoints(actor) {
  const e = actionEconomy();
  if (
    !activeCombat()?.started ||
    !activeCombat().combatants?.some((c) => c.actor?.uuid === actor.uuid)
  )
    return Infinity;
  const state = turnState(actor, activeCombat(), actionPointCost);
  return Math.max(0, e.budget - state.spent);
}
export function registerActionEconomy() {
  for (const [key, name, value] of [
    ["halfActionAP", "ОД за частичное действие", 1],
    ["fullActionAP", "ОД за полное действие", 2],
    ["turnActionAP", "ОД персонажа за ход", 2],
  ])
    game.settings.register("koronus", key, {
      name,
      scope: "world",
      config: true,
      type: Number,
      default: value,
      range: { min: 1, max: 20, step: 1 },
    });
}
