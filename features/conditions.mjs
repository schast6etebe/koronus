/** Shared, side-effect-free, three-valued condition evaluator for all item features.
 * Missing context is UNKNOWN, never a positive condition (including negative tests).
 */
export const get = (o, path) =>
  String(path)
    .split(".")
    .reduce((v, k) => v?.[k], o);
export function evaluateCondition(c, context) {
  if (!c) return { ok: true, reason: "" };
  if (Array.isArray(c)) return evaluateCondition({ all: c }, context);
  if (c.all) {
    const results = c.all.map((x) => evaluateCondition(x, context));
    return results.find((r) => !r.ok) || { ok: true, reason: "" };
  }
  if (c.any) {
    const results = c.any.map((x) => evaluateCondition(x, context));
    return (
      results.find((r) => r.ok) || {
        ok: false,
        reason: results.map((r) => r.reason).join("; "),
      }
    );
  }
  const v = get(context, c.path);
  if (v === undefined || v === null)
    return {
      ok: false,
      unknown: true,
      reason: c.unknown || `Неизвестно условие «${c.path}»`,
    };
  let ok =
    c.eq !== undefined
      ? v === c.eq
      : c.in
        ? c.in.includes(v)
        : c.min !== undefined
          ? Number(v) >= c.min
          : c.max !== undefined
            ? Number(v) <= c.max
            : c.contains !== undefined
              ? Array.isArray(v)
                ? v.includes(c.contains)
                : false
              : Boolean(v);
  if (c.not) ok = !ok;
  return {
    ok,
    reason: ok ? "" : c.reason || `Не выполнено условие «${c.path}»`,
  };
}
export function enabledFeatures(definitions, context) {
  return definitions
    .filter((d) => d.enabled !== false)
    .map((d) => ({
      definition: d,
      ...evaluateCondition(d.conditions, context),
    }));
}
export function rollModifiers(effects, query, stackRules = {}) {
  const candidates = effects.filter(
    (e) =>
      e.type === "modifier" &&
      ((query.skill !== undefined && e.skill === query.skill) ||
        (query.stat !== undefined && e.stat === query.stat) ||
        e.skill === "*") &&
      evaluateCondition(e.conditions, query).ok,
  );
  const groups = new Map();
  for (const e of candidates) {
    const key = e.group || `${e.type}:${e.skill || e.stat}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(e);
  }
  const applied = [],
    unresolved = [];
  for (const [group, list] of groups) {
    const seen = new Map();
    for (const e of list) {
      const key = e.definitionId || e.id,
        old = seen.get(key);
      if (old && e.stackWithinSource && old.stackWithinSource)
        seen.set(key, { ...old, value: old.value + e.value });
      else if (!old || Math.abs(e.value) > Math.abs(old.value))
        seen.set(key, e);
    }
    const unique = [...seen.values()];
    if (unique.length === 1) {
      applied.push(unique[0]);
      continue;
    }
    const rule = stackRules[group] || "ask";
    if (rule === "sum") applied.push(...unique);
    else if (rule === "highest")
      applied.push(
        unique.reduce((a, b) =>
          Math.abs(a.value) >= Math.abs(b.value) ? a : b,
        ),
      );
    else unresolved.push({ group, sources: unique.map((e) => e.sourceName) });
  }
  return {
    value: applied.reduce((n, e) => n + e.value, 0),
    applied,
    unresolved,
  };
}
export const readyConditions = [
  { path: "item.carried", eq: true, reason: "Предмет не при себе" },
  { path: "item.equipped", eq: true, reason: "Предмет не экипирован" },
  { path: "item.damaged", eq: false, reason: "Предмет повреждён" },
];
