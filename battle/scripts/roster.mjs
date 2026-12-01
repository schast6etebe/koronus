/** Galactic Warfare / Tactical: faction-specific, GM-editable deployment templates.
 * Data not explicitly supplied by the user is provisional and intended for beta testing.
 */

import {RELATION_UNITS} from '../../factions/scripts/relations.mjs';
import {defaultSecondary} from './vehicle-weapons.mjs';
import {STAT_FIX,NATURAL_ARMOR} from './stat-fix.mjs';
export const RT_FACTIONS = Object.freeze(['rt1', 'rt2', 'rt3']);
export const ROSTER_CLASSES = Object.freeze({all:'Все подразделения', line:'Линейная пехота', special:'Специальные подразделения', armor:'Бронетехника', artillery:'Артиллерия', air:'Авиация', ...Object.fromEntries(Array.from({length:10},(_,i)=>[`tier${i+1}`,`${i+1} тир`]))});
const IMG = 'systems/koronus/battle/assets/roster';
const base = {basePower:4,quality:35,equipment:'medium',technology:'imperial',cover:0,
  weapon:{range:5,penetration:0,bonus:0}};
const rawEntry = (id,name,category,personnel,hpPerTen,img,weapon,kind='infantry',movement=3,overrides={}) => ({
  id,name,category,kind,personnel,hpPerTen,img,
  quality:base.quality,basePower:base.basePower,equipment:base.equipment,
  technology:base.technology,movement,cover:base.cover,
  provisional:true,
  ...overrides,
  weapon:{...base.weapon,name:weapon,...(overrides.weapon||{})}
});
// Характеристики вместо заготовок и природная броня (stat-fix.mjs, своё правило 0.103.0).
const newEntry = (...a) => { const e=rawEntry(...a),fix=STAT_FIX[e.id];
  if(fix){Object.assign(e,{...fix,weapon:{...e.weapon,...fix.weapon}});e.statFix=true;}
  if(NATURAL_ARMOR[e.id]!=null)e.naturalArmor=NATURAL_ARMOR[e.id];
  e.weapon=Object.freeze(e.weapon);return Object.freeze(e); };

