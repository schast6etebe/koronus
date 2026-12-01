import { gmMode } from "./permissions.mjs";
import { toggleGM, flatten } from "./runtime.mjs";
import { request, serial, processRequest } from "../weapons/runtime.mjs";
import { featureDialog } from "../features/dialog.mjs";
const esc = (s) => foundry.utils.escapeHTML(String(s ?? ""));
const field = (path, label, value) =>
  `<label>${esc(label)}<input name="edit:${esc(path)}" data-kind="${typeof value}" value="${esc(value)}" ${typeof value === "number" ? 'type="number" step="any"' : ""}></label>`;
function documents() {
  const out = [];
  for (const a of game.actors || [])
    out.push(a, ...(a.items || []), ...(a.effects || []));
  for (const s of game.scenes || []) {
    out.push(s);
    for (const t of s.tokens || [])
      out.push(
        t,
        ...(t.actor && t.actor.isToken
          ? [t.actor, ...(t.actor.items || []), ...(t.actor.effects || [])]
          : []),
      );
    for (const k of [
      "walls",
      "tiles",
      "lights",
      "sounds",
      "templates",
      "drawings",
      "regions",
    ])
      out.push(...(s[k] || []));
  }
  for (const c of game.combats || []) out.push(c, ...(c.combatants || []));
  return [...new Map(out.map((d) => [d.uuid, d])).values()];
}
const LABELS = {
  "system.wounds.value": "Раны",
  "system.wounds.max": "Базовый максимум ран (без таланта)",
  "system.fatigue.value": "Усталость",
  "system.fate.value": "Судьба",
  "system.insanity": "Безумие",
  "system.corruption": "Порча",
  "system.psy.rating": "Пси-рейтинг",
  x: "X",
  y: "Y",
  elevation: "Высота",
  width: "Ширина",
  height: "Высота токена",
  rotation: "Поворот",
  initiative: "Инициатива",
  round: "Раунд",
  turn: "Номер хода (с 0)",
  "duration.rounds": "Длительность, раунды",
  "duration.seconds": "Длительность, секунды",
  "duration.startRound": "Начальный раунд",
  disabled: "Отключён",
  "flags.koronus.weaponActions.spent": "Потрачено ОД",
  "flags.koronus.weaponActions.reaction": "Реакция потрачена",
};
export async function openGMPanel(initial) {
  if (!game.user.isGM) throw Error("Доступно только ведущему.");
  let selected = initial?.uuid || documents()[0]?.uuid;
  return foundry.applications.api.DialogV2.wait({
    ...featureDialog("РЕЖИМ ГМ · управление"),
    content: '<div class="kor-gm-panel"></div>',
    buttons: [{ action: "close", label: "Закрыть" }],
    render: async (_e, dialog) => {
      const root = dialog.element.querySelector(".kor-gm-panel");
      const refresh = async () => {
        const docs = documents(),
          doc = docs.find((d) => d.uuid === selected) || docs[0];
        selected = doc?.uuid;
        const obj = doc?.toObject?.() || {},
          flat = flatten(obj);
        const fields = Object.entries(LABELS)
          .filter(([k]) => flat[k] !== undefined)
          .map(([k, l]) => field(k, l, flat[k]))
          .join("");
        const sessions =
            doc?.getFlag?.("koronus", "featureState")?.sessions || [],
          casts =
            doc
              ?.getFlag?.("koronus", "psychicState")
              ?.casts?.filter((x) => x.active !== false) || [];
        const audits = Array.from(game.messages || [])
          .filter((m) => m.getFlag("koronus", "gmAudit"))
          .slice(-20)
          .reverse();
        root.innerHTML = `<button type="button" data-gm="toggle" class="${gmMode() ? "kor-gm-active" : ""}">${gmMode() ? "РЕЖИМ ГМ ВКЛЮЧЁН — выключить" : "Включить РЕЖИМ ГМ"}</button><p>Перемещения и правки ведущего не расходуют действия. Обычные редакторы Foundry доступны. Каждая ручная коррекция сохраняется в закрытом журнале ГМ.</p><label>Документ<select data-gm-document>${docs.map((d) => `<option value="${esc(d.uuid)}" ${d.uuid === selected ? "selected" : ""}>${esc(d.name || d.documentName)} · ${esc(d.documentName)}${d.isToken ? " · копия токена" : ""}</option>`).join("")}</select></label><button type="button" data-gm="sheet">Открыть обычную карточку</button><div class="kor-gm-fields">${fields}</div><label>Причина правки<input name="reason" placeholder="Решение ведущего"></label><button type="button" data-gm="save">Сохранить изменённые поля</button>${doc?.documentName === "Actor" ? `<fieldset><legend>Состояние</legend><input name="status" placeholder="ID состояния: stunned, prone…"><input name="statusName" placeholder="Русское название"><input name="rounds" type="number" min="0" value="0"><button type="button" data-gm="condition">Наложить</button></fieldset>${casts.map((c) => `<p>${esc(c.name)} <button type="button" data-gm="endPower" data-cast="${esc(c.id)}">Завершить силу</button><label>Осталось секунд<input type="number" name="duration:${esc(c.id)}" value="${c.end == null ? "" : Math.max(0, c.end - game.time.worldTime)}" placeholder="Без срока"></label><label><input type="checkbox" name="disabled:${esc(c.id)}" ${c.disabled ? "checked" : ""}> Отключена</label><button type="button" data-gm="powerEdit" data-cast="${esc(c.id)}">Применить длительность</button></p>`).join("")}<details><summary>Временные эффекты · ${sessions.length}</summary><p>В JSON ниже: end — конец в секундах игрового времени, disabled — отключение, effects[].value — величина. Для психосил длительность источника находится в psychicState.casts.</p><textarea name="sessions" rows="9">${esc(JSON.stringify(sessions, null, 2))}</textarea><button type="button" data-gm="sessions">Сохранить эффекты</button></details>` : ""}${doc?.documentName === "ActiveEffect" ? '<button type="button" data-gm="effectDelete">Снять состояние</button>' : ""}<details><summary>Любые исходные данные документа</summary><p>Введите только изменяемые поля. Вложенные поля допускаются: system, flags, duration и штатные свойства документа. Валидация Foundry сохраняется.</p><textarea name="patch" rows="10" placeholder='{"system.wounds.value": 8}'></textarea><button type="button" data-gm="patch">Применить правку</button><details><summary>Текущие исходные данные</summary><pre>${esc(JSON.stringify(obj, null, 2))}</pre></details></details><details><summary>Коррекция броска / ситуации</summary><input name="messageUuid" placeholder="UUID сообщения ChatMessage.…"><select name="correctionKind"><option value="roll">Результат броска</option><option value="state">Результат ситуации</option></select><textarea name="correction" placeholder="Назначенный результат и причина"></textarea><button type="button" data-gm="annotation">Записать коррекцию</button><button type="button" data-gm="cancelRequest">Прервать ожидающую заявку</button></details><details><summary>Журнал ГМ · последние 20 правок</summary>${audits
          .map((m) => {
            const x = m.getFlag("koronus", "gmAudit");
            return `<p>${esc(x.label || x.uuid)} ${x.undone ? "· отменено" : !x.created && !x.deleted && x.undoable !== false ? `<button type="button" data-gm="undo" data-message="${esc(m.uuid)}">Отменить</button>` : "· без автоматической отмены"}</p>`;
          })
          .join("")}</details>`;
        root
          .querySelector("[data-gm-document]")
          ?.addEventListener("change", async (e) => {
            selected = e.target.value;
            await refresh();
          });
        for (const b of root.querySelectorAll("[data-gm]"))
          b.addEventListener("click", async () => {
            try {
              const op = b.dataset.gm;
              if (op === "toggle") {
                await toggleGM();
                return refresh();
              }
              if (op === "sheet") return doc.sheet?.render({ force: true });
              const c = {
                operation: op,
                uuid: selected,
                reason: root.querySelector('[name="reason"]')?.value,
              };
              if (op === "save") {
                c.operation = "update";
                c.patch = {};
                for (const input of root.querySelectorAll('[name^="edit:"]')) {
                  const k = input.name.slice(5),
                    v =
                      input.dataset.kind === "number"
                        ? Number(input.value)
                        : input.dataset.kind === "boolean"
                          ? input.value === "true"
                          : input.value;
                  if (v !== flat[k]) c.patch[k] = v;
                }
              }
              if (op === "patch") {
                c.operation = "update";
                c.patch = JSON.parse(
                  root.querySelector('[name="patch"]').value,
                );
              }
              if (op === "sessions") {
                c.operation = "update";
                c.patch = {
                  "flags.koronus.featureState.sessions": JSON.parse(
                    root.querySelector('[name="sessions"]').value,
                  ),
                };
              }
              if (op === "condition")
                Object.assign(c, {
                  status: root.querySelector('[name="status"]').value,
                  name: root.querySelector('[name="statusName"]').value,
                  rounds: Number(root.querySelector('[name="rounds"]').value),
                });
              if (op === "powerEdit") {
                const state = structuredClone(
                  doc.getFlag("koronus", "psychicState"),
                );
                const cast = state.casts.find((x) => x.id === b.dataset.cast),
                  duration = root.querySelector(
                    `[name="duration:${b.dataset.cast}"]`,
                  ).value;
                cast.end =
                  duration === ""
                    ? null
                    : game.time.worldTime + Math.max(0, Number(duration));
                cast.endNextTurn = false;
                cast.disabled = root.querySelector(
                  `[name="disabled:${b.dataset.cast}"]`,
                ).checked;
                c.operation = "update";
                c.patch = { "flags.koronus.psychicState": state };
              }
              if (op === "endPower") c.castId = b.dataset.cast;
              if (op === "undo") c.messageUuid = b.dataset.message;
              if (["annotation", "cancelRequest"].includes(op))
                Object.assign(c, {
                  messageUuid: root.querySelector('[name="messageUuid"]').value,
                  text: root.querySelector('[name="correction"]').value,
                  kind: root.querySelector('[name="correctionKind"]').value,
                });
              b.disabled = true;
              const m = await request(null, null, "feature:gm", c);
              await serial(() => processRequest(m));
              await refresh();
            } catch (e) {
              ui.notifications.warn(e.message);
              b.disabled = false;
            }
          });
      };
      await refresh();
    },
  });
}
// Кнопка «Режим ведущего» — в окне «Коронус» (ui/dock.mjs).
