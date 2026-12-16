/** Technical feature library derived from RT RU 1.03.01 pp.140–147.
 * These IDs are system building blocks, not an additional official RT quality list.
 */
import { readyConditions } from "./conditions.mjs";
const eq = (path, value, reason) => ({
  path,
  eq: value,
  ...(reason ? { reason } : {}),
});
export const M = (skill, value, extra = {}) => ({
  type: "modifier",
  skill,
  value,
  group: `roll:${skill}`,
  ...extra,
});
export const S = (stat, value, extra = {}) => ({
  type: "modifier",
  stat,
  value,
  group: `stat:${stat}`,
  ...extra,
});
const use = eq("query.using", true, "Предмет не используется в этой проверке");
const purpose = (v) => eq("query.purpose", v, "Другая цель проверки");
const darkness = eq("environment.darkness", true, "Нет подтверждённой темноты");
const def = (id, name, page, category, description, effects, extra = {}) => ({
  id,
  name,
  descriptionRu: description,
  source: { book: "Rogue Trader RU 1.03.01", page },
  category,
  enabled: true,
  activationType: "passive",
  triggers: ["equip", "check", "environment", "time"],
  conditions: readyConditions,
  effects,
  duration: null,
  resources: {},
  cooldown: null,
  animation: category,
  ...extra,
});
const charge = (capacity) => ({
  charge: { max: capacity, value: capacity, unit: "сек", rate: 1 },
});
const air = (capacity) => ({
  air: { max: capacity, value: capacity, unit: "сек", rate: 1 },
});
const protection = (hazards) => ({ type: "protection", hazards });
const tool = (id, name, page, text, effects, extra = {}) =>
  def(id, name, page, "tool", text, effects, {
    activationType: "active",
    conditions: [
      ...readyConditions,
      eq("item.active", true, "Прибор выключен"),
    ],
    ...extra,
  });
