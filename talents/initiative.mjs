import {xenosCareer} from '../origins/xenos.mjs';
import { effectiveStat } from "../features/model.mjs";
import { hasTalent, talentEntries } from "./model.mjs";
import {originChoice} from '../origins/catalog.mjs';
import {archMilitantWeaponBonus} from '../origins/career-gear.mjs';
export function personalInitiative(
  actor,
  choice = actor.getFlag?.("koronus", "initiativeStat"),
) {
  const perception = choice === "per" && hasTalent(actor, "Боевое чутьё");
  const stat = effectiveStat(actor, perception ? "per" : "ag");
  const entries = talentEntries(actor),
    extra = entries
      .filter((t) => t.base !== "паранойя" && t.effect === "initiative")
      .reduce((n, t) => n + (Number(t.value) || 0), 0);
  const reflexes =
    !perception && hasTalent(actor, "Молниеносные рефлексы")
      ? Math.floor(stat.value / 10) + stat.adjustment.bonusAdd
      : 0;
  const custom = !perception
    ? entries
        .filter(
          (t) =>
            t.base !== "молниеносные рефлексы" &&
            t.effect === "agilityInitiative",
        )
        .reduce((n, t) => n + (Number(t.value) || 0) * stat.bonus, 0)
    : 0;
  return Math.max(
    0,
    Math.floor(
      stat.bonus +
        reflexes +
        custom +
        extra +
        (xenosCareer(actor)==='Круут-наёмник'&&actor.getFlag?.('koronus','originSelections')?.career?.kindred==='Хитроумные гибриды'?1:0) +
        (originChoice(actor,'homeWorld')==='Мир-улей'?1:0) +
        ((actor.getFlag?.('koronus','combatData')?.weapons||[]).some(w=>w.carried&&w.equipped&&archMilitantWeaponBonus(actor,w))?2:0) +
        (hasTalent(actor, "Паранойя") ? 2 : 0)-(hasTalent(actor,'Церебральный дуализм')?5:0)-(hasTalent(actor,'Бортовой боец')&&actor.getFlag?.('koronus','fleetPlanetOpen')?2:0),
    ),
  );
}
/** Formation replaces only the recipient's characteristic bonus. All personal
 * initiative bonuses still belong to the recipient, never to the donor. */
export function formationInitiative(actor, donorIntelligenceBonus) {
  const selected = actor.getFlag?.("koronus", "initiativeStat");
  const perception = selected === "per" && hasTalent(actor, "Боевое чутьё");
  const ownCharacteristic = effectiveStat(actor, perception ? "per" : "ag").bonus;
  return Math.max(0, personalInitiative(actor, selected) - ownCharacteristic +
    Math.max(0, Math.floor(Number(donorIntelligenceBonus) || 0)));
}