export const RT_ROSTER = Object.freeze([
  newEntry("rt-guard", "Гвардейцы", "line", 500, 1,
    "systems/koronus/battle/assets/traders/guard.webp", "Лазганы", "infantry", 3,
    {basePower:4,quality:35,weapon:{range:5,penetration:0,bonus:0}}),
  newEntry("rt-rocket", "Гвардейцы с ракетницами и гранатомётами", "special", 250, 2,
    "systems/koronus/battle/assets/traders/rocket.webp", "Ракетные установки", "infantry", 3,
    {basePower:5,quality:38,weapon:{range:7,penetration:4,bonus:2}}),
  newEntry("rt-melta", "Гвардейцы с мельтами", "special", 200, 2,
    "systems/koronus/battle/assets/traders/melta.webp", "Мельтаганы", "infantry", 3,
    {basePower:5,quality:40,weapon:{range:3,penetration:8,bonus:3}}),
  newEntry("rt-heavy", "Гвардейцы с тяжёлыми пушками", "special", 300, 2,
    "systems/koronus/battle/assets/traders/heavy.webp", "Тяжёлые стабберы", "heavyInfantry", 2,
    {basePower:5,quality:38,weapon:{range:6,penetration:2,bonus:3}}),
  newEntry("rt-ogryn", "Огрины с тяжёлым вооружением", "special", 160, 5,
    "systems/koronus/battle/assets/traders/ogryn.webp", "Пушки-потрошители", "heavyInfantry", 3,
    {basePower:7,quality:32,weapon:{range:3,penetration:2,bonus:4}}),
  newEntry("rt-sniper", "Снайперы", "special", 100, 3,
    "systems/koronus/battle/assets/traders/sniper.webp", "Длинноствольные лазганы", "lightInfantry", 4,
    {basePower:3,quality:52,weapon:{range:9,penetration:2,bonus:2}}),
  newEntry("rt-sapper", "инженер", "special", 120, 3,
    "systems/koronus/battle/assets/traders/sapper.webp", "Подрывные заряды", "infantry", 3,
    {basePower:4,quality:45,weapon:{range:2,penetration:5,bonus:3}}),
  newEntry("rt-baneblade", "Бейнблейд", "armor", 10, 130,
    "systems/koronus/battle/assets/traders/baneblade.webp", "Орудие Бейнблейда", "heavyTank", 2,
    {basePower:12,quality:42,weapon:{range:8,penetration:7,bonus:8}}),
  newEntry("rt-bomber", "Бомбардировщик", "air", 10, 48,
    "systems/koronus/battle/assets/traders/bomber.webp", "Авиабомбы", "lightVehicle", 8,
    {basePower:6,quality:42,weapon:{range:2,penetration:6,bonus:8}}),
  newEntry("rt-basilisk", "Василиск", "artillery", 10, 40,
    "systems/koronus/battle/assets/traders/basilisk.webp", "Сотрясатель земли", "artillery", 3,
    {basePower:5,quality:40,weapon:{range:12,penetration:5,bonus:7}}),
  newEntry("rt-fighter", "Истребитель", "air", 10, 36,
    "systems/koronus/battle/assets/traders/fighter.webp", "Бортовые автопушки", "lightVehicle", 10,
    {basePower:5,quality:48,weapon:{range:6,penetration:4,bonus:3}}),
  newEntry("rt-hydra", "Гидра", "armor", 10, 48,
    "systems/koronus/battle/assets/traders/hydra.webp", "Спаренные автопушки", "mediumTank", 5,
    {basePower:6,quality:44,weapon:{range:8,penetration:3,bonus:4}}),
  newEntry("rt-lander", "Десантный самолёт", "air", 10, 54,
    "systems/koronus/battle/assets/traders/lander.webp", "Бортовой мультилазер", "lightVehicle", 7,
    {basePower:6,quality:38,weapon:{range:5,penetration:2,bonus:2}}),
  newEntry("rt-vanquisher", "Леман Русс Покоритель", "armor", 10, 72,
    "systems/koronus/battle/assets/traders/vanquisher.webp", "Длинноствольная противотанковая пушка", "heavyTank", 4,
    {basePower:8,quality:45,weapon:{range:10,penetration:9,bonus:5}}),
  newEntry("rt-chimera", "Химера", "armor", 10, 52,
    "systems/koronus/battle/assets/traders/chimera.webp", "Башенный мультилазер", "mediumTank", 6,
    {basePower:6,quality:36,weapon:{range:5,penetration:2,bonus:2}}),
  newEntry("rt-sentinel", "Часовой", "armor", 20, 17,
    "systems/koronus/battle/assets/traders/sentinel.webp", "Автопушка", "lightVehicle", 6,
    {basePower:4,quality:39,weapon:{range:6,penetration:3,bonus:2}}),
  newEntry("rt-demolisher", "Леман Русс Разрушитель", "armor", 10, 82,
    "systems/koronus/battle/assets/traders/demolisher.webp", "Осадная пушка", "heavyTank", 3,
    {basePower:9,quality:36,weapon:{range:4,penetration:7,bonus:8}}),
  newEntry("rt-russ", "Леман Русс", "armor", 10, 76,
    "systems/koronus/battle/assets/traders/russ.webp", "Боевая пушка", "heavyTank", 4,
    {basePower:8,quality:40,weapon:{range:7,penetration:5,bonus:5}}),
  newEntry("rt-cerberus", "Цербер", "armor", 10, 54,
    "systems/koronus/battle/assets/traders/cerberus.webp", "Огнемёт «Инферно»", "mediumTank", 6,
    {basePower:6,quality:38,weapon:{range:3,penetration:2,bonus:5}})
]);

const chaos = (id,name,category,personnel,hpPerTen,img,weapon,kind='infantry',movement=3,overrides={}) =>
  newEntry(id,name,category,personnel,hpPerTen,`${IMG}/${img}`,weapon,kind,movement,{technology:'feudal',...overrides});

