// Верфь династии: корпуса и узлы кораблей по главе VIII базовой книги Rogue Trader.
// Чистые функции без Foundry: каталог, расчёт характеристик, проверка проекта, стоимость.
// Числа узлов сверены со «Справочником по созданию кораблей» (Воздушный док, таблицы 1-1…1-4);
// корпуса и орудия «Сквозь шторм» — по главе о кораблях этого дополнения.

import {NPC_HULLS,NPC_ESSENTIALS,NPC_WEAPON_COMPONENTS} from './npc-ships.mjs';
import {featureStatus,STATUS_LABEL} from './feature-status.mjs';
import {relationOf,astartesAllied,HUNTER_LIMIT} from './relations.mjs';

// ---------- Линейный флот: отношения меняют базу кораблей династии ----------
// Уровень отношений привязан к объекту верфи, который отдаёт shipyardOf(data), и не сохраняется в данных.
const NAVY=new WeakMap();
export const navyOf=yard=>NAVY.get(yard)||0;
/** Множитель цены кораблей в снабжении: −1 ×1,15; −2/−3 ×1,30; +3 ×0,80. */
export const navyCostMult=l=>l<=-2?1.3:l===-1?1.15:l>=3?0.8:1;
/** Ремонт: % цены за шаг сверх настройки (−1 +1, −2/−3 +2). */
export const navyRepairDelta=l=>l<=-2?2:l===-1?1:0;
export const navySpacePct=l=>l>=3?25:l===2?15:l===1?10:0;
export const navyPowerPct=l=>l>=3?20:l===2?10:0;
/** +10% от базы, вниз, минимум +1. */
export const plusTen=v=>{const n=Number(v)||0;return Math.max(1,Math.floor(Math.abs(n)*0.1+1e-9));};
/** Урон «1к10+2» → «1к10+3» (+10% прибавки, минимум +1). */
export function navyDamage(f){
  const m=String(f||'').match(/^(.*?d\d+)\s*([+-]\s*\d+)?(.*)$/i);if(!m)return f;
  const bonus=Number((m[2]||'0').replace(/\s/g,''))||0,add=plusTen(bonus);
  return `${m[1]}${bonus+add>=0?'+':''}${bonus+add}${m[3]||''}`;
}
export function navyHullOpen(data,hull){
  if(!hull?.relation)return false;
  if(hull.relation.faction==='astartes')return astartesAllied(data);
  return relationOf(data,hull.relation.faction).level>=hull.relation.level;
}
export {featureStatus,STATUS_LABEL};

export const HULL_CLASSES={transport:'Транспорт',raider:'Рейдер',frigate:'Фрегат',lightCruiser:'Лёгкий крейсер',cruiser:'Крейсер',battlecruiser:'Линейный крейсер',grandCruiser:'Гранд-крейсер'};
export const SLOTS={prow:'Нос',dorsal:'Надпалубное',port:'Левый борт',starboard:'Правый борт',keel:'Киль'};
const T=['transport'],R=['raider'],F=['frigate'],LC=['lightCruiser'],C=['cruiser'],BC=['battlecruiser'],GC=['grandCruiser'];
const SMALL=[...T,...R,...F],BIG=[...LC,...C],ALL=[...SMALL,...BIG,...BC,...GC];
// «Линейный флот Коронуса»: линейные и гранд-крейсеры могут ставить узлы для крейсеров (стр. 30).
const USES={battlecruiser:['cruiser'],grandCruiser:['cruiser']};

