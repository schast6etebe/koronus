import { center, scale, sightBlocked, scanBlocked } from "./geometry.mjs";
import "./narrative.mjs";
import {activeCombat} from "./mode.mjs";
export async function tacticalPair(actor, c = {}, author = game.user) {
  let td = c.target ? await fromUuid(c.target) : null;
  if (td?.documentName === "Actor") {
    const candidates = td.token
      ? [td.token]
      : Array.from(game.scenes || [])
          .flatMap((s) => Array.from(s.tokens || []))
          .filter((t) => t.actor?.uuid === td.uuid);
    if (candidates.length === 1) td = candidates[0];
    else
      throw Error("Для тактического действия выберите конкретный токен цели.");
  }
  if (c.point) {
    const scene = game.scenes?.get(c.scene),
      x = Number(c.point.x),
      y = Number(c.point.y),
      r = scene?.dimensions?.rect || {
        x: 0,
        y: 0,
        width: scene?.width,
        height: scene?.height,
      };
    if (
      !scene ||
      !Number.isFinite(x) ||
      !Number.isFinite(y) ||
      x < r.x ||
      y < r.y ||
      x > r.x + r.width ||
      y > r.y + r.height
    )
      throw Error("Недопустимая точка области.");
    td = {
      id: "point",
      uuid: "point",
      x,
      y,
      width: 0,
      height: 0,
      parent: scene,
      _weaponPoint: { x, y },
    };
  }
  if (!td?.parent || (!td.actor && !c.point))
    throw Error("Выберите целевой токен на сцене.");
  if (td.hidden && !author.isGM) throw Error("Эта цель недоступна игроку.");
  const scene = td.parent,
    candidates = Array.from(scene.tokens || []).filter(
      (t) => t.actor?.uuid === actor.uuid,
    ),
    source = c.source
      ? candidates.find((t) => t.uuid === c.source)
      : candidates.length === 1
        ? candidates[0]
        : actor.token?.parent?.id === scene.id
          ? actor.token
          : null;
  if (!source) throw Error("Выберите токен атакующего на той же сцене.");
  const px = scale(scene),
    origin = center(source),
    aim = center(td),
    distance = Math.hypot(aim.x - origin.x, aim.y - origin.y) / px;
  return {
    mode: "tactical",
    combat: activeCombat(),
    source: { actor, token: source },
    target: { actor: td.actor || null, token: td },
    scene,
    origin,
    aim,
    px,
    spatial: {
      distance,
      visible: td.hidden ? false : true,
      lineOfSight: !sightBlocked(source, td),
      scanBlocked: scanBlocked(scene, origin, aim),
      elevation: source.elevation,
    },
    targets: td.actor ? [{ actor: td.actor, token: td }] : [],
    author,
  };
}
