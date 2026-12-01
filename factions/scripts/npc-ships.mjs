// Корабли противников и именные суда «Линейного флота Коронуса» (главы II–III) как готовые профили для ведущего.
// Каждый профиль — корпус с флагом npc и встроенными узлами: характеристики берутся из книги, а не из узлов.
const SRC='Линейный флот Коронуса';
const ALL=['transport','raider','frigate','lightCruiser','cruiser','battlecruiser','grandCruiser'];
const comp=(id,name,category,extra={})=>({id,name,category,hulls:ALL,power:0,space:0,shipPoints:0,essential:false,effects:{},features:[],builtInOnly:true,gmOnly:true,npc:true,source:SRC,...extra});
const feat=(name,text)=>({name,text});

/** Необходимые узлы профилей: обобщённые, чтобы критические попадания было по чему наносить. */
export const NPC_ESSENTIALS=[
  comp('npcDrive','Плазменный двигатель (профиль)','drive',{essential:true}),
  comp('npcOrkDrive','Трофейный двигатель','drive',{essential:true}),
  comp('npcSails','Солнечные паруса','drive',{essential:true,features:[feat('Под солнечными парусами','−1 к скорости в ход к ближайшему светилу, +1 под прямым углом к нему (в звёздной системе; ведущий).')]}),
  comp('npcWarp','Варп-двигатель (профиль)','warp',{essential:true}),
  comp('npcWebway','Варп-компас','warp',{essential:true,features:[feat('Паутина','Эльдары странствуют Паутиной, минуя Варп.')]}),
  comp('npcGellar','Поле Геллера (профиль)','gellar',{essential:true}),
  comp('npcShield','Пустотные щиты (профиль)','shields',{essential:true}),
  comp('npcHolofield','Голополе','shields',{essential:true,holofield:true,features:[feat('Голографическая маскировка','Атаки по кораблю −40 (макробатареи −20), длительные действия обнаружения против него −30.')]}),
  comp('npcBridge','Мостик (профиль)','bridge',{essential:true}),
  comp('npcLife','Система жизнеобеспечения (профиль)','life',{essential:true}),
  comp('npcQuarters','Жилые отсеки (профиль)','quarters',{essential:true}),
  comp('npcAugur','Комплекс авгуров (профиль)','augur',{essential:true,external:true}),
];
const IMP=['npcDrive','npcWarp','npcGellar','npcShield','npcBridge','npcLife','npcQuarters','npcAugur'];
const ORK=['npcOrkDrive','npcWarp','npcGellar','npcShield','npcBridge','npcLife','npcQuarters','npcAugur'];
const ELDAR=['npcSails','npcWebway','npcGellar','npcHolofield','npcBridge','npcLife','npcQuarters','npcAugur'];

// Орудия профилей: kind, сила (или бросок силы), урон, КУ, дальность, позиция.
const W=(name,kind,slot,strength,damage,crit,range,extra={})=>({name,kind,slot,strength,damage,crit,range,...extra});
const roll=(f,max)=>({strengthRoll:f,strength:max});
const TORP=(name,slot,strength,extra={})=>W(name,'torpedo',slot,strength,'',null,0,{mounts:['prow','keel'],ammo:20,...extra});
const BAY=(name,slot,craft,extra={})=>W(name,'bay',slot,2,'',null,0,{craft,...extra});
const ORK_TRAITS=[feat('Орки','+10 ко всем тестам Командования (в том числе абордаж и «Ударил-отступил»); потери экипажа на 1 меньше; +10 к Пилотированию для разгона; +1к5 к скорости, если корабль не поворачивает; −10 к тихому ходу.'),
  feat('Загашник','Трюмы завалены хламом: если корабль захвачен, ведущий решает, что там нашлось.'),feat('Бронированный нос','Бонусы исполинской рожи уже включены в профиль.')];
