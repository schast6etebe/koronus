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
  // 0.117.4: тактика выключена ведущим, но токены на одной сцене — дистанция берётся с карты.
  const spatial = { ...c };
  if (spatial.distance == null && typeof c.source === "string" && typeof c.target === "string") {
    try {
      const [st, tt] = [await globalThis.fromUuid?.(c.source), await globalThis.fromUuid?.(c.target)];
      const sc = st?.parent;
      const isTok = (t) => t && (t.documentName === "Token" || (t.actor && Number.isFinite(Number(t.x))));
      if (isTok(st) && isTok(tt) && sc && sc === tt.parent) {
        const size = Number(sc.grid?.size) || 100, unit = Number(sc.grid?.distance) || 1;
        const cx = (t) => Number(t.x) + ((Number(t.width) || 1) * size) / 2, cy = (t) => Number(t.y) + ((Number(t.height) || 1) * size) / 2;
        spatial.distance = Math.round((Math.hypot(cx(st) - cx(tt), cy(st) - cy(tt)) / size) * unit * 10) / 10;
        spatial.visible ??= true; spatial.lineOfSight ??= true; // проверки сцены выключены ведущим
      }
    } catch { /* без токенов дистанцию укажет ведущий */ }
  }
  return {
    mode: "narrative",
    combat: activeCombat(),
    source: { actor, token: null },
    target: { actor: target, token: null },
    scene: null,
    spatial,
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