/** Корпуса книги. weapons — оснащённость орудиями по позициям. */
export const HULLS=[
  {id:'wayfarer',name:'Купец типа «Бродяга»',class:'transport',speed:4,manoeuvrability:-5,detection:10,hull:40,armour:13,turrets:1,space:40,shipPoints:20,weapons:{prow:1,dorsal:1},crew:'18 000',
    description:'Небольшое универсальное торговое судно: солидный груз и пассажиры. Распространено у бедных капитанов-хартистов.'},
  {id:'jericho',name:'Паломничье судно типа «Иерихон»',class:'transport',speed:3,manoeuvrability:-10,detection:5,hull:50,armour:12,turrets:1,space:45,shipPoints:20,weapons:{prow:1,port:1,starboard:1},crew:'20 000',
    builtIn:['mainCargoHold'],traits:[{name:'Грузовоз',text:'Корпус уже несёт «Главный грузовой трюм»: его пространство вычтено из корпуса, но трюму нужны 2 единицы энергии.'}],
    description:'Бывший прометиевоз, переоборудованный под тысячи паломников; можно вернуть в грузовой корабль.'},
  {id:'hazeroth',name:'Капер типа «Асироф»',class:'raider',speed:10,manoeuvrability:23,detection:12,hull:32,armour:14,turrets:1,space:35,shipPoints:30,weapons:{prow:1,dorsal:1},crew:'22 000',
    description:'Рейдеры схожего размера и огневой мощи, частые у каперов: скорость и двигатели в ущерб трюму и броне.'},
  {id:'havoc',name:'Коммерческий рейдер типа «Грабитель»',class:'raider',speed:9,manoeuvrability:25,detection:10,hull:30,armour:16,turrets:1,space:40,shipPoints:35,weapons:{dorsal:2},crew:'24 000',
    description:'Тяжёлый рейдер древней конструкции: мощные двигатели, вместительный трюм, тонкая броня — «стеклянная пушка».'},
  {id:'sword',name:'Фрегат типа «Меч»',class:'frigate',speed:8,manoeuvrability:20,detection:15,hull:35,armour:18,turrets:2,space:40,shipPoints:40,weapons:{dorsal:2},crew:'26 000',
    description:'Главный корабль сопровождения линейного флота Каликсиды; мощные точные лазерные батареи и турели.'},
  {id:'tempest',name:'Ударный фрегат типа «Буря»',class:'frigate',speed:8,manoeuvrability:18,detection:12,hull:36,armour:19,turrets:1,space:42,shipPoints:40,weapons:{prow:1,dorsal:1},crew:'30 500',
    traits:[{name:'Трёхслойная носовая броня',text:'Создан для сближения с противником: тяжёлые батареи кинжального огня, абордажные отсеки и ангары.'}],
    description:'Специализированный фрегат ближнего боя с разогнанными двигателями.'},
  {id:'dauntless',name:'Лёгкий крейсер типа «Неустрашимый»',class:'lightCruiser',speed:7,manoeuvrability:15,detection:20,hull:60,armour:19,turrets:1,space:60,shipPoints:55,weapons:{prow:1,port:1,starboard:1},crew:'65 000',
    description:'Крейсер-разведчик: манёвренность фрегата и могучие носовые орудия.'},
  {id:'lunar',name:'Крейсер типа «Лунный»',class:'cruiser',speed:5,manoeuvrability:10,detection:10,hull:70,armour:20,turrets:2,space:75,shipPoints:60,weapons:{prow:1,port:2,starboard:2},crew:'95 000',
    description:'Костяк линейного флота: макробатареи, лэнс-орудия и место под грузы.'},
  // --- «Сквозь шторм» ---
  {id:'loki',name:'Корабль-ловушка типа «Локи»',class:'transport',speed:4,manoeuvrability:-5,detection:10,hull:40,armour:13,turrets:1,space:45,shipPoints:21,weapons:{prow:1,dorsal:1},crew:'18 000',source:'Сквозь шторм',
    builtIn:['mainCargoHold'],traits:[{name:'Грузовоз',text:'Корпус уже несёт «Главный грузовой трюм»: место вычтено, нужны 2 энергии.'},{name:'Таящийся хищник',text:'Предыстория «Волк в овечьей шкуре» без броска.'}],
    description:'Транспорт, переоборудованный в ловушку для пиратов: сбрасывает ход при виде врага и открывает скрытые батареи.'},
  {id:'orion',name:'Звёздный клипер типа «Орион»',class:'transport',speed:10,manoeuvrability:25,detection:10,hull:35,armour:12,turrets:1,space:40,shipPoints:25,weapons:{dorsal:1,keel:1},crew:'14 000',source:'Сквозь шторм',
    builtIn:['mainCargoHold'],noArmour:true,traits:[{name:'Грузовоз',text:'Корпус уже несёт «Главный грузовой трюм»: место вычтено, нужны 2 энергии.'},{name:'Быстроходный корабль',text:'Нельзя ставить узлы, наращивающие броню.'}],
    description:'Быстроходный перевозчик небольших ценных грузов; облегчён в ущерб переборкам и броне.'},
  {id:'cobra',name:'Эсминец типа «Кобра»',class:'raider',speed:10,manoeuvrability:30,detection:10,hull:30,armour:15,turrets:1,space:35,shipPoints:30,weapons:{dorsal:1,prow:1},crew:'15 000',source:'Сквозь шторм',
    description:'Один из самых маленьких и быстрых кораблей флота; эскадры эсминцев воюют тактикой «ударил-отступил».'},
  {id:'firestorm',name:'Фрегат типа «Огненный шквал»',class:'frigate',speed:7,manoeuvrability:20,detection:15,hull:38,armour:18,turrets:1,space:40,shipPoints:41,weapons:{dorsal:1,prow:1},crew:'25 000',source:'Сквозь шторм',
    description:'Переосмысление «Меча»: меньше батарей, зато мощное носовое орудие.'},
  {id:'stank',name:'Крейсер-монитор типа «Станки»',class:'lightCruiser',speed:5,manoeuvrability:12,detection:15,hull:63,armour:20,turrets:1,space:60,shipPoints:55,weapons:{prow:1,port:1,starboard:1},crew:'35 000 + 25 000 сервиторов',source:'Сквозь шторм',
    description:'Корабль эскадр эксплораторов Механикус.'},
  {id:'secutor',name:'Крейсер-монитор типа «Секутор»',class:'lightCruiser',speed:5,manoeuvrability:12,detection:15,hull:65,armour:20,turrets:2,space:58,shipPoints:58,weapons:{dorsal:1,prow:1,port:1,starboard:1},crew:'50 000',source:'Сквозь шторм',
    allowCruiserShields:true,traits:[{name:'Снаряжённый для войны',text:'Может нести пустотные щиты, рассчитанные на крейсеры.'}],
    description:'Боевая модификация «Станки», вооружённая и защищённая почти как крейсер.'},
  {id:'tyrant',name:'Крейсер типа «Тиран»',class:'cruiser',speed:5,manoeuvrability:10,detection:10,hull:70,armour:20,turrets:2,space:77,shipPoints:61,weapons:{prow:1,port:2,starboard:2},crew:'90 000',source:'Сквозь шторм',
    description:'Крейсер дальних бортовых залпов макробатарей.'},
  // --- «Линейный флот Коронуса», глава I «Новые корпуса кораблей» ---
  {id:'avenger',name:'Гранд-крейсер типа «Мститель»',class:'grandCruiser',speed:5,manoeuvrability:5,detection:10,hull:90,armour:21,turrets:3,space:90,shipPoints:70,weapons:{port:3,starboard:3},crew:'141 000',source:'Линейный флот Коронуса',
    traits:[{name:'Гранд-крейсер',text:'Может ставить узлы, предназначенные для крейсеров.'}],
    description:'Архетипичный гранд-крейсер: простой и мощный, бортовые макробатареи тянутся на километры.'},
  {id:'repulsive',name:'Гранд-крейсер типа «Отвергающий»',class:'grandCruiser',speed:5,manoeuvrability:8,detection:10,hull:85,armour:19,turrets:3,space:90,shipPoints:69,weapons:{prow:1,dorsal:1,port:2,starboard:2},crew:'134 000',source:'Линейный флот Коронуса',
    noArmour:true,traits:[{name:'Гранд-крейсер',text:'Может ставить узлы, предназначенные для крейсеров.'},{name:'Древний гранд-крейсер',text:'Нельзя ставить узлы, наращивающие броню.'},{name:'Проклятый',text:'Все тесты навигатора в варп-путешествии −10.'}],
    description:'Мощный и изящный гранд-крейсер с экспериментальными варп-двигателями.'},
  {id:'exorcist',name:'Гранд-крейсер типа «Экзорцист»',class:'grandCruiser',speed:4,manoeuvrability:4,detection:9,hull:85,armour:20,turrets:3,space:80,shipPoints:71,weapons:{port:3,starboard:3},crew:'112 000',source:'Линейный флот Коронуса',
    builtIn:[{id:'jovianBay',slot:'port'},{id:'jovianBay',slot:'starboard'}],traits:[{name:'Гранд-крейсер',text:'Может ставить узлы, предназначенные для крейсеров.'},{name:'Корабль-носитель',text:'Пара взлётных палуб юпитерской модели на бортах: снять нельзя, место вычтено, нужна 1 энергия на палубу.'}],
    description:'Создан для дальних патрулей: с горсткой сопровождения несёт флаг в самые дальние углы галактики.'},
  {id:'overlord',name:'Линейный крейсер типа «Повелитель»',class:'battlecruiser',speed:5,manoeuvrability:10,detection:10,hull:70,armour:20,turrets:2,space:78,shipPoints:64,weapons:{prow:1,dorsal:1,port:2,starboard:2},crew:'100 000',source:'Линейный флот Коронуса',
    traits:[{name:'Линейный крейсер',text:'Может ставить узлы, предназначенные для крейсеров.'}],
    description:'Удачная конструкция линейного крейсера: дальнобойные орудия и надёжность.'},
  {id:'marsBattlecruiser',name:'Линейный крейсер типа «Марс»',class:'battlecruiser',speed:5,manoeuvrability:10,detection:10,hull:70,armour:20,turrets:2,space:54,shipPoints:71,weapons:{prow:1,dorsal:1,port:2,starboard:2},crew:'107 000',source:'Линейный флот Коронуса',
    builtIn:['armouredProw',{id:'marsNova',slot:'prow'},{id:'jovianBay',slot:'port'},{id:'jovianBay',slot:'starboard'}],
    traits:[{name:'Линейный крейсер',text:'Может ставить узлы, предназначенные для крейсеров.'},{name:'Корабль-носитель',text:'Пара взлётных палуб юпитерской модели на бортах: снять нельзя, нужна 1 энергия на палубу.'},{name:'Урождённый воин',text:'Бронированный нос и марсианское нова-орудие на носу: снять нельзя, нова-орудию нужны 3 энергии.'}],
    description:'Универсальный корабль, способный применять почти любую тактику: нова, авиация, макробатареи.'},
  {id:'chalice',name:'Линейный крейсер типа «Чаша»',class:'battlecruiser',speed:6,manoeuvrability:10,detection:10,hull:70,armour:19,turrets:2,space:75,shipPoints:63,weapons:{prow:1,dorsal:1,port:2,starboard:2},crew:'98 200',source:'Линейный флот Коронуса',
    extraPower:4,fireOnCrit:25,traits:[{name:'Линейный крейсер',text:'Может ставить узлы, предназначенные для крейсеров.'},{name:'Дополнительные плазмопроводы',text:'Двигатель вырабатывает +4 энергии; при каждом критическом попадании 25% — ещё и «Пожар!».'}],
    description:'Дерзкое, но не совсем удачное развитие идеи линейного крейсера.'},
  {id:'armageddon',name:'Линейный крейсер типа «Армагеддон»',class:'battlecruiser',speed:5,manoeuvrability:10,detection:10,hull:70,armour:20,turrets:2,space:73,shipPoints:63,weapons:{prow:1,dorsal:1,port:2,starboard:2},crew:'98 500',source:'Линейный флот Коронуса',
    traits:[{name:'Линейный крейсер',text:'Может ставить узлы, предназначенные для крейсеров.'},{name:'Теснота',text:'Кабели орудий занимают проходы: лишь трёхмесячный запас провианта (вдвое меньше обычного).'}],
    description:'Перестроенный «Лунный», нагруженный орудиями до предела.'},
  {id:'conquest',name:'Звёздный галеон типа «Завоевание»',class:'cruiser',usesClasses:['transport'],speed:4,manoeuvrability:5,detection:10,hull:65,armour:16,turrets:1,space:56,shipPoints:52,weapons:{port:2,starboard:2},crew:'65 000',source:'Линейный флот Коронуса',
    builtIn:['mainCargoHold','mainCargoHold'],traits:[{name:'Галеон',text:'Два «Главных грузовых трюма»: место вычтено, нужны 4 энергии.'},{name:'Гибридное судно',text:'Можно ставить узлы и для транспортов, и для крейсеров (при двух вариантах — крейсерский).'}],
    description:'Редкий вооружённый торговый галеон, выданный по приказу самого Императора.'},
  {id:'ambition',name:'Крейсер типа «Честолюбие»',class:'cruiser',speed:5,manoeuvrability:12,detection:15,hull:66,armour:17,turrets:2,space:75,shipPoints:57,weapons:{prow:1,port:2,starboard:2},crew:'89 000',source:'Линейный флот Коронуса',
    description:'Древний тип крейсера, некогда выдававшийся вольным торговцам.'},
  {id:'dictator',name:'Крейсер типа «Диктатор»',class:'cruiser',speed:5,manoeuvrability:8,detection:18,hull:70,armour:20,turrets:3,space:65,shipPoints:63,weapons:{prow:1,port:2,starboard:2},crew:'85 000 + 15 000 пилотов',source:'Линейный флот Коронуса',
    builtIn:[{id:'jovianBay',slot:'port'},{id:'jovianBay',slot:'starboard'}],traits:[{name:'Корабль-носитель',text:'Пара взлётных палуб юпитерской модели на бортах: снять нельзя, нужна 1 энергия на палубу.'}],
    description:'Крейсер-авианосец: «Фурии» и «Звёздные ястребы» дальних ударов.'},
  {id:'endeavour',name:'Лёгкий крейсер типа «Стремление»',class:'lightCruiser',speed:6,manoeuvrability:12,detection:15,hull:60,armour:20,turrets:2,space:58,shipPoints:57,weapons:{prow:2,port:1,starboard:1},crew:'67 500',source:'Линейный флот Коронуса',
    builtIn:[{id:'torpVoss',slot:'prow'}],traits:[{name:'Торпедный корабль',text:'Торпедные аппараты «Восс» в носу: снять нельзя, нужна 1 энергия.'}],
    description:'Один из «Восского триумвирата»: прикрытие линейных кораблей и конвоев.'},
  {id:'defiant',name:'Лёгкий крейсер типа «Бунтарь»',class:'lightCruiser',speed:6,manoeuvrability:12,detection:15,hull:60,armour:20,turrets:2,space:55,shipPoints:58,weapons:{prow:1,port:1,starboard:1},crew:'61 500 + 6 100 пилотов',source:'Линейный флот Коронуса',
    builtIn:[{id:'escortBay',slot:'port'},{id:'escortBay',slot:'starboard'}],traits:[{name:'Корабль-носитель',text:'Пара взлётных палуб для эскадрилий сопровождения на бортах: снять нельзя, нужна 1 энергия на палубу.'}],
    description:'Редкая авианесущая разновидность «Стремления».'},
  {id:'falchion',name:'Фрегат типа «Фальшион»',class:'frigate',speed:8,manoeuvrability:17,detection:14,hull:36,armour:18,turrets:1,space:34,shipPoints:42,weapons:{prow:1,dorsal:2},crew:'27 000',source:'Линейный флот Коронуса',
    builtIn:[{id:'torpVossHalf',slot:'prow'}],traits:[{name:'Торпедный корабль',text:'В носу торпедные аппараты «Восс» вдвое меньшей вместимости: снять нельзя, нужна 1 энергия.'}],
    description:'Недавняя разработка: эскадры «Фальшионов» воюют торпедами.'},
  {id:'claymore',name:'Корвет типа «Клэймор»',class:'frigate',speed:8,manoeuvrability:18,detection:12,hull:30,armour:17,turrets:1,space:38,shipPoints:38,weapons:{dorsal:2},crew:'21 000',source:'Линейный флот Коронуса',
    description:'Типичный корвет: грубоват, быстро и просто строится.'},
  {id:'turbulent',name:'Тяжёлый фрегат типа «Буйный»',class:'frigate',speed:7,manoeuvrability:18,detection:15,hull:40,armour:20,turrets:1,space:42,shipPoints:42,weapons:{dorsal:2},crew:'16 500',source:'Линейный флот Коронуса',
    extraPower:2,effects:{command:-5},traits:[{name:'Огненный характер',text:'Плазменный двигатель вырабатывает +2 энергии.'},{name:'Отжившие системы связи',text:'Все тесты Командования на борту −5.'}],
    description:'Тяжёлый фрегат сопровождения, видевший больше боёв, чем корабли основного класса.'},
  {id:'shrike',name:'Рейдер типа «Меритех-сорокопут»',class:'raider',speed:10,manoeuvrability:25,detection:20,hull:30,armour:16,turrets:2,space:35,shipPoints:34,weapons:{dorsal:1,prow:1},crew:'25 000',source:'Линейный флот Коронуса',
    effects:{gunnery:5},traits:[{name:'Совершенные когитационные связи',text:'+5 к Дальнему бою корабельными орудиями.'}],
    description:'Рейдер из разобранных космических скитальцев с остатками когитаторных кабелей.'},
  {id:'iconoclast',name:'Эсминец типа «Иконоборец»',class:'raider',speed:10,manoeuvrability:25,detection:10,hull:28,armour:14,turrets:1,space:32,shipPoints:29,weapons:{dorsal:2},crew:'15 000',source:'Линейный флот Коронуса',
    easyRepair:2,traits:[{name:'Простота ремонта',text:'При успехе длительного ремонта восстанавливает +2 очка прочности.'}],
    description:'Малый боевой корабль, распространённый у пиратов и флота.'},
  {id:'viper',name:'Разведывательный шлюп типа «Гадюка»',class:'raider',speed:11,manoeuvrability:30,detection:25,hull:25,armour:14,turrets:1,space:29,shipPoints:27,weapons:{dorsal:1},crew:'7 500',source:'Линейный флот Коронуса',
    description:'Самый маленький корабль Каликсидского флота: идёт впереди, разведывая системы.'},
  {id:'carrack',name:'Транспорт типа «Каракка»',class:'transport',speed:4,manoeuvrability:-5,detection:10,hull:45,armour:15,turrets:1,space:38,shipPoints:25,weapons:{dorsal:2},crew:'19 500',source:'Линейный флот Коронуса',
    builtIn:['mainCargoHold'],traits:[{name:'Грузовоз',text:'«Главный грузовой трюм» уже установлен: место вычтено, нужны 2 энергии.'}],
    description:'Попытка вдохнуть жизнь в древнюю конструкцию вооружённого торговца.'},
  {id:'goliath',name:'Корабль-завод типа «Голиаф»',class:'transport',speed:3,manoeuvrability:-10,detection:4,hull:50,armour:14,turrets:1,space:40,shipPoints:25,weapons:{dorsal:1,port:1,starboard:1},crew:'41 000',source:'Линейный флот Коронуса',
    builtIn:['mainCargoHold','mainCargoHold','plasmaRefinery'],traits:[{name:'Грузовоз',text:'Два «Главных грузовых трюма»: место вычтено, нужны 4 энергии.'},{name:'Плазмоперерабатывающий завод',text:'Сбор плазмы со звёзд и переработка руды в топливо.'},{name:'Топливо со звёзд',text:'Если собирает плазму хотя бы раз в год, двигатель вырабатывает +10 энергии (ведущий добавляет лимит энергии).'}],
    description:'Исполинский энергоперерабатывающий корабль Механикус.'},
  {id:'universe',name:'Всеохватный перевозчик типа «Вселенная»',class:'transport',speed:2,manoeuvrability:-20,detection:5,hull:65,armour:12,turrets:1,space:94,shipPoints:45,weapons:{dorsal:1,port:1,starboard:1},crew:'60 000 + 200 000–500 000 пассажиров',source:'Линейный флот Коронуса',
    builtIn:['mainCargoHold','mainCargoHold','mainCargoHold','mainCargoHold','secondaryGeneratorium'],noSpeedBonus:true,
    traits:[{name:'Грузовоз',text:'Четыре «Главных грузовых трюма»: место вычтено, нужны 8 энергии.'},{name:'Вторичные генераториумы',text:'+10 энергии к выработке двигателя.'},{name:'Колоссальное чудовище',text:'Никакие узлы не повышают скорость.'}],
    description:'Исполинский перевозчик, почти город в пустоте.'},
];
HULLS.push(...NPC_HULLS);
// Картинки корпусов (жетон по умолчанию для нового проекта корабля).
const HULL_IMAGES=new Set(['havoc','npcMechCruiser','ambition','armageddon','avenger','carrack','chalice','claymore','cobra','conquest','dauntless','defiant','dictator','endeavour','exorcist','falchion','firestorm','goliath','hazeroth','iconoclast','jericho','loki','lunar','marsBattlecruiser','npcAurora','npcBattleBarge','npcBelladonna','npcCobraDruz','npcEclipse','npcGethsemane','npcGhostShip','npcGryphon','npcHellebore','npcHemlock','npcHunter','npcOrkBrute','npcOrkHammer','npcOrkKroozer','npcOrkRavager','npcOrkRoid','npcOrkSavage','npcShadow','npcShadowhunter','npcSirius','npcSwordTriumph','npcVoidDragon','npcWhisper','npcXebec','orion','overlord','repulsive','secutor','shrike','stank','sword','tempest','turbulent','tyrant','universe','viper','wayfarer']);
for(const h of HULLS)if(!h.img&&HULL_IMAGES.has(h.id))h.img=`systems/koronus/space/assets/hulls/${h.id}.webp`;
export const hullImage=id=>HULL_BY_ID[id]?.img||'';
export const HULL_BY_ID=Object.fromEntries(HULLS.map(h=>[h.id,h]));

export const ESSENTIAL_CATEGORIES={drive:'Плазменный двигатель',warp:'Варп-двигатель',gellar:'Поле Геллера',shields:'Пустотные щиты',bridge:'Корабельный мостик',life:'Система жизнеобеспечения',quarters:'Жилые отсеки',augur:'Комплекс авгуров'};
export const CATEGORIES={...ESSENTIAL_CATEGORIES,macro:'Макробатареи',lance:'Лэнс-излучатели',nova:'Нова-орудия',torpedo:'Торпедные аппараты',bay:'Взлётные палубы',cargo:'Грузовые и пассажирские отсеки',auxiliary:'Вспомогательные системы',special:'Особые блоки',archeotech:'Археотех',xenotech:'Ксенотех'};

/**
 * Узлы. power>0 — потребление, generates — выработка. effects — числовые изменения корабля.
 * features — особенности, abilities — способности (атаки и действия).
 */
const U=(id,name,category,hulls,power,space,shipPoints,extra={})=>({id,name,category,hulls,power,space,shipPoints,essential:!!ESSENTIAL_CATEGORIES[category],effects:{},features:[],...extra});
const feat=(name,text)=>({name,text});
const weapon=(kind,strength,damage,crit,range,mounts)=>({kind,strength,damage,crit,range,mounts});

