import {activeCombat} from "./mode.mjs";
import { actionContext, MissingContext } from "./scope.mjs";
export function narrativeEnvironment(actor) {
  return {
    ...actor?.getFlag?.("koronus", "environment"),
    ...actionContext()?.conditionsByActor?.[actor?.uuid],
  };
}
export function narrativeRelation(actor, target, overrides = {}) {
  return { ...overrides };
}
export async function actorDocument(uuid) {
  const doc =
    typeof uuid === "string" ? await globalThis.fromUuid?.(uuid) : uuid;
  if (doc?.documentName === "Actor") return doc;
  return doc?.actor || null;
}
export async function narrativePair(actor, c = {}, author = game.user) {
  const target = await actorDocument(c.target || c.targetActor);
  if (!target)
    throw new MissingContext("Выберите персонажа целью.", ["target"]);
  return {
    mode: "narrative",
    combat: activeCombat(),
    source: { actor, token: null },
    target: { actor: target, token: null },
    scene: null,
    spatial: { ...c },
    targets: [{ actor: target, token: null }],
    author,
  };
}
export function requireSpatial(pair, keys) {
  for (const key of keys)
    if (pair.spatial[key] === undefined || pair.spatial[key] === null)
      throw new MissingContext(
        {
          distance: "Дистанция не определена: укажите метры.",
          visible: "Видимость не определена: подтвердите её.",
          lineOfSight:
            "Препятствия не определены: подтвердите линию воздействия.",
          canExitArea:
            "Неизвестно, может ли цель выйти из области при уклонении.",
          scanBlocked: "Неизвестно, пропускает ли препятствие сканирование.",
        }[key] || `Не определено условие «${key}».`,
        [key],
      );
}
