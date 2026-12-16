import { POWER_BY_ID, powerOf, learned, ASTROPATHY, DISCIPLINES } from "./catalog.mjs";
import {
  psychicProfile,
  psychicState,
  activeCasts,
  powerLevel,
  rangeFor,
  shouldPhenomena,
  turnStamp,
  roundStamp,
} from "./model.mjs";
import { PHENOMENA, PERILS, tableResult } from "./tables.mjs";
import { phenomenaTalents, phenomenonChoices, REROLL } from "./phenomena-talents.mjs";
import { SURGE, WEIRD, HEADBANG, waaaghTableResult } from "./waaagh-tables.mjs";
import { squigFocusBonus, warpheadReach, waaaghChoices, ZOG } from "./ork-talents.mjs";
import { isOrk } from "../origins/xenos.mjs";
import { hasTalent } from "../talents/model.mjs";
import {
  registerFeatureAction,
  createEventLog,
  spendAction,
  serial,
  applyWeaponHit,
  resolvePsychicHits,
  record,
} from "../weapons/runtime.mjs";
import {
  featureEffects,
  effectiveStat,
  worldTime,
  characterActors,
  tokenDocument,
  modifiersFor,
  requireResolved,
} from "../features/model.mjs";
import { featureCheck, reconcile, mainGM } from "../features/runtime.mjs";
import {
  condition,
  removeCondition,
  hasCondition,
  canAct,
} from "../weapons/states.mjs";
import {
  resolvePair,
  actorDocument,
  requireSpatial,
} from "../play/context.mjs";
import { narrativeRelation } from "../play/narrative.mjs";
import {
  actionContext,
  MissingContext,
  withActionContext,
} from "../play/scope.mjs";
import {activeCombat, gameplayMode} from "../play/mode.mjs";
import { test } from "../core/rules.mjs";
import { animate } from "../weapons/effects.mjs";
import { applyNavis, isNavisPower, zoneTargets, isDaemonActor } from "./navis-runtime.mjs";
import { familiarFocusBonus } from "./familiar.mjs";
import { isUntouchable, mindtrapPunish, accursedPush, unhallowedPerils } from "../talents/alt-ranks.mjs";
const clone = structuredClone,
  uid = () => foundry.utils.randomID();
const saveState = (a, s) => a.setFlag("koronus", "psychicState", s);
const sessions = (a) =>
  clone(a.getFlag("koronus", "featureState") || { sessions: [], archives: [] });
