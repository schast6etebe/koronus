
import {
  narrativeRelation,
  narrativeEnvironment,
  actorDocument,
} from "./narrative.mjs";
import { featureDialog } from "../features/dialog.mjs";
const esc = (s) => foundry.utils.escapeHTML(String(s ?? ""));
export const formValue = (r, k) => r?.get?.(k) ?? r?.object?.[k] ?? r?.[k];
import { CONDITION_LABELS } from "./labels.mjs";
export { CONDITION_LABELS };
const numeric = new Set([
  "distance",
  "cover",
  "elevation",
  "distanceToAreaEdge",
  "moveDistance",
  "newDistance",
]);
export function conditionFields(keys, values = {}) {
  return [...new Set(keys)]
    .filter((k) => CONDITION_LABELS[k])
    .map((k) =>
      numeric.has(k)
        ? `<label>${CONDITION_LABELS[k]}<input name="ctx:${k}" type="number" min="0" step="0.1" placeholder="Неизвестно" value="${esc(values[k] ?? "")}"></label>`
        : `<label>${CONDITION_LABELS[k]}<select name="ctx:${k}"><option value="">Неизвестно</option><option value="true" ${values[k] === true ? "selected" : ""}>Да — подтверждено</option><option value="false" ${values[k] === false ? "selected" : ""}>Нет — опровергнуто</option></select></label>`,
    )
    .join("");
}
export function readConditions(form, keys) {
  const out = {};
  for (const k of keys) {
    const v = formValue(form, "ctx:" + k);
    if (v === undefined || v === null || v === "") continue;
    out[k] = numeric.has(k) ? Number(v) : v === "true";
  }
  return out;
}
export async function targetChoices(actor, { self = false } = {}) {
  return Array.from(game.actors || [])
    .filter(
      (a) =>
        a.system?.characteristics &&
        (self || a.uuid !== actor?.uuid) &&
        (game.user.isGM || a.testUserPermission(game.user, "OBSERVER")),
    )
    .map((a) => ({ uuid: a.uuid, name: a.name }));
}
export function targetSelect(choices, selected) {
  return `<label>Цель<select name="target">${choices.map((p) => `<option value="${esc(p.uuid)}" ${p.uuid === selected ? "selected" : ""}>${esc(p.name)}</option>`).join("")}</select></label>`;
}
export async function areaMarkup(selected = []) {
  return (
    "<fieldset><legend>Участники области</legend>" +
    (await targetChoices(null, { self: true }))
      .map(
        (p) =>
          `<label><input type="checkbox" name="area:${esc(p.uuid)}" ${selected.includes(p.uuid) ? "checked" : ""}>${esc(p.name)}</label>`,
      )
      .join("") +
    "</fieldset>"
  );
}
export function readArea(form) {
  return Array.from(game.actors || [])
    .filter((a) =>
      ["on", true, "true"].includes(formValue(form, "area:" + a.uuid)),
    )
    .map((a) => a.uuid);
}
export async function chooseTargetContext(
  actor,
  {
    title = "Цель и условия",
    keys = ["distance"],
    self = false,
    area = false,
    extra = "",
    readExtra,
  } = {},
) {
  const choices = await targetChoices(actor, { self });
  if (!choices.length) throw Error("Нет доступных карточек персонажей.");
  const target = await actorDocument(choices[0].uuid),
    initial = {
      ...narrativeEnvironment(actor),
      ...narrativeRelation(actor, target),
    };
  const form = await foundry.applications.api.DialogV2.input({
    ...featureDialog(title),
    content: `<div class="kor-gear-properties">${targetSelect(choices)}<div data-pair-conditions>${conditionFields(keys, initial)}</div>${area ? await areaMarkup() : ""}${extra}<p>Условия относятся только к этому действию. Предложения игрока подтверждает ведущий в чате.</p></div>`,
    render: (_ev, dialog) => {
      dialog.element
        .querySelector('[name="target"]')
        ?.addEventListener("change", async (ev) => {
          const t = await actorDocument(ev.target.value);
          dialog.element.querySelector("[data-pair-conditions]").innerHTML =
            conditionFields(keys, {
              ...narrativeEnvironment(actor),
              ...narrativeRelation(actor, t),
            });
        });
    },
    ok: { label: "Выполнить" },
  });
  if (!form) return null;
  return {
    target: formValue(form, "target"),
    ...readConditions(form, keys),
    ...(area
      ? formValue(form, "areaId")
        ? { areaId: formValue(form, "areaId") }
        : { areaTargets: readArea(form) }
      : {}),
    ...(readExtra ? readExtra(form) : {}),
  };
}
