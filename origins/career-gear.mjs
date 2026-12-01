/** Starting possessions and every printed equipment "or" in the eight core careers. */
const W=(name,quality='common',extra={})=>({kind:'weapon',name,quality,...extra});
const A=(profileId,quality='common',name='')=>({kind:'armor',profileId,quality,name});
const G=(name,profileId='',category='general',count=1)=>({kind:'gear',name,profileId,category,count});
const group=(id,label,options)=>({id,label,options:Object.entries(options).map(([key,[name,items]])=>({key,name,items}))});
export const CAREER_KITS=Object.freeze({
  'Воин Огня тау':{
    fixed:[W('Импульсный пистолет','best'),W('Фотонная граната тау','common',{count:3}),A('tauCombatArmor'),G('Вокс-бусина','voxBead'),G('Позиционный передатчик','tauPositionRelay','tool'),G('Черносолнечный фильтр','tauBlackSunFilter','wearable')],
    groups:[group('mainGun','Основное оружие тау',{'rifle':['Импульсная винтовка хорошего качества',[W('Импульсная винтовка','good')]],'carbine':['Импульсный карабин хорошего качества',[W('Импульсный карабин','good')]]})],
  },
  'Круут-наёмник':{fixed:[W('Круутская винтовка'),W('Круутский клюв'),W('Нож','common',{upgrades:['mono'],displayName:'Мононож'}),A('krootHide'),G('Пустотный костюм круута','voidSuit'),G('Вокс-бусина','voxBead')],groups:[]},
  // «Руководство по персонажам-оркам», начальное снаряжение чудилы.
  'Чудила':{fixed:[W('Медный громоотвод'),A('orkSquigSkin','common','Жилет и штаны из шкуры сквига'),G('Яркая одежда','clothes','wearable'),G('Вычурная шапка'),G('Набор костей и черепов побеждённых врагов'),G('Мешочек с ингредиентами для ритуалов')],groups:[]},
  'Орксар':{fixed:[G('Орочий пустотный костюм','voidSuit'),G('Куртка и штаны из шкуры сквига','clothes','wearable')],groups:[
    group('gun','Стрелковое оружие',{'shoota':['Стреляло среднего качества',[W('Орочье стреляло')]],'slugga':['Пуляло хорошего качества',[W('Орочье пуляло','good')]]}),
    group('blade','Холодное оружие',{'choppa':['Рубило высшего качества',[W('Рубило','best')]],'big':['Большое рубило хорошего качества',[W('Большое рубило','good')]]}),
    group('trophy','Трофей',{'helmet':['Трофейный шлем',[G('Трофейный шлем')]],'skull':['Череп',[G('Трофейный череп')]]})
  ]},
  'Вольный торговец':{
    fixed:[G('Вокс-бусина','voxBead'),G('Пустотный костюм','voidSuit'),G('Изысканный гардероб','clothes','wearable'),G('Накидка из шкуры ксеноса')],
    groups:[
      group('sidearm','Пистолет',{'las':['Лазпистолет высшего качества',[W('Лазпистолет','best')]],'hand':['Ручная пушка хорошего качества',[W('Ручная пушка','good')]],'plasma':['Плазменный пистолет',[W('Плазменный пистолет «Риза»')]]}),
      group('blade','Холодное оружие',{'mono':['Мономеч высшего качества',[W('Меч','best',{upgrades:['mono'],displayName:'Мономеч'})]],'power':['Силовой меч',[W('Силовой меч')]]}),
      group('armour','Броня',{'enforcer':['Лёгкий панцирь силовика высшего качества',[A('enforcer','best')]],'stormtrooper':['Панцирь штурмовика',[A('stormtrooper')]]}),
    ],
  },
  'Архимилитант':{
    fixed:[G('Вокс-бусина','voxBead'),G('Пустотный костюм','voidSuit'),A('enforcer'),G('Памятная болтерная гильза'),G('Медицинская сумка','medkit','tool'),G('Оковы','manacles')],
    groups:[
      group('mainGun','Основное оружие',{'hell':['Хеллган хорошего качества',[W('Хеллган «Люций»','good')]],'longlas':['Длиннолаз высшего качества',[W('Длиннолаз','best')]],'boltpair':['Два болт-пистолета',[W('Болт-пистолет «Церера»','common',{count:2})]]}),
      group('blade','Примитивное монооружие хорошего качества',{'sword':['Меч',[W('Меч','good',{upgrades:['mono'],displayName:'Мономеч'})]],'knife':['Нож',[W('Нож','good',{upgrades:['mono'],displayName:'Мононож'})]],'staff':['Посох',[W('Посох','good',{upgrades:['mono'],displayName:'Монопосох'})]]}),
      group('extra','Дополнительное снаряжение',{'slate':['Инфопланшет с заказами',[G('Инфопланшет с заказами','dataslate')]],'case':['Оружейный футляр',[G('Оружейный футляр','holster')]],'stimm':['Три дозы стимма',[G('Стимм','stimm','drug',3)]]}),
      group('masterWeapon','Знаток оружия: класс',{'pistol':['Пистолеты',[]],'basic':['Лёгкое стрелковое',[]],'heavy':['Тяжёлое стрелковое',[]],'melee':['Холодное',[]],'thrown':['Метательное',[]]}),
    ],
  },
  'Великий астропат':{
    fixed:[A('guardFlak'),G('Талисман','charm'),G('Пустотный костюм','voidSuit'),G('Вокс-бусина','voxBead'),G('Психофокус','psychofocus','tool')],
    groups:[
      group('sidearm','Пистолет',{'las':['Лазпистолет высшего качества',[W('Лазпистолет','best')]],'stub':['Автостаб высшего качества',[W('Автостаб','best')]]}),
      group('blade','Холодное оружие',{'mono':['Мономеч высшего качества',[W('Меч','best',{upgrades:['mono'],displayName:'Мономеч'})]],'shock':['Шоковый посох',[W('Шоковый посох')]]}),
    ],
  },
  'Миссионер':{
    fixed:[A('guardFlak','best'),G('Ряса','clothes','wearable'),G('Талисман-аквила','charm'),G('Ковчег с мощами'),G('Кадило'),G('Вокс-бусина','voxBead')],
    groups:[
      group('blade','Холодное оружие',{'chain':['Цепной меч хорошего качества',[W('Цепной меч гекатской модели','good')]],'staff':['Посох высшего качества',[W('Посох','best')]]}),
      group('gun','Стрелковое оружие',{'flame':['Огнемёт хорошего качества',[W('Огнемёт «Мезоа»','good')]],'las':['Лазган высшего качества',[W('Лазган','best')]]}),
    ],
  },
  'Навигатор':{
    fixed:[W('Посох','best',{displayName:'Металлический посох'}),A('xenoMesh','best'),G('Колода императорова таро'),G('Шёлковая головная повязка'),G('Мантия Нобилите','clothes','wearable'),G('Вокс-бусина','voxBead')],
    groups:[
      group('sidearm','Пистолет',{'hell':['Хеллпистолет высшего качества',[W('Хеллпистолет «Люций»','best')]],'hand':['Ручная пушка хорошего качества',[W('Ручная пушка','good')]]}),
      group('house','Родословная навигатора',{'nomad':['Странствующий дом',[]],'magisterial':['Властвующий дом',[]],'shrouded':['Таящийся дом',[]],'renegade':['Опальный дом',[]]}),
      group('power','Дополнительная сила или развитие Немигающего взора',{'upgrade':['Усилить Немигающий взор',[]],'tides':['Волны времени и пространства',[]],'abyss':['Взгляд в Бездну',[]],'voidWatcher':['Зрящий в пустоту',[]],'cloud':['Мгла в Варпе',[]],'course':['Нехоженые пути',[]],'foreshadow':['Прозрение',[]],'tracks':['Следы среди звёзд',[]],'gaze':['Смотри мне в глаза',[]]}),
    ],
  },
  'Пустотный волк':{
    fixed:[A('guardFlak'),G('Вокс-бусина','voxBead'),G('Пустотный костюм','voidSuit'),G('Благословлённый корабельный жетон','charm'),G('Дыхательный аппарат','rebreather'),G('Амасек','amasec','general',2),G('Пикт-писец','pict'),G('Вокс-вещатель','voxCaster')],
    groups:[
      group('blade','Холодное оружие',{'mono':['Мономеч высшего качества',[W('Меч','best',{upgrades:['mono'],displayName:'Мономеч'})]],'power':['Силовой меч',[W('Силовой меч')]]}),
      group('sidearm','Пистолет',{'hand':['Ручная пушка высшего качества',[W('Ручная пушка','best')]],'bolt':['Болт-пистолет',[W('Болт-пистолет «Церера»')]]}),
      group('clothing','Одежда',{'uniform':['Униформа Имперского Флота',[G('Униформа Имперского Флота','clothes','wearable')]],'cloak':['Бедняцкий плащ',[G('Бедняцкий плащ','clothes','wearable')]]}),
      group('master','Особая способность',{'helm':['Мастер-рулевой',[]],'gun':['Мастер-канонир',[]],'augur':['Мастер авгуров',[]],'pilot':['Мастер-пилот',[]]}),
    ],
  },
  'Сенешаль':{
    fixed:[A('xenoMesh'),G('Автоперо','autoquill','tool'),G('Инфопланшет','dataslate'),G('Вокс-бусина','voxBead'),G('Мультиключ','multikey','tool'),G('Костюм','clothes','wearable',2),G('Комбинезон из синтекожи','synthskin','wearable'),G('Хроно','chrono'),G('Хамелеолиновый плащ','chameleoline','wearable')],
    groups:[
      group('sidearm','Пистолет',{'hell':['Хеллпистолет высшего качества',[W('Хеллпистолет «Люций»','best')]],'inferno':['Инферно-пистолет',[W('Инферно-пистолет «Марс»')]]}),
      group('mainGun','Основное оружие',{'hell':['Хеллган высшего качества',[W('Хеллган «Люций»','best')]],'bolt':['Болтер',[W('Болтган «Локк»')]]}),
    ],
  },
  'Эксплоратор':{
    fixed:[A('enforcer'),G('Мультиключ','multikey','tool'),G('Пустотный костюм','voidSuit'),G('Инъектор','injector'),G('Священное масло','sacredOil','drug'),G('Вокс-бусина','voxBead'),G('Комбиинструмент','combiTool','tool'),G('Инфопланшет','dataslate'),G('Сервочереп-фамильяр','servitor')],
    groups:[
      group('mainGun','Основное оружие',{'las':['Лазган высшего качества',[W('Лазган','best')]],'hell':['Хеллган хорошего качества',[W('Хеллган «Люций»','good')]],'bolt':['Болтер',[W('Болтган «Локк»')]]}),
      group('blade','Холодное оружие',{'shock':['Шоковый посох высшего качества',[W('Шоковый посох','best')]],'power':['Силовой топор хорошего качества',[W('Силовой топор','good')]]}),
    ],
  },
});

