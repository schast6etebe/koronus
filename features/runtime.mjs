import {ritualCommunication} from '../combat/fear-state.mjs';
import {basicTalentAccess,hasTalent} from '../talents/model.mjs';
import {gmManual} from '../gm/permissions.mjs';
import { readCustomGroups } from "../character/scripts/custom-groups.mjs";
import { smokeSkillBonus } from "../weapons/runtime.mjs";
import {
  resolvePair,
  nearTarget,
  requireSpatial,
  areaParticipants,
  actorDocument,
} from "../play/context.mjs";
import {
  actionContext,
  withActionContext,
  MissingContext,
} from "../play/scope.mjs";
import { narrativeMove } from "../play/movement.mjs";
import {activeCombat, gameplayMode} from "../play/mode.mjs";
import { zoneToughnessBonus } from "../cyber/model.mjs";
import { resolveField } from "../defenses/fields.mjs";
import { categoryFor, STORM_EQUIPMENT_BY_ID, ADDITIONAL_EQUIPMENT_BY_ID } from "../equipment/catalog.mjs";
import {FEATURE_BY_ID,DESCRIPTIVE_ITEMS} from "./catalog.mjs";
import {
  cleanEquipment,
  equipment,
  toggleFeature,
  worldTime,
  characterActors,
  tokenDocument,
  tokenCenter,
  environment,
  runtimeResources,
  featureEffects,
  effectiveStat,
  modifiersFor,
  requireResolved,
  protectionFor,
  effectiveArmor,
  armorBreakdown,
  movement,
  detectionAllowed,
} from "./model.mjs";
import {
  registerFeatureAction,
  request,
  serial,
  spendAction,
  assertActionAvailable,
  createEventLog,
  record,
  saveWeapon,
  beginArmorAttack,
  execute as weaponExecute,
  applyWeaponHit,
} from "../weapons/runtime.mjs";
import { ammoCost, incomingArmor } from "../weapons/rules.mjs";
import { compileDamageFormula } from "../character/scripts/combat.mjs";
import {
  calculateSkillTarget,
  STAT_OPTIONS,
  skillCharacteristic,
  displaySkillRows,
} from "../character/scripts/progression.mjs";
import { canAct, condition } from "../weapons/states.mjs";
import { test, location, zones ,outcome} from "../core/rules.mjs";
import {animate} from "../weapons/effects.mjs";
const esc = (s) => foundry.utils.escapeHTML(String(s));
export function mainGM() {
  return (
    game.users.activeGM ||
    game.users
      .filter((u) => u.active && u.isGM)
      .sort((a, b) => a.id.localeCompare(b.id))[0]
  );
}
export async function saveEquipment(actor, ref, data) {
  const item = cleanEquipment(data);
  delete item.document;
  delete item.ref;
  if (ref.startsWith("item:")) {
    const doc = actor.items.get(ref.slice(5));
    if (!doc || doc.type !== "gear") throw new Error("Предмет не найден.");
    await doc.update({ name: item.name, "flags.koronus.equipment": item });
  } else {
    const raw = foundry.utils.deepClone
      ? foundry.utils.deepClone(actor.getFlag("koronus", "combatData") || {})
      : structuredClone(actor.getFlag("koronus", "combatData") || {});
    raw.gear = (raw.gear || []).map((i) => (i.id === ref.slice(7) ? item : i));
    await actor.update({ "flags.koronus.combatData": raw });
  }
}
export async function createEquipment(actor, featureId) {
  const d = FEATURE_BY_ID[featureId], storm=STORM_EQUIPMENT_BY_ID[featureId]||ADDITIONAL_EQUIPMENT_BY_ID[featureId],
    label =
      storm?.name || d?.itemName ||
      d?.name ||
      DESCRIPTIVE_ITEMS.find((p) => p[0] === featureId)?.[1] ||
      "Новое снаряжение";
  let item = cleanEquipment({
    name: label,
    weight:storm?.weight,
    notes:storm?`${d?.descriptionRu||storm.notes||''}${(d?.descriptionRu||storm.notes)?'\n':''}${storm.source.book}, таблица ${storm.source.table}. Доступность: ${storm.availability}.`:undefined,
    category:
      storm?.category ||
      d?.category === "drug"
        ? "drug"
        : [
              "vision",
              "breathing",
              "environment",
              "concealment",
              "movement",
              "weapon",
            ].includes(d?.category)
          ? "wearable"
          : "tool",
    parameters: {},
    resources: {},
    features: [],
  });
  if (d) item = toggleFeature(item, d.id);
  item.profileId = featureId;
  item.category = categoryFor(item);
  if (item.category === "drug" && !d)
    item.resources.doses = { max: 1, value: 1, unit: "доз" };
  const docs = await actor.createEmbeddedDocuments("Item", [
    { name: label, type: "gear", flags: { koronus: { equipment: item } } },
  ]);
  return docs[0];
}
const stateOf = (a) =>
  structuredClone(
    a.getFlag("koronus", "featureState") || {
      sessions: [],
      history: {},
      blocked: {},
      lastTime: worldTime(),
    },
  );
const writeState = (a, s) => a.setFlag("koronus", "featureState", s);
const id = () =>
  foundry.utils.randomID?.() || Math.random().toString(36).slice(2);
const fx = (key, a, event) =>
  animate("gear:" + key, tokenDocument(a), tokenDocument(a), event);
