import {applyRounds,roundsAttackBonus} from './round-effects.mjs';
// Rogue Trader RU 1.03.01, table 6-13, pp.134-136.
const STORM_UPGRADES=[
  {id:'stormEmergencyValves',name:'Аварийные клапаны',weight:0.5,kind:'ranged',description:'При перегреве и удержании оружия: 1к10; на 4+ стрелок не получает урон и оружие не остывает раунд, на 1–3 перегрев попадает в торс с обычной ББ. Требует Перегревающееся. «Сквозь шторм», табл. 3-6; результат применяет ведущий.'},
  {id:'stormToxinSprayer',name:'Распылитель токсинов',weight:0.75,kind:'melee',families:['chain','primitive'],description:'Свободным действием на один раунд даёт Отравленное; запас — 10 применений. Цепное или примитивное холодное оружие. «Сквозь шторм», табл. 3-6; расход отмечайте вручную.'},
  {id:'stormExterminator',name:'Экстерминатор',weight:1,kind:'ranged',classes:['Пистолет','Основное'],description:'Однозарядный ручной огнемёт (10 м, 1/−/−, 1к10+4 Э, ББ 2, Огненное) на пистолете или лёгком оружии. Выстрел — частичное действие; не перезаряжается, нельзя стрелять из обоих в один раунд. «Сквозь шторм», табл. 3-6; отдельный выстрел ведёт игрок.'}
];
// «Вера и монета», таблица 3-6.
const FAITH_UPGRADES=[
  {id:'faithAdamantineGuard',name:'Адамантиевая гарда',weight:1,kind:'melee',description:'+1 ступень успеха при успешном Ближнем бою на талант «Разоружение»; +2 очка брони держащей руке (не автоматизировано). «Вера и монета», табл. 3-6.'},
  {id:'faithBlessedEdge',name:'Благословенный край',weight:0,kind:'melee',description:'Холодное оружие получает свойство Освящённое. «Вера и монета», табл. 3-6.'},
  {id:'faithConsecratedPromethium',name:'Освящённый прометий',weight:1,kind:'ranged',families:['flame'],description:'Канистра для огнемёта: на 1к5 раундов оружие получает Освящённое и Очищающий огонь (включает ведущий). «Вера и монета», табл. 3-6.'},
  {id:'faithDischargePack',name:'Электроразрядный блок',weight:1,kind:'melee',description:'Свободным действием на 1к5 раундов даёт Шоковое; затем блок нужно заменить или зарядить (включает ведущий). «Вера и монета», табл. 3-6.'},
  {id:'faithPsyoculum',name:'Псиоккулюм',weight:1.5,kind:'ranged',description:'+10 к Дальнему бою против псайкеров и демонов; против них нет штрафов темноты, тумана, полумрака, теней и дыма (не автоматизировано). «Вера и монета», табл. 3-6.'},
];
const ORK_UPGRADES=[
  {id:'orkBigMagazine',name:'Большая обойма',weight:'half-add',kind:'ranged',description:'Размер магазина удваивается; вес оружия ×1,5. «Сквозь шторм», табл. 3-19.'},
  {id:'orkBigBarrel',name:'Большой ствол',weight:2.5,kind:'ranged',description:'Дальность поражения +10 м. «Сквозь шторм», табл. 3-19.'},
  {id:'orkSparkyBits',name:'Искрящиеся штуки',weight:2,kind:'melee',description:'Холодное оружие получает Шоковое. «Сквозь шторм», табл. 3-19.'},
  {id:'orkCombiShoota',name:'Комбистреляла',weight:0,kind:'ranged',description:'Вес увеличивается на вес второго оружия. Два одинаковых оружия дают Спаренное; разных — комбинированное оружие. «Сквозь шторм», табл. 3-19. Второе оружие и его профиль задаёт ведущий.'},
  {id:'orkRedLight',name:'Красная лампочка',weight:1,kind:'ranged',description:'Работает как лазерный целеуказатель: +10 к одиночной стрельбе. «Сквозь шторм», табл. 3-19.'},
  {id:'orkSpikes',name:'Острые штуки',weight:4,description:'Холодному оружию +1 урона; стрелковое в ближнем бою считается примитивным несбалансированным мечом (1к10 Р, ББ 0). «Сквозь шторм», табл. 3-19.'},
  {id:'orkMoreShootiness',name:'Стрелючесть',weight:3,kind:'ranged',classes:['Пистолет','Тяжёлое'],description:'Ручному или тяжёлому стрелковому оружию +1 урона и +1 ББ. «Сквозь шторм», табл. 3-19.'},
  {id:'orkLoudener',name:'Угромчитель',weight:2,kind:'ranged',description:'Огонь на подавление: дополнительный штраф −10 к тестам подавления огнём. «Сквозь шторм», табл. 3-19; проверку ведёт ГМ.'},
  {id:'orkCustomWork',name:'Штучная работа',weight:0,kind:'ranged',description:'Оружие получает свойство Подогнанное. «Сквозь шторм», табл. 3-19.'}
];
export const WEAPON_UPGRADES=Object.freeze([
  {id:'silencer',name:'Глушитель',weight:0.5,description:'Услышать выстрел: −20 к Бдительности и половина обычной дальности слышимости.',classes:['Пистолет','Основное']},
  {id:'suspensor',name:'Гравиподвес',weight:'half',description:'Вес оружия вдвое меньше; тяжёлое оружие считается установленным на опору.',classes:['Тяжёлое']},
  {id:'wristMount',name:'Запястное крепление',weight:'third',description:'Пистолет не занимает руку; дальность уменьшается на 30%.',classes:['Пистолет'],families:['laser','primitive','bolt','stub','melta']},
  {id:'compact',name:'Компактная версия',weight:'half',description:'Половина веса, дальности и магазина; урон −1; скрытое оружие обнаруживается с −20.',classes:['Пистолет','Основное'],families:['laser','bolt','plasma','flame','stub']},
  {id:'laserSight',name:'Лазерный целеуказатель',weight:0.5,description:'+10 к одиночной стрельбе.',sight:true,classes:['Пистолет','Основное'],families:['laser','bolt','plasma','primitive','stub']},
  {id:'mono',name:'Монозаточка',weight:0,description:'Примитивное холодное оружие теряет свойство «Примитивное» и получает +2 ББ. На силовом оружии эффект действует лишь при выключенном или повреждённом поле.',kind:'melee',families:['primitive','power']},
  {id:'omniSight',name:'Омниприцел',weight:2,description:'Эффекты лазерного целеуказателя, прицела хищника и оптического прицела.',sight:true,classes:['Основное'],families:['laser','bolt','plasma','primitive','stub']},
  {id:'opticalSight',name:'Оптический прицел',weight:1,description:'После полного прицеливания нет штрафа дальней и сверхдальней дистанции.',sight:true,classes:['Основное'],families:['laser','bolt','plasma','primitive','stub']},
  {id:'ammoSelector',name:'Переключатель вида боеприпасов',weight:1,description:'До трёх магазинов; тип боеприпасов выбирается в начале хода.',classes:['Пистолет','Основное'],families:['bolt','stub']},
  {id:'motionPredictor',name:'Предсказатель движения',weight:0.5,description:'+10 к Дальнему бою при короткой или длинной очереди.',kind:'ranged'},
  {id:'predatorSight',name:'Прицел хищника',weight:0.5,description:'Нет штрафа темноты; +20 к зрительному Восприятию в темноте.',sight:true,classes:['Основное'],families:['laser','bolt','plasma','primitive','stub']},
  {id:'voxControl',name:'Система вокс-управления',weight:0.5,description:'Голосовое управление спуском и сменой режима; переключатель боеприпасов тоже реагирует на голос.',kind:'ranged'},
  {id:'photoSight',name:'Фотоприцел',weight:0.5,description:'Нет штрафа от темноты при стрельбе.',sight:true,classes:['Основное'],families:['laser','bolt','plasma','primitive','stub']},
  {id:'bayonet',name:'Штык',weight:2,description:'В ближнем бою считается копьём: 1к10+БС режущего урона, ББ 0, Примитивное.',classes:['Основное'],kind:'ranged'}
  ,...[
    ['blackRangefinder','Дальномер',1.5,'После полного прицеливания нет штрафа за дальнюю или сверхдальнюю дистанцию; выстрел возможен до пятикратной дальности оружия.'],
    ['blackMaglev','Магнитно-левитационный ускоритель',2,'Улучшение ствола. Особый эффект по «Чёрным рынкам», стр. 52–54.'],
    ['blackQuietDischarger','Малошумный разрядник',0.5,'Лазерные выстрелы труднее услышать (−20 Бдительности, половина дистанции слышимости), урон −1.'],
    ['blackMicroWeapon','Микрооружие',0,'Вес и дальность −75%, урон −2, обнаружение скрытого оружия −30; доступность патронов снижается на две ступени.'],
    ['blackMonoSight','Моноприцел',1,'Аугметический монокль, подключённый к оружию; применение по описанию книги.'],
    ['blackFireSpearTip','Наконечник огненного копья',0.5,'Улучшение огненного копья; действие по описанию книги.'],
    ['blackNomenVox','Номен-авгур (Вокс-датчик)',0,'Оружие распознаёт владельца по голосу.'],
    ['blackNomenGene','Номен-авгур (Ген-замок)',0,'Оружие распознаёт владельца по генетическому образцу.'],
    ['blackNomenFingerprint','Номен-авгур (Отпечатки пальцев)',0,'Оружие распознаёт отпечатки владельца.'],
    ['blackNomenArcane','Номен-авгур (Арканный)',0,'Арканное распознавание владельца.'],
    ['blackPistolGrip','Пистолетная рукоять',0.5,'Изменяет хват совместимого оружия; последствия для стрельбы по книге.'],
    ['blackFakeXeno','Поддельное ксенооружие',0,'Внешне выглядит как ксенооружие. Технические характеристики исходного оружия сохраняются.'],
    ['blackProtuberanceValves','Протуберанцевые клапаны',0.5,'Улучшение оружия из «Чёрных рынков»; особое действие по описанию книги.'],
    ['blackStabilizerRig','Стабилизирующая подвесная система',6,'Позволяет удерживать тяжёлое оружие; ограничения по описанию книги.'],
  ].map(([id,name,weight,description])=>({id,name,weight,description:`${description} ${id==='blackMicroWeapon'?'Изменение урона, веса и дальности учтено автоматически; остальные условия применяйте вручную.':id==='blackQuietDischarger'?'Снижение урона учтено автоматически; проверку слышимости проводите вручную.':'Особый эффект пока применяйте вручную.'} Источник: «Чёрные рынки», табл. 2-14.`})),
  ...STORM_UPGRADES,...ORK_UPGRADES,...FAITH_UPGRADES
]);
export const UPGRADE_BY_ID=Object.freeze(Object.fromEntries(WEAPON_UPGRADES.map(row=>[row.id,row])));
export function upgradeIds(w){return new Set((Array.isArray(w?.upgrades)?w.upgrades:[]).filter(id=>UPGRADE_BY_ID[id]));}
export function upgradeIssue(w,id){
  const u=UPGRADE_BY_ID[id];if(!u)return 'Неизвестное улучшение.';
  const thrownMono=id==='mono'&&w.weaponClass==='Метательное'&&['Дротик','Охотничье кольцо'].includes(w.bookTemplate||w.name);
  if(u.kind&&u.kind!==w.kind&&!thrownMono)return `Только ${u.kind==='melee'?'холодное':'стрелковое'} оружие.`;
  if(u.classes&&!u.classes.includes(w.weaponClass))return 'Неподходящий класс оружия.';
  if(u.families&&!u.families.includes(w.bookFamily))return 'Нужен известный тип оружия из книги или назначенная семья в параметрах.';
  if(id.startsWith('ork')&&!(w.orkMade||w.bookFamily==='ork'||/ороч/i.test(w.bookTemplate||w.name)))return 'Орочий обвес устанавливается только на орочье оружие.';
  if(id==='stormEmergencyValves'&&!w.traits?.includes('overheat'))return 'Нужно свойство «Перегревающееся».';
  if(id==='silencer'&&!['Стаб-револьвер','Автостаб','Ручная пушка','Автоган','Длиннолаз','Игольная винтовка','Игольный пистолет'].includes(w.bookTemplate||w.name))return 'По книге глушитель ставится на стаб-револьвер, автостаб, ручную пушку, автоган, длиннолаз или игольное оружие.';
  if(u.sight&&[...upgradeIds(w)].some(other=>other!==id&&UPGRADE_BY_ID[other]?.sight))return 'На оружии может быть только один прицел.';
  if(id==='blackMicroWeapon'&&(!['Пистолет','Лёгкое'].includes(w.weaponClass)||!['laser','plasma','bolt','flame','stub'].includes(w.bookFamily)))return 'Микрооружие подходит только лёгкому оружию или пистолетам указанных в книге семейств.';
  if(id==='blackQuietDischarger'&&(!['Пистолет','Лёгкое'].includes(w.weaponClass)||w.bookFamily!=='laser'))return 'Малошумный разрядник подходит лёгкому лазерному оружию и лазпистолетам.';
  if(id==='motionPredictor'&&!w.modes?.semi&&!w.modes?.auto)return 'Нужна короткая или длинная очередь.';
  if((id==='motionPredictor'||id==='voxControl')&&(w.bookFamily==='primitive'||w.traits?.includes('primitive')))return 'Не подходит примитивному оружию.';
  if(id==='bayonet'&&w.weaponClass!=='Основное')return 'Штык ставится только на основное стрелковое оружие.';
  if(id==='wristMount'&&upgradeIds(w).has('compact'))return 'Крепление и компактная версия меняют корпус; проверьте совместимость с ведущим.';
  return '';
}
export function toggleUpgrade(w,id){
  const active=upgradeIds(w),next=new Set(active);
  if(next.has(id))next.delete(id);else{const issue=upgradeIssue(w,id);if(issue)throw Error(issue);next.add(id);}
  if(id==='mono'){
    const traits=new Set(w.traits||[]);
    if(next.has('mono'))return {...w,upgrades:[...next],monoSuppressedPrimitive:traits.delete('primitive')||!!w.monoSuppressedPrimitive,traits:[...traits]};
    if(w.monoSuppressedPrimitive)traits.add('primitive');
    return {...w,upgrades:[...next],monoSuppressedPrimitive:false,traits:[...traits]};
  }
  return {...w,upgrades:[...next]};
}
export function effectiveWeapon(w){
  if(!w||w.effectiveUpgrades)return w;
  w=applyRounds(w); // 0.116.2: числовые эффекты особых патронов
  const ids=upgradeIds(w),custom=w.customParameters||{},value=key=>Number.isFinite(Number(custom[key]))?Number(custom[key]):0;
  const baseWeight=w.weight==null?null:Number(w.weight),weights=[...ids].map(id=>UPGRADE_BY_ID[id].weight);
  let weight=baseWeight;
  if(weight!=null&&Number.isFinite(weight)){
    for(const part of weights){if(part==='half')weight*=0.5;else if(part==='half-add')weight+=baseWeight/2;else if(part==='third')weight+=baseWeight/3;else weight+=part;}
    if(ids.has('blackMicroWeapon'))weight*=0.25;
    weight=Math.max(0,weight+value('weight'));
  }
  let range=Number(w.range)||0,ammoMax=Number(w.ammoMax)||0;
  if(ids.has('compact')){range*=0.5;ammoMax=Math.max(1,Math.floor(ammoMax/2));}
  if(ids.has('wristMount'))range*=0.7;
  if(ids.has('blackMicroWeapon'))range*=0.25;
  if(ids.has('orkBigBarrel'))range+=10;
  if(ids.has('orkBigMagazine'))ammoMax*=2;
  return {...w,effectiveUpgrades:true,weight,range:Math.max(1,range+value('range')),
    ammoMax,penetration:Math.max(0,(Number(w.penetration)||0)+(ids.has('mono')&&!w.traits?.includes('power')?2:0)+(ids.has('orkMoreShootiness')?1:0)+value('penetration')),
    damage:String(w.damage||'0')+(ids.has('compact')?'-1':'')+(ids.has('blackQuietDischarger')?'-1':'')+(ids.has('blackMicroWeapon')?'-2':'')+(ids.has('orkMoreShootiness')||ids.has('orkSpikes')&&w.kind==='melee'?'+1':'')+(value('damage')?`${value('damage')>0?'+':''}${value('damage')}`:''),
    braced:!!w.braced||ids.has('suspensor')};
}
export function upgradeAttackBonus(w){
  if(w?.kind!=='ranged')return 0;
  const ids=upgradeIds(w);
  return roundsAttackBonus(w)+((ids.has('laserSight')||ids.has('omniSight')||ids.has('orkRedLight'))&&w.mode==='single'?10:0)+
    (ids.has('motionPredictor')&&['semi','auto'].includes(w.mode)?10:0);
}
export function upgradeIgnoresDarkness(w){const ids=upgradeIds(w);return ids.has('photoSight')||ids.has('predatorSight')||ids.has('omniSight');}
export function upgradeHasScope(w){const ids=upgradeIds(w);return ids.has('opticalSight')||ids.has('omniSight');}
