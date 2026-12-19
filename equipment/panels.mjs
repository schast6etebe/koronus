import { canAct } from "../weapons/states.mjs";
import { EQUIPMENT_CATEGORIES, categoryFor } from "./catalog.mjs";
import { kindOf } from "./kinds.mjs";
import {ammunitionPanel} from '../weapons/stock-ui.mjs';
import {
  equipment,
  runtimeResources,
  featureEffects,
} from "../features/model.mjs";
import { FEATURE_BY_ID } from "../features/catalog.mjs";
import { conditionMessage } from "../features/diagnostics.mjs";
import {
  actionPointCost,
  remainingActionPoints,
} from "../features/action-economy.mjs";
const esc = (s) => foundry.utils.escapeHTML(String(s ?? ""));
const button = (i, op, label, reason = "") =>
  `<button type="button" data-action="gwGearAction" data-id="${esc(i.ref)}" data-operation="${op}" ${reason ? "disabled" : ""} title="${esc(reason || label)}">${label}</button>`;
function title(i) {
  const [icon, label] = kindOf(i);
  return `<h4><i class="fa-solid ${icon} kor-kind" title="${esc(label)}" aria-label="${esc(label)}"></i> ${esc(i.name)}</h4>`;
}
function effects(i) {
  return i.features
    .filter((f) => f.enabled)
    .map(
      (f) =>
        `<span class="kor-feature-chip" title="${esc(FEATURE_BY_ID[f.id]?.descriptionRu || f.descriptionRu)}">${esc(FEATURE_BY_ID[f.id]?.name || f.name || f.id)}</span>`,
    )
    .join("");
}
function details(i, actor) {
  const traces = featureEffects(actor).trace.filter((t) => t.source === i.name),
    rows = traces.flatMap((t) => t.checks || []);
  return `<details><summary>Условия и результат</summary>${i.notes?`<p>${esc(i.notes)}</p>`:''}${[...new Map(rows.map((r) => [r.path + ":" + r.state, r])).values()].map((r) => `<p>${esc(conditionMessage(r))}</p>`).join("") || "<p>Эффект применяется при соблюдении описания предмета.</p>"}</details>`;
}
const maintenance = (i, edit) =>
  edit
    ? `<details class="kor-item-maintenance"><summary>Параметры предмета</summary><button type="button" data-action="gwItemEdit" data-group="gear" data-id="${esc(i.ref)}">Изменить параметры</button><button type="button" data-action="gwItemTraits" data-group="gear" data-id="${esc(i.ref)}">Особенности и описания</button>${button(i,"transfer","Передать")}${i.originRow?'<small>Предмет из стартового набора: при смене происхождения он исчезнет.</small>':''}<button type="button" data-action="gwItemDelete" data-group="gear" data-id="${esc(i.ref)}"><i class="fa-solid fa-trash"></i> Удалить</button></details>`
    : "";