const BFK='Линейный флот Коронуса';
const RELIABLE=feat('Надёжная конструкция','Если узел повреждён, разгерметизирован или получил критическое попадание (в том числе «4» и «6»), на 4+ по 1к10 с двигателем ничего не происходит.');
const EXPLOSIVE=p=>feat('Взрывоопасный',`Если узел повреждён или уничтожен, а торпеды заряжены — ${p}% взрыва: узел уничтожен, корабль получает 2к5 урона прочности.`);
const CONSPICUOUS=feat('Конструктивная заметность','Узел обнаружат любые успешные «Активные ауспиции».');
const torp=(strength,ammo,extra={})=>({kind:'torpedo',strength,damage:'',crit:null,range:0,mounts:['prow','keel'],ammo,...extra});
const bay=(strength,extra={})=>({kind:'bay',strength,damage:'',crit:null,range:0,mounts:['port','starboard'],...extra});
const nova=(damage,range,extra={})=>({kind:'nova',strength:1,damage,crit:null,range,minRange:6,mounts:['prow'],ammo:20,every:2,...extra});
function BFK_ESSENTIAL(){const o={source:BFK};return [
  U('jovian81','Двигатель юпитерской модели класса 8.1','drive',F,0,11,1,{...o,generates:44,reliable:true,features:[RELIABLE]}),
  U('jovian82','Двигатель юпитерской модели класса 8.2','drive',LC,0,13,1,{...o,generates:59,reliable:true,features:[RELIABLE]}),
  U('jovian83','Двигатель юпитерской модели класса 8.3','drive',C,0,15,1,{...o,generates:74,reliable:true,features:[RELIABLE]}),
  U('jovian84','Двигатель юпитерской модели класса 8.4','drive',GC,0,20,1,{...o,generates:93,reliable:true,features:[RELIABLE]}),
  U('theta7','Двигатель «Тета-7» мезоанской модели','drive',T,0,18,1,{...o,generates:44,fragile:true,effects:{speed:2,manoeuvrability:5},features:[feat('Исполинские двигатели','+2 к скорости, +5 к манёвренности.'),feat('Хрупкая конструкция','При критических «Поломка манёвровых двигателей» или «Отказ двигателей» считается, что на к10 выпало 10.')]}),
  U('saturn4a','Двигатель сатурнской модели «Ультра» класса 4а','drive',BC,0,14,0,{...o,generates:90,description:'Переделанный адептами Марса двигатель, питающий орудия линейных крейсеров.'}),
  U('saturn5','Двигатель сатурнской модели класса 5','drive',GC,0,18,0,{...o,generates:95,description:'Титанический реактор гранд-крейсеров.'}),
  U('milosavH','Варп-двигатель «Милослав Н-616.b»','warp',BIG,10,12,0,{...o,features:[feat('Спешка проклятых','Варп-переходы вдвое короче, но бросок по таблице 7-4 каждые три дня, а не каждые пять.')]}),
  U('milosavG','Варп-двигатель «Милослав G-616.b»','warp',SMALL,8,10,0,{...o,features:[feat('Спешка проклятых','Варп-переходы вдвое короче, но бросок по таблице 7-4 каждые три дня, а не каждые пять.')]}),
  U('belecane','Белакейнские поля Геллера модели 90.r','gellar',ALL,1,0,0,{...o,features:[feat('Осквернённое поле','+10 к Навигации в Варпе; −20 к броскам по таблице 7-4 «События в варп-путешествии».')]}),
  U('tripleShield','Тройные пустотные щиты','shields',GC,9,3,0,{...o,effects:{shields:3},features:[feat('Пустотный щит','Три пустотных щита.')]}),
  U('vossShield','Мерцающие пустотные щиты модели «Восс»','shields',ALL,3,1,0,{...o,flicker:true,effects:{shields:1},features:[feat('Пустотный щит','Один пустотный щит.'),feat('Мерцающий пустотный щит','Когда щит поглощает атаку, на 1–3 по 1к10 он перегружается и атаку не поглощает.')]}),
  U('vossShieldL','Мерцающие пустотные щиты модели «Восс»','shields',C,5,1,0,{...o,flicker:true,effects:{shields:2},features:[feat('Пустотный щит','Два пустотных щита.'),feat('Мерцающий пустотный щит','Когда щит поглощает атаку, на 1–3 по 1к10 он перегружается и атаку не поглощает.')]}),
  U('flagBridge','Флагманский мостик','bridge',[...BC,...GC],4,4,1,{...o,features:[feat('Командование флотом','Пока мостик цел: +10 к Командованию офицеров; +5 к Пилотированию и Навигации этого и союзных кораблей в 30 ПЕ.')]}),
  U('airMarshalBridge','Мостик авиамаршала','bridge',BIG,2,2,0,{...o,features:[feat('Командование эскадрильями','Пока мостик цел: +5 к Командованию авиацией, подготовка новых эскадрилий удаётся автоматически.'),feat('Диспетчерская','+25 очков к торговым задачам с перевозками «земля-орбита».')]}),
  U('strategicBridge','Стратегический мостик','bridge',C,4,3,0,{...o,features:[feat('Совершенное наведение обстрелов','+10 к Дальнему бою по наземным целям; наземные силы на связи считаются имеющими мультикомпас.')]}),
  U('mercyLife','Система жизнеобеспечения «Милосердие»','life',SMALL,4,4,0,{...o,effects:{morale:1},depressReduce:4,features:[feat('Спасательный круг','Боевой дух навсегда +1; потери экипажа и духа от разгерметизации −4.')]}),
  U('mercyLifeL','Система жизнеобеспечения «Милосердие»','life',BIG,5,5,0,{...o,effects:{morale:1},depressReduce:4,features:[feat('Спасательный круг','Боевой дух навсегда +1; потери экипажа и духа от разгерметизации −4.')]}),
  U('bilgeRat','Норы трюмных крыс','quarters',SMALL,1,2,0,{...o,effects:{morale:-3},depressReduce:2,features:[feat('Жалкое существование','Боевой дух навсегда −3; потери экипажа и духа от разгерметизации −2.')]}),
  U('bilgeRatL','Норы трюмных крыс','quarters',BIG,2,3,0,{...o,effects:{morale:-3},depressReduce:2,features:[feat('Жалкое существование','Боевой дух навсегда −3; потери экипажа и духа от разгерметизации −2.')]}),
  U('bg15','Штурмовые сканеры BG-15','augur',ALL,5,0,0,{...o,external:true,features:[feat('Огонь!','+5 к Дальнему бою по наземным целям.')]}),
  U('ultimo','Комплекс «Ультимо Х-470»','augur',ALL,6,0,0,{...o,external:true,beacon:5,effects:{detection:10},features:[feat('Активное сканирование','+10 к обнаружению; +15 к «Активным ауспициям» против тихого хода.'),feat('Сигнальный маяк','Враги получают +5 к Дальнему бою по этому кораблю.')]}),
];}
function BFK_WEAPONS(){const o={source:BFK},BIGX=[...BIG,...BC,...GC];return [
  U('hecutor','Плазменная батарея «Гекуторов»','macro',BIG,8,3,2,{...o,weapon:{...weapon('macro',3,'1d10+2',4,11),vaporise:true},features:[feat('Испарение','Критический результат 1–2 поражает два узла вместо одного.')]}),
  U('hecutorBroadside','Бортовая плазменная батарея «Гекуторов»','macro',[...BC,...GC],12,5,2,{...o,weapon:{...weapon('macro',5,'1d10+2',4,11,['port','starboard']),vaporise:true},features:[feat('Бортовая батарея','Только левый или правый борт.'),feat('Испарение','Критический результат 1–2 поражает два узла вместо одного.')]}),
  U('dischargeBroadside','Бортовая батарея разрядных макроорудий','macro',BIG,6,5,2,{...o,weapon:{...weapon('macro',6,'1d10+1',null,5,['port','starboard']),ion:true},features:[feat('Бортовая батарея','Только левый или правый борт.'),feat('Ионный взрыв','Не наносит урона прочности и критических попаданий.'),feat('Перебой подачи энергии','За каждые 5 урона сквозь щиты (броня не спасает) обесточен случайный узел цели.')]}),
  U('bombardment','Бомбардировочные орудия стигийского образца','macro',BIG,5,5,3,{...o,weapon:{...weapon('macro',3,'1d10+6',2,4,['prow','dorsal','keel']),destructive:true},features:[feat('Разрушительное','Результат броска по таблице критических попаданий +1.'),feat('Смерть с небес','Только нос, надпалубное или киль; +20 к Запугиванию с орбиты, +50 очков к военной задаче против планеты.')]}),
  U('discharge','Разрядные макроорудия','macro',ALL,4,2,2,{...o,weapon:{...weapon('macro',3,'1d10+1',null,5),ion:true},features:[feat('Ионный взрыв','Не наносит урона прочности и критических попаданий.'),feat('Перебой подачи энергии','За каждые 5 урона сквозь щиты (броня не спасает) обесточен случайный узел цели.')]}),
  U('stygian','Стигийские макроорудия','macro',ALL,4,3,1,{...o,weapon:{...weapon('macro',3,'1d10+2',5,5),pierce:3},features:[feat('Пробивающие снаряды','В залпе с этой батареей броня цели считается на 3 меньше.')]}),
  U('voidscourge','Лэнс-батарея «Бич пустоты»','lance',BIG,15,8,3,{...o,weapon:{...weapon('lance',3,'1d10+4',3,6,['prow']),heavy:true},features:[feat('Тяжёлое орудие','Только в нос (на гранд-крейсерах — нос или надпалубное). Носовой «Бич» стреляет только прямо по курсу.')]}),
  U('godsbaneBattery','Лэнс-батарея «Божьих кар»','lance',[...BC,...GC],13,6,3,{...o,weapon:{...weapon('lance',2,'1d10+2',3,12),dispersion:20},features:[feat('Рассеивание луча','По целям дальше 20 ПЕ урон каждого попадания −1к10.')]}),
  U('mezoaBattery','Батарея гибридных лэнсов «Мезоа»','lance',BIG,13,6,3,{...o,weapon:weapon('lance',2,'1d10+5',4,4)}),
  U('mezoa','Гибридный лэнс «Мезоа»','lance',ALL,9,4,3,{...o,weapon:weapon('lance',1,'1d10+5',4,4)}),
  U('burners','Лазерные сжигатели','lance',ALL,7,3,2,{...o,weapon:{...weapon('lance',2,'1d5+1',3,3),smallAnyMount:true},boardingBonus:5,features:[feat('Малое орудие','На малых кораблях может быть надпалубным или килевым.'),feat('Подвижные излучатели','+5 к состязательному Командованию при абордаже.')]}),
  U('godsbane','Лэнс «Божья кара»','lance',[...BC,...GC],9,4,3,{...o,weapon:{...weapon('lance',1,'1d10+2',3,12),dispersion:20},features:[feat('Рассеивание луча','По целям дальше 20 ПЕ урон каждого попадания −1к10.')]}),
  U('marsNova','Марсианское нова-орудие','nova',C,3,7,3,{...o,weapon:nova('2d5+4',40),features:[feat('Нова-орудие','Только нос. Выстрел в точку на 6–40 ПЕ, −20 к попаданию, через ход; 20 снарядов.'),CONSPICUOUS]}),
  U('ryzaNova','Нова-орудие модели «Риза»','nova',C,4,7,4,{...o,weapon:nova('2d5+5',36,{overheat:true}),features:[feat('Нова-орудие','Только нос. Выстрел в точку на 6–36 ПЕ, −20 к попаданию, через ход; 20 снарядов.'),CONSPICUOUS,feat('Перегрев систем','За каждые 5 ступеней провала выстрела — критическое попадание по своему нова-орудию.')]}),
  U('torpVoss','Торпедные аппараты «Восс»','torpedo',ALL,1,5,1,{...o,weapon:torp(2,12,{explosive:10}),features:[feat('Торпедный аппарат','Нос или киль, сектор — нос. Залп 2 торпеды, запас 12 + 2 в аппаратах.'),EXPLOSIVE(10)]}),
  U('torpVossHalf','Торпедные аппараты «Восс» (половинная вместимость)','torpedo',ALL,1,5,1,{...o,builtInOnly:true,weapon:torp(2,6,{explosive:10}),features:[feat('Торпедный аппарат','Залп 2 торпеды, запас 6 + 2 в аппаратах.'),EXPLOSIVE(10)]}),
  U('torpGryphonne','Торпедные аппараты «Грифонна»','torpedo',[...R,...F,...LC,...C],2,6,1,{...o,weapon:torp(4,24,{explosive:10}),features:[feat('Торпедный аппарат','Нос или киль, сектор — нос. Залп 4 торпеды, запас 24 + 4 в аппаратах.'),EXPLOSIVE(10)]}),
  U('torpMars','Торпедные аппараты «Марс»','torpedo',BIG,2,8,2,{...o,weapon:torp(6,42,{explosive:10}),features:[feat('Торпедный аппарат','Нос или киль, сектор — нос. Залп 6 торпед, запас 42 + 6 в аппаратах.'),EXPLOSIVE(10)]}),
  U('torpFortis','Торпедные аппараты «Фортис»','torpedo',BIG,2,8,3,{...o,weapon:torp(6,42,{explosive:10,launchBonus:2}),features:[feat('Торпедный аппарат','Залп 6 торпед, запас 42 + 6 в аппаратах.'),feat('Усиленные магнитные катушки','+2 ПЕ к скорости торпед в ход запуска.'),EXPLOSIVE(10)]}),
  U('escortBay','Взлётная палуба для эскадрилий сопровождения','bay',BIG,1,4,1,{...o,weapon:bay(1),features:[feat('Взлётная палуба','Только левый или правый борт. Сила 1: 1 эскадрилья готова к вылету, вмещает 3.')]}),
  U('stankiBay','Взлётная палуба модели «Станки»','bay',C,1,5,2,{...o,weapon:bay(2,{openField:true}),features:[feat('Взлётная палуба','Только левый или правый борт. Сила 2: 2 эскадрильи готовы к вылету, вмещает 6.'),feat('Энергетическое поле','Если палуба открыта (взлёт/посадка) и обесточена — она тут же разгерметизирована.')]}),
  U('jovianBay','Взлётная палуба юпитерской модели','bay',C,1,6,2,{...o,weapon:bay(2),features:[feat('Взлётная палуба','Только левый или правый борт. Сила 2: 2 эскадрильи готовы к вылету, вмещает 6.')]}),
  U('holdBay','Трюмная взлётная палуба','bay',T,1,0,2,{...o,unique:true,replacesHold:true,weapon:bay(2,{noSlot:true,mounts:null,launchPenalty:2}),effects:{hull:-5,manoeuvrability:-5},features:[feat('Переоснащение','Ставится только вместо «Главного грузового трюма» и занимает его место; не занимает орудийной позиции.'),feat('Кустарная работа','В ход взлёта −2 ПЕ к скорости авиации; посадка — простая (+10) проверка Пилотирования.'),feat('Ослабление конструкции','Прочность −5, манёвренность −5.')]}),
];}
function BFK_SUPPLEMENTARY(){const o={source:BFK};return [
  U('brig','Карцер','cargo',ALL,1,1,1,{...o,effects:{morale:1},features:[feat('Жестокая дисциплина','Боевой дух навсегда +1; +5 к Запугиванию в длительных действиях.'),feat('Тюрьма','+25 очков к задачам, где нужны пленные.')]}),
  U('spareStores','Корабельные склады','cargo',BIG,1,5,2,{...o,features:[feat('Склад запчастей','Хранит запасные узлы общим объёмом до 5 пространства: уничтоженный узел можно заменить длительным ремонтом.')]}),
  U('spareStoresL','Корабельные склады','cargo',[...T,...GC],1,10,2,{...o,features:[feat('Склад запчастей','Хранит запасные узлы общим объёмом до 10 пространства: уничтоженный узел можно заменить длительным ремонтом.')]}),
  U('countermeasures','Защитные контрмеры','auxiliary',ALL,1,1,2,{...o,unique:true,oneShot:'countermeasures',features:[feat('Одноразовый','Применение: −20 к Дальнему бою по кораблю (торпедам −30) на 1к5+1 ходов. Восстановление — тест содержания в доке.')],abilities:[{name:'Защитные контрмеры',text:'−20 к стрельбе по кораблю (торпедам −30) на 1к5+1 ходов.'}]}),
  U('minelayer','Минный заградитель','auxiliary',[...T,...LC,...C],1,4,1,{...o,mines:3,features:[feat('Берегись, мины!','Три минные банки радиусом 4 ПЕ; постановка — рутинный (+20) тест Пользования техникой (длительное действие).')],abilities:[{name:'Поставить минную банку',text:'Сфера 4 ПЕ вокруг корабля.'}]}),
  U('sustainField','Поддерживающие поля','auxiliary',ALL,3,1,2,{...o,effects:{hull:6},features:[feat('Поддержка корпуса','Прочность +2 за единицу энергии (до +6; здесь подаются все 3). При повреждении бонус пропадает.')]}),
  U('powerRam','Силовой таран','auxiliary',BIG,2,0,2,{...o,unique:true,external:true,ramBonus:'1d10',features:[feat('Силовое поле','+1к10 урона при таране.')]}),
  U('fireSuppression','Система пожаротушения','auxiliary',SMALL,1,1,2,{...o,unique:true,suppression:true,features:[feat('Огнетушители','Если мостик цел: трудный (−10) тест Пользования техникой (длительное действие) тушит пожар в одном отсеке; раз в ход.')]}),
  U('fireSuppressionL','Система пожаротушения','auxiliary',BIG,2,2,2,{...o,unique:true,suppression:true,features:[feat('Огнетушители','Если мостик цел: трудный (−10) тест Пользования техникой (длительное действие) тушит пожар в одном отсеке; раз в ход.')]}),
  U('fireSuppressionG','Система пожаротушения','auxiliary',GC,3,3,2,{...o,unique:true,suppression:true,features:[feat('Огнетушители','Если мостик цел: трудный (−10) тест Пользования техникой (длительное действие) тушит пожар в одном отсеке; раз в ход.')]}),
  U('solarSails','Солярная сеть','auxiliary',ALL,0,2,2,{...o,features:[feat('Источник энергии','Вырабатывает 10 энергии только на неподвижном корабле в звёздной системе; при движении уничтожается. +1 ступень к длительному ремонту.')]}),
  U('flakTurrets','Флак-турели','auxiliary',ALL,1,1,1,{...o,unique:true,flak:true,features:[feat('Бессистемный огонь','Применённые флак-турели: +1 к оснащённости турелями.'),feat('Стена огня и стали','Пока работают: −10 к обнаружению.')],abilities:[{name:'Флак-турели',text:'+1 турель, −10 к обнаружению.'}]}),
  U('hydraphur','Гидрафурская система постановки помех KL-247','special',ALL,4,0,1,{...o,unique:true,external:true,features:[feat('Белый шум','Пока работает, нельзя идти тихим ходом, но «Точечные ауспиции» против корабля −20.')]}),
  U('cometProcessing','Комплекс переработки комет','special',T,3,4,1,{...o,unique:true,features:[feat('Золото в небесах','Добыча льда в кометном облаке: пополнение воды и воздуха.')]}),
  U('spaceDock','Космические причалы','special',[...T,...GC],7,14,4,{...o,unique:true,minSpace:50,noBroadsides:true,features:[feat('Подвижный космический порт','Неподвижный корабль принимает до 4 меньших кораблей; для ремонта и духа — космическая станция; +10 к приобретению при полном ремонте. Нельзя ставить бортовые батареи.')]}),
  U('manufactorum','Мануфакторум','special',BIG,2,1,2,{...o,unique:true,features:[feat('Дополнительные шаблоны','+10 очков к торговой задаче; малые серии снаряжения.'),feat('Производство','+10 к ежедневным тестам длительного ремонта и к приобретению для восстановления прочности.')]}),
  U('medicae','Медицинская палуба','special',ALL,2,1,1,{...o,unique:true,features:[feat('Диагностика и лечение','+20 к Медике внутри узла; пациентов без штрафов — утроенный бонус Интеллекта.')]}),
  U('melodium','Мелодий','special',ALL,1,1,1,{...o,unique:true,effects:{morale:1},features:[feat('Песни в пустоте','Боевой дух навсегда +1; +10 ко всем социальным тестам.')]}),
  U('plasmaScoop','Плазменный ковш','special',[...R,...F],2,3,3,{...o,unique:true,features:[feat('Добыча топлива','Топливо с газовых гигантов: средний тест Пилотирования + манёвренность; +25 очков к задачам с перевозками.'),feat('Отчаянные манёвры','Нельзя ставить на гранд-крейсеры.')]}),
  U('plasmaScoopL','Плазменный ковш','special',BIG,3,4,3,{...o,unique:true,features:[feat('Добыча топлива','Топливо с газовых гигантов: средний тест Пилотирования + манёвренность; +25 очков к задачам с перевозками.'),feat('Отчаянные манёвры','Нельзя ставить на гранд-крейсеры.')]}),
  U('pilotQuarters','Покои для пилотов','special',ALL,1,1,1,{...o,unique:true,craftBonus:2,features:[feat('Боевая готовность','+2 к эффективности всех эскадрилий на борту.')]}),
  U('craftRepairBay','Ремонтная палуба для малых судов','special',BIG,2,2,1,{...o,unique:true,features:[feat('Запчасти','После боя трудный (−10) тест Пользования техникой: за ступень успеха 2 машины возвращаются в строй.')]}),
  U('prospecting','Старательское оборудование','special',[...T,...LC,...C],5,3,3,{...o,unique:true,features:[feat('Старательские операции','Снятие узлов с космических скитальцев: неделя — трудный (−10) тест Пользования техникой.')]}),
  U('plasmaRefinery','Плазмоперерабатывающий завод','special',T,0,0,0,{...o,builtInOnly:true,unique:true,features:[feat('Плазмоперерабатывающий завод','Сбор плазмы со звёзд и переработка в топливо.')]}),
  U('secondaryGeneratorium','Вторичный генераториум','special',T,0,0,0,{...o,builtInOnly:true,generates:10,features:[feat('Вторичные генераториумы','+10 энергии.')]}),
  // Археотех (таблицы 1-11, 1-12): по умолчанию открывает ведущий.
  U('warpAntenna','Варп-антенна','archeotech',ALL,1,0,2,{...o,gmOnly:true,external:true,features:[feat('Его благой свет','+20 к поиску Астрономикана.'),feat('Маяк','−10 к броскам событий варп-путешествия.')]}),
  // «Вера и монета», таблица 3-15 (реликтовые компоненты, открывает ведущий).
  U('faithUbertas','Устройство XED1.11178E «Убертас»','archeotech',ALL,3,1,0,{...o,source:'Вера и монета',gmOnly:true,unique:true,features:[feat('Изобилие','Включение — один день и Тяжёлый (−20) тест Запретного знания (Археотех). Пока работает, экипаж не страдает от голода и недоедания; боевой дух корабля +5.'),feat('Здоровый экипаж','+10 к тестам Медики при диагностике и лечении болезней на борту.')]}),
  U('faithGrandCompendium','Великий компендиум','archeotech',ALL,1,3,0,{...o,source:'Вера и монета',gmOnly:true,unique:true,features:[feat('Знания Маркетта','Раз за игровую сессию после часа работы с ним — очко судьбы: все Обыденные и Учёные знания считаются базовыми умениями до конца сессии.')]}),
  U('warpSextant','Варп-секстант','archeotech',ALL,4,1,2,{...o,gmOnly:true,features:[feat('Верный путь','+20 к Восприятию и Навигации (Варп) при ведении корабля через Имматериум.')]}),
  U('kypra1','Двигатель модели «Кипра» 1-го класса','archeotech',T,0,10,2,{...o,gmOnly:true,actsAs:'drive',generates:30,features:[feat('Глушители','+15 к тихому ходу; попытки обнаружить корабль −15.')]}),
  U('kypra2','Двигатель модели «Кипра» 2-го класса','archeotech',[...R,...F],0,12,2,{...o,gmOnly:true,actsAs:'drive',generates:40,features:[feat('Глушители','+15 к тихому ходу; попытки обнаружить корабль −15.')]}),
  U('jovianNova','Нова-орудие юпитерской модели','archeotech',C,6,7,5,{...o,gmOnly:true,weapon:nova('2d5+7',35,{vortex:true,explosiveAmmo:true}),features:[feat('Нова-орудие','Только нос. Выстрел в точку на 6–35 ПЕ, −20 к попаданию, через ход.'),feat('Вихревые боеголовки','Каждое попадание лишает цель 1к5 боевого духа.'),feat('Взрывоопасные боеприпасы','Если узел повреждён — он уничтожен, корабль получает 1к10 урона без брони и щитов.'),CONSPICUOUS]}),
  U('torpPlasma','Торпедные аппараты на плазменной тяге','archeotech',ALL,2,4,2,{...o,gmOnly:true,weapon:torp(4,16,{explosive:5,launchBonus:4,guidanceBonus:10}),features:[feat('Торпедный аппарат','Залп 4 торпеды, запас 16 + 4 в аппаратах.'),feat('Горячий пуск','+4 ПЕ к скорости в ход запуска.'),feat('Наведение по авгурам','+10 к попаданию.'),EXPLOSIVE(5)]}),
];}
export const COMPONENTS=[
  // --- необходимые узлы (таблицы 8-2, 8-3) ---
  U('jovian1','Двигатель юпитерской модели 1-го класса','drive',T,0,8,0,{generates:35,description:'Стандартный малый двигатель транспортных кораблей.'}),
  U('lathe1','Двигатель модели Станков 1-го класса','drive',T,0,12,1,{generates:40,description:'Транспортный двигатель покрупнее: больше энергии за больший объём.'}),
  U('jovian2','Двигатель юпитерской модели 2-го класса','drive',[...R,...F],0,10,0,{generates:45,description:'Стандартный двигатель кораблей сопровождения.'}),
  U('jovian3','Двигатель юпитерской модели 3-го класса','drive',LC,0,12,0,{generates:60,description:'Двигатель малых кораблей основного класса.'}),
  U('jovian4','Двигатель юпитерской модели 4-го класса','drive',C,0,14,0,{generates:75,description:'Двигатель крейсеров.'}),
  U('strelov1','Варп-двигатель «Стрелов-1»','warp',SMALL,10,10,0,{description:'Позволяет входить в Имматериум и выходить из него.'}),
  U('strelov2','Варп-двигатель «Стрелов-2»','warp',BIG,12,12,0,{description:'Позволяет входить в Имматериум и выходить из него.'}),
  U('gellar','Поле Геллера','gellar',ALL,1,0,0,{description:'Пузырь реальности вокруг корабля в Варпе.'}),
  U('warpsbane','Варпостойкий корпус','gellar',ALL,1,0,2,{features:[feat('Щит веры','+10 к тестам Навигации в Варпе; по таблице событий варп-путешествий ведущий бросает дважды, навигатор выбирает.')]}),
  U('voidShield','Пустотные щиты','shields',ALL,5,1,0,{effects:{shields:1},description:'Один двуслойный пустотный щит.'}),
  U('voidShield2','Двойные пустотные щиты','shields',C,7,2,0,{effects:{shields:2},description:'Два многослойных пустотных щита.'}),
  U('combatBridgeS','Боевой мостик','bridge',SMALL,1,1,0,{features:[feat('Руководство борьбой за живучесть','Пока мостик цел: +10 к Пользованию техникой при ремонте корабля.')]}),
  U('combatBridgeL','Боевой мостик','bridge',BIG,2,2,0,{features:[feat('Руководство борьбой за живучесть','Пока мостик цел: +10 к Пользованию техникой при ремонте корабля.')]}),
  U('commandBridgeS','Командный мостик','bridge',[...R,...F],2,1,1,{features:[feat('Улучшенные когитаторные передатчики','Пока мостик цел: +5 к Командованию капитана и к Дальнему бою корабельными орудиями. Критическое попадание обесточивает его на 3+ по 1к10.')]}),
  U('commandBridgeL','Командный мостик','bridge',BIG,3,2,1,{features:[feat('Улучшенные когитаторные передатчики','Пока мостик цел: +5 к Командованию капитана и к Дальнему бою корабельными орудиями. Критическое попадание обесточивает его на 3+ по 1к10.')]}),
  U('commerceBridge','Коммерческий мостик','bridge',T,1,1,0,{features:[feat('Организованный труд','+50 очков к торговой задаче.')]}),
  U('armouredBridgeS','Бронированный мостик','bridge',[...R,...F],2,2,0,{features:[feat('Укреплённая броня','Если мостик повреждён, обесточен или получил критическое попадание — на 4+ по 1к10 остаётся невредим.')]}),
  U('armouredBridgeL','Бронированный мостик','bridge',BIG,3,2,0,{features:[feat('Укреплённая броня','Если мостик повреждён, обесточен или получил критическое попадание — на 4+ по 1к10 остаётся невредим.')]}),
  U('masterBridge','Капитанский мостик','bridge',C,4,3,0,{features:[feat('Стол стратегического планирования','+5 к Пилотированию и Навигации команды на мостике.')]}),
  U('sustainerMk1r','Система жизнеобеспечения Mk-1r','life',SMALL,3,1,0,{features:[feat('Затхлый воздух','Все потери боевого духа увеличиваются на 1.')]}),
  U('sustainerMk1rL','Система жизнеобеспечения Mk-1r','life',BIG,4,2,0,{features:[feat('Затхлый воздух','Все потери боевого духа увеличиваются на 1.')]}),
  U('vitae','Система жизнеобеспечения «Витэ»','life',SMALL,4,2,0,{description:'Обычная для Каликсиды система жизнеобеспечения.'}),
  U('vitaeL','Система жизнеобеспечения «Витэ»','life',BIG,5,3,0,{description:'Обычная для Каликсиды система жизнеобеспечения.'}),
  U('pressedQuarters','Отсеки кабальных рабочих','quarters',SMALL,1,2,0,{effects:{morale:-2},features:[feat('Теснота','Боевой дух навсегда −2.')]}),
  U('pressedQuartersL','Отсеки кабальных рабочих','quarters',BIG,2,3,0,{effects:{morale:-2},features:[feat('Теснота','Боевой дух навсегда −2.')]}),
  U('voidsmenQuarters','Каюты пустоходов','quarters',SMALL,1,3,0,{description:'Обычные жилые отсеки торгового корабля дальних маршрутов.'}),
  U('voidsmenQuartersL','Каюты пустоходов','quarters',BIG,2,4,0,{description:'Обычные жилые отсеки торгового корабля дальних маршрутов.'}),
  U('augurMk100','Комплекс авгуров Mk-100','augur',ALL,3,0,0,{external:true,description:'Обычная система датчиков Имперского Флота.'}),
  U('augurMk201','Комплекс авгуров Mk-201.b','augur',ALL,5,0,0,{external:true,effects:{detection:5},features:[feat('Чувствительный','+5 к обнаружению.')]}),
  U('augurR50','Многоспектральный ауспик R-50','augur',ALL,4,0,0,{external:true,effects:{detection:-2},features:[feat('Звёздная навигация','+5 к Навигации, чтобы избежать небесных феноменов; −2 к обнаружению.'),feat('Дальнее сканирование','+50 очков к поисковой задаче.')]}),
  U('augurDeep','Комплекс глубокопустотных авгуров','augur',ALL,7,0,1,{external:true,effects:{detection:10},features:[feat('Глаза Омниссии','+10 к обнаружению.')]}),
  // --- орудия (таблица 8-4) ---
  U('thunderstrike','Макроорудия «Громобой»','macro',ALL,2,2,1,{weapon:weapon('macro',3,'1d10+1',6,4)}),
  U('marsMacro','Марсианские макроорудия','macro',ALL,4,2,1,{weapon:weapon('macro',3,'1d10+2',5,6)}),
  U('marsBroadside','Бортовая батарея марсианских макроорудий','macro',BIG,4,5,1,{weapon:weapon('macro',6,'1d10+2',5,6,['port','starboard']),features:[feat('Бортовая батарея','Только левый или правый борт.')]}),
  U('sunsear','Лазерная батарея «Солнечный ожог»','macro',ALL,6,4,1,{weapon:weapon('macro',4,'1d10+2',4,9)}),
  U('ryza','Плазменная батарея модели «Риза»','macro',ALL,8,4,2,{weapon:weapon('macro',4,'1d10+4',4,5),features:[feat('Испарение','Критический результат 1–2 поражает два узла вместо одного.')]}),
  U('starbreaker','Лэнс «Звездолом»','lance',ALL,6,4,2,{weapon:weapon('lance',1,'1d10+2',3,5)}),
  U('titanforge','Лэнс «Кузница Титана»','lance',ALL,9,4,2,{weapon:weapon('lance',1,'1d10+4',3,6)}),
  U('titanforgeBattery','Батарея «Кузниц Титана»','lance',BIG,13,6,2,{weapon:weapon('lance',2,'1d10+4',3,6)}),
  // --- орудия «Сквозь шторм» ---
  U('gravCulverin','Бортовая батарея гравикулеврин образца Станков','macro',BIG,5,5,1,{source:'Сквозь шторм',weapon:{...weapon('macro',6,'1d10+3',6,5,['port','starboard']),extended:{range:2,damage:'1d10+1'}},features:[feat('Бортовая батарея','Только левый или правый борт.'),feat('Самодвижущиеся боеголовки','Дальность +2 ПЕ, урон каждого выстрела 1к10+1: включается сама, если цель дальше.')]}),
  U('sunsearBroadside','Бортовая лазерная батарея «Солнечный ожог»','macro',BIG,9,6,1,{source:'Сквозь шторм',weapon:weapon('macro',6,'1d10+2',4,9,['port','starboard']),features:[feat('Бортовая батарея','Только левый или правый борт.')]}),
  U('mezoaMacro','Макроорудия модели «Мезоа»','macro',ALL,4,4,1,{source:'Сквозь шторм',weapon:weapon('macro',4,'1d10+3',5,5)}),
  U('pyros','Мельта-орудия «Пирос»','macro',ALL,4,3,2,{source:'Сквозь шторм',weapon:{...weapon('macro',3,'1d10+4',4,4),inferno:true},features:[feat('Инферно','Все критические попадания этого орудия — «Пожар!».')]}),
  U('missileBattery','Ракетная батарея юпитерского образца','macro',ALL,3,1,1,{source:'Сквозь шторм',weapon:{...weapon('macro',5,'1d10+1',6,6),every:2},features:[feat('Тяжкий труд','Стреляет лишь каждый второй ход.')]}),
  U('sunhammer','Лэнс «Солнечный молот»','lance',ALL,9,4,2,{source:'Сквозь шторм',weapon:weapon('lance',1,'1d10+3',3,9)}),
  U('hammerBattery','Батарея «Солнечных молотов»','lance',BIG,13,6,2,{source:'Сквозь шторм',weapon:weapon('lance',2,'1d10+3',3,9)}),
  U('dragonBreath','Лэнс «Дыхание дракона»','lance',ALL,13,8,3,{source:'Сквозь шторм',weapon:weapon('lance',3,'1d10+6',3,3,['prow']),features:[feat('Носовое орудие','Только в нос, даже на крейсере.')]}),
  // --- грузы и пассажиры (таблица 8-5) ---
  U('cargoLighter','Грузовые и лихтерные отсеки','cargo',[...R,...F,...BIG],1,2,1,{effects:{manoeuvrability:-2},features:[feat('Зоны хранения','+125 очков к торговой задаче.'),feat('Перекос','−2 к маневренности.')]}),
  U('compartmentHold','Раздельный грузовой трюм','cargo',[...R,...F,...BIG],2,5,1,{features:[feat('Скрытые пространства','+50 очков к торговой или преступной задаче.')]}),
  U('mainCargoHold','Главный грузовой трюм','cargo',T,2,4,1,{features:[feat('Безопасное хранение','+125 очков к торговой задаче.')]}),
  U('luxuryQuarters','Роскошные пассажирские каюты','cargo',ALL,2,1,1,{effects:{morale:-3},features:[feat('Пассажиры','+100 очков к торговой, преступной или религиозной задаче.'),feat('Классовое разделение','Боевой дух навсегда −3.')]}),
  U('barracks','Казармы','cargo',ALL,2,4,2,{features:[feat('Солдаты','+100 очков к военной задаче.'),feat('Подкрепления','С солдатами на борту +30 к Командованию при абордаже и атаке «Ударил-отступил».')],abilities:[{name:'Абордаж с казармами',text:'+30 к Командованию при абордаже или «Ударил-отступил».'}]}),
  // --- вспомогательные (таблица 8-5) ---
  U('retroRF','Усовершенствованные тормозные двигатели','auxiliary',[...R,...F],3,0,2,{external:true,effects:{manoeuvrability:5},features:[feat('Подвижность','+5 к маневренности.')]}),
  U('retroTLC','Усовершенствованные тормозные двигатели','auxiliary',[...T,...LC],4,0,2,{external:true,effects:{manoeuvrability:5},features:[feat('Подвижность','+5 к маневренности.')]}),
  U('retroC','Усовершенствованные тормозные двигатели','auxiliary',C,5,0,2,{external:true,effects:{manoeuvrability:5},features:[feat('Подвижность','+5 к маневренности.')]}),
  U('bulkheads','Укреплённые переборки','auxiliary',SMALL,0,2,2,{effects:{hull:3},features:[feat('Прочность','+3 к прочности корпуса.')]}),
  U('bulkheadsL','Укреплённые переборки','auxiliary',BIG,0,3,2,{effects:{hull:3},features:[feat('Прочность','+3 к прочности корпуса.')]}),
  U('plating','Бронирование','auxiliary',SMALL,0,1,2,{unique:true,effects:{armour:1,manoeuvrability:-2},features:[feat('Броня','+1 к броне.'),feat('Мёртвый вес','−2 к маневренности.')]}),
  U('platingL','Бронирование','auxiliary',BIG,0,2,2,{unique:true,effects:{armour:1,manoeuvrability:-2},features:[feat('Броня','+1 к броне.'),feat('Мёртвый вес','−2 к маневренности.')]}),
  U('armouredProw','Бронированный нос','auxiliary',C,0,4,2,{unique:true,effects:{prowArmour:4},blocksProwWeapons:true,features:[feat('Громадная конструкция','+4 к броне во лбу; нельзя ставить носовые лэнсы и макробатареи; +1к10 урона при таране.')],abilities:[{name:'Таран бронированным носом',text:'+1к10 урона при таране.'}]}),
  U('tenebro','Тенебро-лабиринт','auxiliary',SMALL,1,2,2,{unique:true,features:[feat('Засады','+10 к Командованию при отражении абордажа и «Ударил-отступил».'),feat('Непостижимая планировка','При критическом попадании узел выбирает владелец, а не атакующий.')]}),
  U('tenebroL','Тенебро-лабиринт','auxiliary',BIG,2,3,2,{unique:true,features:[feat('Засады','+10 к Командованию при отражении абордажа и «Ударил-отступил».'),feat('Непостижимая планировка','При критическом попадании узел выбирает владелец, а не атакующий.')]}),
  // --- особые блоки (один на корабль) ---
  U('stores','Расширенные склады припасов','special',ALL,1,4,2,{unique:true,effects:{morale:1},features:[feat('Бездонные склады','Вдвое дольше в пустоте без потерь экипажа и духа; «Срочный ремонт» +1 прочности.'),feat('Хватит на всех','Боевой дух навсегда +1.')]}),
  U('reclamation','Комплекс сервиторизации экипажа','special',ALL,1,1,1,{unique:true,features:[feat('Переработка','Потери численности экипажа −3 (минимум 1), потери боевого духа +1.'),feat('Прошлый опыт','+50 очков к поисковой, торговой или преступной задаче.')]}),
  U('munitorium','Муниторий','special',SMALL,2,3,2,{unique:true,effects:{macroDamage:1},features:[feat('Ординатус Экстремис','Урон всех макробатарей +1.'),feat('Отличное вооружение','+25 очков к военной задаче.'),feat('Взрывоопасное','Если узел повреждён — 2к5 урона прочности и пожар в одном узле.')]}),
  U('munitoriumL','Муниторий','special',BIG,3,4,2,{unique:true,effects:{macroDamage:1},features:[feat('Ординатус Экстремис','Урон всех макробатарей +1.'),feat('Отличное вооружение','+25 очков к военной задаче.'),feat('Взрывоопасное','Если узел повреждён — 2к5 урона прочности и пожар в одном узле.')]}),
  U('temple','Храм-святилище Бога-Императора','special',ALL,1,1,1,{unique:true,effects:{morale:1},features:[feat('Вдохновление','Боевой дух навсегда +1.'),feat('Благоговение перед Богом-Императором','+100 очков к религиозной задаче.')]}),
  U('librarium','Либрариум','special',ALL,1,1,1,{unique:true,features:[feat('Накопленные сведения','+10 ко всем следственным тестам на борту.')]}),
  U('trophyRoom','Зал трофеев','special',ALL,1,1,1,{unique:true,features:[feat('Зал трофеев','Тешит гордыню хозяина и приводит в трепет соперников; эффект в переговорах — по решению ведущего.')]}),
  U('dome','Обзорный купол','special',ALL,0,1,1,{unique:true,effects:{morale:1},features:[feat('Лекарство от клаустрофобии','Боевой дух навсегда +1.'),feat('Барельефы со звёздными картами','+50 очков к поисковой задаче.')]}),
  U('murderServitors','Сервиторы-убийцы','special',ALL,1,1,2,{unique:true,features:[feat('Несущие смерть','+20 к состязательному Командованию при «Ударил-отступил».'),feat('Смертельная точность','Критическое попадание «Ударил-отступил» выбирается от 1 до 6 вместо броска.')],abilities:[{name:'Выпустить сервиторов-убийц',text:'«Ударил-отступил»: +20 к Командованию, критический результат по выбору.'}]}),
  // --- археотех (таблица 8-6): по умолчанию доступен только с разрешения ведущего ---
  U('ancientSustainer','Древняя система жизнеобеспечения','archeotech',SMALL,2,1,2,{gmOnly:true,actsAs:'life',effects:{morale:2},features:[feat('Воздух сладок','Боевой дух навсегда +2; небоевые потери экипажа −1. Действует как система жизнеобеспечения.')]}),
  U('ancientSustainerL','Древняя система жизнеобеспечения','archeotech',BIG,2,2,2,{gmOnly:true,actsAs:'life',effects:{morale:2},features:[feat('Воздух сладок','Боевой дух навсегда +2; небоевые потери экипажа −1. Действует как система жизнеобеспечения.')]}),
  U('modJovian1','Модифицированный двигатель юпитерской модели 1-го класса','archeotech',T,0,4,3,{gmOnly:true,actsAs:'drive',generates:35,features:[feat('Сверхмощность','Занимает на 4 пространства меньше обычного.')]}),
  U('modLathe1','Модифицированный двигатель модели Станков 1-го класса','archeotech',T,0,8,3,{gmOnly:true,actsAs:'drive',generates:40,features:[feat('Сверхмощность','Занимает на 4 пространства меньше обычного.')]}),
  U('modJovian2','Модифицированный двигатель юпитерской модели 2-го класса','archeotech',[...R,...F],0,6,3,{gmOnly:true,actsAs:'drive',generates:45,features:[feat('Сверхмощность','Занимает на 4 пространства меньше обычного.')]}),
  U('modJovian3','Модифицированный двигатель юпитерской модели 3-го класса','archeotech',LC,0,8,3,{gmOnly:true,actsAs:'drive',generates:60,features:[feat('Сверхмощность','Занимает на 4 пространства меньше обычного.')]}),
  U('modJovian4','Модифицированный двигатель юпитерской модели 4-го класса','archeotech',C,0,10,3,{gmOnly:true,actsAs:'drive',generates:75,features:[feat('Сверхмощность','Занимает на 4 пространства меньше обычного.')]}),
  U('omniscientBridge','Всевидящий мостик','archeotech',SMALL,1,1,2,{gmOnly:true,actsAs:'bridge',effects:{manoeuvrability:5},features:[feat('Всевидящие очи','+10 к Командованию и социальным умениям на мостике.'),feat('Гололитические экраны','+5 к маневренности.')]}),
  U('omniscientBridgeL','Всевидящий мостик','archeotech',BIG,2,1,2,{gmOnly:true,actsAs:'bridge',effects:{manoeuvrability:5},features:[feat('Всевидящие очи','+10 к Командованию и социальным умениям на мостике.'),feat('Гололитические экраны','+5 к маневренности.')]}),
  U('logisTargeter','Автостабилизирующийся логис-наводчик','archeotech',ALL,5,0,2,{gmOnly:true,external:true,actsAs:'augur',effects:{detection:5,gunnery:5},features:[feat('Образы пустоты','+5 к обнаружению.'),feat('Прицельная матрица','+5 к Дальнему бою корабельными орудиями. Действует как комплекс авгуров.')]}),
  U('teleportarium','Телепортарий','archeotech',ALL,1,1,1,{gmOnly:true,unique:true,features:[feat('Телепортарий','+20 к Командованию при абордаже и «Ударил-отступил»; переброска людей с поверхности и обратно.')],abilities:[{name:'Телепортационный удар',text:'Абордаж/«Ударил-отступил» с +20 к Командованию.'}]}),
  // --- ксенотех (таблица 8-7) ---
  U('holofield','Призрачное поле','xenotech',ALL,8,4,3,{gmOnly:true,unique:true,features:[feat('Призрачное эхо','Стреляющие по кораблю −20; «Ударил-отступил» против него −30.'),feat('Взаимные помехи','В начале боя выберите: пустотные щиты или призрачное поле.')]}),
  U('shardBattery','Батарея осколковых орудий','xenotech',ALL,0,3,2,{gmOnly:true,weapon:weapon('macro',4,'1d10+2',3,6),features:[feat('Неведомый источник энергии','Не обесточивается; если уничтожен — 2к5 урона прочности без брони и щитов.')]}),
  U('runecaster','Бросатель рун','xenotech',ALL,0,1,2,{gmOnly:true,unique:true,features:[feat('Глаз Варпа','+20 к Навигации в Варпе; путешествие короче.'),feat('Питаемый судьбой','Никогда не обесточивается.')]}),
  U('microlasers','Оборонительные микролазеры','xenotech',ALL,2,0,2,{gmOnly:true,external:true,unique:true,effects:{turrets:2},features:[feat('Стена света','+2 к оснащённости турелями.')]}),
  // --- «Линейный флот Коронуса»: необходимые узлы (таблица 1-8) ---
  ...BFK_ESSENTIAL(),
  // --- орудия (таблица 1-9), дополнительные узлы (таблица 1-10), археотех (1-11, 1-12) ---
  ...BFK_WEAPONS(),
  ...BFK_SUPPLEMENTARY(),
];
COMPONENTS.push(...NPC_ESSENTIALS,...NPC_WEAPON_COMPONENTS);
export const COMPONENT_BY_ID=Object.fromEntries(COMPONENTS.map(c=>[c.id,c]));
const categoryOf=c=>c.actsAs||c.category;
/** Классы, узлы которых может ставить корпус (линейные и гранд-крейсеры — крейсерские, галеон — ещё и транспортные). */
export const hullClassesFor=hull=>[hull.class,...(USES[hull.class]||[]),...(hull.usesClasses||[])];
/** Подходит ли узел корпусу (с учётом особенностей корпуса). */
export function fits(hull,c){
  if(c.notOn?.includes(hull.class))return false;
  if(c.minSpace&&hull.class==='transport'&&hull.space<c.minSpace)return false;
  if(c.id.startsWith('plasmaScoop')&&hull.class==='grandCruiser')return false;
  const classes=hullClassesFor(hull);
  return c.hulls.some(h=>classes.includes(h))||(!!hull.allowCruiserShields&&c.category==='shields'&&c.hulls.includes('cruiser'));
}
/** Встроенные узлы корпуса: строка id или {id,slot}. uid стабильны: builtin:id, builtin:id:2… */
export function builtInRows(hull){
  const seen={};
  return (hull?.builtIn||[]).map(e=>{const id=typeof e==='string'?e:e.id;seen[id]=(seen[id]||0)+1;
    return {uid:seen[id]>1?`builtin:${id}:${seen[id]}`:`builtin:${id}`,componentId:id,builtIn:true,slot:typeof e==='string'?'':e.slot||''};});
}
/** Фактически установленные узлы: встроенные (кроме трюмов, занятых трюмной взлётной палубой) и проектные. */
export function installedRows(design){
  const hull=HULL_BY_ID[design?.hullId];if(!hull)return [];
  const rows=design.components||[];
  let replaced=rows.filter(r=>COMPONENT_BY_ID[r.componentId]?.replacesHold&&!r.spaceOverride).length;
  const built=builtInRows(hull).filter(r=>{if(replaced>0&&r.componentId==='mainCargoHold'){replaced--;return false;}return true;});
  return [...built,...rows];
}

