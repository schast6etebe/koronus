import { familiarSource, familiarRatingBonus } from './familiar.mjs';
import { renegadeTalent, accursedPush, nullField } from '../talents/alt-ranks.mjs';
import {stormEffects} from '../origins/storm-model.mjs';
import { learned, POWER_BY_ID } from "./catalog.mjs";
import {confirmedOriginChoice} from '../origins/catalog.mjs';
import {hasTalent} from '../talents/model.mjs';
import {
  featureEffects,
  effectiveStat,
  worldTime,
  tokenDocument,
} from "../features/model.mjs";
import {activeCombat} from "../play/mode.mjs";
export const psychicState = (a) =>
  structuredClone(
    a?.getFlag?.("koronus", "psychicState") || { casts: [], cooldowns: {} },
  );
export const psychicProfile = (a) => ({
  nature: "bound",
  disciplines: [],
  soulBound: false,
  ratingBonus: 0,
  focusModifier: 0,
  phenomenaModifier: 0,
  perilsModifier: 0,
  theosophyMastery: false,
  ...a?.getFlag?.("koronus", "psychicProfile"),
  ...(stormEffects(a).powers.some(p=>p.unsanctioned)&&confirmedOriginChoice(a,'career')!=='Великий астропат'?{nature:'unbound',disciplines:[...new Set([...(a?.getFlag?.('koronus','psychicProfile')?.disciplines||[]),a?.getFlag?.('koronus','originSelections')?.legacy?.discipline].filter(Boolean))]}:{}),
  soulBound:!!(a?.getFlag?.('koronus','psychicProfile')?.soulBound||confirmedOriginChoice(a,'career')==='Великий астропат'),
  // «Руководство по персонажам-оркам»: чудила черпает силу из войны!, а не из Варпа.
  // «Пробуждение псайкера», «Богохульное открытие»: колдовство по правилам отступников.
  ...(renegadeTalent(a)&&!isWeirdboy(a)?{nature:'unbound'}:{}),
  ...(isWeirdboy(a)?{nature:'waaagh',soulBound:false,disciplines:[...new Set(['waaagh',...(a?.getFlag?.('koronus','psychicProfile')?.disciplines||[])])]}:{}),
});
/** Чудила по подтверждённой карьере или любой псайкер с талантом «Сила войны!». */
export function isWeirdboy(a){
  return confirmedOriginChoice(a,'career')==='Чудила'||hasTalent(a,'Сила войны!');
}
/** Бонус ПР от таланта «Сила войны!»: +1 за орка рядом, два не-орка — за одного с «Больше силы!». */
export function waaaghBonus(a,c={}){
  if(psychicProfile(a).nature!=='waaagh'||c.makeItStop)return 0;
  const orks=Math.max(0,Math.trunc(Number(c.waaaghOrks)||0)),others=Math.max(0,Math.trunc(Number(c.waaaghOthers)||0));
  return orks+Math.floor(others/2);
}
export function activeCasts(a) {
  return psychicState(a).casts.filter(
    (c) =>
      c.active !== false &&
      !c.disabled &&
      (c.end == null || c.end > worldTime()),
  );
}
export const sustainCount = (a) =>
  activeCasts(a).filter((c) => c.sustained).length;
