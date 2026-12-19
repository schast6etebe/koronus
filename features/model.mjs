import { npcTraitEffects } from '../npc/traits.mjs';
import {navigatorEffects} from '../navigator/view.mjs';
import {xenosCheckEffects} from '../origins/xenos.mjs';
import {stormCheckEffects} from '../origins/storm-checks.mjs';
import {mutationEffects} from '../mutations/model.mjs';
import {corruptionEffects} from '../corruption/effects.mjs';
import {insanityEffects} from '../insanity/effects.mjs';
import {fearPenalty} from '../combat/fear-state.mjs';
import {talentEffects} from '../talents/model.mjs';
import {ignoresSuitSize} from '../talents/expansion.mjs';
import {pinnedEffects} from '../combat/suppression.mjs';
import {companionEffects} from '../character/companions.mjs';
import {directControlEffects} from '../talents/tau.mjs';
import {originEffects} from '../origins/catalog.mjs';
import {originCheckEffects} from '../origins/checks.mjs';
import {owCheckEffects} from '../origins/only-war-checks.mjs';
import {gameplayMode, activeCombat} from "../play/mode.mjs";
import { contextEnvironment, contextTokenState } from "../play/context.mjs";
import {
  ordinaryArmor,
  armorEffects,
  armorItems,
  ARMOR_BY_ID,
} from "../defenses/armor-catalog.mjs";
import { confirmedEnvironment } from "./confirmations.mjs";
import { cyberEffects, implants, unavailableLimbs } from "../cyber/model.mjs";
import { qualityApplies, categoryFor } from "../equipment/catalog.mjs";
import { conditionDetails } from "./diagnostics.mjs";
import {
  FEATURE_BY_ID,
  LEGACY_GEAR_FEATURES,
  technicalFeature,
} from "./catalog.mjs";
import { evaluateCondition, rollModifiers } from "./conditions.mjs";
const number = (v, min = 0, max = 1e8) =>
  Math.max(min, Math.min(max, Number(v) || 0));
