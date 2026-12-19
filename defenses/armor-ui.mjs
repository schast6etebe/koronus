import {gameplayMode} from "../play/mode.mjs";
import { chooseTargetContext } from "../play/target-ui.mjs";
import { ARMORS, ARMOR_BY_ID, armorItems } from "./armor-catalog.mjs";
import "./armor-runtime.mjs";
import { request } from "../weapons/runtime.mjs";
import { featureDialog } from "../features/dialog.mjs";
import { openPicker } from "../equipment/picker-ui.mjs";
import { armorKind } from "../equipment/kinds.mjs";
const esc = (s) => foundry.utils.escapeHTML(String(s ?? "")),
  val = (r, k) => r?.get?.(k) ?? r?.object?.[k] ?? r?.[k];
const quality = {
  poor: "Низкое",
  common: "Среднее",
  good: "Хорошее",
  best: "Высшее",
};
const ZONE_RU = { head: "голова", body: "туловище", leftArm: "левая рука", rightArm: "правая рука", leftLeg: "левая нога", rightLeg: "правая нога" };
export async function armorCatalogue(actor) {
  const entries = ARMORS.map((d) => {
    const [icon, iconLabel] = armorKind(d), zones = d.zones || [];
    const whole = zones.length >= 6;
    return {
      id: d.id, name: d.name, icon, iconLabel, description: d.note || "",
      facets: { "Вид": iconLabel, "Источник": d.source.book, "ОБ": d.rating >= 8 ? "8 и выше" : d.rating >= 5 ? "5–7" : d.rating >= 3 ? "3–4" : "1–2" },
      line: `${d.rating} ОБ · ${d.weight == null ? "вес не указан" : d.weight + " кг"} · ${whole ? "всё тело" : zones.map((z) => ZONE_RU[z] || z).join(", ")}`,
      source: `${d.source.book}${d.source.table ? ` · таблица ${d.source.table}` : ""}`,
      rows: [["Очки брони", String(d.rating)], ["Вес", d.weight == null ? "не указан" : `${d.weight} кг`], ["Зоны", whole ? "всё тело" : zones.map((z) => ZONE_RU[z] || z).join(", ")], ["Вид", iconLabel]],
    };
  });
  const owned = {};
  for (const i of armorItems(actor)) if (i.profileId) owned[i.profileId] = (owned[i.profileId] || 0) + 1;
  return openPicker({
    title: "Доспехи · книги Rogue Trader", entries, facetKeys: ["Вид", "Источник", "ОБ"], owned, addLabel: "Добавить в имущество",
    onAdd: (entry) => request(actor, null, "feature:armor", { operation: "add", profileId: entry.id }),
  });
}
export function armorInventory(actor) {
  const cards = armorItems(actor)
    .map((i) => {
      const d = ARMOR_BY_ID[i.profileId];
      if (!d) return `<article class="kor-armor-item"><div class="kor-armor-head"><h4><i class="fa-solid fa-shield-halved kor-kind"></i> ${esc(i.name || "Доспех без профиля")}</h4></div><p class="kor-armor-note">Профиль из книги не найден — запись осталась от старой версии.</p><div class="kor-armor-actions"><button type="button" class="kor-del" data-action="gwArmorItemAction" data-operation="remove" data-id="${i.id}"><i class="fa-solid fa-trash"></i> Удалить</button></div></article>`;
      const [icon, kind] = armorKind(d), zones = d.zones || [], whole = zones.length >= 6;
      const button = (op, label, cls = "") =>
        `<button type="button" class="${cls}" data-action="gwArmorItemAction" data-operation="${op}" data-id="${i.id}">${label}</button>`;
      const weight = d.weight == null ? "вес не указан" : `${i.quality === "best" ? d.weight / 2 : d.weight} кг`;
      const state = i.equipped ? ["Надет", "ok"] : i.carried ? ["При себе", ""] : ["Оставлен", "dim"];
      const extra = [
        i.equipped && i.parameters.nightVision && i.parameters.bestSensors && !i.parameters.helmetRemoved ? button("helmetScan", "Бдительность · свободное действие") : "",
        i.equipped && i.parameters.vox && !i.parameters.helmetRemoved ? button("helmetVox", "Связаться") : "",
        d.type === "power" ? button("power", i.parameters.powered && i.parameters.powerSource === "civilian" && i.parameters.powerEnd <= game.time.worldTime ? "Источник исчерпан · заменить" : i.parameters.powered ? "Питание / выключить" : "Включить питание") : "",
      ].join("");
      const more = `${button("carry", i.carried ? "Оставить" : "Взять с собой")}${button("transfer", "Передать")}`;
      return `<article class="kor-armor-item${i.equipped ? " is-worn" : ""}"><div class="kor-armor-head"><h4><i class="fa-solid ${icon} kor-kind" title="${esc(kind)}"></i> ${esc(i.name || d.name)}</h4><div class="kor-armor-tags"><span class="kor-wc-tag ${state[1]}">${state[0]}</span><span class="kor-wc-tag">${esc(quality[i.quality] || "")}</span></div></div>
        <div class="kor-armor-stats"><div><small>Очки брони</small><b>${d.rating}</b></div><div><small>Вес</small><b>${esc(weight)}</b></div><div><small>Зоны</small><b>${whole ? "всё тело" : esc(zones.map((z) => ZONE_RU[z] || z).join(", "))}</b></div></div>
        ${d.note ? `<p class="kor-armor-note">${esc(d.note)}</p>` : ""}
        <div class="kor-armor-actions">${button("equip", i.equipped ? "Снять" : "Надеть", "primary")}${button("configure", "Параметры")}${button("remove", '<i class="fa-solid fa-trash"></i> Удалить', "kor-del")}${extra}<details class="kor-wc-menu"><summary title="Ещё"><i class="fa-solid fa-ellipsis"></i></summary><div>${more}</div></details></div></article>`;
    })
    .join("");
  if (!cards) return '<p class="gwcs-muted">Броня не добавлена. Нажмите «Доспех из книги».</p>';
  return `<input type="search" class="kor-card-filter" data-card-filter placeholder="Поиск по имуществу" aria-label="Поиск по имуществу"><div data-card-list class="kor-card-list">${cards}</div>`;
}
export async function armorUiAction(actor, id, operation) {
  const item = armorItems(actor).find((i) => i.id === id);
  if (!item) return;
  const d = ARMOR_BY_ID[item.profileId],
    c = { id, operation };
  if (["helmetScan", "helmetVox"].includes(operation)) {
    if (gameplayMode() === "narrative") {
      const next = await chooseTargetContext(actor, {
        title: d.name,
        keys:
          operation === "helmetScan"
            ? ["lineOfSight"]
            : ["distance", "radioClear"],
      });
      if (!next) return;
      Object.assign(c, next);
    } else {
      const target = Array.from(game.user.targets || [])[0]?.document;
      if (!target) return ui.notifications.warn("Выберите целевой токен.");
      c.target = target.uuid;
    }
  }
  if (operation === "configure") {
    const r = await foundry.applications.api.DialogV2.input({
      ...featureDialog(d.name),
      content: `<label>Качество<select name="quality">${Object.entries(quality)
        .map(
          ([key, name]) =>
            `<option value="${key}" ${item.quality === key ? "selected" : ""}>${name}</option>`,
        )
        .join(
          "",
        )}</select></label><label><input type="checkbox" name="warded" ${item.parameters.warded ? "checked" : ""}> Печати-обереги (защищают от урона и порчи Варпа: сил навигатора и психосил)</label>${d.type === "power" ? `<label>Источник питания<select name="powerSource"><option value="civilian" ${item.parameters.powerSource === "civilian" ? "selected" : ""}>Невоенный: к5 часов</option><option value="external" ${item.parameters.powerSource === "external" ? "selected" : ""}>Постоянный, подтверждает ведущий</option></select></label><label>Запасные источники питания<input name="sparePowerSources" type="number" min="0" value="${item.parameters.sparePowerSources || 0}"></label>` : ""}${d.zones.includes("head") ? ["autoSenses", "nightVision", "helmetRemoved", "bestSensors"].map((k, n) => `<label><input type="checkbox" name="${k}" ${item.parameters[k] ? "checked" : ""}> ${["Авточувства: Обострённое зрение", "Ночное зрение", "Шлем снят", "Система зрения высшего качества: свободная Бдительность"][n]}</label>`).join("") + `<label>Связь<select name="vox"><option value="">Нет</option><option value="bead" ${item.parameters.vox === "bead" ? "selected" : ""}>Вокс-бусина</option><option value="caster" ${item.parameters.vox === "caster" ? "selected" : ""}>Вокс-вещатель</option></select></label>` : ""}<p>Качество: низкое −10 тестам Ловкости; хорошее +1 ОБ против первой атаки раунда; высшее +1 ОБ и половина веса. Флак: +1 ОБ против взрыва вне центра. Примитивная броня: половина ОБ против непримитивного оружия.</p>`,
      ok: { label: "Сохранить" },
    });
    if (!r) return;
    c.quality = val(r, "quality");
    c.powerSource = val(r, "powerSource");
    c.sparePowerSources = val(r, "sparePowerSources");
    for (const k of [
      "autoSenses",
      "nightVision",
      "helmetRemoved",
      "bestSensors",
      "warded",
    ])
      c[k] = !!val(r, k);
    c.vox = val(r, "vox");
  }
  if (
    operation === "power" &&
    item.parameters.powerSource === "external" &&
    (!item.parameters.powered ||
      (item.parameters.powerEnd != null &&
        item.parameters.powerEnd <= game.time.worldTime))
  ) {
    if (!game.user.isGM)
      return ui.notifications.warn("Постоянный источник подтверждает ведущий.");
    c.externalConfirmed = await foundry.applications.api.DialogV2.confirm({
      window: { title: "Питание силовой брони" },
      content: "Подтвердить подключение постоянного источника энергии?",
    });
    if (!c.externalConfirmed) return;
  }
  if (operation === "remove") {
    const ok = await foundry.applications.api.DialogV2.confirm({
      window: { title: "Удалить доспех?" },
      content: `<p>Удалить «${esc(item.name || d?.name || "доспех")}» из имущества?${item.equipped ? " Он сейчас надет — защита зон пересчитается." : ""}</p>${item.originRow ? "<p>Это предмет из стартового набора (происхождение). Он вернётся, только если заново подтвердить происхождение.</p>" : ""}`,
    });
    if (!ok) return;
  }
  return request(actor, null, "feature:armor", c);
}