// ---------- качество узлов (таблицы 1-4, 1-5) ----------
export const QUALITY={poor:'Низкое',common:'Среднее',good:'Хорошее',best:'Высшее'};
const QUALITY_SP={poor:-1,common:0,good:1,best:2};
/** Что можно выбрать при этом качестве и сколько. */
export function qualityOptions(c,level){
  const gun=['macro','lance'].includes(c.weapon?.kind);
  if(gun){
    if(level==='poor')return {count:2,options:{strength:'Сила −1',damage:'Урон −1',crit:'КУ +1',range:'Дальность −1',space:'Пространство +1'}};
    if(level==='good')return {count:1,options:{damage:'Урон +1',range:'Дальность +1',space:'Пространство −1'}};
    if(level==='best')return {count:2,options:{strength:'Сила +1',damage:'Урон +1',crit:'КУ −1',range:'Дальность +1',space:'Пространство −1'}};
    return {count:0,options:{}};
  }
  if(level==='good')return {count:1,options:{power:c.generates?'Выработка +1':'Энергия −1',space:'Пространство −1'}};
  return {count:0,options:{}};
}
const addToFormula=(f,n)=>{const m=String(f).match(/^(\d*d\d+)\s*([+-]\s*\d+)?$/i);if(!m)return n?`${f}${n>0?'+':''}${n}`:f;const v=(Number((m[2]||'0').replace(/\s/g,''))||0)+n;return v?`${m[1]}${v>0?'+':''}${v}`:m[1];};
/** Поправки качества строки проекта. */
export function qualityMods(c,q){
  const out={space:0,power:0,generates:0,shipPoints:0,morale:0,weapon:null};
  const level=q?.level;if(!level||level==='common'||!QUALITY[level])return out;
  out.shipPoints=QUALITY_SP[level];
  const rolled=Math.max(1,Math.min(5,Number(q.morale)||3));
  out.morale=level==='poor'?-rolled:level==='best'?rolled:1;
  const gun=['macro','lance'].includes(c.weapon?.kind),pick=new Set(q.pick||[]);
  const spaceable=!c.external&&c.space>0;
  if(gun){
    const sign=level==='poor'?-1:1,w={};
    if(pick.has('strength'))w.strength=sign;
    if(pick.has('damage'))w.damage=sign;
    if(pick.has('crit'))w.crit=-sign;
    if(pick.has('range'))w.range=sign;
    if(pick.has('space')&&spaceable)out.space=-sign;
    out.weapon=w;return out;
  }
  const both=level==='poor'||level==='best';
  const usePower=both||pick.has('power'),useSpace=both||pick.has('space');
  if(usePower){if(c.generates)out.generates=level==='poor'?-2:1;else out.power=level==='poor'?1:(c.power>0?-1:0);}
  if(useSpace&&spaceable)out.space=level==='poor'?1:-1;
  return out;
}
export function applyWeaponQuality(w,mods){
  if(!w||!mods)return w;
  return {...w,strength:Math.max(1,w.strength+(mods.strength||0)),damage:mods.damage?addToFormula(w.damage,mods.damage):w.damage,
    crit:w.crit==null?null:Math.max(1,w.crit+(mods.crit||0)),range:Math.max(1,w.range+(mods.range||0))};
}

