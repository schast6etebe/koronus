import {talentEntries,hasTalent as hasRuleTalent} from '../talents/model.mjs';
import {originCheckOptions} from '../origins/checks.mjs';
import {gameplayMode} from "../play/mode.mjs";
import {
  chooseTargetContext,
  targetChoices,
  targetSelect,
} from "../play/target-ui.mjs";

import { CATALOG_BY_KEY } from "../character/scripts/skills-catalog.mjs";
import { implants } from "../cyber/model.mjs";
import {implantDefinition} from "../cyber/catalog.mjs";
import {
  categoryFor,
  catalogFor,
  parametersFor,
  qualityApplies,
} from "../equipment/catalog.mjs";
import { conditionMessage } from "./diagnostics.mjs";
import {
  FEATURES,
  FEATURE_BY_ID,
  DESCRIPTIVE_ITEMS,
  technicalFeature,
} from "./catalog.mjs";
import {
  cleanEquipment,
  equipment,
  toggleFeature,
  featureEffects,
  modifiersFor,
  requireResolved,
  worldTime,
  environment,
  movement,
  runtimeResources,
} from "./model.mjs";
import { createEquipment, saveEquipment } from "./runtime.mjs";
import { request, serial } from "../weapons/runtime.mjs";
import { featureDialog } from "./dialog.mjs";
const esc = (s) => foundry.utils.escapeHTML(String(s ?? ""));
const val = (r, k) => r?.get?.(k) ?? r?.object?.[k] ?? r?.[k];
const yes = (v) => [true, "on", "true", 1].includes(v);
const input = (key, label, value = 0, min = 0) =>
  `<label>${label}<input name="${key}" type="number" min="${min}" value="${Number(value) || 0}"></label>`;
const select = (key, label, choices, current) =>
  `<label>${label}<select name="${key}">${Object.entries(choices)
    .map(
      ([v, l]) =>
        `<option value="${esc(v)}" ${String(current) === v ? "selected" : ""}>${esc(l)}</option>`,
    )
    .join("")}</select></label>`;
const checkbox = (key, label, value) =>
  `<label><input name="${key}" type="checkbox" ${value ? "checked" : ""}> ${label}</label>`;
const categories = {
  general: "Общее снаряжение",
  wearable: "Одежда и амуниция",
  tool: "Инструменты",
  drug: "Препараты",
};
const conditionNames = {
  "item.carried": "предмет при себе",
  "item.equipped": "предмет экипирован",
  "item.damaged": "предмет повреждён",
  "item.active": "устройство включено",
  "item.parameters.hood": "капюшон поднят",
  "item.parameters.anchored": "страховка закреплена",
  "item.resources.air.value": "остаток кислорода",
  "character.jumpTrained": "изучено Пилотирование прыжкового ранца",
  "character.otherArmor": "надета другая броня",
  "character.powerArmor": "надета силовая броня",
  "environment.darkness": "темнота",
  "query.using": "предмет используется в этой проверке",
};
function conditionText(c) {
  if (c.all) return c.all.map(conditionText).join(" и ");
  if (c.any) return c.any.map(conditionText).join(" или ");
  return `${conditionNames[c.path] || "дополнительное условие действия"}${c.eq === true ? "" : c.eq === false ? " — нет" : c.min !== undefined ? " не менее " + c.min : ""}`;
}
export function featureTooltip(d) {
  return `${d.name}\n${d.descriptionRu}\nУсловия: ${(d.conditions || []).map(conditionText).join("; ")}.\nАктивация: ${{ passive: "пассивная", active: "включение / использование", consumable: "расход дозы или применения", reactive: "срабатывание при событии", temporary: "временная" }[d.activationType] || d.activationType}. ${d.duration ? "Длительность: " + d.duration.formula + " × " + d.duration.secondsPerUnit + " сек." : ""}\nРесурсы: ${
    Object.keys(d.resources || {})
      .map(
        (k) =>
          ({
            air: "кислород",
            charge: "заряд",
            doses: "дозы",
            uses: "применения",
            gel: "гель",
            battery: "батарея",
          })[k] || k,
      )
      .join(", ") || "не расходуются"
  }.\n${d.source.book}, стр. ${d.source.page || "—"}. Это техническая особенность системы, выделенная из описания предмета.`;
}

