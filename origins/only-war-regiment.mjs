// 0.133.0: создание персонажа по Only War (базовая книга RU 1.05, гл. II «Полк», стр. 56–68; гл. III, стр. 69–70, 97).
// В лист переносится только то, что меняет персонажа: характеристики, склонности, умения, таланты, раны и правила-особенности.
// Снабжение, техника и стандартный полковой набор — текстом (выдаёт ведущий).
const S=(...k)=>k; // ключи умений: 'skill' или 'skill.speciality'; повтор — ещё ступень (+10)
const ch=(id,label,options)=>({id,label,options:options.map(v=>Array.isArray(v)?v:[v,v])});
const STAT_LABEL={ws:'Ближний бой',bs:'Дальний бой',s:'Сила',t:'Выносливость',ag:'Ловкость',int:'Интеллект',per:'Восприятие',wp:'Сила воли',fel:'Товарищество'};
const two=(...stats)=>({pick:2,from:stats,amount:3});
const ENEMIES=['Ксеносы','Орки','Эльдар','Тираниды','Тау','Мутанты','Еретики','Демоны','Псайкеры'];
const LORES=[['forbiddenLore.xenos','Ксеносы'],['forbiddenLore.mutants','Мутанты'],['forbiddenLore.heresy','Ересь'],['forbiddenLore.daemonology','Демонология'],['forbiddenLore.psykers','Псайкеры'],['forbiddenLore.warp','Варп']];
export const OW_ROW_KEYS=Object.freeze(['owHome','owCommander','owType','owTraining','owEquipment']);
export const OW_ROW_LABELS=Object.freeze({owHome:'Родной мир полка',owCommander:'Командир полка',owType:'Тип полка',owTraining:'Доктрина подготовки (необязательно)',owEquipment:'Доктрина снаряжения (необязательно)'});
export const OW_REGIMENT_POINTS=12;

