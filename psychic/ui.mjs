import {disciplineSourceText,powerSourceText} from './discipline-sources.mjs';
import {confirmedOriginChoice} from '../origins/catalog.mjs';
import {
  POWERS,
  POWER_BY_ID,
  DISCIPLINES,
  ACTION_LABELS,
  TEST_LABELS,
  powerOf,
  ASTROPATHY,
} from "./catalog.mjs";
import {
  psychicState,
  psychicProfile,
  activeCasts,
  powerLevel,
  learningErrors,
  mastery,
} from "./model.mjs";
import { learned } from "./catalog.mjs";
import {ASTROPATH_SHIP_ACTIONS} from './storm-ship-actions.mjs';
import {ASTROPATH_NAVIS_ACTIONS} from './astropath-space.mjs';
import {SURGE} from './waaagh-tables.mjs';
import {hasTalent} from '../talents/model.mjs';
import { request, serial, processRequest } from "../weapons/runtime.mjs";
import { featureDialog } from "../features/dialog.mjs";
import {gameplayMode} from "../play/mode.mjs";
import {
  formValue,
  targetChoices,
  conditionFields,
  readConditions,
} from "../play/target-ui.mjs";
import { narrativeRelation, actorDocument } from "../play/narrative.mjs";
const esc = (s) => foundry.utils.escapeHTML(String(s ?? ""));
const yes = (x) => [true, "true", "on"].includes(x);
const select = (name, label, options) =>
  `<label>${esc(label)}<select name="${name}">${Object.entries(options)
    .map(([v, t]) => `<option value="${esc(v)}">${esc(t)}</option>`)
    .join("")}</select></label>`;
const number = (name, label, value = 0) =>
  `<label>${esc(label)}<input name="${name}" type="number" step="any" value="${value}"></label>`;
const check = (name, label, checked = false) =>
  `<label><input name="${name}" type="checkbox" ${checked ? "checked" : ""}> ${esc(label)}</label>`;
