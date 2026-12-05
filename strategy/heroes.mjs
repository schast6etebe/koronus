// Герои стратегической карты — как агенты Total War. Чистые функции.
// Герой — персонаж игрока на карте: ходит сам или с армией, раз в ход выполняет действие (тест навыка из его листа),
// даёт армии постоянные бонусы. Герои не погибают: при неудаче или покушении они ранены и пропускают ходы.
import {newId} from './map.mjs';

/** Навыки листа персонажа (ключи system.skills) с подписями. */
export const SKILL_LABEL={awareness:'Бдительность',search:'Поиск',tracking:'Выслеживание',demolitions:'Подрывное дело',concealment:'Скрытность',security:'Безопасность',
  silentMove:'Бесшумность',techUse:'Пользование техникой',command:'Командование',charm:'Обаяние',intimidate:'Запугивание',deceive:'Обман',commerce:'Торговля',
  logic:'Логика',medicae:'Медицина',psyniscience:'Пси-чутьё',invocation:'Ритуалы / Воззвание',navigation:'Навигация',drive:'Вождение',pilot:'Пилотирование',
  scholasticLore:'Учёные знания',forbiddenLore:'Запретные знания',commonLore:'Обычные знания',survival:'Выживание',interrogation:'Допрос',inquiry:'Расследование',climb:'Лазание',evaluate:'Оценка',scrutiny:'Проницательность'};

/**
 * Действия героев. target: self — на себя/свой гекс; ownArmy — своя армия в гексе героя; enemyArmy — враг в радиусе range;
 * enemyHero — чужой герой в радиусе range; hex — гекс в радиусе range; region — регион, где стоит герой.
 * mod — модификатор теста; perCycle — не чаще раза за цикл снабжения. Числа эффектов стартовые, баланс позже.
 */