const text = (v, n = 150) => String(v ?? "").slice(0, n);
export const worldTime = () => Number(globalThis.game?.time?.worldTime) || 0;
export function cleanEquipment(raw = {}) {
  const features =
    raw.features ??
    (raw.traits || []).map((id) => LEGACY_GEAR_FEATURES[id]).filter(Boolean);
  return {
    ...raw,
    id: text(raw.id),
    name: text(raw.name) || "Новое снаряжение",
    category: ["wearable", "tool", "drug", "general"].includes(raw.category)
      ? raw.category
      : "general",
    quality: ["poor", "common", "good", "best"].includes(raw.quality)
      ? raw.quality
      : "common",
    featureSchema: 1,
    carried: raw.carried !== false,
    weight:raw.weight==null||raw.weight===''?null:Math.max(0,Math.min(100000,Number(raw.weight)||0)),
    equipped: !!raw.equipped && raw.carried !== false,
    active: !!raw.active,
    damaged: !!raw.damaged,
    traits: Array.isArray(raw.traits) ? [...raw.traits] : [],
    notes: text(raw.notes, 4000),
    features: [
      ...new Map(
        features
          .map((f) =>
            typeof f === "string"
              ? { id: f, enabled: true, parameters: {} }
              : f,
          )
          .filter((f) => f?.id)
          .slice(0, 80)
          .map((f) => [
            f.id,
            { ...f, id: text(f.id), enabled: f.enabled !== false },
          ]),
      ).values(),
    ],
    parameters: {
      hood: false,
      anchored: false,
      thrusters: false,
      flight: false,
      kilograms: 1,
      ...raw.parameters,
    },
    resources: Object.fromEntries(
      Object.entries(raw.resources || {}).map(([k, v]) => [
        k,
        {
          ...v,
          max: number(v.max),
          value: number(v.value, 0, number(v.max)),
          rate: number(v.rate),
          unit: text(v.unit, 40),
        },
      ]),
    ),
  };
}
export function toggleFeature(raw, id) {
  const item = cleanEquipment(raw),
    current = item.features.find((f) => f.id === id);
  if (current) item.features = item.features.filter((f) => f.id !== id);
  else {
    item.features.push({ id, enabled: true, parameters: {} });
    const d = FEATURE_BY_ID[id];
    for (const [key, r] of Object.entries(d?.resources || {}))
      if (!item.resources[key]) item.resources[key] = { ...r };
  }
  return item;
}
export function equipment(actor) {
  const legacy = (actor?.getFlag?.("koronus", "combatData")?.gear || []).map(
    (x) => ({ ...cleanEquipment(x), ref: "legacy:" + x.id }),
  );
  const owned = Array.from(actor?.items || [])
    .filter((i) => i.type === "gear")
    .map((i) => ({
      ...cleanEquipment({
        ...i.getFlag("koronus", "equipment"),
        id: i.id,
        name: i.name,
      }),
      ref: "item:" + i.id,
      document: i,
    }));
  // Предмет из каталога, у которого правило книги появилось позже, получает его автоматически.
  for (const it of [...legacy, ...owned])
    if (!it.features.length && it.profileId && FEATURE_BY_ID[it.profileId]) {
      it.features = [{ id: it.profileId, enabled: true, parameters: {} }];
      for (const [key, r] of Object.entries(FEATURE_BY_ID[it.profileId].resources || {})) if (!it.resources[key]) it.resources[key] = { ...r };
    }
  return [...legacy, ...owned];
}
export function tokenDocument(actor) {
  if (gameplayMode() === "narrative") return undefined;
  const active = actor?.token || actor?.getActiveTokens?.()[0]?.document;
  if (active) return active;
  const all = Array.from(globalThis.game?.scenes || [])
    .flatMap((s) => Array.from(s.tokens || []))
    .filter((t) => t.actor?.uuid === actor?.uuid);
  return all.length === 1 ? all[0] : undefined;
}
export const tokenCenter = (t) => ({
  x: t.x + ((t.width || 1) * (t.parent?.grid?.size || 100)) / 2,
  y: t.y + ((t.height || 1) * (t.parent?.grid?.size || 100)) / 2,
});
function insidePolygon(point, points) {
  let hit = false;
  for (let i = 0, j = points.length - 2; i < points.length; j = i, i += 2)
    if (
      points[i + 1] > point.y !== points[j + 1] > point.y &&
      point.x <
        ((points[j] - points[i]) * (point.y - points[i + 1])) /
          (points[j + 1] - points[i + 1]) +
          points[i]
    )
      hit = !hit;
  return hit;
}
export function inRegion(region, token) {
  if (!token) return false;
  const nativePoint = {
    ...tokenCenter(token),
    elevation: token.elevation ?? 0,
  };
  if (typeof region.testPoint === "function")
    try {
      return region.testPoint(nativePoint);
    } catch {}
  const p = tokenCenter(token),
    e = region.elevation;
  if (
    e &&
    ((Number.isFinite(e.bottom) &&
      (!Number.isFinite(token.elevation) || token.elevation < e.bottom)) ||
      (Number.isFinite(e.top) &&
        (!Number.isFinite(token.elevation) || token.elevation > e.top)))
  )
    return false;
  return (region.shapes || []).some((s) => {
    if (
      s.elevation?.bottom !== undefined &&
      token.elevation < s.elevation.bottom
    )
      return false;
    if (s.elevation?.top !== undefined && token.elevation > s.elevation.top)
      return false;
    if (s.type === "polygon") return insidePolygon(p, s.points);
    if (s.type === "ellipse")
      return (
        ((p.x - s.x) / (s.radiusX || 1)) ** 2 +
          ((p.y - s.y) / (s.radiusY || 1)) ** 2 <=
        1
      );
    return (
      p.x >= s.x && p.y >= s.y && p.x <= s.x + s.width && p.y <= s.y + s.height
    );
  });
}
function nativeDarkness(token) {
  const scene = token?.parent;
  if (!scene) return undefined;
  const p = { ...tokenCenter(token), elevation: token.elevation ?? 0 };
  let lightKnown = false,
    localLevel;
  try {
    if (globalThis.canvas?.scene?.id === scene.id) {
      const e = canvas.effects,
        insideLight =
          typeof e?.testInsideLight === "function"
            ? e.testInsideLight(p)
            : undefined,
        insideDark =
          typeof e?.testInsideDarkness === "function"
            ? e.testInsideDarkness(p)
            : undefined;
      if (insideLight === true && insideDark !== true) return false;
      if (insideDark === true && insideLight !== true) return true;
      if (insideLight === true && insideDark === true) return undefined;
      if (insideLight === false) lightKnown = true;
      if (typeof e?.getDarknessLevel === "function")
        localLevel = e.getDarknessLevel(p); // v13+: точка с высотой (ElevatedPoint)
    }
  } catch {}
  const dark = Number.isFinite(localLevel)
    ? localLevel
    : (scene.environment?.darknessLevel ??
      scene.environment?.darkness?.level ??
      scene.darkness);
  if (dark === 0) return false;
  if (dark === 1 && lightKnown) return true;
  if (
    dark === 1 &&
    !scene.environment?.globalLight?.enabled &&
    !(scene.lights?.size || scene.lights?.length)
  )
    return true;
  return undefined;
}
export function environment(actor, token = tokenDocument(actor)) {
  const manual = contextEnvironment(actor);
  if (manual) return manual;
  const scene = token?.parent,
    base = { ...(scene?.getFlag?.("koronus", "environment") || {}) };
  for (const region of scene?.regions || [])
    if (inRegion(region, token)) {
      Object.assign(base, region.getFlag?.("koronus", "environment") || {});
      const c = region.getFlag?.("koronus", "conditionConfirmation");
      if (c && (c.expiresAt == null || c.expiresAt > worldTime()))
        Object.assign(base, c.values);
    }
  Object.assign(base, token?.getFlag?.("koronus", "environment") || {});
  Object.assign(base, confirmedEnvironment(actor, token, worldTime()));
  if (base.darkness === undefined) base.darkness = nativeDarkness(token);
  return base;
}
export function runtimeResources(item, now = worldTime()) {
  const copy = {
    ...item,
    resources: Object.fromEntries(
      Object.entries(item.resources).map(([k, r]) => [k, { ...r }]),
    ),
  };
  const activeResources = new Set(
    item.features
      .filter((f) => f.enabled)
      .flatMap((f) =>
        Object.keys(
          (f.id === "custom" ? f : FEATURE_BY_ID[f.id])?.resources || {},
        ),
      ),
  );
  if (
    item.carried &&
    item.equipped &&
    item.active &&
    !item.damaged &&
    item.resourceTime !== undefined
  )
    for (const [key, r] of Object.entries(copy.resources))
      if (r.rate && activeResources.has(key))
        r.value = Math.max(
          0,
          r.value - Math.max(0, now - item.resourceTime) * r.rate,
        );
  return copy;
}
function contextFor(actor, item, query, options) {
  const selected =
    query.using === true || (query.using || []).includes?.(item.ref);
  if (
    categoryFor(item) === "tool" &&
    selected &&
    !Object.values(item.resources || {}).some((r) => r.rate)
  )
    item = { ...item, equipped: true, active: true };

  const token = options.token || query.token || tokenDocument(actor),
    items = options.items;
  const armor = actor.getFlag?.("koronus", "combatData")?.armor || {};
  const otherArmor =
    Object.values(armor).some((a) => a.rating > 0) ||
    armorItems(actor).some((i) => i.equipped) ||
    items.some(
      (i) =>
        i.ref !== item.ref &&
        i.carried &&
        i.equipped &&
        !i.damaged &&
        i.features.some((f) => f.enabled && f.id === "selenite"),
    );
  const worn = armorItems(actor).filter((i) => i.equipped),
    manualPower = actor.getFlag?.("koronus", "equipmentContext")?.powerArmor;
  const power = worn.some((i) => ARMOR_BY_ID[i.profileId]?.type === "power")
    ? true
    : manualPower !== undefined
      ? manualPower
      : worn.length &&
          !Object.values(armor).some((a) => a.rating > 0 && !a.type)
        ? false
        : undefined;
  const jumpSkill = actor.system?.skills?.pilot?.specialities?.personal;
  const stamp = `${activeCombat()?.id || ""}:${activeCombat()?.round || 0}`;
  return {
    item: { ...item, quality: qualityApplies(item) ? item.quality : "common" },
    query: {
      ...query,
      using:
        query.using === true ||
        (query.using || []).includes?.(item.ref) ||
        false,
    },
    environment: {
      ...environment(actor, token),
      ...(query.environmentOverrides || {}),
    },
    character: {
      ...actor.system,
      statistics: Object.fromEntries(
        Object.entries(actor.system?.characteristics || {}).map(([key, v]) => [
          key,
          (Number(v.base) || 0) +
            (Number(v.advance) || 0) +
            (Number(v.modifier) || 0),
        ]),
      ),
      talents: [
        ...Object.values(actor.getFlag?.("koronus", "talents") || {}).map(
          (t) => t.name,
        ),
        ...Array.from(actor.items || [])
          .filter((i) => i.type === "talent")
          .map((i) => i.name),
      ],
      statuses: Array.from(actor.statuses || []),
      otherArmor,
      powerArmor:
        power === undefined ? (otherArmor ? undefined : false) : power,
      jumpTrained:
        !!jumpSkill?.advance ||
        !!actor.getFlag?.("koronus", "equipmentContext")?.jumpTrained,
    },
    token: {
      x: token?.x,
      y: token?.y,
      elevation: contextTokenState(actor)?.elevation ?? token?.elevation,
      stationary:
        contextTokenState(actor)?.stationary ??
        (!!token &&
          (activeCombat()?.started
            ? token.getFlag?.("koronus", "featureMoved") !== stamp
            : token.object?.isAnimating !== true)),
    },
  };
}
export function featureEffects(actor, query = {}, options = {}) {
  if (!actor) return { effects: [], trace: [] };
  const now = options.now ?? query.evaluationTime ?? worldTime(),
    items = equipment(actor),
    effects = [],
    trace = [];
  for (const raw of items) {
    const item = runtimeResources(raw, now);
    for (const selected of item.features) {
      if (!selected.enabled) continue;
      let d =
        selected.id === "custom"
          ? technicalFeature(selected)
          : FEATURE_BY_ID[selected.id];
      if (!d) continue;
      const c = contextFor(
          actor,
          {
            ...item,
            parameters: { ...item.parameters, ...selected.parameters },
          },
          query,
          { ...options, items },
        ),
        ready = evaluateCondition(d.conditions, c),
        checks = conditionDetails(d.conditions, c);
      const exhausted = Object.entries(d.resources || {}).some(
        ([key, r]) => r.rate && (item.resources[key]?.value ?? 0) <= 0,
      );
      if (!ready.ok || (exhausted && d.id !== "selenite")) {
        trace.push({
          source: item.name,
          feature: d.name,
          active: false,
          checks,
          reason: exhausted ? "Ресурс исчерпан" : ready.reason,
        });
        continue;
      }
      // A consumable's effects belong to a timed session after a dose, never to simply carrying it.
      if (d.activationType === "consumable") continue;
      trace.push({
        source: item.name,
        feature: d.name,
        active: true,
        checks,
        reason: "",
      });
      for (const e of d.effects) {
        if (
          exhausted &&
          d.id === "selenite" &&
          ["protection", "breathing"].includes(e.type)
        ) {
          trace.push({
            source: item.name,
            feature: d.name,
            active: false,
            reason: "Кислород исчерпан",
          });
          continue;
        }
        const r = evaluateCondition(e.conditions, c);
        if (!r.ok) {
          trace.push({
            source: item.name,
            feature: d.name,
            active: false,
            effect: { type: e.type, stat: e.stat, skill: e.skill },
            checks: [...checks, ...conditionDetails(e.conditions, c)],
            reason: r.reason,
          });
          continue;
        }
        effects.push({
          ...e,
          conditions: null,
          source: item.ref,
          sourceName: item.name,
          definitionId: d.id,
          featureId: d.id,
        });
      }
    }
  }
  const savedState = actor.getFlag?.("koronus", "featureState") || {};
  for (const session of [
    ...(savedState.sessions || []),
    ...(query.evaluationTime !== undefined ? savedState.archives || [] : []),
  ]) {
    if (session.disabled || session.start > now || session.end <= now) continue;
    if (session.device) {
      const source = items.find((i) => i.ref === session.itemRef);
      if (
        !source ||
        !source.carried ||
        !source.equipped ||
        !source.active ||
        source.damaged ||
        !source.features.some(
          (f) => f.enabled && f.id === session.sourceFeature,
        )
      )
        continue;
      const current = runtimeResources(source, now);
      if (Object.values(current.resources).some((r) => r.rate && r.value <= 0))
        continue;
    }
    for (const e of session.effects || []) {
      if (session.benefit === false && e.beneficial !== false) continue;
      const r = evaluateCondition(e.conditions, {
        query,
        environment: environment(actor, options.token),
        session,
        character: actor.system,
      });
      if (r.ok)
        effects.push({
          ...e,
          conditions: null,
          source: session.itemRef,
          sourceName: session.name,
          definitionId: session.featureId,
          featureId: session.featureId,
          sessionId: session.id,
        });
    }
  }
  if(query.social&&query.relicAudience)for(const item of items){
    if(!item.carried||!item.equipped||item.damaged)continue;
    const bonus=item.originRelic==='seal'&&['imperial','ministorum','ministorumDisplayed'].includes(query.relicAudience)?10:item.originRelic==='reliquary'&&query.relicAudience==='ministorumDisplayed'?20:0;
    if(bonus)effects.push({type:'modifier',skill:'*',value:bonus,source:item.ref,sourceName:item.name,definitionId:`originRelic:${item.originRelic}`});
  }
  const origin=originEffects(actor),originMutations=origin.mutations||[origin.mutation].filter(Boolean);
  if(origin.lure==='Фанатизм'&&origin.lurePath==='scars')effects.push({type:'modifier',skill:'charm',value:10,source:'origin:fanaticism',sourceName:'Благословенные шрамы',definitionId:'origin:blessedScars'});
  for(const mutation of originMutations)if(['Калека','Раздутое тело'].includes(mutation))effects.push({type:'noRun',source:'originMutation',sourceName:`Мутант: ${mutation}`,definitionId:`mutation:noRun:${mutation}`});
  if(originMutations.includes('Здоровяк'))effects.push({type:'sizeAdd',value:1,source:'originMutation',sourceName:'Мутант: Здоровяк',definitionId:'mutation:size'});
  const isBlind=actor.statuses?.has('blind')||effects.some(e=>e.type==='condition'&&e.status==='blind');
  if(isBlind&&query.stat==='ws')effects.push({type:'modifier',stat:'ws',value:-30,definitionId:'blind',sourceName:'Слепота'});
  const cyber = cyberEffects(actor, query, {
    ...environment(actor, options.token),
    ...(query.environmentOverrides || {}),
  });
  effects.push(...npcTraitEffects(actor,query),...xenosCheckEffects(actor,query,options),...owCheckEffects(actor,query),...stormCheckEffects(actor,query),...mutationEffects(actor,query,origin.mutations),...corruptionEffects(actor,query),...insanityEffects(actor,query), ...cyber.effects, ...armorEffects(actor, query), ...talentEffects(actor, query), ...originCheckEffects(actor, query), ...pinnedEffects(actor, query), ...navigatorEffects(actor, query), ...companionEffects(actor), ...directControlEffects(actor, query));
  const shockPenalty=fearPenalty(actor);if(shockPenalty)effects.push({type:'modifier',skill:'*',value:shockPenalty,sourceName:'Шок от страха',definitionId:'fear:penalty',group:'fear:penalty'});
  trace.push(...cyber.trace);
  // Psychic benefits never stack with one another (RT p.156). Keep the strongest
  // compatible benefit, while preserving independent penalties and exact target scopes.
  const psyBest=new Map();
  for(const e of effects.filter(e=>e.psychic&&e.value>0)){
    const key=[e.type,e.stat,e.skill,JSON.stringify(e.conditions||null)].join(':');
    const old=psyBest.get(key);if(!old||e.value>old.value)psyBest.set(key,e);
  }
  return { effects:effects.filter(e=>{
      if(e.type==='condition'&&((actor.getFlag?.('koronus','gmSuppressedConditions')||[]).includes(e.status)||actor.effects?.some(x=>x.disabled&&x.getFlag?.('koronus','gmManaged')&&x.statuses?.has(e.status))))return false;
      return !e.psychic||!(e.value>0)||[...psyBest.values()].includes(e);
    }), trace };
}
/** Кто собеседник или цель: для предметов «при общении с орками / стриксидами». */
export function audienceOf(actor) {
  const text = `${actor?.name || ""} ${actor?.system?.bio?.race || ""} ${actor?.system?.bio?.originPath?.career?.value || ""}`.toLowerCase();
  if (/стриксид|stryxis/.test(text)) return "stryxis";
  if (/орк|орксар|чудила|гретчин|грот|ork/.test(text)) return "orks";
  if (/миссионер|экклезиарх|министорум|проповедник|паломник|сестр[аы] битвы|жрец импер|missionary|ecclesiarch/.test(text)) return "creed";
  return undefined;
}
export function modifiersFor(actor, query = {}, options = {}) {
  if (options.target && query.audience === undefined) {
    const audience = audienceOf(options.target);
    if (audience) query = { ...query, audience };
  }
  const result = featureEffects(actor, query, options);
  if (options.target) {
    const penalties = featureEffects(options.target, query).effects.filter(
      (e) => e.type === "opposedPenalty",
    );
    const psychicBest = penalties.filter(e => e.psychic).sort((a,b) => a.value-b.value)[0];
    for (const e of penalties.filter(e => !e.psychic || e === psychicBest))
      result.effects.push({
        ...e,
        type: "modifier",
        stat: query.stat,
        value: e.value,
        group: "opposed:" + e.featureId,
      });
  }
  const rules = actor.getFlag?.("koronus", "featureStackRules") || {};
  const matching = result.effects.map((e) =>
    e.stackableWithOthers
      ? { ...e, group: "explicit:" + e.definitionId }
      : e.type === "modifier" && e.value > 0 && !e.stackableWithOthers
        ? { ...e, group: `test:${query.skill || query.stat || "*"}` }
        : e,
  );
  const r = rollModifiers(matching, query, rules);
  return {
    ...r,
    blocked: [
      ...unavailableLimbs(actor, query.limbs),
      ...result.effects
        .filter((e) => e.type === "noFineManipulation" && query.fineWork)
        .map((e) => `${e.sourceName}: тонкие манипуляции невозможны.`),
    ],
    trace: result.trace,
    minimumDifficulty: result.effects.find(
      (e) =>
        e.type === "amputationDifficulty" && query.purpose === "amputation",
    )?.value,
    basic: result.effects.some(
      (e) => e.type === "basicSkill" && e.skill === query.skill,
    ),
    reroll: result.effects.some(
      (e) => e.type === "reroll" && e.stat === query.stat,
    ),
  };
}