function rulesText(p) {
  const range =
    p.range == null
      ? "по описанию"
      : p.range === 0
        ? "на себя"
        : `${p.range}${p.fixedRange ? "" : " × ПР"} м`;
  return `${p.description}\n${requirementsText(p)}\n${ACTION_LABELS[p.action]} · ${TEST_LABELS[p.test]}. Дальность: ${range}. Длительность: ${p.duration}.\n${p.conditions}`;
}
export function requirementsText(p) {
  const forUse = [`исходный ПР от ${p.minimumPR}`];
  if (p.soulBound) forUse.push("Связывание душ с Императором");
  if (p.test === "psyniscience") forUse.push("изученное умение «Психическое чутьё»");
  const forLearning = [`дисциплина «${DISCIPLINES[p.discipline]}»`,
    ...p.prerequisites.map((id) => `приём «${POWER_BY_ID[id]?.name || id}»`)];
  return `Для применения: ${forUse.join(", ")}. Для изучения по книге (справочно): ${forLearning.join(", ")}. Стоимость: ${p.cost} ОО (справочно, опыт не списывается).`;
}
export const sendPsychic = async (a, c) => {
  const m = await request(a, null, "feature:psychic", c);
  await serial(() => processRequest(m));
  return m;
};
export function psychicView(a) {
  const state = psychicState(a),cfg=psychicProfile(a),known=learned(a);
  return {
    items: Array.from(a.items || [])
      .filter((i) => ["psychicpower", "navigatorpower"].includes(i.type))
      .map((i) => {
        const p = powerOf(i);
        return {
          id: i.id,
          powerId: p?.id,
          name: i.name,
          description: p ? rulesText(p) : i.system.notes || "",
          requirements: p ? requirementsText(p) : "",
          mapped: !!p,
          navigator: i.type === "navigatorpower",
          discipline: DISCIPLINES[p?.discipline],
          test: TEST_LABELS[p?.test],
          action: ACTION_LABELS[p?.action],
          handling: {
            automatic: "Автоматически",
            manual: "Результат определяет ГМ",
            mixed: "Расчёт и решение ГМ",
          }[p?.handling],
        };
      }),
    casts: activeCasts(a).map((c) => ({
      ...c,
      bond: c.powerId === "mentalBond",
      followup: [
        "stormForce",
        "forceShards",
        "blessed",
        "walkingPath",
        "dominate",
        "puppetMaster",
        "beastmaster",
        "precision",
      ].includes(c.powerId),
    })),
    pending: state.pending?.length || 0,
    rituals: (state.rituals || []).map((r) => ({
      ...r,
      name: POWER_BY_ID[r.powerId]?.name || "Психическая процедура",
      remaining: Math.max(0, Math.ceil(r.readyAt - game.time.worldTime)),
    })),
    prison: !!state.prison,
    masteries: Object.entries(DISCIPLINES)
      .filter(([id]) => mastery(a, id))
      .map(([, n]) => n)
      .join(", "),
    disciplineNotes:cfg.disciplines.map(id=>{
      const base=POWERS.find(p=>p.discipline===id&&p.basic),count=new Set(known.filter(x=>x.power.discipline===id).map(x=>x.power.id)).size;
      return {name:DISCIPLINES[id],basic:base?.name||'—',count,mastered:mastery(a,id),note:id==='theosophy'?'Поиск разломов требует полного действия и проверки Психического чутья; ПР 1–3 даёт общее направление, 4–6 — впереди или позади, 7+ — точное направление. Постижение после всех семи приёмов назначает ведущий.':'Базовый приём применяется своей кнопкой. Постижение после восьми разных приёмов даёт +1 ПР при ограниченной мощности.'};
    }),
    shipActions:ASTROPATH_SHIP_ACTIONS,
    navisShipActions:ASTROPATH_NAVIS_ACTIONS.map(x=>({id:x.id,name:x.name,rule:x.rule,req:x.reqText,ok:x.req(a)})),
  };
}
async function choices(a) {
  if (gameplayMode() === "narrative") return targetChoices(a, { self: true });
  const tokens = globalThis.canvas?.scene?.tokens || [];
  return Array.from(tokens)
    .filter(
      (t) => t.actor?.system?.characteristics && (game.user.isGM || !t.hidden),
    )
    .map((t) => ({ uuid: t.uuid, name: t.name || t.actor.name }));
}
export function extraFields(p, c = {}) {
  const id = p.id;
  return (
    (p.sustain ? check("sustain", "Поддерживать эффект", true) : "") +
    (["thoughtSending", "mindLink"].includes(id)
      ? check("willing", "Все получатели согласны", true)
      : "") +
    (id === "thoughtSending"
      ? check("languageMismatch", "Разный язык (−20)")
      : "") +
    (id === "mindProbe"
      ? check("stealth", "Незаметное вторжение (ограниченный уровень, −20)")
      : "") +
    (id === "compel"
      ? check("dangerous", "Приказ опасен для жизни цели (+20 сопротивление)")
      : "") +
    (id === "beastmaster"
      ? check("beast", "Цели имеют особенность «Зверь»")
      : "") +
    (id === "sensoryDeprivation"
      ? select("variant", "Способ", {
          all: "Лишить всех чувств одну цель",
          conceal: "Скрыть псайкера от одного чувства",
        }) +
        select("sense", "Чувство", {
          sight: "Зрение",
          hearing: "Слух",
          taste: "Вкус",
          touch: "Осязание",
        })
      : "") +
    (id === "crush"
      ? select("variant", "Эффект", { damage: "Урон", grapple: "Захват" })
      : "") +
    (id === "mindMatter"
      ? select("variant", "Применение", {
          lift: "Поднять неживой предмет",
          throw: "Бросить предмет в цель",
          push: "Оттолкнуть существо",
        }) + number("mass", "Масса предмета, кг", 1)
      : "") +
    (p.object
      ? number("objectDistance", "Расстояние до предмета / искомого, м", 0) +
        check("objectVisible", "Предмет виден", true) +
        '<label>Предмет или вопрос<textarea name="subject"></textarea></label>'
      : "") +
    (id === "psycholocation"
      ? check("familiar", "Хорошо знаком (+10)") +
        check("fragment", "Есть частица (+5)") +
        check("crowd", "Среди подобных (−10)")
      : "") +
    (id === "astralTelepathy"
      ? select(
          "astralBand",
          "Расстояние передачи",
          Object.fromEntries(
            ASTROPATHY.map((r, i) => [
              i,
              r[0] + " · ПР " + r[1] + " · " + r[3],
            ]),
          ),
        ) +
        number("choir", "Помогающих астропатов (0–10)", 0) +
        check("wards", "Гексаграмматические обереги (−10)")
      : "") +
    (id==='sanctuary'?select('actionUnits','Стоимость Убежища',{1:'Частичное: только на себя',2:'Полное: на себя и союзника'}):'')+
    (["augury", "diviningFuture"].includes(id)
      ? '<label>Вопрос прорицанию<textarea name="subject"></textarea></label>'
      : "") +
    check("bloodRain", "В области действует «Кровавый дождь» — новый прорыв")
  );
}
/** Поля «Силы войны!» и «Выплеска силы» для чудилы. */
function waaaghFields(a, p, auto) {
  const surgePowers = Object.fromEntries(SURGE.filter((r) => r.power).map((r) => [r.power, `${r.min}–${r.max}: ${r.name}`]));
  const rod = (a.getFlag?.("koronus", "combatData")?.weapons || []).some((w) => w.carried !== false && /громоотвод/i.test(String(w.name || "")));
  return (
    `<fieldset><legend>Сила войны!</legend>` +
    number("waaaghOrks", `Дружественных орков в радиусе${auto != null ? ` (по токенам: ${auto})` : ""}`, auto ?? 0) +
    (hasTalent(a, "Больше силы!") ? number("waaaghOthers", "Союзных не-орков в 5 м (двое = один орк)", 0) : "") +
    (hasTalent(a, "Куча силы!") ? check("lotsaPower", "«Куча силы!» заявлена в начале боя: радиус +5 + БВ м") : "") +
    (hasTalent(a, "Хватит!") ? check("makeItStop", "Действует «Хватит!»: без прибавки от существ рядом") : "") +
    (rod ? check("lightningRod", "Медный громоотвод: при «Головотрясках» тест СВ −30 (раз за сцену)", true) : "") +
    `</fieldset>` +
    (p.surge
      ? select("surgeWish", "Желаемый результат при ПР 3+ (сдвиг до бонуса СВ)", { "": "Без сдвига", ...surgePowers }) +
        select("surgeBreakthrough", "При «Прорыве войны!» (100) применить", surgePowers)
      : "")
  );
}
export function readExtra(f) {
  const c = {};
  for (const key of [
    "sustain",
    "willing",
    "languageMismatch",
    "stealth",
    "dangerous",
    "beast",
    "objectVisible",
    "familiar",
    "fragment",
    "crowd",
    "wards",
    "bloodRain",
    "fate",
    "knownTarget",
    "breakFree",
    "lotsaPower",
    "makeItStop",
    "lightningRod",
  ])
    if (formValue(f, key) !== undefined) c[key] = yes(formValue(f, key));
  for (const key of [
    "mass",
    "objectDistance",
    "choir",
    "astralBand",
    "modifier",
    "push",
    "cost",
    "actionUnits",
    "waaaghOrks",
    "waaaghOthers",
  ])
    if (formValue(f, key) !== undefined) c[key] = Number(formValue(f, key));
  for (const key of ["variant", "sense", "subject", "mode", "defense", "surgeWish", "surgeBreakthrough"])
    if (formValue(f, key) !== undefined) c[key] = formValue(f, key);
  return c;
}
/** Действие астропата на борту (Руководство по силам Варпа). */
export async function astropathShipUse(actor, id) {
  const x = ASTROPATH_NAVIS_ACTIONS.find((y) => y.id === id);
  if (!x) throw Error("Неизвестное действие.");
  if (!x.req(actor)) throw Error(`«${x.name}»: нужен ${x.reqText}.`);
  const scene = globalThis.canvas?.scene;
  if (!scene?.getFlag?.("koronus", "spaceBattle")) throw Error("Откройте сцену космического боя.");
  const own = Array.from(scene.tokens).filter((t) => t.actor?.getFlag?.("koronus", "spaceShip") && t.actor.testUserPermission(game.user, "OWNER"));
  const ship = canvas.tokens.controlled.map((t) => t.document).find((t) => own.includes(t)) || (own.length === 1 ? own[0] : null);
  if (!ship) throw Error("Выделите свой корабль на сцене космического боя.");
  const c = { id, sceneId: scene.id, shipTokenId: ship.id };
  if (x.foe) { const foe = Array.from(game.user?.targets || [])[0]; if (!foe) throw Error("Отметьте вражеский корабль (T)."); c.foeTokenId = foe.id || foe.document?.id; }
  const r = await foundry.applications.api.DialogV2.prompt({
    window: { title: x.name },
    content: `<p>${foundry.utils.escapeHTML(x.rule)}</p><label>Мощь <select name="mode"><option value="unfettered">Неограниченная</option><option value="push">Усиленная</option></select></label> <label>Нажим <input type="number" name="push" value="3" min="1" max="4" style="width:4em"></label> <label>Членов хора <input type="number" name="choir" value="0" min="0" max="5" style="width:4em"></label>`,
    ok: { label: "Применить", callback: (e, b) => ({ mode: b.form.elements.mode.value, push: Number(b.form.elements.push.value) || 3, choir: Number(b.form.elements.choir.value) || 0 }) },
  }).catch(() => null);
  if (!r) return null;
  const { request } = await import("../weapons/runtime.mjs");
  return request(actor, null, "astropath:ship", { ...c, ...r });
}
/** Точка на сцене: следующий щелчок. */
function pickScenePoint(message) {
  return new Promise((resolve, reject) => {
    const stage = globalThis.canvas?.stage;
    if (!stage) return reject(Error("Сцена не открыта."));
    ui.notifications.info(message);
    const done = (ev) => { stage.off("pointerdown", done); window.removeEventListener("keydown", esc); const p = ev.getLocalPosition?.(stage) || ev.data?.getLocalPosition?.(stage); p ? resolve({ x: p.x, y: p.y }) : reject(Error("Точка не выбрана.")); };
    const esc = (e) => { if (e.key === "Escape") { stage.off("pointerdown", done); window.removeEventListener("keydown", esc); reject(Error("Отменено.")); } };
    stage.on("pointerdown", done); window.addEventListener("keydown", esc);
  });
}
export async function castDialog(a, itemId, { castId } = {}) {
  const cast = castId ? activeCasts(a).find((x) => x.id === castId) : null,
    item = a.items.get(itemId),
    p = cast ? POWER_BY_ID[cast.powerId] : powerOf(item);
  if (!p)
    throw Error(
      "Назначьте старой записи приём через «Связать со справочником».",
    );
  const targets = await choices(a),
    selected = Array.from(game.user.targets || []).map((t) => t.document.uuid),
    needsTarget = cast
      ? true
      : (!p.self||p.allowAlly) && (p.range !== 0 || p.targetSight) && p.id !== "forceShards";
  const keys =
    gameplayMode() === "narrative" && needsTarget
      ? ["distance", ...(!p.noSight ? ["lineOfSight"] : [])]
      : [];
  const initial = targets[0]
    ? narrativeRelation(a, await actorDocument(targets[0].uuid))
    : {};
  const cfg = psychicProfile(a),
    waaagh = cfg.nature === "waaagh",
    auto = waaagh && !cast
      ? await import("./runtime.mjs").then((m) => m.prepareWaaagh(a, {})).then((x) => (x.waaaghAuto ? x.waaaghOrks : null)).catch(() => null)
      : null,
    f = await foundry.applications.api.DialogV2.input({
      ...featureDialog(p.name),
      content: `<div class="kor-psy-panel"><p>${esc(p.description)}</p><p>${esc(requirementsText(p))}</p><p>${esc(TEST_LABELS[p.test])} · ${esc(ACTION_LABELS[p.action])} · ${esc(p.duration)}</p>${!cast ? (waaagh ? select("mode", "Мощность", { unfettered: "Без ограничений (скованная мощь и нажим чудиле недоступны)" }) + waaaghFields(a, p, auto) : select("mode", "Мощность", p.noFettered ? { unfettered: "Обычная", push: "Усиленная" } : { fettered: "Ограниченная", unfettered: "Обычная", push: "Усиленная" }) + number("push", `Добавочный ПР при усилении (1–${cfg.nature === "unbound" ? 4 : 3})`, cfg.nature === "unbound" ? 4 : 3) + (cfg.soulBound ? check("fate", "Потратить 1 очко судьбы: +1 ПР") : "")) : ""}${number("modifier", "Ситуационный модификатор")}<output data-psy-rating></output>${needsTarget ? `<fieldset><legend>Цели ${p.object ? "(для предмета без Actor не выбирайте цель)" : ""}</legend>${targets.map((t) => check("target:" + t.uuid, t.name, selected.includes(t.uuid))).join("")}</fieldset>` : ""}${conditionFields(keys, initial)}${needsTarget && !p.noSight ? check("knownTarget", "Цель известна иным образом, несмотря на отсутствие видимости") : ""}${["forceBolt", "forceShards", "stormForce", "mindMatter", "waaaghZzap", "waaaghZap"].includes(p.id) || p.surge ? select("defense", "Заявленная защита цели", { none: "Без уклонения", dodge: "Уклонение" }) : ""}${cast ? (["dominate", "puppetMaster", "beastmaster"].includes(p.id) ? check("breakFree", "Сопротивление новому опасному приказу") + number("cost", "Действия псайкера (1 — частичное, 2 — полное)", 1) : "") : extraFields(p)}<p>Условия игрока, которые требуют решения ведущего, подтверждаются в чате. Для нескольких целей ведущий подтверждает их расстояния.</p></div>`,
      render: (_ev, d) => {
        const root = d.element;
        const refresh = () => {
          try {
            const data = new FormData(root.querySelector("form") || root),
              lv = cast
                ? { rating: cast.pr }
                : powerLevel(
                    a,
                    p,
                    formValue(data, "mode"),
                    Number(formValue(data, "push")),
                    {
                      fate: yes(formValue(data, "fate")),
                      waaaghOrks: Number(formValue(data, "waaaghOrks")) || 0,
                      waaaghOthers: Number(formValue(data, "waaaghOthers")) || 0,
                      makeItStop: yes(formValue(data, "makeItStop")),
                    },
                  );
            root.querySelector("[data-psy-rating]").textContent =
              `Итоговый ПР: ${lv.rating}${lv.raw < 1 ? " · применение требует исходный ПР 1+" : ""}`;
          } catch (e) {
            root.querySelector("[data-psy-rating]").textContent = e.message;
          }
        };
        root.addEventListener("change", refresh);
        refresh();
      },
      ok: { label: cast ? "Выполнить действие" : "Сотворить" },
    });
  if (!f) return;
  const ids = targets
      .filter((t) => yes(formValue(f, "target:" + t.uuid)))
      .map((t) => t.uuid),
    c = {
      operation: cast ? "followup" : "cast",
      itemId,
      castId,
        targets: ids,
      target: ids[0],
      ...readConditions(f, keys),
      ...readExtra(f),
    };
  // Зональные приёмы: точка на сцене (или центр — отмеченная цель).
  if (!cast && p.zone?.center === "point") c.zonePoint = await pickScenePoint(`«${p.name}»: щёлкните центр области (Esc — отмена).`);
  if (!cast && p.zone?.center === "target" && !c.target) throw Error("Отметьте цель (T) — центр области приёма.");
  if (!cast && p.zone && p.zone.center !== "self") { c.targets = []; }
  if (!cast && p.auto?.willingChoice) c.willing = await foundry.applications.api.DialogV2.confirm({ window: { title: p.name }, content: "<p>Цель согласна на стазис? «Нет» — цель сопротивляется.</p>" });
  // Unchecked checkboxes are omitted by FormData; preserve explicit false for rule options.
  if (!cast) {
    c.sustain = p.sustain ? yes(formValue(f, "sustain")) : false;
    if (["thoughtSending", "mindLink"].includes(p.id))
      c.willing = yes(formValue(f, "willing"));
    if (p.object) c.objectVisible = yes(formValue(f, "objectVisible"));
  }
  return sendPsychic(a, c);
}
export async function psychicLibrary(a) {
  return foundry.applications.api.DialogV2.wait({
    ...featureDialog("Психосилы · изучение"),
    content: '<div class="kor-psy-panel"></div>',
    buttons: [{ action: "close", label: "Закрыть" }],
    render: async (_ev, dialog) => {
      const root = dialog.element.querySelector(".kor-psy-panel"),
        refresh = () => {
          const known = new Set(learned(a).map((x) => x.power.id));
          const lineage=confirmedOriginChoice(a,'legacy')==='Ведьмина кровь'&&a.getFlag('koronus','originSelections')?.legacy?.stormPath==='Неоспоримая чистота';
          root.innerHTML = `${lineage?'<p><b>Неоспоримая чистота:</b> астропат может дополнительно потратить до 200 ОО своего опыта. После «Изучить» запишите название и цену приёма в «Журнал → Трата опыта», тип «Запись без автоматического эффекта». Здесь опыт не списывается. Цена наследия оплачивается отдельно.</p>':''}<p>Все ${POWERS.length} приёмов доступны для выбора без затрат опыта. Для применения нужен исходный ПР 1+; отдельные приёмы также требуют «Психического чутья» или Связывания душ.</p><label>Поиск<input type="search" data-psy-search placeholder="Название приёма"></label><label>Дисциплина<select data-psy-discipline><option value="">Все дисциплины</option>${Object.entries(DISCIPLINES).map(([id,name])=>`<option value="${id}" title="${esc(disciplineSourceText(id))}">${esc(name)} — ${esc(disciplineSourceText(id))}</option>`).join('')}</select></label><p class="kor-psy-src" data-psy-src></p>${POWERS.map(
            (p) => {
              const notes = learningErrors(a, p).filter((x) => x !== "Приём уже изучен.");
              return `<div class="kor-psy-card" data-psy-row="${p.discipline}" data-search="${esc(p.name.toLocaleLowerCase('ru'))}" title="${esc(rulesText(p))}"><div><b>${esc(p.name)}</b><small>${esc(DISCIPLINES[p.discipline])} · ${esc(powerSourceText(p))} · ${esc(ACTION_LABELS[p.action])} · ${esc(TEST_LABELS[p.test])}</small><small>${esc(requirementsText(p))}</small>${notes.length ? `<small>Сейчас не выполнено: ${esc(notes.join(" "))} Это не блокирует выбор, но может ограничить применение.</small>` : ""}</div><button type="button" data-learn="${p.id}" ${known.has(p.id) ? "disabled" : ""}>${known.has(p.id) ? "Изучено" : "Изучить"}</button></div>`;
            },
          ).join("")}`;
          const search=root.querySelector('[data-psy-search]'),discipline=root.querySelector('[data-psy-discipline]'),filter=()=>{const q=search.value.trim().toLocaleLowerCase('ru');for(const row of root.querySelectorAll('[data-psy-row]')){row.hidden=!!(q&&!row.dataset.search.includes(q)||discipline.value&&row.dataset.psyRow!==discipline.value);row.style.display=row.hidden?'none':'';}};
          const srcNote=root.querySelector('[data-psy-src]'),showSrc=()=>{srcNote.textContent=discipline.value?`Источник: ${disciplineSourceText(discipline.value)}`:'';};search.addEventListener('input',filter);discipline.addEventListener('change',()=>{showSrc();filter();});
          for (const b of root.querySelectorAll("[data-learn]"))
            b.addEventListener("click", async () => {
              b.disabled = true;
              try {
                await sendPsychic(a, {
                  operation: "learn",
                  powerId: b.dataset.learn,
                });
                refresh();
              } catch (e) {
                ui.notifications.warn(e.message);
                b.disabled = false;
              }
            });
        };
      refresh();
    },
  });
}
export async function profileDialog(a) {
  if (!game.user.isGM) throw Error("Профиль задаёт ведущий.");
  const cfg = psychicProfile(a),
    r = await foundry.applications.api.DialogV2.input({
      ...featureDialog("Профиль псайкера"),
      content: `<div class="kor-psy-panel">${cfg.nature === "waaagh" ? "<p><b>Сила войны!</b> Природа чудилы задаётся карьерой или талантом: скованная мощь и нажим недоступны, дубли бросаются по «Странностям» и «Головотряскам». Дисциплина «Война!» открыта автоматически.</p>" : ""}${select("nature", "Природа", cfg.nature === "unbound" ? { unbound: "Несвязанный", bound: "Связанный" } : { bound: "Связанный", unbound: "Несвязанный" })}${check("soulBound", "Связывание душ с Императором", cfg.soulBound)}${Object.entries(
        DISCIPLINES,
      )
        .map(([k, n]) =>
          check("discipline:" + k, n, cfg.disciplines.includes(k)),
        )
        .join(
          "",
        )}${check('theosophyMastery','Ведущий назначил постижение Теософамии после всех семи известных приёмов',cfg.theosophyMastery)}${number("ratingBonus", "Дополнительный бонус ПР (применяется наибольший)", cfg.ratingBonus)}${number("focusModifier", "Модификатор сотворения от талантов / особенностей", cfg.focusModifier)}${number("phenomenaModifier", "Поправка феноменов", cfg.phenomenaModifier)}${number("perilsModifier", "Поправка прорывов", cfg.perilsModifier)}</div>`,
      ok: { label: "Сохранить" },
    });
  if (!r) return;
  return sendPsychic(a, {
    operation: "profile",
    profile: {
      nature: formValue(r, "nature"),
      soulBound: yes(formValue(r, "soulBound")),
      theosophyMastery:yes(formValue(r,'theosophyMastery')),
      disciplines: Object.keys(DISCIPLINES).filter((k) =>
        yes(formValue(r, "discipline:" + k)),
      ),
      ...Object.fromEntries(
        [
          "ratingBonus",
          "focusModifier",
          "phenomenaModifier",
          "perilsModifier",
        ].map((k) => [k, Number(formValue(r, k))]),
      ),
    },
  });
}
export async function mapPower(a, itemId) {
  if (!game.user.isGM)
    throw Error("Старые и пользовательские записи настраивает ведущий.");
  const i = a.items.get(itemId);
  if (i?.type !== "psychicpower") return i?.sheet?.render({ force: true });
  const r = await foundry.applications.api.DialogV2.input({
    ...featureDialog("Связать запись с приёмом"),
    content: select(
      "powerId",
      "Приём",
      Object.fromEntries(POWERS.map((p) => [p.id, p.name])),
    ),
    ok: { label: "Связать, сохранив заметки" },
  });
  if (r)
    await i.setFlag("koronus", "psychic", { powerId: formValue(r, "powerId") });
}
export async function pendingDialog(a) {
  const list = psychicState(a).pending || [],
    targets = await choices(a);
  return foundry.applications.api.DialogV2.wait({
    ...featureDialog("Сохранённые последствия Варпа"),
    content: `<div class="kor-psy-panel">${list.map((p) => `<fieldset><legend>${esc(p.kind === "perils" ? "Выбор прорыва Варпа" : p.kind === "phenomenon" ? "Выбор психического феномена" : p.row.name)}</legend>${["perils", "phenomenon"].includes(p.kind) ? select("value:" + p.id, "Результат", Object.fromEntries(p.candidates.map((v) => [v, p.labels?.[v] || String(v)]))) : `<p>${esc(p.row.description)}</p>${targets.map((t) => check(p.id + ":" + t.uuid, t.name)).join("")}`}<button type="button" data-pending="${p.id}" ${game.user.isGM ? "" : "disabled"}>Подтвердить последствия</button></fieldset>`).join("") || "<p>Нет ожидающих последствий.</p>"}</div>`,
    buttons: [{ action: "close", label: "Закрыть" }],
    render: (_e, d) => {
      for (const b of d.element.querySelectorAll("[data-pending]"))
        b.addEventListener("click", async () => {
          try {
            b.disabled = true;
            const id = b.dataset.pending,
              r = new FormData(d.element.querySelector("form") || d.element);
            await sendPsychic(a, {
              operation: "resolvePhenomenon",
              pendingId: id,
              value: Number(formValue(r, "value:" + id)),
              targets: targets
                .filter((t) => yes(formValue(r, id + ":" + t.uuid)))
                .map((t) => t.uuid),
            });
            b.closest("fieldset").remove();
          } catch (e) {
            ui.notifications.warn(e.message);
            b.disabled = false;
          }
        });
    },
  });
}
