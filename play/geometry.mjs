export const center = (t) => ({
  x: t.x + ((t.width || 0) * (t.parent?.grid?.size || 100)) / 2,
  y: t.y + ((t.height || 0) * (t.parent?.grid?.size || 100)) / 2,
});
export function scale(scene) {
  const u = String(scene?.grid?.units || "").toLowerCase();
  if (
    !["м", "м.", "m", "meter", "meters", "метр", "метры", "метров"].includes(u)
  )
    throw Error("Для тактических действий нужны единицы сцены «м».");
  return scene.grid.size / scene.grid.distance;
}
function crossing(a, b, w) {
  const cross = (p, q, r) =>
      (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x),
    c = { x: w.c[0], y: w.c[1] },
    d = { x: w.c[2], y: w.c[3] };
  return (
    cross(a, b, c) * cross(a, b, d) < 0 && cross(c, d, a) * cross(c, d, b) < 0
  );
}
export function lineBlocked(scene, a, b, kind = "sight") {
  return Array.from(scene?.walls || []).some(
    (w) => w.ds !== 1 && w[kind] > 0 && crossing(a, b, w),
  );
}
export function scanBlocked(scene, a, b) {
  return Array.from(scene?.walls || []).some(
    (w) =>
      w.ds !== 1 &&
      w.getFlag?.("koronus", "scannerTransparent") !== true &&
      crossing(a, b, w) &&
      (w.getFlag?.("koronus", "scannerBlocking") === true ||
        Number(w.getFlag?.("koronus", "thickness")) > 0.5 ||
        w.getFlag?.("koronus", "thickness") == null),
  );
}
export function sightBlocked(source, target) {
  if (source?.object?.checkCollision)
    try {
      const hit = source.object.checkCollision(
        { ...center(target), elevation: target.elevation ?? 0 },
        {
          origin: { ...center(source), elevation: source.elevation ?? 0 },
          type: "sight",
          mode: "any",
        },
      );
      if (typeof hit === "boolean") return hit;
    } catch {}
  return lineBlocked(source.parent, center(source), center(target));
}