export const CHAOS_ROSTER = Object.freeze([
  // Tier 1 — Культисты
  chaos('chaos-cultist','Культист Хаоса','line',500,1,'chaos-cultist.webp','Автоган', 'infantry',3),
  chaos('chaos-hound','Цисский пёс','special',120,2,'chaos-cyss-hound.webp','Клыки и когти', 'lightInfantry',4,{basePower:3,equipment:'light',weapon:{range:1,bonus:1}}),
  chaos('chaos-cherub','Порабощённый херувим','special',40,2,'chaos-cherub.webp','Инферно-кадило', 'lightInfantry',5,{basePower:2,equipment:'light',weapon:{range:3,bonus:1}}),
  chaos('chaos-cargo8','Транспортёр Cargo-8','special',10,10,'chaos-cargo8.webp','Тяжёлый стаббер', 'lightVehicle',6,{basePower:4,equipment:'medium',technology:'industrial',weapon:{range:6}}),
  // Tier 2 — Предатели Гвардии: the original four panels are commander, rifleman, grenadier, flamer.
  chaos('chaos-traitor-vanguard','Предатель Гвардии','line',500,1,'chaos-traitor-vanguard.webp','Автоган','infantry',3),
  chaos('chaos-traitor-guard','Гвардеец-предатель (обычный)','line',500,1,'chaos-traitor-guard.webp','Автоган', 'infantry',3),
  chaos('chaos-traitor-grenade','Гвардеец-предатель (гранатомёт)','line',500,1,'chaos-traitor-grenadier.webp','Гранатомёт', 'infantry',3,{weapon:{range:6,penetration:1,bonus:1}}),
  chaos('chaos-traitor-flamer','Гвардеец-предатель (огнемёт)','line',500,1,'chaos-traitor-flamer.webp','Огнемёт', 'infantry',3,{weapon:{range:4,bonus:2}}),
  // Tier 3 — Низшие демоны: Nurgling, Khorne hound, Fury, Daemonette.
  chaos('chaos-nurglings','Нурглинги (Нургл)','special',120,2,'chaos-nurglings.webp','Когти и зубы','lightInfantry',4,{basePower:4,equipment:'light',weapon:{range:1,bonus:1}}),
  chaos('chaos-hound-khorne','Гончая Кхорна (Кхорн)','special',120,2,'chaos-khorne-hound.webp','Клыки и когти','lightInfantry',5,{basePower:4,equipment:'light',weapon:{range:1,bonus:1}}),
  chaos('chaos-fury-tzeentch','Фурия Хаоса (Тзинч)','special',120,2,'chaos-fury-tzeentch.webp','Когти Варпа','lightInfantry',5,{basePower:4,equipment:'light',weapon:{range:1,bonus:1}}),
  chaos('chaos-daemonette','Демонетка (Слаанеш)','special',100,2,'chaos-daemonette.webp','Когти Слаанеш','lightInfantry',5,{basePower:4,equipment:'light',weapon:{range:1,bonus:2}}),
  // Tier 4 — Варп-отряды
  chaos('chaos-renegade-psyker','Псайкер-отступник','special',30,5,'chaos-renegade-psyker.webp','Психический разряд','infantry',3,{basePower:5,equipment:'light',weapon:{range:6,penetration:1,bonus:2}}),
  chaos('chaos-warlock-puppet','Марионетка колдуна','special',60,3,'chaos-warlock-puppet.webp','Проклятые цепи','infantry',3,{basePower:4,weapon:{range:2,bonus:1}}),
  chaos('chaos-mutant','Мутант','line',300,1,'chaos-mutant.webp','Импровизированное оружие','infantry',3,{basePower:4,equipment:'light',weapon:{range:1}}),
  chaos('chaos-sentry','Часовой-предатель','special',10,8,'chaos-traitor-sentry.webp','Автопушка','lightVehicle',5,{basePower:5,equipment:'medium',technology:'industrial',weapon:{range:7,penetration:1,bonus:1}}),
  // Tier 5 — Мутанты и машины
  chaos('chaos-brute-mutant','Мутант-здоровяк','special',80,3,'chaos-brute-mutant.webp','Дробящее оружие','heavyInfantry',3,{basePower:5,equipment:'heavy',weapon:{range:1,bonus:2}}),
  chaos('chaos-spawn','Отродье Хаоса','special',40,6,'chaos-spawn.webp','Мутировавшие конечности','heavyInfantry',4,{basePower:6,equipment:'light',weapon:{range:1,bonus:2}}),
  chaos('chaos-blood-butcher','Кровавый мясник','special',60,4,'chaos-blood-butcher.webp','Пиломясник','heavyInfantry',3,{basePower:6,equipment:'heavy',weapon:{range:1,bonus:3}}),
  chaos('chaos-traitor-ogryn','Огрин-предатель','special',120,3,'chaos-traitor-ogryn.webp','Тяжёлый автоган','heavyInfantry',2,{basePower:6,equipment:'heavy',weapon:{range:5,bonus:2}}),
  // Tier 6 — Средние демоны
  chaos('chaos-beast-nurgle','Зверь Нургла','special',40,8,'chaos-beast-nurgle.webp','Разлагающие щупальца','heavyInfantry',3,{basePower:7,equipment:'heavy',weapon:{range:1,bonus:3}}),
  chaos('chaos-bloodletter','Кровопускатель','special',80,3,'chaos-bloodletter.webp','Адский клинок','infantry',4,{basePower:6,equipment:'light',weapon:{range:1,penetration:1,bonus:2}}),
  chaos('chaos-screamer','Крикун Тзинча','special',30,6,'chaos-screamer.webp','Варп-укус','lightInfantry',6,{basePower:6,equipment:'light',weapon:{range:1,penetration:1,bonus:2}}),
  chaos('chaos-fiend-slaanesh','Изверг Слаанеш','special',40,6,'chaos-fiend-slaanesh.webp','Серповые когти','heavyInfantry',5,{basePower:6,equipment:'light',weapon:{range:1,bonus:3}}),
  // Tier 7 — Легионеры Хаоса
  chaos('chaos-space-marine','Космодесантник Хаоса','special',40,4,'chaos-space-marine.webp','Болтер','heavyInfantry',3,{basePower:7,equipment:'heavy',technology:'technological',weapon:{range:6,penetration:1,bonus:1}}),
  chaos('chaos-dark-apostle','Тёмный апостол','special',20,5,'chaos-dark-apostle.webp','Проклятое писание','heavyInfantry',3,{basePower:7,equipment:'heavy',technology:'technological',weapon:{range:4,bonus:2}}),
  chaos('chaos-helbrute','Хеллбрут','special',8,16,'chaos-helbrute.webp','Мульти-мельта','heavyTank',4,{basePower:8,equipment:'heavy',technology:'technological',weapon:{range:6,penetration:3,bonus:3}}),
  chaos('chaos-eater-dropship','Десантный самолёт «Пожиратель»','special',4,15,'chaos-eater-dropship.webp','Бортовые орудия','lightVehicle',8,{basePower:7,equipment:'heavy',technology:'technological',weapon:{range:7,penetration:1,bonus:2}}),
  // Tier 8 — Тяжёлые силы
  chaos('chaos-defiler','Осквернитель','special',6,18,'chaos-defiler.webp','Боевые конечности и пушки','heavyTank',4,{basePower:9,equipment:'heavy',technology:'technological',weapon:{range:7,penetration:2,bonus:3}}),
  chaos('chaos-hellblade','Авиация «Клинок Ада»','special',3,18,'chaos-hellblade.webp','Спаренные автопушки','lightVehicle',9,{basePower:8,equipment:'heavy',technology:'technological',weapon:{range:8,penetration:1,bonus:2}}),
  chaos('chaos-helltalon','Бомбардировщик «Коготь Ада»','special',3,20,'chaos-helltalon.webp','Бомбовый отсек','lightVehicle',8,{basePower:9,equipment:'heavy',technology:'technological',weapon:{range:8,penetration:2,bonus:3}}),
  chaos('chaos-steel-devil','Стальной дьявол','special',4,18,'chaos-steel-devil.webp','Тяжёлые демонические орудия','mediumTank',5,{basePower:9,equipment:'heavy',technology:'technological',weapon:{range:7,penetration:2,bonus:3}}),
  // Tier 9 — Сверхтяжёлые силы
  chaos('chaos-warpsmith-arkturian','Кузнец Варпа Арктуриан','special',1,120,'chaos-warpsmith-arkturian.webp','Варп-молот','heavyInfantry',3,{basePower:10,equipment:'heavy',technology:'technological',quality:45,weapon:{range:2,penetration:2,bonus:4}}),
  chaos('chaos-soulgrinder','Душегуб','special',1,140,'chaos-soulgrinder.webp','Орудия варп-кузни','heavyTank',5,{basePower:10,equipment:'heavy',technology:'technological',weapon:{range:7,penetration:3,bonus:4}}),
  chaos('chaos-tormentor-devil','Дьявол-мучитель','special',1,140,'chaos-tormentor-devil.webp','Демонические орудия','heavyTank',5,{basePower:10,equipment:'heavy',technology:'technological',weapon:{range:7,penetration:3,bonus:4}}),
  chaos('chaos-dragon','Дракон Хаоса','special',1,150,'chaos-dragon.webp','Адское пламя','heavyTank',6,{basePower:10,equipment:'heavy',technology:'technological',weapon:{range:7,penetration:2,bonus:5}}),
  // Tier 10 — Владыки демонов
  chaos('chaos-daemon-prince-khorne','Князь демонов (Кхорн)','special',1,160,'chaos-daemon-prince-khorne.webp','Адский топор','heavyInfantry',5,{basePower:11,equipment:'heavy',quality:50,weapon:{range:1,penetration:3,bonus:5}}),
  chaos('chaos-great-unclean-one','Великий нечистый','special',1,200,'chaos-great-unclean-one.webp','Разлагающий клинок','heavyInfantry',4,{basePower:11,equipment:'heavy',quality:50,weapon:{range:2,penetration:2,bonus:5}}),
  chaos('chaos-lord-of-change','Повелитель перемен','special',1,170,'chaos-lord-of-change.webp','Великая магия варпа','heavyInfantry',5,{basePower:11,equipment:'heavy',quality:50,weapon:{range:8,penetration:3,bonus:5}}),
  chaos('chaos-keeper-of-secrets','Хранитель секретов','special',1,170,'chaos-keeper-of-secrets.webp','Серповые когти','heavyInfantry',6,{basePower:11,equipment:'heavy',quality:50,weapon:{range:2,penetration:3,bonus:5}})
].map((t,i)=>Object.freeze({...t,tier:Math.floor(i/4)+1,category:`tier${Math.floor(i/4)+1}`})));