export const FEATURES = [
  def(
    "preysense",
    "Визор: тепловое зрение",
    140,
    "vision",
    "Нет штрафов от темноты; +20 к зрительным тестам Восприятия только в темноте. Синтекожа/ночной плащ могут скрыть цель.",
    [
      { type: "vision", mode: "thermal", ignoreDarkness: true },
      S("per", 20, { conditions: [darkness, eq("query.sense", "visual")] }),
    ],
    {
      conditions: [
        ...readyConditions,
        eq("item.active", true, "Визор выключен"),
      ],
    },
  ),
  def(
    "rebreather",
    "Дыхательный аппарат: кислород",
    140,
    "breathing",
    "Защищает от газов и позволяет дышать под водой. Баллон на час; замена — полное действие.",
    [protection(["gas", "water"]), { type: "breathing" }],
    {
      resources: air(3600),
      conditions: [
        ...readyConditions,
        eq("item.active", true),
        {
          path: "item.resources.air.value",
          min: 0.001,
          reason: "Кислород исчерпан",
        },
      ],
    },
  ),
  def(
    "synthskin",
    "Синтекожа: броня и маскировка",
    140,
    "concealment",
    "Броня 2 на незакрытых зонах, без сложения. +10 Скрытности и Бесшумному шагу только без другой брони. Скрывает от визора/Ночного зрения, кроме случая силовой брони поверх.",
    [
      { type: "armor", value: 2, uncoveredOnly: true },
      M("concealment", 10, { conditions: eq("character.otherArmor", false) }),
      M("silentMove", 10, { conditions: eq("character.otherArmor", false) }),
      {
        type: "concealment",
        modes: ["thermal", "night"],
        conditions: eq("character.powerArmor", false),
      },
    ],
  ),
  def(
    "survivalSuit",
    "Костюм: защита от среды",
    140,
    "environment",
    "+20 к Выносливости только при сопротивлении вредным условиям среды.",
    [S("t", 20, { conditions: eq("query.environmentTest", true) })],
  ),
  def(
    "nightCloak",
    "Ночной плащ: поглощение света",
    140,
    "concealment",
    "С капюшоном: +30 Скрытности в темноте, скрывает тепло. Каждый час носки — Выносливость +0 или +1 усталость.",
    [
      M("concealment", 30, {
        conditions: [
          darkness,
          eq("item.parameters.hood", true, "Капюшон снят"),
        ],
      }),
      {
        type: "concealment",
        modes: ["thermal", "night"],
        conditions: eq("item.parameters.hood", true, "Капюшон снят"),
      },
    ],
    {
      conditions: readyConditions,
      periodic: { seconds: 3600, stat: "t", failure: "fatigue" },
    },
  ),
  def(
    "recoilGlove",
    "Перчатка: одноручная стрельба",
    141,
    "weapon",
    "Позволяет стрелять из Basic и двуручного пистолета одной рукой без обычного штрафа −20.",
    [{ type: "oneHanded" }],
  ),
  def(
    "voidSuit",
    "Пустотный костюм: герметичность",
    141,
    "breathing",
    "Исправный герметичный костюм с дыхательным аппаратом защищает в вакууме. Для стандартного баллона используется час дыхательного аппарата.",
    [protection(["gas", "water", "vacuum"]), { type: "breathing" }],
    {
      resources: air(3600),
      conditions: [
        ...readyConditions,
        eq("item.active", true),
        {
          path: "item.resources.air.value",
          min: 0.001,
          reason: "Кислород исчерпан",
        },
      ],
    },
  ),
  def(
    "selenite",
    "Селенит: защитный скафандр",
    141,
    "breathing",
    "Кислород на 10 часов. Броня 4 голова, 3 остальные зоны; −10 к Ловкости. Фотовизор. Движители дают скорость 6 только в низкой/нулевой гравитации при включении.",
    [
      protection(["gas", "water", "vacuum"]),
      { type: "breathing" },
      { type: "armor", value: 3, head: 4 },
      S("ag", -10),
      { type: "vision", mode: "night", ignoreDarkness: true },
      {
        type: "movement",
        value: 6,
        conditions: {
          all: [
            { path: "environment.gravity", in: ["low", "zero"] },
            eq("item.parameters.thrusters", true),
          ],
        },
      },
    ],
    { resources: air(36000), conditions: readyConditions },
  ),
  def(
    "respirator",
    "Респиратор: фильтрация газа",
    141,
    "breathing",
    "+30 к Выносливости против газов и переброс провала. Не даёт кислорода в вакууме/под водой.",
    [
      S("t", 30, { conditions: eq("query.hazard", "gas") }),
      { type: "reroll", stat: "t", conditions: eq("query.hazard", "gas") },
    ],
  ),
  def(
    "filterPlugs",
    "Фильтры-затычки",
    141,
    "breathing",
    "+20 к Выносливости против вредоносных газов; не самостоятельный источник воздуха.",
    [S("t", 20, { conditions: eq("query.hazard", "gas") })],
  ),
  def(
    "photoVisor",
    "Фотовизор: Ночное зрение",
    141,
    "vision",
    "Предоставляет Ночное зрение. Хорошее/высшее качество защищает от фотонных вспышек.",
    [
      { type: "vision", mode: "night", ignoreDarkness: true },
      {
        type: "protection",
        hazards: ["photon"],
        conditions: { path: "item.quality", in: ["good", "best"] },
      },
    ],
    {
      conditions: [
        ...readyConditions,
        eq("item.active", true, "Фотовизор выключен"),
      ],
    },
  ),
  def(
    "chameleoline",
    "Хамелеолин: адаптивная окраска",
    141,
    "concealment",
    "+20 Скрытности. Неподвижный носитель считается на одну ступень дальности дальше для противника.",
    [
      M("concealment", 20),
      {
        type: "rangeShift",
        value: 1,
        conditions: eq(
          "token.stationary",
          true,
          "Токен перемещался в этом раунде",
        ),
      },
    ],
  ),
  def(
    "harness",
    "Страховка: безопасный спуск",
    141,
    "movement",
    "При закреплении: +30 к проверкам спуска по вертикали и предотвращение срыва даже при провале.",
    [
      M("climb", 30, { conditions: purpose("descent") }),
      { type: "safeFall", conditions: purpose("descent") },
    ],
    {
      conditions: [
        ...readyConditions,
        eq("item.parameters.anchored", true, "Страховка не закреплена"),
      ],
    },
  ),
  tool(
    "medkit",
    "Медицинская сумка",
    142,
    "+20 Медике при использовании сумки.",
    [M("medicae", 20, { conditions: use })],
  ),
  tool(
    "advancedMedkit",
    "Улучшенная медицинская сумка",
    142,
    "+20 Медике; позволяет считать неизученную Медику базовым умением.",
    [
      M("medicae", 20, { conditions: use }),
      { type: "basicSkill", skill: "medicae", conditions: use },
    ],
  ),
  tool(
    "autoquill",
    "Автоперо",
    143,
    "+10 к Ремеслу (Летописец), если специализация изучена.",
    [
      M("trade", 10, {
        conditions: {
          all: [use, purpose("copying"), eq("query.trainedSpeciality", true)],
        },
      }),
    ],
  ),
  tool(
    "almanac",
    "Альманах Астрэ Дивинитус",
    144,
    "+10 Навигации, Пилотированию, Учёному знанию (Астромантия), Ремеслу (Астрограф), если сведения применимы.",
    [
      ...["navigation", "pilot", "scholasticLore", "trade"].map((k) =>
        M(k, 10, { conditions: { all: [use, eq("query.astromantic", true)] } }),
      ),
    ],
  ),
  tool(
    "auspex",
    "Ауспик: сканирование",
    144,
    "+20 Бдительности при сканировании. Необычные сигнатуры — проверка Пользования техники. Дальность 50 м; стена >0,5 м или особо прочная преграда блокирует.",
    [M("awareness", 20, { conditions: use }), { type: "scan", range: 50 }],
  ),
  tool(
    "voxBead",
    "Вокс-бусина",
    144,
    "Связь в пределах 1 км, если условия распространения сигнала позволяют.",
    [{ type: "communication", range: 1000 }],
  ),
  tool(
    "voxCaster",
    "Вокс-вещатель",
    144,
    "Связь на большое расстояние; помехи требуют Пользования техники +10.",
    [
      M("techUse", 10, {
        conditions: { all: [use, purpose("voxInterference")] },
      }),
      { type: "communication" },
    ],
  ),
  tool(
    "calculance",
    "Вычислительный комплекс",
    144,
    "+10 к Торговле при использовании комплекса.",
    [M("commerce", 10, { conditions: use })],
  ),
  tool(
    "gravchute",
    "Гравишют: управляемое падение",
    144,
    "Безопасное падение с любой высоты; парение до минуты. Заряд на час, высокие прыжки не даёт.",
    [{ type: "safeFall" }, { type: "hover", seconds: 60 }],
    { resources: charge(3600) },
  ),
  tool(
    "diagnostor",
    "Диагностор: определение болезни",
    144,
    "+20 к Медике и Восприятию только при определении болезни, без бонуса к любому лечению.",
    [
      M("medicae", 20, { conditions: { all: [use, purpose("diagnosis")] } }),
      S("per", 20, { conditions: { all: [use, purpose("diagnosis")] } }),
    ],
  ),
  tool(
    "infoLoom",
    "Инфостанок: логические задачи",
    144,
    "+10 Логике при использовании. Сокращение времени исследований решает ведущий.",
    [M("logic", 10, { conditions: use })],
  ),
  tool(
    "combiTool",
    "Комбиинструмент",
    144,
    "+10 Пользованию техники только при действительном использовании инструмента.",
    [M("techUse", 10, { conditions: use })],
  ),
  tool(
    "emergencyKit",
    "Аварийный набор",
    145,
    "Аварийная маска: 30 минут кислорода; гель: 20 небольших пробоин; батарея: 5 выстрелов лазпистолета либо 1к5 часов света/связи.",
    [protection(["gas", "water"]), { type: "breathing" }],
    {
      resources: {
        ...air(1800),
        gel: { max: 20, value: 20, unit: "пробоин" },
        battery: { max: 5, value: 5, unit: "выстрелов" },
      },
    },
  ),
  tool(
    "grapple",
    "Кошка: трос и лебёдка",
    145,
    "100-метровый трос; можно подтянуться лебёдкой к закреплённой точке.",
    [{ type: "grapple", range: 100 }],
  ),
  tool(
    "screamer",
    "Крикун: сигнализация",
    145,
    "Скрытая проверка Пользования техники при установке. Восприятие 75 для обнаружения движения/шума; тревога слышна до 1 км, с учётом преград.",
    [{ type: "alarm", rating: 75, range: 1000 }],
    { activationType: "reactive" },
  ),
  tool(
    "magboots",
    "Магнитные ботинки",
    145,
    "При включении вдвое снижают скорость и бонус Ловкости; дают опору на металле в низкой/нулевой гравитации.",
    [
      { type: "bonusMultiplier", stat: "ag", value: 0.5 },
      { type: "movementMultiplier", value: 0.5 },
      {
        type: "magneticGrip",
        conditions: {
          all: [
            eq("environment.metal", true),
            { path: "environment.gravity", in: ["low", "zero"] },
          ],
        },
      },
    ],
  ),
  tool(
    "meltaBomb",
    "Мельта-бомба",
    145,
    "Крепится к цели, не метается. Радиус 2 м, 6к10 Э, ББ 12. Пережившие взрыв проверяют Ловкость против поджога.",
    [
      {
        type: "explosive",
        formula: "6d10",
        penetration: 12,
        radius: 2,
        ignite: true,
      },
    ],
    {
      activationType: "consumable",
      resources: { uses: { max: 1, value: 1, unit: "шт" } },
    },
  ),
  tool(
    "orthodoxy",
    "Мефонтова ортодоксия",
    145,
    "+10 Обаянию только для религиозных речей и вдохновения верующих имперцев.",
    [M("charm", 10, { conditions: { all: [use, purpose("religion")] } })],
  ),
  tool(
    "stummer",
    "Молчун: подавление шума",
    145,
    "Включённый прибор: +30 Бесшумному шагу. Заряд на 20 минут, перезарядка час.",
    [M("silentMove", 30)],
    { resources: charge(1200), cooldown: { rechargeSeconds: 3600 } },
  ),
  tool(
    "multikey",
    "Мультиключ",
    145,
    "+30 Безопасности только при вскрытии замка.",
    [M("security", 30, { conditions: { all: [use, purpose("lock")] } })],
  ),
  tool(
    "multicompass",
    "Мультикомпас",
    146,
    "+20 Выживанию и Навигации (Планетарная).",
    [
      M("survival", 20, { conditions: use }),
      M("navigation", 20, {
        conditions: { all: [use, eq("query.speciality", "surface")] },
      }),
    ],
  ),
  tool(
    "navisPrima",
    "Навис Прима",
    146,
    "Обычное качество без бонуса; хорошее +10, высшее +20 Навигации (Звёздная/Варп).",
    [
      M("navigation", 10, {
        conditions: {
          all: [
            use,
            { path: "query.speciality", in: ["stellar", "warp"] },
            eq("item.quality", "good"),
          ],
        },
      }),
      M("navigation", 20, {
        conditions: {
          all: [
            use,
            { path: "query.speciality", in: ["stellar", "warp"] },
            eq("item.quality", "best"),
          ],
        },
      }),
    ],
  ),
  tool(
    "demolition",
    "Подрывной заряд",
    146,
    "3к10+2 за каждый кг, радиус 5 м за кг. Установка/разминирование — Подрывное дело.",
    [{ type: "explosive", formula: "3d10", perKg: 2, radiusPerKg: 5 }],
    {
      activationType: "consumable",
      resources: { uses: { max: 1, value: 1, unit: "шт" } },
    },
  ),
  tool(
    "jumpPack",
    "Прыжковый ранец Станков",
    146,
    "Требует Пилотирования (Прыжковый ранец). Безопасное падение и короткие прыжки; Летун (12) на минуту; заряд на час.",
    [{ type: "safeFall" }, { type: "hover", seconds: 60 }],
    {
      resources: charge(3600),
      conditions: [
        ...readyConditions,
        eq("item.active", true),
        eq(
          "character.jumpTrained",
          true,
          "Не изучено Пилотирование (Прыжковый ранец)",
        ),
      ],
    },
  ),
  tool("psychofocus", "Психофокус", 146, "+10 к Воззванию при использовании.", [
    M("invocation", 10, { conditions: use }),
  ]),
  tool(
    "lamp",
    "Светосфера / фонарь",
    146,
    "Свет на 10 м; батареи хватает на 5 часов.",
    [{ type: "light", range: 10 }],
    { resources: charge(18000) },
  ),
  tool(
    "countingEngine",
    "Счётная машина",
    147,
    "Обмануть владельца Ловкостью рук или похожим способом: −30 к проверке обманщика.",
    [
      {
        type: "opposedPenalty",
        skill: "sleightOfHand",
        value: -30,
        conditions: purpose("currencyFraud"),
      },
    ],
  ),
  tool(
    "poisonRing",
    "Ядовитое кольцо",
    147,
    "Заметить подсыпание содержимого кольца: −20 к проверке наблюдателя. Эффект яда определяется самим веществом.",
    [{ type: "opposedPenalty", value: -20, conditions: purpose("spotPoison") }],
  ),
];
const drug = (
  id,
  name,
  page,
  text,
  formula,
  secondsPerUnit,
  effects,
  extra = {},
) =>
  def(id, name, page, "drug", text, effects, {
    activationType: "consumable",
    conditions: [
      { path: "item.carried", eq: true },
      { path: "item.damaged", eq: false },
    ],
    duration: { formula, secondsPerUnit },
    resources: { doses: { max: 1, value: 1, unit: "доз" } },
    triggers: ["use", "time", "combat"],
    ...extra,
  });
