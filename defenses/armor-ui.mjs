import {gameplayMode} from "../play/mode.mjs";
import { chooseTargetContext } from "../play/target-ui.mjs";
import { ARMORS, ARMOR_BY_ID, armorItems } from "./armor-catalog.mjs";
import "./armor-runtime.mjs";
import { request } from "../weapons/runtime.mjs";
import { featureDialog } from "../features/dialog.mjs";
const esc = (s) => foundry.utils.escapeHTML(String(s ?? "")),
  val = (r, k) => r?.get?.(k) ?? r?.object?.[k] ?? r?.[k];
const quality = {
  poor: "Низкое",
  common: "Среднее",
  good: "Хорошее",
  best: "Высшее",
};
export async function armorCatalogue(actor) {
  return foundry.applications.api.DialogV2.wait({
    ...featureDialog("Доспехи · книги Rogue Trader"),
    content: `<label>Поиск брони<input type="search" data-armor-search placeholder="Название или книга"></label><div class="kor-catalog-list">${ARMORS.map((d) => `<button type="button" data-armor-profile="${d.id}" data-search="${esc(`${d.name} ${d.source.book}`.toLocaleLowerCase('ru'))}"><b>${esc(d.name)}</b><small>${esc(d.source.book)} · ${d.rating} ОБ · ${d.weight==null?'вес не указан':`${d.weight} кг`} · ${d.zones.length === 6 ? "Всё тело" : d.zones.includes("head") ? "Голова" : d.zones.length === 1 ? "Торс" : "Торс, руки и ноги"}</small>${d.note?`<small>${esc(d.note)}</small>`:''}</button>`).join("")}</div>`,
    buttons: [{ action: "close", label: "Закрыть" }],
    render: (_e, dialog) => {
      const input=dialog.element.querySelector('[data-armor-search]');
      input?.addEventListener('input',()=>{const query=input.value.trim().toLocaleLowerCase('ru');for(const row of dialog.element.querySelectorAll('[data-armor-profile]'))row.hidden=!row.dataset.search.includes(query);});
      for (const b of dialog.element.querySelectorAll("[data-armor-profile]"))
        b.addEventListener("click", async () => {
          b.disabled = true;
          await request(actor, null, "feature:armor", {
            operation: "add",
            profileId: b.dataset.armorProfile,
          });
          await dialog.close();
        });
    },
  });
}
export function armorInventory(actor) {
  return armorItems(actor)
    .map((i) => {
      const d = ARMOR_BY_ID[i.profileId];
      if (!d) return "";
      const button = (op, label) =>
        `<button type="button" data-action="gwArmorItemAction" data-operation="${op}" data-id="${i.id}">${label}</button>`;
      return `<article class="kor-armor-item"><b>${esc(i.name||d.name)}</b><span> · ${quality[i.quality]} · ${i.equipped ? "Надет" : i.carried ? "При себе" : "Оставлен"} · ${d.weight==null?'вес не указан':`${i.quality === "best" ? d.weight / 2 : d.weight} кг`}</span>${d.note?`<p>${esc(d.note)}</p>`:''}${button("equip", i.equipped ? "Снять" : "Надеть")}${button("carry",i.carried?"Оставить":"Взять с собой")}${button("configure", "Параметры")}${button("transfer","Передать")}${i.equipped && i.parameters.nightVision && i.parameters.bestSensors && !i.parameters.helmetRemoved ? button("helmetScan", "Бдительность · свободное действие") : ""}${i.equipped && i.parameters.vox && !i.parameters.helmetRemoved ? button("helmetVox", "Связаться") : ""}${d.type === "power" ? button("power", i.parameters.powered && i.parameters.powerSource === "civilian" && i.parameters.powerEnd <= game.time.worldTime ? "Источник исчерпан · заменить" : i.parameters.powered ? "Питание / выключить" : "Включить питание") : ""}${!i.originRow?button("remove", "Убрать из списка"):''}</article>`;
    })
    .join("");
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
  return request(actor, null, "feature:armor", c);
}