// Ork roster artwork is provided by the campaign GM. Personnel, HP and combat
// profiles are ONLY beta placeholders until approved by the campaign GM.
export const ORK_ROSTER_CLASSES = Object.freeze({
  all:'Все подразделения',line:'Основная пехота',special:'Специалисты',
  beasts:'Сквиги и звери',vehicle:'Техника',heavy:'Тяжёлая техника',air:'Авиация'
});
export const ORK_ROSTER = Object.freeze([
  newEntry("ork-boyz","Бойз","line",500,1,`${IMG}/ork-boyz.webp`,"Чоппы и пистолеты","infantry",3,{technology:'industrial',weapon:{range:1}}),
  newEntry("ork-gretchin","Гретчины","line",500,1,`${IMG}/ork-gretchin.webp`,"Гротские пушки","lightInfantry",4,{technology:'industrial',weapon:{range:3}}),
  newEntry("ork-nobz","Нобз","special",200,2,`${IMG}/ork-nobz.webp`,"Чоппы","heavyInfantry",3,{technology:'industrial',weapon:{range:1}}),
  newEntry("ork-meganobz","Меганобз","special",100,3,`${IMG}/ork-meganobz.webp`,"Комби-оружие","heavyInfantry",2,{technology:'industrial',weapon:{range:4}}),
  newEntry("ork-stormboyz","Штурмбойз","special",200,1,`${IMG}/ork-stormboyz.webp`,"Пилы и чоппы","lightInfantry",5,{technology:'industrial',weapon:{range:1}}),
  newEntry("ork-kommandos","Коммандос","special",150,1,`${IMG}/ork-kommandos.webp`,"Ножи и пистолеты","infantry",3,{technology:'industrial',weapon:{range:1}}),
  newEntry("ork-snoriki","Снорики","special",150,1,`${IMG}/ork-snoriki.webp`,"Клинки и пистолеты","infantry",3,{technology:'industrial',weapon:{range:1}}),
  newEntry("ork-tankbustas","Танкбастас","special",200,1,`${IMG}/ork-tankbustas.webp`,"Ракеты","heavyInfantry",3,{technology:'industrial',weapon:{range:6}}),
  newEntry("ork-flash-gitz","Флэш Гитц","special",150,2,`${IMG}/ork-flash-gitz.webp`,"Супер-пушки","heavyInfantry",3,{technology:'industrial',weapon:{range:5}}),
  newEntry("ork-troveschik","Тровещик","special",100,2,`${IMG}/ork-troveschik.webp`,"Клинок и пистолет","infantry",5,{technology:'industrial',weapon:{range:1}}),
  newEntry("ork-wyrdboy","Чудила","special",40,2,`${IMG}/ork-wyrdboy.webp`,"Пси-энергия","infantry",3,{technology:'industrial',weapon:{range:6}}),
  newEntry("ork-painboy","Док","special",50,2,`${IMG}/ork-painboy.webp`,"Медицинская пила","infantry",3,{technology:'industrial',weapon:{range:1}}),
  newEntry("ork-mek","Механик","special",50,2,`${IMG}/ork-mek.webp`,"Самодельное оружие","infantry",3,{technology:'industrial',weapon:{range:3}}),
  newEntry("ork-squighandler","Сквиговод","beasts",100,1,`${IMG}/ork-squighandler.webp`,"Укус сквига","infantry",4,{technology:'industrial',weapon:{range:1}}),
  newEntry("ork-squiggoth","Сквиггот","beasts",10,12,`${IMG}/ork-squiggoth.webp`,"Орудия платформы","heavyTank",3,{technology:'industrial',weapon:{range:6}}),
  newEntry("ork-trukk","Трак","vehicle",10,10,`${IMG}/ork-trukk.webp`,"Бортовое оружие","lightVehicle",6,{technology:'industrial',weapon:{range:4}}),
  newEntry("ork-wartruck","Боевая фура","vehicle",10,12,`${IMG}/ork-wartruck.webp`,"Бортовые пушки","mediumTank",5,{technology:'industrial',weapon:{range:6}}),
  newEntry("ork-battlewagon","Орковоз","vehicle",10,12,`${IMG}/ork-battlewagon.webp`,"Бортовое оружие","mediumTank",5,{technology:'industrial',weapon:{range:5}}),
  newEntry("ork-buggy","Орочий багги","vehicle",10,8,`${IMG}/ork-buggy.webp`,"Лёгкая пушка","lightVehicle",6,{technology:'industrial',weapon:{range:5}}),
  newEntry("ork-grot-tanks","Грототанки","vehicle",20,6,`${IMG}/ork-grot-tanks.webp`,"Башенные пушки","lightVehicle",5,{technology:'industrial',weapon:{range:5}}),
  newEntry("ork-boebanka","Боебанка","vehicle",10,8,`${IMG}/ork-boebanka.webp`,"Самодельные орудия","lightVehicle",4,{technology:'industrial',weapon:{range:5}}),
  newEntry("ork-deff-dread","Смертодред","heavy",10,12,`${IMG}/ork-deff-dread.webp`,"Клешни и пушки","heavyTank",4,{technology:'industrial',weapon:{range:4}}),
  newEntry("ork-gorkanaft","Горканафт","heavy",4,20,`${IMG}/ork-gorkanaft.webp`,"Мегапушка","heavyTank",4,{technology:'industrial',weapon:{range:7}}),
  newEntry("ork-stompa","Стомпа","heavy",1,160,`${IMG}/ork-stompa.webp`,"Тяжёлые пушки","heavyTank",3,{technology:'industrial',weapon:{range:8}}),
  newEntry("ork-gargant","Гаргант","heavy",1,200,`${IMG}/ork-gargant.webp`,"Титанические орудия","heavyTank",2,{technology:'industrial',weapon:{range:8}}),
  newEntry("ork-dakkajet","Истребила","air",5,15,`${IMG}/ork-dakkajet.webp`,"Авиационные пушки","lightVehicle",8,{technology:'industrial',weapon:{range:7}}),
  newEntry("ork-burna-bommer","Бомбовоз","air",5,15,`${IMG}/ork-burna-bommer.webp`,"Бомбовое вооружение","lightVehicle",7,{technology:'industrial',weapon:{range:8}}),
  newEntry("ork-blitza-bommer","Смертолёт","air",5,15,`${IMG}/ork-blitza-bommer.webp`,"Бортовые пушки","lightVehicle",8,{technology:'industrial',weapon:{range:7}})
]);