export const DEFAULT_SETTINGS={supplyPerShipPoint:5,supplyBase:0};
export const emptyShipyard=()=>({designs:[],roster:[],availability:{},settings:{...DEFAULT_SETTINGS}});
export function shipyardOf(data){
  const y=data?.shipyard||{};
  const out={designs:y.designs||[],roster:y.roster||[],availability:y.availability||{},settings:{...DEFAULT_SETTINGS,...(y.settings||{})}};
  const l=relationOf(data,'navy').level;if(l)NAVY.set(out,l);
  return out;
}
/** Доступен ли узел этой фракции: ведущий может включить археотех/ксенотех и выключить любой узел. */
export function componentAvailable(yard,c){
  const flag=yard?.availability?.[c.id];
  return flag===undefined?!c.gmOnly:!!flag;
}

/** Итоговые лимиты проекта: корпус плюс изменения ведущего. */
export function designLimits(design,navy=0){
  const hull=HULL_BY_ID[design.hullId];if(!hull)return null;
  const o=design.limits||{};
  const weapons={...hull.weapons};
  for(const [slot,n] of Object.entries(o.weapons||{}))weapons[slot]=Math.max(0,Math.trunc(Number(n)||0));
  const sp=design.navyLoan?0:navySpacePct(navy),space=Math.floor(hull.space*(1+sp/100)+1e-9);
  return {space:space+(Number(o.space)||0),power:Number(o.power)||0,weapons,hullBonus:Number(o.hull)||0,navySpace:space-hull.space};
}