export const careerGearBranches=career=>(CAREER_KITS[career]?.groups||[]).map(g=>({id:g.id,label:g.label,options:g.options.map(o=>[o.key,o.name])}));
export function careerGear(actor){
  const career=actor.system.bio?.originPath?.career?.value,kit=CAREER_KITS[career];
  if(!kit)return [];
  const choices=actor.getFlag?.('koronus','originSelections')?.career||{};
  const teeth=Number(actor.getFlag?.('koronus','stormRolls')?.career?.teeth?.value)||0;
  const extras=career==='Орксар'&&teeth>=1&&teeth<=5?[G('Орочьи зубы (валюта)','','general',teeth)]:[];
  const fixed=kit.fixed.map(item=>{if(item.name!=='Круутский клюв')return item;return {...item,extraTraits:choices.kindred==='Охотники за головами'?['toxic']:['primitive']};});
  return [...fixed,...extras,...kit.groups.flatMap(group=>group.options.find(option=>option.key===choices[group.id])?.items||[])];
}
export function careerChoice(actor,key){
  const career=actor.system?.bio?.originPath?.career?.value;
  const confirmed=actor.getFlag?.('koronus','originConfirmed');
  if(confirmed&&Object.hasOwn(confirmed,'career')&&confirmed.career!==career)return '';
  return actor.getFlag?.('koronus','originSelections')?.career?.[key]||'';
}
export function archMilitantWeaponBonus(actor,weapon){
  if(actor.system?.bio?.originPath?.career?.value!=='Архимилитант')return false;
  const chosen=careerChoice(actor,'masterWeapon');
  return chosen==='melee'?weapon.kind==='melee':chosen==='pistol'?weapon.weaponClass==='Пистолет':chosen==='basic'?['Основное','Лёгкое'].includes(weapon.weaponClass):chosen==='heavy'?weapon.weaponClass==='Тяжёлое':chosen==='thrown'?weapon.weaponClass==='Метательное':false;
}