export function gearMarkup(item) {
  const selected = new Set(
    item.features.filter((f) => f.enabled).map((f) => f.id),
  );
  return `<div class="kor-gear-properties"><p>Техническая библиотека механизмов из описаний предметов. Нажатие сохраняется сразу. Подробности — при наведении. Для другого вида предмета измените категорию в редакторе.</p><div class="kor-property-grid">${FEATURES.map(
    (d) => {
      const available =
        item.category === "general" ||
        (item.category === "drug"
          ? d.category === "drug"
          : item.category === "wearable"
            ? [
                "vision",
                "breathing",
                "environment",
                "concealment",
                "movement",
                "weapon",
              ].includes(d.category)
            : d.category !== "drug");
      return `<span title="${esc(featureTooltip(d))}${available ? "" : "\nНедоступно: другая категория предмета."}"><button type="button" data-gear-feature="${d.id}" aria-pressed="${selected.has(d.id)}" ${available ? "" : "disabled"}>${esc(d.name)} <small>стр. ${d.source.page}</small></button></span>`;
    },
  ).join(
    "",
  )}<button type="button" data-gear-feature="custom" aria-pressed="${selected.has("custom")}" title="Внутренний настраиваемый блок, не официальная особенность книги">Техническая особенность ведущего</button></div><button type="button" data-custom-feature>Настроить технический блок</button></div>`;
}
function adapter(owner, ref) {
  if (owner.documentName === "Item")
    return {
      item: cleanEquipment({
        ...owner.getFlag("koronus", "equipment"),
        id: owner.id,
        name: owner.name,
      }),
      save: async (data) =>
        owner.update({
          name: data.name,
          "flags.koronus.equipment": cleanEquipment(data),
        }),
      actor: owner.parent,
    };
  return {
    item: equipment(owner).find((i) => i.ref === ref),
    save: (data) => saveEquipment(owner, ref, data),
    actor: owner,
  };
}
export function openGearFeatures(owner, ref) {
  const a = adapter(owner, ref);
  if (!a.item) return;
  return foundry.applications.api.DialogV2.wait({
    ...featureDialog("Особенности снаряжения · " + a.item.name),
    content: gearMarkup(a.item),
    buttons: [{ action: "close", label: "Готово", default: true }],
    render: (_event, dialog) => {
      for (const button of dialog.element.querySelectorAll(
        "[data-gear-feature]",
      ))
        button.addEventListener("click", async () => {
          if (!owner.isOwner) return;
          button.disabled = true;
          try {
            await serial(async () => {
              const fresh = adapter(owner, ref),
                next = toggleFeature(
                  runtimeResources(fresh.item),
                  button.dataset.gearFeature,
                );
              next.resourceTime = worldTime();
              await fresh.save(next);
              if (
                fresh.actor &&
                !next.features.some((f) => f.id === button.dataset.gearFeature)
              ) {
                const st = fresh.actor.getFlag("koronus", "featureState");
                if (st?.sessions) {
                  const src = ref || "item:" + owner.id;
                  await fresh.actor.setFlag("koronus", "featureState", {
                    ...st,
                    sessions: st.sessions.filter(
                      (s) =>
                        s.itemRef !== src ||
                        s.featureId !== button.dataset.gearFeature,
                    ),
                  });
                }
              }
              button.setAttribute(
                "aria-pressed",
                String(
                  next.features.some(
                    (f) => f.id === button.dataset.gearFeature,
                  ),
                ),
              );
            });
          } catch (e) {
            ui.notifications.error(e.message);
          } finally {
            button.disabled = false;
          }
        });
      dialog.element
        .querySelector("[data-custom-feature]")
        ?.addEventListener("click", () => editCustom(owner, ref));
    },
  });
}
export async function openGearLibrary(actor, category = "general") {
  const entries = catalogFor(category);
  return foundry.applications.api.DialogV2.wait({
    ...featureDialog(
      "Каталог · " +
        ({
          general: "Снаряжение",
          tool: "Инструменты",
          drug: "Препараты",
          wearable: "Одежда и амуниция",
        }[category] || category),
    ),
    content: `<label>Поиск предмета<input type="search" data-gear-search placeholder="Название или описание"></label><div class="kor-catalog-list">${entries.map((d) => `<button type="button" data-add-profile="${d.id}" data-search="${esc(`${d.name} ${d.description}`.toLocaleLowerCase('ru'))}" title="${esc(d.description)}"><b>${esc(d.name)}</b><small>${esc(d.description)}</small></button>`).join("")}</div>`,
    buttons: [{ action: "close", label: "Закрыть" }],
    render: (_e, dialog) => {
      const search=dialog.element.querySelector('[data-gear-search]');
      search?.addEventListener('input',()=>{const q=search.value.trim().toLocaleLowerCase('ru');for(const row of dialog.element.querySelectorAll('[data-add-profile]'))row.hidden=!row.dataset.search.includes(q);});
      for (const b of dialog.element.querySelectorAll("[data-add-profile]"))
        b.addEventListener("click", async () => {
          b.disabled = true;
          try {
            const doc = await createEquipment(actor, b.dataset.addProfile);
            await dialog.close();
            if (
              ["screamer", "demolition"].includes(b.dataset.addProfile) ||
              (category === "drug" && !FEATURE_BY_ID[b.dataset.addProfile])
            )
              await editEquipment(doc);
          } catch (e) {
            ui.notifications.error(e.message);
            b.disabled = false;
          }
        });
    },
  });
}
export async function manageInventory(actor) {
  const items = equipment(actor),
    r = await foundry.applications.api.DialogV2.input({
      ...featureDialog("Запасы и параметры предметов"),
      content: select(
        "item",
        "Предмет",
        Object.fromEntries(items.map((i) => [i.ref, i.name])),
      ),
      ok: { label: "Открыть параметры" },
    });
  if (r) return editEquipment(actor, val(r, "item"));
}
export async function editEquipment(owner, ref) {
  const a = adapter(owner, ref),
    i = a.item ? runtimeResources(a.item) : null;
  if (!i) return;
  const resources = Object.entries(i.resources)
    .map(
      ([key, r]) =>
        `<fieldset><legend>${esc({ air: "Кислород", charge: "Заряд", doses: "Дозы", uses: "Использования", gel: "Герметизирующий гель", battery: "Аварийная батарея" }[key] || key)} (${esc(r.unit)})</legend>${input("r-" + key, "Осталось", r.value)}${input("m-" + key, "Вместимость", r.max)}${input("rate-" + key, "Расход в секунду", r.rate)}</fieldset>`,
    )
    .join("");
  const p = parametersFor(i),
    drug = categoryFor(i) === "drug";
  const option = (key, label, value) =>
    p[key] ? checkbox(key, label, value) : "";
  const r = await foundry.applications.api.DialogV2.input({
    ...featureDialog("Снаряжение · " + i.name),
    content: `<div class="kor-gear-properties"><label>Название<input name="name" value="${esc(i.name)}" maxlength="150" required></label><label>Вес, кг<input type="number" name="weight" min="0" step="0.1" value="${i.weight??''}" placeholder="Укажите вес из книги"></label>${!i.profileId ? select("category", "Категория", categories, i.category) : ""}${p.quality ? select("quality", "Качество фотовизора", { poor: "Низкое", common: "Обычное", good: "Хорошее", best: "Высшее" }, i.quality) : ""}${checkbox("carried", "При себе", i.carried)}${!drug ? checkbox("equipped", "Экипировано", i.equipped) + checkbox("active", "Включено / используется", i.active) : ""}${checkbox("damaged", "Повреждено", i.damaged)}${option("hood", "Капюшон поднят", i.parameters.hood)}${option("anchored", "Страховка закреплена", i.parameters.anchored)}${option("thrusters", "Движители включены", i.parameters.thrusters)}${p.sensorRange ? input("sensorRange", "Радиус обнаружения, м (решение ведущего)", i.parameters.sensorRange) : ""}${p.spareCylinders ? input("spares", "Запасные баллоны", i.parameters.spareCylinders) : ""}${p.spareBatteries ? input("spareBatteries", "Запасные батареи", i.parameters.spareBatteries) : ""}${p.spareBatteries && game.user.isGM ? select("batterySwapActions", "Замена батареи, ЧД", { "": "Ведущий определяет", 0: "Без действия", 1: "Частичное", 2: "Полное" }, i.parameters.batterySwapActions ?? "") : ""}${p.kilograms ? input("kg", "Взрывчатка, кг", i.parameters.kilograms, 1) : ""}${drug && !i.features.some((f) => FEATURE_BY_ID[f.id]?.category === "drug") && game.user.isGM ? select("useActionUnits", "Употребление: действие (по источнику / решению ведущего)", { "": "Не определено", 0: "Свободное", 1: "Частичное", 2: "Полное" }, i.parameters.useActionUnits == null ? "" : String(i.parameters.useActionUnits)) : ""}${resources}<label>Примечания<textarea name="notes">${esc(i.notes)}</textarea></label></div>`,
    ok: { label: "Сохранить" },
  });
  if (!r) return;
  const now = worldTime(),
    next = {
      ...i,
      name: String(val(r, "name") || i.name),
      weight:val(r,'weight')===''?null:Math.max(0,Number(val(r,'weight'))||0),
      category: val(r, "category") || i.category,
      quality: p.quality ? val(r, "quality") : i.quality,
      carried: yes(val(r, "carried")),
      equipped: drug ? i.equipped : yes(val(r, "equipped")),
      active: drug ? i.active : yes(val(r, "active")),
      damaged: yes(val(r, "damaged")),
      resourceTime: now,
      notes: String(val(r, "notes") || ""),
      parameters: {
        ...i.parameters,
        hood: p.hood ? yes(val(r, "hood")) : i.parameters.hood,
        anchored: p.anchored ? yes(val(r, "anchored")) : i.parameters.anchored,
        thrusters: p.thrusters
          ? yes(val(r, "thrusters"))
          : i.parameters.thrusters,
        sensorRange: p.sensorRange
          ? Math.max(0, Number(val(r, "sensorRange")) || 0)
          : i.parameters.sensorRange,
        batterySwapActions:
          p.spareBatteries && game.user.isGM
            ? val(r, "batterySwapActions") === ""
              ? null
              : Number(val(r, "batterySwapActions"))
            : i.parameters.batterySwapActions,
        spareBatteries: p.spareBatteries
          ? Math.max(0, Number(val(r, "spareBatteries")) || 0)
          : i.parameters.spareBatteries,
        spareCylinders: p.spareCylinders
          ? Math.max(0, Number(val(r, "spares")) || 0)
          : i.parameters.spareCylinders,
        kilograms: p.kilograms
          ? Math.max(1, Number(val(r, "kg")) || 1)
          : i.parameters.kilograms,
      },
    };
  if (
    drug &&
    !i.features.some((f) => FEATURE_BY_ID[f.id]?.category === "drug") &&
    game.user.isGM
  )
    next.parameters.useActionUnits =
      val(r, "useActionUnits") === "" ? null : Number(val(r, "useActionUnits"));
  if (next.equipped && !i.equipped) next.equippedSince = now;
  if (next.parameters.hood && !i.parameters.hood)
    next.parameters.hoodSince = now;
  const fresh = runtimeResources(adapter(owner, ref).item);
  for (const [key, rsc] of Object.entries(i.resources))
    next.resources[key] = {
      ...rsc,
      max: Math.max(0, Number(val(r, "m-" + key)) || 0),
      value: Math.max(
        0,
        Number(val(r, "r-" + key)) === rsc.value
          ? fresh.resources[key]?.value || 0
          : Number(val(r, "r-" + key)) || 0,
      ),
      rate: Math.max(0, Number(val(r, "rate-" + key)) || 0),
    };
  await a.save(next);
}
async function editCustom(owner, ref) {
  if (!game.user.isGM)
    return ui.notifications.warn("Технические блоки настраивает ведущий.");
  const a = adapter(owner, ref),
    selected =
      a.item.features.find((f) => f.id === "custom") || technicalFeature(),
    e = selected.effects?.[0] || {};
  const r = await foundry.applications.api.DialogV2.input({
    ...featureDialog("Техническая особенность · не правило книги"),
    content: `<div class="kor-gear-properties"><label>Название<input name="name" value="${esc(selected.name || "Техническая особенность")}"></label><label>Русское описание<textarea name="description">${esc(selected.descriptionRu)}</textarea></label>${select("type", "Внутренний механизм", { modifier: "Модификатор проверки", attribute: "Изменение характеристики", armor: "Броня без сложения", protection: "Защита от воздействия", movement: "Скорость", condition: "Состояние" }, e.type || "modifier")}${select("skill", "Умение / характеристика", { "": "—", awareness: "Бдительность", medicae: "Медика", techUse: "Пользование техники", concealment: "Скрытность", silentMove: "Бесшумный шаг", survival: "Выживание", security: "Безопасность", t: "Выносливость", ag: "Ловкость", per: "Восприятие" }, e.skill || e.stat || "awareness")}${input("value", "Величина", e.value ?? 10, -100)}${select("hazard", "Условие окружения", { "": "Без условия", darkness: "Темнота", gas: "Газ", vacuum: "Вакуум", water: "Вода", radiation: "Радиация", temperature: "Вредная температура" }, selected.environmentCondition || "")}${select("protect", "Тип защиты / состояния", { gas: "Газ", water: "Дыхание под водой", vacuum: "Вакуум", stunned: "Оглушение", fear: "Страх", burning: "Горение" }, e.hazards?.[0] || e.status || "gas")}<p>Это настройка кампании, а не новый официальный предмет Rogue Trader.</p></div>`,
    ok: { label: "Сохранить технический блок" },
  });
  if (!r) return;
  const skill = val(r, "skill"),
    type = val(r, "type"),
    effect = { type, value: Number(val(r, "value")) || 0 };
  if (["t", "ag", "per"].includes(skill)) effect.stat = skill;
  else effect.skill = skill;
  if (type === "protection") effect.hazards = [val(r, "protect")];
  if (type === "condition") effect.status = val(r, "protect");
  const d = technicalFeature({
    name: String(val(r, "name")),
    descriptionRu: String(val(r, "description")),
    effects: [effect],
    environmentCondition: val(r, "hazard"),
  });
  if (val(r, "hazard"))
    d.conditions = [
      ...d.conditions,
      { path: "environment." + val(r, "hazard"), eq: true },
    ];
  a.item.features = a.item.features.filter((f) => f.id !== "custom");
  a.item.features.push(d);
  await a.save(a.item);
}
export function gearViews(actor) {
  const snap = featureEffects(actor),
    speed = movement(actor);
  return equipment(actor).map((i) => ({
    ...i,
    ref: i.ref,
    chosenTraits: i.features
      .filter((f) => f.enabled)
      .map((f) => ({
        name: f.name || FEATURE_BY_ID[f.id]?.name || f.id,
        detail: FEATURE_BY_ID[f.id]
          ? featureTooltip(FEATURE_BY_ID[f.id])
          : f.descriptionRu,
      })),
    resourceLabel: Object.entries(i.resources)
      .map(
        ([k, r]) =>
          `${{ air: "Кислород", charge: "Заряд", doses: "Дозы", uses: "Использования", gel: "Гель", battery: "Батарея" }[k] || k}: ${Math.ceil(r.value)} / ${r.max} ${r.unit}`,
      )
      .join(" · "),
    hasActive: i.features.some((f) => {
      const d = FEATURE_BY_ID[f.id];
      return (
        d &&
        (d.activationType === "active" ||
          d.category === "vision" ||
          Object.values(d.resources).some((r) => r.rate))
      );
    }),
    hasUse: i.features.some((f) => FEATURE_BY_ID[f.id]?.category === "drug"),
    hasCheck: i.features.some((f) =>
      FEATURE_BY_ID[f.id]?.effects.some((e) =>
        ["modifier", "basicSkill"].includes(e.type),
      ),
    ),
    hasDetect: i.features.some((f) =>
      ["auspex", "preysense", "photoVisor", "voxBead", "voxCaster"].includes(
        f.id,
      ),
    ),
    hasResource: Object.keys(i.resources).length > 0,
    hasRefill: Object.values(i.resources).some((r) => r.rate),
    hasHover: i.features.some((f) => ["gravchute", "jumpPack"].includes(f.id)),
    hasExplosive: i.features.some((f) =>
      ["meltaBomb", "demolition"].includes(f.id),
    ),
    hasGrapple: i.features.some((f) => f.id === "grapple"),
    hasAlarm: i.features.some((f) => f.id === "screamer"),
    stateLabel: i.damaged
      ? "Повреждено"
      : !i.equipped
        ? "Не экипировано"
        : i.active
          ? "Включено"
          : "Экипировано · пассивные эффекты / прибор выключен",
    featureStatus: snap.trace
      .filter((t) => t.source === i.name && !t.active)
      .map((t) => t.reason)
      .filter((v, k, a) => a.indexOf(v) === k)
      .join("; "),
    movement: speed.half,
  }));
}
export async function gearAction(actor, ref, operation) {
  try {
    const item = equipment(actor).find((i) => i.ref === ref);
    let context = { item: ref, operation };
    if (
      gameplayMode() === "narrative" &&
      operation === "use" &&
      item?.category === "drug"
    ) {
      const c = await chooseTargetContext(actor, {
        title: "Применить препарат · " + item.name,
        self: true,
        keys: ["distance"],
      });
      if (!c) return;
      if (c.target === actor.uuid) delete c.target;
      Object.assign(context, c);
    }
    if (
      gameplayMode() !== "narrative" &&
      operation === "use" &&
      Array.from(game.user.targets || [])[0]?.document
    ) {
      const target = Array.from(game.user.targets)[0].document;
      const r = await foundry.applications.api.DialogV2.input({
        window: { title: "Применить препарат" },
        content: select(
          "recipient",
          "Получатель",
          {
            "": "Сам персонаж",
            [target.uuid]: "Выбранная цель: " + target.name,
          },
          "",
        ),
        ok: { label: "Продолжить" },
      });
      if (!r) return;
      if (val(r, "recipient")) context.target = val(r, "recipient");
    }
    if (operation === "use") {
      const drugs =
        item?.features.filter(
          (f) => f.enabled && FEATURE_BY_ID[f.id]?.category === "drug",
        ) || [];
      if (drugs.length > 1) {
        const r = await foundry.applications.api.DialogV2.input({
          window: { title: "Выбрать препарат" },
          content: select(
            "feature",
            "Препарат",
            Object.fromEntries(
              drugs.map((f) => [f.id, FEATURE_BY_ID[f.id].name]),
            ),
          ),
          ok: { label: "Выбрать" },
        });
        if (!r) return;
        context.featureId = val(r, "feature");
      } else context.featureId = drugs[0]?.id;
    }
    if (operation === "use" && context.featureId === "sacredOil") {
      const r = await foundry.applications.api.DialogV2.input({
        window: { title: "Священное масло" },
        content: select(
          "weapon",
          "Оружие",
          Object.fromEntries(
            (actor.getFlag("koronus", "combatData")?.weapons || []).map((w) => [
              w.id,
              w.name,
            ]),
          ),
        ),
        ok: { label: "Применить" },
      });
      if (!r) return;
      context = { ...context, operation: "oil", weapon: val(r, "weapon") };
    }
    if (operation === "spendResource") {
      const r = await foundry.applications.api.DialogV2.input({
        window: { title: "Расход ресурса" },
        content:
          select(
            "resource",
            "Ресурс",
            Object.fromEntries(Object.keys(item.resources).map((k) => [k, k])),
          ) + input("amount", "Количество", 1, 1),
        ok: { label: "Израсходовать" },
      });
      if (!r) return;
      context.resource = val(r, "resource");
      context.amount = Number(val(r, "amount"));
    }
    if (operation === "refill") {
      const r = await foundry.applications.api.DialogV2.input({
        window: { title: "Заменить / перезарядить ресурс" },
        content: select(
          "resource",
          "Ресурс",
          Object.fromEntries(Object.keys(item.resources).map((k) => [k, k])),
        ),
        ok: { label: "Выполнить" },
      });
      if (!r) return;
      context.resource = val(r, "resource");
    }
    if (operation === "transfer") {
      const r = await foundry.applications.api.DialogV2.input({
        window: { title: "Передать предмет" },
        content: select(
          "actor",
          "Получатель",
          Object.fromEntries(
            Array.from(game.actors)
              .filter((a) => a.system.characteristics && a.id !== actor.id)
              .map((a) => [a.uuid, a.name]),
          ),
        ),
        ok: { label: "Передать" },
      });
      if (!r) return;
      context.actor = val(r, "actor");
    }
    if (["detect", "explode", "grapple", "alarmTrigger"].includes(operation)) {
      if (gameplayMode() === "narrative") {
        const c = await chooseTargetContext(actor, {
          title: item.name,
          keys:
            operation === "detect"
              ? [
                  "distance",
                  ...(item.features.some((f) => f.id === "auspex")
                    ? ["scanBlocked"]
                    : item.features.some((f) =>
                          ["voxBead", "voxCaster"].includes(f.id),
                        )
                      ? ["radioClear"]
                      : ["lineOfSight"]),
                ]
              : ["distance"],
          area: operation === "explode",
        });
        if (!c) return;
        Object.assign(context, c);
      } else {
        const target = Array.from(game.user.targets || [])[0]?.document;
        if (!target)
          throw Error("Выберите целевой токен штатным инструментом Foundry.");
        context.target = target.uuid;
      }
      if (operation === "detect") {
        const ids = item.features.map((f) => f.id);
        context.mode = ids.includes("auspex")
          ? "scanner"
          : ids.some((id) => ["voxBead", "voxCaster"].includes(id))
            ? "vox"
            : ids.includes("preysense")
              ? "thermal"
              : "night";
        if (context.mode === "scanner") {
          const r = await foundry.applications.api.DialogV2.input({
            window: { title: "Сканирование ауспиком" },
            content: checkbox(
              "unusual",
              "Необычная сигнатура: Пользование техники",
              false,
            ),
            ok: { label: "Сканировать" },
          });
          if (!r) return;
          context.unusual = yes(val(r, "unusual"));
        }
      }
    }
    if (operation === "check") {
      const ids = item.features.map((f) => f.id),
        skills = [
          ...new Set(
            item.features
              .flatMap((f) => FEATURE_BY_ID[f.id]?.effects || [])
              .filter(
                (e) => e.type === "modifier" && e.skill && e.skill !== "*",
              )
              .map((e) => e.skill),
          ),
        ],
        skill = skills.length === 1 ? skills[0] : undefined;
      const r = await askCheckContext(actor, {
        using: [ref],
        skill,
        chooseSkill: !skill,
        purpose: ids.includes("diagnostor")
          ? "diagnosis"
          : ids.includes("multikey")
            ? "lock"
            : ids.includes("orthodoxy")
              ? "religion"
              : ids.includes("autoquill")
                ? "copying"
                : "",
      });
      if (!r) return;
      context.query = {
        ...r,
        skill: r.skill || "techUse",
        stat: r.stat || "int",
        isBasic: r.isBasic,
      };
    }
    return await request(actor, null, "feature:equipment", context);
  } catch (e) {
    ui.notifications.warn(e.message);
  }
}
/** Sheet rolls are immediate unless this actor has a possible situational rule. */
export async function askSheetCheckContext(actor,defaults={}){
  const choices=originCheckOptions(actor,defaults);
  const social=defaults.stat==='fel'||['barter','charm','command','commerce','deceive','inquiry','interrogation','intimidate'].includes(defaults.skill);
  const relationships=social?talentEntries(actor).filter(t=>['связи','хорошая репутация','соперник','враг'].includes(t.base)&&t.spec):[];
  const activeGear=equipment(actor).some(i=>i.carried&&!i.damaged&&((i.equipped&&i.active)||categoryFor(i)==='tool')&&i.features?.some(f=>{
    const effects=FEATURE_BY_ID[f.id]?.effects||f.effects||[];
    return effects.some(e=>e.type==='modifier'&&(e.stat===defaults.stat||(defaults.skill&&e.skill===defaults.skill)||e.skill==='*'));
  }));
  const activeCyber=implants(actor).some(i=>i.installed&&i.status==='installed'&&i.active&&implantDefinition(i)?.effects.some(e=>e.type==='modifier'&&(e.stat===defaults.stat||(defaults.skill&&e.skill===defaults.skill)||e.skill==='*')));
  const names=new Set(talentEntries(actor).map(t=>t.base));
  const talentContext=(['t','wp'].includes(defaults.stat)&&names.has('сопротивляемость'))
    ||(['survival','tracking','wrangling'].includes(defaults.skill)&&names.has('знаток выживания'))
    ||(defaults.stat==='per'&&names.has('обостренные чувства'))
    ||(defaults.stat==='t'&&names.has('декадент'))
    ||(social&&names.has('уважаемый патент'))
    ||(social&&names.has('мастер-оратор'))
    ||(social&&names.has('двоичный диалог'))
    ||(defaults.stat==='fel'&&names.has('на крыльях гнева'))
    ||(defaults.skill==='inquiry'&&names.has('шпион'))
    ||(['inquiry','techUse','commonLore'].includes(defaults.skill)&&names.has('электропривой'));
  const psychicContext=(actor.getFlag?.('koronus','psychicState')?.casts||[]).some(c=>c.active!==false&&c.uses>0);
  const other=activeGear||activeCyber||talentContext||psychicContext;
  if(!choices.length&&!relationships.length&&!other)return {...defaults};
  if(other)return askCheckContext(actor,defaults);
  const r=await foundry.applications.api.DialogV2.input({window:{title:'Условия проверки',resizable:true},position:{width:430},
    content:`<div class="gwcs-combat-form"><p>Отметьте только обстоятельства этого броска.</p>${choices.map(c=>checkbox('origin:'+c.id,`${esc(c.label)} (${c.value>0?'+':''}${c.value})`,false)).join('')}${relationships.map((t,i)=>checkbox('relation:'+i,`${esc(t.name)} (${['соперник','враг'].includes(t.base)?'−10':'+10'})`,false)).join('')}</div>`,ok:{label:'Бросить'}});
  if(!r)return null;
  return {...defaults,...Object.fromEntries(choices.map(c=>[c.id,yes(val(r,'origin:'+c.id))])),organizations:relationships.filter((_,i)=>yes(val(r,'relation:'+i))).map(t=>t.spec)};
}

