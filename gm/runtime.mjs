import { gmMode, gmManual, requireGM } from "./permissions.mjs";
import {
  registerFeatureAction,
  createEventLog,
  serial,
} from "../weapons/runtime.mjs";
import { actionContext } from "../play/scope.mjs";
const clone = (v) => (v === undefined ? undefined : structuredClone(v));
const get = (o, path) => path.split(".").reduce((v, k) => v?.[k], o);
const safePath = (k) =>
  !k
    .split(".")
    .some((x) =>
      ["__proto__", "prototype", "constructor", "_id"].includes(x),
    ) && !["ownership", "folder", "type"].includes(k);
export function flatten(value, prefix = "", out = {}) {
  for (const [k, v] of Object.entries(value || {})) {
    const key = prefix ? prefix + "." + k : k;
    if (
      v &&
      typeof v === "object" &&
      !Array.isArray(v) &&
      Object.keys(v).length
    )
      flatten(v, key, out);
    else out[key] = v;
  }
  return out;
}
export function inversePatch(snapshot, patch) {
  const out = {};
  for (const raw of Object.keys(flatten(patch))) {
    const path = raw.replace(".-=", ".");
    const previous = get(snapshot, path);
    if (previous === undefined) {
      const p = path.split("."),
        last = p.pop();
      out[[...p, "-=" + last].join(".")] = null;
    } else out[path] = clone(previous);
  }
  return out;
}
export function conflictFree(current, expected) {
  for (const [key, v] of Object.entries(expected)) {
    const path = key.replace(".-=", ".");
    if (
      JSON.stringify(get(current, path)) !==
      JSON.stringify(key.includes(".-=") ? undefined : v)
    )
      return false;
  }
  return true;
}
const pending = new WeakMap();
async function audit(
  doc,
  before,
  patch,
  userId,
  {
    label,
    created = false,
    deleted = false,
    undoable = true,
    writerId = game.users.activeGM?.id,
  } = {},
) {
  if (writerId !== game.user.id) return;
  const user = game.users.get(userId);
  if (!user?.isGM) return;
  const gmIds = game.users.filter((u) => u.isGM).map((u) => u.id),
    flat = flatten(patch);
  const changes = Object.entries(flat)
    .map(
      ([k, v]) =>
        `${k}: ${JSON.stringify(get(before, k)) ?? "—"} → ${JSON.stringify(v)}`,
    )
    .join("\n");
  await ChatMessage.create({
    speaker: { alias: "Журнал ГМ" },
    whisper: gmIds,
    content: `<section class="gwcs-chat"><h3>${foundry.utils.escapeHTML(label || "Ручное изменение · " + (doc.name || doc.documentName))}</h3><p>${foundry.utils.escapeHTML(user.name || user.id)}</p><pre>${foundry.utils.escapeHTML(changes)}</pre></section>`,
    flags: {
      koronus: {
        gmAudit: {
          uuid: doc.uuid,
          userId,
          before: inversePatch(before, patch),
          after: flat,
          created,
          deleted,
          time: game.time.worldTime,
          undone: false,
          undoable,
          label,
        },
      },
    },
  });
}
export async function gmAction(_actor, c, event, author) {
  requireGM(author);
  if (!gmMode(author)) throw Error("Сначала включите «РЕЖИМ ГМ».");
  const log = createEventLog();
  actionContext().gmCommand = true;
  if (c.operation === "undo") {
    const message = await fromUuid(c.messageUuid),
      entry = message?.getFlag("koronus", "gmAudit");
    if (
      !entry ||
      entry.undone ||
      entry.created ||
      entry.deleted ||
      entry.undoable === false
    )
      throw Error("Эту операцию нельзя отменить автоматически.");
    const doc = await fromUuid(entry.uuid);
    if (!doc) throw Error("Документ уже удалён.");
    if (!conflictFree(doc.toObject(), entry.after))
      throw Error(
        "После этой операции изменены те же поля. Отмена остановлена, чтобы сохранить последующие действия.",
      );
    const beforeUndo = doc.toObject();
    await doc.update(entry.before, { koronusAutomatic: true });
    await message.setFlag("koronus", "gmAudit", { ...entry, undone: true });
    await audit(doc, beforeUndo, entry.before, author.id, {
      label: "Отмена ручного изменения",
    });
    log.lines.push(
      "Изменение отменено; последующие правки других полей сохранены.",
    );
    return log;
  }
  if (c.operation === "cancelRequest") {
    const m = await fromUuid(c.messageUuid);
    if (!m?.getFlag("koronus", "weaponRequest"))
      throw Error("Заявка не найдена.");
    const { ledgerEntry, markAction } = await import("../play/ledger.mjs");
    if (ledgerEntry(m.id))
      throw Error(
        "Заявка уже выполняется или выполнена; используйте коррекцию состояния.",
      );
    await markAction(m.id, "rejected");
    await m.update({ "flags.koronus.weaponRequestState": "cancelled" });
    log.lines.push("Заявка отменена ведущим до выполнения.");
    return log;
  }
  if (c.operation === "annotation") {
    const m = await fromUuid(c.messageUuid);
    if (!m) throw Error("Сообщение не найдено.");
    const before = m.toObject();
    const notes = clone(m.getFlag("koronus", "gmCorrections") || []);
    notes.push({
      by: author.id,
      event,
      text: String(c.text || "").slice(0, 4000),
      kind: c.kind === "state" ? "state" : "roll",
    });
    await m.setFlag("koronus", "gmCorrections", notes);
    await audit(
      m,
      before,
      { "flags.koronus.gmCorrections": notes },
      author.id,
      {
        label:
          c.kind === "state"
            ? "Ручная коррекция ситуации"
            : "Ручная коррекция результата броска",
      },
    );
    log.lines.push(
      "Коррекция записана. Изменения ресурсов выполняются отдельно, исходные кости сохранены.",
    );
    return log;
  }
  const doc = await fromUuid(c.uuid);
  if (!doc) throw Error("Документ не найден.");
  const options = { koronusGM: { issuer: author.id, event } };
  if (c.operation === "effectDelete") {
    if (doc.documentName !== "ActiveEffect") throw Error("Выберите эффект.");
    const a = doc.parent,
      key = doc.getFlag("koronus", "equipmentState");
    if (key) {
      const suppressed = a.getFlag("koronus", "gmSuppressedConditions") || [];
      await a.setFlag("koronus", "gmSuppressedConditions", [
        ...new Set([...suppressed, key]),
      ]);
    }
    const before = doc.toObject();
    options.koronusGM.auditHandled = true;
    await doc.delete(options);
    await audit(doc, before, {}, author.id, {
      label: "Ведущий снял состояние",
      deleted: true,
    });
    log.lines.push("Эффект снят.");
    return log;
  }
  if (c.operation === "condition") {
    const status = String(c.status || "").slice(0, 120);
    if (!status) throw Error("Укажите состояние.");
    const native = CONFIG.statusEffects?.find((e) => e.id === status),
      data = {
        name: c.name || native?.name || native?.label || status,
        img: native?.img || "icons/svg/aura.svg",
        statuses: [status],
        disabled: false,
        duration: {
          rounds: Math.max(0, Number(c.rounds) || 0),
          startRound: game.combat?.round || 0,
          startTurn: game.combat?.turn || 0,
          combat: game.combat?.id,
        },
        flags: {
          koronus: { weaponCondition: status, gmSource: c.source || author.id },
        },
      };
    await doc.createEmbeddedDocuments("ActiveEffect", [data], options);
    log.lines.push(`Наложено состояние ${data.name}.`);
    return log;
  }
  if (c.operation === "endPower") {
    const { endCast } = await import("../psychic/runtime.mjs");
    const before = doc.toObject();
    await endCast(doc, c.castId, log, {
      reason: "Принудительно завершено ведущим",
      silent: true,
    });
    await audit(
      doc,
      before,
      { "flags.koronus.psychicState": doc.getFlag("koronus", "psychicState") },
      author.id,
      { label: "Ведущий завершил поддерживаемую психосилу", undoable: false },
    );
    return log;
  }
  if (c.operation === "update") {
    const patch = flatten(c.patch);
    if (
      !Object.keys(patch).length ||
      Object.keys(patch).some((k) => !safePath(k))
    )
      throw Error("Некорректный путь поля.");
    for (const value of Object.values(patch))
      if (typeof value === "number" && !Number.isFinite(value))
        throw Error("Числовое поле должно быть конечным числом.");
    const before = doc.toObject();
    await doc.update(patch, options);
    await audit(doc, before, patch, author.id, {
      label: String(
        c.reason || "Ведущий изменил " + (doc.name || doc.documentName),
      ).slice(0, 500),
    });
    log.lines.push("Ручные изменения сохранены.");
    return log;
  }
  throw Error("Неизвестная команда ГМ.");
}
registerFeatureAction("feature:gm", gmAction, {
  gmOnly: true,
  actorless: true,
});
export async function toggleGM() {
  requireGM();
  await game.user.setFlag("koronus", "gmMode", !gmMode());
  ui.controls?.render?.();
  for (const a of game.actors || []) a.sheet?.render?.(false);
  return gmMode();
}
for (const name of [
  "Token",
  "Actor",
  "Item",
  "ActiveEffect",
  "Combat",
  "Combatant",
  "Scene",
  "Wall",
  "Tile",
  "AmbientLight",
  "AmbientSound",
  "MeasuredTemplate",
  "Drawing",
  "Region",
]) {
  Hooks.on("preUpdate" + name, (doc, change, options, userId) => {
    if (!gmManual(options, userId)) return;
    // Mark the authenticated manual operation so post-update consumers can leave it intact.
    options.koronusGM ??= { issuer: userId };
    if (name === "Token") {
      const flat = flatten(change);
      for (const group of ["light", "sight"])
        if (
          Object.keys(flat).some(
            (k) => k === group || k.startsWith(group + "."),
          )
        )
          change["flags.koronus.gmTokenOverrides." + group] = true;
    }
    if (name === "ActiveEffect" && doc.getFlag?.("koronus", "equipmentState"))
      change["flags.koronus.gmManaged"] = true;
    if (!actionContext()?.gmCommand) {
      options.koronusGM.auditId = foundry.utils.randomID();
      const updates = pending.get(doc) || new Map();
      updates.set(options.koronusGM.auditId, {
        before: doc.toObject(),
        patch: clone(change),
        userId,
      });
      pending.set(doc, updates);
    }
  });
  Hooks.on("update" + name, (doc, _change, options, userId) => {
    const updates = pending.get(doc);
    const p = updates?.get(options.koronusGM?.auditId);
    if (!p) return;
    updates.delete(options.koronusGM.auditId);
    if (!updates.size) pending.delete(doc);
    if (gmManual(options, userId))
      void serial(() =>
        audit(doc, p.before, p.patch, p.userId, { writerId: p.userId }),
      );
  });
  for (const op of ["create", "delete"])
    Hooks.on(op + name, (doc, options, userId) => {
      if (gmManual(options, userId) && !options.koronusGM?.auditHandled)
        void serial(() =>
          audit(doc, {}, op === "create" ? doc.toObject() : {}, userId, {
            label: `Ведущий ${op === "create" ? "создал" : "удалил"} ${doc.name || doc.documentName}`,
            created: op === "create",
            deleted: op === "delete",
          }),
        );
    });
}
Hooks.on("renderChatMessageHTML", (m, html) => {
  const notes = m.getFlag("koronus", "gmCorrections");
  if (!notes?.length || !game.user.isGM) return;
  const root = html?.[0] || html;
  if (root.querySelector("[data-gm-corrections]")) return;
  const el = document.createElement("aside");
  el.dataset.gmCorrections = "";
  el.textContent = notes
    .map(
      (x) =>
        `${x.kind === "roll" ? "Коррекция броска" : "Коррекция ситуации"}: ${x.text}`,
    )
    .join("\n");
  root.append(el);
});

Hooks.on("preDeleteActiveEffect", (doc, options, userId) => {
  if (gmManual(options, userId)) {
    options.koronusGM = { issuer: userId };
    options.koronusSuppressedState = doc.getFlag?.("koronus", "equipmentState");
  }
});
Hooks.on("deleteActiveEffect", (doc, options, userId) => {
  if (
    gmManual(options, userId) &&
    options.koronusSuppressedState &&
    game.users.activeGM?.id === game.user.id
  ) {
    const a = doc.parent;
    void serial(() =>
      a.setFlag("koronus", "gmSuppressedConditions", [
        ...new Set([
          ...(a.getFlag("koronus", "gmSuppressedConditions") || []),
          options.koronusSuppressedState,
        ]),
      ]),
    );
  }
});