FEATURES.push(
  drug(
    "detox",
    "Детокс",
    142,
    "Удаляет эффекты препаратов, токсинов и газов. Оглушение на к10−БВ раундов, минимум 0.",
    "1d10",
    6,
    [],
    { drug: true, action: "detox" },
  ),
  drug(
    "slaught",
    "Забой",
    142,
    "+3 к бонусу Ловкости и Восприятия на 2к10 минут. После — Выносливость +0 или −20 к Ловкости и Восприятию на к5 часов.",
    "2d10",
    60,
    [
      { type: "bonusAdd", stat: "ag", value: 3 },
      { type: "bonusAdd", stat: "per", value: 3 },
    ],
    { drug: true, end: "slaught" },
  ),
  drug(
    "obscura",
    "Обскура",
    142,
    "Дремотное состояние к5 часов; в бою галлюцинации. Через к10 часов после окончания — подавленность до новой дозы. Без выдуманного числового штрафа.",
    "1d5",
    3600,
    [
      { type: "condition", status: "drowsy", beneficial: false },
      { type: "hallucination", beneficial: false },
    ],
    { drug: true, end: "obscura" },
  ),
  drug(
    "frenzon",
    "Озверин",
    142,
    "Даёт талант Неистовство и иммунитет к страху на к10 минут. Ярость активируется отдельно по правилам таланта.",
    "1d10",
    60,
    [{ type: "talent", id: "frenzy" }, protection(["fear"])],
    { drug: true },
  ),
  drug(
    "stimm",
    "Стимм",
    143,
    "3к10 раундов: не может быть оглушён, игнорирует штрафы характеристик именно от ран/критических ран. После −20 к Силе, Выносливости и Ловкости на час.",
    "3d10",
    6,
    [protection(["stunned"]), { type: "ignoreInjuryPenalties" }],
    { drug: true, end: "stimm" },
  ),
  drug(
    "sacredOil",
    "Священное масло",
    143,
    "Полное действие. Снимает осечку немедленно (на этом заканчивается) либо защищает от осечек на число выстрелов, равное магазину.",
    "0",
    1,
    [],
    { action: "oil" },
  ),
);
for (const e of FEATURES.find((d) => d.id === "selenite").effects)
  if (["protection", "breathing", "vision", "movement"].includes(e.type))
    e.conditions = [
      eq("item.active", true, "Системы скафандра выключены"),
      ...(e.conditions ? [e.conditions] : []),
    ];
const navis = FEATURES.find((d) => d.id === "navisPrima");
navis.descriptionRu =
  "Навигационный справочник. В этой системе качество инструментов исключено по решению пользователя; бонусы +10/+20 от качества не применяются.";