// Заготовки отрядов союзных фракций (открываются отношениями династии). Показатели — заготовка, уточняются позже.
const RELATION_KIND={'rel-astartes-tactical':'heavyInfantry','rel-astartes-assault':'heavyInfantry','rel-astartes-devastator':'heavyInfantry','rel-astartes-terminator':'heavyInfantry','rel-astartes-dread':'lightVehicle','rel-savage-warriors':'lightInfantry','rel-vespid':'infantry','rel-krootox':'heavyInfantry','rel-kroot-beasts':'heavyInfantry','rel-kroot-hunters':'infantry','rel-incubi':'heavyInfantry','rel-scourges':'lightInfantry'};
// Жетоны союзных отрядов (картинки ведущего); у отрядов без картинки остаётся заготовка.
const RELATION_IMG=new Set(['rel-vespid','rel-votann-1','rel-votann-2','rel-eldar-1','rel-eldar-2','rel-tau-1','rel-tau-2','rel-krootox','rel-kroot-beasts','rel-kroot-hunters','rel-incubi','rel-scourges','rel-arbites','rel-dm-engine-1','rel-dm-engine-2','rel-dm-heavy-1','rel-dm-heavy-2','rel-savage-warriors']);
// Новые жетоны (единый стиль): союзные отряды без старой картинки.
const RELATION_ART={'rel-eldar-elite':'rel-eldar-elite','rel-fratris':'rel-fratris','rel-astartes-tactical':'astartes-tactical','rel-astartes-assault':'astartes-assault','rel-astartes-devastator':'astartes-devastator','rel-astartes-terminator':'astartes-terminator','rel-astartes-dread':'astartes-dread','rel-savage-warriors':'aux-savages'};
const relImg=id=>RELATION_ART[id]?`systems/koronus/art/tokens/${RELATION_ART[id]}.webp`:RELATION_IMG.has(id)?`systems/koronus/battle/assets/relations/${id}.webp`:"systems/koronus/battle/assets/traders/guard.webp";
export const RELATION_ROSTER = Object.freeze(RELATION_UNITS.map(u=>newEntry(u.id,u.name,'special',100,2,relImg(u.id),"Оружие (заготовка)",RELATION_KIND[u.id]||'infantry',3,{relation:{faction:u.faction,level:u.level},placeholder:true,...(u.noAttrition?{noAttrition:true}:{})})));
// Вспомогательные отряды, которые приходят в бой сами (СПО против мятежной династии, дикие племена). Не нанимаются. Показатели — заготовка.
export const AUX_ROSTER = Object.freeze([
  newEntry('aux-pdf','Отряд СПО','line',300,1,"systems/koronus/battle/assets/relations/aux-pdf.webp","Лазганы",'infantry',3,{auxiliary:true,placeholder:true}),
  newEntry('aux-savages','Дикое племя','line',200,1,"systems/koronus/art/tokens/aux-savages.webp","Копья и самопалы",'lightInfantry',4,{auxiliary:true,placeholder:true,noAttrition:true}),
  newEntry('aux-missionary','Миссионер со свитой','special',120,2,"systems/koronus/art/tokens/aux-missionary.webp","Огнемёты и цепные мечи",'infantry',3,{auxiliary:true,placeholder:true,noAttrition:true,quality:45,weapon:{range:2,penetration:2,bonus:1}}),
  newEntry('aux-fanatics','Фанатики','line',150,1,"systems/koronus/art/tokens/aux-fanatics.webp","Цепные мечи и дубины",'lightInfantry',4,{auxiliary:true,placeholder:true,noAttrition:true,weapon:{range:1}}),
]);
// Космодесант (NPC-фракция ведущего: карательная экспедиция). Заготовки — ростер ведущий сделает сам.
export const ASTARTES_ROSTER = Object.freeze([
  newEntry('astartes-tactical','Тактическое отделение','line',400,3,"systems/koronus/art/tokens/astartes-tactical.webp","Болтеры",'heavyInfantry',2,{placeholder:true}),
  newEntry('astartes-assault','Штурмовое отделение','line',400,3,"systems/koronus/art/tokens/astartes-assault.webp","Цепные мечи и болт-пистолеты",'heavyInfantry',2,{placeholder:true}),
  newEntry('astartes-devastator','Отделение опустошителей','special',500,3,"systems/koronus/art/tokens/astartes-devastator.webp","Тяжёлые болтеры и ракетницы",'heavyInfantry',2,{placeholder:true}),
  newEntry('astartes-terminator','Отделение терминаторов','special',800,4,"systems/koronus/art/tokens/astartes-terminator.webp","Штурмовые болтеры и силовые кулаки",'heavyInfantry',2,{placeholder:true}),
  newEntry('astartes-dread','Дредноут','special',900,4,"systems/koronus/art/tokens/astartes-dread.webp","Штурмовая пушка и силовой кулак",'lightVehicle',1,{placeholder:true}),
]);
// Скитарии и роботы Механикус (NPC-фракция карательной экспедиции). Заготовки: характеристики уточняет ведущий.
export const MECHANICUS_ROSTER = Object.freeze([
  newEntry('mech-rangers','Скитарии-рейнджеры','line',300,2,"systems/koronus/art/tokens/mech-rangers.webp","Гальванические ружья",'infantry',3,{placeholder:true}),
  newEntry('mech-vanguard','Скитарии-авангард','line',300,2,"systems/koronus/art/tokens/mech-vanguard.webp","Радиевые карабины",'infantry',3,{placeholder:true}),
  newEntry('mech-onager','Дюнный краулер «Онагр»','special',60,3,"systems/koronus/art/tokens/mech-onager.webp","Нейтронный лазер / зенитная установка",'mediumTank',5,{placeholder:true}),
  newEntry('mech-kastelan','Роботы «Кастелян»','special',40,4,"systems/koronus/art/tokens/mech-kastelan.webp","Силовые кулаки и огнемёты",'heavyTank',3,{placeholder:true}),
]);