export const ACTIONS={
  scout:{label:'Разведка',skills:['awareness','search','tracking'],target:'self',mod:10,text:'Вдвое больше зона видимости героя и его армии на 1 ход; раскрывает армии в засаде рядом (но не героев).'},
  stealSignal:{label:'Кража данных',skills:['security','deceive'],target:'self',mod:0,every:10,dynasty:'rt3',text:'Только герои Дон Карреона (своё правило). В регионе врага с главной базой или пеленгатором: забирает до 2 ступеней текущего этапа пеленга владельца себе. Провал на 3 ступени и хуже — герой ранен.'},
  signal:{label:'Пеленг сигнала',skills:['psyniscience','awareness','navigation'],target:'self',mod:0,every:10,text:'Замер расстояния до источника сигнала из гекса героя. Ступени успеха сужают кольцо.'},
  explore:{label:'Исследовать',skills:['scholasticLore','forbiddenLore','search','commonLore'],target:'self',mod:0,text:'Изучает точку интереса в гексе героя. Без нужного навыка −25.'},
  rescue:{label:'Освободить пленных',skills:['silentMove','concealment','security'],target:'self',mod:-20,text:'Сложный тест (−20): колонна пленных Хаоса в гексе героя или соседнем освобождена. Герой в любом случае погибает и возвращается на главную базу через 5 ходов.'},
  sabotage:{label:'Диверсия',skills:['demolitions','concealment','security'],target:'enemyArmy',range:1,mod:-10,text:'Вражеская армия рядом теряет 10% хитов +5% за ступень. Каждая следующая диверсия фракции в цикле −15. Против армии в городе — ещё порядок региона −20%.'},
  mines:{label:'Заложить мины',skills:['demolitions','techUse'],target:'hex',range:1,mod:0,choose:'mineType',text:'Противопехотные или противотанковые. Каждый отряд нужного типа во вражеской армии, вошедшей в гекс, бросает d100 против ключевой характеристики подрывника: выше — цел, ниже — 1d5 чистого урона.'},
  build:{label:'Быстрая постройка',skills:['techUse','commerce','command'],target:'region',mod:0,text:'В своём регионе без постройки возводит склад, укрепление, пеленгатор или посадочную площадку.'},
  psystrike:{label:'Психический удар',skills:['psyniscience','invocation'],target:'enemyArmy',range:2,mod:-10,text:'Армия в 2 гексах теряет 10% хитов +1% за ступень. Провал — психический феномен по таблице для героев карты.'},
  assassinate:{label:'Устранить героя',skills:['concealment','silentMove','deceive'],target:'enemyHero',range:1,mod:-20,text:'Чужой герой рядом тяжело ранен на 2 хода. Каждая следующая попытка фракции в цикле ещё −15.'},
  inspire:{label:'Воодушевить',skills:['command','charm','invocation'],target:'ownArmy',mod:10,every:3,text:'Мораль своей армии в гексе +5% +1% за ступень. Раз в 3 хода.'},
  heal:{label:'Полевой госпиталь',skills:['medicae'],target:'ownArmy',mod:0,every:3,text:'Хиты пехоты своей армии в гексе +5% +1% за ступень. Раз в 3 хода.'},
  terror:{label:'Устрашение',skills:['intimidate','command'],target:'enemyArmy',range:1,mod:0,text:'Мораль вражеской армии рядом −5% −1% за ступень сверх первой (не ниже 50%).'},
  drive:{label:'Марш-бросок',skills:['drive','pilot','navigation'],target:'ownArmy',mod:0,text:'Своя армия в гексе в следующий ход +1 очко хода, +2 — если в ней нет тяжёлой техники и артиллерии.'},
  agitate:{label:'Склонить регион',skills:['charm','deceive','command'],target:'region',mod:-10,text:'Порядок региона героя +40%. Ничейный регион без врагов, где порядок дошёл до +100%, переходит к фракции.'},
  logistics:{label:'Логистика',skills:['commerce','logic'],target:'self',mod:0,perCycle:true,text:'Фракция сразу получает 2 очка снабжения +1 за ступень. Раз за цикл.'},
  recruit:{label:'Вербовка',skills:['command','charm','intimidate'],target:'ownArmy',mod:0,perCycle:true,text:'В свою армию в гексе приходит отряд самого дешёвого проекта ростера бесплатно. Раз за цикл.'},
  whisper:{label:'Шёпот Тёмных Богов',skills:['deceive','charm','intimidate'],target:'enemyArmy',range:1,mod:0,relation:{key:'chaos',max:-1},text:'Против армии династии с отношениями к Хаосу −1 и ниже: мораль −10% −1% за ступень; скверна региона +5%.'},
  corrupt:{label:'Разложение изнутри',skills:['deceive','charm','command'],target:'enemyArmy',range:1,mod:-10,relation:{key:'chaos',max:-2},text:'Самый морально слабый отряд армии бросает d100+10 против броска героя: не перебил — переходит к Хаосу.'},
  uprising:{label:'Подготовить восстание',skills:['deceive','command','charm'],target:'self',mod:-10,ownRelation:{key:'chaos',min:2},text:'Порядок региона героя −30%, скверна +5%.'},
  scrapcode:{label:'Скрап-код',skills:['techUse','security'],target:'enemyArmy',range:1,mod:-10,relation:{key:'darkMechanicum',max:-1},text:'Техника армии теряет 5% хитов +1% за ступень; скверна региона +5%.'},
  inventory:{label:'Опись',skills:['commerce','logic','scholasticLore'],target:'self',mod:0,perCycle:true,ownRelation:{key:'administratum',min:2},text:'Регион героя изучается мгновенно: заметка ведущего показывается фракции, все точки интереса региона сразу исследуются, регион отмечен как изученный. Раз за цикл.'},
  requisition:{label:'Имперская реквизиция',skills:['command','commerce','charm'],target:'ownArmy',mod:0,perCycle:true,ownRelation:{key:'administratum',min:3},text:'1 самый базовый отряд (не специалист) со всеми улучшениями в свою армию. Раз за цикл.'},
  investigate:{label:'Расследование',skills:['inquiry','awareness','scrutiny'],target:'self',mod:0,ownRelation:{key:'arbites',min:1},text:'Обнаруживает в 2 гексах мины, чужих героев и армии в засаде.'},
  arrest:{label:'Арест',skills:[],noTest:true,target:'enemyHero',range:1,mod:0,ownRelation:{key:'arbites',min:2},text:'Видимый чужой герой рядом. Состязание в 3 этапа: Ловкость, Сила, лучший из Командования / Запугивания / Допроса против Силы, Стойкости, Воли. Проиграл — арестован на 2 хода +1 за каждые 2 ступени перевеса (до 5); проиграл арестующий — 1 ход восстанавливается. Шпиона находит сразу.'},
  excavate:{label:'Раскопки',skills:[],noTest:true,target:'self',mod:0,text:'Любой гекс, 2 хода без теста: местность открывается насовсем, можно найти склеп и уникальную постройку.'},
  duel:{label:'Дуэль',skills:[],noTest:true,target:'enemyHero',range:1,mod:0,text:'Видимый чужой герой на соседнем гексе: сцена боя 1 на 1 с токенами из листов персонажей; карту рисует ведущий.'},
  marksman:{label:'Меткий выстрел',skills:[],stat:'bs',target:'enemyHero',range:2,mod:-20,text:'Чужой герой в 2 гексах ранен (−20 ко всем действиям на 2 хода); больше 3 ступеней — тяжело ранен на 2 хода.'},
  caravan:{label:'Торговый караван',skills:['commerce','evaluate'],target:'self',mod:0,perCycle:true,text:'В своём регионе с постройкой: +3 снабжения +1 за ступень. Раз за цикл.'},
  repair:{label:'Полевой ремонт',skills:['techUse'],target:'ownArmy',mod:0,every:3,text:'Хиты техники своей армии +5% +1% за ступень. Раз в 3 хода.'},
  breakthrough:{label:'Прорыв сквозь местность',skills:['navigation'],target:'ownArmy',mod:0,text:'Армия с героем в следующий ход платит 1 очко за любую местность.'},
  litany:{label:'Литания веры',skills:['invocation','command'],target:'ownArmy',mod:0,text:'Своя армия в следующей битве не бежит и получает +10% морали.'},
  spyNet:{label:'Шпионская сеть',skills:['deceive','inquiry'],target:'hex',range:1,mod:0,text:'Герой внедряется во вражескую армию или город рядом: фракция видит состояние, состав и передвижения цели. Каждый ход шпион бросает тест; раскрыт — бежит на соседний гекс, шанс гибели — средний навык армии. «Арест» находит сразу.'},
  airDrop:{label:'Воздушный десант',skills:['pilot'],target:'ownArmy',mod:0,text:'В следующей битве армии 3 отряда +1 за ступень можно высадить в любую часть карты.'},
  storm:{label:'Штурм',skills:['command','climb'],target:'hex',range:1,mod:0,text:'На свою армию в гексе: +10% урона в следующей битве. На вражескую крепость рядом: укрепление теряет 1 уровень.'},
  surveyRegion:{label:'Изучить регион',skills:[],noTest:true,target:'self',mod:0,text:'Базовое действие всех героев: герой организует изучение местности и поиски. 4 хода (Дикари: −1 — 5, +1 — 3) герой стоит в регионе и ничего больше не делает; ушёл, задержан или ранен — изучение сбрасывается. Итог: регион изучен, открыты его особые ресурсы. Точки интереса изучаются отдельно.'},
  blessMad:{label:'Благословение безумца',skills:['charm'],target:'ownArmyNear',range:2,mod:0,perCycle:true,ownRelation:{key:'madmen',min:2},text:'Своя армия в 2 гексах: при успехе сразу получает знамение по положительной таблице, без броска шанса. Раз за цикл.'},
  curseMad:{label:'Проклятие безумца',skills:['charm'],target:'enemyArmy',range:2,mod:-10,perCycle:true,ownRelation:{key:'madmen',min:2},text:'Вражеская армия в 2 гексах: при успехе получает знамение по таблице −1 (заменяет её знамение). Раз за цикл.'},
  prophecy:{label:'Пророчество',skills:[],noTest:true,target:'self',mod:0,perCycle:true,ownRelation:{key:'madmen',min:3},text:'Ведущий даёт правдивое, но смутное предупреждение о будущем. Раз за цикл.'},
  ambush:{label:'Засада',skills:[],noTest:true,target:'ownArmy',commanderOnly:true,mod:0,ownRelation:{key:'savages',min:2},text:'Только командир армии. Армия невидима чужим армиям и стоит на месте; шанс заметить — как у засады командира (видна после броска на обнаружение, «Разведки» или «Расследования»); вошедший враг отбивается от засады в бою.'},
  summonTribes:{label:'Призыв племён',skills:['command','charm','survival'],target:'ownArmy',mod:0,perCycleCount:3,ownRelation:{key:'savages',min:2},text:'Отряд «Дикие воины» в свою армию. 3 раза за цикл.'},
  consecrate:{label:'Освящение отряда',skills:[],noTest:true,target:'ownArmy',mod:0,ownRelation:{key:'mechanicus',min:1},text:'Техножрец Механикус: один отряд своей армии в гексе получает одно улучшение сверх базы ростера (одно на отряд). Цена — очки снабжения; не больше 3 отрядов за цикл.'},
  purge:{label:'Очищение',skills:[],noTest:true,target:'self',mod:0,ownRelation:{key:'ecclesiarchy',min:1},text:'Миссионер: 3 веры → скверна Хаоса −50. Только рядом (2 гекса) с армией Хаоса или на земле Хаоса.'},
  interrogate:{label:'Допрос пленных',skills:['interrogation','intimidate','inquiry'],target:'self',mod:0,text:'После победы рядом: следующий «Пеленг сигнала» фракции получает фиксированную +1 ступень.'},
};
/** Пассивные бонусы армии, к которой присоединён герой. */
export const PASSIVES={
  vision:'Зоркий глаз: обзор армии +1',inspired:'один отряд армии «Воодушевлён» (+1 к урону)',noRout:'Несгибаемые: армия не бежит',noForcedLoss:'Выносливость марша: форсированный марш без потерь',
  attritionHalf:'Бережливость: истощение вдвое меньше',ignoreRivers:'Переправщик (командир): реки, каньоны и горы проходимы, такой шаг — весь ход',mp:'Быстрые ноги (командир): +1 очко хода армии',
  fieldRepair:'Ремонт на ходу: техника армии чинится на 10% за ход и на чужой земле',evacuate:'Эвакуация раненых (элитный командир): после битвы половина уничтоженных отрядов уходит в резерв ранеными',
};
/** Пассивы, которые действуют, только если герой — командир армии. */
export const COMMANDER_PASSIVES=new Set(['ignoreRivers','mp','evacuate']);
/** Роли героев. Можно назвать героя как угодно (например, «Пиромант»); «Своя роль» — любые 3 действия. */
export const ROLES={
  // Стили игры (основа героя, по 3 навыка — документ «навыки героев»). Ключи — как стили во вкладке «Герои».
  commander:{label:'Полководец',style:true,actions:['inspire','terror'],passive:'noForcedLoss'},
  diplomat:{label:'Дипломат',style:true,actions:['agitate','spyNet','logistics'],passive:''},
  merchant:{label:'Торговец',style:true,actions:['caravan','logistics','build'],passive:''},
  duelist:{label:'Дуэлянт',style:true,actions:['marksman','terror','inspire'],passive:''},
  marksman:{label:'Стрелок',style:true,actions:['marksman','scout'],passive:'vision'},
  scout:{label:'Разведчик',style:true,actions:['scout','sabotage'],passive:'vision'},
  psyker:{label:'Псайкер',style:true,actions:['psystrike','signal','terror'],passive:''},
  tech:{label:'Техножрец',style:true,actions:['repair','build','mines'],passive:''},
  navigator:{label:'Навигатор',style:true,actions:['breakthrough','signal'],passive:'ignoreRivers'},
  zealot:{label:'Святой воин',style:true,actions:['litany','inspire'],passive:'noRout'},
  scholar:{label:'Учёный',style:true,actions:['explore','signal','interrogate'],passive:''},
  schemer:{label:'Интриган',style:true,actions:['spyNet','assassinate','agitate'],passive:''},
  explorer:{label:'Первопроходец',style:true,actions:['explore','drive'],passive:'attritionHalf'},
  pilot:{label:'Пилот',style:true,actions:['airDrop','drive'],passive:'mp'},
  brute:{label:'Громила',style:true,actions:['storm','terror','recruit'],passive:''},
  healer:{label:'Лекарь',style:true,actions:['heal','inspire'],passive:'attritionHalf'},
  // Старые роли (до стилей): остаются у героев, уже стоящих на карте; новым не предлагаются.
  warlord:{label:'Военачальник',legacy:true,actions:['inspire','terror','drive'],passive:'noForcedLoss'},
  seneschal:{label:'Сенешаль',legacy:true,actions:['logistics','recruit','agitate'],passive:'attritionHalf'},
  astropath:{label:'Астропат',legacy:true,actions:['signal','scout','interrogate'],passive:'vision'},
  techpriest:{label:'Техножрец',legacy:true,actions:['build','explore','mines'],passive:'ignoreRivers'},
  sapper:{label:'Инженер-сапёр',legacy:true,actions:['mines','build','sabotage'],passive:'noForcedLoss'},
  saboteur:{label:'Диверсант',legacy:true,actions:['sabotage','mines','assassinate'],passive:'vision'},
  voidborn:{label:'Пустотник-пилот',legacy:true,actions:['drive','scout','sabotage'],passive:'mp'},
  preacher:{label:'Проповедник',legacy:true,actions:['inspire','agitate','terror'],passive:'attritionHalf'},
  medic:{label:'Медик',legacy:true,actions:['heal','inspire','explore'],passive:'attritionHalf'},
  assassin:{label:'Убийца',legacy:true,actions:['assassinate','sabotage','scout'],passive:'vision'},
  // Роли героев фракций (открываются отношениями; доступны только героям с таким листом). Действия — заготовка.
  sslythGuard:{label:'Телохранитель-сслиф',actions:['terror','assassinate','scout'],passive:'noForcedLoss',relationHero:true},
  sslythChampion:{label:'Великий воин сслифов',actions:['terror','inspire','assassinate'],passive:'noForcedLoss',relationHero:true},
  eldarRetinue:{label:'Эльдар из свиты',actions:['scout','psystrike','signal'],passive:'vision',relationHero:true},
  krootScout:{label:'Герой-разведчик крутов',actions:['scout','explore','sabotage'],passive:'vision',relationHero:true},
  sadist:{label:'Герой-садист друкхари',actions:['terror','interrogate','assassinate'],passive:'vision',relationHero:true},
  jokaeroTech:{label:'Техносавант джокаэро',actions:['build','mines','explore'],passive:'vision',relationHero:true},
  adeptAdmin:{label:'Адепт Администратума',actions:['logistics','inventory','requisition'],passive:'attritionHalf',relationHero:true},
  arbitrator:{label:'Герой-арбитр',actions:['interrogate','terror','investigate','arrest'],passive:'vision',relationHero:true},
  chaosCultist:{label:'Герой-культист',actions:['whisper','corrupt','uprising'],passive:'vision',relationHero:true},
  traitorElite:{label:'Предатель Астартес',actions:['terror','assassinate','inspire'],passive:'noForcedLoss',relationHero:true},
  heretek:{label:'Герой-еретех',actions:['scrapcode','build','sabotage'],passive:'vision',relationHero:true},
  prophet:{label:'Безумный пророк',actions:['blessMad','curseMad','prophecy'],passive:'noRout',relationHero:true},
  tribalChief:{label:'Вождь дикарей',actions:['scout','ambush','summonTribes'],passive:'vision',relationHero:true},
  astartesHero:{label:'Космодесантник ордена',actions:['inspire','terror','assassinate','scout'],passive:'noRout',relationHero:true},
  missionary:{label:'Миссионер Экклезиархии',actions:['purge','inspire','agitate'],passive:'inspired',relationHero:true},
  mechPriest:{label:'Техножрец Механикус',actions:['consecrate','build','mines'],passive:'fieldRepair',relationHero:true},
  custom:{label:'Своя роль',actions:[],passive:'',custom:true},
};
/** Портрет героя по роли (единый стиль), если своя картинка не задана. Старые роли — по ближайшему стилю. */
const ROLE_ART={warlord:'commander',seneschal:'merchant',astropath:'psyker',techpriest:'tech',sapper:'tech',saboteur:'schemer',voidborn:'pilot',preacher:'zealot',medic:'healer',assassin:'schemer',
  sslythGuard:'hero-sslyth-guard',sslythChampion:'hero-sslyth-champion',eldarRetinue:'hero-eldar-retinue',krootScout:'hero-kroot-scout',sadist:'hero-sadist',jokaeroTech:'hero-jokaero',adeptAdmin:'hero-adept-admin',
  arbitrator:'hero-arbitrator',chaosCultist:'hero-chaos-cultist',traitorElite:'hero-traitor-astartes',heretek:'hero-heretek',prophet:'hero-prophet',tribalChief:'hero-tribal-chief',astartesHero:'hero-astartes',
  missionary:'hero-missionary',mechPriest:'hero-mech-priest'};
