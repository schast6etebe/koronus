import { requestSignature } from "./ledger.mjs";
import { actorDocument, narrativeEnvironment } from "./narrative.mjs";
import { serial, processRequest } from "../weapons/runtime.mjs";
import { featureDialog } from "../features/dialog.mjs";
import {
  conditionFields,
  readConditions,
  targetChoices,
  targetSelect,
  areaMarkup,
  readArea,
  formValue,
  CONDITION_LABELS,
} from "./target-ui.mjs";
export async function approveContext(message) {
  if (!game.user.isGM) return;
  const req = message.getFlag("koronus", "weaponRequest"),
    actor = await actorDocument(req.actor);
  const fields = message.getFlag("koronus", "contextFields") || [];
  const choices = await targetChoices(actor, { self: true }),
    c = req.context || {};
  const keys = [
    ...new Set([
      ...fields.filter((k) => CONDITION_LABELS[k]),
      ...Object.keys(c).filter((k) => CONDITION_LABELS[k]),
    ]),
  ];
  const psychic =
    req.action === "feature:psychic" ? await import("../psychic/ui.mjs") : null;
  const power = psychic
    ? (await import("../psychic/catalog.mjs")).powerOf(
        actor.items.get(c.itemId),
      )
    : null;
  const r = await foundry.applications.api.DialogV2.input({
    ...featureDialog("Уточнить и выполнить · " + (actor?.name || "Действие")),
    content: `<div class="kor-gear-properties"><p>Подтверждение только для этого действия. Расчёт ещё не начинался.</p>${power ? `<p>${power.description}</p>${psychic.extraFields(power, c)}` : ""}${targetSelect(choices, c.target)}${conditionFields(keys, { ...narrativeEnvironment(actor), ...c, ...c.environmentOverrides, ...c.query?.environmentOverrides })}${fields.includes("areaTargets") || c.areaTargets ? await areaMarkup(c.areaTargets) : ""}</div>`,
    ok: { label: "Подтвердить и выполнить" },
  });
  if (!r) return;
  const values = {
    ...(psychic ? psychic.readExtra(r) : {}),
    target: formValue(r, "target") || c.target,
    ...readConditions(r, keys),
  };
  if (fields.includes("areaTargets") || c.areaTargets)
    values.areaTargets = readArea(r);
  const all = game.settings.get("koronus", "actionApprovals") || {};
  const entries = Object.entries(all).slice(-199);
  const approvals = Object.fromEntries(entries);
  approvals[message.id] = {
    signature: requestSignature(message),
    confirmedBy: game.user.id,
    values,
    at: game.time.worldTime,
  };
  await game.settings.set("koronus", "actionApprovals", approvals);
  await serial(() => processRequest(message));
}
Hooks.on("renderChatMessageHTML", (message, html) => {
  if (
    !game.user.isGM ||
    message.getFlag("koronus", "weaponRequestState") !== "awaitingContext"
  )
    return;
  const root = html?.[0] || html;
  if (!root?.querySelector || root.querySelector("[data-confirm-action]"))
    return;
  const b = document.createElement("button");
  b.type = "button";
  b.dataset.confirmAction = message.id;
  b.textContent = "Уточнить и выполнить";
  b.addEventListener("click", async () => {
    b.disabled = true;
    try {
      await approveContext(message);
    } catch (e) {
      ui.notifications.warn(e.message);
    } finally {
      b.disabled = false;
    }
  });
  (root.querySelector(".message-content") || root).append(b);
});