const avgDamage=f=>{const m=String(f).match(/(\d*)d(\d+)\s*([+-]\s*\d+)?/i);if(!m)return Number(f)||0;return (Number(m[1])||1)*(Number(m[2])+1)/2+(Number((m[3]||'0').replace(/\s/g,''))||0);};

const KIND_LABEL={macro:'Макробатарея',lance:'Лэнс',torpedo:'Торпеды',bay:'Взлётная палуба',nova:'Нова-орудие'};
/** Орудие строки с учётом качества и мунитория. */
export function rowWeapon(c,row,stats={}){
  if(!c?.weapon)return null;
  let w=applyWeaponQuality(c.weapon,qualityMods(c,row?.quality).weapon);
  if(w.kind==='macro'&&stats.macroDamage)w={...w,damage:`${w.damage}+${stats.macroDamage}`};
  return w;
}
function weaponText(w,slot){
  const where=slot?SLOTS[slot]:'без позиции';
  if(w.kind==='torpedo')return `${where}: залп ${w.strength} торпед, запас ${w.ammo}; сектор — нос${w.launchBonus?`, +${w.launchBonus} ПЕ в ход запуска`:''}${w.guidanceBonus?`, +${w.guidanceBonus} к попаданию`:''}.`;
  if(w.kind==='bay')return `${where}: сила ${w.strength} — ${w.strength} эскадрилий к вылету, вмещает ${w.strength*3}.`;
  if(w.kind==='nova')return `${where}: урон ${w.damage} 1к5 попаданий в 1 ПЕ от точки, дальность ${w.minRange}–${w.range} ПЕ, −20, через ход, игнорирует броню; снарядов ${w.ammo}.`;
  return `${where}: сила ${w.strength}, урон ${w.damage}, КУ ${w.crit??'—'}, дальность ${w.range} ПЕ${w.kind==='lance'?'; лэнс игнорирует броню':''}.`;
}
/** Полный расчёт проекта: характеристики, особенности, способности, нарушения. */
export function computeDesign(design,yard={}){
  const hull=HULL_BY_ID[design?.hullId];
  if(!hull)return {valid:false,errors:['Выберите шаблон корпуса.'],warnings:[]};
  const navy=design.navyLoan?0:navyOf(yard);
  const limits=designLimits(design,navy);
  const parts=installedRows(design).map(row=>({...row,c:COMPONENT_BY_ID[row.componentId]})).filter(p=>p.c);
  // Линейный флот +3: база корпуса +10% (вниз, минимум +1); прочие модификаторы — поверх.
  const up=k=>navy>=3&&Number(hull[k])>0?plusTen(hull[k]):navy>=3&&k==='manoeuvrability'?plusTen(hull[k]):0;
  const stats={speed:hull.speed+up('speed'),manoeuvrability:hull.manoeuvrability+up('manoeuvrability'),detection:hull.detection+up('detection'),hull:hull.hull+up('hull')+limits.hullBonus,armour:hull.armour+up('armour'),prowArmour:hull.prowArmour?hull.prowArmour-hull.armour:0,aftArmour:hull.aftArmour?hull.aftArmour+up('armour'):null,
    turrets:hull.turrets+up('turrets'),shields:(hull.shields||0)+(hull.shields?up('shields'):0),morale:hull.morale??100,crew:100,gunnery:0,macroDamage:0,command:0,craftBonus:0};
  for(const [k,v] of Object.entries(hull.effects||{}))stats[k]=(stats[k]||0)+v;
  let spaceUsed=0,powerUsed=0,powerMade=hull.extraPower||0,shipPoints=hull.shipPoints;
  const errors=[],warnings=[],features=[...(hull.traits||[]).map(t=>({...t,source:hull.name,...featureStatus(t.name,{hullTrait:true})}))],abilities=[],weapons=[];
  for(const p of parts){
    const c=p.c,q=p.builtIn?qualityMods(c,null):qualityMods(c,p.quality);
    if(!p.builtIn)spaceUsed+=Math.max(0,(p.spaceOverride??c.space)+q.space);
    powerUsed+=Math.max(0,c.power+q.power);powerMade+=c.generates?Math.max(0,c.generates+q.generates):0;
    if(!p.builtIn)shipPoints+=Math.max(0,c.shipPoints+q.shipPoints);
    stats.morale+=q.morale;
    for(const [k,v] of Object.entries(c.effects||{})){if(k==='speed'&&v>0&&hull.noSpeedBonus)continue;stats[k]=(stats[k]||0)+v;}
    if(c.craftBonus)stats.craftBonus+=c.craftBonus;
    for(const f of c.features||[])features.push({...f,source:c.name,...featureStatus(f.name)});
    for(const a of c.abilities||[])abilities.push({...a,source:c.name});
    if(!fits(hull,c))errors.push(`«${c.name}» не ставится на корпус класса «${HULL_CLASSES[hull.class]}».`);
    if(!p.builtIn&&c.builtInOnly)errors.push(`«${c.name}» бывает только встроенным в корпус.`);
    if(hull.noArmour&&(c.effects?.armour>0||c.effects?.prowArmour>0)&&!p.builtIn)errors.push(`${hull.name}: нельзя ставить узлы, наращивающие броню («${c.name}»).`);
    if(!p.builtIn&&!componentAvailable(yard,c))warnings.push(`«${c.name}» сейчас недоступен фракции (решение ведущего).`);
  }
  // Необходимые узлы: ровно один в каждой категории.
  for(const [cat,label] of Object.entries(ESSENTIAL_CATEGORIES)){
    const n=parts.filter(p=>categoryOf(p.c)===cat).length;
    if(!n)errors.push(`Нет обязательного узла: ${label}.`);
    if(n>1)errors.push(`Узел «${label}» может быть только один (сейчас ${n}).`);
  }
  const uniqueNames=new Set(COMPONENTS.filter(c=>c.unique).map(c=>c.name));
  for(const name of uniqueNames){if(parts.filter(p=>p.c.name===name).length>1)errors.push(`«${name}» можно установить только один раз.`);}
  const holdBays=(design.components||[]).filter(r=>COMPONENT_BY_ID[r.componentId]?.replacesHold);
  const builtHolds=builtInRows(hull).filter(r=>r.componentId==='mainCargoHold').length;
  if(holdBays.filter(r=>!r.spaceOverride).length>builtHolds)errors.push('«Трюмная взлётная палуба» ставится только вместо «Главного грузового трюма».');
  // Орудия: позиции.
  const used=Object.fromEntries(Object.keys(SLOTS).map(s=>[s,0]));
  const blockProw=parts.some(p=>p.c.blocksProwWeapons),dock=parts.some(p=>p.c.noBroadsides),small=SMALL.includes(hull.class);
  for(const p of parts.filter(p=>p.c.weapon)){
    let w=rowWeapon(p.c,p.builtIn?null:p,stats);const slot=p.slot;
    if(navy>=3&&!['torpedo','bay'].includes(w.kind))w={...w,range:(Number(w.range)||0)+1,damage:navyDamage(w.damage)};
    if(!w.noSlot){
      if(!slot||!SLOTS[slot]){errors.push(`Укажите позицию для «${p.c.name}».`);continue;}
      used[slot]++;
      const mounts=w.heavy&&hull.class==='grandCruiser'?['prow','dorsal']:w.mounts;
      if(mounts&&!mounts.includes(slot))errors.push(`«${p.c.name}» ставится только на ${mounts.map(s=>SLOTS[s].toLowerCase()).join(' или ')}.`);
      if(w.kind==='lance'&&small&&slot!=='prow'&&!(w.smallAnyMount&&['dorsal','keel'].includes(slot)))errors.push(`На малых кораблях лэнс-орудия ставятся только в нос («${p.c.name}»).`);
      if(slot==='prow'&&blockProw&&['lance','macro'].includes(w.kind))errors.push('Бронированный нос не допускает носовых лэнсов и макробатарей.');
      if(dock&&w.mounts&&w.mounts.every(m=>['port','starboard'].includes(m))&&w.kind!=='bay')errors.push(`Космические причалы не допускают бортовых батарей («${p.c.name}»).`);
    }
    weapons.push({uid:p.uid,name:p.c.name,slot:slot||'',slotLabel:slot?SLOTS[slot]:'—',...w,kindLabel:KIND_LABEL[w.kind]||w.kind,builtIn:!!p.builtIn});
    const verb={torpedo:'Торпедный залп',bay:'Вылет авиации',nova:'Выстрел нова-орудия'}[w.kind]||'Залп';
    abilities.push({name:`${verb}: ${p.c.name}`,text:weaponText(w,slot),source:p.c.name,weapon:true});
  }
  for(const [slot,n] of Object.entries(used))if(n>(limits.weapons[slot]||0))errors.push(`Позиция «${SLOTS[slot]}»: ${n} орудий при оснащённости ${limits.weapons[slot]||0}.`);
  const navyPower=navyPowerPct(navy)?Math.floor(powerMade*navyPowerPct(navy)/100+1e-9):0;powerMade+=navyPower;
  const spaceTotal=limits.space,powerTotal=powerMade+limits.power;
  if(spaceUsed>spaceTotal)errors.push(`Не хватает пространства: ${spaceUsed} из ${spaceTotal}.`);
  if(powerUsed>powerTotal)errors.push(`Не хватает энергии: нужно ${powerUsed}, вырабатывается ${powerTotal}.`);
  stats.morale=Math.max(0,Math.min(100,stats.morale));
  stats.armourProw=stats.armour+stats.prowArmour;
  const firepower=weapons.reduce((sum,w)=>sum+(w.kind==='torpedo'?w.strength*12:w.kind==='bay'?w.strength*10:w.kind==='nova'?30:w.strength*avgDamage(w.damage)*(w.kind==='lance'?1.6:1)),0);
  const combatPower=Math.round(firepower+stats.hull/2+stats.armour*1.5+stats.shields*8+stats.turrets*3+Math.max(0,stats.manoeuvrability)/4);
  const settings={...DEFAULT_SETTINGS,...(yard.settings||{})};
  const supplyCost=Math.max(0,Math.round((settings.supplyBase+shipPoints*settings.supplyPerShipPoint)*navyCostMult(navy)));
  if(navy)features.push({name:`Линейный флот ${navy>0?'+':''}${navy}`,source:'Отношения',text:[navyCostMult(navy)!==1?`цена ×${navyCostMult(navy)}`:'',limits.navySpace?`пространство +${limits.navySpace}`:'',navyPower?`энергия +${navyPower}`:'',navy>=3?'характеристики +10% от базы, дальность +1, урон +10%, экипаж +10':'',navy<=-2?'−5 к стрельбе и манёврам':''].filter(Boolean).join('; '),status:'auto',note:''});
  return {valid:!errors.length,errors,warnings,hull,limits,stats,features,abilities,weapons,
    space:{used:spaceUsed,total:spaceTotal},power:{used:powerUsed,total:powerTotal,made:powerMade},
    weaponSlots:Object.keys(SLOTS).filter(s=>(limits.weapons[s]||0)>0||used[s]).map(s=>({id:s,label:SLOTS[s],used:used[s],total:limits.weapons[s]||0})),
    shipPoints,supplyCost,combatPower};
}

