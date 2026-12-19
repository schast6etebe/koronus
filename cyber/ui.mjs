import {gameplayMode} from "../play/mode.mjs";
import { chooseTargetContext } from "../play/target-ui.mjs";
import { narrativeWeaponContext } from "../play/weapon-ui.mjs";
import { record } from "../weapons/runtime.mjs";
import {IMPLANTS,IMPLANT_BY_ID} from "./catalog.mjs";
import {implants,useIssues} from "./model.mjs";
import { acquireImplant, saveImplant } from "./runtime.mjs";
import { request } from "../weapons/runtime.mjs";
import { featureDialog } from "../features/dialog.mjs";
import { askCheckContext } from "../features/ui.mjs";
import { equipment } from "../features/model.mjs";
const esc = (s) => foundry.utils.escapeHTML(String(s ?? "")),
  val = (r, k) => r?.get?.(k) ?? r?.object?.[k] ?? r?.[k],
  yes = (v) => [true, "on", "true"].includes(v);
const select = (key, label, choices, current) =>
  `<label>${label}<select name="${key}">${Object.entries(choices)
    .map(
      ([id, name]) =>
        `<option value="${esc(id)}" ${id === current ? "selected" : ""}>${esc(name)}</option>`,
    )
    .join("")}</select></label>`;
const check = (id, label, value = false) =>
  `<label><input type="checkbox" name="${id}" ${value ? "checked" : ""}> ${label}</label>`;