export async function askCheckContext(actor, defaults = {}) {
  const social=defaults.stat==='fel'||['barter','charm','command','commerce','deceive','inquiry','interrogation','intimidate'].includes(defaults.skill);
  const originChoices=originCheckOptions(actor,defaults);
  const items = equipment(actor).filter(
      (i) =>
        i.carried &&
        !i.damaged &&
        ((i.equipped && i.active) ||
          (categoryFor(i) === "tool" &&
            !Object.values(i.resources).some((r) => r.rate))),
    ),
    cyber = implants(actor).filter(
      (i) => i.installed && i.status === "installed" && i.active,
    ),
    ids = [
      ...equipment(actor).flatMap((i) => i.features.map((f) => f.id)),
      ...cyber.map((i) => i.profileId),
    ];
  const resistances=talentEntries(actor).filter(t=>t.base==='сопротивляемость').map(t=>t.spec);
  const resistanceField=resistances.length?select('resistance','Сопротивляемость: применимое воздействие',Object.fromEntries([['','Не применяется'],...resistances.map(s=>[s,s])]),''):'';
  const perceptionRelevant =
      defaults.stat === "per" || defaults.skill === "awareness",
    senseRelevant =
      perceptionRelevant ||
      (ids.includes("cyberSenses") &&
        ["t", "ag", "wp"].includes(defaults.stat)),
    env = environment(actor),
    lighting =
      perceptionRelevant &&
      ids.some((id) => ["preysense", "optical"].includes(id)) &&
      env.darkness === undefined;
  const relevant = (e) =>
    e.type === "modifier" &&
    (defaults.chooseSkill ||
      e.skill === "*" ||
      (defaults.skill
        ? e.skill === defaults.skill || e.stat === defaults.stat
        : e.stat === defaults.stat));
  const tools = items.filter(
    (i) =>
      categoryFor(i) === "tool" &&
      i.features.some((f) => FEATURE_BY_ID[f.id]?.effects.some(relevant)),
  );
  const purposes = { "": "Обычная" };
  if(defaults.stat==='wp')Object.assign(purposes,{fear:'Страх',pinning:'Подавление огнём',resistMindPower:'Сопротивление психосиле, воздействующей на разум',resistMindControl:'Сопротивление контролю разума',resistInterrogation:'Сопротивление допросу'});
  if(defaults.stat==='t'&&hasRuleTalent(actor,'Декадент'))purposes.addiction='Сопротивление зависимости';
  if(defaults.stat==='fel'&&hasRuleTalent(actor,'На крыльях гнева'))purposes.inspireWrath='Разжечь гнев / ненависть';
  if(defaults.skill==='inquiry'&&hasRuleTalent(actor,'Шпион'))Object.assign(purposes,{investigation:'Расследование',findDissent:'Поиск недовольных'});
  const relationships=talentEntries(actor).filter(t=>['связи','хорошая репутация','соперник','враг'].includes(t.base)&&t.spec);
  const equippedRelic=items.some(i=>i.originRelic&&i.carried&&i.equipped);
  const talentFields=(social&&relationships.length?select('organization','Организация собеседника',{'':'Не задана',...Object.fromEntries(relationships.map(t=>[t.spec,t.spec]))},''):'')+
   (['survival','tracking','wrangling'].includes(defaults.skill)&&hasRuleTalent(actor,'Знаток выживания')?checkbox('rerollSurvival','Знаток выживания: перебросить этот тест при провале',false):'')+
   (social&&hasRuleTalent(actor,'Мастер-оратор')?'<p>Мастер-оратор: речь может воздействовать на вдесятеро больше слушателей. Число слушателей определяет ведущий.</p>':'')+
   (social&&hasRuleTalent(actor,'Двоичный диалог')?checkbox('servitor','Общение с сервитором',false):'')+
   (social&&hasRuleTalent(actor,'Уважаемый патент')?checkbox('recognizesWarrant','Собеседник признаёт значение патента',false):'')+
   (hasRuleTalent(actor,'Электропривой')&&['inquiry','techUse','commonLore'].includes(defaults.skill)?checkbox('dataPort','Подключён к инфоразъёму',false):'')+
   (defaults.stat==='fel'&&equippedRelic?select('relicAudience','Реликвия: собеседник',{'':'Не применяется',imperial:'Имперские граждане или ведомства',ministorum:'Министорум',ministorumDisplayed:'Министорум; реликварий показан'},''):'');
  if (
    ids.includes("diagnostor") &&
    (defaults.skill === "medicae" || defaults.stat === "per")
  )
    purposes.diagnosis = "Определение болезни";
  if (
    ids.some((id) =>
      [
        "survivalSuit",
        "respirator",
        "filterPlugs",
        "bionicRespiratory",
      ].includes(id),
    ) &&
    defaults.stat === "t"
  )
    purposes.environment = "Противостояние среде";
  if (defaults.skill === "security") purposes.lock = "Вскрытие замка";
  if (defaults.skill === "charm") purposes.religion = "Религиозная речь";
  if (defaults.skill === "climb") purposes.descent = "Спуск по вертикали";
  if (
    ids.some((id) => ["autoquill", "memorance"].includes(id)) &&
    (defaults.skill === "trade" || defaults.chooseSkill)
  )
    purposes.copying = "Летописец";
  if (ids.includes("medical") && defaults.skill === "medicae")
    purposes.amputation = "Ампутация";
  if (ids.includes("bionicLegs") && ["s", "ag"].includes(defaults.stat))
    purposes.jump = "Прыжок";
  if (ids.includes("miu")) purposes.machineSpirit = "Общение с машинным духом";
  const opponents =
    gameplayMode() === "narrative" ? await targetChoices(actor) : [];
  const checks = featureEffects(actor, defaults).trace.flatMap(
    (t) => t.checks || [],
  );
  const r = await foundry.applications.api.DialogV2.input({
    ...featureDialog("Проверка · условия и итог"),
    content: `<div class="kor-gear-properties">${originChoices.length?'<fieldset><legend>Особенности происхождения</legend>'+originChoices.map(c=>checkbox('origin:'+c.id,`${esc(c.label)} (${c.value>0?'+':''}${c.value})`,false)).join('')+'</fieldset>':''}${talentFields}${resistanceField}${(actor.getFlag("koronus","psychicState")?.casts||[]).some(c=>c.active!==false&&c.uses>0)?checkbox("usePsychicBonus","Использовать предвиденье / совет для этого теста",false):""}${opponents.length ? "<details><summary>Противник при встречной проверке</summary>" + targetSelect([{ uuid: "", name: "Нет противника" }, ...opponents]) + "</details>" : ""}${input("modifier", "Ситуационная поправка (бонусы предметов добавятся отдельно)", defaults.modifier || 0, -60)}${Object.keys(purposes).length > 1 ? select("purpose", "Цель проверки", purposes, defaults.purpose || "") : ""}${senseRelevant ? select("sense", "Восприятие", { visual: "Зрение", hearing: "Слух", smell: "Обоняние", taste: "Вкус", touch: "Осязание", scanner: "Сканер" }, defaults.sense || "visual") : ""}${ids.includes("cyberSenses") && senseRelevant ? checkbox("sensoryAttack", "Сопротивление атаке на выбранный орган чувств", false) : ""}${lighting ? "<p>Освещённость не определена. Укажите условия для этой проверки или попросите ведущего подтвердить их.</p>" + select("lighting", "Только для этой проверки", { "": "Определяет ведущий; условный бонус пока не применяется", dark: "Темнота", light: "Нормальное освещение" }, "") : ""}${defaults.stat === "t" ? select("hazard", "Воздействие", { "": "Не задано", gas: "Газы", temperature: "Температура", vacuum: "Вакуум", water: "Вода", radiation: "Радиация", respiratoryFailure: "Отказ собственного дыхания" }, defaults.hazard || "") : ""}${defaults.chooseSkill ? select("skill", "Умение", Object.fromEntries(Object.keys(actor.system.skills || {}).map((key) => [key, CATALOG_BY_KEY[key]?.name || actor.system.skills[key].name || key])), defaults.skill || "techUse") : ""}${tools.length ? "<fieldset><legend>Используемые инструменты</legend>" + tools.map((i) => checkbox("using:" + i.ref, esc(i.name), (defaults.using || []).includes(i.ref))).join("") + "</fieldset>" : ""}${cyber
      .filter((i) =>
        [
          "miu",
          "manipulator",
          "medical",
          "utility",
          "memorance",
          "augurArray",
        ].includes(i.profileId),
      )
      .map((i) =>
        checkbox(
          "implant:" + i.id,
          "Использовать: " + esc(i.name),
          (defaults.usingImplants || []).includes(i.id),
        ),
      )
      .join(
        "",
      )}${ids.includes("bionicArm") ? select("limb", "Работающая рука", { "": "Не относится к рукам", leftArm: "Левая", rightArm: "Правая", both: "Обе" }, "") + checkbox("fineWork", "Тонкая работа / аккуратность", false) : ""}${ids.includes("bionicRespiratory") ? checkbox("physicalEffort", "Проверка связана с физическим усилием", false) : ""}${ids.includes("scribe") ? checkbox("investigation", "Следственная проверка", false) : ""}${ids.includes("memorance") ? checkbox("recordRelevant", "Сохранённая запись действительно помогает", false) + checkbox("social", "Социальная проверка", false) : ""}${ids.includes("almanac") ? checkbox("astromantic", "Сведения альманаха применимы", false) : ""}${ids.includes("autoquill") ? checkbox("trainedSpeciality", "Специализация Летописец изучена", false) : ""}${checks.length ? "<details><summary>Почему работают особенности</summary>" + checks.map((c) => "<p>" + esc(conditionMessage(c)) + "</p>").join("") + "</details>" : ""}</div>`,
    ok: { label: "Бросить" },
  });
  if (!r) return null;
  const limb = val(r, "limb"),
    light = val(r, "lighting");
  return {
    ...defaults,
    ...Object.fromEntries(originChoices.map(c=>[c.id,yes(val(r,'origin:'+c.id))])),
    organization:val(r,'organization')||'',servitor:yes(val(r,'servitor')),dataPort:yes(val(r,'dataPort')),recognizesWarrant:yes(val(r,'recognizesWarrant')),
    usePsychicBonus:[true,"on","true"].includes(val(r,"usePsychicBonus")),rerollSurvival:yes(val(r,'rerollSurvival')),
    modifier: Math.max(-60, Math.min(60, Number(val(r, "modifier")) || 0)),
    purpose: val(r, "purpose") || defaults.purpose || "",
    sense: val(r, "sense") || defaults.sense || "",
    sensoryAttack: yes(val(r, "sensoryAttack")),
    resistance: val(r,'resistance')||'',
    hazard: val(r, "hazard") || "",
    environmentTest:
      val(r, "purpose") === "environment" || defaults.environmentTest,
    environmentOverrides: light ? { darkness: light === "dark" } : {},
    conditionDeclaration: light ? { scope: "check", by: game.user.id } : null,
    limbs: limb === "both" ? ["leftArm", "rightArm"] : limb ? [limb] : [],
    fineWork: yes(val(r, "fineWork")),
    physicalEffort: yes(val(r, "physicalEffort")),
    investigation: yes(val(r, "investigation")),
    recordRelevant: yes(val(r, "recordRelevant")),
    social: yes(val(r, "social"))||!!val(r,'relicAudience'),
    relicAudience:val(r,'relicAudience')||'',
    astromantic: yes(val(r, "astromantic")),
    trainedSpeciality: yes(val(r, "trainedSpeciality")),
    targetUuid:
      gameplayMode() === "narrative"
        ? val(r, "target") || undefined
        : Array.from(game.user.targets || [])[0]?.document?.uuid,
    using: tools.filter((i) => yes(val(r, "using:" + i.ref))).map((i) => i.ref),
    usingImplants: cyber
      .filter((i) => yes(val(r, "implant:" + i.id)))
      .map((i) => i.id),
    skill: defaults.chooseSkill
      ? val(r, "skill") || defaults.skill
      : defaults.skill,
  };
}
export function modifierExplanation(result, verbose = false) {
  const active = result.applied.map(
    (e) => `${e.sourceName}: ${e.value >= 0 ? "+" : ""}${e.value}`,
  );
  const reasons = result.trace
    .filter((t) => !t.active)
    .map((t) => `${t.source}: ${t.reason}`);
  return [
    ...active,
    ...(verbose
      ? reasons
      : reasons.filter((r) => /темнот|исчерпан|болезн|цель проверки/i.test(r))),
  ]
    .map(esc)
    .join("<br>");
}
export async function equipmentControls(actor) {
  const r = await foundry.applications.api.DialogV2.input({
    ...featureDialog("Условия среды и эффекты"),
    content:
      select(
        "operation",
        "Действие",
        {
          confirmCondition: "Подтвердить освещение: токен / регион / срок",
          environment: "Настроить среду и решения ведущего",
          advance: "Перевести игровое время",
          hazard: "Проверить воздействие среды",
          fall: "Падение / безопасный спуск",
          frenzy: "Впасть в Неистовство",
          calm: "Завершить Неистовство вне боя",
          move: "Передвижение к точке",
        },
        "environment",
      ) +
      select(
        "moveMode",
        "Передвижение",
        { half: "Частичное", full: "Полное", charge: "Натиск", run: "Бег" },
        "full",
      ) +
      checkbox("sprint", "Использовать Спринт при беге", false) +
      input("seconds", "Секунд игрового времени", 60) +
      input("height", "Высота падения, м", 10) +
      select(
        "hazard",
        "Воздействие",
        {
          gas: "Газ",
          temperature: "Температура",
          vacuum: "Вакуум",
          water: "Вода",
          radiation: "Радиация",
          respiratoryFailure: "Отказ собственного дыхания",
        },
        "gas",
      ) +
      input("modifier", "Модификатор сопротивления", 0, -60) +
      '<label>Урон при провале (задаёт ведущий по источнику опасности)<input name="damage" value="0"></label>',
    ok: { label: "Выполнить" },
  });
  if (!r) return;
  const op = val(r, "operation");
  if (op === "confirmCondition")
    return confirmLighting(actor);
  if (op === "environment")
    return editEnvironment(actor);
  if (op === "move" && gameplayMode() === "narrative") {
    const c = await chooseTargetContext(actor, {
      title: "Передвижение без карты",
      keys: ["distance", "elevation"],
      self: true,
    });
    if (!c) return;
    return request(actor, null, "feature:equipment", {
      ...c,
      operation: "move",
      moveMode: val(r, "moveMode"),
      sprint: yes(val(r, "sprint")),
    });
  }
  if (op === "move") {
    const target = Array.from(game.user.targets || [])[0]?.document;
    if (!target)
      return ui.notifications.warn(
        "Выберите целевой токен как точку назначения.",
      );
    return request(actor, null, "feature:equipment", {
      operation: "move",
      target: target.uuid,
      moveMode: val(r, "moveMode"),
      sprint: yes(val(r, "sprint")),
    });
  }
  try {
    return await request(actor, null, "feature:equipment", {
      operation: op,
      seconds: Number(val(r, "seconds")),
      height: Number(val(r, "height")),
      hazard: val(r, "hazard"),
      modifier: Number(val(r, "modifier")),
      damage: String(val(r, "damage")),
    });
  } catch (e) {
    ui.notifications.warn(e.message);
  }
}
export async function editEnvironment(actor) {
  if (!game.user.isGM)
    return ui.notifications.warn(
      "Условия сцены и суммирование задаёт ведущий.",
    );
  const token = actor.token || actor.getActiveTokens?.()[0]?.document,
    scene = token?.parent;
  if (!scene) return ui.notifications.warn("Разместите токен на сцене.");
  const sources = {
    scene: "Вся сцена",
    token: "Только токен",
    ...Object.fromEntries(
      Array.from(scene.regions || []).map((r) => [
        "region:" + r.id,
        "Регион: " + r.name,
      ]),
    ),
    ...Object.fromEntries(
      Array.from(scene.walls || []).map((w) => [
        "wall:" + w.id,
        "Стена: " + w.id,
      ]),
    ),
  };
  const choose = await foundry.applications.api.DialogV2.input({
    window: { title: "Где задать условия" },
    content: select("source", "Область", sources, "scene"),
    ok: { label: "Открыть" },
  });
  if (!choose) return;
  const key = val(choose, "source");
  if (key.startsWith("wall:")) {
    const wall = scene.walls.get(key.slice(5));
    const r = await foundry.applications.api.DialogV2.input({
      window: { title: "Препятствие для сканера" },
      content: `<label>Толщина в метрах (пусто — неизвестна)<input name="thickness" type="number" min="0" step="0.1" value="${wall.getFlag("koronus", "thickness") ?? ""}"></label>${checkbox("blocking", "Особо прочная преграда", wall.getFlag("koronus", "scannerBlocking"))}${checkbox("transparent", "Прозрачно для сканера", wall.getFlag("koronus", "scannerTransparent"))}`,
      ok: { label: "Сохранить" },
    });
    if (r)
      await wall.update({
        "flags.koronus.thickness":
          val(r, "thickness") === "" ? null : Number(val(r, "thickness")),
        "flags.koronus.scannerBlocking": yes(val(r, "blocking")),
        "flags.koronus.scannerTransparent": yes(val(r, "transparent")),
      });
    return;
  }
  const doc =
      key === "scene"
        ? scene
        : key === "token"
          ? token
          : scene.regions.get(key.slice(7)),
    current = doc.getFlag("koronus", "environment") || {};
  const flags = [
    "darkness",
    "temperature",
    "vacuum",
    "gas",
    "radiation",
    "water",
    "metal",
    "radioClear",
    "respiratoryFailure",
    "cover",
  ];
  const groups = [
      ...new Set(
        [
          ...Object.keys(actor.system.skills || {}),
          "ws",
          "bs",
          "s",
          "t",
          "ag",
          "int",
          "per",
          "wp",
          "fel",
        ]
          .map((k) => "test:" + k)
          .concat(
            FEATURES.flatMap((d) => d.effects || [])
              .filter((e) => e.type === "modifier" && e.group)
              .map((e) => e.group),
            ["withdrawal:s", "withdrawal:t", "withdrawal:ag", "withdrawal:per"],
          ),
      ),
    ],
    stack = actor.getFlag("koronus", "featureStackRules") || {},
    context = actor.getFlag("koronus", "equipmentContext") || {};
  const r = await foundry.applications.api.DialogV2.input({
    ...featureDialog("Окружение · " + doc.name),
    content: `<div class="kor-gear-properties">${flags.map((k) => select(k, { darkness: "Темнота", temperature: "Вредная температура", vacuum: "Вакуум", gas: "Токсичный газ", radiation: "Радиация", water: "Под водой", metal: "Металлическая опора", radioClear: "Чистый радиоканал", respiratoryFailure: "Отказ собственного дыхания", cover: "Укрытие (для региона)" }[k], { "": "Неизвестно / наследовать", true: "Да", false: "Нет" }, current[k] === undefined ? "" : String(current[k]))).join("")}<h4>Автоматические воздействия (профиль опасности задаёт ведущий)</h4>${["gas", "temperature", "radiation", "water", "vacuum", "respiratoryFailure"].map((h) => `<fieldset><legend>${h}</legend>${checkbox("hazard:" + h, "Выполнять проверку при входе и по времени", !!current.hazards?.[h])}${input("interval:" + h, "Интервал, сек", current.hazards?.[h]?.interval || 60, 1)}${input("mod:" + h, "Поправка Выносливости", current.hazards?.[h]?.modifier || 0, -60)}<label>Урон при провале<input name="damage:${h}" value="${esc(current.hazards?.[h]?.damage || "0")}"></label>${checkbox("ignoreT:" + h, "Урон игнорирует БВ", current.hazards?.[h]?.ignoreToughness)}</fieldset>`).join("")}${select("gravity", "Гравитация", { "": "Неизвестно", normal: "Обычная", low: "Низкая", zero: "Невесомость" }, current.gravity || "")}${checkbox("powerArmor", "Поверх синтекожи — силовая броня", context.powerArmor)}${checkbox("jumpTrained", "Изучено Пилотирование (Прыжковый ранец)", context.jumpTrained)}${select("movementSource", "Режим передвижения", { "": "Автоматически (только один источник)", highest: "Наибольшая скорость — решение ведущего", ...Object.fromEntries(equipment(actor).map((i) => [i.ref, i.name])) }, actor.getFlag("koronus", "featureMovementSource") || "")}<h4>Суммирование разных источников (решение ведущего)</h4>${groups.map((g) => select(g, g, { "": "Запрашивать решение", sum: "Складывать", highest: "Только наибольший" }, stack[g] || "")).join("")}<h4>Штрафы от ран, уже включённые в модификаторы характеристик</h4>${["s", "t", "ag", "per", "ws", "bs", "int", "wp", "fel"].map((k) => input("injury:" + k, k, actor.getFlag("koronus", "injuryModifiers")?.[k] || 0, -100)).join("")}</div>`,
    ok: { label: "Сохранить условия" },
  });
  if (!r) return;
  const patch = {};
  for (const k of [...flags, "gravity"]) {
    const v = val(r, k);
    patch[`flags.koronus.environment.${v === "" ? "-=" + k : k}`] =
      v === "" ? null : k === "gravity" ? v : v === "true";
  }
  const hazards = {};
  for (const h of [
    "gas",
    "temperature",
    "radiation",
    "water",
    "vacuum",
    "respiratoryFailure",
  ])
    if (yes(val(r, "hazard:" + h)))
      hazards[h] = {
        interval: Math.max(1, Number(val(r, "interval:" + h)) || 60),
        modifier: Math.max(-60, Math.min(60, Number(val(r, "mod:" + h)) || 0)),
        damage: String(val(r, "damage:" + h) || "0"),
        ignoreToughness: yes(val(r, "ignoreT:" + h)),
      };
  patch["flags.koronus.environment.hazards"] = hazards;
  for (const h of Object.keys(current.hazards || {}))
    if (!hazards[h]) patch["flags.koronus.environment.hazards.-=" + h] = null;
  await doc.update(patch);
  await actor.setFlag(
    "koronus",
    "featureMovementSource",
    val(r, "movementSource") || "",
  );
  await actor.setFlag("koronus", "equipmentContext", {
    powerArmor: yes(val(r, "powerArmor")),
    jumpTrained: yes(val(r, "jumpTrained")),
  });
  await actor.setFlag(
    "koronus",
    "featureStackRules",
    Object.fromEntries(groups.map((g) => [g, val(r, g) || "ask"])),
  );
  await actor.setFlag(
    "koronus",
    "injuryModifiers",
    Object.fromEntries(
      ["s", "t", "ag", "per", "ws", "bs", "int", "wp", "fel"].map((k) => [
        k,
        Math.min(0, Number(val(r, "injury:" + k)) || 0),
      ]),
    ),
  );
}