function resources(i) {
  return Object.entries(runtimeResources(i).resources)
    .filter(([k]) => !["doses"].includes(k))
    .map(
      ([k, r]) =>
        `<span>${esc({ air: "Воздух", charge: "Заряд", uses: "Использования", gel: "Гель", battery: "Батарея" }[k] || k)}: ${Math.ceil(r.value)} / ${r.max} ${esc(r.unit)}</span>`,
    )
    .join(" · ");
}
export function renderDrug(i, actor, edit) {
  let actorReason = "";
  try {
    canAct(actor);
  } catch (e) {
    actorReason = e.message;
  }
  if (
    !actorReason &&
    game.combat?.started &&
    game.combat.combatants?.some((c) => c.actor?.uuid === actor.uuid) &&
    game.combat.combatant?.actor?.uuid !== actor.uuid
  )
    actorReason = "Дождитесь хода персонажа.";

  const d = i.features
      .map((f) => FEATURE_BY_ID[f.id])
      .find((d) => d?.category === "drug"),
    reason =
      actorReason ||
      (i.damaged
        ? "Препарат повреждён"
        : !i.carried
          ? "Препарат отсутствует"
          : !(i.resources.doses?.value > 0)
            ? "Нет доз"
            : !d && ![0, 1, 2].includes(i.parameters.useActionUnits)
              ? "Ведущий должен задать цену употребления"
              : remainingActionPoints(actor) <
                  actionPointCost(d ? 2 : i.parameters.useActionUnits)
                ? "Недостаточно ОД для полного действия"
                : "");
  return `<article class="kor-drug-card">${title(i)}<p title="${esc(d?.descriptionRu || i.notes)}">${esc(d?.descriptionRu || i.notes || "Числовая механика употребления книгой не определена.")}</p><span>${d ? "Полное действие" : i.parameters.useActionUnits == null ? "Цена не определена" : "Употребление"} · ${d || i.parameters.useActionUnits != null ? actionPointCost(d ? 2 : i.parameters.useActionUnits) : "—"} ОД</span>${edit ? button(i, "use", "УПОТРЕБИТЬ", reason) : ""}</article>`;
}
export function renderTool(i, actor, edit) {
  const ids = i.features.map((f) => f.id),
    scan = ids.includes("auspex"),
    timed = Object.values(i.resources).some((r) => r.rate),
    purpose = ids.includes("diagnostor")
      ? "Диагностика"
      : ids.includes("combiTool")
        ? "Работать с техникой"
        : "Применить инструмент",
    reason = i.damaged
      ? "Инструмент повреждён"
      : !i.carried
        ? "Инструмент не у персонажа"
        : "";
  return `<article class="kor-tool-card">${title(i)}<div>${effects(i)}</div><p>${reason || (timed ? (i.active && i.equipped ? "Включён" : "Выключен") : "Доступен; применяется при выборе для проверки")}</p>${edit ? `${timed ? button(i, "readyTool", i.active && i.equipped ? "Выключить" : "Включить", reason) : ""}${ids.some((id) => ["auspex", "voxBead", "voxCaster"].includes(id)) ? button(i, "detect", scan ? "Сканировать" : "Связаться", reason) : !timed && ids.some((id) => FEATURE_BY_ID[id]?.effects.some((e) => e.type === "modifier")) ? button(i, "check", purpose, reason) : ""}${ids.includes("stummer") ? button(i, "refill", "Перезарядить") : ""}` : ""}<p>${resources(i)}</p>${details(i, actor)}${maintenance(i, edit)}</article>`;
}
export function renderWearable(i, actor, edit) {
  const ids = i.features.map((f) => f.id),
    active = ids.some((id) =>
      [
        "preysense",
        "photoVisor",
        "selenite",
        "gravchute",
        "jumpPack",
        "magboots",
      ].includes(id),
    );
  return `<article class="kor-wearable-card ${i.equipped ? "is-worn" : ""}">${title(i)}<b>${i.damaged ? "Повреждено" : i.equipped ? "Надето" : "В инвентаре"}</b><div>${effects(i)}</div>${edit ? `${button(i, "equip", i.equipped ? "Снять" : "Надеть")}${active && i.equipped ? button(i, "active", i.active ? "Выключить" : "Включить") : ""}${ids.includes("nightCloak") ? button(i, "hood", i.parameters.hood ? "Опустить капюшон" : "Поднять капюшон") : ""}${ids.includes("harness") ? button(i, "anchor", i.parameters.anchored ? "Открепить" : "Закрепить") : ""}${ids.some((id) => ["gravchute", "jumpPack"].includes(id)) ? button(i, "hover", "Парить") : ""}` : ""}<p>${resources(i)}</p>${details(i, actor)}${maintenance(i, edit)}</article>`;
}
export function renderGeneral(i, actor, edit) {
  const ids = i.features.map((f) => f.id),
    rate = Object.values(i.resources).some((r) => r.rate),
    hasActive =
      rate || ids.some((id) => FEATURE_BY_ID[id]?.activationType === "active");
  return `<article class="kor-general-card">${title(i)}<div>${effects(i)}</div>${i.notes ? `<p>${esc(i.notes)}</p>` : ""}<p>${resources(i)}</p>${edit ? `${button(i, "equip", i.equipped ? "Убрать" : "Снарядить")}${hasActive && i.equipped ? button(i, "active", i.active ? "Выключить" : "Включить") : ""}${ids.some((id) => ["voxBead", "voxCaster"].includes(id)) ? button(i, "detect", "Связаться") : ""}${rate ? button(i, "refill", "Заменить ресурс") : ""}${ids.includes("grapple") ? button(i, "grapple", "Лебёдка") : ""}${ids.includes("screamer") ? button(i, "screamer", "Установить сигнализацию") + (game.user.isGM&&i.parameters.alarmArmed?button(i,"alarmTrigger","Подтвердить обнаружение"):"") : ""}${ids.some((id) => ["meltaBomb", "demolition"].includes(id)) ? button(i, "explode", i.parameters.armed ? "Подорвать" : "Установить заряд") + button(i, "disarm", "Разминировать") : ""}` : ""}${details(i, actor)}${maintenance(i, edit)}</article>`;
}
export function equipmentPanel(actor, category = "general", edit = true) {
  const cat =
      EQUIPMENT_CATEGORIES.find((c) => c.id === category) ||
      EQUIPMENT_CATEGORIES[0];
  if(cat.id==='ammunition')return ammunitionPanel(actor,edit);
  const
    items = equipment(actor).filter((i) => categoryFor(i) === cat.id),
    render = {
      general: renderGeneral,
      tool: renderTool,
      drug: renderDrug,
      wearable: renderWearable,
    }[cat.id];
  return `<nav class="kor-category-tabs">${EQUIPMENT_CATEGORIES.map((c) => `<button type="button" data-action="gwEquipmentCategory" data-category="${c.id}" aria-pressed="${c.id === cat.id}">${c.name}</button>`).join("")}</nav><p>${cat.description}</p><div class="gwcs-combat-toolbar">${edit ? `<button type="button" data-action="gwItemEdit" data-group="gear">Добавить ${cat.id === "drug" ? "препарат" : "из каталога"}</button><button type="button" data-action="gwInventoryManage">Управление запасами и предметами</button>` : ""}${game.user.isGM ? '<button type="button" data-action="gwGearControl">Среда · время · воздействия</button>' : ""}</div>${items.length > 1 ? `<input type="search" class="kor-card-filter" data-card-filter placeholder="Поиск по имуществу" aria-label="Поиск по имуществу">` : ""}<div data-card-list class="kor-category-panel kor-category-${cat.id}">${items.map((i) => render(i, actor, edit)).join("") || "<p>Выберите предмет из каталога этой категории.</p>"}</div>`;
}