navis.effects = [];
navis.descriptive = true;
// ---------- 0.52: снаряжение дополнений — правила из книг переведены в эффекты ----------
// id совпадают с шаблонами equipment/storm-catalog.mjs и additional-catalog.mjs: предмет из каталога получает эффект сам.
const ST = { book: "Сквозь шторм RU 1.03" }, BM = { book: "Чёрные рынки RU 1.03" }, TG = { book: "Руководство по персонажам-тау RU 1.03" }, BK = { book: "Бестиарий Коронуса RU 1.03" };
const sup = (src, id, name, category, text, effects, extra = {}) => ({ ...def(id, name, null, category, text, effects, extra), source: src });
const supTool = (src, id, name, text, effects, extra = {}) => ({ ...tool(id, name, null, text, effects, extra), source: src });
const supDrug = (src, id, name, text, formula, secondsPerUnit, effects, extra = {}) => ({ ...drug(id, name, null, text, formula, secondsPerUnit, effects, { drug: true, ...extra }), source: src });
const jumpSkill = eq("character.jumpTrained", true, "Не изучено Пилотирование (Прыжковый ранец)");
const lowGravity = { path: "environment.gravity", in: ["low", "zero"] };
FEATURES.push(
  // Одежда (таблица 3-11)
  sup(ST, "stormBlastGoggles", "Взрывозащитные очки", "vision", "Защищают глаза от осколков и ярких вспышек (лазеры, фотонные гранаты): носитель не ослепляется вспышкой.", [protection(["blind"])]),
  sup(ST, "stormOilSuit", "Масляный костюм", "environment", "+10 к попыткам вырваться из захвата; тот, кто держит носителя в захвате, получает −10.", [
    M("contortionist", 10, { conditions: purpose("grappleEscape") }),
    { type: "opposedPenalty", value: -10, conditions: { all: [purpose("grapple"), eq("query.grappleHeld", false)] } },
  ]),
  sup(ST, "stormScoutSuit", "Пустотный костюм «Разведчик»", "environment", "Работа в пустоте до 15 часов; −5 к Ловкости; микродвижители дают Летун (3) при низкой гравитации или невесомости.", [
    protection(["gas", "water", "vacuum"]), { type: "breathing" }, S("ag", -5), { type: "movement", value: 3, conditions: lowGravity },
  ], { resources: air(54000) }),
  // Препараты (таблица 3-12)
  supDrug(ST, "stormDrugwhiteVoid", "Белая пустота", "+20 к Силе воли на 1к10 минут.", "1d10", 60, [S("wp", 20)]),
  supDrug(ST, "stormDrugfixation", "Идея-фикс", "Тест Силы воли −10: успех — +30 к тестам Интеллекта на 3к10 раундов; провал — −20 ко всем тестам на тот же срок.", "3d10", 6, [S("int", 30)], {
    startCheck: { stat: "wp", modifier: -10, label: "Идея-фикс: сосредоточиться", failEffects: [{ type: "modifier", skill: "*", value: -20, beneficial: false, group: "withdrawal:fixation" }] },
  }),
  supDrug(ST, "stormDrugwakeUp", "Побудка", "Игнорирует один уровень усталости 1к5 часов; после — ещё один уровень усталости.", "1d5", 3600, [
    { ...protection(["fatigue"]), conditions: { path: "character.fatigue.value", max: 1 } },
  ], { after: { fatigue: 1 } }),
  supDrug(ST, "stormDrugcoldFlame", "Холодное пламя", "Талант «Боевая ярость» на 3к10 раундов.", "3d10", 6, [{ type: "talent", id: "battleRage", name: "Боевая ярость" }]),
  supDrug(ST, "stormDrugspurs", "Шпоры", "2к10 минут: нельзя оглушить, усталость не начисляется. Затем час −20 к Выносливости и Ловкости.", "2d10", 60, [protection(["stunned", "fatigue"])], {
    after: { name: "Последствия Шпор", seconds: 3600, effects: [S("t", -20, { beneficial: false, group: "withdrawal:t" }), S("ag", -20, { beneficial: false, group: "withdrawal:ag" })] },
  }),
  // Инструменты (таблица 3-13)
  supTool(ST, "stormLockeAuspex", "Ауспик «Локк»", "+20 к Бдительности при сканировании; дальность 5 км, сквозь стены толщиной до 1 м.", [M("awareness", 20, { conditions: use }), { type: "scan", range: 5000, wallThickness: 1 }]),
  supTool(ST, "stormCamouflageKit", "Маскировочный набор", "+20 к тестам Маскировки.", [M("disguise", 20, { conditions: use })]),
  supTool(ST, "stormScreamingTether", "Кричащий жгут", "+10 к Медицине при остановке кровотечения.", [M("medicae", 10, { conditions: use })]),
  supTool(ST, "stormMedicaeBag", "Сумка лекаря", "+10 к Медицине при первой помощи.", [M("medicae", 10, { conditions: use })]),
  sup(ST, "stormVoxServitor", "Языковой вокс-сервитор", "tool", "Все умения «Языкознания» считаются базовыми.", [{ type: "basicSkill", skill: "speakLanguage" }]),
  sup(ST, "stormConcealedHolster", "Кобура скрытого ношения", "concealment", "−20 к тестам, которыми ищут спрятанный пистолет (Бдительность, Поиск, Проницательность).", [
    { type: "opposedPenalty", value: -20, conditions: { path: "query.skill", in: ["awareness", "search", "scrutiny"] } },
  ]),
  sup(ST, "stormJumpBelt", "Прыжковый пояс", "movement", "Требует Пилотирования (Прыжковый ранец): Парящее (6) и +20 к тестам Ловкости.", [
    { type: "movement", value: 6, mode: "hover", conditions: jumpSkill }, S("ag", 20, { conditions: jumpSkill }),
  ]),
  sup(ST, "stormWings", "Складные крылья", "movement", "Требуют Пилотирования (Прыжковый ранец): Летун (12); взлёт — прыжком с высоты от 15 м.", [{ type: "movement", value: 12, mode: "fly", conditions: jumpSkill }]),
  sup(ST, "stormPowerBoard", "Силовая доска", "movement", "Требует Пилотирования (Прыжковый ранец): Летун (15).", [{ type: "movement", value: 15, mode: "fly", conditions: jumpSkill }]),
  supTool(ST, "stormExplosiveGel", "Взрывной гель", "1к5+3 взрывного урона за каждый килограмм, радиус 2 м за килограмм.", [{ type: "explosive", perKgFormula: "1d5+3", radiusPerKg: 2 }], { activationType: "consumable", resources: { uses: { max: 1, value: 1, unit: "шт" } } }),
  supTool(ST, "stormDetCord", "Дет-шнур и дет-лента", "Как слабая взрывчатка: 1к5 за каждый килограмм, радиус 5 м за килограмм.", [{ type: "explosive", perKgFormula: "1d5", radiusPerKg: 5 }], { activationType: "consumable", resources: { uses: { max: 1, value: 1, unit: "шт" } } }),
  supTool(ST, "stormBurningWater", "Пылающая вода", "1к10 энергетического урона за каждый килограмм, радиус 2 м за килограмм; задетые проверяют Ловкость против поджога.", [{ type: "explosive", perKgFormula: "1d10", radiusPerKg: 2, ignite: true }], { activationType: "consumable", resources: { uses: { max: 1, value: 1, unit: "шт" } } }),
  { ...drug("stormFlakSpray", "Флак-аэрозоль", null, "Одежда становится гвардейской флак-бронёй (ОБ 4, всё тело) на 3к10 раундов.", "3d10", 6, [{ type: "armor", value: 4, head: 4 }], { drug: false }), source: ST },
  // Архео- и ксенотех (таблица 3-14)
  sup(ST, "stormFogShield", "Археощит-туман", "environment", "−20 к тестам Ближнего и Дальнего боя против носителя.", [{ type: "opposedPenalty", value: -20, conditions: purpose("attack") }]),
  sup(ST, "stormHoloSuit", "Голокостюм", "concealment", "−20 к атакам против носителя; неподвижный носитель получает +30 к Скрытности, а стрельба по нему — ещё −20.", [
    { type: "opposedPenalty", value: -20, conditions: purpose("attack") },
    { type: "opposedPenalty", value: -20, conditions: { all: [purpose("attack"), eq("query.stat", "bs"), eq("environment.stationary", true, "Носитель двигался")] } },
    M("concealment", 30, { conditions: eq("environment.stationary", true, "Носитель двигался") }),
  ]),
  sup(ST, "stormStryxisContract", "Договор со стриксидами", "tool", "+20 ко всем социальным тестам при общении со стриксидами.", [
    { type: "modifier", skill: "*", value: 20, group: "social:stryxis", conditions: eq("query.audience", "stryxis", "Собеседник — не стриксид") },
  ]),
  // Орочья броня и крууты (3-20, 3-22)
  sup(ST, "stormOrkBossPole", "Палка босса", "tool", "+10 к Командованию при общении с другими орками.", [M("command", 10, { conditions: eq("query.audience", "orks", "Собеседник — не орк") })]),
  sup(ST, "stormKrootHawkTotem", "Тотем круута-ястреба", "tool", "Формирователь с тотемом имеет дополнительное очко судьбы: его можно потратить, но нельзя сжечь.", [{ type: "fateBonus", value: 1, spendOnly: true }]),
);
// «Чёрные рынки»: улучшения брони (2-17), инструменты (2-18), наркотики и яды (2-19).
const upgrade = (id, name, text, effects) => sup(BM, "blackArmorUpgrade" + id, name, "environment", text + " Улучшение брони: наденьте вместе с доспехом, в который оно встроено.", effects);
const dmgType = (types) => ({ path: "query.damageType", in: types, reason: "Другой тип урона" });
const poison = (id, name, text, spec) => ({ ...drug("blackDrug" + id, name, null, text, "0", 1, [], { drug: false, poison: spec, action: "poison", triggers: ["use"] }), source: BM });
FEATURES.push(
  { ...upgrade("toolMount", "Крепление для инструмента", "На броне можно закрепить небольшой инструмент или компактное/микрооружие (покупаются отдельно).", []), descriptive: true },
  upgrade("nightCloak", "Ночной покров", "+30 к Скрытности в темноте; носителя не видно тепловизором. Час активных действий — тест Выносливости +0, иначе усталость.", [M("concealment", 30, { conditions: darkness }), { type: "concealment", modes: ["thermal"] }]),
  upgrade("reflectiveStructure", "Отражающая конструкция", "+2 ОБ против взрывного и режущего урона.", [{ type: "armorAdd", value: 2, conditions: dmgType(["Взрывной", "Режущий"]) }]),
  upgrade("reflectiveCoating", "Отражающее покрытие", "+2 ОБ против лазерного оружия.", [{ type: "armorAdd", value: 2, conditions: { path: "query.weaponFamily", in: ["laser"], reason: "Не лазерное оружие" } }]),
  upgrade("shiningHeraldry", "Сверкающий герб", "+10 к Запугиванию и Командованию, −30 к Скрытности.", [M("intimidate", 10), M("command", 10), M("concealment", -30)]),
  upgrade("machineForged", "Сделано на Станках", "Весит вдвое меньше; +1 ОБ, так как уже считается доспехом высшего качества.", [{ type: "armorAdd", value: 1 }]),
  upgrade("servoManipulators", "Сервоманипуляторы", "Снимают штрафы брони за тонкую работу руками.", [{ type: "protection", hazards: ["armorDexterity"] }]),
  upgrade("servoMotors", "Сервоприводы", "+10 к Силе; вес брони не считается грузом. Гражданского питания хватает на 1к5 часов.", [{ type: "attribute", stat: "s", value: 10 }]),
  upgrade("concealedWeapon", "Скрытое оружие", "−30 к тестам врагов, ищущих спрятанное в броне оружие.", [{ type: "opposedPenalty", value: -30, conditions: { path: "query.skill", in: ["awareness", "search", "scrutiny"] } }]),
  upgrade("impactGel", "Слой противоударного геля", "+2 ОБ против ударного урона.", [{ type: "armorAdd", value: 2, conditions: dmgType(["Ударный"]) }]),
  upgrade("modernMaterials", "Современные материалы", "Броня больше не считается примитивной.", [{ type: "armorNotPrimitive" }]),
  supTool(BM, "blackPrognosticator", "Прогностикатор", "При ориентировании в Варпе можно бросать Психическое чутьё и Навигацию (Варп) без изученных умений; замена навигатора — тест Силы воли, иначе 1к5 безумия.", [
    { type: "basicSkill", skill: "psyniscience", conditions: use }, { type: "basicSkill", skill: "navigation", conditions: use },
  ]),
  sup(BM, "blackEtherCrystalGlasses", "Эфирные хрустальные очки", "vision", "Взгляд в Варп: нет штрафов за темноту, дым и обычные помехи; живые существа и сущности Варпа видны сквозь стены.", [
    { type: "vision", mode: "warp", ignoreDarkness: true, ignoreSmoke: true },
  ]),
  { ...drug("blackDruggleam", "Блеск", null, "−1к10 к Восприятию и Силе воли на час; тест Выносливости +0, иначе сон на час.", "1", 3600, [
    { type: "modifier", stat: "per", valueFormula: "-1d10", beneficial: false, group: "withdrawal:per" }, { type: "modifier", stat: "wp", valueFormula: "-1d10", beneficial: false, group: "withdrawal:wp" },
  ], { drug: true, onUse: { test: { stat: "t", modifier: 0, label: "Блеск: не уснуть" }, fail: { condition: { status: "unconscious", seconds: 3600 } } } }), source: BM },
  poison("scorchRain", "Дождь с Ожога", "Яд: тест Выносливости −10, иначе 1к5 урона Силе и Выносливости и ещё 1к5 каждой за каждую ступень провала. Нанести на оружие — Химия −10.", { test: { stat: "t", modifier: -10 }, fail: { statDamage: { s: "1d5", t: "1d5" }, perDegree: { s: "1d5", t: "1d5" } } }),
  { ...drug("blackDrughaze", "Мгла", null, "Наркотическое беспамятство на часы; 1к5 урона Интеллекту, Восприятию и Силе воли.", "1d5", 3600, [{ type: "condition", status: "drowsy", beneficial: false }], { drug: true, onUse: { always: { statDamage: { int: "1d5", per: "1d5", wp: "1d5" } } } }), source: BM },
  poison("silverAnathema", "Серебряная анафема", "Яд: тест Выносливости −20, иначе 3к10 ран без учёта брони и бонуса Выносливости.", { test: { stat: "t", modifier: -20 }, fail: { wounds: "3d10" } }),
  poison("needletreeSap", "Сок иглодрева", "Яд: тест Выносливости −20, иначе 1к10 урона Силе и ещё 1к10 за каждую ступень провала.", { test: { stat: "t", modifier: -20 }, fail: { statDamage: { s: "1d10" }, perDegree: { s: "1d10" } } }),
  { ...drug("blackDrugsquall", "Шквал", null, "Сверхъестественные Сила, Выносливость и Восприятие (×2) на 1к5 раундов; за каждый раунд действия — навсегда −1 к Силе, Выносливости и Восприятию.", "1d5", 6, [
    { type: "bonusMultiplier", stat: "s", value: 2 }, { type: "bonusMultiplier", stat: "t", value: 2 }, { type: "bonusMultiplier", stat: "per", value: 2 },
  ], { drug: true, onUse: { permanentPerRound: ["s", "t", "per"] } }), source: BM },
  { ...drug("blackDrugdread", "Ужасть", null, "Без пси-рейтинга — сразу психический феномен. Псайкер получает +2 к пси-рейтингу на 1к5+1 минут; не на ограниченной мощи — +10 к броскам феноменов.", "1d5+1", 60, [{ type: "psyRating", value: 2 }, { type: "phenomenaModifier", value: 10, unlessFettered: true }], { drug: true, onUse: { nonPsykerPhenomenon: true } }), source: BM },
  { ...supTool(ST, "stormPlaguePoison", "Чумной яд", "Оружие получает «Отравленное» на 1к5 раундов; провалившая тест Выносливости цель ещё и теряет 1к10 Ловкости. Здесь — применение яда напрямую к цели.", [], { activationType: "consumable", resources: { doses: { max: 1, value: 1, unit: "доз" } } }), category: "drug", action: "poison", poison: { test: { stat: "t", modifier: 0 }, fail: { statDamage: { ag: "1d10" }, wounds: "1d10" } } },
);
// Тау (таблица 1-3 и системы боескафандров) и стриксиды (2-7).
FEATURES.push(
  sup(TG, "tauPositionRelay", "Позиционный передатчик", "tool", "Голосовая связь до 10 км; попытки заглушить или перехватить сигнал получают −30.", [{ type: "communication", range: 10000 }]),
  sup(TG, "tauBlackSunFilter", "Черносолнечный фильтр", "vision", "Видит в темноте; защищает от ярких вспышек (фотонные гранаты).", [{ type: "vision", mode: "night", ignoreDarkness: true }, protection(["blind"])]),
  sup(TG, "tauPulseAccelerator", "Импульсный ускоритель", "weapon", "Импульсное оружие владельца стреляет в полтора раза дальше.", [{ type: "rangeMultiplier", value: 1.5, weaponName: "Импульсн" }]),
  sup(TG, "tauSuitblackSunSystem", "Система черносолнечных фильтров", "vision", "Система боескафандра: зрение в темноте и защита от вспышек.", [{ type: "vision", mode: "night", ignoreDarkness: true }, protection(["blind"])]),
  sup(TG, "tauSuitsealedHull", "Герметичный корпус", "environment", "Пилот защищён от суровых и токсичных условий среды, пока корпус цел.", [protection(["gas", "water", "vacuum", "temperature"]), { type: "breathing" }]),
  sup(TG, "tauSuittracking", "Прибор слежения", "weapon", "Нет штрафов Дальнего боя за то, что цель движется (бежит).", [{ type: "ignoreRunningTarget" }]),
  sup(TG, "tauSuitjetPack", "Реактивный ранец", "movement", "Пилотирование (Прыжковый ранец) +20: безопасное управляемое падение с любой высоты и короткие прыжки.", [{ type: "safeFall" }]),
  sup(BK, "bestiaryRealityPhase", "Фазорегулятор реальности", "concealment", "Поле скрывает носителя от авгуров и сканеров: −30 к тестам Проницательности и сканирования против него.", [
    { type: "opposedPenalty", value: -30, conditions: { path: "query.skill", in: ["scrutiny", "techUse", "awareness"] } }, { type: "concealment", modes: ["thermal", "scan"] },
  ]),
);
// «Вера и монета» (таблицы 3-9 – 3-11, 3-14) и «Звёзды неравенства» (таблица 2-37).
const FC = { book: "Вера и монета RU" }, SI = { book: "Звёзды неравенства RU" };
const spec = (list) => ({ path: "query.speciality", in: list, reason: "Другая специализация" });
const psySave = { path: "query.purpose", in: ["psychicOpposed", "psychicSave"], reason: "Не защита от психического воздействия" };
FEATURES.push(
  sup(FC, "faithWhisperBoots", "Сапоги-шептуны", "wearable", "+2 ступени успеха при успешном тесте Бесшумного шага (добавьте вручную).", [], { descriptive: true }),
  sup(FC, "faithTabard", "Табард несломленного", "wearable", "С «Чистой верой»: очко судьбы — тест Выносливости против болезни, яда или радиации проходит автоматически с 1к5 ступенями успеха (по решению ведущего).", [], { descriptive: true }),
  sup(FC, "faithDjesset", "Талисман Джессет", "tool", "Считается пси-фокусом; владелец пользуется Пси-чутьём как базовым умением.", [{ type: "basicSkill", skill: "psyniscience" }]),
  sup(FC, "faithEosAmulet", "Звёздный амулет Эос", "wearable", "Раз за игровую сессию можно перебросить проваленную Социальную проверку (по решению ведущего).", [], { descriptive: true }),
  supDrug(FC, "faithAzureCap", "Лазурная шапочка", "Сложный (−10) тест Выносливости или 1к10 раундов галлюцинаций (таблица 5-5); затем +20 к Выносливости и −10 к Восприятию на 1к5 часов, после — 1к5 уровней усталости.", "1d5", 3600, [S("t", 20), S("per", -10, { beneficial: false, group: "drug:per" })], { onUse: { test: { stat: "t", modifier: -10, label: "Лазурная шапочка: галлюцинации" } } }),
  supDrug(FC, "faithRhodopis", "Сок родописа", "1–5 часов: +2 ступени успеха на успешные тесты Товарищества и Интеллекта. Затем Серьёзный (+0) тест Выносливости, иначе −20 к Восприятию на 1к5 часов.", "1d5", 3600, [], { descriptive: true }),
  supDrug(FC, "faithAletheia", "Корень Алетеи", "Сыворотка правды: Тяжёлый (−20) тест Выносливости или полная откровенность на минуту (−20 к встречной Социальной проверке).", "1", 60, [], { descriptive: true }),
  supDrug(FC, "faithDeadfall", "Коматоз", "Тяжёлый (−20) тест Выносливости, иначе подобное смерти состояние на 3к10 часов; найти признаки жизни — −30.", "3d10", 3600, [], { descriptive: true }),
  supTool(FC, "faithMedicusMinistorum", "Медикус Министорум", "+2 ступени успеха при успешной Медике, ступени неудачи −2 (добавьте вручную).", [], { descriptive: true }),
  supTool(FC, "faithAshenSkull", "Пепельный череп", "+10 к Силе воли против психических техник и ментального влияния варп-сущностей.", [S("wp", 10, { conditions: psySave })]),
  supTool(FC, "faithAutoLedger", "Авто-гроссбух", "При Неудаче вольного торговца вычтите 5 из результата броска (таблица 9-41).", [], { descriptive: true }),
  supTool(FC, "faithBypassSpike", "Обходной шип", "+20 к Технопользованию при взломе систем безопасности; каждая ступень успеха сокращает время на минуту.", [M("techUse", 20, { conditions: use })]),
  supTool(FC, "faithBookLucius", "Книга святого Луция", "Раз за бой: 2 полных действия и Ординарный (+10) тест Товарищества — союзники в слышимости +20 к тестам Страха и Подавления до конца схватки (применяет ведущий).", [], { descriptive: true }),
  supTool(FC, "faithCatechismDrusus", "Катехизис святого Друза", "+10 к Командованию. Раз за сессию: Сложный (−10) тест Учёного знания (Тактика Империалис) свободным действием — союзники в 20 м совершают действие Задержка.", [M("command", 10)]),
  supTool(FC, "faithChirurgeonTools", "Инструменты хирургеона", "Раз за игровую сессию можно перебросить проваленный тест Медики (операции, ампутации, импланты) или Допроса.", [], { descriptive: true }),
  supTool(FC, "faithKobrasConfession", "Исповедь Кобры Аквайрра", "+20 к Обыденному знанию (Коронус), Запретному знанию (Ксеносы) и Учёному знанию (Легенды). Найденная инквизитором копия даёт талант «Враг (Инквизиция)».", [
    M("commonLore", 20, { conditions: spec(["koronusExpanse"]) }), M("forbiddenLore", 20, { conditions: spec(["xenos"]) }), M("scholasticLore", 20, { conditions: spec(["legend"]) }),
  ]),
  supTool(FC, "faithDecryptionCogitator", "Когитатор для дешифровки", "Шифры, Грамотность, Учёное знание (Криптология), Тайный язык, Языкознание и Ремесло (Криптограф) считаются базовыми; вместо них можно бросать Технопользование (время ×2).", [
    "ciphers", "literacy", "scholasticLore", "secretTongue", "speakLanguage", "trade"].map((skill) => ({ type: "basicSkill", skill, conditions: use }))),
  supTool(FC, "faithDigestaCalixia", "Дигеста Эмпория Каликсия", "+10 к Коммерции. Очко судьбы — тест Коммерции на переговорах успешен автоматически с 1к5 ступенями успеха.", [M("commerce", 10)]),
  supTool(FC, "faithDrusineIncense", "Друзовы благовония", "Облако диаметром 3 м: «Страх (1)» для демонов и псайкеров без «Чистой веры»; бестелесные и фазовые варп-сущности в облаке теряют особенность на 1к10+20 минут.", [], { descriptive: true }),
  supTool(FC, "faithEmperorsTarot", "Таро Императора", "Раз за сессию псайкер с дисциплиной Прорицания: Серьёзный (+0) тест Ремесла (Предсказатель) и 3к10 минут — временное очко судьбы этому человеку.", [], { descriptive: true }),
  supTool(FC, "faithExcruciator", "Экскруциатор", "+20 к Допросу; демонстрация прибора — +30 к Запугиванию; −20 к Обману с жертвой.", [M("interrogation", 20), M("intimidate", 30, { conditions: use }), M("deceive", -20, { beneficial: false })]),
  supTool(FC, "faithKrytronDetonator", "Крайтрон-плазменный детонатор", "+20 к Минированию. При случайном срабатывании можно потратить очко судьбы и отменить взрыв.", [M("demolitions", 20, { conditions: use })]),
  supTool(FC, "faithLaudHailer", "Глашатай-восхвалитель", "Полудействие: «Страх (1)» на 1к5 раундов; все в 5 м (включая владельца) — Рутинный (+20) тест Выносливости, иначе оглушены на 1к5 раундов.", [], { descriptive: true }),
  supTool(FC, "faithLiberHeresius", "Либер Еретикус", "+30 к Запретному знанию (Демонология, Ересь, Псайкеры, Варп). Провал с числом ступеней больше БСВ — 1 очко порчи.", [M("forbiddenLore", 30, { conditions: { all: [use, spec(["daemonology", "heresy", "psykers", "warp"])] } })]),
  supTool(FC, "faithMaximsMarquette", "Максимы Маркетта", "+10 к Бартеру и Обаянию с последователями Имперского Кредо.", [M("barter", 10, { conditions: eq("query.audience", "creed", "Собеседник — не последователь Кредо") }), M("charm", 10, { conditions: eq("query.audience", "creed", "Собеседник — не последователь Кредо") })]),
  supTool(FC, "faithNotarikon", "Нотарикон семи", "+30 к Учёному знанию (Легенды, Нумерология, Оккультизм) и Ремеслу (Предсказатель). Провал с числом ступеней больше БСВ — 1 очко безумия.", [
    M("scholasticLore", 30, { conditions: { all: [use, spec(["legend", "numerology", "occult"])] } }), M("trade", 30, { conditions: { all: [use, spec(["soothsayer"])] } }),
  ]),
  supTool(FC, "faithSaboteurSupplies", "Инструменты диверсанта", "+20 к Безопасности при вскрытии замков и обходе защиты; врагам −20 к Бдительности, чтобы это услышать.", [M("security", 20, { conditions: use })]),
  supTool(FC, "faithShockCollar", "Шоковый ошейник", "+20 к Дрессуре существа в ошейнике. Провал на 4+ ступени — зверь впадает в Неистовство и нападает, пока не пройден Очень тяжёлый (−30) тест Дрессуры.", [M("wrangling", 20, { conditions: use })]),
  supTool(FC, "faithThorianMissal", "Торианский молитвенник", "+20 к Обыденному знанию (Экклезиархия, Имперское Кредо) и Учёному знанию (Имперское Кредо).", [M("commonLore", 20, { conditions: { all: [use, spec(["imperialCreed"])] } }), M("scholasticLore", 20, { conditions: { all: [use, spec(["imperialCreed"])] } })]),
  supTool(FC, "faithPlasmaSyphon", "Плазменный сифон Улумеати", "Стрелки из плазменного оружия в 30 м: −30 к Дальнему бою; провал на ступени больше БДБ — выстрел уходит в сторону, оружие заклинивает или перегревается (применяет ведущий).", [], { descriptive: true }),
  supTool(FC, "faithVanHeuring", "Компендиум ван Хеуринга", "+10 к Обыденному знанию (Коронус) и Оценке.", [M("commonLore", 10, { conditions: { all: [use, spec(["koronusExpanse"])] } }), M("evaluate", 10, { conditions: use })]),
  supTool(FC, "faithVoidCoffer", "Пустотный сундук", "Почти неразрушим. Открыть без ключа: Адский (−60) тест Технопользования, затем Очень тяжёлый (−30) тест Безопасности.", [], { descriptive: true }),
  // Реликвии (таблица 3-14)
  supTool(FC, "faithBannerWrath", "Знамя гнева", "Держится одной рукой. Союзник в 30 м с Праведным гневом совершает второй тест атаки. Раз за бой Сложный (−10) тест Командования свободным действием: союзники в 30 м перемещаются к знамени на БЛ или атакуют ближайшего врага (применяет ведущий).", [], { descriptive: true }),
  supTool(FC, "faithAlmaceTactica", "Тактика Алмас", "+20 к Учёному знанию (Геральдика, Имперское Кредо, Правосудие, Легенды, Философия, Тактика Империалис). Раз за сессию очко судьбы — авто-успех избавления от осечки с 1к5 ступенями.", [
    M("scholasticLore", 20, { conditions: { all: [use, spec(["heraldry", "imperialCreed", "judgement", "legend", "philosophy", "tacticaImperialis"])] } }),
  ]),
  supTool(FC, "faithAleynikovVial", "Флакон с проклятием Алейниковой", "С «Чистой верой» — дополнительное очко судьбы (только потратить). Разбитый флакон заражает Цепкой гнилью (стр. 105).", [{ type: "fateBonus", value: 1, spendOnly: true }]),
  supTool(FC, "faithFolioLanguor", "Folio Languor", "+10 ко всем тестам Медики при диагностике и лечении болезней; с ним можно создать лекарство от проклятия Алейниковой (Адский (−60) тест Медики, неделя).", [M("medicae", 10, { conditions: purpose("diagnosis") })]),
  supTool(FC, "faithAleynikovMap", "Звёздная карта Алейниковой", "+30 к Навигации (Варп) при маршрутах к планетам из легенды о Когнатии (их выбирает ведущий).", [M("navigation", 30, { conditions: { all: [use, spec(["warp"])] } })]),
  supTool(FC, "faithContriversSignet", "Печатка Изобретателя", "Активация — 10 минут и Тяжёлый (−20) тест Шифров (Вольные торговцы). +10 к Социальным проверкам в мирах Маркетта; раз за сессию очко судьбы — «Равный» и «Хорошая репутация» для одной группы до конца встречи.", [], { descriptive: true }),
  // «Звёзды неравенства», таблица 2-37
  supTool(SI, "starsPlanetaryCodex", "Планетарный кодекс", "Напряжённый (−40) тест Технопользования (с Запретным знанием (Археотех) — Сложный (−10)): данные о планете по усмотрению ведущего.", [], { descriptive: true }),
  supTool(SI, "starsLuminaryTorch", "Факел светоносца", "Горящий факел: +5 к Запугиванию и Командованию. Оружие — в каталоге оружия.", [M("intimidate", 5, { conditions: use }), M("command", 5, { conditions: use })]),
  supTool(SI, "starsMezoaRod", "Перископический шток модели Мезоа", "Выдвигается до 4 м (лучшее качество — 6 м), держит до 150 кг (200).", [], { descriptive: true }),
  supTool(SI, "starsGravPlates", "Портативные панели регулировки гравитации", "Панель 1×1 м, до 10 м вверх; гравитация 0,1–10g, до десяти панелей одним пультом.", [], { descriptive: true }),
  supTool(SI, "starsTenvisBoots", "Гидродинамические ботинки модели Tenvis", "Ходьба по жидкости. Быстрее Полного движения — Серьёзный (+0) тест Ловкости, иначе падение; на суше −10 к Бесшумному шагу и Слежке.", [], { descriptive: true }),
  supTool(SI, "starsGrappleWhip", "Кнут-кошка", "Серьёзный (+0) тест Ближнего боя: зацепиться за предмет в 5 м и подтянуться или подтянуть его. Оружие — в каталоге оружия.", [], { descriptive: true }),
  supTool(SI, "starsMechadendrite", "Исследовательский механодендрит", "+5 к Бдительности и Поиску, +10 к Химпользованию и Ремеслу (Химик). Метатель образцов — в каталоге оружия.", [M("awareness", 5), M("search", 5), M("chemUse", 10), M("trade", 10, { conditions: spec(["chymist"]) })]),
  supTool(SI, "starsSynfordShelter", "Быстровозводимое убежище модели Синфорд", "Сборка полчаса (Серьёзный (+0) тест Технопользования ускоряет на 5 минут за ступень). 15 очков брони; раз за бой Серьёзный (+0) тест — броня 30 на 1к5 раундов. Работает 1к10 месяцев без дозаправки.", [], { descriptive: true }),
);
export const FEATURE_BY_ID = Object.fromEntries(FEATURES.map((d) => [d.id, d]));
export const DESCRIPTIVE_ITEMS = [
  ["clothes", "Одежда и украшения"],
  ["iridescent", "Одеяние из радужной ткани"],
  ["backpack", "Рюкзак (около 50 кг)"],
  ["charm", "Талисман"],
  ["chrono", "Хроно"],
  ["amasec", "Амасек"],
  ["theosophist", "Зелье теософа"],
  ["lho", "Лхо (вызывает зависимость, без численного правила в описании)"],
  ["injector", "Инъектор (1 доза, полное действие)"],
  ["ration", "Паёк"],
  ["recaf", "Рекаф"],
  ["tranq", "Транк"],
  ["delicacies", "Яства"],
  ["baton", "Жезл лорда-капитана"],
  ["dataslate", "Инфопланшет"],
  ["hawk", "Ловчий ястреб (отдельный Actor по бестиарию)"],
  ["magnocular", "Магнокль"],
  ["manacles", "Оковы"],
  ["holster", "Оружейный чехол"],
  ["pict", "Пикт-писец"],
  ["servitor", "Сервитор / сервочереп (отдельный Actor)"],
];
export const LEGACY_GEAR_FEATURES = {
  auspex: "auspex",
  vox: "voxBead",
  medkit: "medkit",
  gas: "respirator",
  night: "photoVisor",
  scanner: "auspex",
  survival: "survivalSuit",
};
export const technicalFeature = (parameters = {}) => ({
  id: "custom",
  name: "Техническая особенность",
  descriptionRu:
    "Настраиваемый внутренний блок; не официальное свойство из книги.",
  source: { book: "Настройка ведущего", page: null },
  category: "technical",
  activationType: "passive",
  triggers: ["check", "environment"],
  conditions: readyConditions,
  effects: [],
  ...parameters,
});
// Canonical item labels stay distinct from the names of their technical mechanisms.
const ITEM_NAMES = {
  preysense: "Визор хищника",
  rebreather: "Дыхательный аппарат",
  synthskin: "Комбинезон из синтекожи",
  survivalSuit: "Костюм для выживания",
  nightCloak: "Ночной плащ",
  recoilGlove: "Перчатка-амортизатор",
  voidSuit: "Пустотный костюм",
  selenite: "Пустотный костюм «Селенит»",
  respirator: "Респиратор или противогаз",
  filterPlugs: "Фильтры-затычки",
  photoVisor: "Фотовизор или фотолинзы",
  chameleoline: "Хамелеолиновый плащ",
  harness: "Страховка",
  medkit: "Медицинская сумка",
  advancedMedkit: "Медицинская сумка (улучшенная)",
  auspex: "Ауспик или сканер",
  gravchute: "Гравишют",
  diagnostor: "Диагностор",
  combiTool: "Комбиинструмент",
  stummer: "Молчун",
  jumpPack: "Прыжковый ранец модели Станков",
  lamp: "Светосфера или фонарь",
  emergencyKit: "Корабельный аварийный набор",
};
for (const d of FEATURES) d.itemName = ITEM_NAMES[d.id] || d.name;