/** Уникальные отряды династий (dynasty — слот: rt1 Рогал, rt2 Фон Манибег, rt3 Дон Карреон). Характеристики — черновые. */
export const DYNASTY_ROSTER = Object.freeze([
  newEntry("rogal-steel-bastion", "«Стальной Бастион»", "special", 100, 4,
    "systems/koronus/battle/assets/traders/rogal-steel-bastion.webp", "Тяжёлые болтеры и штурмовые пушки", "heavyInfantry", 2,
    {basePower:7,quality:55,weapon:{range:6,penetration:4,bonus:5},dynasty:'rt1',note:'Штурмовики со сверхтяжёлым вооружением'}),
  newEntry("rogal-iron-grip", "«Железный Хват»", "special", 150, 3,
    "systems/koronus/battle/assets/traders/rogal-iron-grip.webp", "Хеллганы и силовые кулаки", "infantry", 3,
    {basePower:6,quality:50,weapon:{range:4,penetration:5,bonus:4},dynasty:'rt1',note:'Элитные штурмовики'}),
  newEntry("rogal-wrath-ram", "«Таран гнева»", "armor", 10, 150,
    "systems/koronus/battle/assets/traders/rogal-wrath-ram.webp", "Орудия Бейнблейдов", "heavyTank", 2,
    {basePower:13,quality:46,weapon:{range:8,penetration:8,bonus:9},dynasty:'rt1',note:'Соединение танков Бейнблейд'}),
  newEntry("manibeg-golden-lions", "«Золотые Львы»", "special", 100, 4,
    "systems/koronus/battle/assets/traders/manibeg-golden-lions.webp", "Штурмовые пушки и силовое оружие", "heavyInfantry", 2,
    {basePower:7,quality:55,weapon:{range:4,penetration:6,bonus:5},dynasty:'rt2',note:'Сверхтяжёлые штурмовики'}),
  newEntry("manibeg-howling-wolves", "«Ревущие Волки»", "armor", 10, 84,
    "systems/koronus/battle/assets/traders/manibeg-howling-wolves.webp", "Боевые пушки", "heavyTank", 4,
    {basePower:9,quality:48,weapon:{range:8,penetration:6,bonus:6},dynasty:'rt2',note:'Элитные танковые части'}),
  newEntry("manibeg-glorious-blades", "«Славные рубаки»", "line", 400, 2,
    "systems/koronus/battle/assets/traders/manibeg-glorious-blades.webp", "Лазганы и цепные мечи", "infantry", 3,
    {basePower:5,quality:45,weapon:{range:5,penetration:1,bonus:2},dynasty:'rt2',note:'Ветераны обычной гвардии'}),
  newEntry("carreon-hematite-blade", "«Гематитовый клинок»", "special", 120, 3,
    "systems/koronus/battle/assets/traders/carreon-hematite-blade.webp", "Хеллганы и силовые клинки", "lightInfantry", 5,
    {basePower:6,quality:55,weapon:{range:4,penetration:4,bonus:4},dynasty:'rt3',note:'Молниеносный спецназ'}),
  newEntry("carreon-silent-hand", "«Тихая Длань»", "special", 80, 3,
    "systems/koronus/battle/assets/traders/carreon-silent-hand.webp", "Длинноствольные лазганы", "lightInfantry", 4,
    {basePower:4,quality:62,weapon:{range:10,penetration:3,bonus:3},dynasty:'rt3',note:'Элитные снайперы'}),
  newEntry("carreon-roaming-jackals", "«Бродячие Шакалы»", "special", 30, 8,
    "systems/koronus/battle/assets/traders/carreon-roaming-jackals.webp", "Спаренные стабберы", "lightVehicle", 7,
    {basePower:5,quality:46,weapon:{range:4,penetration:2,bonus:3},dynasty:'rt3',note:'Налётчики на мотоциклах'})
]);
export const DYNASTY_NAMES = Object.freeze({rt1:'Рогал', rt2:'Фон Манибег', rt3:'Дон Карреон'});
export const ALL_ROSTER = Object.freeze([...RT_ROSTER, ...DYNASTY_ROSTER, ...RELATION_ROSTER, ...CHAOS_ROSTER, ...ORK_ROSTER, ...AUX_ROSTER, ...ASTARTES_ROSTER, ...MECHANICUS_ROSTER]);
export const ALL_ROSTER_BY_ID = Object.freeze(Object.fromEntries(ALL_ROSTER.map(t=>[t.id,t])));
export const RT_ROSTER_BY_ID = Object.freeze(Object.fromEntries(RT_ROSTER.map(t=>[t.id,t])));
export const CHAOS_ROSTER_BY_ID = Object.freeze(Object.fromEntries(CHAOS_ROSTER.map(t=>[t.id,t])));
export const ORK_ROSTER_BY_ID = Object.freeze(Object.fromEntries(ORK_ROSTER.map(t=>[t.id,t])));
const BY_FACTION = Object.freeze({
  rt1:[...RT_ROSTER,...DYNASTY_ROSTER.filter(t=>t.dynasty==='rt1'),...RELATION_ROSTER],
  rt2:[...RT_ROSTER,...DYNASTY_ROSTER.filter(t=>t.dynasty==='rt2'),...RELATION_ROSTER],
  rt3:[...RT_ROSTER,...DYNASTY_ROSTER.filter(t=>t.dynasty==='rt3'),...RELATION_ROSTER],
  chaos:CHAOS_ROSTER,
  orks:ORK_ROSTER,
  astartes:ASTARTES_ROSTER,
  mechanicus:MECHANICUS_ROSTER
});