const locations = {
  leftArm: "Левая рука",
  rightArm: "Правая рука",
  leftEye: "Левый глаз",
  rightEye: "Правый глаз",
  shoulder: "Плечо",
  back: "Спина",
  chest: "Грудь",
};
export async function chooseImplant(actor) {
  return foundry.applications.api.DialogV2.wait({
    ...featureDialog("Аугментика · базовая книга и Сквозь шторм"),
    content: `<label>Поиск импланта<input type="search" data-implant-search placeholder="Название или книга"></label><div class="kor-catalog-list">${IMPLANTS.map((d) => `<button type="button" data-implant-profile="${d.id}" data-search="${esc(`${d.name} ${d.source.book}`.toLocaleLowerCase('ru'))}" title="${esc(d.descriptionRu)}"><b>${d.name}</b><small>${esc(d.descriptionRu)} · ${esc(d.source.book)}${d.source.page?` · стр. ${d.source.page}`:''}${d.source.table?` · табл. ${d.source.table}`:''}</small></button>`).join("")}</div>`,
    buttons: [{ action: "close", label: "Закрыть" }],
    render: (_e, dialog) => {
      const search=dialog.element.querySelector('[data-implant-search]');
      search?.addEventListener('input',()=>{const q=search.value.trim().toLocaleLowerCase('ru');for(const row of dialog.element.querySelectorAll('[data-implant-profile]'))row.hidden=!row.dataset.search.includes(q);});
      for (const b of dialog.element.querySelectorAll("[data-implant-profile]"))
        b.addEventListener("click", async () => {
          b.disabled = true;
          try {
            const d = IMPLANT_BY_ID[b.dataset.implantProfile],
              params = await implantParameters(actor, d);
            if (params === null) {
              b.disabled = false;
              return;
            }
            const item = await acquireImplant(actor, d.id);
            await saveImplant(actor, { ...item, ...params });
            await dialog.close();
          } catch (e) {
            ui.notifications.error(e.message);
            b.disabled = false;
          }
        });
    },
  });
}
async function implantParameters(actor, d, item = { parameters: {} }) {
  if (
    !d.quality &&
    !d.location &&
    !d.sense &&
    !d.options &&
    !d.weaponLink &&
    !d.signal &&
    !d.restriction
  )
    return {};
  const r = await foundry.applications.api.DialogV2.input({
    ...featureDialog(d.name + " · параметры"),
    content: `<div class="kor-gear-properties"><p>${esc(d.descriptionRu)}</p>${d.quality ? select("quality", "Качество", { poor: "Низкое", common: "Среднее", good: "Хорошее", best: "Высшее" }, item.quality || "common") : ""}${d.location ? select("location", "Место установки", Object.fromEntries(d.location.map((k) => [k, locations[k]])), item.location || d.location[0]) : ""}${d.sense ? select("sense", "Орган чувств", { visual: "Зрение", hearing: "Слух", smell: "Обоняние", taste: "Вкус", touch: "Осязание" }, item.parameters.sense || "visual") : ""}${d.options ? check("nightVision", "Ночное зрение", item.parameters.nightVision) + check("photoVisor", "Фотовизор", item.parameters.photoVisor) + check("scope", "Оптический прицел", item.parameters.scope) + check("vox", "Вокс-бусина (слух)", item.parameters.vox) : ""}${d.signal ? select("signal", "Единственный сигнал низкокачественного комплекса", { heat: "Тепло", radiation: "Радиация", electromagnetic: "Электромагнитные волны" }, item.parameters.signal || "heat") : ""}${d.weaponLink ? select("weaponId", "Подключённое стрелковое оружие", Object.fromEntries((actor.getFlag("koronus", "combatData")?.weapons || []).filter((w) => w.kind === "ranged").map((w) => [w.id, w.name])), item.parameters.weaponId || "") : ""}${d.restriction ? `<label>Запрет<input name="restriction" value="${esc(item.parameters.restriction)}"></label>${select("restrictionRegionId", "Не покидать регион (необязательно)", { "": "Смысловой запрет подтверждает ведущий", ...Object.fromEntries(Array.from((gameplayMode() === "narrative" ? null : actor.token || actor.getActiveTokens?.()[0]?.document)?.parent?.regions || []).map((r) => [r.id, r.name])) }, item.parameters.restrictionRegionId || "")}${select("punishment", "Последствие", { unconscious: "Беспамятство", death: "Смерть" }, item.parameters.punishment || "unconscious")}` : ""}</div>`,
    ok: { label: "Сохранить" },
  });
  if (!r) return null;
  const p = { ...item.parameters };
  for (const k of [
    "sense",
    "signal",
    "weaponId",
    "restriction",
    "punishment",
    "restrictionRegionId",
  ])
    if (val(r, k) !== undefined) p[k] = val(r, k);
  for (const k of ["nightVision", "photoVisor", "scope", "vox"])
    if (d.options) p[k] = yes(val(r, k));
  if (d.id === "cyberSenses") {
    if (p.sense !== "visual") {
      p.nightVision = false;
      p.photoVisor = false;
      p.scope = false;
    }
    if (p.sense !== "hearing") p.vox = false;
  }
  return {
    quality: val(r, "quality") || item.quality || (d.mech ? "good" : "common"),
    location: val(r, "location") || item.location || "",
    parameters: p,
  };
}
export async function editImplant(actor, id) {
  const i = implants(actor).find((i) => i.id === id),
    d = IMPLANT_BY_ID[i?.profileId];
  if (!i) return;
  if (!d) {
    const r = await foundry.applications.api.DialogV2.input({
      ...featureDialog("Сохранённая прежняя запись"),
      content: `<p>${esc(i.name)}: ${esc(i.notes)}</p><p>Профиль и факт установки нельзя достоверно определить из старых произвольных особенностей. Выберите модель; старая запись останется в данных.</p>${select("profile", "Модель", Object.fromEntries(IMPLANTS.map((d) => [d.id, d.name])), IMPLANTS[0].id)}`,
      ok: { label: "Назначить модель" },
    });
    if (r) {
      const d = IMPLANT_BY_ID[val(r, "profile")],
        p = await implantParameters(actor, d);
      if (p !== null) await saveImplant(actor, { ...i, ...p, profileId: d.id });
    }
    return;
  }
  const p = await implantParameters(actor, d, i);
  if (p !== null) await saveImplant(actor, { ...i, ...p });
}
const labels = {
  acquired: "Приобретён · не установлен",
  installing: "Операция / восстановление",
  installed: "Установлен · исправен",
  damaged: "Установлен · повреждён",
  disabled: "Выведен из строя",
};
const action = (i, op, label, reason = "") =>
  `<button type="button" data-action="gwCyberAction" data-id="${i.id}" data-operation="${op}" ${reason ? "disabled" : ""} title="${esc(reason || label)}">${label}</button>`;