const ELDAR_TRAITS=[feat('Искусные звёздные странники','Эльдары перебрасывают тесты Пилотирования при манёврах; поворот на 90° независимо от размера.'),
  feat('Ограниченный экипаж','Все потери численности экипажа +1.'),feat('Преданный экипаж','Все потери боевого духа −1 (минимум 1).'),
  feat('Превосходная манёвренность','Корабль может прервать манёвр, чтобы выстрелить, и затем закончить его (ведущий двигает вручную).')];
const ELDAR_WEAPON_TRAITS=[feat('Превосходная точность','Звёздные пушки: +10 к Дальнему бою.'),feat('Пульсар','Пульсарный лэнс после попадания бросает ещё раз — до трёх попаданий.'),
  feat('Защитные голополя','Эльдарские торпеды и бомбардировщики игнорируют турели; торпеды — с системой самонаведения.')];
const starcannon=(slot,s=4)=>W('Звёздные пушки','macro',slot,s,'1d10+2',4,4,{accuracy:10});
const pulsar=(slot,range=3)=>W('Пульсарный лэнс','lance',slot,1,'1d10+3',3,range,{pulsar:true});
const eldarTorp=(slot,s=4)=>TORP('Эльдарские торпедные аппараты','keel',s,{slot,torpRange:40,guidance:'seeking',noTurrets:true});