export async function confirmLighting(actor) {
  if (!game.user.isGM)
    return ui.notifications.warn("Условия подтверждает ведущий.");
  const token = actor.token || actor.getActiveTokens?.()[0]?.document;
  if (!token) return;
  const r = await foundry.applications.api.DialogV2.input({
    ...featureDialog("Подтверждение освещения · область и срок"),
    content:
      select(
        "scope",
        "Область",
        { token: "Этот токен", region: "Регион сцены" },
        "token",
      ) +
      select(
        "region",
        "Регион",
        Object.fromEntries(
          Array.from(token.parent.regions || []).map((r) => [r.id, r.name]),
        ),
        "",
      ) +
      select(
        "darkness",
        "Освещение",
        {
          true: "Темнота",
          false: "Нормальное освещение",
          clear: "Снять ручное подтверждение",
        },
        "true",
      ) +
      input("seconds", "Срок в секундах; 0 — до явного изменения", 60, 0),
    ok: { label: "Подтвердить" },
  });
  if (r)
    return request(actor, null, "feature:equipment", {
      operation: "confirmCondition",
      scope: val(r, "scope"),
      regionId: val(r, "region"),
      confirmationId: "lighting:" + token.uuid,
      clear: val(r, "darkness") === "clear",
      values: { darkness: val(r, "darkness") === "true" },
      seconds: Number(val(r, "seconds")),
    });
}