const statKey = {
  wp: "willpower",
  t: "toughness",
  s: "strength",
  ag: "agility",
  int: "intelligence",
  fel: "fellowship",
  bs: "ballisticSkill",
  ws: "weaponSkill",
};
export async function psychicCheck(
  a,
  key,
  modifier,
  log,
  label,
  {
    focus = false,
    target,
    skill = false,
    extraDegrees = 0,
    powerId,
    opposed = false,
  } = {},
) {
  // featureCheck handles the same custom skill formula, equipment, fatigue and modifiers as the sheet.
  const r = await featureCheck(
    a,
    {
      stat: key === "psyniscience" ? "per" : key,
      skill: key === "psyniscience" ? "psyniscience" : undefined,
      purpose: opposed ? "psychicOpposed" : "psychic",
      powerId,
      targetUuid: target?.uuid,
      modifier,
    },
    log,
    { label },
  );
  if (focus && r.rolled >= 91) r.success = false;
  if (r.success) r.degrees += extraDegrees;
  if (focus && r.rolled >= 91)
    log.lines.push("91+ — автоматический провал сотворения.");
  return r;
}
function requiredPower(a, c) {
  const item = a.items.get(c.itemId),
    p = powerOf(item);
  if (!p)
    throw Error(
      "Выберите известную психосилу; для старой записи назначьте приём из справочника.",
    );
  return p;
}
function selfPower(p, c) {
  return (
    (p.self === true && !c.target && !c.targets?.length) ||
    (p.range === 0 && !p.targetSight && !c.target) ||
    [
      "mindsEye",
      "blessed",
      "walkingPath",
      "harmWay",
      "foreshadow",
      "diviningFuture",
      "shield",
      "telekineticWeapon",
      "forceShards",
    ].includes(p.id)
  );
}
function neededTargets(p, c) {
  if (c.operation === "followup")
    return [
      ...new Set(c.targets?.length ? c.targets : [c.target].filter(Boolean)),
    ];
  if (
    selfPower(p, c) ||
    p.id === "astralTelepathy" ||
    p.area ||
    (p.object && !c.target)
  )
    return [];
  return [
    ...new Set(c.targets?.length ? c.targets : [c.target].filter(Boolean)),
  ];
}
const manualObject = (p) => p.object || p.id === "astralTelepathy" || p.area;
export async function preflightPsychic(a, c, author) {
  const op = c.operation || "cast";
  if (
    [
      "learn",
      "profile",
      "end",
      "resolvePhenomenon",
      "prison",
      "bondBreak",
      "useBonus",
    ].includes(op)
  )
    return;
  if (op === "finishRitual") {
    const ritual = psychicState(a).rituals?.find((x) => x.id === c.ritualId);
    if (!ritual) throw Error("Процедура не найдена.");
    return preflightPsychic(
      a,
      { ...ritual.context, operation: "cast" },
      author,
    );
  }
  const cast =
    op === "followup" ? activeCasts(a).find((x) => x.id === c.castId) : null;
  const p = cast ? POWER_BY_ID[cast.powerId] : requiredPower(a, c);
  if(p.self&&!p.allowAlly&&(c.target||c.targets?.length))throw Error('Этот приём действует только на самого псайкера.');
  if(p.id==='sanctuary'&&(c.target||c.targets?.length)&&c.actionUnits!==2)throw Error('Чтобы защитить союзника Убежищем, нужно полное действие.');
  if (op === "followup" && !cast) throw Error("Активный приём не найден.");
  if ((Number(a.system.psy?.rating) || 0) < 1)
    throw Error("Для применения психосилы нужен исходный пси-рейтинг не ниже 1.");
  if (p.soulBound && !psychicProfile(a).soulBound)
    throw Error("Астральная телепатия требует Связывания душ с Императором.");
  if (p.test === "psyniscience" && !(Number(a.system.skills?.psyniscience?.advance) > 0))
    throw Error("Для этого приёма нужно изученное умение «Психическое чутьё».");
  if (!cast) await prepareWaaagh(a, c);
  const level = cast
    ? { rating: cast.pr }
    : powerLevel(a, p, c.mode, c.push, c);
  if (level.rating <= 0)
    throw Error("Итоговый пси-рейтинг должен быть выше нуля.");
  if (manualObject(p) && !actionContext()?.approval && !author.isGM)
    throw new MissingContext(
      "Ведущий подтверждает условия объекта, ритуала или поиска до броска.",
      ["psychicContext"],
    );
  if (p.id === "mindMatter" && c.variant !== "push") {
    if (!Number.isFinite(Number(c.mass)) || Number(c.mass) < 0)
      throw new MissingContext("Укажите массу неживого предмета.", [
        "psychicContext",
      ]);
    if (Number(c.mass) > (c.variant === "throw" ? 5 : 10) * level.rating)
      throw Error("Масса предмета превышает предел психосилы.");
    if (c.variant === "lift" && c.target)
      throw Error(
        "Базовый телекинез не поднимает живые существа: выберите толчок или неживой предмет.",
      );
  }
  if (p.object && !c.target) {
    if (
      !Number.isFinite(Number(c.objectDistance)) ||
      Number(c.objectDistance) < 0
    )
      throw new MissingContext("Укажите расстояние до предмета.", [
        "psychicContext",
      ]);
    if (Number(c.objectDistance) > rangeFor(a, p, level.rating))
      throw Error("Предмет за пределами дальности.");
    if (["mindMatter", "precision"].includes(p.id) && c.objectVisible !== true)
      throw new MissingContext("Нужна видимость предмета.", ["psychicContext"]);
    if (
      p.id === "mindMatter" &&
      Number(c.mass) > (c.variant === "throw" ? 5 : 10) * level.rating
    )
      throw Error("Масса предмета превышает предел психосилы.");
  }
  if (p.id === "astralTelepathy" && activeCombat()?.started)
    throw Error("Астральная телепатия требует спокойной медитации вне боя.");
  if (p.daemonOnly && !isDaemonActor(a) && !author.isGM) throw Error("Этот приём доступен только существам с особенностью «Демон».");
  if (p.zone && p.zone.center !== "self" && !c.targets?.length) {
    c.targets = await zoneTargets(a, p, level.rating, c);
    if (!c.targets.length) throw Error("В зоне приёма нет целей.");
    c.target = p.zone.center === "target" ? c.target : c.targets[0];
  }
  let ids = neededTargets(p, c);
  // Зона вокруг псайкера на сцене: цели ведущий подбирает сам при применении.
  if (p.zone?.center === "self" && tokenDocument(a)?.parent) ids = [];
  if (
    !ids.length &&
    ((op === "followup" && p.id !== "precision") ||
      (!selfPower(p, c) && !manualObject(p) && !p.surge && !(p.zone?.center === "self" && tokenDocument(a)?.parent)))
  )
    throw new MissingContext("Выберите цель психосилы.", ["target"]);
  const max =
    p.id === "sensoryDeprivation" && c.variant !== "conceal"
      ? 1
      : op === "followup" && ["blessed", "walkingPath"].includes(p.id)
        ? Infinity
        : op === "followup" && p.id === "forceShards"
          ? cast.shards
          : p.multi === "pr"
            ? level.rating
            : p.multi === "wp"
              ? effectiveStat(a, "wp").bonus
              : p.multi === "unlimited" || p.multi === "chain" || p.surge || p.zone
                ? Infinity
                : 1;
  if (ids.length > max) throw Error(`Допустимо целей: ${max}.`);
  const missing = [];
  if (
    !author.isGM &&
    !actionContext()?.approval &&
    [
      "knownTarget",
      "beast",
      "dangerous",
      "bloodRain",
      "choir",
      "wards",
      "familiar",
      "fragment",
      "crowd",
    ].some((k) => c[k])
  )
    missing.push("psychicContext");
  for (const id of ids) {
    const pair = await resolvePair(
      a,
      { ...c, target: id, ...c.targetConditions?.[id] },
      author,
    );
    // Зональные приёмы: дальность и видимость проверяются только для центра (отмеченной цели), остальные цели — по площади.
    const inZone = p.zone && p.zone.center !== "self" && (p.zone.center === "point" || id !== c.target);
    const keys = inZone ? [] : p.targetSight
      ? ["lineOfSight"]
      : ["distance", ...(!p.noSight ? ["lineOfSight"] : [])];
    for (const k of keys) if (pair.spatial[k] == null) missing.push(k);
    if (inZone) continue;
    const distance =
      op === "followup" && ["blessed", "walkingPath"].includes(p.id)
        ? (p.id === "blessed" ? 5 : 1) * level.rating
        : rangeFor(a, p, level.rating);
    if (distance > 0 && pair.spatial.distance > distance)
      throw Error(`${pair.target.actor.name}: цель дальше ${distance} м.`);
    if (
      !p.noSight &&
      pair.spatial.lineOfSight === false &&
      c.knownTarget !== true
    )
      throw Error("Цель должна быть видна или известна иным образом.");
    if (
      gameplayMode() === "narrative" &&
      !author.isGM &&
      !actionContext()?.approval
    ) {
      const pub = narrativeRelation(a, pair.target.actor);
      for (const k of keys)
        if (c[k] != null && c[k] !== pub[k]) missing.push(k);
    }
  }
  if (
    (p.requiresWilling ||
      p.id === "beastmaster" ||
      (["compel", "mindMatter"].includes(p.id) && c.variant)) &&
    !author.isGM &&
    !actionContext()?.approval
  )
    missing.push("psychicContext");
  if (op !== "followup" && p.multi === "chain" && ids.length > 1) {
    const first = await actorDocument(ids[0]);
    for (const id of ids.slice(1)) {
      const pair = await resolvePair(first, { target: id }, author);
      if (pair.spatial.distance != null && pair.spatial.distance > 3)
        throw Error("Дополнительные цели «В клочья!» должны быть в пределах 3 м от первой.");
    }
  }
  if (op === "followup" && p.id === "forceShards" && ids.length > 1) {
    const first = await actorDocument(ids[0]);
    for (const id of ids.slice(1)) {
      const pair = await resolvePair(first, { target: id }, author);
      if (pair.spatial.distance == null) missing.push("shardDistance");
      else if (pair.spatial.distance > 2)
        throw Error(
          "Дополнительная цель клинков должна быть в пределах 2 м от первой.",
        );
    }
  }
  if (missing.length)
    throw new MissingContext(
      "Ведущий подтверждает условия психосилы до броска и расхода действий.",
      [...new Set(missing)],
    );
  if (!actionContext())
    throw Error("Действие должно выполняться через общий обработчик.");
  actionContext().psychicPairs = [];
  for (const id of ids)
    actionContext().psychicPairs.push(
      await resolvePair(
        a,
        { ...c, target: id, ...c.targetConditions?.[id] },
        author,
      ),
    );
  if (p.requiresWilling && c.willing !== true)
    throw Error("Нужны согласные цели.");
  if (p.id === "beastmaster" && c.beast !== true)
    throw Error("Подтвердите особенность «Зверь» у целей.");
}
export async function addPsychicSession(
  target,
  cast,
  effects,
  { end = cast.end ?? 1e15, name = cast.name } = {},
) {
  const st = sessions(target);
  st.sessions ??= [];
  const id = `psy:${cast.id}:${target.uuid}`;
  st.sessions = st.sessions.filter((x) => x.id !== id);
  st.sessions.push({
    id,
    featureId: "psychic:" + cast.powerId,
    itemRef: "psychic:" + cast.source,
    name,
    start: worldTime(),
    end,
    effects: effects.map((e) => ({ ...e, psychic: true })),
    pr: cast.pr,
    basePR: cast.basePR,
    psychic: true,
    castId: cast.id,
    sourceActor: cast.source,
  });
  await target.setFlag("koronus", "featureState", st);
  await reconcile(target);
}
export async function endCast(
  a,
  id,
  log = createEventLog(),
  { reason = "завершено", silent = false } = {},
) {
  let st = psychicState(a),
    cast = st.casts.find((x) => x.id === id && x.active !== false);
  if (!cast) return log;
  cast.active = false;
  cast.ended = worldTime();
  cast.reason = reason;
  await saveState(a, st);
  for (const ref of new Set([a.uuid, ...(cast.targets || [])])) {
    const t = await actorDocument(ref);
    if (!t) continue;
    const fs = sessions(t);
    const selected = fs.sessions?.filter((x) => x.castId === id) || [];
    if (
      cast.powerId === "sensoryDeprivation" &&
      cast.variant !== "conceal" &&
      selected.length
    ) {
      const tail = (await log.roll("1d5")).total;
      for (const s of selected) {
        s.castId = null;
        s.end = worldTime() + tail * 6;
      }
      log.lines.push(`Омертвление чувств: остаток ${tail} раундов.`);
    } else fs.sessions = (fs.sessions || []).filter((x) => x.castId !== id);
    await t.setFlag("koronus", "featureState", fs);
    await reconcile(t);
  }
  if (cast.weaponId) {
    const data = record(a);
    data.weapons = data.weapons.filter((w) => w.id !== cast.weaponId);
    await a.setFlag("koronus", "combatData", data);
  }
  if (cast.powerId === "puppetMaster" && !silent) {
    if (reason === "Гибель цели") {
      await a.update({
        "system.wounds.value":
          a.system.wounds.value - (await log.roll("1d5")).total,
        "system.insanity": a.system.insanity + (await log.roll("1d10")).total,
      });
    } else
      await a.update({
        "system.fatigue.value":
          a.system.fatigue.value + (await log.roll("1d5")).total,
      });
  }
  if (cast.powerId === "mentalBond" && reason === "Гибель цели")
    await a.update({
      "system.insanity": a.system.insanity + (await log.roll("1d10")).total,
    });
  log.lines.push(`${cast.name}: ${reason}.`);
  return log;
}
function makeCast(a, p, level, c, event) {
  return {
    id: event,
    powerId: p.id,
    name: p.name,
    source: a.uuid,
    sourceToken: c.source || c.sourceToken || tokenDocument(a)?.uuid || null,
    pr: level.rating,
    basePR: level.rating + (level.penalty || 0),
    mode: level.mode,
    active: true,
    sustained: !!p.sustain && c.sustain !== false,
    start: worldTime(),
    combat: activeCombat()?.id,
    round: activeCombat()?.round,
    turn: activeCombat()?.turn,
    stamp: turnStamp(),
    targets: [],
    targetRefs: [],
    variant: c.variant || "",
    effects: [],
    progress: 0,
  };
}
async function persistCast(a, cast) {
  const st = psychicState(a);
  st.casts = st.casts.filter((x) => x.id !== cast.id);
  st.casts.push(cast);
  await saveState(a, st);
}
const mod = (stat, value, conditions) => ({
  type: "modifier",
  stat,
  value,
  conditions,
});
const against = (uuid, purpose) => ({
  all: [
    { path: "query.targetUuid", eq: uuid },
    ...(purpose ? [{ path: "query.purpose", eq: purpose }] : []),
  ],
});
async function harm(
  a,
  t,
  formula,
  log,
  event,
  {
    ignoreArmor = false,
    ignoreToughness = false,
    penetration = 0,
    damageType = "Ударный",
    defense = "none",
    pair,
    hits = 1,
    half = false,
    traits = [],
    dodgeModifier = 0,
    hitZone,
  } = {},
) {
  return resolvePsychicHits(
    a,
    t,
    {
      id: "psy:" + event,
      name: "Психическое воздействие",
      damage: formula,
      damageType,
      penetration,
      traits,
      propertyParameters: {},
      kind: "ranged",
      weaponClass: "Основное",
      mode: "single",
      trained: true,
      range: 999999,
      ammoMax: 0,
    },
    hits,
    {
      ignoreArmor,
      ignoreToughness,
      defense,
      halfDamage: half,
      sourceToken: pair?.source.token,
      targetToken: pair?.target.token,
      psychic: true,
      dodgeModifier,
      hitZone,
    },
    log,
    event,
  );
}
async function fear(a, rating, log) {
  const r = await featureCheck(
    a,
    { stat: "wp", purpose: "fear", modifier: -10 * (rating - 1) },
    log,
    { label: `${a.name}: страх (${rating})` },
  );
  if (!r.success) {
    const d = (await log.roll("1d100")).total + 10 * r.degrees;
    log.lines.push(
      `Шок ${a.name}: ${d}. Ведущий применяет таблицу шока; ${r.degrees} ступеней провала.`,
    );
  }
  return r;
}
async function scalar(log, f) {
  return /^\d+$/.test(String(f)) ? Number(f) : (await log.roll(f)).total;
}
async function selfPhenomenon(a, row, log, event) {
  const s = row.self;
  if (!s) return;
  if (s.test) {
    const r = await psychicCheck(a, s.test, s.modifier || 0, log, row.name);
    if (r.success) return false;
  }
  const patch = {};
  for (const k of ["insanity", "corruption"])
    if (s[k])
      patch["system." + k] =
        (Number(a.system[k]) || 0) + (await scalar(log, s[k]));
  if (s.wounds)
    patch["system.wounds.value"] =
      a.system.wounds.value - (await scalar(log, s.wounds));
  if (s.toughnessLoss)
    patch["system.characteristics.toughness.base"] = Math.max(
      0,
      a.system.characteristics.toughness.base -
        (await scalar(log, s.toughnessLoss)),
    );
  if (Object.keys(patch).length) await a.update(patch);
  if (s.perilsScar)
    await a.setFlag("koronus", "psychicProfile", {
      ...psychicProfile(a),
      perilsModifier: psychicProfile(a).perilsModifier + s.perilsScar,
    });
  if (s.lock) {
    const st = psychicState(a);
    st.lockedUntil = worldTime() + (await scalar(log, s.lock));
    await saveState(a, st);
  }
  for (const k of ["stunned", "unconscious"])
    if (s[k]) await condition(a, k, await scalar(log, s[k]));
  if (s.prone) await condition(a, "prone");
  if (s.dead) await condition(a, "dead");
  if (s.prison) {
    await condition(a, "unconscious");
    const st = psychicState(a);
    st.prison = true;
    await saveState(a, st);
  }
  if (s.damage) {
    if (s.wardArmor)
      log.lines.push(
        "Если броня защищена оберегами, ведущий учитывает её через корректировку результата.",
      );
    const raw = await scalar(log, s.damage),
      armor =
        s.wardArmor && psychicProfile(a).warpWarded
          ? (await import("../features/model.mjs")).effectiveArmor(
              a,
              "body",
              record(a).armor.body.rating,
            )
          : 0,
      loss = Math.max(0, raw - effectiveStat(a, "t").bonus - armor);
    await a.update({ "system.wounds.value": a.system.wounds.value - loss });
    log.lines.push(`${row.name}: урон ${raw}, потеря ран ${loss}.`);
  }
  if (s.fear)
    await addPsychicSession(
      a,
      {
        id: event,
        powerId: "phenomenon",
        source: a.uuid,
        name: row.name,
        end: worldTime() + 6,
      },
      [{ type: "fear", value: s.fear }],
    );
  if (s.fearCheck) await fear(a, s.fearCheck, log);
}
async function affectedArea(a, radius) {
  if (gameplayMode() !== "tactical") return null;
  const source = tokenDocument(a);
  if (!source?.parent) return null;
  const result = [];
  for (const t of source.parent.tokens || []) {
    if (!t.actor?.system?.characteristics) continue;
    const pair = await resolvePair(
      a,
      { sourceToken: source.uuid, target: t.uuid },
      { isGM: true },
    );
    if (pair.spatial.distance <= radius) result.push(pair);
  }
  return result;
}
async function areaPhenomenon(a, row, pairs, log, event) {
  for (const pair of pairs) {
    const t = pair.target.actor;
    if (row.excludeSelf && t.uuid === a.uuid) continue;
    const temp = {
      id: event,
      powerId: "phenomenon",
      source: a.uuid,
      name: row.name,
      end: worldTime() + 6,
    };
    switch (row.area) {
      case "noRun":
        await addPsychicSession(t, temp, [{ type: "noRun" }]);
        break;
      case "fall":
      case "bloodRain":
        if (
          !(
            await psychicCheck(
              t,
              row.area === "fall" ? "ag" : "s",
              row.area === "fall" ? 10 : 0,
              log,
              row.name,
            )
          ).success
        )
          await condition(t, "prone");
        break;
      case "fear1":
      case "fear3":
        await fear(t, row.area === "fear1" ? 1 : 3, log);
        break;
      case "deaf":
        if (!(await psychicCheck(t, "t", 0, log, row.name)).success)
          await addPsychicSession(
            t,
            { ...temp, end: worldTime() + row.rolledRounds * 6 },
            [{ type: "condition", status: "deaf" }],
          );
        break;
      case "stun":
        if (!(await psychicCheck(t, "wp", 10, log, row.name)).success)
          await condition(t, "stunned", 1);
        break;
      case "corruption5":
      case "corruption10":
      case "frenzy": {
        if (row.area === "frenzy")
          await addPsychicSession(t, temp, [
            { type: "frenzy" },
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
          ]);
        if (
          !(
            await psychicCheck(
              t,
              "wp",
              row.area === "corruption10" ? -20 : -10,
              log,
              row.name,
            )
          ).success
        )
          await t.update({
            "system.corruption":
              t.system.corruption +
              (await log.roll(row.area === "corruption10" ? "1d10" : "1d5"))
                .total,
          });
        break;
      }
      case "cataclysm":
        await harm(a, t, "1d10", log, event + ":" + t.id, {
          pair,
          damageType: "Энергетический",
        });
        break;
      case "reality":
        await harm(a, t, "2d10", log, event + ":" + t.id, {
          pair,
          damageType: "Режущий",
          half: !!t.getFlag("koronus", "psychicProfile")?.warpWarded,
        });
        break;
      case "machines": {
        const wards = t.getFlag("koronus", "psychicProfile")?.warpWarded;
        if (wards == null) {
          log.lines.push(
            `${t.name}: защита оберегами неизвестна. ГМ определяет осечки и отказ устройств через общий режим управления.`,
          );
          break;
        }
        if (wards) break;
        const data = record(t);
        for (const w of data.weapons)
          if (w.carried && w.kind === "ranged") w.jammed = true;
        for (const g of data.gear || []) if (g.active) g.active = false;
        await t.setFlag("koronus", "combatData", data);
        if (
          data.cyber.some((x) => x.installed) &&
          !(await psychicCheck(t, "t", 10, log, "Презрение машин")).success
        )
          await harm(a, t, "1d5", log, event + ":" + t.id, { pair });
        log.lines.push(
          `${t.name}: осечки и выключение активных устройств применены; защищённые исключения определяет ГМ.`,
        );
        break;
      }
      case "possession": {
        const r = await psychicCheck(
            t,
            "wp",
            0,
            log,
            `${t.name}: сопротивление одержимости`,
          ),
          d = await log.roll("1d100"),
          op = test(d.total, 50);
        log.lines.push(
          `Одержимость: ${d.total}/50; ${op.success && (!r.success || op.degrees > r.degrees) ? "разум захвачен; управление передаётся ведущему" : "цель сопротивляется"}.`,
        );
        break;
      }
    }
  }
}
async function applyPhenomenon(a, entry, log, event, c = {}) {
  const row = clone(entry);
  log.lines.push(`${row.name}: ${row.description}`);
  if (row.radius) {
    row.rolledRadius = await scalar(log, row.radius);
    log.lines.push(`Радиус: ${row.rolledRadius} м.`);
  }
  if (row.rounds) {
    row.rolledRounds = await scalar(log, row.rounds);
    log.lines.push(`Продолжительность: ${row.rolledRounds} раундов.`);
  }
  if (row.height)
    log.lines.push(
      `Высота подъёма: ${await scalar(log, row.height)} м. Ведущий разрешает падение с учётом препятствий.`,
    );
  const selfApplied = await selfPhenomenon(a, row, log, event);
  if (row.anomaly) {
    await addPsychicSession(
      a,
      {
        id: event,
        powerId: "phenomenon",
        source: a.uuid,
        name: row.name,
        end:
          worldTime() +
          (gameplayMode() === "narrative" ? 60 : row.rolledRounds * 6),
      },
      [{ type: "condition", status: "unconscious" }, { type: "absent" }],
    );
  }
  if (row.daemon)
    log.lines.push(
      `Появление демона: ${(await log.roll("1d100")).total <= 50 ? "да, ведущий выбирает существо" : "нет"}.`,
    );
  if (row.lost && selfApplied !== false)
    log.lines.push(
      "При провале: возвращение через " +
        (await scalar(log, "1d10")) +
        " недель; место и события определяет ГМ.",
    );
  if (row.area) {
    const targets =
      row.rolledRadius != null ? await affectedArea(a, row.rolledRadius) : null;
    if (targets) await areaPhenomenon(a, row, targets, log, event);
    else {
      const st = psychicState(a);
      st.pending ??= [];
      st.pending.push({ id: event, kind: "area", row, created: worldTime() });
      await saveState(a, st);
      log.lines.push(
        "Список затронутых существ подтверждает ведущий: вкладка «Психосилы» → «Последствия». Бросок уже сохранён.",
      );
    }
  }
  if (row.area === "bloodRain")
    log.lines.push(
      "Ведущий отмечает область: каждое сотворение внутри вызывает прорыв. Укажите это условие в окне применения силы.",
    );
  return { mirror: !!row.mirror };
}
/** «Сила войны!»: число дружественных орков рядом. Токены считаются в тактическом режиме,
 * если игрок не указал число вручную (например, без карты). */