export const OW_HOMES=Object.freeze({
  'Аристократия':{cost:3,page:56,stats:two('ws','int','fel'),wounds:-1,skills:S('commonLore.administratum','inquiry','speakLanguage.highGothic'),
    choices:[ch('talent','Лучшие наставники',['Аура власти','Связи (Аристократия)'])],features:['Плавная речь','Долг и честь']},
  'Имперский мир':{cost:1,page:56,stats:{wp:3},statAny:true,wounds:0,skills:S('commonLore.imperium','commonLore.imperialCreed','speakLanguage.lowGothic'),
    talents:['Ненависть (Мутанты)'],features:['Блаженное неведение']},
  'Кающиеся грешники':{cost:3,page:57,stats:two('t','wp','fel'),wounds:2,skills:S('intimidate','commonLore.imperialCreed','commonLore.ecclesiarchy','speakLanguage.lowGothic'),
    choices:[ch('talent','Кровь мучеников',['Стальные нервы','Ортопраксия','Непоколебимая вера'])],features:['Лишь одной жизнью можно пожертвовать','Неуёмное рвение']},
  'Мир смерти':{cost:3,page:57,stats:two('s','t','per'),wounds:2,skills:S('survival','survival'),
    choices:[ch('talent','Закалённые',['Чуткий сон','Молниеносные рефлексы','Сопротивляемость (Токсины)'])],features:['Неграмотные','Недоверие к чужакам']},
  'Мир-крепость':{cost:3,page:58,stats:two('bs','t','wp'),wounds:0,skills:S('commonLore.war','commonLore.imperium','commonLore.imperialGuard','speakLanguage.lowGothic'),
    choices:[ch('talent','Боевые доктрины',['Стальные нервы','Спринт']),ch('hatred','Ненавистный враг',ENEMIES)],features:['Взращённые для войны']},
  'Мир-улей':{cost:3,page:58,stats:two('ag','fel','per'),wounds:-1,skills:S('deceive','commonLore.imperium','speakLanguage.lowGothic'),
    choices:[ch('talent','Городское насилие',['Обострённые чувства (Слух)','Паранойя','Непримечательный'])],features:['Привычка к толпе']},
  'Схола Прогениум':{cost:3,page:59,stats:{wp:3},statOr:['ws','bs'],wounds:1,
    skills:S('commonLore.war','commonLore.war','commonLore.imperium','commonLore.imperium','commonLore.imperialGuard','commonLore.imperialGuard','speakLanguage.highGothic','speakLanguage.highGothic','speakLanguage.lowGothic','speakLanguage.lowGothic'),
    choices:[ch('talent','Лишь смерть окончит служение',['Аура власти','Непоколебимая вера'])]},
  'Штрафная колония':{cost:2,page:59,stats:two('s','t','ag'),wounds:1,skills:S('intimidate','speakLanguage.lowGothic'),features:['Барыги','Негодяи и отбросы']},
});
export const OW_COMMANDERS=Object.freeze({
  'Бездеятельный':{cost:1,page:60,skills:S('commonLore.imperialCreed','commonLore.ecclesiarchy')},
  'Бунтарь':{cost:2,page:60,talents:['Сопротивляемость (Страх)']},
  'Меланхолик':{cost:2,page:60,talents:['Аура власти']},
  'Оптимист':{cost:2,page:60,talents:['Крепкий орешек']},
  'Параноик':{cost:2,page:60,talents:['Паранойя']},
  'Перестраховщик':{cost:2,page:60,talents:['Дальновидность']},
  'Упрямец':{cost:1,page:60,skills:S('command')},
  'Флегматик':{cost:1,page:60,skills:S('commonLore.imperialGuard','commonLore.war')},
  'Холерик':{cost:2,page:60,talents:['Мгновенная реакция']},
});
export const OW_TYPES=Object.freeze({
  'Десантный полк':{cost:3,page:61,stats:{ag:3,fel:-3},skills:S('pilot.flyers'),talents:['Кошачье приземление'],kit:'лазкарабин и четыре батареи, гвардейский флак-доспех, респиратор, гравишют, две фраг- и две дымовые гранаты'},
  'Истребительный полк':{cost:3,page:61,stats:{bs:3,s:-3},skills:S('drive.groundVehicle'),talents:['Сопротивляемость (Страх)'],kit:'«Часовой» или «Цербер» на отделение'},
  'Полк лёгкой пехоты':{cost:2,page:61,stats:{ag:3,t:-3},skills:S('navigation.surface'),talents:['Спринт'],kit:'лазкарабин и четыре батареи, флак-жилет и флак-шлем, две фраг- и две дымовые гранаты'},
  'Полк линейной пехоты':{cost:2,page:61,stats:{s:3,int:-3},skills:S('climb','swim'),talents:['Быстрая перезарядка'],kit:'лазган М36 и четыре батареи, гвардейский флак-доспех, две фраг- и две крак-гранаты'},
  'Полк механизированной пехоты':{cost:3,page:62,stats:{ag:3,per:-3},skills:S('drive.groundVehicle'),talents:['Быстрая перезарядка'],kit:'лазган М36 и четыре батареи, гвардейский флак-доспех, гранаты; «Химера» на отделение'},
  'Полк осадной пехоты':{cost:2,page:62,stats:{t:3,int:-3},skills:S('techUse'),talents:['Стальные нервы'],kit:'лазган М36 и шесть батарей, гвардейский флак-доспех, респиратор, мешки, шанцевый инструмент, фраг- и фотонные гранаты'},
  'Полк разведки':{cost:3,page:62,stats:{per:3,wp:-3},skills:S('awareness'),talents:['Боевое чутьё'],kit:'«Часовой» или «Химера» на отделение; магнокль'},
  'Танковый полк':{cost:4,page:62,stats:{ws:-3,int:3},skills:S('drive.groundVehicle'),talents:['Ритуал освобождения'],kit:'«Леман Русс» на отделение, благословлённый набор инструментов'},
});
export const OW_TRAINING=Object.freeze({
  'Нет':{cost:0},
  'Выживальщики':{cost:4,page:63,apt:['Ловкость'],features:['Выживальщики']},
  'Железная дисциплина':{cost:3,page:63,apt:['Сила воли']},
  'Закалённые бойцы':{cost:2,page:63,stats:{ws:2},talents:['Уличный боец'],kit:'холодное оружие с «Монозаточкой» или низкотехнологичное холодное оружие'},
  'Заклятый враг':{cost:3,page:63,choices:[ch('lore','Запретное знание (заклятый враг)',LORES),ch('hatred','Ненависть (заклятый враг)',ENEMIES)]},
  'Крепкие орешки':{cost:3,page:63,apt:['Выносливость']},
  'Меткие стрелки':{cost:4,page:63,apt:['Дальний бой'],talents:['Орлиный глаз']},
  'Строевая подготовка':{cost:2,page:63,choices:[ch('talent','Строевая подготовка',['Боевое построение','Плечом к плечу'])]},
});
export const OW_EQUIPMENT=Object.freeze({
  'Нет':{cost:0},
  'Аугментика':{cost:2,page:64,features:['Полковая аугментика']},
  'Боевые наркотики':{cost:2,page:64,kit:'инъектор или ингалятор и три дозы озверина или пять доз стимма'},
  'Взрывчатка':{cost:3,page:64,features:['Полковая взрывчатка']},
  'Оружие воинов':{cost:3,page:64,features:['Парирование (Only War)'],kit:'вместо главного оружия — лазпистолет с двумя батареями и обычное низкотехнологичное оружие среднего качества'},
  'Трофеи':{cost:3,page:64,features:['Трофеи']},
  'Хамелеолин':{cost:3,page:64,kit:'хамелеолиновые плащи или броня с хамелеолиновым покрытием'},
  'Хорошее снабжение':{cost:3,page:64,kit:'по два доп. магазина к главному оружию, два недельных пайка и по гранате каждого типа из набора'},
});
export const OW_ROW_DATA=Object.freeze({owHome:OW_HOMES,owCommander:OW_COMMANDERS,owType:OW_TYPES,owTraining:OW_TRAINING,owEquipment:OW_EQUIPMENT});
/** Правила-особенности полка (на лист как особенности; применяет ведущий, если не сказано иное). */
export const OW_REGIMENT_NOTES=Object.freeze({
  'Плавная речь':'Only War, стр. 56: говорит на низком готическом, но не читает и не пишет на нём (умение не выдаётся).',
  'Долг и честь':'Only War, стр. 56: −10 к «Обаянию», «Сбору информации» и «Обману» с неблагородными; +10 к ним со знатью и властями в официальной обстановке (ведущий).',
  'Блаженное неведение':'Only War, стр. 56: −5 ко всем тестам «Запретного знания» (ведущий).',
  'Лишь одной жизнью можно пожертвовать':'Only War, стр. 57: простой (+10) тест Силы воли, чтобы отступить из боя или иначе беречь свою жизнь (ведущий).',
  'Неуёмное рвение':'Only War, стр. 57: можно перебросить проваленный тест «Обаяния», чтобы разжечь религиозное рвение или ненависть (ведущий).',
  'Неграмотные':'Only War, стр. 57: говорит на низком готическом, но не читает и не пишет (умение не выдаётся).',
  'Недоверие к чужакам':'Only War, стр. 57: −10 к социальным тестам в официальной обстановке; не уроженцы миров смерти получают −10 к социальным тестам с ним (ведущий).',
  'Взращённые для войны':'Only War, стр. 58: средний (+0) тест Силы воли, чтобы действовать против устава (ведущий).',
  'Привычка к толпе':'Only War, стр. 58: толпа для него — не пересечённая местность; натиск и бег через толпу без штрафа к Ловкости (ведущий).',
  'Барыги':'Only War, стр. 59: +10 к тестам снабжения для нелегальных и контрабандных товаров (ведущий).',
  'Негодяи и отбросы':'Only War, стр. 59: штрафников презирают; им редко достаётся что-то кроме простейшего снаряжения (ведущий).',
  'Выживальщики':'Only War, стр. 63: в выбранной ведущим местности можно перебрасывать проваленные тесты «Выживания» и «Навигации (Планетарная)».',
  'Полковая аугментика':'Only War, стр. 64: +10 к тестам снабжения на бионику и имплантаты (ведущий).',
  'Полковая взрывчатка':'Only War, стр. 64: +10 к тестам снабжения на гранаты, ракеты, взрывчатку и спецснаряды для танков (ведущий).',
  'Парирование (Only War)':'Only War, стр. 64: доктрина даёт умение «Парирование»; в Rogue Trader такого умения нет — ведущий решает замену.',
  'Трофеи':'Only War, стр. 64: +10 к любому тесту снабжения по желанию; при дубле на костях мародёрство замечает начальство (ведущий).',
});
/** Только номера стоимостей и надпись для строки. */
export const regimentCost=(key,value)=>Number(OW_ROW_DATA[key]?.[value]?.cost)||0;
/** Выборы «или» для строки полка. */
export function regimentBranches(key,value){
  const d=OW_ROW_DATA[key]?.[value];if(!d)return [];
  const out=[];
  if(d.stats?.pick){const opts=d.stats.from.map(k=>[k,STAT_LABEL[k]]);out.push(ch('st1',`+3 к характеристике (1)`,opts),ch('st2',`+3 к характеристике (2)`,opts));}
  if(d.statAny)out.push(ch('st1','+3 к любой другой характеристике',Object.entries(STAT_LABEL).filter(([k])=>k!=='wp')));
  if(d.statOr)out.push(ch('st1','+3 к характеристике',d.statOr.map(k=>[k,STAT_LABEL[k]])));
  return [...out,...(d.choices||[])];
}
/** Эффекты одной подтверждённой строки полка. sel — выборы игрока для этой строки. */
export function regimentRowEffects(key,value,sel={}){
  const d=OW_ROW_DATA[key]?.[value],out={stats:{},skills:[],talents:[],features:[],apt:[],wounds:0,kit:''};if(!d)return out;
  const add=(k,v)=>{out.stats[k]=(out.stats[k]||0)+v;};
  if(d.stats&&!d.stats.pick)for(const [k,v] of Object.entries(d.stats))add(k,v);
  const valid=(id)=>regimentBranches(key,value).find(b=>b.id===id)?.options.some(([o])=>o===sel[id])?sel[id]:'';
  if(d.stats?.pick){const a=valid('st1'),b=valid('st2');if(a)add(a,3);if(b&&b!==a)add(b,3);}
  if((d.statAny||d.statOr)&&valid('st1'))add(valid('st1'),3);
  out.skills.push(...(d.skills||[]));out.talents.push(...(d.talents||[]));out.features.push(...(d.features||[]));out.apt.push(...(d.apt||[]));
  for(const c of d.choices||[]){const v=valid(c.id);if(!v)continue;
    if(c.id==='hatred')out.talents.push(`Ненависть (${v})`);else if(c.id==='lore')out.skills.push(v);else out.talents.push(v);}
  out.wounds=Number(d.wounds)||0;out.kit=d.kit||'';
  return out;
}
export const OW_FATE=Object.freeze([[7,1],[9,2],[10,3]]);
export const owFate=roll=>Number.isInteger(roll)&&roll>=1&&roll<=10?OW_FATE.find(([max])=>roll<=max)[1]:null;
/** Стартовый опыт: 600 у гвардейца, 300 у приписанного специалиста (стр. 70, 97). */
export const OW_SPECIALISTS=Object.freeze(['Комиссар','Священник Министорума','Огрин','Ратлинг','Санкционированный псайкер','Техножрец-машиновед','Штурмовик']);
export const owStartXp=career=>OW_SPECIALISTS.includes(career)?300:600;
export function regimentDescription(key,value){
  const d=OW_ROW_DATA[key]?.[value];if(!d||!d.page)return '';
  return `Only War, стр. ${d.page}. Цена ${d.cost} ${d.cost===1?'очко':'очка'} полка.${d.kit?` Полковой набор (выдаёт ведущий): ${d.kit}.`:''}`;
}