/** Компоненты, подходящие корпусу и разрешённые фракции. */
export function componentChoices(design,yard){
  const hull=HULL_BY_ID[design?.hullId];if(!hull)return [];
  return COMPONENTS.filter(c=>!c.builtInOnly&&fits(hull,c)&&componentAvailable(yard,c)&&!(hull.noArmour&&(c.effects?.armour>0||c.effects?.prowArmour>0)));
}

// --- операции над данными фракции (мутируют переданную копию) ---
const uid=()=>(globalThis.crypto?.randomUUID?.()||`ship-${Date.now()}-${Math.random().toString(36).slice(2)}`);
// Сохраняем армии, корабли и настройки флота: shipyardOf отдаёт только поля верфи.
const ensure=data=>{data.shipyard={...(data.shipyard||{}),...shipyardOf(data)};return data.shipyard;};
const designOf=(yard,id)=>{const d=yard.designs.find(x=>x.id===id);if(!d)throw new Error('Проект корабля не найден.');return d;};
const inRoster=(yard,id)=>yard.roster.some(r=>r.designId===id);

export function createDesign(data,{hullId,name,author='',isGM=true}){
  const hull=HULL_BY_ID[hullId];if(!hull)throw new Error('Выберите шаблон корпуса.');
  if(hull.gmOnly&&!isGM&&!navyHullOpen(data,hull))throw new Error(hull.relation?'Корабль ордена открывают отношения с Космодесантом +3 без связей с Хаосом.':'Профили противников добавляет ведущий.');
  const yard=ensure(data);
  const design={id:uid(),hullId,name:String(name||'').trim().slice(0,120)||`${hull.name.split(' типа ')[1]?.replace(/[«»]/g,'')||hull.name} · новый проект`,
    img:hull.img||'',notes:'',components:[],limits:{},author,createdAt:Date.now()};
  // Удобный старт: самый дешёвый подходящий узел каждой обязательной категории.
  if(!hull.npc)for(const cat of Object.keys(ESSENTIAL_CATEGORIES)){
    const pick=COMPONENTS.filter(c=>c.category===cat&&!c.builtInOnly&&fits(hull,c)&&componentAvailable(yard,c)).sort((a,b)=>(a.source?1:0)-(b.source?1:0)||a.shipPoints-b.shipPoints||a.power-b.power)[0];
    if(pick)design.components.push({uid:uid(),componentId:pick.id});
  }
  yard.designs.push(design);
  return design;
}
export function assertEditable(yard,design,isGM){
  if(!isGM&&inRoster(yard,design.id))throw new Error('Проект уже в ростере и закреплён. Скопируйте его, чтобы изменить.');
}
/** Подходящие позиции для орудия на корпусе. */
export function weaponMounts(hull,c){
  const w=c.weapon;if(!w||w.noSlot)return [];
  let mounts=w.heavy&&hull.class==='grandCruiser'?['prow','dorsal']:w.mounts||Object.keys(SLOTS);
  if(w.kind==='lance'&&SMALL.includes(hull.class))mounts=mounts.filter(s=>s==='prow'||(w.smallAnyMount&&['dorsal','keel'].includes(s)));
  return mounts;
}
export function addComponent(data,designId,componentId,{slot='',isGM=false}={}){
  const yard=ensure(data),d=designOf(yard,designId),c=COMPONENT_BY_ID[componentId],hull=HULL_BY_ID[d.hullId];
  assertEditable(yard,d,isGM);
  if(!c)throw new Error('Узел не найден.');
  if(hull.npc)throw new Error('Профиль противника фиксирован: узлы не меняются.');
  if(c.builtInOnly)throw new Error('Этот узел бывает только встроенным в корпус.');
  if(!fits(hull,c))throw new Error('Этот узел не подходит корпусу.');
  if(hull.noArmour&&(c.effects?.armour>0||c.effects?.prowArmour>0))throw new Error('Корпус не допускает узлов, наращивающих броню.');
  if(!componentAvailable(yard,c))throw new Error('Узел недоступен: его открывает ведущий.');
  if(ESSENTIAL_CATEGORIES[categoryOf(c)])d.components=d.components.filter(row=>categoryOf(COMPONENT_BY_ID[row.componentId]||{})!==categoryOf(c));
  if(c.unique&&installedRows(d).some(row=>COMPONENT_BY_ID[row.componentId]?.name===c.name))throw new Error('Этот узел можно установить только один раз.');
  const row={uid:uid(),componentId};
  if(c.replacesHold){
    const own=d.components.find(r=>r.componentId==='mainCargoHold');
    const builtFree=builtInRows(hull).filter(r=>r.componentId==='mainCargoHold').length-d.components.filter(r=>COMPONENT_BY_ID[r.componentId]?.replacesHold&&!r.spaceOverride).length;
    if(own){d.components=d.components.filter(r=>r!==own);row.spaceOverride=COMPONENT_BY_ID.mainCargoHold.space;}
    else if(builtFree<=0)throw new Error('Трюмная взлётная палуба ставится только вместо «Главного грузового трюма».');
  }
  if(c.weapon&&!c.weapon.noSlot){
    const limits=designLimits(d),rows=installedRows(d),used=s=>rows.filter(r=>r.slot===s&&COMPONENT_BY_ID[r.componentId]?.weapon).length;
    const mounts=weaponMounts(hull,c);
    row.slot=slot&&SLOTS[slot]?slot:(mounts.find(s=>(limits.weapons[s]||0)>used(s))||'');
    if(!row.slot)throw new Error('Нет свободной подходящей орудийной позиции.');
  }
  d.components.push(row);
  return row;
}
/** Качество узла (таблицы 1-4, 1-5). Боевой дух низкого/высшего качества — 1к5, бросается при выборе. */
export function setQuality(data,designId,rowUid,{level='common',pick=[]}={},{isGM=false,rng=Math.random}={}){
  const yard=ensure(data),d=designOf(yard,designId);assertEditable(yard,d,isGM);
  const row=d.components.find(r=>r.uid===rowUid);if(!row)throw new Error('Узел не найден (встроенные узлы корпуса меняет только верфь).');
  const c=COMPONENT_BY_ID[row.componentId];if(!QUALITY[level])throw new Error('Неизвестное качество.');
  if(level==='common'){delete row.quality;return row;}
  const opt=qualityOptions(c,level),chosen=[...new Set(pick)].filter(k=>opt.options[k]);
  if(chosen.length!==opt.count)throw new Error(opt.count?`Выберите ${opt.count===1?'одно преимущество':`${opt.count} столбца`}: ${Object.values(opt.options).join(', ')}.`:'');
  const keep=row.quality?.level===level?row.quality.morale:null;
  row.quality={level,pick:chosen,morale:['poor','best'].includes(level)?(keep||1+Math.floor(rng()*5)):1};
  return row;
}
/** Тип авиации, которой укомплектована палуба (выбирается при приобретении; встроенные палубы — тоже). */
export const CRAFT_TYPES={fury:'Перехватчики «Фурия»',starhawk:'Бомбардировщики «Звёздный ястреб»',shark:'Штурмовые баркасы «Акула»',swiftdeath:'Истребители «Стремительная смерть»',doomfire:'Бомбардировщики «Погибельное пламя»',
  dreadclaw:'Штурмовые катера «Коготь ужаса»',darkstar:'Истребители «Тёмная звезда»',eagle:'Бомбардировщики «Орёл»',flayer:'«Кровавые свежеватели»',fightaBomba:'Орочьи истребомберы',orkAssault:'Орочьи штурмовые катера'};