export function templatesForFaction(faction, category='all') {
  const roster = BY_FACTION[faction] || [];
  return roster.filter(t=>category==='all'||t.category===category);
}
export function hpFromPersonnel(personnel, hpPerTen=1) {
  return Math.ceil(Math.max(0, Number(personnel)) * Math.max(1, Number(hpPerTen)) / 10);
}
/** Отряд из шаблона без проверки ростера фракции (вспомогательные отряды боя). */
export function auxUnitFromTemplate(template, faction) {
  if (!template) return null;
  const maxHp = hpFromPersonnel(template.personnel,template.hpPerTen);
  return {templateId:template.id,hpPerTen:template.hpPerTen,faction,kind:template.kind,personnel:template.personnel,maxHp,hp:maxHp,
    quality:template.quality,basePower:template.basePower,equipment:template.equipment,technology:template.technology,
    movement:template.movement,cover:template.cover,weapon:{...template.weapon},upgrades:[],...(template.noAttrition?{noAttrition:true}:{})};
}
export function templateToUnit(template, faction) {
  if (!template || !templatesForFaction(faction).some(t=>t.id===template.id)) return null;
  const maxHp = hpFromPersonnel(template.personnel,template.hpPerTen);
  return {templateId:template.id,hpPerTen:template.hpPerTen,
    faction,kind:template.kind,personnel:template.personnel,maxHp,hp:maxHp,
    quality:template.quality,basePower:template.basePower,equipment:template.equipment,
    technology:template.technology,movement:template.movement,cover:template.cover,...(template.naturalArmor!=null?{naturalArmor:template.naturalArmor}:{}),
    weapon:{...template.weapon},upgrades:[],...(defaultSecondary(template.id).length?{secondary:defaultSecondary(template.id)}:{}),...(template.noAttrition?{noAttrition:true}:{})};
}

/** 1..40 independent squads per creation; reject malformed or excessive player requests. */
export function parseBatchCount(value,maximum=40) {
  if(value===undefined || value===null || value==='')return 1;
  const n=Number(value);
  return Number.isInteger(n) && n>=1 && n<=maximum?n:null;
}
export function squadBatchName(base,index,total) {
  const title=String(base || 'Отряд').trim().slice(0,100) || 'Отряд';
  return total===1?title:`${title} №${String(index+1).padStart(String(total).length,'0')}`;
}
