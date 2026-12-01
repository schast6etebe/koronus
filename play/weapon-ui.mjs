import { chooseTargetContext, formValue } from "./target-ui.mjs";
import { record } from "../weapons/runtime.mjs";
import { actorDocument } from "./narrative.mjs";
import { properties, attackProfile } from "../weapons/rules.mjs";
const esc = (s) => foundry.utils.escapeHTML(String(s ?? ""));
const sel = (name, title, options) =>
  `<label>${title}<select name="${name}">${options.map(([k, n]) => `<option value="${esc(k)}">${esc(n)}</option>`).join("")}</select></label>`;
export async function narrativeWeaponContext(actor, w, action = "attack") {
  const area =
    properties(w).has("blast") ||
    attackProfile(w).cone ||
    properties(w).has("smoking");
  // Weapon names are loaded once per target in the same window.
  const { targetChoices } = await import("./target-ui.mjs"),
    choices = await targetChoices(actor),
    all = [];
  for (const p of choices) {
    const a = await actorDocument(p.uuid);
    for (const dw of a ? record(a).weapons : [])
      if (dw.equipped && !dw.destroyed)
        all.push([dw.id, `${p.name}: ${dw.name}`]);
  }
  return chooseTargetContext(actor, {
    title:
      action === "aim"
        ? "Прицеливание"
        : action === "parry"
          ? "Парирование"
          : "Атака · " + w.name,
    keys:
      action === "aim"
        ? []
        : action === "parry"
          ? ["distance"]
          : [
              "distance",
              "cover",
              "darkness",
              "visible",
              "lineOfSight",
              "smoke",
              ...(area
                ? ["canExitArea", "distanceToAreaEdge", "blastCenter"]
                : []),
            ],
    area: action === "attack" && area,
    extra:
      action === "aim"
        ? sel("aim", "Время", [
            ["10", "Частичное действие (+10)"],
            ["20", "Полное действие (+20)"],
          ])
        : action === "parry"
          ? sel("attackerWeapon", "Оружие противника", all)
          : sel("aim", "Прицеливание", [
              ["0", "Нет"],
              ["10", "Сейчас: 1 ЧД (+10)"],
              ["stored", "Сохранённое прицеливание"],
            ]) +
            sel("defense", "Заявленная защита", [
              ["none", "Без реакции"],
              ["dodge", "Уклонение"],
              ...(w.kind === "melee" ? [["parry", "Парирование"]] : []),
            ]) +
            sel("defenderWeapon", "Оружие защитника", all) +
            `<label>Прочая поправка<input name="modifier" type="number" min="-100" max="100" value="0"></label>${area ? '<label><input name="areaDodge" type="checkbox"> Остальные цели области заявляют уклонение</label>' : ""}<label><input name="drop" type="checkbox"> Бросить оружие при перегреве</label>`,
    readExtra: (r) => ({
      aim: Number(formValue(r, "aim")) || 0,
      useAim: formValue(r, "aim") === "stored",
      modifier: Number(formValue(r, "modifier")) || 0,
      defense: formValue(r, "defense") || "none",
      attackerWeapon: formValue(r, "attackerWeapon"),
      defenderWeapon: formValue(r, "defenderWeapon"),
      areaDodge: ["on", true].includes(formValue(r, "areaDodge")),
      drop: ["on", true].includes(formValue(r, "drop")),
    }),
  });
}