/** Профили. class — класс корпуса; armour/prowArmour/aftArmour — по книге; weapons — со слотами. */
const P=[
  // --- глава II: именные корабли Имперского Флота ---
  {id:'npcGryphon',name:'«Грифон» (линейный крейсер типа «Марс»)',faction:'Имперский Флот',class:'battlecruiser',speed:5,manoeuvrability:15,detection:10,shields:2,armour:20,prowArmour:24,hull:70,morale:100,crewRating:50,turrets:2,
    weaponSlots:{dorsal:1,prow:1,port:2,starboard:2},essentials:IMP,effects:{gunnery:5,command:10},
    weapons:[BAY('Взлётные палубы юпитерского образца','port','starhawk'),BAY('Взлётные палубы юпитерского образца','starboard','fury'),
      W('Бортовые плазменные батареи «Гекуторов»','macro','port',5,'1d10+2',4,9,{vaporise:true}),W('Бортовые плазменные батареи «Гекуторов»','macro','starboard',5,'1d10+2',4,9,{vaporise:true}),
      W('Марсианское нова-орудие','nova','prow',1,'2d5+4',null,40,{minRange:6,ammo:20,every:2}),W('Лэнс-батарея «Божьих кар»','lance','dorsal',2,'1d10+2',3,12,{dispersion:20})],
    traits:[feat('Командный корабль','Флагман: Командование +10, Пилотирование и Навигация +5, Дальний бой +5. Может отступить, если прочность 10 или меньше.')]},
  {id:'npcSirius',name:'«Сириус» (крейсер типа «Лунный»)',faction:'Имперский Флот',class:'cruiser',speed:5,manoeuvrability:10,detection:10,shields:2,armour:20,prowArmour:24,hull:70,morale:100,crewRating:60,turrets:2,
    weaponSlots:{prow:1,port:2,starboard:2},essentials:IMP,effects:{gunnery:10},moraleLoss:-4,
    weapons:[W('Марсианские бортовые батареи','macro','port',6,'1d10+3',5,6),W('Марсианские бортовые батареи','macro','starboard',6,'1d10+3',5,6),
      W('Лэнс-батареи «Кузница Титана»','lance','port',2,'1d10+4',3,6),W('Лэнс-батареи «Кузница Титана»','lance','starboard',2,'1d10+4',3,6),TORP('Носовые торпедные аппараты марсианской модели','prow',6,{ammo:24})],
    traits:[feat('Бесстрашный экипаж','Все потери боевого духа −4 (минимум 1).'),feat('Ветераны','Навигация и Пилотирование +5, Дальний бой +10.')]},
  {id:'npcGethsemane',name:'«Гефсимания» (крейсер типа «Готический»)',faction:'Имперский Флот',class:'cruiser',speed:5,manoeuvrability:10,detection:10,shields:2,armour:20,prowArmour:24,hull:70,morale:100,crewRating:30,turrets:2,
    weaponSlots:{prow:1,port:2,starboard:2},essentials:IMP,effects:{gunnery:10},
    weapons:[W('Лэнс-батарея «Кузница Титана»','lance','port',2,'1d10+4',3,6),W('Лэнс-батарея «Кузница Титана»','lance','port',2,'1d10+4',3,6),
      W('Лэнс-батарея «Кузница Титана»','lance','starboard',2,'1d10+4',3,6),W('Лэнс-батарея «Кузница Титана»','lance','starboard',2,'1d10+4',3,6),
      TORP('Носовые марсианские торпедные аппараты','prow',6,{torpDamage:[2,10,11]})],
    traits:[feat('Зелёный экипаж','Экипаж неопытен; системы наведения компенсируют это: Пилотирование и Навигация +5, Дальний бой +10.')]},
  {id:'npcCobraDruz',name:'«Кобра» из эскадры «Гнев святого Друза»',faction:'Имперский Флот',class:'raider',speed:10,manoeuvrability:35,detection:20,shields:1,armour:15,hull:30,morale:99,crewRating:40,turrets:1,
    weaponSlots:{dorsal:1,prow:1},essentials:IMP,
    weapons:[W('Надпалубные марсианские макроорудия','macro','dorsal',3,'1d10+2',5,6),TORP('Носовые торпедные аппараты «Грифонна»','prow',4,{torpDamage:[2,10,11]})],
    traits:[feat('Эскадра','Эсминцы действуют эскадрой «ударил-отступил».')]},
  {id:'npcSwordTriumph',name:'«Меч» из эскадры «Триумф»',faction:'Имперский Флот',class:'frigate',speed:8,manoeuvrability:20,detection:15,shields:1,armour:18,prowArmour:20,hull:35,morale:99,crewRating:40,turrets:2,
    weaponSlots:{dorsal:2},essentials:IMP,effects:{gunnery:5,command:5},
    weapons:[W('Лазерная батарея «Солнечный ожог Mk 2»','macro','dorsal',4,'1d10+2',4,6),W('Лазерная батарея «Солнечный ожог Mk 2»','macro','dorsal',4,'1d10+2',4,6)],
    traits:[feat('Дальние патрули','До года в пустоте без потерь; длительный ремонт +1 прочности; Командование и Дальний бой +5.')]},
  // --- глава III: орки ---
  {id:'npcOrkKroozer',name:'Орочий космолёт («Смертоносный космолёт»)',faction:'Орки',class:'cruiser',speed:5,manoeuvrability:0,detection:10,shields:1,armour:19,prowArmour:23,aftArmour:16,hull:90,morale:100,crewRating:40,turrets:1,
    weaponSlots:{prow:2,port:2,starboard:2},essentials:ORK,effects:{command:10},crewLoss:-1,straightBonus:'1d5',
    weapons:[W('Носовые бомбарды','macro','prow',7,'1d10+3',5,9,roll('1d5+2',7)),W('Носовые картечницы','macro','prow',6,'2d10',4,3),
      W('Пушечная батарея','macro','port',6,'1d10+4',6,5,roll('1d5+1',6)),W('Картечницы','macro','port',4,'2d10',4,3),
      W('Пушечная батарея','macro','starboard',6,'1d10+4',6,5,roll('1d5+1',6)),W('Картечницы','macro','starboard',4,'2d10',4,3)],
    traits:[...ORK_TRAITS,feat('Варианты','«Ужасный корабль»: вместо бортовых картечниц — взлётные отсеки (сила 2: истребомберы и абордажные катера); носовые варианты — Б-з-з-пушки (лэнс 2, 1к10+4, КУ 3, дальн. 6) или торпедомёты (1к5+2).')]},
  {id:'npcOrkSavage',name:'Орочий ударный корабль — канонерка «Дикарь»',faction:'Орки',class:'frigate',speed:5,manoeuvrability:15,detection:10,shields:1,armour:16,prowArmour:22,aftArmour:16,hull:40,morale:100,crewRating:30,turrets:1,
    weaponSlots:{dorsal:1,prow:2},essentials:ORK,effects:{command:10},crewLoss:-1,straightBonus:'1d5',turnLimit:45,
    weapons:[W('Надпалубные трофейные макроорудия','macro','dorsal',3,'1d10+1',5,5),W('Носовые картечницы (занимают оба носовых места)','macro','prow',4,'2d10',4,3,{slots:2})],
    traits:[...ORK_TRAITS,feat('Медленный разворот','Поворачивает только на 45°.')]},
  {id:'npcOrkRavager',name:'Орочий ударный корабль — «Разоритель»',faction:'Орки',class:'frigate',speed:5,manoeuvrability:15,detection:10,shields:1,armour:16,prowArmour:22,aftArmour:16,hull:40,morale:100,crewRating:30,turrets:1,
    weaponSlots:{dorsal:1,prow:2},essentials:ORK,effects:{command:10},crewLoss:-1,straightBonus:'1d5',turnLimit:45,
    weapons:[W('Надпалубные трофейные макроорудия','macro','dorsal',3,'1d10+1',5,5),W('Носовые пушки','macro','prow',5,'1d10+3',6,5,roll('1d5',5)),
      TORP('Торпедомёты (трофейные торпеды)','prow',5,{strengthRoll:'1d5',torpRange:35})],
    traits:[...ORK_TRAITS,feat('Медленный разворот','Поворачивает только на 45°.')]},
  {id:'npcOrkBrute',name:'Таранный корабль «Зверь»',faction:'Орки',class:'raider',speed:8,manoeuvrability:20,detection:10,shields:1,armour:15,prowArmour:23,aftArmour:15,hull:30,morale:100,crewRating:30,turrets:1,
    weaponSlots:{dorsal:1},essentials:ORK,effects:{command:10},crewLoss:-1,straightBonus:'1d5',ramTest:20,
    weapons:[W('Надпалубные трофейные пушки','macro','dorsal',4,'1d10+3',5,5)],
    traits:[...ORK_TRAITS,feat('Бронированный таранный клюв','+20 к тестам тарана.')]},
  {id:'npcOrkRoid',name:'Орочий «метеор»',faction:'Орки',class:'cruiser',speed:3,manoeuvrability:-20,detection:0,shields:1,armour:20,hull:90,morale:100,crewRating:30,turrets:1,
    weaponSlots:{keel:3},essentials:ORK,effects:{command:10},crewLoss:-1,noSpeedChange:true,ramDie:'1d10',
    weapons:[W('Килевая батарея пушек','macro','keel',7,'1d10+2',6,6,roll('1d5+2',7)),W('Килевая батарея пушек','macro','keel',7,'1d10+2',6,6,roll('1d5+2',7)),
      TORP('Торпедомёты (трофейные торпеды)','keel',5,{strengthRoll:'1d5',torpRange:35})],
    traits:[...ORK_TRAITS,feat('Переделанный астероид','Одно действие манёвра: прямо на своей скорости; не меняет скорость; таран 1к10; критические попадания наносят 1к5 урона прочности на 6+ по 1к10. Вариант: картечницы вместо торпедомётов.')]},
  {id:'npcOrkHammer',name:'Орочий линейный космолёт «Молот»',faction:'Орки',class:'battlecruiser',speed:5,manoeuvrability:2,detection:10,shields:2,armour:20,prowArmour:24,aftArmour:20,hull:95,morale:100,crewRating:40,turrets:2,
    weaponSlots:{dorsal:1,prow:2,port:2,starboard:2},essentials:ORK,effects:{command:10},crewLoss:-1,straightBonus:'1d5',
    weapons:[BAY('Надпалубные взлётные отсеки','dorsal','fightaBomba'),W('Носовая батарея бомбард','macro','prow',9,'1d10+3',5,9,roll('1d5+4',9)),
      W('Смертоносно хитрое устройство Гарзога (суперпушка)','macro','prow',5,'1d10+6',2,4,{link:'garzog'}),
      TORP('Смертоносно хитрое устройство Гарзога (торпедомёт)','prow',7,{strengthRoll:'1d5+2',torpRange:35,noSlot:true,link:'garzog'}),
      W('Пушечная батарея','macro','port',6,'1d10+4',6,5,roll('1d5+1',6)),W('Картечницы','macro','port',4,'2d10',4,3),
      W('Пушечная батарея','macro','starboard',6,'1d10+4',6,5,roll('1d5+1',6)),W('Картечницы','macro','starboard',4,'2d10',4,3)],
    traits:[...ORK_TRAITS,feat('Устройство Гарзога','Стреляет как суперпушка или как торпедомёт, но не обоими профилями в один ход.')]},
  // --- глава III: эльдары ---
  {id:'npcHellebore',name:'Фрегат типа «Чемерица»',faction:'Эльдары',class:'frigate',speed:14,manoeuvrability:42,detection:25,shields:0,armour:14,hull:25,morale:100,crewRating:50,turrets:1,
    weaponSlots:{prow:2,keel:1},essentials:ELDAR,eldar:true,crewLoss:1,moraleLoss:-1,turnLimit:90,
    weapons:[pulsar('prow'),starcannon('prow',3),eldarTorp('keel',2)],traits:[...ELDAR_TRAITS,...ELDAR_WEAPON_TRAITS]},
  {id:'npcHemlock',name:'Эсминец типа «Болиголов»',faction:'Эльдары',class:'frigate',speed:15,manoeuvrability:40,detection:20,shields:0,armour:12,hull:18,morale:100,crewRating:40,turrets:0,
    weaponSlots:{prow:1},essentials:ELDAR,eldar:true,crewLoss:1,moraleLoss:-1,turnLimit:90,
    weapons:[pulsar('prow')],traits:[...ELDAR_TRAITS,feat('Минимальный экипаж','Автоматически проваливает состязательные тесты абордажа с 1к5+1 ступенями провала.')]},
  {id:'npcBelladonna',name:'Эсминец типа «Белладонна»',faction:'Эльдары',class:'frigate',speed:14,manoeuvrability:45,detection:24,shields:0,armour:14,hull:20,morale:100,crewRating:40,turrets:1,
    weaponSlots:{prow:1,keel:1},essentials:ELDAR,eldar:true,crewLoss:1,moraleLoss:-1,turnLimit:90,
    weapons:[starcannon('prow',3),eldarTorp('keel',4)],traits:[...ELDAR_TRAITS,...ELDAR_WEAPON_TRAITS]},
  {id:'npcAurora',name:'Лёгкий крейсер типа «Аврора»',faction:'Эльдары',class:'lightCruiser',speed:14,manoeuvrability:43,detection:20,shields:0,armour:15,hull:48,morale:100,crewRating:40,turrets:1,
    weaponSlots:{prow:2,keel:1},essentials:ELDAR,eldar:true,crewLoss:1,moraleLoss:-1,turnLimit:90,
    weapons:[pulsar('prow'),pulsar('prow'),eldarTorp('keel',4)],traits:[...ELDAR_TRAITS,...ELDAR_WEAPON_TRAITS,feat('Склад трофеев','Добыча прошлых жертв.')]},
  {id:'npcEclipse',name:'Крейсер «Затмение»',faction:'Эльдары',class:'cruiser',speed:9,manoeuvrability:22,detection:25,shields:0,armour:15,hull:60,morale:100,crewRating:50,turrets:1,
    weaponSlots:{prow:2,keel:2},essentials:ELDAR,eldar:true,crewLoss:1,moraleLoss:-1,turnLimit:90,
    weapons:[pulsar('prow'),pulsar('prow'),BAY('Килевая взлётная палуба','keel','darkstar',{mounts:['keel']}),BAY('Килевая взлётная палуба','keel','eagle',{mounts:['keel']})],
    traits:[...ELDAR_TRAITS,...ELDAR_WEAPON_TRAITS]},
  {id:'npcShadow',name:'Крейсер «Тень»',faction:'Эльдары',class:'cruiser',speed:9,manoeuvrability:26,detection:20,shields:0,armour:15,hull:60,morale:100,crewRating:50,turrets:1,
    weaponSlots:{prow:3,keel:1},essentials:ELDAR,eldar:true,crewLoss:1,moraleLoss:-1,turnLimit:90,
    weapons:[starcannon('prow'),starcannon('prow'),starcannon('prow'),eldarTorp('keel',4)],traits:[...ELDAR_TRAITS,...ELDAR_WEAPON_TRAITS]},
  {id:'npcShadowhunter',name:'Судно сопровождения «Теневой охотник»',faction:'Эльдары',class:'raider',speed:15,manoeuvrability:50,detection:20,shields:0,armour:14,hull:15,morale:100,crewRating:40,turrets:0,
    weaponSlots:{prow:1},essentials:ELDAR,eldar:true,crewLoss:1,moraleLoss:-1,turnLimit:90,
    weapons:[starcannon('prow')],traits:[...ELDAR_TRAITS,feat('Ограниченные ресурсы','Не может начинать абордаж и «Ударил-отступил».'),feat('Маленький и юркий','Сбивает торпеды и авиацию без штрафов; +10 к Командованию в абордаже. Вариант: фантомный лэнс (лэнс 1, 1к10+3, КУ 3, дальн. 6).')]},
  {id:'npcGhostShip',name:'Призрачный корабль',faction:'Эльдары',class:'cruiser',speed:8,manoeuvrability:24,detection:20,shields:0,armour:18,hull:55,morale:100,crewRating:50,turrets:1,
    weaponSlots:{prow:2,keel:1},essentials:ELDAR,eldar:true,crewLoss:1,moraleLoss:-1,turnLimit:90,
    weapons:[starcannon('prow'),pulsar('prow'),eldarTorp('keel',4)],traits:[...ELDAR_TRAITS,...ELDAR_WEAPON_TRAITS,feat('Путь Воина','При абордаже враг дополнительно теряет 1к5+2 экипажа и духа. Вариант: килевая взлётная палуба вместо торпед.')]},
  {id:'npcVoidDragon',name:'Пустотный дракон',faction:'Эльдары',class:'cruiser',speed:8,manoeuvrability:20,detection:18,shields:0,armour:18,hull:60,morale:100,crewRating:50,turrets:1,
    weaponSlots:{prow:3,keel:2},essentials:ELDAR,eldar:true,crewLoss:1,moraleLoss:-1,turnLimit:90,
    weapons:[pulsar('prow',6),pulsar('prow',6),starcannon('prow'),BAY('Килевая взлётная палуба','keel','darkstar',{mounts:['keel']}),BAY('Килевая взлётная палуба','keel','eagle',{mounts:['keel']})],
    traits:[...ELDAR_TRAITS,...ELDAR_WEAPON_TRAITS,feat('Расширенные склады','До двух лет в пустоте без потерь.'),feat('Путь Воина','При абордаже враг дополнительно теряет 1к5+2 экипажа и духа.'),feat('Ночной дракон','Вариант: один пульсар, две звёздные пушки; психические авгуры +10 к обнаружению.')]},
  {id:'npcWhisper',name:'«Шёпот Анариса» (эльдарский крейсер)',faction:'Эльдары',class:'cruiser',speed:5,manoeuvrability:17,detection:20,shields:0,armour:25,hull:75,morale:100,crewRating:50,turrets:2,
    weaponSlots:{prow:4,keel:2},essentials:ELDAR,eldar:true,crewLoss:1,moraleLoss:-1,turnLimit:90,
    weapons:[starcannon('prow'),starcannon('prow'),pulsar('prow'),pulsar('prow'),W('Килевая ракетная батарея','macro','keel',5,'1d10+1',4,6),W('Килевая ракетная батарея','macro','keel',5,'1d10+1',4,6)],
    traits:[...ELDAR_TRAITS,...ELDAR_WEAPON_TRAITS,feat('Мёртвый корабль','В книге численность экипажа и боевой дух 0: ведущий решает, кто им управляет. Вариант: килевые торпеды и взлётные палубы.')]},
  // --- глава III: ксеносы ---
  {id:'npcXebec',name:'Ксебек стриксидов',faction:'Ксеносы',class:'lightCruiser',speed:3,manoeuvrability:-10,detection:50,shields:3,armour:15,hull:55,morale:95,crewRating:40,turrets:2,
    weaponSlots:{dorsal:1,keel:1,port:1,starboard:1},essentials:IMP,
    weapons:[W('Макроорудия призрачного света','macro','port',6,'1d10+2',6,5),W('Макроорудия призрачного света','macro','starboard',6,'1d10+2',6,5),
      W('Макроорудия призрачного света','macro','dorsal',4,'1d10+2',6,5),W('Макроорудия призрачного света','macro','keel',4,'1d10+2',6,5)],
    traits:[feat('Торговое судно ксеносов','Казармы для громил и рабов, многочисленные трюмы; фазовое поле и излучатель призрачного поля.')]},
  // --- Космодесант: заготовки (в книгах Rogue Trader профилей нет; ведущий уточняет) ---
  {id:'npcBattleBarge',name:'Боевая баржа ордена',faction:'Космодесант',class:'grandCruiser',speed:5,manoeuvrability:10,detection:20,shields:3,armour:24,prowArmour:26,hull:100,morale:100,crewRating:60,turrets:4,
    weaponSlots:{prow:1,dorsal:1,port:3,starboard:3},essentials:IMP,effects:{gunnery:10,command:10},moraleLoss:-4,
    weapons:[W('Бомбардировочная пушка','macro','dorsal',3,'2d10+2',4,6,{}),TORP('Носовые торпедные аппараты','prow',6,{ammo:24}),
      W('Бортовые макробатареи','macro','port',6,'1d10+3',4,6),W('Бортовые макробатареи','macro','starboard',6,'1d10+3',4,6),
      W('Лэнс-батарея','lance','port',2,'1d10+4',3,8),W('Лэнс-батарея','lance','starboard',2,'1d10+4',3,8),
      BAY('Абордажные капсулы и «Громовые ястребы»','port','shark'),BAY('Абордажные капсулы и «Громовые ястребы»','starboard','shark')],
    traits:[feat('Корабль ордена','Заготовка: в книгах Rogue Trader профиля нет — характеристики уточняет ведущий.'),feat('Боевые братья','Абордаж и отражение абордажа +20; потери боевого духа −4 (минимум 1).')]},
  // --- Механикус: заготовка (ведущий уточняет) ---
  {id:'npcMechCruiser',name:'Крейсер Механикус «Эксплоратор»',faction:'Механикус',class:'cruiser',speed:5,manoeuvrability:10,detection:25,shields:2,armour:20,prowArmour:22,hull:75,morale:100,crewRating:50,turrets:3,
    weaponSlots:{prow:1,dorsal:1,port:2,starboard:2},essentials:IMP,effects:{detection:10},
    weapons:[W('Носовая лэнс-установка','lance','prow',2,'1d10+4',3,7),W('Дорсальные макроорудия','macro','dorsal',4,'1d10+2',4,6),
      W('Бортовые макробатареи','macro','port',5,'1d10+2',4,5),W('Бортовые макробатареи','macro','starboard',5,'1d10+2',4,5),
      W('Бортовые лэнсы','lance','port',1,'1d10+4',3,6),W('Бортовые лэнсы','lance','starboard',1,'1d10+4',3,6)],
    traits:[feat('Корабль Марса','Заготовка: в книгах Rogue Trader профиля нет — характеристики уточняет ведущий. Несёт карательную экспедицию скитариев.')]},
  {id:'npcHunter',name:'Эсминец типа «Охотник»',faction:'Космодесант',class:'raider',speed:10,manoeuvrability:25,detection:15,shields:1,armour:18,hull:32,morale:100,crewRating:50,turrets:1,
    weaponSlots:{prow:1,dorsal:1},essentials:IMP,effects:{gunnery:5},
    weapons:[TORP('Носовые торпедные аппараты','prow',2,{ammo:8}),W('Макробатарея','macro','dorsal',3,'1d10+2',4,5)],
    traits:[feat('Корабль ордена','Заготовка: в книгах Rogue Trader профиля нет — характеристики уточняет ведущий.')],
    relation:{faction:'astartes',level:3,limit:3}},
];
export const NPC_PROFILES=P;
/** Корпуса-профили и встроенные орудийные узлы. */
export const NPC_WEAPON_COMPONENTS=[];
export const NPC_HULLS=P.map(p=>{
  const builtIn=[...p.essentials];
  p.weapons.forEach((w,i)=>{
    const id=`${p.id}_w${i}`;
    const weapon={kind:w.kind,strength:w.strength,damage:w.damage,crit:w.crit,range:w.range,mounts:w.mounts||null};
    for(const k of ['strengthRoll','accuracy','pulsar','dispersion','vaporise','minRange','ammo','every','torpRange','torpDamage','guidance','noTurrets','noSlot','link','craft'])if(w[k]!==undefined)weapon[k]=w[k];
    if(w.kind==='nova'){weapon.mounts=['prow'];weapon.ammo??=20;}
    NPC_WEAPON_COMPONENTS.push(comp(id,w.name,w.kind==='torpedo'?'torpedo':w.kind==='bay'?'bay':w.kind==='nova'?'nova':w.kind,{weapon,npcSlots:w.slots||1}));
    builtIn.push(w.noSlot?id:{id,slot:w.slot});
  });
  return {id:p.id,name:p.name,class:p.class,npc:true,gmOnly:true,faction:p.faction,speed:p.speed,manoeuvrability:p.manoeuvrability,detection:p.detection,hull:p.hull,armour:p.armour,turrets:p.turrets,
    space:0,shipPoints:Math.round(p.hull/2+p.weapons.length*3),weapons:p.weaponSlots,crew:'по профилю',source:SRC,builtIn,
    shields:p.shields,morale:p.morale,crewRating:p.crewRating,prowArmour:p.prowArmour,aftArmour:p.aftArmour,effects:p.effects,
    npcRules:{crewLoss:p.crewLoss||0,moraleLoss:p.moraleLoss||0,straightBonus:p.straightBonus||null,turnLimit:p.turnLimit||null,ramTest:p.ramTest||0,ramDie:p.ramDie||null,noSpeedChange:!!p.noSpeedChange,eldar:!!p.eldar},
    traits:[{name:'Профиль противника',text:`${p.faction}. Характеристики по «Линейному флоту Коронуса»; узлы не меняются, рейтинг экипажа ${p.crewRating}.`},...(p.traits||[])],
    description:`Готовый профиль из «Линейного флота Коронуса» (${p.faction}).`,...(p.relation?{relation:p.relation}:{})};
});