export function requireResolved(result) {
  if (result.blocked?.length) throw Error(result.blocked.join(" "));
  if (result.unresolved.length)
    throw new Error(
      "Нужно решение ведущего о сложении: " +
        result.unresolved.map((g) => g.sources.join(" + ")).join("; "),
    );
  return result;
}
export function statAdjustment(actor, id, query = {}) {
  const effects = featureEffects(actor, query).effects;
  let value = 0;
  const attributes = effects.filter(
    (e) => e.type === "attribute" && e.stat === id,
  );
  for (const e of new Map(attributes.map((e) => [e.definitionId, e])).values())
    value += e.value;
  // Урон характеристикам от ядов и наркотиков (снимает ведущий или лечение).
  value -= Math.max(0, Number(actor.getFlag?.("koronus", "statDamage")?.[id]) || 0);
  if (effects.some((e) => e.type === "ignoreInjuryPenalties"))
    value -= Math.min(
      0,
      Number(actor.getFlag?.("koronus", "injuryModifiers")?.[id]) || 0,
    );
  return {
    value,
    bonusAdd: Math.max(
      0,
      ...effects
        .filter((e) => e.type === "bonusAdd" && e.stat === id)
        .map((e) => e.value),
    ),
    // Сверххарактеристика: множитель от особенностей/имплантов + ручная прибавка игрока/ведущего (+1 → ещё ×1).
    bonusMultiplier: effects
      .filter((e) => e.type === "bonusMultiplier" && e.stat === id)
      .reduce((n, e) => n * e.value, 1) + Math.max(0, Number(actor.getFlag?.("koronus", "unnaturalExtra")?.[id]) || 0),
    bonusMultiplierSources: [...effects.filter((e) => e.type === "bonusMultiplier" && e.stat === id).map((e) => `${e.sourceName || "особенность"} ×${e.value}`),
      ...(Number(actor.getFlag?.("koronus", "unnaturalExtra")?.[id]) > 0 ? [`ручная прибавка +${Number(actor.getFlag("koronus", "unnaturalExtra")[id])}`] : [])],
    valueMultiplier: Math.min(
      1,
      ...effects
        .filter((e) => e.type === "characteristicMultiplier" && e.stat === id)
        .map((e) => e.value),
    ),
  };
}

