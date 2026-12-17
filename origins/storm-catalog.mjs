/** Into the Storm RU 1.03, chapter I. Path adjacency is informative, never mandatory. */
export const STORM_SOURCE='Сквозь шторм, гл. I';
export const STORM_SPECIALITIES={
 commonLore:{adeptusAstraTelepathica:'Адептус Астра Телепатика',administratum:'Администратум',ecclesiarchy:'Экклезиархия',adeptusArbites:'Адептус Арбитрес',imperium:'Империум',imperialCreed:'Имперская вера',imperialGuard:'Имперская Гвардия',imperialNavy:'Имперский Флот',war:'Война',tech:'Техника',cultMechanicus:'Культ Механикус',koronusExpanse:'Пространство Коронус',underworld:'Преступный мир'},
 scholasticLore:{archaic:'Архаика',astromancy:'Астромантия',beasts:'Звери',bureaucracy:'Бюрократия',chymistry:'Химия',cryptology:'Криптология',heraldry:'Геральдика',imperialCreed:'Имперская вера',judgement:'Правосудие',legend:'Легенды',numerology:'Нумерология',occult:'Оккультизм',philosophy:'Философия',tacticaImperialis:'Тактика Империалис'},
 forbiddenLore:{archeotech:'Археотех',adeptusMechanicus:'Адептус Механикус',warp:'Варп',daemonology:'Демонология',heresy:'Ересь',xenos:'Ксеносы',mutants:'Мутанты',pirates:'Пираты',psykers:'Псайкеры'},
 trade:{armourer:'Оружейник',explorator:'Эксплоратор',shipwright:'Кораблестроитель',voidfarer:'Пустоход',technomat:'Техномат',merchant:'Купец',astrographer:'Астрограф',cryptographer:'Криптограф',soothsayer:'Предсказатель',linguist:'Языковед',archaeologist:'Археолог',chymist:'Химик',cook:'Повар',remembrancer:'Ремембрансер',wright:'Мастер'},
 secretTongue:{rogueTrader:'Вольных торговцев',underdeck:'Нижних палуб',military:'Военный',navy:'Флотский боевой жаргон'}
};
const names={ws:'Ближний бой',bs:'Дальний бой',s:'Сила',t:'Выносливость',ag:'Ловкость',int:'Интеллект',per:'Восприятие',wp:'Сила воли',fel:'Товарищество'};
export const STAT_IDS=Object.keys(names);
const choice=(id,label,options,extra={})=>({id,label,options:options.map(v=>Array.isArray(v)?v:[v,v]),...extra});
const stat=(id,allowed,label='+3 к характеристике')=>choice(id,label,allowed.map(k=>[k,names[k]]));
const text=(id,label)=>({id,label,isText:true,options:[]});
const pick=(id,label,group,only)=>choice(id,label,Object.entries(STORM_SPECIALITIES[group]).filter(([key])=>!only||only.includes(key)).map(([key,name])=>[`${group}.${key}`,name]));
const gift=(id,label)=>text(id,label);
const connections=id=>text(id,'Связи · организация / группа');
const scarChoice=()=>choice('scar','Получаемые очки',[['insanity','Безумие'],['corruption','Порча']]);
const opt=(id,label,price)=>choice(id,label,[['no','Не брать · 0 ОО'],['yes',`Взять · ${price} ОО`]]);
const E=(type,key,value,when)=>({type,key,value,...(when?{when}:{})});
const S=(key,value,when)=>E('stat',key,value,when),T=(key,when)=>E('talent',key,1,when),K=(key,when)=>E('skill',key,1,when),B=(key,when)=>E('basic',key,1,when),N=(type,value,when)=>E(type,'',value,when);
const R=(id,label,formula,type,when,extra={})=>({id,label,formula,type,...(when?{when}:{}),...extra});
const IS=(id,value)=>({[id]:value});
const recipes=[];
const add=(row,group,name,cost,page,branches=[],effects=[],rolls=[],note='')=>{const recipe={row,group,name,cost,page,branches,effects,rolls,note};recipes.push(recipe);return recipe;};
// Home worlds. Wounds include all world-specific increments exactly once.
export const STORM_HOMES={
 'Мир-фронтир':{stats:{s:5,int:-5},woundBonus:2,fate:[[5,2],[10,3]],skills:['survival','wrangling'],talents:['Знакомство с ксеносами','Недоверие к посторонним','Упорный выживальщик']},
 'Поступь':{stats:{ag:5,fel:5,bs:-5,t:-5},woundBonus:0,fate:[[4,2],[7,3],[10,4]],skills:['psyniscience'],specialities:['commonLore.koronusExpanse'],talents:['Полиглот','Соперник (Инквизиция)','Дитя улиц']},
 'Мир-крепость':{stats:{bs:5,wp:5,int:-5,fel:-5},woundBonus:1,fate:[[9,3],[10,4]],specialities:['secretTongue.military','commonLore.war'],talents:['Стальные нервы','Беспрестанные тренировки']},
 'Линейный флот':{stats:{wp:5,fel:3,per:-5},woundBonus:0,fate:[[6,3],[10,4]],specialities:['commonLore.imperialNavy','secretTongue.navy'],talents:['Привычка к пустоте','Бортовой боец','Офицер на палубе']},
 'Каторжный мир':{stats:{t:5,per:5,wp:-5,fel:-5},woundBonus:1,fate:[[6,2],[9,3],[10,4]],talents:['Чуткий сон','Связи (Преступный мир)','Подпольные ресурсы','Преступники']},
 'Династия':{stats:{int:3,fel:5,t:-3,wp:-5},woundBonus:0,fate:[[3,2],[7,3],[10,4]],skills:['literacy'],specialities:['speakLanguage.highGothic'],talents:['Враг (Незримый враг династии)','Сословная мораль','Фамильный патент'],shipPoints:3}
};
for(const [name,home] of Object.entries(STORM_HOMES)){
 const branches=[],effects=[];let rolls=[];
 if(name==='Поступь'){branches.push(choice('peer','Агентурная сеть',['Астропаты','Безумцы','Преступный мир','Пустотники','Рабочие']));effects.push(T('Связи (@peer)'));}
 if(name==='Мир-крепость'){branches.push(choice('training','Семейство оружия',['Лазерное','Стабберное']),choice('trainingClass','Класс владения (в переводе пропущен; уточните с ГМ)',[['Владение лёгким оружием','Лёгкое оружие'],['Владение пистолетами','Пистолеты'],['Владение тяжёлым оружием','Тяжёлое оружие']]),text('enemy','Ненавистный враг'));effects.push(T('@trainingClass (@training)'),T('Ненависть (@enemy)'));}
 if(name==='Линейный флот'){branches.push(choice('voidSkill','Дитя пустотников',[['navigation.stellar','Навигация (Звёздная)'],['pilot.spacecraft','Пилотирование (Космические суда)']]));effects.push(K('@voidSkill'));}
 if(name==='Каторжный мир'){branches.push(choice('convictSkill','Начальное умение',[['deceive','Обман'],['intimidate','Запугивание']]));effects.push(K('@convictSkill'),B('security'));rolls=[R('nightmares','Кошмары · безумие','1d5','insanity')];}
 add('homeWorld',name,name,0,8+Object.keys(STORM_HOMES).indexOf(name),branches,[...Object.entries(home.stats).map(([id,n])=>S(id,n)),...(home.skills||[]).map(k=>K(k)),...(home.specialities||[]).map(k=>K(k)),...(home.talents||[]).map(k=>T(k)),...effects,N('shipPoints',home.shipPoints||0)],rolls,
 name==='Мир-крепость'?'В русском описании владения оружием опущен класс. Класс владения явно выбирается игроком вместе с ГМ; автоматической догадки нет.':'' );
}
// Birthrights.
add('birthright','Изгой общества','Кочевник',300,15,[stat('stat',['t','per'])],[S('@stat',3),K('survival'),N('fate',1)],[R('madness','Безумие','1d5+1','insanity')]);
const heretekSkills=[['forbiddenLore.archeotech','Запретное знание (Археотех)'],['medicae','Медика'],['commonLore.tech','Обыденное знание (Техника)'],['techUse','Пользование техники'],...Object.entries(STORM_SPECIALITIES.scholasticLore).map(([id,label])=>['scholasticLore.'+id,'Учёное знание ('+label+')']),['chemUse','Химика']];
add('birthright','Изгой общества','Еретех',100,15,[choice('basic1','Первое базовое умение',heretekSkills),choice('basic2','Второе базовое умение',heretekSkills)],[S('int',3),B('@basic1'),B('@basic2')],[R('corrupt','Порча','1d5','corruption')],'Базовые умения выдаются неизученными. Адептус Механикус преследует еретехов.');
add('birthright','Изгой общества','Гладиатор',200,16,[stat('stat',['s','t'])],[S('ws',3),S('@stat',3),T('Соперник (Преступный мир)'),N('corruption',1)]);
add('birthright','Выродок','Промышленный мутант',100,16,[stat('stat',['t','wp']),opt('mutation','Дополнительная мутация (результат ниже 75)',100)],[S('@stat',3),S('fel',-3),T('Связи (Мутанты)'),T('Сопротивляемость (Токсины)'),N('xp',100,IS('mutation','yes'))],[R('mutationRoll','Мутация · результаты 75+ перебрасываются','1d100','mutation',IS('mutation','yes'),{max:74})]);
add('birthright','Выродок','Ложный человек',300,16,[stat('stat1',STAT_IDS,'Первая характеристика +3'),stat('stat2',STAT_IDS,'Вторая характеристика +3'),stat('loss',STAT_IDS,'Другая характеристика −3'),choice('penalty','Цена природы',[['fate','−1 очко судьбы'],['insanity','2к10 безумия']])],[S('@stat1',3),S('@stat2',3),S('@loss',-3),T('Автосангвинация'),T('Амбидекстрия'),T('Химическое оскопление'),N('fate',-1,IS('penalty','fate'))],[R('madness','Безумие','2d10','insanity',IS('penalty','insanity'))]);
add('birthright','Выродок','Осквернённый Варпом',200,17,[stat('stat',['per','wp']),opt('warpFavour','Благосклонность Варпа и ещё 1к10 порчи',300)],[S('@stat',3),S('fel',-3),T('Всё видавший'),T('Тёмная душа'),B('forbiddenLore.warp'),T('Благосклонность Варпа',IS('warpFavour','yes')),N('xp',300,IS('warpFavour','yes'))],[R('corrupt','Порча','1d10','corruption'),R('extraCorrupt','Дополнительная порча','1d10','corruption',IS('warpFavour','yes'))]);
const throneTraining=[['Владение лёгким оружием (Лазерное)','Лёгкое лазерное оружие'],['Владение лёгким оружием (Стабберное)','Лёгкое стабберное оружие'],['Владение пистолетами (Лазерное)','Лазерные пистолеты'],['Владение пистолетами (Стабберное)','Стабберные пистолеты'],['drive.groundVehicle','Вождение (Наземный транспорт)'],['drive.skimmerHover','Вождение (Скиммер)'],['drive.walker','Вождение (Шагоход)'],['survival','Выживание'],['literacy','Грамотность'],['medicae','Медика'],['navigation.surface','Навигация (Планетарная)'],['techUse','Пользование техники']];
add('birthright','Служба Трону','Трудяга поневоле',350,17,[stat('stat',['wp','bs']),pick('lore','Обыденное знание','commonLore',['adeptusAstraTelepathica','administratum','war','imperium','imperialCreed','imperialGuard','imperialNavy']),choice('grant1','Первая подготовка',throneTraining),choice('grant2','Вторая подготовка',throneTraining)],[S('@stat',3),K('@lore'),E('grant','@grant1',1),E('grant','@grant2',1)]);
add('birthright','Служба Трону','Прирождённый лидер',200,17,[stat('stat',['int','fel']),pick('lore','Учёное знание','scholasticLore',['bureaucracy','imperialCreed','judgement','tacticaImperialis'])],[S('@stat',3),S('t',-3),K('literacy'),K('command'),K('@lore')]);
add('birthright','Служба Трону','Один из миллиардов',200,17,[stat('stat',['int','per']),choice('lore','Знание или ремесло',[...Object.entries(STORM_SPECIALITIES.commonLore).map(([k,n])=>['commonLore.'+k,'Обыденное знание ('+n+')']),...Object.entries(STORM_SPECIALITIES.trade).map(([k,n])=>['trade.'+k,'Ремесло ('+n+')'])])],[S('@stat',3),S('s',-3),K('@lore'),T('Непримечательный'),T('Паранойя')]);
// Lures of the Void.
add('lureOfTheVoid','Крестовый поход','Зов войны',150,18,[text('enemy','Ненависть · Крууты, Орки, Хаос, Эльдары или группа ГМ')],[S('bs',5),T('Связи (Военные)'),T('Ненависть (@enemy)')],[R('madness','Ужасы войны · безумие','1d10','insanity')]);
add('lureOfTheVoid','Крестовый поход','Погоня за врагом',150,18,[text('enemy','Преследуемая группа / враг')],[S('wp',3),T('Ненависть (@enemy)')]);
add('lureOfTheVoid','Крестовый поход','Великий воин',250,18,[stat('stat',['t','ag'],'+5 к характеристике')],[S('ws',5),S('fel',-5),S('@stat',5),T('Медитация')]);
add('lureOfTheVoid','Охота','Охотник за головами',250,19,[scarChoice()],[S('wp',3),S('fel',3),T('Гончий пёс')],[R('scarRoll','След охоты','1d5','@scar')]);
add('lureOfTheVoid','Охота','Охотник на ксеносов',200,19,[stat('stat',['ws','bs']),choice('skill','Умение',[['scholasticLore.beasts','Учёное знание (Звери)'],['tracking','Выслеживание']]),choice('talent','Талант',['Подскок','Спринт'])],[S('@stat',3),K('@skill'),T('@talent')]);
add('lureOfTheVoid','Охота','Добыча',100,19,[choice('talent','Талант',['Паранойя','Чуткий сон']),text('enemy','Кто охотится на персонажа')],[S('per',3),T('@talent'),T('Враг (@enemy)')]);
add('lureOfTheVoid','Новые горизонты','Искатель истины',100,19,[pick('lore','Учёное знание','scholasticLore')],[S('int',3),K('@lore'),N('corruption',1)]);
add('lureOfTheVoid','Новые горизонты','Ксеноарканист',200,19,[stat('stat',['int','wp']),choice('grant','Умение или талант',[['forbiddenLore.xenos','Запретное знание (Ксеносы)'],['Связи (Учёные)','Связи (Учёные)']])],[S('@stat',3),E('grant','@grant',1)]);
add('lureOfTheVoid','Новые горизонты','Археотехнолог',250,19,[stat('stat',['int','per'])],[S('@stat',3),K('forbiddenLore.archeotech')],[R('relic','Первая находка · реликвия','1d100','relic')]);
// Trials and Travails.
add('trialsAndTravails','Встреча с тьмой','Запретное знание',200,20,[pick('common','Обыденное знание','commonLore'),pick('forbidden','Запретное знание','forbiddenLore'),text('enemy','Группа, у которой получено знание')],[K('@common'),K('@forbidden'),T('Паранойя'),T('Враг (@enemy)')]);
add('trialsAndTravails','Встреча с тьмой','Вторжение из Варпа',100,20,[],[T('Сопротивляемость (Психические приёмы)'),T('Чуткий сон')],[R('corrupt','Порча','1d5','corruption')]);
add('trialsAndTravails','Встреча с тьмой','Тёмная тайна',200,20,[stat('stat',STAT_IDS,'Любая характеристика +6'),text('secret','Что произошло и какая тайна скрывается')],[S('@stat',6)],[R('madness','Безумие','1d5','insanity')],'Тайну и её сюжетные последствия согласуют игрок и ГМ.');
add('trialsAndTravails','Надлежащее воспитание','Свежая кровь',200,21,[],[T('Соперник (Аристократия)'),N('profit',1)]);
add('trialsAndTravails','Надлежащее воспитание','Соперники',100,21,[text('rival','Соперничающая группа'),connections('peer')],[S('fel',3),T('Соперник (@rival)'),T('Связи (@peer)')],[],'При встрече с соперником: Сила воли −10, чтобы воздержаться от мести на одну сцену.');
add('trialsAndTravails','Надлежащее воспитание','Гедонист',150,21,[],[S('wp',3),T('Декадент'),E('modifier','charm',5)],[R('corrupt','Порча','1d5','corruption')]);
add('trialsAndTravails','Неведомые миры','Земли вымерших династий',400,21,[text('discovery','Что присвоено в землях вымершей династии')],[N('profit',1),N('fate',1)]);
const exploration=[['awareness','Бдительность'],['security','Безопасность'],['survival','Выживание'],['tracking','Выслеживание'],['search','Поиск'],['techUse','Пользование техники'],['navigation.surface','Навигация (Планетарная)'],['navigation.stellar','Навигация (Звёздная)'],['navigation.warp','Навигация (Варп)'],...Object.entries(STORM_SPECIALITIES.trade).map(([key,name])=>['trade.'+key,'Ремесло ('+name+')'])];
add('trialsAndTravails','Неведомые миры','Бродячая планета',200,21,[choice('exploration','Исследовательское умение',exploration),text('discovery','Что найдено на планете')],[S('wp',3),K('@exploration')],[R('madness','Безумие','1d5','insanity')]);
add('trialsAndTravails','Неведомые миры','Места, где лучше не бывать',100,21,[pick('lore1','Первое Запретное знание','forbiddenLore'),pick('lore2','Второе Запретное знание','forbiddenLore')],[K('@lore1'),K('@lore2')],[R('corrupt','Порча','1d5','corruption'),R('madness','Безумие','1d5','insanity')]);
// Motivations.
add('motivation','Преданность','Преданность вере',200,22,[],[K('charm'),K('commonLore.imperialCreed'),T('На крыльях гнева')]);
add('motivation','Преданность','Преданность долгу',100,22,[choice('talent','Талант',['Броня презрения','Непоколебимая вера'])],[S('wp',3),T('@talent')]);
add('motivation','Преданность','Преданность кораблю',100,22,[],[K('trade.voidfarer'),T('Преданность своему кораблю')],[],'+5 к Силе воли и Товариществу на борту своего корабля.');
add('motivation','Поиски знания','Знание — это жизнь, жизнь — это знание',300,23,[pick('lore1','Первое Учёное знание','scholasticLore'),pick('lore2','Второе Учёное знание','scholasticLore'),opt('extraLore','Третье Учёное знание',200),pick('lore3','Третье Учёное знание','scholasticLore')],[K('@lore1'),K('@lore2'),T('Мнемоник'),K('@lore3',IS('extraLore','yes')),N('xp',200,IS('extraLore','yes'))]);
add('motivation','Поиски знания','Знай врага своего',200,23,[pick('lore1','Запретное знание','forbiddenLore'),opt('extraLore','Второе Запретное знание',200),pick('lore2','Второе Запретное знание','forbiddenLore')],[K('@lore1'),K('@lore2',IS('extraLore','yes')),N('xp',200,IS('extraLore','yes'))]);
const generalKnowledge=[...Object.entries(STORM_SPECIALITIES.commonLore).map(([k,n])=>['commonLore.'+k,'Обыденное знание ('+n+')']),...Object.entries(STORM_SPECIALITIES.scholasticLore).map(([k,n])=>['scholasticLore.'+k,'Учёное знание ('+n+')'])];
add('motivation','Поиски знания','Знание — сила, оберегай его!',300,23,[stat('stat',['int','per']),choice('lore','Обыденное или Учёное знание',generalKnowledge)],[S('@stat',3),K('@lore'),T('Дальновидность')]);
add('motivation','Страх','Могучий враг',100,23,[text('enemy','Кто преследует персонажа')],[S('per',3),T('Паранойя')]);
add('motivation','Страх','Тяжесть собственных грехов',300,23,[pick('lore','Неизученное базовое Запретное знание','forbiddenLore')],[T('Неистовство'),T('Тёмная душа'),T('Флагеллант'),B('@lore')],[R('corrupt','Порча','1d5','corruption')],'Флагеллант: ежедневно 20 минут самоистязания и 1 рана, которую нельзя лечить; +10 к СВ против контроля разума и осквернения, Неистовство свободным действием. Пропуск дня даёт −5 ко всем тестам. Ритуал и день подтверждает игрок / ГМ.');
add('motivation','Страх','Муки неведомого',200,23,[],[T('Всё видавший'),T('Сопротивляемость (Страх)'),T('Чуткий сон')],[R('madness','Безумие','2d10','insanity')]);
add('motivation','Развлечения','Новые горизонты',200,24,[choice('grant','Дополнительное умение',[['scholasticLore.astromancy','Учёное знание (Астромантия)'],['trade.explorator','Ремесло (Эксплоратор)']])],[K('commonLore.koronusExpanse'),K('@grant')]);
add('motivation','Развлечения','Азарт битвы',250,24,[stat('stat',['ws','bs'])],[S('@stat',3),S('fel',-3),K('scholasticLore.tacticaImperialis'),T('Быстрое выхватывание'),T('Стальные нервы')]);
add('motivation','Развлечения','Запретных удовольствий не бывает',200,24,[stat('stat',['t','fel'])],[S('@stat',3),S('wp',-3),K('carouse'),T('Декадент')],[R('corrupt','Порча','1d5','corruption')]);
// Optional Lineage (Наследие).
add('legacy','Долгая и славная история','Родовая тайна',100,25,[text('secret','Тайна семьи')],[K('deceive'),K('scrutiny'),N('profit',-1)]);
add('legacy','Долгая и славная история','Мой прапрадед построил эту колонию',350,25,[connections('peer')],[T('Связи (@peer)'),N('profit',1)]);
add('legacy','Долгая и славная история','Достойное воспитание',200,25,[],[K('scholasticLore.archaic'),B('scholasticLore.legend')]);
add('legacy','Гордые традиции','Несомненный наследник',100,26,[gift('gifted','Стартовое умение своей карьеры для Одарённого')],[T('Одарённый (@gifted)')]);
add('legacy','Гордые традиции','Победитель междоусобицы',300,26,[stat('stat',['int','per'])],[S('@stat',3),K('deceive'),T('Паранойя')]);
add('legacy','Гордые традиции','Позор семьи',150,26,[choice('skill','Умение',[['gamble','Азартные игры'],['carouse','Кутёж']]),scarChoice()],[K('@skill'),T('Декадент')],[R('scarRoll','Распутная жизнь','1d5','@scar')]);
const forbiddenSeven=['warp','daemonology','heresy','xenos','mutants','pirates','psykers'];
add('legacy','Проклятая семья','Белая ворона',300,26,[pick('lore1','Первое базовое Запретное знание','forbiddenLore',forbiddenSeven),pick('lore2','Второе базовое Запретное знание','forbiddenLore',forbiddenSeven)],[T('Броня презрения'),B('@lore1'),B('@lore2')]);
add('legacy','Проклятая семья','Таимая скверна',400,26,[stat('stat',['int','wp'],'+5 к характеристике')],[S('@stat',5),K('deceive'),T('Тёмная душа')],[R('corrupt','Родословная · порча','1d10+10','corruption')]);
add('legacy','Проклятая семья','Нечестивое знание',300,26,[pick('lore1','Первое Запретное знание','forbiddenLore',forbiddenSeven),pick('lore2','Второе Запретное знание','forbiddenLore',forbiddenSeven),pick('lore3','Третье Запретное знание','forbiddenLore',forbiddenSeven)],[K('@lore1'),K('@lore2'),K('@lore3')],[R('madness','Безумие','2d5','insanity'),R('corrupt','Порча','2d5','corruption')]);
add('legacy','Всеобщее презрение','Ещё одно поколение позора',100,27,[],[K('carouse'),T('Связи (Преступный мир)'),N('profit',-2)]);
add('legacy','Всеобщее презрение','Последний в роду',200,27,[stat('stat',['int','fel']),pick('trade','Ремесло','trade')],[S('@stat',3),K('barter'),K('@trade'),N('profit',-3)]);
add('legacy','Всеобщее презрение','Надежда семьи',300,27,[],[K('commerce'),N('profit',-1),N('endeavour',50)],[],'+50 очков за каждую выполненную задачу авантюры; начисление отмечает ведущий.');
add('legacy','Короны и миллионы','Привычка повелевать',350,27,[],[T('Аура власти'),T('Одарённый (Запугивание)'),T('Одарённый (Командование)')]);
add('legacy','Короны и миллионы','Рождённый для богатства',300,27,[],[N('profit',2)]);
add('legacy','Короны и миллионы','Друзья повсюду',300,27,[connections('peer1'),connections('peer2'),connections('peer3')],[T('Связи (@peer1)'),T('Связи (@peer2)'),T('Связи (@peer3)')],[],'Специализации Связей согласуются с ведущим.');
add('legacy','Ведьмина кровь','Опасное решение',500,28,[choice('discipline','Психическая дисциплина',[]),choice('power','Психический приём не дороже 100 ОО',[])],[K('psyniscience'),T('Пси-рейтинг (1)'),E('psychic','@power',1)],[],'По книге астропаты и навигаторы не могут выбрать этот вариант. По правилу кампании выбор разрешён с предупреждением. Псайкер считается несвязанным; дальнейшее развитие — по решению ГМ.');
add('legacy','Ведьмина кровь','Неоспоримая чистота',200,28,[],[T('Сопротивляемость (Психические приёмы)')],[],'Астропат может дополнительно потратить до 200 ОО собственного опыта на психосилы. Пошаговый порядок показан ниже; цена наследия оплачивается отдельно.');
add('legacy','Ведьмина кровь','Ведьмовские знания',300,28,[pick('lore','Запретное знание','forbiddenLore',['warp','psykers']),choice('peer','Связи',['Астропаты','Безумцы'])],[K('@lore'),T('Связи (@peer)')]);
export const STORM_RECIPES=Object.freeze(recipes);
export const stormGroups=row=>[...new Set(recipes.filter(r=>r.row===row).map(r=>r.group))];
export const stormRecipe=(actor,row,confirmed=false)=>{
 const group=String(actor?.system?.bio?.originPath?.[row]?.value||''),selection=actor?.getFlag?.('koronus','originSelections')?.[row]||{};
 if(confirmed&&actor?.getFlag?.('koronus','originConfirmed')?.[row]!==group)return null;
 const list=recipes.filter(r=>r.row===row&&r.group===group);
 return list.length===1&&row==='homeWorld'?list[0]:list.find(r=>r.name===selection.stormPath)||null;
};
export const stormActive=(effect,selection)=>!effect.when||Object.entries(effect.when).every(([key,value])=>selection[key]===value);
export const stormValue=(value,selection)=>String(value||'').replace(/@([a-zA-Z0-9]+)/g,(_,key)=>selection[key]||'');
export const STORM_FEATURES={
 'Знакомство с ксеносами':'Невосприимчивость к Страху (1–2), вызванному ксеносом; Страх (3+) действует обычно. −5 к социальным тестам с Имперским культом.',
 'Недоверие к посторонним':'−10 к Товариществу с теми, кого персонаж прежде не встречал; условие отмечается перед тестом.',
 'Упорный выживальщик':'Можно перебросить личную инициативу; второй результат окончательный.',
 'Дитя улиц':'−5 к Учёному знанию, не относящемуся к Пространству Коронус.',
 'Беспрестанные тренировки':'Выбранное владение лазерным или стабберным оружием; −5 к социальным тестам не о войне и сражениях.',
 'Бортовой боец':'На открытой поверхности планеты: −2 к инициативе; штрафы дальней и сверхдальней стрельбы удваиваются. В туннеле или замкнутом помещении штрафов нет.',
 'Офицер на палубе':'+5 к Командованию на борту любого космического корабля.',
 'Привычка к пустоте':'Перемещение в невесомости не требует обычных проверок; условия описаны в базовой книге, стр.17.',
 'Подпольные ресурсы':'С разрешения ГМ, раз в две игровых встречи, на мире с преступностью улучшает доступность покупки на один шаг, максимум до Изобильной. Приобретённая вещь краденая. Игровые встречи и последствия контролирует ГМ.',
 'Преступники':'−20 к социальным тестам с силовиками, военными, Адептус Арбитрес и Экклезиархией, если им известно место рождения.',
 'Сословная мораль':'+5 к Товариществу с высшими чиновниками и аристократами в официальной обстановке.',
 'Фамильный патент':'+3 начальных очка корабля. При наличии такого персонажа группа не обменивает неиспользованные очки корабля на доход: они сгорают.',
 'Преданность своему кораблю':'+5 к тестам Силы воли и Товарищества на борту своего корабля.',
 'Флагеллант':'Ежедневно 20 минут самоистязания: 1 рана без брони и БВ, которую нельзя намеренно лечить. +10 к СВ против контроля разума и осквернения; Неистовство свободным действием. При пропуске дня −5 ко всем тестам.'
};