export function roleImage(role){
  const r=ROLES[role];if(!r||r.custom)return '';
  const k=ROLE_ART[role]||(r.style?role:'');if(!k)return '';
  return `systems/koronus/art/tokens/${k.startsWith('hero-')?k:'role-'+k}.webp`;
}
export const heroImage=h=>h?.img||roleImage(h?.role);
export const BUILD_CHOICES={fort:'Укрепление: +1 уровень',depot:'Склад',auspex:'Пеленгатор',landing:'Посадочная площадка',retraining:'Переподготовка',temple:'Храм'};
/** Базовые действия, доступные любому герою сверх роли. */
export const BASE_ACTIONS=['surveyRegion','duel']; // 0.113.0: раскопки убраны — склеп взламывают армией (strategy/breach.mjs)

export function hero(data={}){
  const role=ROLES[data.role]?data.role:'commander';
  const custom=role==='custom'?(data.customActions||[]).filter(a=>ACTIONS[a]).slice(0,3):[];
  return {id:data.id||newId('h'),actorId:String(data.actorId||''),name:String(data.name||'Герой').slice(0,80),img:String(data.img||'').slice(0,500),role,customActions:custom,
    customPassive:role==='custom'&&PASSIVES[data.customPassive]?data.customPassive:'',hex:Number(data.hex)|0,attached:String(data.attached||''),
    order:data.order||{type:'hold',path:[]},actedTurn:Number.isFinite(data.actedTurn)?data.actedTurn:-1,woundedUntil:Number(data.woundedUntil)||0,
    cycleUsed:data.cycleUsed||{},inBattle:!!data.inBattle,...(data.holyFor!=null?{holyFor:Number(data.holyFor)}:{}),...(data.noMoveTurn!=null?{noMoveTurn:Number(data.noMoveTurn)}:{}),...(data.retinue?{retinue:String(data.retinue)}:{}),...(data.survey?{survey:data.survey}:{}),...(data.consecrated?{consecrated:{cycle:Number(data.consecrated.cycle)|0,count:Number(data.consecrated.count)|0}}:{}),
    ...Object.fromEntries(EXTRA_KEYS.filter(k=>data[k]!=null&&data[k]!=='').map(k=>[k,data[k]])),styleName:String(data.styleName||'').slice(0,60)};
}
/** Необязательные поля героя: лёгкое ранение, арест, шпион, раскопки, использования «раз в N ходов» и «N раз за цикл». */
const EXTRA_KEYS=['lightUntil','arrestedUntil','spy','dig','lastUsed','cycleCount','restUntil'];
/** Действия героя; opts.slot — слот династии (rt3 — Дон Карреон: «Кража данных»). */
const roleActions=h=>h.role==='custom'?h.customActions:ROLES[h.role].actions;
/** Пеленг сигнала (своё правило 0.108.0): роль с навыком пеленга — где угодно; любой другой герой — только в регионе со своим пеленгатором (opts.auspex). */
export const signalByRole=h=>roleActions(h).includes('signal');
export const heroActions=(h,{slot=null,auspex=false}={})=>[...new Set([...roleActions(h),...BASE_ACTIONS,...(auspex?['signal']:[]),...Object.entries(ACTIONS).filter(([,a])=>a.dynasty&&a.dynasty===slot).map(([k])=>k)])];
/** Тяжело ранен (ничего не делает), арестован или восстанавливается после провала ареста. */
export const isOut=(h,turn)=>h.woundedUntil>turn||(Number(h.arrestedUntil)||0)>turn||(Number(h.restUntil)||0)>turn;
/** Лёгкое ранение: −20 ко всем действиям. */
export const lightWounded=(h,turn)=>(Number(h.lightUntil)||0)>turn;
export const LIGHT_WOUND=-20;
/** Состояние героя одной строкой (для панели). */
export function heroStatus(h,turn){
  const out=[];
  if(h.woundedUntil>turn)out.push(`тяжело ранен до хода ${h.woundedUntil}`);
  if((Number(h.arrestedUntil)||0)>turn)out.push(`арестован до хода ${h.arrestedUntil}`);
  if((Number(h.restUntil)||0)>turn)out.push(`восстанавливается до хода ${h.restUntil}`);
  if(lightWounded(h,turn))out.push(`ранен (−20) до хода ${h.lightUntil}`);
  if(h.spy)out.push('шпион во вражеской '+(h.spy.regionId?'крепости':'армии'));
  if(h.dig)out.push(`раскопки до хода ${h.dig.ready}`);
  return out.join(' · ');
}
export const heroPassive=h=>h.role==='custom'?h.customPassive:ROLES[h.role].passive;
export const isWounded=(h,turn)=>h.woundedUntil>turn;
/** Можно ли действовать сейчас: не ранен, ещё не действовал в этом ходу, раз-за-цикл не исчерпан. */
export function canAct(h,action,turn,cycle,opts={}){
  if(!heroActions(h,opts).includes(action))return 'Этой роли такое действие недоступно.';
  if(isWounded(h,turn))return `Герой тяжело ранен до хода ${h.woundedUntil}.`;
  if((Number(h.arrestedUntil)||0)>turn)return `Герой арестован до хода ${h.arrestedUntil}.`;
  if((Number(h.restUntil)||0)>turn)return `Герой восстанавливается до хода ${h.restUntil}.`;
  if(h.dig)return `Герой ведёт раскопки до хода ${h.dig.ready}.`;
  if(h.spy)return 'Герой внедрён шпионом — сначала отзовите его.';
  {const ev=ACTIONS[action].every,last=h.lastUsed?.[action];if(ev&&Number.isFinite(last)&&turn-last<ev)return `«${ACTIONS[action].label}» — раз в ${ev} хода (снова с хода ${last+ev}).`;}
  {const n=ACTIONS[action].perCycleCount,c=h.cycleCount?.[action];if(n&&c?.cycle===cycle&&c.n>=n)return `«${ACTIONS[action].label}» — ${n} раза за цикл.`;}
  if(h.survey)return `Герой изучает регион до хода ${h.survey.ready}.`;
  if(h.actedTurn===turn)return 'Герой уже действовал в этом ходу.';
  if(ACTIONS[action].perCycle&&h.cycleUsed?.[action]===cycle)return 'Это действие — раз за цикл снабжения.';
  return '';
}
/** Степени успеха (+) и провала (−) теста d100. */
export function degrees(roll,target){return roll<=target?1+Math.floor((target-roll)/10):-(1+Math.floor((roll-target)/10));}
/** Модификаторы армии от присоединённых героев и временных эффектов. */
export function armyMods(army,heroes,turn,extra={}){
  const mods={mp:0,vision:0,inspired:false,evacuate:false,fieldRepair:false,noForcedLoss:false,attritionHalf:false,ignoreRivers:false,noRout:false,terrainDelta:Number(extra.terrainDelta)||0};
  if(extra.attritionHalf)mods.attritionHalf=true;
  // Пассив героя в армии действует, если такого же нет у командира; одинаковые не складываются. Пассивы командира — только у командира.
  const got=new Set();
  for(const h of heroes)if(h.attached===army.id&&!isOut(h,turn)){const p=heroPassive(h);if(!p)continue;
    const isCmd=!!army.commanderActorId&&h.actorId===army.commanderActorId;
    if(COMMANDER_PASSIVES.has(p)&&!isCmd)continue;if(p==='evacuate'&&!extra.elite?.has?.(h.actorId))continue;got.add(p);}
  for(const p of got){if(p==='mp')mods.mp+=1;else if(p==='vision')mods.vision+=1;else mods[p]=true;}
  for(const e of army.effects||[])if(e.until>=turn&&e.kind==='mp')mods.mp+=Number(e.value)||0;
  return mods;
}

/** Психические феномены для героев карты (провал «Психического удара»), к10. */
export const MAP_PHENOMENA=[
  {from:1,to:3,id:'whisper',label:'Шёпот Варпа',text:'Герой ранен: −20 ко всем действиям на 2 хода.'},
  {from:4,to:5,id:'backlash',label:'Отдача',text:'Герой тяжело ранен на 1 ход.'},
  {from:6,to:7,id:'howl',label:'Психический вой',text:'Мораль своей армии в гексе героя −10%.'},
  {from:8,to:8,id:'rift',label:'Разрыв реальности',text:'Скверна региона героя +5%.'},
  {from:9,to:9,id:'shadows',label:'Тени Имматериума',text:'Своя армия в гексе героя теряет 5% хитов.'},
  {from:10,to:10,id:'storm',label:'Буря Варпа',text:'Герой тяжело ранен на 2 хода; скверна региона +5%.'},
];
export const phenomenonFor=n=>MAP_PHENOMENA.find(p=>n>=p.from&&n<=p.to)||MAP_PHENOMENA[0];