function rollReport(r) {
  return r.applied
    .map((e) => `${e.sourceName}: ${e.value >= 0 ? "+" : ""}${e.value}`)
    .join("; ");
}
export async function featurePrerequisites(actor, query, log) {
  if(query.skill==='swim'&&hasTalent(actor,'Машинное облачение')){log.lines.push('Машинное облачение: персонаж не может плавать или держаться на воде.');return false;}
  if(query.targetUuid && query.sense){
    const target=await actorDocument(query.targetUuid);
    if(target&&!detectionAllowed(actor,target,query.sense)){
      log.lines.push('Цель скрыта от выбранного чувства: обнаружение невозможно.');
      return false;
    }
  }
  const states=new Set([...actor.statuses||[],...featureEffects(actor,query).effects.filter(e=>e.type==='condition').map(e=>e.status)]);
  if((states.has('blind')&&(query.sense==='visual'||query.stat==='bs'))||(states.has('deaf')&&query.sense==='hearing')||(states.has('numb')&&['touch','taste'].includes(query.sense))){log.lines.push('Чувство недоступно: автоматический провал проверки.');return false;}

  for (const e of featureEffects(actor, query).effects.filter(
    (e) => e.type === "prerequisiteTest",
  )) {
    const d = await log.roll("1d100"),
      target = effectiveStat(actor, e.stat).value,
      r = test(d.total, target);
    log.lines.push(
      `${e.sourceName}: предварительная Сила воли ${d.total}/${target}, ${r.success ? "успех" : "провал; имплант не удалось применить"}.`,
    );
    if (!r.success) return false;
  }
  return true;
}
export async function featureCheck(
  actor,
  query,
  log,
  { base, modifier = 0, label, allowInactive = false } = {},
) {
  if (!(await featurePrerequisites(actor, query, log)))
    return { success: false, degrees: 0, prerequisite: true };
  if(ritualCommunication(actor)&&(query.communicating||['blather','charm','command','deceive','inquiry','interrogation','intimidate','performer','speakLanguage'].includes(query.skill)))throw Error('Активный ритуал не позволяет персонажу общаться. Завершите ритуал перед этой проверкой.');
  const stat = query.skill
    ? skillCharacteristic(actor.system.skills[query.skill])
    : query.stat || "t";
  query = { ...query, stat };
  await (await import('../corruption/runtime.mjs')).applyCorruptionContext(actor,query,log);
  const ritualPenalty=query.skill?await (await import('../talents/ritual-awe.mjs')).aweSkillPenalty(actor,log):0;
  const opponent = query.targetUuid
    ? await actorDocument(query.targetUuid)
    : null;
  const mods = requireResolved(
      modifiersFor(actor, query, { target: opponent }),
    ),
    effective = effectiveStat(actor, stat, query);
  let target = base ?? effective.value;
  if (base == null && stat === "wp" && ["fear", "pinning"].includes(query.purpose)) {
    const { mercenaryBase } = await import("../talents/expansion.mjs"),
      pf = mercenaryBase(actor, effective.value);
    if (pf) { target = pf; log.lines.push(`Наёмник: вместо Силы воли (${effective.value}) используется уровень дохода ${pf}.`); }
  }
  if (query.skill) {
    const skill = actor.system.skills[query.skill];
    if (!skill) throw new Error("Умение не найдено.");
    const chars = STAT_OPTIONS.map((s) => ({
      id: s.id,
      value: actor.system.characteristics?.[s.key]
        ? effectiveStat(actor, s.id).value
        : 0,
    }));
    // STAT_OPTIONS does not contain schema keys; populate each available characteristic by id.
    for (const c of chars)
      try {
        c.value = effectiveStat(actor, c.id, query).value;
      } catch {}
    let trial = skill,
      isBasic = query.isBasic || mods.basic,
      advancedBase = false;
    const flags = basicTalentAccess(actor);
    if (query.sheetContext) {
      const row = displaySkillRows(actor.system, chars, flags).find(
        (r) => r.key === query.skill,
      );
      isBasic = row?.basic || mods.basic;
      advancedBase = !!flags.skillBasicAccess?.[query.skill];
      if (query.speciality) {
        const sub =
          row?.specialities.find((s) => s.key === query.speciality) ||
          readCustomGroups(flags.customGroups)[query.skill]?.find(
            (s) => s.id === query.speciality,
          );
        if (!sub?.stage) throw Error("Специализация ещё не доступна.");
        trial = { ...skill, advance: sub.stage >= 2 ? sub.stage - 1 : 0 };
        advancedBase = sub.stage === 1;
        isBasic = false;
      }
    }
    const situation = query.sheetContext
      ? modifier +
        Math.max(
          Number(query.modifier) || 0,
          mods.minimumDifficulty ?? -Infinity,
        ) +
        smokeSkillBonus(actor, query.skill) -
        (actor.system.fatigue.value > 0 && !protectionFor(actor, "fatigue")
          ? 10
          : 0)
      : 0;
    const r = calculateSkillTarget(trial, chars, {
      isBasic,
      advancedBase,
      situation,
      advance: query.advance,
      formula: actor.getFlag("koronus", "skillFormulas")?.[query.skill],
      other: actor.getFlag("koronus", "skillOther")?.[query.skill],
    });
    if (!r.canRoll)
      throw new Error("Умение не изучено; нужен допуск к базовой проверке.");
    target = r.target;
  }
  target +=
    query.sheetContext && query.skill
      ? mods.value
      : mods.value +
        modifier +
        Math.max(
          Number(query.modifier) || 0,
          mods.minimumDifficulty ?? -Infinity,
        ) -
        (actor.system.fatigue.value > 0 && !protectionFor(actor, "fatigue")
          ? 10
          : 0);
  target+=ritualPenalty;
  if(stat==='int'&&actor.getFlag('koronus','foresightReady'))await actor.setFlag('koronus','foresightReady',false);
  let d = await log.roll("1d100"),
    r = test(d.total, target);
  log.lines.push(
    `${label || query.skill || stat}: ${d.total}/${target}, ${outcome(r)}. ${rollReport(mods)}`,
  );
  if (!r.success && !mods.reroll) {
    const {dreamArmed}=await import('../talents/session.mjs');
    if (dreamArmed(actor)) {
      const f=actor.getFlag('koronus','propheticDream');await actor.setFlag('koronus','propheticDream',{...f,used:true,armed:false});
      d = await log.roll('1d100'); r = test(d.total, target);
      log.lines.push(`Пророческие сны: переброс ${d.total}/${target}, ${outcome(r)}.`);
    }
  }
  if (!r.success && mods.reroll) {
    d = await log.roll("1d100");
    r = test(d.total, target);
    log.lines.push(
      `Переброс (разрешённый): ${d.total}/${target}, ${outcome(r)}.`,
    );
  }
  if(r.success&&hasTalent(actor,'Живая легенда')&&(query.purpose==='influence'||query.social===true||['barter','charm','command','commerce','deceive','inquiry','interrogation','intimidate','performer'].includes(query.skill))){
    r.degrees+=2;log.lines.push('Живая легенда: +2 ступени успеха на успешном социальном тесте / тесте влияния.');
  }
  {const {audienceLines}=await import('../talents/group.mjs');await audienceLines(actor,query,r,log);}
  if(r.success&&query.skill){const {stalkerBloodActive}=await import('../talents/expansion.mjs');if(stalkerBloodActive(actor,query.skill)){r.degrees+=1;log.lines.push('Кровь охотника: +1 ступень успеха.');}}
  {const {whispersCost,unholyInsightCost}=await import('../talents/alt-ranks.mjs');await whispersCost(actor,query,r,log);await unholyInsightCost(actor,query,log);}
  if(query.usePsychicBonus){const {consumePsychicBonus}=await import("../psychic/runtime.mjs");await consumePsychicBonus(actor,query,mods.applied);}
  return r;
}
async function fatigue(actor, n = 1) {
  await actor.update({
    "system.fatigue.value": actor.system.fatigue.value + n,
  });
}
async function wounds(actor, n) {
  if (n > 0)
    await actor.update({
      "system.wounds.value": actor.system.wounds.value - n,
    });
}
async function addSession(
  actor,
  state,
  item,
  d,
  log,
  event,
  { benefit = true } = {},
) {
  const now = worldTime(),
    die = await log.roll(d.duration.formula),
    duration = die.total * d.duration.secondsPerUnit;
  if (d.action === "detox") {
    if (benefit) {
      state.sessions = state.sessions.filter((s) => !s.removableByDetox);
      state.obscuraLow = null;
    }
    const turns = Math.max(0, die.total - effectiveStat(actor, "t").bonus);
    if (turns)
      state.sessions.push({
        id: id(),
        featureId: "detoxStun",
        name: "Побочное действие детокса",
        start: now,
        end: now + turns * 6,
        effects: [{ type: "condition", status: "stunned" }],
        removableByDetox: false,
      });
    log.lines.push(
      `Детокс удалил эффекты препаратов/газов. Оглушение: ${turns} раунд(а).`,
    );
    return;
  }
  let sessionEffects = structuredClone(d.effects);
  for (const e of sessionEffects) if (e.valueFormula) { e.value = (await log.roll(e.valueFormula.replace(/^-/, ""))).total * (e.valueFormula.startsWith("-") ? -1 : 1); delete e.valueFormula; }
  if (d.onUse && benefit !== false) await applySubstance(actor, d.onUse, log, d.name, Math.ceil(duration / 6), state);
  if (d.startCheck && benefit) {
    const r = await featureCheck(actor, { stat: d.startCheck.stat, purpose: "drugStart" }, log, { modifier: d.startCheck.modifier || 0, label: d.startCheck.label || d.name });
    if (!r.success) {
      sessionEffects = structuredClone(d.startCheck.failEffects || []);
      log.lines.push(`${d.name}: тест провален — действует неудачный исход.`);
    }
  }
  const old = state.sessions.find(
    (s) => s.featureId === d.id && s.end > now && s.benefit === benefit,
  );
  if (old) old.end = Math.max(old.end, now + duration);
  else
    state.sessions.push({
      id: id(),
      itemRef: item.ref,
      featureId: d.id,
      name: d.name,
      start: now,
      end: now + duration,
      effects: sessionEffects,
      benefit,
      removableByDetox: true,
      endAction: d.end,
      after: d.after ? structuredClone(d.after) : undefined,
    });
  if (d.id === "obscura") {
    state.obscuraLow = null;
    state.sessions = state.sessions.filter(
      (s) => s.featureId !== "obscuraDepression",
    );
  }
  log.lines.push(
    `${d.name}: ${duration} сек. (${Math.ceil(duration / 6)} раундов), ${benefit ? "эффекты действуют" : "полезные эффекты заблокированы привыканием"}.`,
  );
  if (benefit) fx("injection", actor, event);
}
async function useDrug(actor, item, d, log, event, recipient = actor) {
  const now = worldTime(),
    resource = d.action === "oil" ? "doses" : "doses";
  if ((item.resources[resource]?.value || 0) < 1)
    throw new Error("Нет доз препарата.");
  await assertActionAvailable(actor, 2);
  const state = stateOf(recipient);
  state.history ??= {};
  state.blocked ??= {};
  let benefit = !(state.blocked[d.id] > now);
  const history = (state.history[d.id] || []).filter((t) => t > now - 86400);
  if (d.drug && history.length) {
    const r = await featureCheck(
      recipient,
      { stat: "t", purpose: "drugAbuse" },
      log,
      {
        modifier: -20 * history.length,
        label: `Злоупотребление: доза №${history.length + 1}`,
      },
    );
    if (!r.success) {
      benefit = false;
      state.blocked[d.id] = now + 86400;
      log.lines.push(
        "Привыкание: полезные эффекты новых доз не действуют 24 часа.",
      );
    }
  }
  await spendAction(actor, 2);
  item.resources[resource].value--;
  history.push(now);
  state.history[d.id] = history;
  await saveEquipment(actor, item.ref, { ...item, resourceTime: now });
  if (d.poison) { await applySubstance(recipient, d.poison, log, d.name, 0, state); await writeState(recipient, state); return; }
  await addSession(recipient, state, item, d, log, event, { benefit });
  await writeState(recipient, state);
}
async function finishSession(actor, s, state, log) {
  const now = s.end;
  if (s.endAction === "slaught") {
    const r = await featureCheck(
      actor,
      { stat: "t", evaluationTime: s.end },
      log,
      { label: "Последствия Забоя" },
    );
    if (!r.success) {
      const duration = (await log.roll("1d5")).total * 3600;
      state.sessions.push({
        id: id(),
        featureId: "slaughtAfter",
        name: "Последствия Забоя",
        start: now,
        end: now + duration,
        effects: ["ag", "per"].map((stat) => ({
          type: "modifier",
          stat,
          value: -20,
          beneficial: false,
          group: "withdrawal:" + stat,
        })),
        removableByDetox: true,
      });
    }
  } else if (s.endAction === "stimm")
    state.sessions.push({
      id: id(),
      featureId: "stimmAfter",
      name: "Последствия Стимма",
      start: now,
      end: now + 3600,
      effects: ["s", "t", "ag"].map((stat) => ({
        type: "modifier",
        stat,
        value: -20,
        beneficial: false,
        group: "withdrawal:" + stat,
      })),
      removableByDetox: true,
    });
  else if (s.endAction === "obscura")
    state.obscuraLow = now + (await log.roll("1d10")).total * 3600;
  else if (s.endAction === "flight") {
    const token = tokenDocument(actor);
    if ((token?.elevation ?? environment(actor).elevation) > 0)
      await fall(
        actor,
        { height: token?.elevation ?? environment(actor).elevation },
        log,
        "flight-end:" + s.id,
        { now: s.end },
      );
  }
  if (s.after && s.benefit !== false) {
    if (s.after.effects?.length)
      state.sessions.push({ id: id(), featureId: s.featureId + "After", name: s.after.name || `Последствия: ${s.name}`, start: now, end: now + (Number(s.after.seconds) || 3600), effects: structuredClone(s.after.effects), removableByDetox: true });
    if (s.after.fatigue) {
      const value = (Number(actor.system?.fatigue?.value) || 0) + Number(s.after.fatigue);
      await actor.update({ "system.fatigue.value": value });
      log.lines.push(`${s.name}: +${s.after.fatigue} уровень усталости (теперь ${value}).`);
    }
  }
  log.lines.push(`${s.name}: действие закончилось.`);
}
export async function tickEquipment(actor, log, event) {
  const now = worldTime(),
    state = stateOf(actor);
  if (now < state.lastTime) return;
  const sessionSnapshot = JSON.stringify(state.sessions);
  let expired = state.sessions.filter((s) => s.end <= now);
  while (expired.length) {
    state.archives = [...(state.archives || []), ...expired].slice(-256);
    state.sessions = state.sessions.filter((s) => s.end > now);
    for (const s of expired) await finishSession(actor, s, state, log);
    expired = state.sessions.filter((s) => s.end <= now);
  }
  if (state.obscuraLow && state.obscuraLow <= now) {
    state.sessions.push({
      id: id(),
      featureId: "obscuraDepression",
      name: "Подавленность после обскуры",
      start: now,
      end: Number.MAX_SAFE_INTEGER,
      effects: [{ type: "condition", status: "depressed" }],
      removableByDetox: true,
    });
    state.obscuraLow = null;
    log.lines.push(
      "Обскура: наступила подавленность. Числовой штраф книгой не задан.",
    );
  }

  if (JSON.stringify(state.sessions) !== sessionSnapshot)
    await writeState(actor, state);
  await environmentExposure(actor, state, log, event);
  for (const raw of equipment(actor)) {
    const item = runtimeResources(raw, now);
    let changed = false;
    if (item.active && item.equipped && !item.damaged) {
      for (const [key, r] of Object.entries(item.resources)) {
        const before = raw.resources[key]?.value || 0;
        if (r.value !== before) changed = true;
        if (before > r.max * 0.1 && r.value <= r.max * 0.1)
          log.lines.push(
            `${actor.name}, ${item.name}: ресурс ${key} ${Math.ceil(r.value)} ${r.unit}.`,
          );
        if (before > 0 && r.value === 0) {
          log.lines.push(
            `${actor.name}, ${item.name}: ресурс исчерпан, эффект прекращён.`,
          );
          fx("lowOxygen", actor, event);
        }
      }
    }
    for (const selected of item.features) {
      const d = FEATURE_BY_ID[selected.id];
      if (!selected.enabled || !d?.periodic) continue;
      const active = featureEffects(actor, {}, { now }).trace.some(
        (t) => t.source === item.name && t.feature === d.name && t.active,
      );
      const key = item.ref + ":" + d.id;
      state.periodic ??= {};
      if (!active) {
        delete state.periodic[key];
        continue;
      }
      if (state.periodic[key] === undefined)
        state.periodic[key] = item.equippedSince ?? raw.resourceTime ?? now;
      const count = Math.floor(
        (now - state.periodic[key]) / d.periodic.seconds,
      );
      for (let n = 0; n < count; n++) {
        const r = await featureCheck(
          actor,
          {
            stat: "t",
            evaluationTime: state.periodic[key] + (n + 1) * d.periodic.seconds,
          },
          log,
          { label: "Перегрев под ночным плащом" },
        );
        if (!r.success) await fatigue(actor);
      }
      if (count) state.periodic[key] += count * d.periodic.seconds;
    }
    if (changed) {
      item.resourceTime = now;
      await saveEquipment(actor, item.ref, item);
    }
    if (item.rechargeEnd && item.rechargeEnd <= now) {
      for (const r of Object.values(item.resources))
        if (r.rate) r.value = r.max;
      item.rechargeEnd = null;
      item.resourceTime = now;
      await saveEquipment(actor, item.ref, item);
      log.lines.push(`${item.name}: перезарядка завершена.`);
    }
  }
  const armorData = record(actor);
  let armorChanged = false;
  for (const armor of armorData.armorItems || []) {
    const p = armor.parameters || {};
    if (
      p.powered &&
      p.powerSource === "civilian" &&
      p.powerEnd <= now &&
      p.powerWarnedEnd !== p.powerEnd
    ) {
      p.powerWarnedEnd = p.powerEnd;
      armorChanged = true;
      log.lines.push(
        `${actor.name}: источник питания силового доспеха исчерпан; броня сохраняется, сервоприводы выключены.`,
      );
    }
  }
  if (armorChanged)
    await actor.update({ "flags.koronus.combatData": armorData });
  state.lastTime = now;
  await writeState(actor, state);
}
function hitWall(a, b, w) {
  const cross = (p, q, r) =>
    (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  const c = { x: w.c[0], y: w.c[1] },
    d = { x: w.c[2], y: w.c[3] };
  return (
    cross(a, b, c) * cross(a, b, d) < 0 && cross(c, d, a) * cross(c, d, b) < 0
  );
}
export function lineBlocked(scene, a, b, kind = "sight") {
  return Array.from(scene.walls || []).some(
    (w) => w.ds !== 1 && w[kind] > 0 && hitWall(a, b, w),
  );
}
export function scanBlocked(scene, a, b) {
  return Array.from(scene.walls || []).some(
    (w) =>
      w.ds !== 1 &&
      w.getFlag?.("koronus", "scannerTransparent") !== true &&
      hitWall(a, b, w) &&
      (w.getFlag?.("koronus", "scannerBlocking") === true ||
        Number(w.getFlag?.("koronus", "thickness")) > 0.5 ||
        w.getFlag?.("koronus", "thickness") == null),
  );
}
async function detect(actor, item, c, log, event) {
  const pair = await resolvePair(actor, c),
    target = pair.target.actor,
    distance = pair.spatial.distance;
  requireSpatial(pair, ["distance"]);
  const mode = c.mode || "visual";
  if (
    ["thermal", "night"].includes(mode) &&
    !featureEffects(actor).effects.some(
      (e) => e.type === "vision" && e.mode === mode,
    )
  )
    throw new Error(
      "Этот режим зрения не предоставлен действующим снаряжением.",
    );
  if (!detectionAllowed(actor, target, mode)) {
    log.lines.push(
      `${target.name}: действующие эффекты скрывают от ${mode}. Обнаружение этим способом невозможно.`,
    );
    return;
  }
  const scan = item.features.some((f) => f.enabled && f.id === "auspex");
  if (scan) {
    if (distance > 50) throw new Error("Цель за пределами 50 м ауспика.");
    requireSpatial(pair, ["scanBlocked"]);
    if (pair.spatial.scanBlocked)
      throw new Error(
        "Сканирование блокирует стена; её толщина неизвестна, больше 0,5 м или материал отмечен блокирующим.",
      );
  }
  if (mode === "vox") {
    const bead = item.features.some((f) => f.id === "voxBead" && f.enabled);
    await communicate(actor, target, log, {
      range: bead ? 1000 : undefined,
      using: [item.ref],
      label: item.name,
    });
    return;
  }
  if (
    !scan &&
    ["visual", "thermal", "night"].includes(mode) &&
    (requireSpatial(pair, ["lineOfSight"]), pair.spatial.lineOfSight === false)
  )
    throw new Error("Линию зрения перекрывает стена.");
  const query = {
    skill: c.unusual ? "techUse" : "awareness",
    stat: c.unusual ? "int" : "per",
    sense: mode === "thermal" || mode === "night" ? "visual" : mode,
    using: [item.ref],
    isBasic: !c.unusual,
    purpose: "detection",
  };
  const r = await featureCheck(actor, query, log, {
    label: "Обнаружение " + target.name,
  });
  if (r.success) {
    log.lines.push(`Обнаружено: ${target.name} (${Math.round(distance)} м).`);
    fx(scan ? "scanner" : "visor", actor, event);
  }
}
async function blast(actor, item, c, log, event) {
  const pair = await resolvePair(actor, c),
    token = pair.source.token,
    target = pair.target;
  const d = item.features
    .map((f) => FEATURE_BY_ID[f.id])
    .find((d) => d?.effects.some((e) => e.type === "explosive"));
  if (!d) throw new Error("Нет особенности взрывчатки.");
  const resource = item.resources.uses;
  if (!resource?.value) throw new Error("Взрывчатка израсходована.");
  const e = d.effects.find((e) => e.type === "explosive"),
    kg = Math.max(1, Math.min(100, Number(item.parameters.kilograms) || 1));
  requireSpatial(pair, ["distance"]);
  if (d.id === "meltaBomb" && pair.spatial.distance > 2)
    throw Error("Мельта-бомбу нужно установить вблизи, её нельзя метать.");
  const radius = e.radius || e.radiusPerKg * kg;
  const participants =
    pair.mode === "narrative"
      ? await areaParticipants(pair, c)
      : Array.from(pair.scene.tokens)
          .filter(
            (t) =>
              t.actor?.system?.characteristics &&
              Math.hypot(
                tokenCenter(t).x - pair.aim.x,
                tokenCenter(t).y - pair.aim.y,
              ) <=
                radius * pair.px,
          )
          .map((token) => ({ actor: token.actor, token, spatial: {} }));
  if (!item.parameters.armed) {
    const result = await featureCheck(
      actor,
      { skill: "demolitions", stat: "int", using: [item.ref] },
      log,
      { label: "Установка взрывчатки" },
    );
    if (!result.success) return;
    item.parameters.armed = true;
    await saveEquipment(actor, item.ref, item);
    log.lines.push("Заряд установлен. Повторное использование — подрыв.");
    return;
  }
  resource.value--;
  await saveEquipment(actor, item.ref, item);
  const scene = pair.scene,
    center = pair.aim;
  if (scene)
    await scene.createEmbeddedDocuments("MeasuredTemplate", [
      {
        t: "circle",
        x: center.x,
        y: center.y,
        distance: radius,
        fillColor: "#dd7733",
        borderColor: "#ffcc77",
        user: game.user.id,
      },
    ]);
  else
    log.lines.push(`Взрыв: радиус ${radius} м; участников подтвердил ведущий.`);
  for (const t of participants) {
    const firstAttack = await beginArmorAttack(t.actor, event);
    if (
      await resolveField(t.actor, log, event + ":" + t.actor.uuid, {
        sourceToken: token,
        targetToken: t.token,
      })
    )
      continue;
    const perKg = e.perKgFormula?.match(/^(\d+)d(\d+)(?:\+(\d+))?$/);
    const formula = perKg ? `${Number(perKg[1]) * kg}d${perKg[2]}${perKg[3] ? "+" + Number(perKg[3]) * kg : ""}` : e.formula + (e.perKg ? "+" + e.perKg * kg : "");
    const damage = (
        await log.roll(formula)
      ).total,
      z = location((await log.roll("1d100")).total),
      armor = incomingArmor(
        { kind: "ranged", traits: [], penetration: e.penetration || 0 },
        armorBreakdown(t.actor, z, record(t.actor).armor[z].rating, {
          firstAttack,
          blast: true,
          blastCenter:
            pair.mode === "narrative"
              ? !!t.spatial.blastCenter
              : Math.hypot(
                  tokenCenter(t.token).x - center.x,
                  tokenCenter(t.token).y - center.y,
                ) < 1,
        }),
      ).protection,
      loss = Math.max(
        0,
        damage -
          armor -
          effectiveStat(t.actor, "t").bonus -
          zoneToughnessBonus(t.actor, z),
      );
    await wounds(t.actor, loss);
    log.lines.push(
      `${t.actor.name}: ${damage} урона, ${zones[z]}, потеря ран ${loss}.`,
    );
    if (e.ignite) {
      const r = await featureCheck(t.actor, { stat: "ag" }, log, {
        label: "Избежать горения",
      });
      if (!r.success) await condition(t.actor, "burning");
    }
  }
  fx("scanner", actor, event);
}
export async function equipmentAction(actor, c, event, author) {
  const log = createEventLog(),
    item = equipment(actor).find((i) => i.ref === c.item),
    now = worldTime();
  if (c.operation === "confirmCondition") {
    if (!author.isGM) throw Error("Длительные условия подтверждает ведущий.");
    const token = tokenDocument(actor);
    if (!token) throw Error("Нужен токен.");
    const values = {};
    for (const k of [
      "darkness",
      "gas",
      "vacuum",
      "water",
      "temperature",
      "radiation",
      "metal",
    ])
      if (typeof c.values?.[k] === "boolean") values[k] = c.values[k];
    const confirmations = structuredClone(
      actor.getFlag("koronus", "conditionConfirmations") || [],
    ).filter((x) => x.id !== c.confirmationId);
    if (c.scope === "token") {
      if (!c.clear)
        confirmations.push({
          id: c.confirmationId || event,
          scope: "token",
          tokenUuid: token.uuid,
          values,
          confirmedBy: author.id,
          expiresAt:
            c.seconds > 0 ? now + Math.min(86400, Number(c.seconds)) : null,
        });
      await actor.setFlag("koronus", "conditionConfirmations", confirmations);
    } else if (c.scope === "region") {
      const region = token.parent.regions.get(c.regionId);
      if (!region) throw Error("Выберите регион.");
      const key = event;
      await region.setFlag(
        "koronus",
        "conditionConfirmation",
        c.clear
          ? null
          : {
              values,
              confirmedBy: author.id,
              expiresAt:
                c.seconds > 0 ? now + Math.min(86400, Number(c.seconds)) : null,
            },
      );
    } else
      throw Error(
        "Допустимы токен или регион; одноразовые условия передаются с проверкой.",
      );
    await reconcile(actor);
    log.lines.push(
      c.clear
        ? "Ручное подтверждение снято."
        : "Условия подтверждены ведущим в выбранной области" +
            (c.seconds > 0
              ? " на " + c.seconds + " сек."
              : "; действуют до явного снятия."),
    );
    return log;
  }
  if (c.operation === "alarmTrigger") {
    if (!author.isGM || !item?.parameters.alarmArmed)
      throw Error("Срабатывание установленного крикуна подтверждает ведущий.");
    const pair = await nearTarget(actor, c, item.parameters.sensorRange);
    item.parameters.alarmArmed = false;
    await saveEquipment(actor, item.ref, item);
    log.lines.push(
      `Крикун обнаружил ${pair.target.actor.name}: прозвучал сигнал.`,
    );
    return log;
  }
  if (c.operation === "advance") {
    if (!author.isGM) throw new Error("Игровое время переводит ведущий.");
    const seconds = Math.max(0, Math.min(86400, Number(c.seconds) || 0));
    await game.time.advance(seconds);
    log.lines.push(`Прошло ${seconds} секунд игрового времени.`);
    return log;
  }
  if (c.operation === "move") {
    canAct(actor);
    const pair = await resolvePair(actor, c),
      target = pair.target.token,
      token = pair.source.token;
    const speed = movement(actor),
      mode = ["half", "full", "charge", "run"].includes(c.moveMode)
        ? c.moveMode
        : "full";
    if (speed.unresolved)
      throw Error("Выберите режим передвижения в настройках ведущего.");
    if (c.sprint && !speed.sprintAvailable) throw Error("Нет таланта Спринт.");
    const max = speed[mode] * (mode === "run" && c.sprint ? 2 : 1),
      distance =
        c.moveDistance !== undefined
          ? Number(c.moveDistance)
          : pair.spatial.distance;
    requireSpatial({ spatial: { distance } }, ["distance"]);
    if (!Number.isFinite(distance) || distance < 0)
      throw Error("Укажите длину перемещения.");
    if (distance > max)
      throw Error("Точка дальше выбранной скорости с учётом снаряжения.");
    if (
      pair.mode === "tactical" &&
      lineBlocked(token.parent, tokenCenter(token), tokenCenter(target), "move")
    )
      throw Error("Прямое перемещение перекрывает преграда.");
    await spendAction(actor, mode === "half" ? 1 : 2);
    if (pair.mode === "narrative")
      await narrativeMove(
        actor,
        { ...c, newDistance: c.newDistance ?? 0 },
        log,
      );
    else
      await token.update({
        x: target.x,
        y: target.y,
        elevation: target.elevation,
      });
    log.lines.push(
      `Перемещение ${distance.toFixed(1)} м, ${mode === "run" ? "бег" : mode === "half" ? "частичное действие" : "полное действие"}.`,
    );
    if (mode === "run") {
      if (c.sprint) {
        const previous = actor.getFlag("koronus", "lastSprint"),
          stamp = {
            combat: activeCombat()?.id,
            round: activeCombat()?.round ?? 0,
          };
        if (
          previous?.combat === stamp.combat &&
          previous.round === stamp.round - 1
        )
          await fatigue(actor);
        await actor.setFlag("koronus", "lastSprint", stamp);
      }
      if (featureEffects(actor).effects.some((e) => e.type === "runFall")) {
        const r = await featureCheck(actor, { stat: "ag" }, log, {
          label: "Низкокачественная бионика: не упасть после бега",
        });
        if (!r.success) await condition(actor, "prone");
      }
    }
    return log;
  }
  if (c.operation === "hazard") return applyHazard(actor, c, log, event);
  if (c.operation === "fall") return fall(actor, c, log, event);
  if (c.operation === "calm") {
    if (activeCombat()?.started && !author.isGM)
      throw new Error("Неистовство сохраняется до конца боя.");
    const st = stateOf(actor);
    st.sessions = st.sessions.filter((s) => s.featureId !== "frenzy");
    await writeState(actor, st);
    await reconcile(actor);
    log.lines.push("Неистовство завершено.");
    return log;
  }
  if (c.operation === "frenzy") {
    const effects = featureEffects(actor).effects;
    if (!effects.some((e) => e.type === "talent" && e.id === "frenzy"))
      throw new Error("Нет действующего таланта Неистовство от снаряжения.");
    const flagellant=hasTalent(actor,'Флагеллант')&&actor.getFlag('koronus','flagellantDay')===Math.floor(now/86400);
    await spendAction(actor, flagellant?0:2);
    const s = stateOf(actor);
    s.sessions.push({
      id: id(),
      featureId: "frenzy",
      name: "Неистовство",
      start: now + (flagellant?0:6),
      end: Number.MAX_SAFE_INTEGER,
      combat: activeCombat()?.id,
      effects: [
        ...["ws", "s", "t", "wp"].map((stat) => ({
          type: "attribute",
          stat,
          value: 10,
        })),
        ...["bs", "int"].map((stat) => ({
          type: "attribute",
          stat,
          value: -20,
        })),
        {
          type: "protection",
          hazards: ["fear", "stunned", "fatigue", "pinning"],
        },
        { type: "frenzy" },
      ],
      removableByDetox: true,
    });
    await writeState(actor, s);
    log.lines.push(
      flagellant?'Флагеллант: Неистовство включено немедленно свободным действием.':'Разогрев ярости: полный раунд. Неистовство со следующего раунда.',
    );
    return log;
  }
  if (!item) throw new Error("Предмет снаряжения не найден.");
  if (c.operation === "transfer") {
    const target = await fromUuid(c.actor);
    if (target?.documentName !== "Actor")
      throw new Error("Получатель не найден.");
    const copy = runtimeResources(item);
    delete copy.ref;
    delete copy.document;
    delete copy.originRow;
    copy.resourceTime = now;
    const [created] = await target.createEmbeddedDocuments("Item", [
      {
        name: copy.name,
        type: "gear",
        flags: { koronus: { equipment: copy } },
      },
    ]);
    try {
      if (item.document) await item.document.delete();
      else {
        const data = structuredClone(actor.getFlag("koronus", "combatData"));
        data.gear = data.gear.filter((i) => i.id !== item.id);
        await actor.update({ "flags.koronus.combatData": data });
      }
    } catch (e) {
      await created.delete();
      throw e;
    }
    await reconcile(actor);
    await reconcile(target);
    log.lines.push(`${item.name} передан ${target.name}.`);
    return log;
  }
  if (c.operation === "readyTool") {
    if (item.damaged || !item.carried)
      throw Error("Инструмент повреждён или отсутствует.");
    const current = runtimeResources(item),
      on = !(current.equipped && current.active);
    current.equipped = on;
    current.active = on;
    current.resourceTime = now;
    await saveEquipment(actor, item.ref, current);
    await reconcile(actor);
    log.lines.push(`${item.name}: ${on ? "включён" : "выключен"}.`);
    return log;
  }
  if (c.operation === "hood" || c.operation === "anchor") {
    const current = runtimeResources(item),
      key = c.operation === "hood" ? "hood" : "anchored";
    current.parameters[key] = !current.parameters[key];
    current.resourceTime = now;
    await saveEquipment(actor, item.ref, current);
    await reconcile(actor);
    log.lines.push(
      `${item.name}: ${key === "hood" ? "капюшон" : "страховка"} ${current.parameters[key] ? "включено / закреплено" : "выключено / снято"}.`,
    );
    return log;
  }
  if (c.operation === "equip" || c.operation === "active") {
    const field = c.operation === "equip" ? "equipped" : "active";
    if (item.damaged && field === "active")
      throw new Error("Предмет повреждён.");
    if (item.rechargeEnd > now) throw new Error("Прибор перезаряжается.");
    if (field === "equipped" && !item.carried)
      throw new Error("Предмет не при себе.");
    const current = runtimeResources(item);
    current[field] = !current[field];
    current.resourceTime = now;
    if (field === "equipped" && current.equipped) current.equippedSince = now;
    if (
      field === "equipped" &&
      current.equipped &&
      (current.category === "wearable" ||
        current.features.some(
          (f) =>
            FEATURE_BY_ID[f.id]?.resources.air ||
            FEATURE_BY_ID[f.id]?.category === "vision",
        ))
    )
      current.active = true;
    if (!current.equipped) current.active = false;
    await saveEquipment(actor, item.ref, current);
    const s = stateOf(actor);
    for (const f of current.features) {
      const d = FEATURE_BY_ID[f.id];
      if (d?.periodic) {
        s.periodic ??= {};
        if (current.equipped) s.periodic[item.ref + ":" + d.id] = now;
        else delete s.periodic[item.ref + ":" + d.id];
      }
    }
    await writeState(actor, s);
    await reconcile(actor);
    log.lines.push(
      `${item.name}: ${current[field] ? "включено / экипировано" : "выключено / снято"}.`,
    );
    if (current[field])
      fx(
        item.features.some((f) => f.id === "preysense")
          ? "visor"
          : "environment",
        actor,
        event,
      );
    return log;
  }
  canAct(actor);
  if (item.damaged || !item.carried)
    throw new Error("Предмет повреждён или не при себе.");
  if (c.operation === "refill") {
    const r = item.resources[c.resource];
    if (!r) throw new Error("Нет такого ресурса.");
    if (c.resource === "air") {
      if ((item.parameters.spareCylinders || 0) < 1)
        throw new Error("Укажите запасные баллоны в редакторе.");
      await spendAction(actor, 2);
      item.parameters.spareCylinders--;
      r.value = r.max;
      item.resourceTime = now;
    } else {
      const d = item.features
        .map((f) => FEATURE_BY_ID[f.id])
        .find((d) => d?.cooldown?.rechargeSeconds);
      if (d) {
        item.active = false;
        item.rechargeEnd = now + d.cooldown.rechargeSeconds;
      } else {
        if ((item.parameters.spareBatteries || 0) < 1)
          throw new Error("Нет запасной батареи.");
        const cost = item.parameters.batterySwapActions;
        if (![0, 1, 2].includes(cost))
          throw new Error(
            "В книге не задано время замены этой батареи. Ведущий должен задать стоимость замены в редакторе.",
          );
        await spendAction(actor, cost);
        item.parameters.spareBatteries--;
        r.value = r.max;
        item.resourceTime = now;
      }
    }
    await saveEquipment(actor, item.ref, item);
    log.lines.push(`${item.name}: замена ресурса / перезарядка.`);
    return log;
  }
  if (c.operation === "spendResource") {
    const r = item.resources[c.resource],
      amount = Math.max(1, Math.min(100, Math.trunc(Number(c.amount) || 1)));
    if (!r || r.value < amount) throw new Error("Недостаточно ресурса.");
    r.value -= amount;
    await saveEquipment(actor, item.ref, item);
    log.lines.push(
      `${item.name}: израсходовано ${amount} ${r.unit}, осталось ${r.value}.`,
    );
    return log;
  }
  if (c.operation === "disarm") {
    const r = await featureCheck(
      actor,
      { skill: "demolitions", stat: "int" },
      log,
      { label: "Разминирование" },
    );
    if (r.success) {
      item.parameters.armed = false;
      await saveEquipment(actor, item.ref, item);
    }
    return log;
  }
  if (c.operation === "oil") {
    const d = item.features.find((f) => f.enabled && f.id === "sacredOil");
    if (!d || !item.resources.doses?.value)
      throw new Error("Нет дозы священного масла.");
    const w = record(actor).weapons.find((w) => w.id === c.weapon);
    if (!w) throw new Error("Оружие не найдено.");
    await spendAction(actor, 2);
    item.resources.doses.value--;
    await saveEquipment(actor, item.ref, item);
    await applyOilEffect(actor, w, log);
    return log;
  }
  const drugs = item.features
    .map((f) => f.enabled && FEATURE_BY_ID[f.id])
    .filter((d) => d?.category === "drug");
  if (c.operation === "use" && drugs.length > 1 && !c.featureId)
    throw new Error("Выберите препарат в предмете.");
  const drug =
    drugs.find((d) => d.id === c.featureId) ||
    (drugs.length === 1 ? drugs[0] : null);
  if (c.operation === "use" && drug) {
    let recipient = actor;
    if (c.target) {
      const pair = await nearTarget(actor, c, 2);
      recipient = pair.target.actor;
    }
    await useDrug(actor, item, drug, log, event, recipient);
    await reconcile(recipient);
    return log;
  }
  if (c.operation === "use" && categoryFor(item) === "drug" && !drug) {
    const units = item.parameters.useActionUnits;
    if (![0, 1, 2].includes(units))
      throw Error(
        "В описании не задано действие употребления: ведущий должен установить цену.",
      );
    if (!(item.resources.doses?.value > 0)) throw Error("Нет доз.");
    await spendAction(actor, units);
    item.resources.doses.value--;
    await saveEquipment(actor, item.ref, item);
    log.lines.push(
      `${item.name}: употреблена одна доза. Числовой эффект книгой не задан; ${item.notes || "отыгрыш по описанию вещества"}.`,
    );
    return log;
  }
  if (
    categoryFor(item) === "tool" &&
    ["check", "detect"].includes(c.operation) &&
    !Object.values(item.resources).some((r) => r.rate)
  ) {
    item.equipped = true;
    item.active = true;
    await saveEquipment(actor, item.ref, item);
  }
  if (!item.equipped || !item.active)
    throw new Error("Экипируйте и включите прибор.");
  const readiness = featureEffects(actor).trace.find(
    (t) => t.source === item.name && !t.active,
  );
  if (readiness?.reason === "Ресурс исчерпан")
    throw new Error("Ресурс исчерпан.");
  if (c.operation === "detect") await detect(actor, item, c, log, event);
  else if (c.operation === "explode") await blast(actor, item, c, log, event);
  else if (c.operation === "hover") {
    const effect = featureEffects(actor).effects.find(
      (e) => e.source === item.ref && e.type === "hover",
    );
    if (!effect) throw new Error("Нет действующей способности парения.");
    const s = stateOf(actor);
    if (
      s.sessions.some(
        (x) => x.featureId === "hover" && x.itemRef === item.ref && x.end > now,
      )
    )
      throw new Error(
        "Парение уже действует; срок не продлевается повторным нажатием.",
      );
    if (
      (tokenDocument(actor)?.elevation ?? environment(actor).elevation) > 0 &&
      item.parameters.flightUsed
    )
      throw new Error("Перед новым парением нужно приземлиться.");
    const current = runtimeResources(item),
      energy = Math.min(
        60,
        ...Object.values(current.resources)
          .filter((r) => r.rate)
          .map((r) => r.value / r.rate),
      );
    s.sessions.push({
      id: id(),
      featureId: "hover",
      name: "Парение / полёт",
      start: now,
      end: now + energy,
      effects: [
        { type: "condition", status: "hovering" },
        ...(item.features.some((f) => f.id === "jumpPack")
          ? [{ type: "movement", value: 12 }]
          : []),
      ],
      itemRef: item.ref,
      device: true,
      sourceFeature: item.features.some((f) => f.id === "jumpPack")
        ? "jumpPack"
        : "gravchute",
      endAction: "flight",
    });
    item.parameters.flightUsed = true;
    await saveEquipment(actor, item.ref, item);
    await writeState(actor, s);
    log.lines.push("Парение: до одной минуты.");
    fx("gravity", actor, event);
  } else if (c.operation === "grapple") {
    const pair = await nearTarget(actor, c, 100),
      target = pair.target.token,
      source = pair.source.token;
    if (pair.mode === "narrative")
      await narrativeMove(actor, { ...c, newDistance: 0 }, log);
    else
      await source.update({
        x: target.x,
        y: target.y,
        elevation: target.elevation,
      });
    log.lines.push("Лебёдка подтянула к месту крепления.");
  } else if (c.operation === "check") {
    const r = await featureCheck(
      actor,
      {
        ...c.query,
        using: [...new Set([...(c.query?.using || []), item.ref])],
      },
      log,
      { label: item.name },
    );
    if (r.success)
      fx(
        item.features.some((f) => f.id === "diagnostor")
          ? "medical"
          : "technical",
        actor,
        event,
      );
  } else if (c.operation === "screamer") {
    if (!(item.parameters.sensorRange > 0))
      throw new Error(
        "Радиус обнаружения крикуна не задан книгой: ведущий должен задать его в редакторе предмета.",
      );
    const r = await featureCheck(
      actor,
      { skill: "techUse", stat: "int" },
      log,
      { label: "Скрытая установка крикуна" },
    );
    item.parameters.alarmArmed = r.success;
    item.parameters.alarmOrigin = tokenDocument(actor)
      ? tokenCenter(tokenDocument(actor))
      : null;
    await saveEquipment(actor, item.ref, item);
    await ChatMessage.create({
      whisper: game.users.filter((u) => u.isGM).map((u) => u.id),
      blind: true,
      rolls: log.rolls,
      content: log.lines.map((l) => `<p>${esc(l)}</p>`).join(""),
    });
    log.rolls = [];
    log.lines = [
      "Крикун установлен. Результат скрытой проверки известен ведущему.",
    ];
  } else throw new Error("Действие не поддерживается этим предметом.");
  return log;
}
async function applyHazard(actor, c, log, event) {
  if (
    protectionFor(actor, c.hazard, {
      environmentTest: true,
      evaluationTime: c.evaluationTime,
    })
  ) {
    if (c.silentProtected) return log;
    log.lines.push(`${actor.name}: защита от ${c.hazard} действует.`);
    fx("environment", actor, event);
    return log;
  }
  const query = {
    stat: "t",
    hazard: c.hazard,
    environmentTest: true,
    evaluationTime: c.evaluationTime,
  };
  const r = await featureCheck(actor, query, log, {
    modifier: Math.max(-60, Math.min(60, Number(c.modifier) || 0)),
    label: "Сопротивление среде",
  });
  if (!r.success) {
    const damage = await log.roll(compileDamageFormula(c.damage || "0"));
    await wounds(
      actor,
      Math.max(
        0,
        damage.total -
          (c.ignoreToughness ? 0 : effectiveStat(actor, "t").bonus),
      ),
    );
    if (c.status)
      await condition(
        actor,
        ["stunned", "burning", "restrained"].includes(c.status)
          ? c.status
          : "stunned",
      );
  }
  return log;
}
async function fall(actor, c, log, event, internal = {}) {
  const safe = featureEffects(
    actor,
    { purpose: "descent" },
    { now: internal.now ?? worldTime() },
  ).effects.some((e) => e.type === "safeFall");
  const height = Math.max(0, Math.min(10000, Number(c.height) || 0)),
    token = tokenDocument(actor);
  if (safe) {
    log.lines.push(
      `Безопасный спуск с ${height} м: снаряжение предотвращает урон.`,
    );
    fx("gravity", actor, event);
  } else if (height > 0) {
    let damageHeight=height;
    if(hasTalent(actor,'Кошачье приземление')){const r=await featureCheck(actor,{stat:'ag',purpose:'catfall'},log,{label:'Кошачье приземление'});if(r.success)damageHeight=Math.max(0,height-effectiveStat(actor,'ag').bonus*(1+r.degrees));log.lines.push(`Кошачье приземление: высота для урона ${damageHeight} м вместо ${height} м.`);}
    if(damageHeight>0){
    const d = await log.roll("1d10+" + Math.ceil(damageHeight)),
      loss = Math.max(0, d.total - effectiveStat(actor, "t").bonus);
    await wounds(actor, loss);
    log.lines.push(
      `Падение: ${d.total} урона, броня игнорируется, потеря ран ${loss}.`,
    );
  }
  }
  if (token)
    await token.update({ elevation: Math.max(0, token.elevation - height) });
  else if (gameplayMode() === "narrative")
    await narrativeMove(
      actor,
      {
        elevation: Math.max(
          0,
          (environment(actor).elevation ?? height) - height,
        ),
      },
      log,
    );
  return log;
}
async function environmentExposure(actor, state, log, event) {
  const env = environment(actor),
    now = worldTime();
  state.exposures ??= {};
  if (env.vacuum !== true) delete state.vacuumGrace;
  else if (
    featureEffects(actor).effects.some((e) => e.type === "vacuumGrace") &&
    !state.vacuumGrace
  ) {
    const rounds = (await log.roll("1d10+3")).total;
    state.vacuumGrace = { end: now + rounds * 6 };
    log.lines.push(`Пустотная кожа: дополнительная защита ${rounds} раундов.`);
  }
  for (const [h, p] of Object.entries(env.hazards || {})) {
    if (env[h] !== true) {
      delete state.exposures[h];
      continue;
    }
    if (h === "vacuum" && state.vacuumGrace?.end > now) continue;
    const interval = Math.max(1, Number(p.interval) || 60);
    let first = state.exposures[h] === undefined;
    if (first)
      state.exposures[h] =
        h === "vacuum" && state.vacuumGrace ? state.vacuumGrace.end : now;
    const count = first ? 1 : Math.floor((now - state.exposures[h]) / interval);
    for (let n = 0; n < count; n++) {
      const at = first ? now : state.exposures[h] + (n + 1) * interval;
      await applyHazard(
        actor,
        { ...p, hazard: h, evaluationTime: at, silentProtected: at < now },
        log,
        event + ":" + h + ":" + n,
      );
    }
    if (!first && count) state.exposures[h] += count * interval;
  }
}
const alarms = new Map();
export async function checkAlarms(scene, target, event) {
  for (const [key, a] of alarms) {
    if (a.scene !== scene.id || a.actor.uuid === target.actor?.uuid) continue;
    const d =
      Math.hypot(
        tokenCenter(target).x - a.point.x,
        tokenCenter(target).y - a.point.y,
      ) /
      (scene.grid.size / scene.grid.distance);
    if (d > a.range) continue;
    const log = createEventLog(),
      r = await log.roll("1d100");
    if (r.total <= 75) {
      await ChatMessage.create({
        content: `<p>Крикун: обнаружено движение, звучит тревога.</p>`,
        rolls: [r],
      });
      animate(
        "gear:scanner",
        null,
        { id: "alarm", parent: scene, _weaponPoint: a.point },
        event + key,
      );
    }
  }
}
export function applyLocalEquipmentVision() {
  if (!globalThis.canvas?.ready || game.user.isGM) return;
  const observers = (canvas.tokens.controlled || []).filter((t) => t.actor);
  for (const t of canvas.tokens.placeables || []) {
    if (!t.actor || observers.includes(t)) continue;
    const dark = environment(t.actor, t.document).darkness === true;
    const hidden =
      observers.length > 0 &&
      observers.every((o) => {
        const modes = featureEffects(o.actor, {}, { token: o.document })
          .effects.filter((e) => e.type === "vision")
          .map((e) => e.mode);
        if (!dark) modes.push("visual");
        if (!modes.length) modes.push("visual");
        return modes.every((m) => !detectionAllowed(o.actor, t.actor, m));
      });
    if (hidden) {
      t._koronusFeatureHidden = true;
      t.visible = false;
    } else if (t._koronusFeatureHidden) {
      delete t._koronusFeatureHidden;
      t.visible = t.isVisible;
    }
  }
}
export async function reconcile(actor) {
  if (!actor?.system?.characteristics) return;
  const now = worldTime(),
    state = stateOf(actor),
    items = equipment(actor);
  const interrupted = state.sessions.filter(
    (s) =>
      s.device &&
      s.end > now &&
      !items.some(
        (i) =>
          i.ref === s.itemRef &&
          i.carried &&
          i.equipped &&
          i.active &&
          !i.damaged &&
          i.features.some((f) => f.enabled && f.id === s.sourceFeature) &&
          !Object.values(runtimeResources(i, now).resources).some(
            (r) => r.rate && r.value <= 0,
          ),
      ),
  );
  if (interrupted.length) {
    const stopped = new Set(interrupted.map((s) => s.id)),
      log = createEventLog();
    state.sessions = state.sessions.filter((s) => !stopped.has(s.id));
    state.archives = [
      ...(state.archives || []),
      ...interrupted.map((s) => ({ ...s, end: now })),
    ].slice(-256);
    await writeState(actor, state);
    for (const s of interrupted)
      await finishSession(actor, { ...s, end: now }, state, log);
    if (log.lines.length)
      await ChatMessage.create({
        rolls: log.rolls,
        content: log.lines.map((l) => `<p>${esc(l)}</p>`).join(""),
      });
  }
  const effects = featureEffects(actor).effects,
    env = environment(actor),
    states = new Map();
  for (const [key, a] of alarms)
    if (a.actor.uuid === actor.uuid) alarms.delete(key);
  for (const item of equipment(actor))
    if (
      !item.damaged &&
      item.features.some((f) => f.enabled && f.id === "screamer") &&
      item.parameters.alarmArmed &&
      item.parameters.alarmOrigin
    ) {
      const token = tokenDocument(actor);
      if (token)
        alarms.set(actor.uuid + item.ref, {
          actor,
          scene: token.parent.id,
          point: item.parameters.alarmOrigin,
          range: Number(item.parameters.sensorRange) || 0,
        });
    }
  for (const e of effects) {
    if (e.type === "condition")
      states.set(
        e.status,
        {
          drowsy: "Дремота",
          depressed: "Подавленность",
          hovering: "Парение",
          stunned: "Оглушение",
          helpless: "Беспомощность",
          blind: "Слепота",
          deaf: "Глухота",
          numb: "Нет вкуса и осязания",
          pinned: "Подавление огнём",
          unconscious: "Без сознания",
          restrained: "Опутан · беспомощен",
        }[e.status] || e.status,
      );
    if (e.type === "protection")
      for (const h of e.hazards)
        if (env[h] === true || h === "stunned")
          states.set(
            "gearProtected-" + h,
            "Защита: " +
              {
                gas: "газы",
                water: "дыхание под водой",
                vacuum: "вакуум",
                stunned: "оглушение",
                fear: "страх",
                photon: "фотонная вспышка",
                respiratoryFailure: "отказ собственного дыхания",
              }[h],
          );
    if (e.type === "concealment")
      states.set("gearConcealed", "Тепловая маскировка");
    if (e.type === "magneticGrip")
      states.set("gearMagnetic", "Магнитная опора");
  }
  for (const e of actor.effects || []) {
    const key = e.getFlag?.("koronus", "equipmentState");
    if(e.getFlag?.("koronus","gmManaged")){states.delete(key);continue;}
    if (key && !states.has(key))
      await actor.deleteEmbeddedDocuments("ActiveEffect", [e.id]);
    else if (key) states.delete(key);
  }
  for (const key of actor.getFlag("koronus","gmSuppressedConditions")||[]) states.delete(key);
  for (const [key, name] of states)
    await actor.createEmbeddedDocuments("ActiveEffect", [
      {
        name,
        img: key === "stunned" ? "icons/svg/daze.svg" : "icons/svg/aura.svg",
        statuses: [key],
        flags: { koronus: { equipmentState: key } },
      },
    ]);
  const token = tokenDocument(actor);
  if (token?.update) {
    const vision = effects.some((e) => e.type === "vision"),
      light = Math.max(
        0,
        ...effects.filter((e) => e.type === "light").map((e) => e.range),
      ),
      baseline = token.getFlag?.("koronus", "equipmentTokenBaseline");
    const patch = {};
    if ((vision || light) && !baseline)
      patch["flags.koronus.equipmentTokenBaseline"] = {
        sight: token.sight?.toObject?.() || structuredClone(token.sight || {}),
        light: token.light?.toObject?.() || structuredClone(token.light || {}),
      };
    if (vision && globalThis.CONFIG?.Canvas?.visionModes) {
      const mode = CONFIG.Canvas.visionModes.lightAmplification
        ? "lightAmplification"
        : CONFIG.Canvas.visionModes.darkvision
          ? "darkvision"
          : null;
      if (mode) {
        patch["sight.enabled"] = true;
        patch["sight.visionMode"] = mode;
      }
    } else if (baseline?.sight) patch.sight = baseline.sight;
    if (light) {
      patch["light.bright"] = light;
      patch["light.dim"] = light;
    } else if (baseline?.light) patch.light = baseline.light;
    if (baseline && !vision && !light)
      patch["flags.koronus.-=equipmentTokenBaseline"] = null;
    const overrides=token.getFlag?.("koronus","gmTokenOverrides")||{};
    for(const key of Object.keys(patch))if(Object.keys(overrides).some(g=>overrides[g]&&(key===g||key.startsWith(g+"."))))delete patch[key];
    const changed = Object.fromEntries(
      Object.entries(patch).filter(([key, value]) => {
        const path = key.replace(".-=", ".").split("."),
          current = path.reduce((at, k) => at?.[k], token);
        return key.includes(".-=")
          ? current !== undefined
          : JSON.stringify(current?.toObject?.() ?? current) !==
              JSON.stringify(value);
      }),
    );
    if (Object.keys(changed).length)
      await token.update(changed, { koronusEquipment: true });
  }
}
const hallucinationNames = [
  "",
  "Жуки-жуки-жуки!",
  "Мои руки!",
  "Они выходят из стен!",
  "Я — невидимка!",
  "Я могу летать!",
  "Вы все следите за мной!",
  "Они добрались до меня…",
  "Сейчас ты огребёшь!",
  "Я такой крохотный!",
  "Червь!",
];
function rageEffects() {
  return [
    ...["ws", "s", "t", "wp"].map((stat) => ({
      type: "attribute",
      stat,
      value: 10,
    })),
    ...["bs", "int"].map((stat) => ({ type: "attribute", stat, value: -20 })),
    { type: "protection", hazards: ["fear", "stunned", "fatigue", "pinning"] },
    { type: "frenzy" },
  ];
}
async function forcedMove(actor, point, log) {
  const token = tokenDocument(actor);
  if (!token) return;
  const origin = tokenCenter(token),
    scale = token.parent.grid.size / token.parent.grid.distance,
    max = movement(actor).full * scale,
    dx = point.x - origin.x,
    dy = point.y - origin.y,
    d = Math.hypot(dx, dy) || 1;
  let distance = Math.min(d, max),
    p;
  do {
    p = {
      x: origin.x + (dx / d) * distance,
      y: origin.y + (dy / d) * distance,
    };
    if (!lineBlocked(token.parent, origin, p, "move")) break;
    distance /= 2;
  } while (distance > 1);
  if (distance > 1)
    await token.update({
      x: Math.max(0, p.x - (token.width * token.parent.grid.size) / 2),
      y: Math.max(0, p.y - (token.height * token.parent.grid.size) / 2),
    });
  log.lines.push(`Вынужденное перемещение ${Math.round(distance / scale)} м.`);
}
async function hallucinationTurn(actor, session, log, event) {
  const behavior = session.behavior,
    token = tokenDocument(actor);
  const narrative = gameplayMode() === "narrative",
    input = actionContext()?.input || {};
  if (!token && !narrative) {
    log.lines.push(
      "Вынужденному действию нужны пространственные условия. Укажите условия действия или разместите токен.",
    );
    return;
  }
  if ([1, 2, 7].includes(behavior)) return;
  if (
    narrative &&
    [3, 4, 5, 6, 8].includes(behavior) &&
    input.operation !== "resolveHallucination"
  ) {
    const stamp = `${activeCombat()?.id}:${activeCombat()?.round}:${activeCombat()?.turn}`,
      pending = { stamp, sessionId: session.id, behavior };
    if ([3, 4].includes(behavior))
      pending.direction = (await log.roll("1d10")).total;
    await actor.setFlag("koronus", "pendingHallucination", pending);
    await request(actor, null, "feature:forced", {
      operation: "resolveHallucination",
      sessionId: session.id,
      stamp,
      direction: pending.direction,
    });
    log.lines.push(
      `Галлюцинация: ведущий подтверждает пространственные условия в карточке чата${pending.direction ? " · направление " + pending.direction : ""}. Другие действия заблокированы.`,
    );
    return;
  }
  try {
    canAct(actor, { forced: true });
  } catch (e) {
    log.lines.push(e.message);
    return;
  }
  if (behavior === 4 || behavior === 5 || behavior === 6) {
    await spendAction(actor, 2);
    if (behavior === 6) {
      if (narrative) {
        if (input.lineOfSight !== false) await narrativeMove(actor, input, log);
        log.lines.push(
          input.lineOfSight === false
            ? "Паранойя: подходящий путь в укрытие отсутствует; другие действия недоступны."
            : `Паранойя: перемещение в подтверждённое ведущим укрытие до ${movement(actor).full} м.`,
        );
        return;
      }
      const points = Array.from(token.parent.regions || [])
        .filter((r) => r.getFlag?.("koronus", "environment")?.cover === true)
        .flatMap((r) => r.shapes || [])
        .filter((s) => s.type === "rectangle")
        .map((s) => ({ x: s.x + s.width / 2, y: s.y + s.height / 2 }));
      const others = token.parent.tokens.filter(
        (t) => t.actor && t.id !== token.id,
      );
      const point = points
        .filter((p) =>
          others.every((t) => lineBlocked(token.parent, tokenCenter(t), p)),
        )
        .sort(
          (a, b) =>
            Math.hypot(a.x - token.x, a.y - token.y) -
            Math.hypot(b.x - token.x, b.y - token.y),
        )[0];
      if (point) await forcedMove(actor, point, log);
      else
        log.lines.push(
          "Паранойя: ведущему нужно обозначить регион укрытия вне видимости остальных. Другие действия заблокированы.",
        );
      return;
    }
    if (behavior === 5) {
      log.lines.push(
        "Галлюцинация полёта: прыжки на месте, иные действия недоступны.",
      );
      const height =
        token?.elevation ?? input.elevation ?? environment(actor).elevation;
      if (height > 0) await fall(actor, { height }, log, event);
      return;
    }
    if (narrative) {
      if (input.lineOfSight !== false) await narrativeMove(actor, input, log);
      log.lines.push(
        `Вынужденное движение: направление ${actor.getFlag("koronus", "pendingHallucination")?.direction}, до ${movement(actor).full} м${input.lineOfSight === false ? " · преграда остановила движение" : ""}.`,
      );
      return;
    }
    const direction = (await log.roll("1d10")).total,
      angle = ((direction % 8) * Math.PI) / 4,
      range =
        ((movement(actor).full || 0) * token.parent.grid.size) /
        token.parent.grid.distance;
    await forcedMove(
      actor,
      {
        x: tokenCenter(token).x + Math.cos(angle) * range,
        y: tokenCenter(token).y + Math.sin(angle) * range,
      },
      log,
    );
    return;
  }
  if (behavior === 9) {
    if (!protectionFor(actor, "fear")) {
      const r = await featureCheck(actor, { stat: "wp" }, log, {
        modifier: -20,
        label: "Страх (3) перед окружающими",
      });
      if (!r.success) {
        const shock = await log.roll(`1d100+${r.degrees * 10}`);
        log.lines.push(
          `Шок ${shock.total}: примените существующую таблицу страха системы.`,
        );
      }
    }
    return;
  }
  const weapons = record(actor).weapons.filter(
      (w) => w.carried && !w.destroyed,
    ),
    w = weapons.find((w) => w.equipped) || weapons[0];
  if (behavior === 10) {
    await spendAction(actor, 2, false, true);
    const zone = (await log.roll("1d10")).total <= 5 ? "leftLeg" : "rightLeg";
    if (w) {
      if (w.kind === "ranged") {
        const cost = ammoCost(w);
        if (w.jammed || w.cooldown || w.ammo < cost) {
          log.lines.push("Червь: оружие не может выстрелить.");
          return;
        }
        w.ammo -= cost;
        await saveWeapon(actor, w);
      }
      await applyWeaponHit(
        actor,
        w,
        actor,
        zone,
        {
          distance: 0,
          targetToken: token,
          strengthBonus: effectiveStat(actor, "s").bonus,
        },
        log,
        event,
      );
    } else {
      const damage = (
          await log.roll("1d5-3+" + effectiveStat(actor, "s").bonus)
        ).total,
        loss = Math.max(
          0,
          damage -
            effectiveArmor(actor, zone, record(actor).armor[zone].rating) -
            effectiveStat(actor, "t").bonus,
        );
      await wounds(actor, loss);
      log.lines.push(`Безоружный удар по своей ноге: ${loss} ран.`);
    }
    return;
  }
  if (behavior === 8) {
    const foes = narrative
      ? []
      : token.parent.tokens
          .filter(
            (t) =>
              t.actor &&
              t.id !== token.id &&
              t.disposition !== token.disposition,
          )
          .sort(
            (a, b) =>
              Math.hypot(a.x - token.x, a.y - token.y) -
              Math.hypot(b.x - token.x, b.y - token.y),
          );
    const pair = narrative ? await resolvePair(actor, input) : null;
    const foe = narrative
      ? { actor: pair.target.actor, uuid: pair.target.actor.uuid }
      : foes[0];
    if (!foe) {
      await spendAction(actor, 2);
      return;
    }
    const distance = narrative
      ? pair.spatial.distance
      : Math.hypot(foe.x - token.x, foe.y - token.y) /
        (token.parent.grid.size / token.parent.grid.distance);
    if (distance > 2) {
      await spendAction(actor, 2);
      if (narrative) {
        await narrativeMove(actor, input, log);
        log.lines.push(
          `Неистовство: движение до ${movement(actor).full} м к ${foe.actor.name}; ведущий обновляет оставшуюся дистанцию.`,
        );
      } else await forcedMove(actor, tokenCenter(foe), log);
      return;
    }
    const melee = weapons.find((w) => w.kind === "melee" && w.equipped);
    if (melee) {
      const result = await weaponExecute(
        actor,
        melee,
        "attack",
        { ...input, target: foe.uuid, modifier: 20 },
        event,
        { forced: true },
      );
      log.lines.push(...result.lines);
      log.rolls.push(...result.rolls);
      await spendAction(actor, 1);
    } else {
      await spendAction(actor, 2, false, true);
      const r = await featureCheck(actor, { stat: "ws" }, log, {
        modifier: 20,
        label: "Безоглядная безоружная атака",
      });
      if (r.success) {
        const z = location(r.rolled),
          d = (await log.roll("1d5-3+" + effectiveStat(actor, "s").bonus))
            .total,
          loss = Math.max(
            0,
            d -
              effectiveArmor(foe.actor, z, record(foe.actor).armor[z].rating) -
              effectiveStat(foe.actor, "t").bonus,
          );
        await wounds(foe.actor, loss);
        log.lines.push(`Безоружный удар: ${loss} ран.`);
      }
    }
    return;
  }
  if (behavior === 3) {
    if (!w || w.kind !== "ranged") {
      await spendAction(actor, 2);
      log.lines.push(
        "Галлюцинация стрельбы: подходящее стрелковое оружие отсутствует.",
      );
      return;
    }
    const die = narrative
      ? actor.getFlag("koronus", "pendingHallucination")?.direction
      : (await log.roll("1d10")).total;
    if (narrative) {
      const selfShot = die === 7 || die === 10;
      const c = selfShot
        ? {
            ...input,
            target: actor.uuid,
            distance: 0,
            visible: true,
            lineOfSight: true,
            cover: 0,
            areaTargets: input.areaTargets || [actor.uuid],
          }
        : input;
      const result = await weaponExecute(actor, w, "attack", c, event, {
        forced: true,
        air: die === 10,
      });
      log.lines.push(
        die === 7
          ? "Выстрел под ноги."
          : die === 10
            ? "Выстрел в воздух."
            : `Случайное направление ${die}: состав поражаемых участников подтвердил ведущий.`,
        ...result.lines,
      );
      log.rolls.push(...result.rolls);
      if (w.mode === "single") await spendAction(actor, 1);
      return;
    }
    const angle = ((die % 8) * Math.PI) / 4,
      origin = tokenCenter(token),
      range = (w.range * token.parent.grid.size) / token.parent.grid.distance;
    let aim = {
      x: Math.max(
        0,
        Math.min(token.parent.width, origin.x + Math.cos(angle) * range),
      ),
      y: Math.max(
        0,
        Math.min(token.parent.height, origin.y + Math.sin(angle) * range),
      ),
    };
    if (die === 7 || die === 10) aim = { ...origin };
    const crossed =
      die === 7 || die === 10
        ? null
        : token.parent.tokens
            .filter((t) => t.actor && t.id !== token.id)
            .map((t) => {
              const p = tokenCenter(t),
                dx = aim.x - origin.x,
                dy = aim.y - origin.y,
                k =
                  ((p.x - origin.x) * dx + (p.y - origin.y) * dy) /
                  (dx * dx + dy * dy || 1);
              return {
                t,
                k,
                d: Math.hypot(p.x - origin.x - k * dx, p.y - origin.y - k * dy),
              };
            })
            .filter(
              (x) => x.k > 0 && x.k <= 1 && x.d < token.parent.grid.size / 2,
            )
            .sort((a, b) => a.k - b.k)[0]?.t;
    const result = await weaponExecute(
      actor,
      w,
      "attack",
      crossed
        ? { target: crossed.uuid }
        : { point: aim, scene: token.parent.id },
      event,
      { forced: true, air: die === 10 },
    );
    if (die === 7) log.lines.push("Выстрел под ноги.");
    if (die === 10) log.lines.push("Выстрел в воздух.");
    log.lines.push(...result.lines);
    log.rolls.push(...result.rolls);
    if (w.mode === "single") await spendAction(actor, 1);
  }
}
export async function equipmentCombatTurn(combat) {
  const actor = combat.combatant?.actor;
  if (!actor?.system?.characteristics) return;
  const state = stateOf(actor),
    stamp = `${combat.id}:${combat.round}:${combat.turn}`;
  if (state.lastCombatStamp === stamp) return;
  state.lastCombatStamp = stamp;
  for (const s of state.sessions)
    if (s.featureId === "frenzy" && !s.combat) s.combat = combat.id;
  const now = worldTime(),
    log = createEventLog();
  if (state.sessions.some((s) => s.featureId === "obscura" && s.end > now)) {
    state.obscuraCombats ??= [];
    if (!state.obscuraCombats.includes(combat.id)) {
      state.obscuraCombats.push(combat.id);
      const r = await featureCheck(actor, { stat: "t" }, log, {
        modifier: -10,
        label: "Обскура: галлюциноген",
      });
      if (!r.success) {
        const behavior = (await log.roll("1d10")).total,
          rounds = (await log.roll("1d10")).total,
          effects = [{ type: "hallucinationAction", behavior }];
        if ([1, 2].includes(behavior))
          effects.push({ type: "condition", status: "stunned" });
        if (behavior === 7)
          effects.push({ type: "condition", status: "helpless" });
        if (behavior === 8) effects.push(...rageEffects());
        state.sessions.push({
          id: id(),
          featureId: "hallucination",
          behavior,
          name: hallucinationNames[behavior],
          start: now,
          end: now + rounds * 6,
          effects,
          removableByDetox: true,
        });
        log.lines.push(
          `Галлюцинация: ${hallucinationNames[behavior]}, ${rounds} раундов.`,
        );
        if (behavior === 2) {
          const data = record(actor);
          for (const w of data.weapons) w.equipped = false;
          await actor.update({ "flags.koronus.combatData": data });
        }
      }
    }
  }
  await writeState(actor, state);
  await reconcile(actor);
  const session = state.sessions.find(
    (s) => s.featureId === "hallucination" && s.end > now,
  );
  if (session)
    try {
      await hallucinationTurn(actor, session, log, stamp);
    } catch (e) {
      log.lines.push("Вынужденное действие: " + e.message);
    }
  if (log.lines.length)
    await ChatMessage.create({
      content: log.lines.map((l) => `<p>${esc(l)}</p>`).join(""),
      rolls: log.rolls,
    });
}
registerFeatureAction(
  "feature:forced",
  async (actor, c, event, author) => {
    if (!author.isGM) throw Error("Вынужденное действие подтверждает ведущий.");
    const p = actor.getFlag("koronus", "pendingHallucination"),
      stamp = `${activeCombat()?.id}:${activeCombat()?.round}:${activeCombat()?.turn}`;
    if (!p || p.stamp !== stamp || p.stamp !== c.stamp)
      throw Error("Этот ход уже закончился. Уточнение больше не применяется.");
    const session = stateOf(actor).sessions.find(
      (s) => s.id === p.sessionId && s.end > worldTime(),
    );
    if (!session) throw Error("Эффект уже завершён.");
    const log = createEventLog();
    await hallucinationTurn(actor, session, log, event);
    await actor.setFlag("koronus", "pendingHallucination", null);
    return log;
  },
  { gmOnly: true },
);
registerFeatureAction("feature:check", async (actor, c, event) => {
  canAct(actor);
  if (actor.getFlag("koronus", "weaponAim"))
    await actor.setFlag("koronus", "weaponAim", null);
  const log = createEventLog();
  let modifier = 0;
  if (c.ownSkill) {
    // 0.116.0: своё умение игрока — проверка характеристики со ступенью обучения.
    const { readOwnSkills, ownSkillModifier, ownStageLabel } = await import("../character/scripts/custom-skills.mjs");
    const own = readOwnSkills(actor.getFlag("koronus", "customSkills")).find((o) => o.id === c.ownSkill);
    if (!own) throw new Error("Своё умение не найдено.");
    const m = ownSkillModifier(own, effectiveStat(actor, own.stat).value);
    if (m == null) throw new Error("Продвинутое умение не изучено.");
    modifier = m;
    log.lines.push(`Своё умение «${own.name}»: ${ownStageLabel(own)}${m ? ` (${m > 0 ? "+" : ""}${m})` : ""}.`);
  }
  if (c.npcSkill) {
    // 0.152.0: умение НПС, которого нет в системе (Парирование из Only War, особые знания): характеристика + обучение из книги.
    modifier = Math.max(-60, Math.min(60, Math.trunc(Number(c.npcSkill.bonus) || 0)));
    log.lines.push(`Умение НПС «${String(c.npcSkill.name || '').slice(0, 120)}»: проверка по характеристике${modifier ? ` ${modifier > 0 ? "+" : ""}${modifier}` : ""}.`);
  }
  await featureCheck(actor, c.query || {}, log, { label: c.label, modifier });
  return log;
});
registerFeatureAction("feature:equipment", equipmentAction);
function scheduleActor(actor) {
  if (mainGM()?.id !== game.user.id || !actor?.system?.characteristics) return;
  const key = actor.uuid;
  if (pending.has(key)) return;
  pending.add(key);
  serial(async () => {
    pending.delete(key);
    const state = stateOf(actor),
      log = createEventLog();
    await environmentExposure(actor, state, log, "environment:" + worldTime());
    const previous = actor.getFlag("koronus", "featureState")?.exposures;
    if (
      JSON.stringify(previous || {}) !== JSON.stringify(state.exposures) ||
      JSON.stringify(actor.getFlag("koronus", "featureState")?.vacuumGrace) !==
        JSON.stringify(state.vacuumGrace)
    )
      await writeState(actor, state);
    await reconcile(actor);
    if (log.lines.length)
      await ChatMessage.create({
        rolls: log.rolls,
        content: log.lines.map((l) => `<p>${esc(l)}</p>`).join(""),
      });
  });
}
const pending = new Set();
Hooks.once("init", () => {
  game.settings.register("koronus", "equipmentAnimations", {
    name: "Анимации особенностей снаряжения",
    scope: "client",
    config: true,
    type: Boolean,
    default: true,
  });
  for (const [id, name] of Object.entries({
    drowsy: "Дремота",
    depressed: "Подавленность",
    hovering: "Парение",
    helpless: "Беспомощность",
  }))
    if (!CONFIG.statusEffects?.some((e) => e.id === id))
      CONFIG.statusEffects?.push({ id, name, img: "icons/svg/aura.svg" });
});
Hooks.once("ready", () => {
  Hooks.on("koronusPlayModeChanged", () => {
    for (const actor of characterActors()) scheduleActor(actor);
  });
  Hooks.on("updateCombat", (combat) => {
    if (mainGM()?.id === game.user.id && combat.started)
      serial(() =>
        withActionContext(
          {
            combat,
            mode:
              gameplayMode(),
          },
          () => equipmentCombatTurn(combat),
        ),
      );
  });
  Hooks.on("deleteCombat", (combat) => {
    if (mainGM()?.id !== game.user.id) return;
    serial(async () => {
      for (const a of characterActors()) {
        const s = stateOf(a);
        if (
          s.sessions.some(
            (x) => x.featureId === "frenzy" && x.combat === combat.id,
          )
        ) {
          s.sessions = s.sessions.filter(
            (x) => x.featureId !== "frenzy" || x.combat !== combat.id,
          );
          await writeState(a, s);
          await reconcile(a);
        }
      }
    });
  });
  Hooks.on("updateWorldTime", () => {
    if (mainGM()?.id !== game.user.id) return;
    serial(async () => {
      const log = createEventLog();
      for (const actor of characterActors())
        if (
          actor.system?.characteristics &&
          (equipment(actor).length ||
            actor.getFlag("koronus", "featureState") ||
            record(actor).armorItems?.length ||
            record(actor).cyber.length)
        ) {
          await tickEquipment(actor, log, "time:" + worldTime());
          await reconcile(actor);
        }
      if (log.lines.length)
        await ChatMessage.create({
          content: log.lines.map((l) => `<p>${esc(l)}</p>`).join(""),
          rolls: log.rolls,
        });
    });
  });
  Hooks.on("updateActor", (a, change) => {
    if (
      change.flags?.koronus ||
      Object.keys(change).some((k) => k.startsWith("flags.koronus."))
    )
      scheduleActor(a);
  });
  Hooks.on("updateItem", (i) => scheduleActor(i.parent));
  Hooks.on("createItem", (i) => scheduleActor(i.parent));
  Hooks.on("deleteItem", (i) => scheduleActor(i.parent));
  Hooks.on("updateScene", (s) => {
    for (const t of s.tokens || []) scheduleActor(t.actor);
  });
  Hooks.on("updateRegion", (r) => {
    for (const t of r.parent.tokens || []) scheduleActor(t.actor);
  });
  Hooks.on("updateToken", (t, change, opts,userId) => {
    if(gmManual(opts,userId))return;
    if (opts?.koronusEquipment) return;
    if (change.x !== undefined || change.y !== undefined) {
      if (mainGM()?.id === game.user.id)
        t.setFlag(
          "koronus",
          "featureMoved",
          `${activeCombat()?.id || ""}:${activeCombat()?.round || 0}`,
        );
    }
    scheduleActor(t.actor);
    if (
      mainGM()?.id === game.user.id &&
      (change.x !== undefined || change.y !== undefined)
    )
      if (gameplayMode() === "tactical")
        serial(() => checkAlarms(t.parent, t, "alarm:" + id()));
  });
  Hooks.on("lightingRefresh", () => {
    if (mainGM()?.id === game.user.id)
      for (const t of globalThis.canvas?.scene?.tokens || [])
        scheduleActor(t.actor);
  });
  Hooks.on("sightRefresh", applyLocalEquipmentVision);
  Hooks.on("refreshToken", applyLocalEquipmentVision);
  for (const a of characterActors()) scheduleActor(a);
});

export async function applyOilEffect(actor, w, log) {
  if (w.jammed) {
    w.jammed = false;
    w.sacredOil = 0;
    log.lines.push("Осечка устранена маслом.");
  } else {
    w.sacredOil = w.ammoMax;
    log.lines.push(`Масло: защита на ${w.ammoMax} выстрелов.`);
  }
  await saveWeapon(actor, w);
}

export async function communicate(
  actor,
  target,
  log,
  { range, using = [], usingImplants = [], bonus = 0, label = "Вокс" } = {},
) {
  const targetActor = await actorDocument(target?.actor || target);
  if (!targetActor) throw Error("Выберите получателя связи.");
  const pair = await nearTarget(
    actor,
    {
      ...(actionContext()?.input || {}),
      target:
        target?.token?.uuid ||
        (target?.actor ? target.uuid : null) ||
        actionContext()?.input?.target ||
        targetActor.uuid,
    },
    Number.isFinite(range) ? range : Infinity,
  );
  const env = environment(actor);
  if (env.radioClear === undefined)
    throw Error(
      "Условия радиосвязи неизвестны. Ведущий может подтвердить чистый канал или помехи в настройках среды.",
    );
  if (env.radioClear === false) {
    const r = await featureCheck(
      actor,
      {
        skill: "techUse",
        stat: "int",
        purpose: "voxInterference",
        using,
        usingImplants,
      },
      log,
      { label: label + ": связь через помехи", modifier: bonus },
    );
    if (!r.success) return false;
  }
  log.lines.push(`${label}: канал с ${targetActor.name} установлен.`);
  return true;
}

/** Яд или вещество: тест сопротивления, урон характеристикам, раны без брони и БВ, состояния, вечные потери. */
export async function applySubstance(actor, spec, log, name, rounds = 0, state = null) {
  const damage = { ...(actor.getFlag?.("koronus", "statDamage") || {}) }, lines = [];
  const addStat = async (map, times = 1) => { for (const [k, f] of Object.entries(map || {})) for (let i = 0; i < times; i++) { const v = (await log.roll(f)).total; damage[k] = (Number(damage[k]) || 0) + v; lines.push(`−${v} ${STAT_LABEL[k] || k}`); } };
  let failed = true, degrees = 0;
  if (spec.test) {
    if (protectionFor(actor, "poison") || protectionFor(actor, "toxic")) { log.lines.push(`${name}: ${actor.name} невосприимчив к ядам.`); return; }
    const r = await featureCheck(actor, { stat: spec.test.stat, purpose: "poisonResistance" }, log, { modifier: spec.test.modifier || 0, label: spec.test.label || `${name}: сопротивление` });
    failed = !r.success; degrees = failed ? Number(r.degrees) || 0 : 0;
  }
  if (spec.always) await addStat(spec.always.statDamage);
  if (failed && spec.fail) {
    await addStat(spec.fail.statDamage);
    if (degrees && spec.fail.perDegree) await addStat(spec.fail.perDegree, degrees);
    if (spec.fail.wounds) {
      const w = (await log.roll(spec.fail.wounds)).total, cur = Number(actor.system.wounds?.value) || 0;
      await actor.update({ "system.wounds.value": cur - w }); lines.push(`−${w} ран (без брони и БВ)`);
    }
    if (spec.fail.condition) {
      const st = state || stateOf(actor), now = worldTime();
      st.sessions.push({ id: id(), featureId: "substance:" + spec.fail.condition.status, name: `${name}: ${spec.fail.condition.status === "unconscious" ? "сон" : spec.fail.condition.status}`, start: now, end: now + (Number(spec.fail.condition.seconds) || 3600), effects: [{ type: "condition", status: spec.fail.condition.status, beneficial: false }], removableByDetox: true });
      if (!state) await writeState(actor, st); lines.push(spec.fail.condition.status === "unconscious" ? "засыпает" : `состояние: ${spec.fail.condition.status}`);
    }
  }
  if (spec.permanentPerRound?.length && rounds > 0) {
    const patch = {};
    for (const k of spec.permanentPerRound) { const key = STAT_KEYS_MAP[k]; const base = Number(actor.system.characteristics?.[key]?.base) || 0; patch[`system.characteristics.${key}.base`] = base - rounds; lines.push(`навсегда −${rounds} ${STAT_LABEL[k]}`); }
    await actor.update(patch);
  }
  if (spec.nonPsykerPhenomenon && !(Number(actor.system.psy?.rating) > 0)) lines.push("нет пси-рейтинга: немедленно психический феномен — бросьте по таблице феноменов");
  if (Object.keys(damage).length) await actor.setFlag("koronus", "statDamage", damage);
  log.lines.push(`${name} → ${actor.name}: ${spec.test ? (failed ? `тест провален${degrees ? ` (${degrees} ступ.)` : ""}` : "тест пройден") : "эффект"}${lines.length ? "; " + lines.join(", ") : ""}.`);
}
const STAT_LABEL = { ws: "НББ", bs: "НСБ", s: "Силы", t: "Выносливости", ag: "Ловкости", int: "Интеллекта", per: "Восприятия", wp: "Силы воли", fel: "Общительности" };
const STAT_KEYS_MAP = { ws: "weaponSkill", bs: "ballisticSkill", s: "strength", t: "toughness", ag: "agility", int: "intelligence", per: "perception", wp: "willpower", fel: "fellowship" };
