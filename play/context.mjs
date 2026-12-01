import {gameplayMode, activeCombat} from "./mode.mjs";
import {actionContext,MissingContext} from "./scope.mjs";
import {
  narrativePair,
  narrativeEnvironment,
  narrativeRelation,
  actorDocument,
  requireSpatial,
} from "./narrative.mjs";
import { tacticalPair } from "./tactical.mjs";
export { actorDocument, requireSpatial };
export async function resolvePair(
  actor,
  c = {},
  author = actionContext()?.author || game.user,
) {
  const pair =
    gameplayMode() === "narrative"
      ? await narrativePair(actor, c, author)
      : await tacticalPair(actor, c, author);
  return pair;
}
export async function nearTarget(actor, c, range) {
  const pair = await resolvePair(actor, c);
  requireSpatial(pair, ["distance"]);
  if (pair.spatial.distance > range) throw Error(`Цель дальше ${range} м.`);
  return pair;
}
export function contextEnvironment(actor, query = {}) {
  if (gameplayMode() !== "narrative") return null;
  return {
    ...narrativeEnvironment(actor),
    ...(query.environmentOverrides || {}),
  };
}
export function contextTokenState(actor) {
  if (gameplayMode() !== "narrative") return null;
  const e = narrativeEnvironment(actor);
  return {
    elevation: e.elevation,
    stationary: e.stationary,
    anchorValid: e.anchorAvailable,
  };
}
export async function actionScope(actor, c, author) {
  const mode = gameplayMode();
  const conditionsByActor = {};
  if (actor) {
    const env = {};
    for (const k of [
      "darkness",
      "gas",
      "vacuum",
      "water",
      "temperature",
      "radiation",
      "metal",
      "radioClear",
      "elevation",
      "stationary",
      "anchorAvailable",
    ])
      if (c[k] !== undefined) env[k] = c[k];
    Object.assign(
      env,
      c.environmentOverrides || {},
      c.query?.environmentOverrides || {},
    );
    conditionsByActor[actor.uuid] = env;
  }
  const approval = actionContext()?.approval || null;
  if (approval?.values && actor)
    Object.assign(
      conditionsByActor[actor.uuid],
      approval.values.environment || {},
    );
  return {
    mode,
    combat: activeCombat(),
    actor,
    author,
    conditionsByActor,
    provenance: author?.isGM
      ? "Подтверждено ведущим для действия"
      : "Доступные сведения персонажа",
  };
}
export async function areaParticipants(pair, c) {
  if (pair.mode === "tactical") return null;
  const scope = actionContext(),
    approved = scope?.approval?.values || {};
  const ids =
    approved.areaTargets ||
    (scope?.author?.isGM || pair.author?.isGM ? c.areaTargets : undefined);
  if (!ids)
    throw new MissingContext(
      "Ведущий должен указать участников области поражения.",
      ["areaTargets"],
    );
  const result = [];
  for (const id of [...new Set(ids)]) {
    const actor = await actorDocument(id);
    if (!actor?.system?.characteristics)
      throw Error("У участника области нет карточки персонажа.");
    result.push({
      actor,
      token: null,
      spatial: narrativeRelation(pair.source.actor, actor, {}),
    });
  }
  return result;
}
export function contextLog(log, ctx) {
  if (ctx.mode === "narrative") log.lines.push("Расчёт без координат токенов.");
}
