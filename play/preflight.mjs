import { CONDITION_LABELS } from "./labels.mjs";
import { narrativeEnvironment, narrativeRelation } from "./narrative.mjs";
import { requestSignature } from "./ledger.mjs";
import {gameplayMode} from "./mode.mjs";
import { actionContext, MissingContext } from "./scope.mjs";
import { actionScope, resolvePair, areaParticipants } from "./context.mjs";
import {featureEffects,environment} from "../features/model.mjs";
import { properties, attackProfile } from "../weapons/rules.mjs";
import { readCombat } from "../character/scripts/combat.mjs";
export function approvalFor(message) {
  try {
    const a = game.settings.get("koronus", "actionApprovals");
    return a &&
      typeof a === "object" &&
      a[message.id]?.signature === requestSignature(message)
      ? a[message.id]
      : null;
  } catch {
    return null;
  }
}
export async function actionScopeFor(actor, c, author, approval) {
  const scope = await actionScope(actor, c, author);
  scope.approval = approval;
  scope.input = c;
  if (approval) {
    scope.provenance = `Подтверждено ведущим ${approval.confirmedBy} для этого действия`;
    if (approval.values?.environment && actor)
      Object.assign(
        scope.conditionsByActor[actor.uuid],
        approval.values.environment,
      );
  }
  return scope;
}
export async function preflightRequest(actor, w, action, c, author) {
  if (!actor || action === "attack") return;
  if (gameplayMode() !== "narrative") return;
  if (action === "feature:forced") {
    const p = actor.getFlag("koronus", "pendingHallucination");
    if (!p || p.stamp !== c.stamp)
      throw Error("Вынужденное действие устарело.");
    const keys =
      p.behavior === 5
        ? ["elevation"]
        : p.behavior === 4 || p.behavior === 6
          ? ["lineOfSight"]
          : p.behavior === 3 && [7, 10].includes(p.direction)
            ? []
            : [
                "target",
                "distance",
                "lineOfSight",
                ...(p.behavior === 3 ? ["visible", "cover"] : []),
              ];
    const missing = keys.filter((k) => c[k] == null);
    if (missing.length || !actionContext()?.approval)
      throw new MissingContext(
        "Ведущий определяет пространственные условия вынужденного действия до расхода ОД и патронов.",
        missing,
      );
    return;
  }
  const ctx = actionContext(),
    approval = ctx?.approval,
    data = readCombat(actor.getFlag("koronus", "combatData")),
    implant = data.cyber.find((i) => i.id === c.implant);
  if (action === "feature:cyber" && c.operation === "weapon") {
    w = data.weapons.find((w) => w.id === implant?.parameters?.weaponId) || {};
    action = "attack";
  }
  const query = c.query || c,
    target = c.target || query.targetUuid,
    op = c.operation;
  const spatialAction =
    ["attack", "parry", "aim"].includes(action) ||
    !!target ||
    ["explode", "censer", "alarmTrigger"].includes(op);
  const fields = [],
    need = (spatial, keys) => {
      for (const k of keys) if (spatial[k] == null) fields.push(k);
    };
  let pair;
  if (spatialAction) {
    pair = await resolvePair(
      actor,
      {
        ...c,
        target: target || (["censer"].includes(op) ? actor.uuid : undefined),
      },
      author,
    );
    if (action !== "aim" && action !== "feature:check" && op !== "helmetScan")
      need(pair.spatial, ["distance"]);
    const scan = ["detect", "scan", "helmetScan"].includes(op),
      scanner = c.mode === "scanner" || implant?.profileId === "augurArray";
    if (action === "attack")
      need(pair.spatial, ["visible", "lineOfSight", "cover"]);
    if (scan && c.mode !== "vox")
      need(pair.spatial, [scanner ? "scanBlocked" : "lineOfSight"]);
    if (action === "attack" && environment(actor).darkness == null)
      fields.push("darkness");
    if (
      (action === "attack" &&
        (properties(w, c).has("blast") ||
          properties(w, c).has("smoking") ||
          attackProfile(w, c).cone)) ||
      ["explode", "censer"].includes(op)
    ) {
      try {
        const members = await areaParticipants(pair, c);
        ctx.areaActorUuids = members.map((p) => p.actor.uuid);
        if (c.areaDodge || c.defense === "dodge")
          for (const p of members)
            need({ ...pair.spatial, ...p.spatial }, ["canExitArea"]);
      } catch (e) {
        if (e instanceof MissingContext) fields.push(...e.fields);
        else throw e;
      }
    }
    if (
      featureEffects(actor).effects.some((e) => e.type === "frenzy") &&
      action === "attack"
    )
      need(pair.spatial, ["nearestEnemy"]);
  }
  if (["vox", "helmetVox"].includes(op) || c.mode === "vox")
    if (environment(actor).radioClear == null) fields.push("radioClear");
  for (const t of featureEffects(actor, query).trace.filter(
    (t) =>
      !t.effect ||
      t.effect.type !== "modifier" ||
      t.effect.stat === query.stat ||
      t.effect.skill === query.skill ||
      t.effect.skill === "*",
  ))
    for (const detail of t.checks || [])
      if (
        detail.state === "unknown" &&
        detail.path?.startsWith("environment.") &&
        t.checks.every((d) => d.state !== "failed")
      )
        fields.push(detail.path.slice(12));
  if (fields.length)
    throw new MissingContext(
      "Нужны условия ведущего перед расчётом: " +
        [...new Set(fields)]
          .map(
            (k) =>
              CONDITION_LABELS[k] ||
              { areaTargets: "участники области", target: "цель" }[k] ||
              k,
          )
          .join(", "),
      [...new Set(fields)],
    );
  const manualKeys = [
    "distance",
    "cover",
    "visible",
    "lineOfSight",
    "canExitArea",
    "distanceToAreaEdge",
    "moveDistance",
    "newDistance",
    "darkness",
    "gas",
    "vacuum",
    "water",
    "temperature",
    "radiation",
    "radioClear",
    "elevation",
    "stationary",
    "anchorAvailable",
    "nearestEnemy",
    "scanBlocked",
    "smoke",
    "areaTargets",
  ];
  if (!author.isGM && !approval) {
    const published = {
        ...narrativeEnvironment(actor, { published: true }),
        ...(pair?.target.actor
          ? narrativeRelation(actor, pair.target.actor)
          : {}),
      },
      proposed = {
        ...c,
        ...c.environmentOverrides,
        ...c.query?.environmentOverrides,
      };
    const changed = manualKeys.filter(
      (k) =>
        proposed[k] !== undefined &&
        JSON.stringify(proposed[k]) !== JSON.stringify(published[k]),
    );
    if (changed.length)
      throw new MissingContext(
        "Игрок предложил новые условия действия. Ведущий подтверждает их до броска и расхода ресурсов.",
        changed,
      );
  }
}
