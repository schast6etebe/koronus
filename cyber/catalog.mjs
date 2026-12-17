/** RT RU 1.03.01, table 5-16 p148; implant descriptions pp147–151. No generic quality bonus. */
const q = (path, eq) => ({ path, eq });
const skill = (skill, value, conditions) => ({
  type: "modifier",
  skill,
  value,
  ...(conditions ? { conditions } : {}),
});
const stat = (stat, value, conditions) => ({
  type: "modifier",
  stat,
  value,
  ...(conditions ? { conditions } : {}),
});
const talent = (id, name) => ({ type: "talent", id, name });
const using = q("query.usingImplant", true),
  fine = q("query.fineWork", true),
  physical = q("query.physicalEffort", true);
const d = (id, name, page, description, extra = {}) => ({
  id,
  name,
  source: { book: "Rogue Trader RU 1.03.01", page },
  descriptionRu: description,
  category: "cyber",
  enabled: true,
  activationType: "passive",
  triggers: ["install", "check", "attack", "environment", "time"],
  conditions: [],
  effects: [],
  resources: {},
  duration: null,
  cooldown: null,
  animation: "gear:cyber",
  ...extra,
});
export const IMPLANTS = [
  d(
    "bionicRespiratory",
    "Бионическая дыхательная система",
    148,
    "+20 Выносливости против летучих токсинов и газового оружия. Низкое: −20 Бесшумному шагу, физические тесты на ступень сложнее. Хорошее: резервная поддержка дыхания.",
    { quality: true, slot: "lungs" },
  ),
  d(
    "bionicArm",
    "Бионическая рука",
    148,
    "Бионическая зона: +2 БВ при получении урона. Низкое: половина Ловкости для тонкой работы этой рукой и −10 НББ/НДБ с её использованием. Хорошее: +10 тонким тестам Ловкости и +10 проверкам Силы этой рукой.",
    { quality: true, location: ["leftArm", "rightArm"], slot: "arm" },
  ),
  d(
    "bionicLegs",
    "Бионические ноги (бёдра, таз)",
    148,
    "+2 БВ при уроне ногам. Низкое: движение вдвое с округлением вверх, после бега Ловкость или падение. Хорошее: Спринт и +20 тестам прыжков.",
    { quality: true, slot: "legs" },
  ),
  d(
    "bionicHeart",
    "Бионическое сердце",
    148,
    "+1 ОБ торсу, складывается с носимой бронёй; талант Спринт.",
    { slot: "heart" },
  ),
  d(
    "miu",
    "Блок мыслеуправления",
    149,
    "Среднее: +10 Пользованию техники, Вождению, Пилотированию через подключённое устройство. Низкое: сначала Сила воли, затем −10. Хорошее: +10 также Логике, Сбору информации, Дальнему бою и общению с машинными духами.",
    { quality: true, active: true, slot: "miu" },
  ),
  d(
    "voxImplant",
    "Вокс-имплантат",
    149,
    "Вживлённая вокс-бусина. Связь до 1 км с учётом помех.",
    { active: true, action: "vox" },
  ),
  d(
    "hellEye",
    "Грозный глаз",
    149,
    "Встроенный хеллпистолет с дальностью 10 м. Доступен при занятых руках и в ближнем бою; не даёт прочих преимуществ бионического зрения.",
    { location: ["leftEye", "rightEye"], slot: "eye", action: "weapon" },
  ),
  d(
    "calculus",
    "Имплантат калькулуса логи",
    149,
    "+10 Грамотности, Логике и Учёному знанию.",
    {
      effects: [
        ...["literacy", "logic", "scholasticLore"].map((k) => skill(k, 10)),
      ],
    },
  ),
  d(
    "cyberSenses",
    "Кибернетические органы чувств",
    149,
    "Среднее: обычное чувство. Низкое: −20 связанным тестам. Хорошее: +20 сопротивлению атакам на выбранное чувство. Глаза могут включать оптический прицел, фотовизор и/или ночное зрение; слух — вокс.",
    { quality: true, sense: true, slot: "sense", options: true },
  ),
  d(
    "augurArray",
    "Комплекс авгуров",
    149,
    "Сосредоточение — частичное действие. Обычный: ауспик 50 м, +20 Бдительности. Низкое: один вид сигнала, 20 м. Хорошее: также переброс проваленных тестов на Восприятии, пока задействован.",
    { quality: true, active: true, action: "scan", signal: true },
  ),
  d(
    "cortex",
    "Кортикальный имплантат",
    149,
    "Среднее: навсегда −к10 НББ, НДБ, Ловкости, Интеллекту, Товариществу и +к10 безумия. Низкое разрушает личность. Хорошее: Сверхъестественный Интеллект ×2 и +к10 безумия.",
    { quality: true, slot: "cortex", irreversible: true },
  ),
  d(
    "lungFilter",
    "Лёгочный фильтр",
    149,
    "Невосприимчивость к вдыхаемым токсичным газам и атмосферным загрязнениям.",
    { effects: [{ type: "protection", hazards: ["gas"] }], slot: "lungFilter" },
  ),
  d(
    "manipulator",
    "Манипуляторный механодендрит",
    149,
    "Длина 1,5 м. +20 Силе при использовании, захват опоры свободным действием. Не позволяет тонкую работу. Оружие: к5+2 У, Примитивное.",
    {
      mech: true,
      location: ["shoulder", "back"],
      action: "manipulator",
      weapon: {
        kind: "melee",
        damage: "1d5+2",
        damageType: "Ударный",
        traits: ["primitive"],
      },
    },
  ),
  d(
    "medical",
    "Медицинский механодендрит",
    150,
    "Длина 2 м. +10 Медике (при изученном умении) и Допросу. Шесть инъекторов, препараты отдельно. Частичное действие: остановить кровотечение. Ампутация — средняя (+0). Скальпель: к5 Р.",
    {
      mech: true,
      location: ["shoulder", "chest"],
      action: "medical",
      resources: { injectors: { max: 6, value: 0, unit: "доз" } },
      weapon: {
        kind: "melee",
        damage: "1d5",
        damageType: "Режущий",
        traits: [],
      },
    },
  ),
  d(
    "memorance",
    "Мнемоимплантат",
    150,
    "Записывает увиденное. +10 Ремеслу (Летописец) и социальным тестам, когда запись действительно помогает. Предоставляет Мнемоник.",
    {
      active: true,
      action: "record",
      effects: [talent("totalRecall", "Мнемоник")],
    },
  ),
  d(
    "locator",
    "Направляющая матрица",
    150,
    "Местоположение, скорость, высота, время и север. Для навигации нужна карта; числового бонуса нет.",
    { action: "locate" },
  ),
  d(
    "optical",
    "Оптический механодендрит",
    150,
    "Длина до 3 м. +10 тестам Восприятия; в темноте +20 зрительным тестам. Убирает штрафы темноты, имеет оптический прицел, ИК-датчики и фонарь.",
    {
      mech: true,
      location: ["shoulder", "chest"],
      active: true,
      action: "scan",
    },
  ),
  d(
    "weaponMiu",
    "Оружейный БМУ",
    150,
    "Один подключённый стрелковый профиль. Стреляет свободным действием в свой ход независимо от прочих действий. Подключение сохраняется.",
    { slot: "weaponMiu", weaponLink: true, action: "weapon" },
  ),
  d("scribe", "Писчая рука", 150, "+10 ко всем следственным тестам.", {
    location: ["leftArm", "rightArm"],
    slot: "arm",
    effects: [skill("*", 10, q("query.investigation", true))],
  }),
  d(
    "subskin",
    "Подкожная броня",
    151,
    "+2 ОБ торсу, рукам и ногам. Складывается с носимой бронёй.",
    {
      slot: "subskin",
      effects: [
        {
          type: "armorAdd",
          value: 2,
          zones: ["body", "leftArm", "rightArm", "leftLeg", "rightLeg"],
        },
      ],
    },
  ),
  d(
    "interlock",
    "Предохранитель",
    151,
    "При нарушении заданного запрета вызывает беспамятство либо смерть — по модели. Условия и последствие подтверждает ведущий.",
    { action: "interlock", restriction: true },
  ),
  d(
    "voidSkin",
    "Пустотная кожа",
    151,
    "Позволяет выдерживать пустоту на к10+3 раундов дольше обычного.",
    {
      slot: "voidSkin",
      effects: [{ type: "vacuumGrace", formula: "1d10+3", rounds: true }],
    },
  ),
  d(
    "utility",
    "Ремесленный механодендрит",
    151,
    "Комбиинструмент +10 Пользованию техники. Шесть доз масла (отдельно). Кадило раз в 15 минут: частичное действие, −5 НББ живым существам в 2 м на раунд; при включённом кадиле +10 обнаружению носителя по запаху. Монозащитный резак.",
    {
      mech: true,
      location: ["shoulder", "back"],
      action: "utility",
      resources: { oil: { max: 6, value: 0, unit: "доз" } },
      weapon: {
        kind: "melee",
        damage: "1d5+СИЛ",
        damageType: "Режущий",
        penetration: 2,
        traits: ["defensive"],
      },
    },
  ),
  d(
    "muscle",
    "Синтемускулы",
    151,
    "Обычные: +1 Бонус Силы. Высшее качество: Сверхъестественная Сила ×2 и −10 проверкам Ловкости.",
    { quality: true, slot: "muscle" },
  ),
  d(
    "ballistic",
    "Стрелковый механодендрит",
    151,
    "Компактный лазпистолет, без прицела. Половина действия в свой ход или реакция; только один выстрел за раунд, полная НДБ.",
    {
      mech: true,
      location: ["shoulder"],
      action: "weapon",
      weapon: {
        kind: "ranged",
        damage: "1d10+1",
        damageType: "Энергетический",
        range: 15,
        ammoMax: 15,
        reload: 2,
        traits: ["reliable"],
      },
    },
  ),
  d(
    "heightened",
    "Усиленные органы чувств",
    151,
    "Талант Обострённые чувства (одно выбранное чувство): +10 к связанным тестам.",
    { sense: true },
  ),
  d(
    "cranial",
    "Черепная броня",
    151,
    "+1 ОБ голове, складывается с носимой бронёй.",
    {
      slot: "cranial",
      effects: [{ type: "armorAdd", value: 1, zones: ["head"] }],
    },
  ),
  ...[
    d('stormBodyBattery','Вживлённая батарея',null,'Заряжается за день от тепла и движения. Питает обычный лазган или хеллган через кожные разъёмы; не питает сложное оборудование.',{slot:'bodyBattery'}),
    d('stormVitae','Витэ-усиление',null,'Даёт талант «Автосангвинация». Поддерживает жизнь при тяжёлых ранениях: среднее качество до 4 ч, хорошее до 8 ч, высшее до 12 ч; возможный шанс выживания 50% — по решению ведущего.',{slot:'vitae',quality:true,effects:[talent('autosanguine','Автосангвинация')]}),
    d('stormBlade','Встроенный клинок',null,'Выдвижной мононож: 1к5 Р, ББ 2. Хорошее качество: Отравленное; высшее: Силовое поле, +2 урона и ББ. Может принимать улучшения.',{location:['leftArm','rightArm'],slot:'arm',quality:true,action:'weapon',weapon:{kind:'melee',damage:'1d5',damageType:'Режущий',penetration:2,traits:[]}}),
    d('stormPainWard','Оберег от боли',null,'Позволяет игнорировать оглушение, штрафы и недобровольные действия от боли при критическом уроне, горении и утоплении. Физические последствия ран сохраняются.',{slot:'painWard'}),
    d('stormDigestive','Пищеварительная бионика',null,'Защищает от токсичной пищи и съеденных ядов. Высшее качество позволяет питаться почти чем угодно.',{slot:'digestive',quality:true,effects:[{type:'protection',hazards:['ingestedPoison']}]}),
    d('stormBlackBones','Чёрные кости',null,'Даёт таланты «Бугрящиеся бицепсы» и «Железная челюсть», +2 к урону голыми руками.',{slot:'bones',effects:[talent('bulgingBiceps','Бугрящиеся бицепсы'),talent('ironJaw','Железная челюсть')]}),
  ].map(x=>({...x,source:{book:'Сквозь шторм RU 1.03',table:'3-15'}})),
  ...[
    d('blackPalmLight','Воровской фонарь',null,'Подкожный светильник в ладони: видны предметы в нескольких сантиметрах, работа с ними без внешнего света (учитывается само). Свет может выдать носителя.',{slot:'palmLight',active:true,effects:[{type:'light',range:0.3}]}),
    d('blackInterkeratic','Межкератические имплантаты',null,'Слои в роговице глаз: особенность «Ночное зрение» и невосприимчивость к вспышкам фотонных гранат (учитывается само).',{slot:'skin',effects:[{type:'vision',mode:'night',ignoreDarkness:true},{type:'protection',hazards:['blind']}]}),
    d('blackNerveMask','Нервная маска',null,'Микроприводы и подкожная синтеплоть меняют лицо: +10 к Маскировке (хорошее качество — +20).',{slot:'face',effects:[skill('disguise',10)]}),
    d('blackWeaponMount','Оружейное крепление',null,'Полное действие — закрепить пистолет или лёгкое оружие: стрельба одной рукой без штрафа и +20 к Ближнему бою против разоружения (учитывается само).',{slot:'weaponMount',active:true,effects:[{type:'oneHanded'},stat('ws',20,q('query.purpose','disarmDefense'))]}),
    d('blackServoLimb','Сервоконечность',null,'Бионическая рука без кисти с тяжёлым инструментом: ею нельзя держать предметы. Оружие ближнего боя: 1к10+4 Р или У, ББ 2, Разрывающее, Несбалансированное.',{slot:'servoLimb',location:['leftArm','rightArm'],active:true,action:'weapon',weapon:{kind:'melee',damage:'1d10+4',damageType:'Режущий',penetration:2,traits:['tearing','unbalanced']}}),
    d('blackEtherWaveReceiver','Улавливатель эфирных волн',null,'Шест у позвоночника проводит психическую энергию: при силе с нажимом +1 к итоговому пси-рейтингу (учитывается само). Низкое качество: +10 к броску феноменов.',{slot:'etherReceiver',active:true,effects:[{type:'psyRatingAdd',value:1,conditions:q('query.psyMode','push')}]}),
  ].map(x=>({...x,source:{book:'Чёрные рынки RU 1.03',table:'2-20'}})),
  // 0.131.0: Only War RU 1.05 — базовая, таблица 6-24 (стр. 201–206); «Молот Императора», таблица 3-20 (стр. 117).
  // Совпадающие с Rogue Trader имплантаты не дублируются (остаются профили RT).
  ...[
    d('owAutosanguine','Автосангвинаторы',null,'При лечении всегда считаетесь легко раненым и восстанавливаете 2 единицы урона в день (учитывает ведущий).',{slot:'vitae'}),
    d('owVoxVoice','Голосовой имплантат',null,'Голос перекрывает грохот битвы — приказы слышны всем. В книге без игромеханики (ведущий).'),
    d('owDataJack','Канал передачи данных',null,'Подключившись кабелем к устройству или хранилищу данных: +10 к «Обыденному знанию», «Сбору информации» или «Пользованию техникой».',{effects:[...['commonLore','inquiry','techUse'].map(k=>skill(k,10,[using]))]}),
    d('owMaglevCoils','Магнитопланная катушка',null,'Парение в 20–30 см над землёй 1к10+БВын минут (частичное действие каждый раунд). Включив при падении — весь урон падения становится 1к10+3 У. Затем 24 часа подзарядки.'),
    d('owMagneticImplants','Магнитные имплантаты',null,'Полное действие и средний (+0) тест Силы воли: притянуть незакреплённый металлический предмет до 1 кг за бонус СВ с 20 м. Нужны «Имплантаты Механикус»; усиливается талантом «Зов железа».'),
    d('owEnergyStore','Накопитель энергии',null,'Полностью заряженный: светоносные батареи не дают усталости, но каждое применение тратит половину заряда. Заряжается за день отдыха.'),
    d('owLuminenCapacitors','Светоносные батареи',null,'Минута и тест Выносливости — зарядить или запитать механизм: простой (+10) батарея или люминатор, средний (+0) батарея лазгана или инфопланшет, трудный (−10) электроника челнока, сложный (−20) батарея лазпушки или сервитор, очень сложный (−30) ядро когитатора или ксенотех. Низкое качество −10, хорошее +10. В бою — только с талантами «Светоносный удар» и «Светоносный взрыв». Нужны «Имплантаты Механикус».',{quality:true}),
  ].map(x=>({...x,source:{book:'Only War RU 1.05',table:'6-24'}})),
  ...[
    d('owTargetingEye','Глаз-прицел',null,'Работает как кибернетический глаз. Частичное действие — боевой режим: «Сверхъестественный Дальний бой (+1)» (высшее качество +2), −20 к «Бдительности», прицелы на оружии не действуют (переключение и бонус учитывает ведущий).',{quality:true}),
    d('owServoArm','Серворука',null,'Механодендрит до 1,5 м: Сила 75 и «Сверхъестественная Сила (+7)» (высшее качество — Сила 85). Заякоривает владельца свободным действием. Атака раз в раунд (стандартная атака или реакция): холодное, 2к10+14 У, ББ 10, Громоздкое. Нужен талант «Механодендрит (Вспомогательный)», для боя — «Механодендрит (Оружейный)».',{quality:true}),
    d('owBuiltInPistol','Встроенный пистолет',null,'В бионической конечности или механодендрите: любой пистолет с улучшением «Компактная версия», магазин вдвое меньше; не стреляет отдельно от конечности. Высшее качество — полностью скрыт (найти: сложный (−20) тест Проницательности). Средний (+0) тест «Пользования техникой» и несколько часов на установку. Добавьте сам пистолет как оружие.'),
  ].map(x=>({...x,source:{book:'Only War: Молот Императора RU 1.05',table:'3-20'}})),
  {...d('starsJointAugment','Аугментация реконфигурации суставов',null,'Суставы поворачиваются на 360°: +20 к Ловкачу, Протискивание вдвое быстрее, +5 к Уклонению (учитывается само). При установке персонаж навсегда теряет 1к5 Силы и Выносливости (вычтите вручную). Доступность: Очень редкая, 2 кг.',{slot:'joints',effects:[skill('contortionist',20),skill('dodge',5)]}),source:{book:'Звёзды неравенства RU',table:'2-37'}},
  {...d('bestiaryExcruciator','Экскруциатор',null,'Стриксидский имплантат контроля пленников. Установка и последствия по «Бестиарию Коронуса», таблица 2-7.',{slot:'cortex',active:true}),source:{book:'Бестиарий Коронуса RU 1.03',table:'2-7'}},
];
export const IMPLANT_BY_ID = Object.fromEntries(IMPLANTS.map((d) => [d.id, d]));
export function implantDefinition(item) {
  const d = IMPLANT_BY_ID[item.profileId];
  if (!d) return null;
  const effects = structuredClone(d.effects),
    good = ["good", "best"].includes(item.quality),
    poor = item.quality === "poor",
    limb = { path: "query.limbs", contains: item.location },
    used = { all: [using] };
  if (d.id === "bionicRespiratory") {
    effects.push(stat("t", 20, q("query.hazard", "gas")));
    if (poor) effects.push(skill("silentMove", -20), skill("*", -10, physical));
    if (good)
      effects.push({ type: "protection", hazards: ["respiratoryFailure"] });
  }
  if (d.id === "bionicArm") {
    effects.push({ type: "zoneToughness", value: 2, zones: [item.location] });
    if (poor)
      effects.push(
        {
          type: "characteristicMultiplier",
          stat: "ag",
          value: 0.5,
          conditions: { all: [limb, fine] },
        },
        ...["ws", "bs"].map((k) => stat(k, -10, limb)),
      );
    if (good)
      effects.push(stat("ag", 10, { all: [limb, fine] }), stat("s", 10, limb));
  }
  if (d.id === "bionicLegs") {
    effects.push({
      type: "zoneToughness",
      value: 2,
      zones: ["leftLeg", "rightLeg"],
    });
    if (poor)
      effects.push(
        { type: "movementMultiplier", value: 0.5, roundUp: true },
        { type: "runFall" },
      );
    if (good)
      effects.push(
        talent("sprint", "Спринт"),
        stat("s", 20, q("query.purpose", "jump")),
      );
  }
  if (d.id === "bionicHeart")
    effects.push(
      { type: "armorAdd", value: 1, zones: ["body"] },
      talent("sprint", "Спринт"),
    );
  if (d.id === "miu") {
    const skills = poor
      ? []
      : good
        ? ["techUse", "pilot", "drive", "logic", "inquiry"]
        : ["techUse", "drive", "pilot"];
    effects.push(
      ...skills.map((k) =>
        skill(k, 10, {
          all: [
            using,
            ...(!good
              ? [{ path: "query.purpose", eq: "machineSpirit", not: true }]
              : []),
          ],
        }),
      ),
    );
    if (poor) effects.push(skill("*", -10, using));
    if (good)
      effects.push(
        skill("*", 10, { all: [using, q("query.purpose", "machineSpirit")] }),
      );
    if (good) effects.push(stat("bs", 10, using));
    if (poor)
      effects.push({ type: "prerequisiteTest", stat: "wp", conditions: using });
  }
  if (d.id === "voxImplant")
    effects.push({ type: "communication", range: 1000 });
  if (d.id === "cyberSenses") {
    if (poor)
      effects.push(skill("*", -20, q("query.sense", item.parameters.sense)));
    if (good)
      effects.push(
        skill("*", 20, {
          all: [
            q("query.sense", item.parameters.sense),
            q("query.sensoryAttack", true),
          ],
        }),
      );
    if (!poor && item.parameters.nightVision)
      effects.push({ type: "vision", mode: "night", ignoreDarkness: true });
    if (!poor && item.parameters.photoVisor)
      effects.push({ type: "vision", mode: "night", ignoreDarkness: true });
    if (!poor && item.parameters.scope) effects.push({ type: "scope" });
    if (!poor && item.parameters.vox)
      effects.push({ type: "communication", range: 1000 });
  }
  if (d.id === "augurArray") {
    effects.push(
      {
        type: "scan",
        range: poor ? 20 : 50,
        signal: poor ? item.parameters.signal : null,
      },
      skill("awareness", 20, using),
    );
    if (good) effects.push({ type: "reroll", stat: "per", conditions: using });
  }
  if (d.id === "cortex" && good)
    effects.push({ type: "bonusMultiplier", stat: "int", value: 2 });
  if (d.id === "manipulator")
    effects.push(
      stat("s", 20, using),
      { type: "noFineManipulation", conditions: using },
      { type: "safeFall", conditions: q("character.anchorValid", true) },
    );
  if (d.id === "medical")
    effects.push(
      skill("medicae", 10, {
        all: [using, { path: "character.skills.medicae.advance", min: 1 }],
      }),
      skill("interrogation", 10, using),
      { type: "amputationDifficulty", value: 0, conditions: using },
    );
  if (d.id === "memorance")
    effects.push(
      skill("trade", 10, {
        all: [
          using,
          q("query.purpose", "copying"),
          q("query.recordRelevant", true),
        ],
      }),
      skill("*", 10, {
        all: [using, q("query.social", true), q("query.recordRelevant", true)],
      }),
    );
  if (d.id === "optical")
    effects.push(
      { ...stat("per", 10), stackWithinSource: true },
      {
        ...stat("per", 20, {
          all: [q("query.sense", "visual"), q("environment.darkness", true)],
        }),
        stackWithinSource: true,
      },
      { type: "vision", mode: "thermal", ignoreDarkness: true },
      { type: "scope" },
      ...(item.parameters.lamp ? [{ type: "light", range: 10 }] : []),
    );
  if (d.id === "utility")
    effects.push(skill("techUse", 10, using), {
      type: "opposedPenalty",
      value: 10,
      conditions: {
        all: [q("query.sense", "smell"), q("item.parameters.censer", true)],
      },
    });
  if (d.id === "muscle")
    effects.push(
      ...(item.quality === "best"
        ? [{ type: "bonusMultiplier", stat: "s", value: 2 }, stat("ag", -10)]
        : [{ type: "bonusAdd", stat: "s", value: 1 }]),
    );
  if (d.id === "heightened")
    effects.push(
      {
        ...skill("*", 10, q("query.sense", item.parameters.sense)),
        stackableWithOthers: true,
      },
      talent(
        "heightenedSenses",
        "Обострённые чувства: " + item.parameters.sense,
      ),
    );
  return { ...d, effects };
}