const statKeys = {
  ws: "weaponSkill",
  bs: "ballisticSkill",
  s: "strength",
  t: "toughness",
  ag: "agility",
  int: "intelligence",
  per: "perception",
  wp: "willpower",
  fel: "fellowship",
};
export function effectiveStat(actor, id, query = {}) {
  const raw = actor.system.characteristics[statKeys[id] || id];
  if (!raw) throw new Error("Нет характеристики");
  const k = statKeys[id]
      ? id
      : Object.keys(statKeys).find((k) => statKeys[k] === id),
    a = statAdjustment(actor, k, query);
  const value =
    (Number(raw.base) || 0) +
    (Number(raw.advance) || 0) +
    (Number(raw.modifier) || 0) +
    a.value;
  const replacement=featureEffects(actor,query).effects.find(e=>e.type==='attributeSet'&&e.stat===k);
  const adjusted = replacement?replacement.value:Math.floor(value * (a.valueMultiplier ?? 1));
  return {
    value: adjusted,
    bonus: Math.floor(
      (Math.floor(adjusted / 10) + a.bonusAdd) * a.bonusMultiplier,
    ),
    adjustment: a,
  };
}
export function protectionFor(actor, hazard, query = {}) {
  return featureEffects(actor, { ...query, hazard }).effects.some(
    (e) => e.type === "protection" && e.hazards.includes(hazard),
  );
}
export function armorBreakdown(actor, zone, base = 0, query = {}) {
  const effects = featureEffects(actor, query.damageType || query.weaponFamily ? { damageType: query.damageType, weaponFamily: query.weaponFamily } : {}).effects,
    ordinary = [
      {
        name:
          actor.getFlag?.("koronus", "combatData")?.armor?.[zone]?.name ||
          "Носимая броня",
        value:
          base +
          (actor.getFlag?.("koronus", "combatData")?.armor?.[zone]?.quality ===
          "best"
            ? 1
            : 0) +
          (actor.getFlag?.("koronus", "combatData")?.armor?.[zone]?.quality ===
            "good" && query.firstAttack
            ? 1
            : 0) +
          (actor.getFlag?.("koronus", "combatData")?.armor?.[zone]?.type ===
            "flak" &&
          query.blast &&
          !query.blastCenter
            ? 1
            : 0),
        primitive: !!actor.getFlag?.("koronus", "combatData")?.armor?.[zone]
          ?.primitive,
        source: "armor:" + zone,
      },
      ...ordinaryArmor(actor, zone, query),
    ];
  for (const e of effects.filter((e) => e.type === "armor"))
    if (!e.uncoveredOnly || ordinary.every((a) => a.value === 0))
      ordinary.push({
        name: e.sourceName,
        value: zone === "head" && e.head ? e.head : e.value,
        primitive: !!e.primitive,
        source: e.source,
      });
  if (effects.some((e) => e.type === "armorNotPrimitive")) for (const a of ordinary) a.primitive = false;
  // 0.117.1: ручная запись зоны (вне механик) по умолчанию складывается с надетой бронёй, а не перекрывает её.
  const manualAdd = [];
  if (actor.getFlag?.("koronus", "combatData")?.armor?.[zone]?.stack !== "max" && ordinary.length > 1 && ordinary[0].value > 0) {
    const m = ordinary.shift();
    manualAdd.push({ name: m.name, value: m.value, source: m.source, manual: true });
  }
  const selected = ordinary.reduce((a, b) => (b.value > a.value ? b : a)),
    adds = [
      ...new Map(
        effects
          .filter(
            (e) =>
              e.type === "armorAdd" && (!e.zones || e.zones.includes(zone)),
          )
          .map((e) => [e.definitionId, e]),
      ).values(),
    ].map((e) => ({ name: e.sourceName, value: e.value, source: e.source }));
  adds.unshift(...manualAdd);
  if(originEffects(actor).mutationArmor)adds.push({name:'Мутант: Прочная шкура',value:originEffects(actor).mutationArmor,source:'mutation:naturalArmor'});
  return {
    value: selected.value + adds.reduce((n, e) => n + e.value, 0),
    selected,
    ordinary,
    adds,
    sources: [selected, ...adds],
  };
}
export function effectiveArmor(actor, zone, base, query = {}) {
  return armorBreakdown(actor, zone, base, query).value;
}
export function movement(actor) {
  const effects = featureEffects(actor).effects,
    ag = effectiveStat(actor, "ag"),
    mult = effects.filter((e) => e.type === "movementMultiplier"),
    modes = [
      ...new Map(
        effects.filter((e) => e.type === "movement").map((e) => [e.source, e]),
      ).values(),
    ];
  let half = mult.length
    ? Math.floor(ag.value / 10) + ag.adjustment.bonusAdd
    : ag.bonus;
  if (modes.length === 1) half = modes[0].value;
  else if (modes.length > 1) {
    const chosen = actor.getFlag?.("koronus", "featureMovementSource");
    if (chosen === "highest") half = Math.max(...modes.map((e) => e.value));
    else if (modes.some((e) => e.source === chosen))
      half = modes.find((e) => e.source === chosen).value;
    else
      return {
        half: null,
        full: null,
        charge: null,
        run: null,
        unresolved: modes.map((e) => e.sourceName),
      };
  }
  const sprint = effects.some((e) => e.type === "talent" && e.id === "sprint");
  const speeds = {
    half,
    full: half * (sprint && !modes.length ? 3 : 2),
    charge: half * 3,
    run: half * 6,
  };
  for (const e of new Map(mult.map((e) => [e.definitionId, e])).values())
    for (const k of Object.keys(speeds))
      speeds[k] = e.roundUp
        ? Math.ceil(speeds[k] * e.value)
        : Math.floor(speeds[k] * e.value);
  if (
    !modes.length &&
    implants(actor).some(
      (i) =>
        i.installed &&
        i.profileId === "bionicLegs" &&
        ["damaged", "disabled"].includes(i.status),
    )
  )
    for (const k of Object.keys(speeds)) speeds[k] = 0;
  if(effects.some(e=>e.type==='noRun')){speeds.run=0;speeds.charge=0;}
  return { ...speeds, sprintAvailable: sprint&&speeds.run>0 };
}