export async function prepareWaaagh(a, c = {}) {
  if (psychicProfile(a).nature !== "waaagh") return c;
  if (c.waaaghOrks != null && c.waaaghOrks !== "") return c;
  c.waaaghOrks = 0;
  c.waaaghOthers = 0;
  const radius = 10 + (c.lotsaPower ? 5 + effectiveStat(a, "t").bonus : 0);
  const pairs = await affectedArea(a, radius).catch(() => null);
  if (!pairs) return c;
  const own = tokenDocument(a)?.disposition;
  for (const pair of pairs) {
    const t = pair.target.actor;
    if (!t || t.uuid === a.uuid) continue;
    if (own != null && pair.target.token?.disposition != null && pair.target.token.disposition !== own) continue;
    if (isOrk(t)) c.waaaghOrks++;
    else if (pair.spatial.distance <= 5 && hasTalentNamed(a, "Больше силы!")) c.waaaghOthers++;
  }
  c.waaaghAuto = true;
  return c;
}
const hasTalentNamed = (a, name) => hasTalent(a, name);
const sceneStamp = () =>
  activeCombat()?.started ? `combat:${activeCombat().id}` : `scene:${globalThis.game?.scenes?.viewed?.id || "none"}`;
function carriesLightningRod(a) {
  return (record(a).weapons || []).some(
    (w) => w.carried !== false && /громоотвод/i.test(String(w.name || "")),
  );
}
/** Дополнительные последствия строк таблиц «Война!», которых нет у таблиц Варпа. */
async function waaaghExtras(a, row, level, log) {
  if (row.fatiguePlusPR) {
    const n = (await scalar(log, row.fatiguePlusPR)) + level.rating;
    await a.update({ "system.fatigue.value": (Number(a.system.fatigue?.value) || 0) + n });
    log.lines.push(`Усталость +${n}.`);
  }
  if (row.morkCunning) {
    const n = Math.max(0, (await scalar(log, "1d10")) - effectiveStat(a, "int").bonus);
    await a.update({ "system.insanity": (Number(a.system.insanity) || 0) + n });
    log.lines.push(`Безумие +${n}. 24 часа можно перебрасывать проваленные тесты Интеллекта (отмечает ведущий).`);
  }
  if (row.squigs) log.lines.push(`Сквигов: ${await scalar(log, row.squigs)}.`);
}
async function applyWaaaghRow(a, row, level, log, event, c) {
  const out = await applyPhenomenon(a, row, log, event, c);
  await waaaghExtras(a, row, level, log);
  if (row.forget) {
    const st = psychicState(a);
    st.cooldowns ??= {};
    if (c.powerId) st.cooldowns[c.powerId] = worldTime() + row.forget;
    await saveState(a, st);
  }
  return { ...out, delayed: !!row.rounds && row.name === "Какого?!", reroute: !!row.reroute };
}
/** Чудила: дубль — «Странности», их строка 76–100 — «Головотряски». +5 за каждый ПР выше 3. */
async function rollWaaaghPhenomena(a, p, level, focus, log, event, c = {}) {
  const forced = level.rating >= 9 && !c.fromSurge;
  if (!shouldPhenomena(p, level, focus?.rolled) && !forced) return {};
  const cfg = psychicProfile(a),
    bonus = 5 * Math.max(0, level.rating - 3);
  if (forced && !shouldPhenomena(p, level, focus?.rolled))
    log.lines.push("ПР 9+: любой приём, кроме «Выплеска силы», вызывает «Странности».");
  const die = await log.roll("1d100"),
    vessel = (psychicState(a).vesselUntil || 0) > worldTime() ? 10 : 0,
    value = die.total + bonus + vessel;
  log.lines.push(`Странности: ${die.total} + ${bonus + vessel} = ${value}.`);
  const row = waaaghTableResult(WEIRD, value);
  if (!row.perils) return applyWaaaghRow(a, row, level, log, event + ":weird", { ...c, powerId: p.id });
  return rollPerils(a, Number(cfg.perilsModifier) + bonus, log, event, {
    count: 1,
    context: { ...c, powerId: p.id },
    table: "headbang",
    level,
  });
}
export async function rollPhenomena(a, p, level, focus, log, event, c = {}) {
  if (psychicProfile(a).nature === "waaagh")
    return rollWaaaghPhenomena(a, p, level, focus, log, event, c);
  // «Дурной глаз» навигатора (адепт/мастер): псайкер в 5 м от проклятого — феномены, у мастера вместо них варп-прорыв.
  const curse = focus?.rolled != null ? (await import("../navigator/runtime.mjs")).curseNearby(a) : 0;
  const ordinary = curse >= 3 ? false : shouldPhenomena(p, level, focus?.rolled) || curse === 2;
  if (curse === 2) log.lines.push("Дурной глаз: рядом проклятый — психические феномены неизбежны.");
  if (curse >= 3) log.lines.push("Дурной глаз (мастер): рядом проклятый — вместо феноменов варп-прорыв.");
  if (!ordinary && !c.bloodRain && curse < 3) return {};
  const cfg = psychicProfile(a),
    extra =
      (p.id === "astralTelepathy"
        ? (c.wards ? -10 : 0) + (level.mode === "push" && c.choir > 0 ? 20 : 0)
        : 0) + (accursedPush(a, level) ? 10 : 0);
  let count = (c.bloodRain ? 1 : 0) + (curse >= 3 ? 1 : 0),
    prior = {};
  if (ordinary) {
    const opt = phenomenaTalents(a, PHENOMENA),
      mod = level.risk + extra,
      values = [];
    for (let i = 0; i < (opt.favoured ? 2 : 1); i++) {
      const die = await log.roll("1d100");
      values.push(die.total + mod);
      log.lines.push(
        `Феномены${opt.favoured ? ` (бросок ${i + 1})` : ""}: ${die.total} ${mod >= 0 ? "+" : ""}${mod} = ${die.total + mod}.`,
      );
    }
    if (level.conduit) log.lines.push("Канал Варпа: +1 к ПР, −10 к броску феноменов.");
    if (accursedPush(a, level)) {
      const save = await psychicCheck(a, "wp", 10 - 5 * (Number(level.rating) || 0), log, "Проклятый: перенаправить эффект");
      log.lines.push(save.success ? `Проклятый: эффект феномена или прорыва поражает выбранную цель в пределах ${5 * (Number(level.rating) || 0)} м (центр области — эта цель; применяет ведущий).` : "Проклятый: перенаправить не удалось — эффект по общим правилам.");
    }
    if (opt.sanctionMissing != null)
      log.lines.push(`Ритуал санкционирования: укажите в специализации таланта название феномена из таблицы (сейчас: «${opt.sanctionMissing || "не указано"}»).`);
    const pick = phenomenonChoices(values, opt, PHENOMENA, tableResult);
    if (pick.choice) {
      const st = psychicState(a);
      st.pending ??= [];
      st.pending.push({
        id: event + ":phenomenon",
        kind: "phenomenon",
        candidates: pick.candidates,
        labels: pick.labels,
        remainingPerils: count,
        perilsMod: Number(cfg.perilsModifier) + extra,
        prior,
        context: c,
        created: worldTime(),
      });
      await saveState(a, st);
      log.lines.push(
        `Выбор феномена (${[opt.favoured && "Благосклонность Варпа", opt.sanction && "Ритуал санкционирования", opt.affinity && "Родство с Варпом"].filter(Boolean).join(", ")}): варианты — ${pick.candidates.map((v) => pick.labels[v]).join("; ")}. Подтвердите во вкладке «Психосилы» → «Последствия».`,
      );
      return { pending: true, pendingId: event + ":phenomenon" };
    }
    const row = tableResult(PHENOMENA, values[0]);
    if (row.perils) count++;
    else prior = await applyPhenomenon(a, row, log, event + ":phenomenon", c);
  }
  if (c.bloodRain)
    log.lines.push(
      "Кровавый дождь: дополнительный прорыв Варпа независимо от обычного риска.",
    );
  return rollPerils(a, Number(cfg.perilsModifier) + extra, log, event, {
    count,
    prior,
    context: c,
  });
}
async function applyHeadbang(a, row, level, log, event, c = {}) {
  const out = await applyWaaaghRow(a, row, level, log, event, c);
  if (row.name === "Вместилище войны!") {
    const st = psychicState(a);
    st.vesselUntil = worldTime() + (row.rolledRounds || 1) * 6;
    await saveState(a, st);
  }
  if (row.reroute) {
    const d = await log.roll("1d100"),
      surge = waaaghTableResult(SURGE, d.total);
    log.lines.push(`Что я тут делаю? Таблица 1-8: ${d.total} — ${surge.name}. Вместо выбранного приёма ведущий применяет этот результат; цель при необходимости случайна.`);
  }
  return out;
}
async function rollPerils(
  a,
  perilsMod,
  log,
  event,
  { count = 1, prior = {}, context = {}, table = "warp", level = { rating: 0 } } = {},
) {
  if (!count) return prior;
  if (table === "headbang") {
    for (let i = 0; i < count; i++) {
      let extra = 0;
      if (context.lightningRod && carriesLightningRod(a)) {
        const st = psychicState(a);
        if (st.lightningRod === sceneStamp())
          log.lines.push("Медный громоотвод уже использован в этой сцене.");
        else {
          st.lightningRod = sceneStamp();
          await saveState(a, st);
          const rod = await psychicCheck(a, "wp", -30, log, "Медный громоотвод");
          if (rod.success) {
            const next = psychicState(a);
            next.pending ??= [];
            next.pending.push({
              id: event + ":rod:" + i,
              kind: "perils",
              table: "headbang",
              candidates: HEADBANG.map((r) => r.min),
              labels: Object.fromEntries(HEADBANG.map((r) => [r.min, r.name])),
              remainingPerils: count - 1 - i,
              perilsMod,
              prior,
              context,
              level,
              created: worldTime(),
            });
            await saveState(a, next);
            log.lines.push("Громоотвод: чудила выбирает любой результат «Головотрясок»; ведущий подтверждает его во вкладке «Психосилы» → «Последствия». Основной эффект ожидает выбора.");
            return { pending: true, pendingId: event + ":rod:" + i };
          }
          extra = 10;
          log.lines.push("Громоотвод не помог: к броску «Головотрясок» +10.");
        }
      }
      const d = await log.roll("1d100");
      log.lines.push(`Головотряски: ${d.total} + ${perilsMod + extra}.`);
      const options = waaaghChoices(a, HEADBANG, d.total + perilsMod + extra, { zog: hasTalent(a, "Мелюзга") });
      if (options.choice) {
        const next = psychicState(a);
        next.pending ??= [];
        next.pending.push({ id: event + ":headbang-choice:" + i, kind: "perils", table: "headbang", candidates: options.candidates, labels: options.labels,
          remainingPerils: count - 1 - i, perilsMod, prior, context, level, created: worldTime() });
        await saveState(a, next);
        log.lines.push(`Головотряски: доступен выбор (${[warpheadReach(a) && "Варпоголовый", options.candidates.includes(ZOG) && "Зог!"].filter(Boolean).join(", ")}). Подтвердите во вкладке «Психосилы» → «Последствия».`);
        return { pending: true, pendingId: event + ":headbang-choice:" + i };
      }
      const out = await applyHeadbang(a, waaaghTableResult(HEADBANG, d.total + perilsMod + extra), level, log, event + ":headbang:" + i, context);
      prior = { ...prior, ...out, mirror: !!(prior.mirror || out.mirror) };
    }
    return prior;
  }
  for (let i = 0; i < count; i++) await unhallowedPerils(a, log);
  if (psychicProfile(a).soulBound) {
    const dice = [];
    for (let i = 0; i < 3; i++) dice.push((await log.roll("1d10")).total % 10);
    const candidates = [
      ...new Set(
        dice.flatMap((x, i) =>
          dice
            .filter((_, j) => j !== i)
            .map((y) => (10 * x + y || 100) + perilsMod),
        ),
      ),
    ].sort((a, b) => a - b);
    const st = psychicState(a);
    st.pending ??= [];
    st.pending.push({
      id: event,
      kind: "perils",
      candidates,
      dice,
      created: worldTime(),
      remainingPerils: count - 1,
      perilsMod,
      prior,
      context,
    });
    await saveState(a, st);
    log.lines.push(
      `Связывание душ: кости ${dice.join(", ")}; выберите два разряда и отбросьте третью кость в «Последствиях». Возможные результаты: ${candidates.join(", ")}. Основной эффект ожидает выбора.`,
    );
    return { pending: true, pendingId: event };
  }
  for (let i = 0; i < count; i++) {
    const d = await log.roll("1d100");
    log.lines.push(`Прорыв Варпа: ${d.total} + ${perilsMod}.`);
    const out = await applyPhenomenon(
      a,
      tableResult(PERILS, d.total + perilsMod),
      log,
      event + ":perils:" + i,
      context,
    );
    prior = { ...prior, ...out, mirror: !!(prior.mirror || out.mirror) };
  }
  return prior;
}
async function finishPower(a, p, level, c, r, log, event, phen = {}) {
  if (!r.success) {
    if (p.id === "mindProbe" && r.degrees)
      await a.update({
        "system.fatigue.value": a.system.fatigue.value + r.degrees,
      });
    log.lines.push("Психосила не сотворена.");
    return;
  }
  if (phen.delayed)
    log.lines.push("Какого?!: результат ниже наступает в конце указанной задержки — ведущий применяет его в тот момент.");
  let pairs = actionContext()?.psychicPairs || [];
  if (phen.mirror) {
    if (
      [
        "shield",
        "telekineticWeapon",
        "inspire",
        "blessed",
        "walkingPath",
        "harmWay",
        "foreshadow",
        "diviningFuture",
        "delude",
      ].includes(p.id)
    ) {
      await harm(a, a, "1d10+5", log, event, {
        ignoreArmor: true,
        damageType: "Энергетический",
      });
      return;
    }
    pairs = [
      {
        source: { actor: a, token: tokenDocument(a) },
        target: { actor: a, token: tokenDocument(a) },
        spatial: { distance: 0, lineOfSight: true },
      },
    ];
    log.lines.push("Психическое зеркало: цель заменена на самого псайкера.");
  }
  const cast = makeCast(a, p, level, c, event),
    pr = level.rating;
  cast.degrees = r.degrees;
  cast.targetRefs = pairs.map((x) => ({
    actor: x.target.actor.uuid,
    ref: x.target.token?.uuid || x.target.actor.uuid,
  }));
  cast.targets = pairs.map((x) => x.target.actor.uuid);
  if (!pairs.length) cast.targets = [a.uuid];
  const accepted = [];
  for (const pair of pairs) {
    const t = pair.target.actor;
    if (t !== a && isUntouchable(t)) {
      log.lines.push(`${t.name}: неприкасаемый — психическая сила не действует на него напрямую.`);
      continue;
    }
    let opposing = p.test.startsWith("opposed:")
      ? p.test.split(":")[1]
      : p.id === "thoughtSending" && c.willing === false
        ? "wp"
        : p.id === "mindMatter" && c.variant === "push"
          ? "s"
          : null;
    if (opposing) {
      let attackerResult = r;
      if (p.test === "none")
        attackerResult = await psychicCheck(
          a,
          "wp",
          c.languageMismatch ? -20 : 0,
          log,
          "Передача мыслей: сопротивляющийся адресат",
        );
      const modifier =
        (p.id === "compel" && c.dangerous ? 20 : 0) +
        (p.id === "puppetMaster" ? (psychicProfile(t).soulBound ? 20 : 0) : 0);
      const res = await psychicCheck(
        t,
        opposing,
        modifier,
        log,
        `${t.name}: сопротивление`,
        {
          target: a,
          powerId: p.id,
          opposed: true,
          extraDegrees:
            effectiveStat(t, "wp").adjustment.bonusMultiplier > 1
              ? effectiveStat(t, "wp").adjustment.bonusMultiplier
              : 0,
        },
      );
      const win =
        attackerResult.success &&
        (!res.success || attackerResult.degrees > res.degrees);
      log.lines.push(
        `${t.name}: ${win ? "психосила преодолела сопротивление" : "сопротивление успешно"}.`,
      );
      if (!win) { await mindtrapPunish(t, a, log); continue; }
    }
    accepted.push(pair);
  }
  if (pairs.length && !accepted.length) {
    if (p.id === "reprogram") {
      const st = psychicState(a);
      st.cooldowns ??= {};
      st.cooldowns[p.id] = worldTime() + (await log.roll("1d5")).total * 3600;
      await saveState(a, st);
      await a.update({ "system.fatigue.value": a.system.fatigue.value + 1 });
    }
    return;
  }
  cast.targets = accepted.length
    ? accepted.map((x) => x.target.actor.uuid)
    : [a.uuid];
  cast.targetRefs = accepted.map((x) => ({
    actor: x.target.actor.uuid,
    ref: x.target.token?.uuid || x.target.actor.uuid,
  }));
  const temporary = ["harmWay", "foreshadow"].includes(p.id);
  if (temporary) {
    cast.end = activeCombat()?.started ? null : worldTime() + 12;
    cast.endNextTurn = true;
    cast.endRound = (activeCombat()?.round || 0) + 1;
  }
  if (p.id === "dominate") cast.end = worldTime() + pr * 6;
  if (p.sustain && c.sustain === false && !cast.end) cast.end = worldTime() + 6;
  if (p.id === "mindProbe") cast.end = worldTime() + 30;
  if (p.id === "reprogram") {
    cast.readyAt = worldTime() + (await log.roll("2d5")).total * 6;
    cast.sustained = true;
    cast.deferredDegrees = r.degrees;
    cast.end = null;
    log.lines.push(
      "Перестройка разума продолжается до окончания процедуры; изменения вступают в силу после неё.",
    );
  }
  if (p.id === "mentalBond") {
    for (const prev of activeCasts(a).filter((x) => x.powerId === p.id))
      await endCast(a, prev.id, log, { reason: "Новая ментальная связь" });
    cast.sustained = false;
  }
  let persist = p.sustain || temporary || p.id === "mentalBond",
    own = [];
  switch (p.id) {
    case "mindsEye":
      own = [{ type: "telepathyRange", value: 10 }];
      break;
    case "shield":
      own = [{ type: "armorAdd", value: pr, warpProtection: true }];
      break;
    case "blessed":
    case "walkingPath":
    case "harmWay": {
      const attack =
          p.id === "blessed"
            ? 5 * pr
            : p.id === "walkingPath"
              ? 10
              : Math.min(20, 5 * pr),
        def = p.id === "walkingPath" ? 20 : attack;
      own = [
        mod("ws", attack),
        mod("bs", attack),
        {
          type: "opposedPenalty",
          value: -def,
          conditions: { path: "query.stat", eq: "bs" },
        },
      ];
      break;
    }
    case "foreshadow":
      own = [
        {
          type: "modifier",
          skill: "*",
          value: 5 * pr,
          uses: 1,
          conditions: {
            all: [
              { path: "query.skill", not: false },
              { path: "query.usePsychicBonus", eq: true },
            ],
          },
        },
      ];
      cast.uses = 1;
      break;
    case "forceShards":
      cast.shards = pr;
      cast.readyAfter = turnStamp();
      own = [
        {
          type: "opposedPenalty",
          value: -10,
          conditions: { path: "query.stat", in: ["ws", "bs"] },
        },
      ];
      break;
    case "telekineticWeapon": {
      const { newWeapon } = await import("../character/scripts/combat.mjs");
      const data = record(a),
        w = newWeapon("psy-" + event, "melee");
      Object.assign(w, {
        id: "psy-" + event,
        name: p.name,
        damage: `1d10+${3 * pr}`,
        penetration: pr,
        damageType: "Режущий",
        traits: ["balanced"],
        warp: true,
        natural: false,
        carried: true,
        equipped: true,
        hands: 1,
        psychicCast: event,
        psychicWeapon: true,
        trained: true,
      });
      data.weapons.push(w);
      await a.setFlag("koronus", "combatData", data);
      cast.weaponId = w.id;
      log.lines.push(
        "Клинок добавлен к оружию во вкладке «Снаряжение»; атака и парирование выполняются обычными кнопками.",
      );
      break;
    }
    case "puppetMaster":
      own = [{ type: "condition", status: "helpless" }];
      break;
    case "diviningFuture":
      if (r.degrees >= 6) {
        own = [
          {
            type: "modifier",
            skill: "*",
            value: 10,
            conditions: { path: "query.usePsychicBonus", eq: true },
          },
        ];
        cast.uses = pr;
        cast.end = worldTime() + 30 * 86400;
        cast.sustained = false;
        persist = true;
        log.lines.push(
          `Совет: ${pr} тестов с +10 в течение месяца, только по заданному вопросу.`,
        );
      }
      break;
  }
  if (isNavisPower(p.id)) {
    const res = await applyNavis({ a, p, pr, r, accepted, log, event, c, cast, harm, addPsychicSession });
    own.push(...(res.own || []));
    if (res.persist) persist = true;
  }
  if (p.waaagh && p.handling === "automatic" && !accepted.length)
    log.lines.push(`${p.name}: цель не выбрана — ведущий назначает цель и применяет эффект по описанию.`);
  for (const [index, pair] of accepted.entries()) {
    const t = pair.target.actor;
    let effects = [];
    switch (p.id) {
      case "waaaghZzap": {
        if (index > r.degrees) {
          log.lines.push(`${t.name}: ступеней успеха не хватает для дополнительной цели.`);
          break;
        }
        await harm(a, t, `1d10+${pr}`, log, event + ":" + t.uuid, {
          pair,
          defense: c.defense || "none",
          damageType: "Энергетический",
          traits: ["shocking"],
          half: index > 0,
        });
        break;
      }
      case "waaaghZap": {
        const near = pair.spatial?.distance != null && pair.spatial.distance <= (rangeFor(a, p, pr) || 0) / 2;
        const pen = (4 + 2 * r.degrees) * (near ? 2 : 1);
        if (near) log.lines.push("Цель не дальше половины дальности: ББ удвоена.");
        await harm(a, t, `1d5+${pr}`, log, event + ":" + t.uuid, {
          pair,
          defense: c.defense || "none",
          damageType: "Энергетический",
          penetration: pen,
        });
        break;
      }
      case "waaaghHeadbutt": {
        const degrees = Math.max(1, r.degrees);
        await condition(t, "stunned", 1 + r.degrees);
        log.lines.push(`${t.name}: оглушение на ${1 + r.degrees} раунд(а).`);
        if ((Number(t.system?.psy?.rating) || 0) > 0)
          await harm(a, t, `${degrees}d5`, log, event + ":" + t.uuid, {
            pair,
            ignoreArmor: true,
            damageType: "Энергетический",
          });
        if (r.degrees >= 3)
          log.lines.push("3+ ступени успеха: каждый орк в 10 м, видевший поединок, может совершить натиск свободным действием.");
        break;
      }
      case "waaaghSquiggify": {
        const degrees = Math.max(1, r.degrees),
          total = await scalar(log, `${degrees}d5`);
        await harm(a, t, String(total), log, event + ":" + t.uuid, {
          pair,
          ignoreArmor: true,
          ignoreToughness: true,
          damageType: "Режущий",
        });
        const tb = effectiveStat(t, "t").bonus;
        log.lines.push(
          total > tb
            ? `${t.name}: урон ${total} больше БВ ${tb} — цель превращается в разъярённого сквига, если она не демон и не машина. Персонаж может сжечь очко судьбы, чтобы этого избежать. Превращение оформляет ведущий.`
            : `${t.name}: урон ${total} не превышает БВ ${tb}, превращения нет.`,
        );
        break;
      }
      case "stormForce": {
        const attack = await psychicCheck(
          a,
          "wp",
          0,
          log,
          `${p.name}: ${t.name}`,
        );
        cast.hitRounds ??= {};
        cast.hitRounds[t.uuid] = roundStamp();
        if (attack.success)
          await harm(a, t, `2d10+${3 * pr}`, log, event + ":" + t.uuid, {
            pair,
            defense: c.defense || "none",
          });
        break;
      }
      case "psychicScream": {
        const hits = await harm(a, t, `1d10+${pr}`, log, event, {
          ignoreArmor: true,
          pair,
        });
        if (hits.some((x) => !x.blocked && !x.dodged)) {
          const save = await psychicCheck(
            t,
            "t",
            -5 * pr,
            log,
            "Психический вопль: сопротивление",
          );
          if (!save.success) await condition(t, "stunned", 1 + save.degrees);
        }
        break;
      }
      case "forceBolt": {
        const hits = await harm(a, t, `1d10+${2 + 2 * pr}`, log, event, {
          defense: c.defense || "none",
          pair,
        });
        if (r.degrees >= 3 && hits.some((x) => !x.blocked && !x.dodged)) {
          await condition(t, "prone");
          log.lines.push(
            `Отбросить ${t.name} на ${(await log.roll("1d5")).total} м: конечное место задаёт ведущий.`,
          );
        }
        break;
      }
      case "crush":
        if (c.variant === "grapple") {
          await condition(t, "restrained");
          log.lines.push(
            `Захват телекинезом: БС заменяется БСВ ${effectiveStat(a, "wp").bonus}; дальнейшие действия захвата определяет ГМ.`,
          );
        } else await harm(a, t, `1d10+${2 * pr}`, log, event, { pair });
        break;
      case "inspire":
        await removeCondition(t, "pinned");
        effects = [mod("wp", 10, { path: "query.purpose", eq: "fear" })];
        break;
      case "terrify":
        await fear(t, 1 + Math.floor(pr / 3), log);
        effects = [
          {
            type: "psychicFear",
            value: 1 + Math.floor(pr / 3),
            sourceActor: a.uuid,
          },
        ];
        break;
      case "delude":
        own.push(mod("fel", 30, against(t.uuid)));
        break;
      case "auraReading":
        if (r.degrees >= 1) own.push(mod("fel", 10, against(t.uuid)));
        break;
      case "dominate":
        effects = [
          {
            type: "modifier",
            skill: "*",
            value: -10,
            conditions: {
              path: "query.purpose",
              eq: "psychicOpposed",
              not: true,
            },
          },
          { type: "controlled", sourceActor: a.uuid },
        ];
        break;
      case "puppetMaster":
        effects = ["int", "wp", "fel"].map((stat) => ({
          type: "attributeSet",
          stat,
          value: effectiveStat(a, stat).value,
        }));
        effects.push({ type: "controlled", sourceActor: a.uuid });
        log.lines.push(
          "Умения обоих участников доступны через их листы; тест чужого умения −10, источник выбирает ведущий.",
        );
        break;
      case "sensoryDeprivation":
        effects =
          c.variant === "conceal"
            ? [
                {
                  type: "concealPsyker",
                  sourceActor: a.uuid,
                  sense: c.sense || "sight",
                },
              ]
            : [
                { type: "condition", status: "blind" },
                { type: "condition", status: "deaf" },
                { type: "condition", status: "numb" },
              ];
        break;
      case "beastmaster":
        effects = [{ type: "controlledAnimal", sourceActor: a.uuid }];
        break;
      case "reprogram":
        break;
      case "mindMatter":
        if (c.variant === "push") {
          await condition(t, "prone");
          log.lines.push(
            `Отбросить цель на ${pr} м; положение определяет ведущий.`,
          );
        } else if (c.variant === "throw") {
          const bs = await psychicCheck(
            a,
            "bs",
            Number(c.modifier) || 0,
            log,
            "Бросок предмета",
            { target: t },
          );
          if (bs.success)
            await harm(
              a,
              t,
              `1d10+${Math.floor(Number(c.mass) / 5)}`,
              log,
              event,
              { pair, defense: c.defense || "none" },
            );
        }
        break;
    }
    if (effects.length) await addPsychicSession(t, cast, effects);
    if (p.animation !== "cast")
      animate(
        "psy:" + p.animation,
        pair.source.token,
        pair.target.token,
        event,
      );
  }
  if (p.id === "mindMatter" || p.id === "precision")
    log.lines.push(
      `Дальность ${rangeFor(a, p, pr)} м; ${p.id === "mindMatter" ? `масса ${10 * pr} кг для подъёма, ${5 * pr} кг для броска, скорость ${5 * pr} м` : `тесты СВ, бонус Силы ${pr}`}. Траекторию и действия с предметом разрешает ведущий.`,
    );
  if (own.length) await addPsychicSession(a, cast, own);
  if (persist) {
    await persistCast(a, cast);
    await reconcilePsychic(a, log);
  }
  if (p.communication) {
    const quality = ["mentalBond", "mindLink"].includes(p.id)
      ? Math.ceil(level.raw / 2)
      : level.raw;
    log.lines.push(
      `Качество связи: ${quality <= 2 ? "слова" : quality <= 4 ? "слова и размытые чёрно-белые образы" : quality <= 6 ? "чёткие цветные образы и ощущения" : "полная передача ощущений; контролируйте громкость мысли"}.`,
    );
  }
  if (p.id === "astralTelepathy") {
    const band = Math.max(
        0,
        Math.min(ASTROPATHY.length - 1, Math.trunc(Number(c.astralBand) || 0)),
      ),
      row = ASTROPATHY[band],
      formula = row[3].match(/\d+d\d+/)?.[0];
    log.lines.push(
      `Время доставки: ${formula ? row[3].replace(formula, String(await scalar(log, formula))) : row[3]}. Получатель проверяет Психическое чутьё; текст сообщения передаёт ведущий.`,
    );
  }
  if (p.handling !== "automatic")
    log.lines.push(
      `Ведущему: ${p.description} Результат: ${r.degrees} ступеней, итоговый ПР ${pr}. Сведения и изменения обстановки определяет ведущий.`,
    );
  log.lines.push(`${p.name}: ${persist ? "эффект сохранён" : "применено"}.`);
  if(p.cooldownSeconds&&r.success){const st=psychicState(a);st.cooldowns??={};st.cooldowns[p.id]=worldTime()+p.cooldownSeconds;await saveState(a,st);log.lines.push(`Повторное применение возможно через ${Math.round(p.cooldownSeconds/3600)} ч.`);}
  animate(
    "psy:" + (p.animation || "cast"),
    tokenDocument(a),
    tokenDocument(a),
    event + ":cast",
  );
}
export async function psychicAction(a, c, event, author) {
  const log = createEventLog(),
    op = c.operation || "cast";
  if (op === "profile") {
    if (!author.isGM) throw Error("Профиль псайкера изменяет ведущий.");
    const old = psychicProfile(a),
      v = c.profile || {};
    await a.setFlag("koronus", "psychicProfile", {
      ...old,
      nature: v.nature === "unbound" ? "unbound" : "bound",
      soulBound: !!v.soulBound,
      disciplines: (v.disciplines || []).filter((x) => Object.hasOwn(DISCIPLINES,x)),
      theosophyMastery:!!v.theosophyMastery,
      ratingBonus: Math.trunc(Number(v.ratingBonus) || 0),
      focusModifier: Math.trunc(Number(v.focusModifier) || 0),
      phenomenaModifier: Math.trunc(Number(v.phenomenaModifier) || 0),
      perilsModifier: Math.trunc(Number(v.perilsModifier) || 0),
    });
    log.lines.push("Профиль псайкера обновлён.");
    return log;
  }
  if (op === "learn") {
    const p = POWER_BY_ID[c.powerId];
    if (!p) throw Error("Нет такого приёма.");
    if (learned(a).some((x) => x.power.id === p.id))
      throw Error("Приём уже изучен.");
    await a.createEmbeddedDocuments("Item", [
      {
        name: p.name,
        type: "psychicpower",
        img: "icons/svg/eye.svg",
        system: { notes: p.description },
        flags: { koronus: { psychic: { powerId: p.id } } },
      },
    ]);
    log.lines.push(`Изучено: ${p.name}. Требования и стоимость ${p.cost} ОО указаны для справки; опыт не списан.`);
    return log;
  }
  if (
    op === "end" &&
    activeCasts(a).find((x) => x.id === c.castId)?.powerId === "mentalBond"
  )
    throw Error("Для немедленного разрыва связи нужна СВ −20.");
  if (op === "end")
    return endCast(a, c.castId, log, { reason: "Завершено пользователем" });
  if (op === "bondBreak") {
    const cast = activeCasts(a).find(
      (x) => x.id === c.castId && x.powerId === "mentalBond",
    );
    if (!cast) throw Error("Связь не найдена.");
    const r = await psychicCheck(a, "wp", -20, log, "Немедленный разрыв связи");
    if (r.success) await endCast(a, cast.id, log);
    return log;
  }
  if (op === "prison") {
    if (!psychicState(a).prison) throw Error("Нет эффекта «Темница».");
    await spendAction(a, 2);
    if (
      (await psychicCheck(a, "wp", 0, log, "Освободиться из Темницы")).success
    ) {
      const st = psychicState(a);
      st.prison = false;
      await saveState(a, st);
      await removeCondition(a, "unconscious");
    }
    return log;
  }
  if (op === "resolvePhenomenon") {
    if (!author.isGM) throw Error("Последствия подтверждает ведущий.");
    const st = psychicState(a),
      pending = st.pending?.find((x) => x.id === c.pendingId);
    if (!pending) throw Error("Последствие уже разрешено или отсутствует.");
    if (
      ["perils", "phenomenon"].includes(pending.kind) &&
      !pending.candidates.includes(Number(c.value))
    )
      throw Error("Результат отсутствует среди выпавших вариантов.");
    const pairs = [];
    if (pending.kind === "area")
      for (const id of [...new Set(c.targets || [])]) {
        const t = await actorDocument(id);
        if (!t?.system?.characteristics) throw Error("Цель не найдена.");
        pairs.push({ source: { actor: a }, target: { actor: t } });
      }
    st.pending = st.pending.filter((x) => x !== pending);
    await saveState(a, st);
    if (pending.kind === "area")
      await areaPhenomenon(a, pending.row, pairs, log, event);
    else {
      let extraPerils = 0;
      const applied = pending.kind === "phenomenon"
        ? await (async () => {
            let value = Number(c.value);
            if (value === REROLL) {
              const d = await log.roll("1d100"), taint = await log.roll("1d5");
              await a.update({ "system.corruption": (Number(a.system.corruption) || 0) + taint.total });
              log.lines.push(`Родство с Варпом: результат отброшен, переброс ${d.total} без модификаторов; +${taint.total} порчи.`);
              value = d.total;
            }
            const row = tableResult(PHENOMENA, value);
            if (row.perils) { extraPerils = 1; log.lines.push(`Феномен ${value}: прорыв Варпа.`); return {}; }
            return applyPhenomenon(a, row, log, event + ":chosen", pending.context || {});
          })()
        : pending.table === "headbang" && Number(c.value) === ZOG
          ? await (async () => {
              const { payFate } = await import("../combat/fate.mjs");
              if (await payFate(a, { log })) log.lines.push("Зог!: погибает одно существо из свиты «Мелюзги» (ведущий отмечает, какое), головотряска не действует.");
              return {};
            })()
        : pending.table === "headbang"
          ? await applyHeadbang(
              a,
              waaaghTableResult(HEADBANG, Number(c.value)),
              pending.level || { rating: 0 },
              log,
              event + ":chosen",
              pending.context || {},
            )
          : await applyPhenomenon(
              a,
              tableResult(PERILS, Number(c.value)),
              log,
              event + ":chosen",
              pending.context || {},
            );
      const prior = {
        ...pending.prior,
        ...applied,
        mirror: !!(pending.prior?.mirror || applied.mirror),
      };
      const outcome = await rollPerils(
        a,
        pending.perilsMod || 0,
        log,
        event + ":next",
        {
          count: (pending.remainingPerils || 0) + extraPerils,
          prior,
          context: pending.context || {},
          table: pending.table || "warp",
          level: pending.level,
        },
      );
      if (outcome.pending) {
        const next = psychicState(a);
        next.pending.find((x) => x.id === outcome.pendingId).continuation =
          pending.continuation;
        await saveState(a, next);
      } else if (pending.continuation) {
        const x = pending.continuation;
        await preflightPsychic(a, x.c, author);
        await finishPower(
          a,
          POWER_BY_ID[x.powerId],
          x.level,
          x.c,
          x.result,
          log,
          event,
          outcome,
        );
      }
    }
    log.lines.push("Сохранённые последствия разрешены один раз.");
    return log;
  }
  if (op === "followup") return followup(a, c, event, author, log);
  let p = requiredPower(a, c),
    st = psychicState(a);
  if ((Number(a.system.psy?.rating) || 0) < 1)
    throw Error("Для применения психосилы нужен исходный пси-рейтинг не ниже 1.");
  if (p.test === "psyniscience" && !(Number(a.system.skills?.psyniscience?.advance) > 0))
    throw Error("Для этого приёма нужно изученное умение «Психическое чутьё».");
  canAct(a);
  if (featureEffects(a).effects.some((e) => e.type === "frenzy"))
    throw Error("Неистовство запрещает психические приёмы.");
  if (st.lockedUntil > worldTime())
    throw Error(
      `Психосилы заблокированы ещё ${Math.ceil(st.lockedUntil - worldTime())} секунд.`,
    );
  if (st.cooldowns?.[p.id] > worldTime())
    throw Error("Повтор этого приёма пока невозможен.");
  await prepareWaaagh(a, c);
  let level = powerLevel(a, p, c.mode, c.push, c);
  if (level.nulled === Infinity || (level.nulled && level.rating <= 0))
    throw Error("Рядом неприкасаемый: его пустота гасит психические силы — приём не сотворить.");
  if (level.nulled) log.lines.push(`Неприкасаемый рядом: ПР −${level.nulled} (итог ${level.rating}).`);
  if (level.accursed) log.lines.push("Проклятый: усиленный уровень — +1 к ПР, +10 к результатам феноменов и прорывов.");
  let surgePaid = false;
  if (level.waaagh)
    log.lines.push(`Сила войны!: +${level.waaagh} ПР за орков рядом${c.waaaghAuto ? " (по токенам)" : " (указано вручную)"}.`);
  if (p.surge) {
    // Ограничение «раз в раунд» действует только в начатом бою: вне боя раундов нет.
    if (activeCombat()?.started && st.surgeRound === roundStamp())
      throw Error("«Выплеск силы» можно применить только раз в раунд.");
    await spendAction(a, 2);
    surgePaid = true;
    st = psychicState(a);
    st.surgeRound = roundStamp();
    await saveState(a, st);
    const die = await log.roll("1d100");
    let value = die.total;
    const wish = SURGE.find((r) => r.power === c.surgeWish);
    if ((level.rating >= 3 || warpheadReach(a)) && wish) {
      const reach = Math.max(level.rating >= 3 ? effectiveStat(a, "wp").bonus : 0, warpheadReach(a)),
        shifted = value < wish.min ? wish.min : value > wish.max ? wish.max : value;
      if (Math.abs(shifted - value) <= reach && shifted !== value) {
        log.lines.push(`${warpheadReach(a) && warpheadReach(a) === reach ? `Варпоголовый (безумие ${reach})` : `ПР ${level.rating} (бонус СВ ${reach})`}: результат ${value} сдвинут на ${shifted - value} к «${wish.name}».`);
        value = shifted;
      }
    }
    const row = waaaghTableResult(SURGE, value);
    log.lines.push(`Выплеск силы: ${value} — ${row.name}. ${row.description}`);
    if (row.fiasco) return log;
    let powerId = row.power;
    if (row.breakthrough) {
      powerId = SURGE.find((r) => r.power === c.surgeBreakthrough)?.power || "waaaghZzap";
      log.lines.push(`Прорыв войны!: выбран «${POWER_BY_ID[powerId].name}».`);
      const out = await rollPerils(a, Number(psychicProfile(a).perilsModifier) + 5 * Math.max(0, level.rating - 3), log, event + ":breakthrough", { count: 1, context: { ...c, powerId }, table: "headbang", level });
      if (out.pending) return log;
    }
    p = POWER_BY_ID[powerId];
    c = { ...c, fromSurge: true, surgedPowerId: powerId };
    level = powerLevel(a, p, "unfettered", 0, c);
    if (p.test !== "none")
      log.lines.push(`Тест фокусировки мощи обязателен, даже если «${p.name}» ещё не изучен.`);
    const reach = rangeFor(a, p, level.rating);
    if (reach) log.lines.push(`Дальность «${p.name}»: ${reach} м. Выбранные цели должны быть в её пределах.`);
  }
  if (level.rating < 1) throw Error("Недостаточно итогового ПР.");
  if (p.action === "ritual" && op !== "finishRitual") {
    if(p.id==='autoSeance')await spendAction(a,2);
    const seconds =
      p.ritualSeconds??(p.id === "augury"
        ? 1800
        : p.id === "diviningFuture"
          ? 60
          : (await log.roll("1d5")).total * 3600);
    st.rituals ??= [];
    st.rituals.push({
      id: event,
      powerId: p.id,
      context: clone(c),
      readyAt: worldTime() + seconds,
    });
    await saveState(a, st);
    log.lines.push(
      `${p.name}: начато сосредоточение на ${seconds} секунд игрового времени. После истечения времени нажмите «Завершить процедуру».`,
    );
    return log;
  }
  if (op === "finishRitual") {
    const ritual = st.rituals?.find((x) => x.id === c.ritualId);
    if (!ritual || ritual.readyAt > worldTime())
      throw Error("Процедура ещё не завершена.");
    c = { ...ritual.context };
    p = POWER_BY_ID[ritual.powerId];
    await preflightPsychic(a, c, author);
    level = powerLevel(a, p, c.mode, c.push, c);
    if(p.id==='autoSeance')await spendAction(a,2);
    st.rituals = st.rituals.filter((x) => x !== ritual);
    await saveState(a, st);
  }
  if (p.id === "mindProbe" && c.stealth && level.mode !== "fettered")
    throw Error("Незаметное вторжение требует ограниченной мощности.");
  if (p.soulBound && !psychicProfile(a).soulBound)
    throw Error("Астральная телепатия требует Связывания душ с Императором.");
  const cost = surgePaid ? 0 : p.id==='sanctuary'&&c.actionUnits===2?2:typeof p.action === "number" ? p.action : 0;
  await spendAction(
    a,
    cost,
    p.action === "reaction",
    ["forceBolt", "psychicScream", "crush"].includes(p.id),
  );
  if (c.fate) await a.update({ "system.fate.value": a.system.fate.value - 1 });
  const cfg = psychicProfile(a);
  let modifier =
    (Number(c.modifier) || 0) +
    (p.modifier || 0) +
    (Number(cfg.focusModifier) || 0) +
    5 * level.rating +
    squigFocusBonus(a);
  const famBonus = familiarFocusBonus(a, p);
  if (famBonus.value) { modifier += famBonus.value; log.lines.push(`Фамильяр: +${famBonus.value} (${famBonus.why.join(', ')}).`); }
  if (squigFocusBonus(a)) { log.lines.push("Сверкающие сквиги: +20 к тесту фокусировки мощи."); await a.setFlag("koronus", "glowSquigs", { ...a.getFlag("koronus", "glowSquigs"), boostRound: null }); }
  if (p.id === "mindProbe" && c.stealth) {
    if (level.mode !== "fettered")
      throw Error("Незаметное вторжение требует ограниченной мощности.");
    modifier -= 20;
  }
  if (p.id === "thoughtSending" && c.languageMismatch) modifier -= 20;
  if (p.id === "reprogram") modifier += 10 * Math.floor(level.rating / 2);
  if (p.id === "psycholocation")
    modifier +=
      (c.familiar ? 10 : 0) +
      (c.fragment ? 5 : 0) -
      (c.crowd ? 10 : 0) +
      (Number(c.objectDistance) <= 50 * level.rating ? 5 : 0) -
      (Number(c.objectDistance) > 2000 ? 20 : 0);
  if (p.id === "astralTelepathy") {
    const band = Math.max(
        0,
        Math.min(ASTROPATHY.length - 1, Math.trunc(Number(c.astralBand) || 0)),
      ),
      row = ASTROPATHY[band];
    const available = ASTROPATHY.reduce(
        (n, r, i) => (level.rating >= r[1] ? i : n),
        -1,
      ),
      shortfall = Math.max(0, band - available);
    log.lines.push(
      `Искажение за превышение дальности: ${-20 * shortfall} к пониманию адресатом; ступеней превышения ${shortfall}.`,
    );
    modifier += row[2];
    log.lines.push(
      `Астральное сообщение: ${row[0]}, нужен ПР ${row[1]}, доставка ${row[3]}. Недостающие ступени дальности: −20 за ступень к пониманию; сведения получателю передаёт ГМ.`,
    );
  }
  const noTest = p.test === "none";
  // «Смотри мне в глаза» навигатора: скованный псайкер сначала должен победить его в состязании Силы воли.
  const gazeBlocked = await (await import("../navigator/runtime.mjs")).gazeContest(a, log);
  const r = gazeBlocked
    ? { success: false, degrees: 0, rolled: null, gazeBlocked: true }
    : noTest
    ? { success: true, degrees: 0, rolled: null }
    : await psychicCheck(
        a,
        p.test === "psyniscience" ? "psyniscience" : "wp",
        modifier,
        log,
        p.name,
        {
          focus: true,
          powerId: p.id,
          extraDegrees:
            p.test.startsWith("opposed:") &&
            effectiveStat(a, "wp").adjustment.bonusMultiplier > 1
              ? effectiveStat(a, "wp").adjustment.bonusMultiplier
              : 0,
        },
      );
  log.lines.push(
    `Мощность: ${level.mode}; исходный ПР ${level.raw}, итоговый ${level.rating}; поддержание −${level.penalty}.`,
  );
  if (psychicProfile(a).nature === "waaagh" && level.rating >= 6)
    log.lines.push(
      `ПР ${level.rating}: чудиле трудно сдерживать энергию войны!. Ведущий требует тест Силы воли ${level.rating >= 9 ? "очень тяжёлый (−30)" : "серьёзный (+0)"}; при провале — выплеснуть энергию приёмом или получить 1к5 энергетического урона без брони и БВ.`,
    );
  const outcome = await rollPhenomena(a, p, level, r, log, event, c);
  if (outcome.pending) {
    const state = psychicState(a),
      pending = state.pending.find((x) => x.id === outcome.pendingId);
    pending.continuation = { powerId: p.id, level, c: clone(c), result: r };
    await saveState(a, state);
    return log;
  }
  await finishPower(a, p, level, c, r, log, event, outcome);
  return log;
}
async function followup(a, c, event, author, log) {
  const cast = activeCasts(a).find((x) => x.id === c.castId);
  if (!cast) throw Error("Приём уже завершён.");
  const p = POWER_BY_ID[cast.powerId],
    pr = cast.pr;
  canAct(a);
  const pairs = actionContext()?.psychicPairs || [];
  if (["stormForce", "forceShards"].includes(p.id)) {
    if (p.id === "forceShards" && cast.readyAfter === turnStamp())
      throw Error("Клинки можно направить только со следующего хода.");
    if (!pairs.length) throw Error("Выберите цели.");
    cast.hitRounds ??= {};
    if (
      pairs.some(
        (pair) => cast.hitRounds[pair.target.actor.uuid] === roundStamp(),
      )
    )
      throw Error("Эта цель уже поражалась бурей в текущем раунде.");
    await spendAction(a, p.id === "stormForce" ? 2 : 1, false, true);
    if (p.id === "stormForce") {
      for (const pair of pairs) {
        const r = await psychicCheck(
          a,
          "wp",
          0,
          log,
          `${p.name}: ${pair.target.actor.name}`,
        );
        cast.hitRounds[pair.target.actor.uuid] = roundStamp();
        if (r.success)
          await harm(a, pair.target.actor, `2d10+${3 * pr}`, log, event, {
            pair,
            defense: c.defense || "none",
          });
      }
    } else {
      if (cast.shards < 1) throw Error("Клинки израсходованы.");
      const r = await psychicCheck(a, "wp", 0, log, "Направить клинки");
      if (r.success) {
        const n = Math.min(cast.shards, 1 + r.degrees);
        const groups = new Map();
        for (let i = 0; i < n; i++) {
          const pair = pairs[i % pairs.length];
          const key = pair.target.actor.uuid;
          const group = groups.get(key) || { pair, hits: 0 };
          group.hits++;
          groups.set(key, group);
        }
        for (const [key, { pair, hits }] of groups) {
          await harm(
            a,
            pair.target.actor,
            `1d10+${2 * pr}`,
            log,
            event + ":" + key,
            {
              pair,
              defense: c.defense || "none",
              penetration: pr,
              damageType: "Режущий",
              hits,
            },
          );
        }
        cast.shards -= n;
        log.lines.push(`Осталось клинков: ${cast.shards}.`);
      }
    }
    await persistCast(a, cast);
    if (cast.shards === 0) await endCast(a, cast.id, log);
    return log;
  }
  if (["blessed", "walkingPath"].includes(p.id)) {
    const radius = p.id === "blessed" ? 5 * pr : pr,
      penalty = p.id === "blessed" ? -10 : -5;
    for (const pair of pairs) {
      requireSpatial(pair, ["distance"]);
      if (pair.spatial.distance > radius)
        throw Error("Товарищ за пределами предупреждения.");
    }
    await spendAction(a, p.id === "blessed" ? 1 : 0);
    for (const pair of pairs) {
      await addPsychicSession(
        pair.target.actor,
        {
          ...cast,
          id: event,
          name: p.name + " · предупреждение",
          end: worldTime() + 6,
        },
        [
          {
            type: "opposedPenalty",
            value: penalty,
            conditions: { path: "query.stat", eq: "bs" },
          },
        ],
      );
    }
    log.lines.push("Предупреждение действует один раунд.");
    return log;
  }
  if (["dominate", "puppetMaster", "beastmaster"].includes(p.id)) {
    if (c.breakFree) {
      for (const pair of pairs) {
        if (!cast.targets.includes(pair.target.actor.uuid))
          throw Error("Цель не под действием этого приёма.");
        const r = await psychicCheck(
            a,
            "wp",
            p.id === "puppetMaster" ? 0 : 0,
            log,
            "Сохранить контроль",
          ),
          s = await psychicCheck(
            pair.target.actor,
            "wp",
            p.id === "puppetMaster" ? -10 : p.id === "beastmaster" ? 10 : 0,
            log,
            "Вырваться из-под контроля",
          );
        if (s.success && (!r.success || s.degrees > r.degrees))
          await endCast(a, cast.id, log, { reason: "Цель освободилась" });
      }
      return log;
    }
    if (p.id === "beastmaster") await spendAction(a, 0, true);
    else await spendAction(a, Number(c.cost) === 2 ? 2 : 1);
    log.lines.push(
      "Действия оплачены псайкером. Ведущий выполняет объявленную команду через Режим ГМ; действия жертвы повторно не списываются.",
    );
    return log;
  }
  if (p.id === "precision") {
    await spendAction(a, Number(c.cost) === 2 ? 2 : 1);
    await psychicCheck(
      a,
      "wp",
      Number(c.modifier) || 0,
      log,
      "Изящный телекинез: действие",
    );
    log.lines.push(
      `Бонус Силы: ${pr}; обычные модификаторы оружия и дальность от псайкера применяются ведущим.`,
    );
    return log;
  }
  log.lines.push(p.description);
  return log;
}
export async function consumePsychicBonus(a, query, applied) {
  if (!query.usePsychicBonus) return;
  const sessionIds = new Set(
    (applied || [])
      .filter((e) => e.psychic && e.sessionId)
      .map((e) => e.sessionId),
  );
  const state = psychicState(a),
    fs = sessions(a);
  let changed = false;
  for (const s of fs.sessions || []) {
    if (!sessionIds.has(s.id)) continue;
    const cast = state.casts.find((x) => x.id === s.castId);
    if (cast?.uses > 0) {
      cast.uses--;
      changed = true;
      if (!cast.uses) {
        cast.active = false;
        s.end = worldTime();
      }
    }
  }
  if (changed) {
    await saveState(a, state);
    await a.setFlag("koronus", "featureState", fs);
  }
}
export async function reconcilePsychic(a, log = createEventLog()) {
  let state = psychicState(a);
  if (!state.casts?.length) return;
  const count = state.casts.filter(
    (x) => x.active !== false && x.sustained && !x.disabled,
  ).length;
  const dead = hasCondition(a, "dead"),
    unconscious =
      hasCondition(a, "unconscious") ||
      hasCondition(a, "stunned") ||
      a.system.fatigue.value > effectiveStat(a, "t").bonus;
  for (const cast of state.casts.filter((x) => x.active !== false)) {
    if (cast.sustained && cast.basePR != null) {
      const pr = Math.max(0, cast.basePR - (count >= 2 ? count : 0));
      if (pr !== cast.pr) {
        const st = psychicState(a);
        st.casts.find((x) => x.id === cast.id).pr = pr;
        await saveState(a, st);
        cast.pr = pr;
      }
    }
    if (cast.disabled) {
      const st = psychicState(a),
        rec = st.casts.find((x) => x.id === cast.id);
      if (!rec.wasDisabled) {
        rec.wasDisabled = true;
        await saveState(a, st);
      }
      for (const uuid of new Set([a.uuid, ...(cast.targets || [])])) {
        const target = await actorDocument(uuid);
        if (!target) continue;
        const fs = sessions(target);
        let changed = false;
        for (const s of fs.sessions || [])
          if (s.castId === cast.id && !s.disabled) {
            s.disabled = true;
            changed = true;
          }
        if (changed) {
          await target.setFlag("koronus", "featureState", fs);
          await reconcile(target);
        }
      }
      continue;
    }
    let reason =
      cast.end != null && cast.end <= worldTime()
        ? "Истекла длительность"
        : dead
          ? "Псайкер погиб"
          : cast.sustained && unconscious
            ? "Потеря концентрации"
            : null;
    for (const ref of cast.targetRefs || []) {
      const target = await actorDocument(ref.actor);
      if (!target || hasCondition(target, "dead")) {
        reason = "Гибель цели";
        break;
      }
      if (gameplayMode() === "tactical" && cast.sourceToken) {
        try {
          const pair = await resolvePair(
            a,
            { source: cast.sourceToken, target: ref.ref },
            { isGM: true },
          );
          const range = rangeFor(a, POWER_BY_ID[cast.powerId], cast.pr);
          if (range && pair.spatial.distance > range)
            reason = "Цель вышла за пределы дальности";
        } catch {
          /* Scene unavailable is unknown, not an invented failure. */
        }
      } else if (gameplayMode() === "narrative") {
        const dist = narrativeRelation(a, target)?.distance,
          range = rangeFor(a, POWER_BY_ID[cast.powerId], cast.pr);
        if (dist != null && range && dist > range)
          reason = "Цель вышла за пределы дальности";
      }
    }
    if (cast.sustained && cast.pr <= 0)
      reason = "ПР недостаточно для поддержания";
    if (reason) {
      await endCast(a, cast.id, log, { reason });
      continue;
    }
    if (cast.weaponId) {
      const data = record(a),
        w = data.weapons.find((x) => x.id === cast.weaponId);
      if (
        w &&
        (w.penetration !== cast.pr || w.damage !== `1d10+${3 * cast.pr}`)
      ) {
        w.penetration = cast.pr;
        w.damage = `1d10+${3 * cast.pr}`;
        await a.setFlag("koronus", "combatData", data);
      }
    }
    // Session expiry follows the saved caster duration, including a GM edit.
    for (const uuid of new Set([a.uuid, ...(cast.targets || [])])) {
      const target = await actorDocument(uuid);
      if (!target) continue;
      const fs = sessions(target);
      let changed = false;
      for (const s of fs.sessions || []) {
        if (s.castId === cast.id) {
          if (s.pr !== cast.pr) {
            for (const e of s.effects || []) {
              if (e.type === "armorAdd" && cast.powerId === "shield")
                e.value = cast.pr;
              if (
                ["blessed", "harmWay", "foreshadow"].includes(cast.powerId) &&
                ["modifier", "opposedPenalty"].includes(e.type)
              )
                e.value =
                  Math.sign(e.value) *
                  (cast.powerId === "harmWay"
                    ? Math.min(20, 5 * cast.pr)
                    : 5 * cast.pr);
            }
            s.pr = cast.pr;
            changed = true;
          }
          if (cast.lastSyncedEnd !== cast.end && s.end !== (cast.end ?? 1e15)) {
            s.end = cast.end ?? 1e15;
            changed = true;
          }
          if (s.disabled && cast.wasDisabled) {
            s.disabled = false;
            changed = true;
          }
        }
      }
      if (changed) await target.setFlag("koronus", "featureState", fs);
    }
    if (
      cast.powerId === "reprogram" &&
      cast.readyAt <= worldTime() &&
      !cast.completed
    ) {
      for (const uuid of cast.targets) {
        const t = await actorDocument(uuid);
        if (cast.deferredDegrees >= 4)
          await t.update({
            "system.insanity":
              t.system.insanity + (await log.roll("1d5")).total,
          });
        if (cast.deferredDegrees >= 5)
          await addPsychicSession(t, { ...cast, end: 1e15 }, [
            mod("wp", 10, { path: "query.powerId", eq: "mindProbe" }),
          ]);
      }
      const st = psychicState(a),
        rec = st.casts.find((x) => x.id === cast.id);
      Object.assign(rec, { sustained: false, completed: true, end: 1e15 });
      await saveState(a, st);
      log.lines.push(
        "Изменение разума завершено: ведущий определяет воспоминания; числовые последствия применены.",
      );
    }
    if (cast.lastSyncedEnd !== cast.end) {
      const st = psychicState(a);
      st.casts.find((x) => x.id === cast.id).lastSyncedEnd = cast.end;
      await saveState(a, st);
    }
    if (
      cast.powerId === "mindProbe" ||
      cast.powerId === "auraReading" ||
      cast.powerId === "psychometry"
    ) {
      const rounds = Math.floor((worldTime() - cast.start) / 6),
        stage =
          cast.powerId === "mindProbe"
            ? Math.min(5, 1 + rounds)
            : cast.powerId === "auraReading"
              ? Math.min(3, rounds)
              : Math.floor((rounds + cast.pr) / 10);
      if (stage > cast.progress) {
        const st = psychicState(a),
          current = st.casts.find((x) => x.id === cast.id);
        current.progress = stage;
        await saveState(a, st);
        log.lines.push(
          `${cast.name}: этап ${stage}${cast.powerId === "auraReading" ? `, ступени ${cast.degrees + stage}` : ""}. ${POWER_BY_ID[cast.powerId].description}`,
        );
        if (cast.powerId === "auraReading" && cast.degrees + stage >= 1)
          await addPsychicSession(
            a,
            cast,
            cast.targets.map((uuid) => mod("fel", 10, against(uuid))),
          );
      }
    }
  }
  return log;
}
registerFeatureAction("feature:psychic", psychicAction, {
  preflight: preflightPsychic,
});
const publish = async (log) => {
  if (log.lines.length)
    await ChatMessage.create({
      rolls: log.rolls,
      content: log.lines
        .map((x) => `<p>${foundry.utils.escapeHTML(x)}</p>`)
        .join(""),
    });
};
let reconcileQueued = false;
function schedule() {
  if (mainGM()?.id !== game.user.id || reconcileQueued) return;
  reconcileQueued = true;
  serial(async () => {
    reconcileQueued = false;
    const log = createEventLog();
    for (const a of characterActors()) await reconcilePsychic(a, log);
    await publish(log);
  });
}
Hooks.on("updateWorldTime", schedule);
Hooks.on("updateCombat", (combat, change) => {
  if (!("round" in change || "turn" in change) || mainGM()?.id !== game.user.id)
    return;
  serial(() =>
    withActionContext({ combat, author: game.user }, async () => {
      const log = createEventLog();
      for (const a of characterActors()) {
        for (const cast of activeCasts(a)) {
          if (
            cast.endNextTurn &&
            cast.combat === combat.id &&
            (combat.round > cast.endRound ||
              (combat.round === cast.endRound && combat.turn > cast.turn))
          )
            await endCast(a, cast.id, log, { reason: "Конец следующего хода" });
        }
        await reconcilePsychic(a, log);
      }
      await publish(log);
    }),
  );
});
Hooks.on("updateToken", schedule);
Hooks.on("updateActor", (a, change) => {
  if (
    !Object.keys(change).some(
      (k) =>
        k === "system" ||
        k.startsWith("system.") ||
        k === "flags.koronus.psychicState" ||
        change.flags?.koronus?.psychicState,
    )
  )
    return;
  schedule();
});
Hooks.on("createActiveEffect", schedule);
Hooks.on("deleteActiveEffect", schedule);
Hooks.once("ready", schedule);