export function mastery(a, discipline) {
  const known=new Set(
      learned(a)
        .filter((x) => x.power.discipline === discipline)
        .map((x) => x.power.id),
    );
  if(discipline==='theosophy'&&known.size===7)return psychicProfile(a).theosophyMastery===true;
  return known.size>=8;
}
export function powerLevel(
  a,
  p,
  mode = "unfettered",
  push = 3,
  { fate = false, choir = 0, ...context } = {},
) {
  const cfg = psychicProfile(a),
    fx = featureEffects(a, {
      purpose: "psychic",
      discipline: p.discipline,
      psyMode: mode,
    }).effects;
  if (!["fettered", "unfettered", "push"].includes(mode))
    throw Error("Неизвестный уровень психической мощности.");
  if (cfg.nature === "waaagh" && mode !== "unfettered")
    throw Error("Чудила не может применять приёмы на скованном уровне мощи или с нажимом.");
  if (p.noFettered && mode === "fettered")
    throw Error("Этот приём нельзя применять на ограниченной мощности.");
  const maxPush = cfg.nature === "unbound" ? 4 : 3;
  push =
    mode === "push"
      ? Math.max(1, Math.min(maxPush, Math.trunc(Number(push) || maxPush)))
      : 0;
  const raw = Math.max(0, Number(a.system.psy?.rating) || 0),
    unnatural = effectiveStat(a, "wp").adjustment.bonusMultiplier;
  const bonuses = [
    push,
    Number(cfg.ratingBonus) || 0,
    unnatural > 1 ? unnatural : 0,
    ...fx
      .filter((e) => e.type === "psyRating")
      .map((e) => Number(e.value) || 0),
  ];
  const freeSustain = familiarSource(a) ? 2 : 1;
  const penalty = sustainCount(a) > freeSustain ? sustainCount(a) : 0;
  const base =
    raw +
    Math.max(0, ...bonuses) +
    fx
      .filter((e) => e.type === "psyRating" && e.value < 0)
      .reduce((s, e) => s + e.value, 0);
  const addRating = fx.filter((e) => e.type === "psyRatingAdd").reduce((n, e) => n + (Number(e.value) || 0), 0);
  let rating = addRating + familiarRatingBonus(a, p) +
    (mode === "fettered"
      ? Math.ceil(base / 2) + (mastery(a, p.discipline) ? 1 : 0)
      : base) - penalty;
  // Fate is a separately authorized expenditure; choir applies specifically to astral transmission.
  if (fate) {
    if (!cfg.soulBound || a.system.fate.value < 1)
      throw Error("Нужны Связывание душ и очко судьбы.");
    rating += 1;
  }
  if (p.id === "astralTelepathy")
    rating += Math.min(10, Math.max(0, Number(choir) || 0));
  // «Канал Варпа»: на усиленном уровне +1 к ПР и −10 к броску феноменов.
  const conduit = mode === "push" && hasTalent(a, "Канал Варпа");
  if (conduit) rating += 1;
  // «Проклятый»: на усиленном уровне +1 к ПР.
  const accursed = accursedPush(a, { mode });
  if (accursed) rating += 1;
  // «Неприкасаемый (Х)» рядом: ПР снижается на Х (полный — подавляет приём).
  const nulled = nullField(a, { effectiveStat, tokenDocument });
  if (nulled) rating -= nulled === Infinity ? 99 : nulled;
  const waaagh = waaaghBonus(a, context);
  if (cfg.nature === "waaagh") rating = Math.min(10, rating + waaagh);
  const risk =
    (cfg.nature === "unbound"
      ? mode === "push"
        ? 10 * push
        : mode === "unfettered"
          ? 5 * rating
          : 0
      : mode === "push"
        ? 5 * push
        : 0) +
    Math.max(0, sustainCount(a) - freeSustain) * 10 +
    (p.phenomenaModifier || 0) +
    (Number(cfg.phenomenaModifier) || 0) -
    (conduit ? 10 : 0);
  return {
    conduit,
    accursed,
    nulled,
    raw,
    rating: Math.max(0, rating),
    mode,
    push,
    penalty,
    mastery: mastery(a, p.discipline),
    risk,
    maxPush,
    waaagh: cfg.nature === "waaagh" ? waaagh : 0,
  };
}
export function shouldPhenomena(p, level, roll) {
  return (
    !p.noPhenomena &&
    level.mode !== "fettered" &&
    (level.mode === "push" ||
      (roll != null && (roll === 100 || roll % 11 === 0)))
  );
}
export function rangeFor(a, p, pr) {
  let distance = p.fixedRange ? p.range : p.range == null ? null : p.range * pr;
  if (
    p.communication &&
    p.id !== "astralTelepathy" &&
    activeCasts(a).some((c) => c.powerId === "mindsEye")
  )
    distance *= 10;
  return distance;
}
export function learningErrors(a, p) {
  const cfg = psychicProfile(a),
    have = new Set(learned(a).map((x) => x.power.id)),
    errors = [];
  if (have.has(p.id)) errors.push("Приём уже изучен.");
  if (!cfg.disciplines.includes(p.discipline))
    errors.push("Дисциплина не открыта ведущим.");
  if (Number(a.system.psy?.rating) < p.minimumPR)
    errors.push(`Требуется пси-рейтинг ${p.minimumPR}.`);
  if (p.soulBound && !cfg.soulBound)
    errors.push("Нужно Связывание душ с Императором.");
  for (const id of p.prerequisites)
    if (!have.has(id))
      errors.push("Нужен приём «" + POWER_BY_ID[id].name + "».");
  return errors;
}
export function turnStamp() {
  const c = activeCombat();
  return c?.started ? `${c.id}:${c.round}:${c.turn}` : `time:${worldTime()}`;
}
export function roundStamp() {
  const c = activeCombat();
  return c?.started
    ? `${c.id}:${c.round}`
    : `time:${Math.floor(worldTime() / 6)}`;
}
export const skillQuery = (target) => ({
  purpose: "psychic",
  targetUuid: target?.uuid,
});