export function cyberPanel(actor, edit = true) {
  return `<div class="gwcs-combat-toolbar"><button type="button" data-action="gwCyberAdd">Выбрать имплант</button>${game.user.isGM ? '<button type="button" data-action="gwCyberContext">Условия установки</button>' : ""}</div><div class="kor-cyber-list">${
    implants(actor)
      .map((i) => {
        const d = IMPLANT_BY_ID[i.profileId],
          issues = useIssues(
            actor,
            d?.id === "augurArray" ? { ...i, active: true } : i,
          ),
          reason = issues.join(" ");
        return `<article class="kor-cyber-card"><h4>${esc(i.name)}</h4><b>${labels[i.status]}</b>${d ? `<p title="${esc(d.descriptionRu)}">${esc(d.descriptionRu)}</p><small>Rogue Trader, стр. ${d.source.page}${d.quality ? " · " + { poor: "Низкое", common: "Среднее", good: "Хорошее", best: "Высшее" }[i.quality] : ""}${i.location ? " · " + locations[i.location] : ""}</small>` : `<p>${esc(i.notes)}</p>`}${reason ? `<p class="kor-feature-reason">${esc(reason)}</p>` : ""}${edit ? `<div class="kor-cyber-actions">${!i.installed && i.status !== "installing" ? action(i, "install", "Установить") : ""}${i.installed && d?.active && (d.id !== "augurArray" || i.active) ? action(i, "activate", i.active ? "Выключить" : "Активировать") : ""}${i.installed && d?.action === "weapon" ? action(i, "weapon", "Выстрел", reason) : ""}${i.installed && d?.weapon && d.action !== "weapon" ? action(i, "weapon", "Атаковать", reason) : ""}${i.installed && d?.action === "scan" ? action(i, "scan", "Сканировать", reason) : ""}${i.installed && ["miu", "manipulator", "medical", "utility", "memorance", "calculus", "scribe", "heightened"].includes(d?.id) ? action(i, "check", "Проверка с имплантом", reason) : ""}${i.installed && d?.id === "medical" ? action(i, "stopBleeding", "Остановить кровотечение", reason) + action(i, "load", "Загрузить инъектор", reason) + action(i, "unload", "Освободить инъектор", reason) + action(i, "inject", "Ввести препарат", reason) : ""}${i.installed && d?.id === "utility" ? action(i, "censer", "Кадило · 1 ЧД", reason) + action(i, "loadOil", "Заправить масло", reason) + action(i, "oil", "Священное масло · " + (i.resources.oil?.value || 0) + "/6", reason) : ""}${i.installed && d?.id === "manipulator" ? action(i, "grip", i.parameters.gripping ? "Отпустить опору" : "Захватить опору", reason) : ""}${i.installed && d?.id === "memorance" ? action(i, "record", i.parameters.recording ? "Остановить запись" : "Записывать", reason) + action(i, "recall", "Вспомнить", reason) : ""}${i.installed && d?.id === "locator" ? action(i, "locate", "Местоположение", reason) : ""}${i.installed && d?.id === "voxImplant" ? action(i, "vox", "Связаться", reason) : ""}${game.user.isGM && i.installed && d?.id === "interlock" ? action(i, "interlock", "Подтвердить нарушение запрета") : ""}</div><details><summary>Модель и обслуживание</summary><button type="button" data-action="gwCyberEdit" data-id="${i.id}">${d ? "Параметры модели" : "Назначить модель прежней записи"}</button>${(i.status === "installing" ? action(i, "complete", "Завершить операцию") : "") + action(i, "state", "Повреждение / ремонт / снятие") + `<button type="button" data-action="gwItemDelete" data-group="cyber" data-id="${i.id}" title="Удалить имплант из листа"><i class="fa-solid fa-trash"></i> Удалить</button>` + (game.user.isGM && ["bionicArm", "bionicLegs"].includes(d?.id) ? action(i, "critical", "Критический эффект") : "")}</details>` : ""}</article>`;
      })
      .join("") ||
    "<p>Выберите конкретную модель из таблицы 5-16. Приобретение не означает установку.</p>"
  }</div>`;
}
export async function cyberUiAction(actor, id, operation) {
  try {
    const item = implants(actor).find((i) => i.id === id),
      d = IMPLANT_BY_ID[item?.profileId],
      c = { implant: id, operation };
    if (operation === "install") {
      const r = await foundry.applications.api.DialogV2.input({
        ...featureDialog("Установка · " + item.name),
        content: `<p>${esc(d.descriptionRu)}</p>${check("specialist", "Есть специалист и необходимые условия")}${check("replace", "Заменить имплант в занятой части тела")}${d.mech ? check("heretek", "Разрешена еретическая установка вне Механикус") : ""}${check("immediate", "Операция уже завершена / подготовка персонажа")}${d.irreversible ? "<p>Кортикальная операция имеет необратимые последствия. Броски и изменения сохранятся однократно.</p>" : ""}`,
        ok: { label: "Подтвердить операцию" },
      });
      if (!r) return;
      for (const k of ["specialist", "replace", "heretek", "immediate"])
        c[k] = yes(val(r, k));
    }
    if (operation === "state") {
      const r = await foundry.applications.api.DialogV2.input({
        window: { title: "Состояние импланта" },
        content: select(
          "state",
          "Состояние",
          {
            installed: "Отремонтирован / функционирует",
            damaged: "Повреждён",
            disabled: "Выведен из строя",
            acquired: "Снят / не установлен",
          },
          item.status,
        ),
        ok: { label: "Применить" },
      });
      if (!r) return;
      c.state = val(r, "state");
    }
    if (operation === "critical") {
      const r = await foundry.applications.api.DialogV2.input({
        window: { title: "Критический эффект бионики" },
        content: select(
          "outcome",
          "Эффект по таблице",
          {
            disabled: "Кровопотеря / неподходящий эффект → отказ конечности",
            death: "Летальный эффект → смерть владельца",
          },
          "disabled",
        ),
        ok: { label: "Применить" },
      });
      if (!r) return;
      c.lethal = val(r, "outcome") === "death";
    }
    if (
      ["weapon", "scan", "stopBleeding", "inject", "vox", "grip"].includes(
        operation,
      ) &&
      !(operation === "grip" && item.parameters.gripping)
    ) {
      if (gameplayMode() === "narrative") {
        const next =
          operation === "weapon"
            ? await narrativeWeaponContext(
                actor,
                record(actor).weapons.find(
                  (w) => w.id === item.parameters.weaponId,
                ) || {},
                "attack",
              )
            : await chooseTargetContext(actor, {
                title: item.name,
                keys: [
                  "distance",
                  ...(operation === "scan"
                    ? [
                        item.profileId === "augurArray"
                          ? "scanBlocked"
                          : "lineOfSight",
                      ]
                    : operation === "vox"
                      ? ["radioClear"]
                      : operation === "grip"
                        ? ["anchorAvailable"]
                        : []),
                ],
                self: operation === "inject",
              });
        if (!next) return;
        Object.assign(c, next);
        if (operation === "inject" && c.target === actor.uuid) delete c.target;
      } else {
        const t = Array.from(game.user.targets || [])[0]?.document;
        if (!t)
          throw Error("Назначьте целевой токен штатным инструментом Foundry.");
        c.target = t.uuid;
      }
    }
    if (operation === "censer" && gameplayMode() === "narrative") {
      const next = await chooseTargetContext(actor, {
        title: "Кадило · живые существа в 2 м",
        self: true,
        keys: [],
        area: true,
      });
      if (!next) return;
      Object.assign(c, next);
    }
    if (operation === "scan") {
      c.signal = item.parameters.signal;
    }
    if (["load", "inject", "unload"].includes(operation)) {
      const r = await foundry.applications.api.DialogV2.input({
        window: { title: "Шесть инъекторов" },
        content:
          select(
            "slot",
            "Инъектор",
            Object.fromEntries(
              Array.from({ length: 6 }, (_, n) => [
                String(n),
                `${n + 1}: ${item.parameters.injectors?.[n] || "пусто"}`,
              ]),
            ),
            "0",
          ) +
          (operation === "load"
            ? select(
                "itemRef",
                "Препарат",
                Object.fromEntries(
                  equipment(actor)
                    .filter((i) => i.resources.doses?.value > 0)
                    .map((i) => [i.ref, i.name]),
                ),
                "",
              )
            : ""),
        ok: { label: operation === "load" ? "Загрузить" : "Ввести" },
      });
      if (!r) return;
      c.slot = Number(val(r, "slot"));
      c.itemRef = val(r, "itemRef");
    }
    if (operation === "loadOil") {
      const r = await foundry.applications.api.DialogV2.input({
        window: { title: "Заправить до шести впрыскивателей" },
        content:
          select(
            "itemRef",
            "Имеющиеся дозы масла",
            Object.fromEntries(
              equipment(actor)
                .filter(
                  (i) =>
                    i.features.some((f) => f.id === "sacredOil") &&
                    i.resources.doses?.value > 0,
                )
                .map((i) => [i.ref, i.name]),
            ),
          ) +
          '<label>Доз<input name="amount" type="number" min="1" max="6" value="1"></label>',
        ok: { label: "Заправить" },
      });
      if (!r) return;
      c.itemRef = val(r, "itemRef");
      c.amount = Number(val(r, "amount"));
    }
    if (operation === "oil") {
      const r = await foundry.applications.api.DialogV2.input({
        window: { title: "Впрыскиватель масла" },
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
      c.weapon = val(r, "weapon");
    }
    if (operation === "check") {
      const skill =
        d.id === "medical"
          ? "medicae"
          : d.id === "utility" || d.id === "miu"
            ? "techUse"
            : undefined;
      c.query = await askCheckContext(actor, {
        skill,
        stat: skill ? "int" : "per",
        chooseSkill: !skill,
        usingImplants: [id],
      });
      if (!c.query) return;
    }
    if (operation === "recall") {
      const r = await foundry.applications.api.DialogV2.input({
        window: { title: "Мнемоник" },
        content: check("detail", "Сложная деталь: нужна проверка Интеллекта"),
        ok: { label: "Вспомнить" },
      });
      if (!r) return;
      c.detail = yes(val(r, "detail"));
    }
    await request(actor, null, "feature:cyber", c);
  } catch (e) {
    ui.notifications.warn(e.message);
  }
}
export async function cyberContext(actor) {
  if (!game.user.isGM) return;
  const old = actor.getFlag("koronus", "cyberContext") || {},
    r = await foundry.applications.api.DialogV2.input({
      window: { title: "Условия кибернетики" },
      content:
        check(
          "mechanicus",
          "Персонаж принадлежит Адептус Механикус",
          old.mechanicus,
        ) +
        check(
          "nonLiving",
          "Неживое существо (не затрагивается дыхательным дымом)",
          old.nonLiving,
        ),
      ok: { label: "Сохранить" },
    });
  if (r)
    await actor.setFlag("koronus", "cyberContext", {
      ...old,
      mechanicus: yes(val(r, "mechanicus")),
      nonLiving: yes(val(r, "nonLiving")),
    });
}
