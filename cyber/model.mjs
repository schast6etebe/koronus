import {gameplayMode} from "../play/mode.mjs";
import { IMPLANT_BY_ID, implantDefinition } from "./catalog.mjs";
import { evaluateCondition } from "../features/conditions.mjs";
import { conditionDetails } from "../features/diagnostics.mjs";
export function cleanImplant(raw = {}) {
  return {
    ...raw,
    id: String(raw.id || ""),
    name: String(
      raw.name || IMPLANT_BY_ID[raw.profileId]?.name || "Прежний имплант",
    ),
    profileId: String(raw.profileId || ""),
    schema: 1,
    quality: ["poor", "common", "good", "best"].includes(raw.quality)
      ? raw.quality
      : IMPLANT_BY_ID[raw.profileId]?.mech
        ? "good"
        : "common",
    location: String(raw.location || ""),
    status: [
      "acquired",
      "installing",
      "installed",
      "damaged",
      "disabled",
    ].includes(raw.status)
      ? raw.status
      : raw.installed
        ? "installed"
        : "acquired",
    installed:
      raw.installed === undefined
        ? ["installed", "damaged", "disabled"].includes(raw.status)
        : !!raw.installed,
    active: raw.active !== false,
    parameters: { ...raw.parameters },
    resources: { ...raw.resources },
    notes: String(raw.notes || ""),
    traits: [...(raw.traits || [])],
  };
}
export function implants(actor) {
  return (actor?.getFlag?.("koronus", "combatData")?.cyber || []).map(
    cleanImplant,
  );
}
export function actorTalents(actor) {
  return [
    ...Array.from(actor?.items || []).filter((i) => i.type === "talent"),
    ...Object.values(actor?.getFlag?.("koronus", "talents") || {}),
  ].map((t) =>
    String(t.name || "")
      .toLowerCase()
      .replace(/ё/g, "е"),
  );
}
export function mechTalent(actor, item) {
  const name = IMPLANT_BY_ID[item.profileId]?.name.toLowerCase() || "",
    talents = actorTalents(actor),
    family = item.profileId === "ballistic" ? "оруж" : "вспомог";
  return talents.some(
    (n) =>
      /механодендрит/.test(n) &&
      (n.includes(family) ||
        (family === "вспомог" && n.includes("инструмент")) ||
        n.includes(name.split(" ")[0]) ||
        !n.includes("(")),
  );
}
export function installationIssues(actor, item, { replace = false } = {}) {
  const d = IMPLANT_BY_ID[item.profileId];
  if (!d)
    return [
      "Неизвестная модель: прежние данные сохранены, выберите профиль каталога.",
    ];
  const issues = [];
  const all = implants(actor).filter((i) => i.id !== item.id && i.installed);
  if (d.location && !d.location.includes(item.location))
    issues.push("Выберите допустимую часть тела.");
  if (
    d.sense &&
    !["visual", "hearing", "smell", "taste", "touch"].includes(
      item.parameters.sense,
    )
  )
    issues.push("Выберите орган чувств.");
  if (d.signal && !item.parameters.signal && item.quality === "poor")
    issues.push("Для низкого качества выберите один вид сигнала.");
  if (
    d.weaponLink &&
    !actor
      .getFlag("koronus", "combatData")
      ?.weapons?.some(
        (w) =>
          w.id === item.parameters.weaponId &&
          w.kind === "ranged" &&
          w.carried &&
          (!w.mountedTo || w.mountedTo === item.id),
      )
  )
    issues.push("Подключите существующее стрелковое оружие.");
  if (d.mech) {
    const base = actor.system.characteristics.toughness,
      bonus = Math.floor(
        ((Number(base.base) || 0) +
          (Number(base.advance) || 0) +
          (Number(base.modifier) || 0)) /
          10,
      );
    if (all.filter((i) => IMPLANT_BY_ID[i.profileId]?.mech).length >= bonus)
      issues.push("Число механодендритов достигло бонуса Выносливости.");
    const ctx = actor.getFlag("koronus", "cyberContext") || {};
    if (!ctx.mechanicus && actor.system?.bio?.originPath?.career?.value !== 'Эксплоратор' && !item.parameters.heretekInstallation)
      issues.push(
        "Установка механодендрита требует принадлежности Механикус либо разрешённой ведущим еретической операции.",
      );
  }
  const slot =
    d.slot &&
    (d.slot === "arm" || d.slot === "eye" || d.slot === "sense"
      ? d.slot + ":" + (item.location || item.parameters.sense)
      : d.slot);
  if (
    slot &&
    !replace &&
    all.some((i) => {
      const x = IMPLANT_BY_ID[i.profileId],
        s =
          x?.slot &&
          (x.slot === "arm" || x.slot === "eye" || x.slot === "sense"
            ? x.slot + ":" + (i.location || i.parameters.sense)
            : x.slot);
      return slot === s;
    })
  )
    issues.push(
      "Эта часть тела/место уже занято. Требуется замена существующего импланта.",
    );
  return issues;
}
export function useIssues(actor, item) {
  const d = IMPLANT_BY_ID[item.profileId],
    issues = [];
  if (!d) return ["Для прежней записи не выбран профиль."];
  if (!item.installed)
    issues.push(
      item.status === "installing"
        ? "Операция ещё не завершена."
        : "Имплант приобретён, но не установлен.",
    );
  if (["damaged", "disabled"].includes(item.status))
    issues.push(
      item.status === "damaged"
        ? "Имплант повреждён. Требуется ремонт."
        : "Имплант выведен из строя.",
    );
  if (d.mech && !mechTalent(actor, item))
    issues.push(
      "Нет соответствующего таланта «Механодендрит» для использования этой модели.",
    );
  if (d.active && !item.active) issues.push("Имплант не активирован.");
  return issues;
}
export function cyberEffects(actor, query = {}, environment = {}) {
  const effects = [],
    trace = [];
  for (const item of implants(actor)) {
    const d = implantDefinition(item);
    if (!d) continue;
    const issues = useIssues(actor, item);
    if (issues.length) {
      trace.push({
        source: item.name,
        feature: d.name,
        active: false,
        reason: issues.join(" "),
        checks: issues.map((name) => ({
          name,
          state: "failed",
          remedy: name,
          confirmer: "Ведущий или владелец импланта",
        })),
      });
      continue;
    }
    const token =
        gameplayMode() === "narrative"
          ? null
          : actor.token || actor.getActiveTokens?.()[0]?.document,
      anchor = Array.from(token?.parent?.tokens || []).find(
        (t) => t.uuid === item.parameters.anchorTokenUuid,
      ),
      anchorValid =
        gameplayMode() === "narrative"
          ? item.parameters.gripping
            ? environment.anchorAvailable
            : false
          : !!(
              item.parameters.gripping &&
              anchor &&
              Math.hypot(
                anchor.x +
                  ((anchor.width || 1) * token.parent.grid.size) / 2 -
                  (token.x + ((token.width || 1) * token.parent.grid.size) / 2),
                anchor.y +
                  ((anchor.height || 1) * token.parent.grid.size) / 2 -
                  (token.y +
                    ((token.height || 1) * token.parent.grid.size) / 2),
              ) /
                (token.parent.grid.size / token.parent.grid.distance) <=
                1.5
            );
    const context = {
      item,
      character: { ...actor.system, anchorValid },
      environment,
      query: {
        ...query,
        usingImplant:
          query.usingImplants?.includes(item.id) ||
          query.using?.includes("cyber:" + item.id) ||
          query.implantId === item.id,
      },
    };
    trace.push({
      source: item.name,
      feature: d.name,
      active: true,
      reason: "",
      checks: [],
    });
    for (const e of d.effects) {
      const check = evaluateCondition(e.conditions, context);
      if (check.ok)
        effects.push({
          ...e,
          conditions: null,
          source: "cyber:" + item.id,
          sourceName: item.name,
          definitionId: d.id,
          featureId: d.id,
        });
      else
        trace.push({
          source: item.name,
          feature: d.name,
          active: false,
          reason: check.reason,
          effect: { type: e.type, stat: e.stat, skill: e.skill },
          checks: conditionDetails(e.conditions, context),
        });
    }
  }
  for (const e of Array.isArray(
    actor.getFlag?.("koronus", "cyberPermanentEffects"),
  )
    ? actor.getFlag("koronus", "cyberPermanentEffects")
    : [])
    effects.push({
      ...e,
      sourceName: e.sourceName || "Последствие операции",
      definitionId: e.id,
      conditions: null,
    });
  return { effects, trace };
}
export function zoneToughnessBonus(actor, zone) {
  return Math.max(
    0,
    ...cyberEffects(actor)
      .effects.filter(
        (e) => e.type === "zoneToughness" && e.zones.includes(zone),
      )
      .map((e) => e.value),
  );
}
export function unavailableLimbs(actor, limbs = []) {
  return implants(actor)
    .filter(
      (i) =>
        i.installed &&
        ["disabled", "damaged"].includes(i.status) &&
        ((i.profileId === "bionicArm" && limbs.includes(i.location)) ||
          (i.profileId === "bionicLegs" &&
            limbs.some((l) => ["leftLeg", "rightLeg"].includes(l)))),
    )
    .map((i) => `${i.name}: конечность не функционирует.`);
}