export function detectionAllowed(observer, target, mode) {
  const sense = ["visual", "night", "thermal", "sight"].includes(mode) ? "sight" : mode;
  if (observer && featureEffects(observer).effects.some(e =>
    e.type === "concealPsyker" && e.sourceActor === target?.uuid && e.sense === sense
  )) return false;
  return !featureEffects(target).effects.some(
    (e) => e.type === "concealment" && e.modes.includes(mode),
  );
}
export function attackGearContext(actor, target, query = {}, tokens = {}) {
  const e = featureEffects(actor, query, { token: tokens.source }).effects,
    t = target
      ? featureEffects(target, query, { token: tokens.target }).effects
      : [];
  return {
    targetSizeModifier: t
      .filter((x) => x.type === "sizeAdd" && !(target && String(x.source || "").startsWith("armorItem:") && ignoresSuitSize(target)))
      .reduce((n, x) => n + x.value * 10, 0),
    scope: e.some((x) => x.type === "scope"),
    ignoreDarkness: e.some((x) => x.type === "vision" && x.ignoreDarkness),
    rangeShift: t
      .filter((x) => x.type === "rangeShift")
      .reduce((n, x) => n + x.value, 0),
    oneHanded: e.some((x) => x.type === "oneHanded"),
  };
}

export function characterActors() {
  return [
    ...new Map(
      [
        ...Array.from(globalThis.game?.actors || []),
        ...Array.from(globalThis.game?.scenes || []).flatMap((s) =>
          Array.from(s.tokens || []).map((t) => t.actor),
        ),
      ]
        .filter((a) => a?.system?.characteristics)
        .map((a) => [a.uuid, a]),
    ).values(),
  ];
}

globalThis.__koronusEffectiveStat = effectiveStat;