export function setBayCraft(data,designId,rowUid,craft,{isGM=false}={}){
  const yard=ensure(data),d=designOf(yard,designId);assertEditable(yard,d,isGM);
  if(!CRAFT_TYPES[craft])throw new Error('Неизвестный тип авиации.');
  const row=installedRows(d).find(r=>r.uid===rowUid);if(COMPONENT_BY_ID[row?.componentId]?.weapon?.kind!=='bay')throw new Error('Это не взлётная палуба.');
  d.bayCraft={...(d.bayCraft||{}),[rowUid]:craft};
}
export function removeComponent(data,designId,rowUid,{isGM=false}={}){
  const yard=ensure(data),d=designOf(yard,designId);assertEditable(yard,d,isGM);
  d.components=d.components.filter(r=>r.uid!==rowUid);
}
export function setSlot(data,designId,rowUid,slot,{isGM=false}={}){
  const yard=ensure(data),d=designOf(yard,designId);assertEditable(yard,d,isGM);
  const row=d.components.find(r=>r.uid===rowUid);if(!row||!COMPONENT_BY_ID[row.componentId]?.weapon)throw new Error('Орудие не найдено.');
  if(!SLOTS[slot])throw new Error('Неизвестная позиция.');
  row.slot=slot;
}
export function updateDesignInfo(data,designId,{name,notes,img},{isGM=false}={}){
  const yard=ensure(data),d=designOf(yard,designId);
  const locked=inRoster(yard,designId);
  if(name!==undefined){if(locked&&!isGM)throw new Error('Название проекта в ростере меняет ведущий.');d.name=String(name).trim().slice(0,120)||d.name;}
  if(notes!==undefined)d.notes=String(notes).slice(0,3000);
  if(img!==undefined){if(locked&&!isGM)throw new Error('Аватар корабля в ростере меняет ведущий.');d.img=String(img).slice(0,500);}
}
export function setDesignLimits(data,designId,limits,{isGM=false}={}){
  if(!isGM)throw new Error('Лимиты кораблей меняет только ведущий.');
  const yard=ensure(data),d=designOf(yard,designId);
  const clean={space:Math.trunc(Number(limits.space)||0),power:Math.trunc(Number(limits.power)||0),hull:Math.trunc(Number(limits.hull)||0),weapons:{}};
  const hull=HULL_BY_ID[d.hullId];
  for(const s of Object.keys(SLOTS)){const v=limits.weapons?.[s];if(v!==undefined&&v!==''&&Number(v)!==(hull.weapons[s]||0))clean.weapons[s]=Math.max(0,Math.trunc(Number(v)||0));}
  d.limits=clean;
}
export function copyDesign(data,designId,author='',{isGM=false}={}){
  const yard=ensure(data),d=designOf(yard,designId);
  // Лимиты ведущего относятся к конкретному проекту: копия игрока начинается с лимитов корпуса.
  const copy={...structuredClone(d),id:uid(),name:`${d.name} (копия)`.slice(0,120),author,createdAt:Date.now(),limits:isGM?structuredClone(d.limits||{}):{}};
  copy.components=copy.components.map(r=>({...r,uid:uid()}));
  yard.designs.push(copy);return copy;
}
export function deleteDesign(data,designId,{isGM=false}={}){
  const yard=ensure(data),d=designOf(yard,designId);
  if(inRoster(yard,designId)&&!isGM)throw new Error('Проект в ростере удаляет ведущий.');
  yard.roster=yard.roster.filter(r=>r.designId!==d.id);
  yard.designs=yard.designs.filter(x=>x.id!==d.id);
}
/** Добавить готовый проект в ростер династии (количество 0, бесплатно). */
export function addToRoster(data,designId){
  const yard=ensure(data),d=designOf(yard,designId);
  const calc=computeDesign(d,yard);
  if(!calc.valid)throw new Error(`Проект не готов: ${calc.errors[0]}`);
  if(inRoster(yard,designId))throw new Error('Проект уже в ростере.');
  const entry={id:uid(),designId,count:0,free:true,log:[]};
  yard.roster.push(entry);return entry;
}
const logEntry=(entry,delta,reason,by,cost=0)=>{entry.log=[{at:new Date().toISOString(),delta,reason:String(reason||'').slice(0,200),by,cost},...(entry.log||[])].slice(0,50);};
/** Изменение количества. Ведущий — любое; игрок — постройка (+, при платном ростере за снабжение) и потери (−). */
export function changeCount(data,entryId,delta,{isGM=false,reason='',by=''}={}){
  const yard=ensure(data),entry=yard.roster.find(r=>r.id===entryId);if(!entry)throw new Error('Запись ростера не найдена.');
  delta=Math.trunc(Number(delta)||0);if(!delta)throw new Error('Укажите изменение количества.');
  if(entry.count+delta<0)throw new Error('Кораблей не может стать меньше нуля.');
  if(delta>0&&!isGM&&data.shipyard?.writeOff?.need>0)throw new Error('Сначала спишите корабли, погибшие в войне Космодесанта (кнопка во флоте).');
  if(delta>0){const hull=HULL_BY_ID[designOf(yard,entry.designId).hullId];
    if(hull?.relation){if(!isGM&&!navyHullOpen(data,hull))throw new Error('Корабли ордена закрыты: нужны отношения с Космодесантом +3 без связей с Хаосом.');
      const have=yard.roster.filter(r=>HULL_BY_ID[designOf(yard,r.designId).hullId]?.id===hull.id).reduce((n,r)=>n+r.count,0);
      if(have+delta>(hull.relation.limit||HUNTER_LIMIT))throw new Error(`«${hull.name}» — не больше ${hull.relation.limit||HUNTER_LIMIT}.`);}}
  let cost=0;
  if(delta>0&&!isGM&&!entry.free){
    const design=designOf(yard,entry.designId);
    cost=computeDesign(design,yard).supplyCost*delta;
    const have=Number(data.resources?.supplyPoints)||0;
    if(cost>have)throw new Error(`Нужно ${cost} очков снабжения, у фракции ${have}.`);
    data.resources={...(data.resources||{}),supplyPoints:Math.round((have-cost)*100)/100};
  }
  entry.count+=delta;
  logEntry(entry,delta,reason||(delta>0?(entry.free||isGM?'Пополнение':'Постройка'):'Потери'),by,cost);
  return {entry,cost};
}
export function setCount(data,entryId,count,{isGM=false,by=''}={}){
  if(!isGM)throw new Error('Точное количество задаёт ведущий.');
  const yard=ensure(data),entry=yard.roster.find(r=>r.id===entryId);if(!entry)throw new Error('Запись ростера не найдена.');
  const n=Math.trunc(Number(count));if(!Number.isFinite(n)||n<0||n>99999)throw new Error('Количество — целое число от 0 до 99999.');
  logEntry(entry,n-entry.count,'Установлено ведущим',by);entry.count=n;
}
export function setFree(data,entryId,free,{isGM=false}={}){
  if(!isGM)throw new Error('Бесплатность ростера меняет только ведущий.');
  const yard=ensure(data),entry=yard.roster.find(r=>r.id===entryId);if(!entry)throw new Error('Запись ростера не найдена.');
  entry.free=!!free;
}
export function setAvailability(data,componentId,on,{isGM=false}={}){
  if(!isGM)throw new Error('Доступность узлов определяет ведущий.');
  if(!COMPONENT_BY_ID[componentId])throw new Error('Узел не найден.');
  const yard=ensure(data);yard.availability={...yard.availability,[componentId]:!!on};
}
export function setShipyardSettings(data,settings,{isGM=false}={}){
  if(!isGM)throw new Error('Цены снабжения задаёт только ведущий.');
  const yard=ensure(data);
  const per=Number(settings.supplyPerShipPoint),base=Number(settings.supplyBase);
  if(!Number.isFinite(per)||per<0||!Number.isFinite(base)||base<0)throw new Error('Цены — неотрицательные числа.');
  yard.settings={supplyPerShipPoint:per,supplyBase:base};
}
/** Поля верфи, которые меняет только ведущий (проверка в preUpdateJournalEntry). */
export function restrictedShipyardChanges(previous,proposed){
  if(!proposed?.shipyard)return [];
  const a=shipyardOf(previous),b=shipyardOf(proposed),out=[];
  if(JSON.stringify(a.availability)!==JSON.stringify(b.availability))out.push('shipyard.availability');
  if(JSON.stringify(a.settings)!==JSON.stringify(b.settings))out.push('shipyard.settings');
  for(const d of b.designs){const old=a.designs.find(x=>x.id===d.id);if(JSON.stringify(old?.limits||{})!==JSON.stringify(d.limits||{}))out.push('shipyard.limits');}
  for(const r of b.roster){if(!a.roster.some(x=>x.id===r.id)&&r.free!==true)out.push('shipyard.free');}
  for(const r of b.roster){const old=a.roster.find(x=>x.id===r.id);if(old&&old.free!==r.free)out.push('shipyard.free');}
  if(JSON.stringify(previous?.shipyard?.fleetSettings||{})!==JSON.stringify(proposed?.shipyard?.fleetSettings||{}))out.push('shipyard.fleetSettings');
  for(const ship of proposed?.shipyard?.ships||[]){
    const old=(previous?.shipyard?.ships||[]).find(x=>x.id===ship.id);if(!old)continue;
    if(old.crewRating!==ship.crewRating||ship.hull>old.hull||old.hulk!==ship.hulk||JSON.stringify(old.components||{})!==JSON.stringify(ship.components||{}))out.push('shipyard.ships');
    for(const k of ['ammo','loaded','wing','consumed'])if(JSON.stringify(old[k]??null)!==JSON.stringify(ship[k]??null))out.push('shipyard.ships');
  }
  // Главный корабль и его восстановление — только ведущий; списание (Космодесант −2) — только вместе с потерей кораблей.
  const P=previous?.shipyard||{},N=proposed?.shipyard||{};
  for(const k of ['mainShipId','mainRestored','mainDownAt'])if(JSON.stringify(P[k]??null)!==JSON.stringify(N[k]??null))out.push('shipyard.mainShip');
  const pn=Number(P.writeOff?.need)||0,nn=Number(N.writeOff?.need)||0;
  if(nn<pn&&((P.ships||[]).length-(N.ships||[]).length)<pn-nn)out.push('shipyard.writeOff');
  if(nn>pn||(!P.writeOffDone&&N.writeOffDone&&!pn))out.push('shipyard.writeOff');
  for(const d of N.designs||[]){const old=(P.designs||[]).find(x=>x.id===d.id);if(!!old?.navyLoan!==!!d.navyLoan||(!old&&d.navyLoan)||!!old?.elite!==!!d.elite||(!old&&d.elite))out.push('shipyard.navy');}
  for(const ship of N.ships||[]){const old=(P.ships||[]).find(x=>x.id===ship.id);if(old&&(!!old.elite!==!!ship.elite||(old.eliteNotes||'')!==(ship.eliteNotes||'')))out.push('shipyard.navy');}
  return [...new Set(out)];
}
