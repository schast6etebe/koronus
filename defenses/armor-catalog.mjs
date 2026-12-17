/** RT RU 1.03.01 pp138–139. Ordinary armour never stacks with ordinary armour. */
const all = ["head", "body", "leftArm", "rightArm", "leftLeg", "rightLeg"],
  body = all.filter((z) => z !== "head");
const d = (id, name, type, zones, rating, weight) => ({
  id,
  name,
  type,
  zones,
  rating,
  weight,
  source: { book: "Rogue Trader RU 1.03.01", page: 138 },
});
export const ARMORS = [
  {...d('tauCombatArmor','Боевая броня тау','tau',all,6,12),source:{book:'Руководство по персонажам-тау RU 1.03',table:'1-2'},note:'Шлем с воксом; допускает черносолнечный фильтр и датчик захвата цели.'},
  {...d('tauReconArmor','Разведброня тау','tau',all,4,3),source:{book:'Руководство по персонажам-тау RU 1.03',table:'1-2'},note:'+10 к Скрытности и Бесшумному шагу (учитывается само).'},
  {...d('blackAugmetic','Аугметический доспех машиноведа','carapace',all,7,20),source:{book:'Чёрные рынки RU 1.03',table:'2-16'},note:'Встроенная аугметика и иные особенности доспеха описаны в книге; шаблон применяет ОБ.'},
  {...d('blackXenoChitin','Ксенохитиновая броня','xenos',['body'],5,3),source:{book:'Чёрные рынки RU 1.03',table:'2-16'}},
  {...d('blackVoidStride','Пустотный костюм модели «Поступь»','void',all,2,10),source:{book:'Чёрные рынки RU 1.03',table:'2-16'},note:'Герметичный костюм: защита от вакуума и газов, собственный воздух (учитывается само).'},
  {...d('blackVoidCarapace','Пустотный панцирный доспех','carapace',all,6,16),source:{book:'Чёрные рынки RU 1.03',table:'2-16'},note:'Герметичный доспех: защита от вакуума и газов, собственный воздух (учитывается само).'},
  {...d('blackMeshClothing','Ячеистая одежда','mesh',body,3,1),source:{book:'Чёрные рынки RU 1.03',table:'2-16'}},
  ...[
    ['tauXV25','XV25 «Невидимка»',8,5,'Почти уникальная','Поле невидимости, размер 5 и основные системы ставятся модулями из снаряжения (герметичность, фильтры, слежение учитываются сами). Размер учитывается сам.'],
    ['tauXV8','XV8 «Кризис»',10,6,'Почти уникальная','Размер 6 и основные системы ставятся модулями из снаряжения (герметичность, фильтры, слежение учитываются сами). Размер учитывается сам.'],
    ['tauXV9','XV9 «Угроза»',14,6,'Почти уникальная','Размер 6, фотономёты и основные системы ставятся модулями из снаряжения (герметичность, фильтры, слежение учитываются сами). Размер учитывается сам.'],
    ['tauXV805','XV8-05 «Силовик»',11,6,'Уникальная','Размер 6 и основные системы ставятся модулями из снаряжения (герметичность, фильтры, слежение учитываются сами). Размер учитывается сам.'],
    ['tauXV88','XV88 «Залп»',15,6,'Почти уникальная','Размер 6 и основные системы ставятся модулями из снаряжения (герметичность, фильтры, слежение учитываются сами). Размер учитывается сам.'],
    ['tauXV104','XV104 «Быстрина»',14,7,'Уникальная','Размер 7, нова-реактор и основные системы ставятся модулями из снаряжения (герметичность, фильтры, слежение учитываются сами). Размер учитывается сам.'],
    ['tauXV802','XV8-02 «Иридиевый»',15,6,'Уникальная','Размер 6 и основные системы ставятся модулями из снаряжения (герметичность, фильтры, слежение учитываются сами). Размер учитывается сам.'],
  ].map(([id,name,rating,size,availability,note])=>({...d(id,name,'tauSuit',all,rating,null),source:{book:'Руководство по персонажам-тау RU 1.03',page:38},note:`${note} Доступность: ${availability}. Масса в профиле книги не указана; впишите её при необходимости. Шаблон автоматически применяет только ОБ.`})),
  {...d("krootHide", "Круутская кожаная броня", "kroot", all, 2, 4),source:{book:"Сквозь шторм RU 1.03",page:132}},
  {...d('eldarRaider','Броня эльдара-налётчика','xenos',all,5,4),source:{book:'Сквозь шторм RU 1.03',table:'3-8'},note:'Носитель считается вооружённым мононожом (1к5, ББ 2); отдельную атаку ножом создайте в оружии.'},
  {...d('flexsteel','Костюм из гибкой стали','mesh',body,4,7),source:{book:'Сквозь шторм RU 1.03',table:'3-8'}},
  {...d('thermal','Термальный доспех','thermal',all,3,12),source:{book:'Сквозь шторм RU 1.03',table:'3-8'},note:'Защита от экстремального жара и дыхательный аппарат: особые условия определяет ведущий.'},
  {...d('ironclad','Тяжёлый силовой доспех «Броненосец»','power',all,9,150),source:{book:'Сквозь шторм RU 1.03',table:'3-8'},note:'−20 к Ловкости; Акробатика, Побег и Уклонение автоматически провалены. Батарея 12 часов, перезарядка день. При питании +20 Сила, +1 размер, Автостабилизация, встроенные устройства. Специальные ограничения применяет ведущий.'},
  {...d('orkIronJaw','Железная челюсть','ork',['head'],2,5),source:{book:'Сквозь шторм RU 1.03',table:'3-20'},note:'+2 ОБ голове складываются с другой бронёй головы; +10 к Запугиванию.'},
  {...d('orkSquigSkin','Куртка и штаны из кожи сквига','ork',body,3,4),source:{book:'Сквозь шторм RU 1.03',table:'3-20'},primitiveForNonOrk:true,note:'Для не-орка считается примитивной бронёй.'},
  {...d('orkHeavy','Орочья тяжёлая броня','ork',['body','leftLeg','rightLeg'],4,8),source:{book:'Сквозь шторм RU 1.03',table:'3-20'}},
  {...d('orkHat','Орочья тяжёлая шапка','ork',['head'],2,3),source:{book:'Сквозь шторм RU 1.03',table:'3-20'}},
  {...d('orkMega','Мегаброня','power',all,14,60),zoneRatings:{head:6,body:14,leftArm:10,rightArm:10,leftLeg:10,rightLeg:10},source:{book:'Руководство по персонажам-оркам',table:'1-7'},note:'ОБ: голова 6, торс 14, руки и ноги 10. Под питанием: +30 к Силе и размер на шаг больше. Топлива хватает на 1к5 часов; отключённая мегаброня не даёт ходить. Доступность: —.'},
  // Only War RU 1.05: базовая книга, таблица 6-17; «Щит Человечества», таблица 3-17 (0.127.0). Совпадающие с Rogue Trader доспехи не дублируются.
  ...[
    ['owBeastHides','Звериные шкуры','primitive',['body','leftArm','rightArm'],1,5,'Обычный','6-17'],
    ['owDeathWorldVest','Жилет с мира смерти','carapace',['body'],6,20,'Очень редкий','6-17'],
    ['owFlakGloves','Флак-перчатки','flak',['leftArm','rightArm'],2,1,'Средний','6-17'],
    ['owLightFlakCloak','Лёгкий флак-плащ','flak',body,2,4,'Скудный','6-17'],
    ['owFlakVest','Флак-жилет','flak',['body'],3,5,'Средний','6-17'],
    ['owCarapaceGauntlets','Панцирные перчатки','carapace',['leftArm','rightArm'],5,2,'Редкий','6-17'],
    ['owCarapaceGreaves','Панцирные поножи','carapace',['leftLeg','rightLeg'],5,3,'Редкий','6-17'],
  ].map(([id,name,type,zones,rating,weight,availability,table])=>({...d(id,name,type,zones,rating,weight),source:{book:'Only War RU 1.05',table},note:`Доступность: ${availability}.`})),
  {...d('owCrimsonArmor','Багряный доспех','power',all,6,6),source:{book:'Only War: Щит Человечества RU 1.05',table:'3-17'},note:'Броня Багряной гвардии миров-Станков. Фотовизор хорошего качества; Сверхъестественная Сила (+1) или +1 к уже имеющейся (применяет ведущий). Герметичен со шлемом. Доступность: Почти уникальный.'},
  {...d('owSacredVestments','Священные одеяния','primitive',body,5,12),source:{book:'Only War: Щит Человечества RU 1.05',table:'3-17'},note:'Усиленные облачения служителей Экклезиархии; облик уникален для владельца. Доступность: Редкие.'},
  // «Вера и монета», таблица 3-8
  {...d('faithVaporianMirror','Вапорианская зеркальная броня','carapace',body,5,15),source:{book:'Вера и монета RU',table:'3-8'},note:'+5 ОБ против энергетического урона; −30 к Скрытности и Бесшумному шагу (учитывается само). Доступность: Очень редкая.'},
  {...d('faithZayth','Зейтская механизированная броня','power',all,6,45),source:{book:'Вера и монета RU',table:'3-8'},note:'+30 к Силе и Размер +1 при питании; −20 к Ловкости и к зрительному Восприятию (учитывается само). Респиратор на 10 ч; +20 к Выносливости против жары, радиации и ЭМИ (не автоматизировано). Доступность: Очень редкая.'},
  {...d('faithArtificer','Ремесленная броня','power',all,10,70),source:{book:'Вера и монета RU',table:'3-8'},note:'+20 к Силе и Размер +1 при питании (учитывается само). Герметична, встроенные ауспик, фото-визор и амортизирующие перчатки; особенность «Коренастый». Питание на 24 ч. Доступность: Чрезвычайно редкая.'},
  {...d('faithArtificerBlessed','Ремесленная броня (освящённая)','power',all,10,75),source:{book:'Вера и монета RU',table:'3-8'},note:'Как ремесленная броня; +20 к встречным проверкам Силы воли против психических техник (учитывается само), оружие носителя получает Освящённое (ведущий). Доступность: Почти уникальная.'},
  {...d('faithSabbatHelm','Шлем модели «Шабаш»','carapace',['head'],5,2.5),source:{book:'Вера и монета RU',table:'3-8'},note:'Респиратор и фото-визор хорошего качества; +20 к Силе воли против психических техник (учитывается само). Доступность: Чрезвычайно редкая.'},
  // «Звёзды неравенства», таблица 2-36
  {...d('starsGrappleExo','Экзоскелет Дельфис модель II «Захват»','power',all,9,155),source:{book:'Звёзды неравенства RU',table:'2-36'},note:'+20 к Силе и Размер +1 при питании (учитываются сами); Сверхъестественная Сила (×2) — множителем в окне характеристик; «Коренастый»; −40 к основанным на Ловкости тестам и −20 к Ближнему и Дальнему бою (учитывается само); нельзя бегать. Герметичен, ауспик, хроно, вокс, микробусина, ребризер; питание 24 ч. Надеть — 30 минут. Доступность: Чрезвычайно редкая.'},
  {...d('starsResciscum','Исследовательский костюм «Resciscum»','void',all,4,22),source:{book:'Звёзды неравенства RU',table:'2-36'},note:'Герметичный костюм: ауспик, вокс, ребризер, микробусина, анализ образцов; защита от вакуума и газов (учитывается сама). −10 к Лазанию, Плаванию, Ближнему и Дальнему бою и Ловкости (учитывается само). Доступность: Редкая.'},
  d("hide", "Толстая кожаная / меховая броня", "primitive", body, 2, 7),
  d("chain", "Кольчуга / шкура грокса", "primitive", body, 3, 15),
  d("feudal", "Латы с феодального мира", "primitive", all, 5, 30),
  d("beast", "Шкура ожогского зверя", "primitive", ["body"], 6, 20),
  d("flakHelmet", "Флак-шлем", "flak", ["head"], 2, 2),
  d("flakCloak", "Флак-плащ", "flak", body, 3, 8),
  d("flakCoat", "Флак-шинель", "flak", body, 3, 5),
  d("guardFlak", "Гвардейский флак-доспех", "flak", all, 4, 11),
  d("meshCowl", "Ячеистый капюшон", "mesh", ["head"], 3, 0.5),
  d("xenoMesh", "Ксеноячеистая броня", "mesh", body, 3, 2),
  d("meshCloak", "Ячеистый боевой плащ", "mesh", body, 4, 1.5),
  d("meshVest", "Ячеистый жилет", "mesh", ["body"], 4, 2),
  d("carapaceHelmet", "Панцирный шлем", "carapace", ["head"], 4, 2),
  d("enforcer", "Лёгкий панцирь силовика", "carapace", all, 5, 15),
  d("carapaceChest", "Панцирный нагрудник", "carapace", ["body"], 6, 7),
  d("stormtrooper", "Панцирь штурмовика", "carapace", all, 6, 15),
  d("bodyglove", "Бронекомбинезон", "bodyglove", body, 3, 5),
  d("lightPower", "Лёгкий силовой доспех", "power", all, 7, 40),
  d("power", "Силовой доспех", "power", all, 8, 65),
];
export const ARMOR_BY_ID = Object.fromEntries(ARMORS.map((d) => [d.id, d]));
export function armorItems(actor) {
  return (actor.getFlag?.("koronus", "combatData")?.armorItems || []).map(
    (i) => ({
      ...i,
      quality: ["poor", "common", "good", "best"].includes(i.quality)
        ? i.quality
        : "common",
      equipped: i.equipped !== false && i.carried !== false,
      carried:i.carried!==false,
      parameters: { ...i.parameters },
    }),
  );
}
export const ironcladWorn=actor=>armorItems(actor).some(i=>i.profileId==='ironclad'&&i.equipped);
export const ironcladPowered=actor=>armorItems(actor).some(i=>i.profileId==='ironclad'&&i.equipped&&i.parameters.powered&&(i.parameters.powerSource==='external'||Number(i.parameters.powerEnd)>Number(globalThis.game?.time?.worldTime||0)));
export function armorItemRating(item, query = {}, zone = null) {
  const d = ARMOR_BY_ID[item.profileId];
  if (!d) return 0;
  let rating = (zone && d.zoneRatings?.[zone] != null ? d.zoneRatings[zone] : d.rating) + (item.quality === "best" ? 1 : 0);
  if (item.quality === "good" && query.firstAttack) rating++;
  if (d.type === "flak" && query.blast && !query.blastCenter) rating++;
  return rating;
}
export function ordinaryArmor(actor, zone, query = {}) {
  return armorItems(actor)
    .filter(
      (i) =>
        i.equipped && i.carried && i.profileId!=='orkIronJaw' &&
        ARMOR_BY_ID[i.profileId]?.zones.includes(zone) &&
        !(zone === "head" && i.parameters.helmetRemoved),
    )
    .map((i) => ({
      name: ARMOR_BY_ID[i.profileId].name,
      value: armorItemRating(i, query, zone),
      source: "armorItem:" + i.id,
      primitive: ARMOR_BY_ID[i.profileId].type === "primitive" || (ARMOR_BY_ID[i.profileId].primitiveForNonOrk && !['Орксар','Чудила'].includes(actor.system?.bio?.originPath?.career?.value)),
      quality: i.quality,
      type: ARMOR_BY_ID[i.profileId].type,
    }));
}
export function armorEffects(actor, query = {}) {
  const items = armorItems(actor).filter((i) => i.equipped),
    effects = [],
    now = Number(globalThis.game?.time?.worldTime) || 0;
  const add = (id, e) =>
    effects.push({
      ...e,
      conditions: null,
      source: "armorItem:" + id,
      sourceName:
        ARMOR_BY_ID[items.find((i) => i.id === id)?.profileId]?.name || "Броня",
      definitionId: "armor:" + id,
      featureId: "armor:" + id,
    });
  const legacy = Object.values(
    actor.getFlag?.("koronus", "combatData")?.armor || {},
  );
  if (legacy.some((a) => a.quality === "poor"))
    effects.push({
      type: "modifier",
      stat: "ag",
      value: -10,
      source: "legacyArmor",
      sourceName: "Низкокачественная броня",
      definitionId: "legacyArmor:poor",
    });
  if (legacy.some((a) => a.rating + (a.quality === "best" ? 1 : 0) > 7))
    for (const skill of ["concealment", "silentMove"])
      effects.push({
        type: "modifier",
        skill,
        value: -30,
        source: "legacyArmor",
        sourceName: "Тяжёлая броня",
        definitionId: "armor:heavy",
      });
  const poor = items.find((i) => i.quality === "poor");
  // Свойства конкретных доспехов из дополнений.
  for(const i of items){
    if(i.profileId==='tauReconArmor'){add(i.id,{type:'modifier',skill:'concealment',value:10});add(i.id,{type:'modifier',skill:'silentMove',value:10});}
    if(['blackVoidStride','blackVoidCarapace'].includes(i.profileId)&&!i.parameters.helmetRemoved){add(i.id,{type:'protection',hazards:['gas','vacuum','water']});add(i.id,{type:'breathing'});}
    const suitSize={tauXV25:5,tauXV8:6,tauXV9:6,tauXV805:6,tauXV88:6,tauXV104:7,tauXV802:6}[i.profileId];
    if(suitSize)add(i.id,{type:'sizeAdd',value:suitSize-4});
  }
  for(const jaw of items.filter(i=>i.profileId==='orkIronJaw')){
    add(jaw.id,{type:'armorAdd',value:armorItemRating(jaw),zones:['head']});
    add(jaw.id,{type:'modifier',skill:'intimidate',value:10});
  }
  if (poor) add(poor.id, { type: "modifier", stat: "ag", value: -10 });
  // 0.115.0: «Вера и монета», «Звёзды неравенства»
  for(const i of items){
    if(i.profileId==='faithVaporianMirror'){add(i.id,{type:'armorAdd',value:5,conditions:{path:'query.damageType',in:['Энергетический'],reason:'Другой тип урона'}});for(const skill of ['concealment','silentMove'])add(i.id,{type:'modifier',skill,value:-30});}
    if(i.profileId==='faithZayth'){add(i.id,{type:'modifier',stat:'ag',value:-20});add(i.id,{type:'modifier',stat:'per',value:-20,conditions:{path:'query.sense',eq:'visual',reason:'Не зрительная проверка'}});}
    if(['faithArtificerBlessed','faithSabbatHelm'].includes(i.profileId)&&!(i.profileId==='faithSabbatHelm'&&i.parameters.helmetRemoved))add(i.id,{type:'modifier',stat:'wp',value:20,conditions:{path:'query.purpose',in:['psychicOpposed','psychicSave'],reason:'Не защита от психической техники'}});
    if(i.profileId==='starsGrappleExo'){add(i.id,{type:'modifier',stat:'ag',value:-40});for(const stat of ['ws','bs'])add(i.id,{type:'modifier',stat,value:-20});}
    if(i.profileId==='starsResciscum'){if(!i.parameters.helmetRemoved){add(i.id,{type:'protection',hazards:['gas','vacuum','water']});add(i.id,{type:'breathing'});}
      for(const stat of ['ag','ws','bs'])add(i.id,{type:'modifier',stat,value:-10});for(const skill of ['climb','swim'])add(i.id,{type:'modifier',skill,value:-10});}
  }
  const ironclad=items.find(i=>i.profileId==='ironclad');
  if(ironclad)add(ironclad.id,{type:'modifier',stat:'ag',value:-20});
  const heavy = items.find((i) => armorItemRating(i) > 7);
  if (heavy)
    for (const skill of ["concealment", "silentMove"])
      add(heavy.id, { type: "modifier", skill, value: -30 });
  const power = items
    .filter(
      (i) =>
        ARMOR_BY_ID[i.profileId]?.type === "power" &&
        i.parameters.powered &&
        (i.parameters.powerSource !== "civilian" ||
          i.parameters.powerEnd > now),
    )
    .sort(
      (a, b) =>
        ARMOR_BY_ID[b.profileId].rating - ARMOR_BY_ID[a.profileId].rating,
    )[0];
  if (power) {
    add(power.id, {
      type: "attribute",
      stat: "s",
      value: ['orkMega','faithZayth'].includes(power.profileId) ? 30 : ['power','ironclad','faithArtificer','faithArtificerBlessed','starsGrappleExo'].includes(power.profileId) ? 20 : 10,
    });
    if (['power','ironclad','orkMega','faithZayth','faithArtificer','faithArtificerBlessed','starsGrappleExo'].includes(power.profileId))
      add(power.id, { type: "sizeAdd", value: 1 });
  }
  for (const i of items) {
    if (
      !ARMOR_BY_ID[i.profileId]?.zones.includes("head") ||
      i.parameters.helmetRemoved
    )
      continue;
    if (i.parameters.autoSenses)
      add(i.id, {
        type: "modifier",
        skill: "*",
        value: 10,
        stackableWithOthers: true,
        conditions: null,
        ...(query.sense === "visual" ? {} : { value: 0 }),
      });
    if (i.parameters.nightVision)
      add(i.id, { type: "vision", mode: "night", ignoreDarkness: true });
    if (i.parameters.vox)
      add(i.id, {
        type: "communication",
        range: i.parameters.vox === "bead" ? 1000 : null,
      });
  }
  return effects;
}

/** Броня с печатями-оберегами на зоне: ручная запись зоны или надетый предмет брони с отметкой. */
export function wardedAt(actor, zone = "body") {
  if (actor?.getFlag?.("koronus", "combatData")?.armor?.[zone]?.warded) return true;
  return armorItems(actor).some((i) => i.equipped && i.carried && i.parameters?.warded && ARMOR_BY_ID[i.profileId]?.zones.includes(zone));
}
