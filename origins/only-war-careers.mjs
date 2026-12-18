// 0.132.0: специальности Only War (базовая книга RU 1.05, гл. III, стр. 73–96) как роды деятельности Rogue Trader.
// Таблиц рангов нет: персонаж покупает любое умение, талант или характеристику, цена — по склонностям Only War
// (табл. 3-14, 3-16, 3-18). Каждому персонажу доступна склонность «Универсальная».
// Своё правило (помечено в окне): склонности умений Rogue Trader, которых нет в Only War; таланты Rogue Trader без строки
// в таблицах Only War — уровень 2, склонности «характеристика из требований» + «Универсальная», без требований — 0 совпадений;
// владение оружием Only War переведено в таланты владения Rogue Trader; раны огрина +10, ратлинга −2 к формуле родного мира.
import {OW_TALENT_ROWS} from './only-war-talents-data.mjs';
import {OW_ROW_KEYS,OW_ROW_DATA,regimentRowEffects} from './only-war-regiment.mjs';

export const OW_BOOK='Only War RU 1.05';
export const GENERAL='Универсальная';
const choice=(id,label,options)=>({id,label,options:options.map(v=>Array.isArray(v)?v:[v,v])});
const WT={
  laser:['Владение пистолетами (Лазерное)','Владение лёгким оружием (Лазерное)'],
  stub:['Владение пистолетами (Стабберное)','Владение лёгким оружием (Стабберное)'],
  bolt:['Владение пистолетами (Болтерное)','Владение лёгким оружием (Болтерное)'],
  lowtech:['Владение холодным оружием (Примитивное)','Владение лёгким оружием (Примитивное)','Владение пистолетами (Примитивное)','Владение метательным оружием (Примитивное)'],
  chain:['Владение холодным оружием (Цепное)'],power:['Владение холодным оружием (Силовое)'],shock:['Владение холодным оружием (Шоковое)'],
  flame:['Владение зажигательным оружием (Всё)'],melta:['Владение пистолетами (Мельта)','Владение лёгким оружием (Мельта)'],
  plasma:['Владение пистолетами (Плазменное)','Владение лёгким оружием (Плазменное)'],launcher:['Владение тяжёлым оружием (Пусковое)'],
  heavy:['Владение тяжёлым оружием (Стабберное)'],
};
const WT_LABEL={laser:'Лазерное',stub:'Стабберы',bolt:'Болтерное',lowtech:'Низкотехнологичное',chain:'Цепное',power:'Силовое',shock:'Шоковое',flame:'Зажигательное',melta:'Мельта',plasma:'Плазменное',launcher:'Пусковое',heavy:'Тяжёлое'};
export const owWeaponTalents=key=>WT[key]||[];
const LS=choice('wt','Владение оружием: лазерное или стабберы',[['laser','Лазерное'],['stub','Стабберы']]);
const ANY_WT=id=>choice(id,'Владение оружием (любое, кроме тяжёлого и экзотического)',['laser','stub','bolt','lowtech','chain','power','shock','flame','melta','plasma'].map(k=>[k,WT_LABEL[k]]));
const ATHLETICS=['athletics','Атлетика (Лазанье и Плавание)'];
/** Специальности: склонности, характеристики, начальные умения/таланты/особенности (табл. на стр. 73–96). */
export const OW_CAREERS=Object.freeze({
  'Водитель':{page:73,apt:['Дальний бой','Интеллект','Ловкость','Полевые навыки','Техника','Товарищество'],stats:{ag:5},wounds:6,
    skills:['techUse',['drive','groundVehicle']],talents:['Ритуал освобождения',...WT.lowtech],
    branches:[choice('skill','Начальное умение',[['commonLore.tech','Обыденное знание (Техника)'],['navigation.surface','Навигация (Планетарная)']]),LS],
    gear:'ауспик или сканер, БМУ среднего качества, комбиинструмент, инфопланшет, лазерный резак'},
  'Военный врач':{page:75,apt:['Восприятие','Дальний бой','Знания','Интеллект','Полевые навыки','Сила воли'],stats:{int:5},wounds:8,
    skills:['medicae',['scholasticLore','chymistry']],talents:[...WT.lowtech],
    branches:[choice('skill','Начальное умение',[['scrutiny','Проницательность'],['trade.chymist','Ремесло (Химик)']]),LS,choice('talent','Начальный талант',['Ледяное сердце','Всё видавший'])],
    gear:'диагностор, инъектор, медицинская сумка'},
  'Сержант':{page:77,apt:['Ближний бой','Восприятие','Выносливость','Защита','Лидерство','Сила','Товарищество'],stats:{fel:5},wounds:10,
    skills:['command'],talents:[...WT.lowtech,...WT.chain],
    branches:[choice('skill','Начальное умение',[['navigation.surface','Навигация (Планетарная)'],['scholasticLore.tacticaImperialis','Учёное знание (Тактика Империалис)']]),choice('talent','Начальный талант',['Аура власти','Железная дисциплина']),LS],
    gear:'лазпистолет среднего качества, цепной меч среднего качества'},
  'Специалист по тяжёлому вооружению':{page:79,apt:['Восприятие','Выносливость','Дальний бой','Защита','Нападение','Товарищество'],stats:{t:5},wounds:10,
    skills:['intimidate',['commonLore','war'],['commonLore','imperialGuard']],talents:['Железная челюсть',...WT.lowtech,...WT.heavy],
    branches:[choice('skill','Начальное умение',[ATHLETICS,['survival','Выживание']]),LS,ANY_WT('wt2')],
    gear:'ракетная установка с пятью фраг-ракетами, или тяжёлый стаббер, или излюбленное полковое тяжёлое оружие (всё среднего качества)'},
  'Стрелок':{page:81,apt:['Ближний бой','Дальний бой','Искусность','Ловкость','Полевые навыки','Товарищество'],stats:{},wounds:8,
    skills:[['navigation','surface'],['commonLore','war'],['commonLore','imperialGuard']],talents:[],
    branches:[choice('stat','+5 к характеристике',[['ws','Ближний бой'],['bs','Дальний бой']]),choice('skill','Начальное умение',[ATHLETICS,['survival','Выживание']]),
      ANY_WT('wt'),ANY_WT('wt2'),ANY_WT('wt3'),choice('talent','Начальный талант',['Шквал лазогня','Быстрая перезарядка'])],
    gear:'четыре фраг- или крак-гранаты; лазган хорошего качества, или огнемёт, дробовик, излюбленное полковое лёгкое оружие среднего качества'},
  'Комиссар':{page:83,apt:['Ближний бой','Восприятие','Искусность','Лидерство','Ловкость','Сила воли','Товарищество'],stats:{fel:5},wounds:10,
    skills:[['commonLore','imperialGuard'],['scholasticLore','tacticaImperialis']],talents:['Аура власти',...WT.bolt,...WT.chain],
    branches:[choice('skill','Начальное умение',[['command','Командование'],['intimidate','Запугивание']]),LS,choice('talent','Начальный талант',['Ледяное сердце','Непоколебимая вера'])],
    gear:'цепной меч хорошего качества, болт-пистолет хорошего качества, комиссарская униформа'},
  'Огрин':{page:85,apt:['Ближний бой','Выносливость','Дальний бой','Защита','Нападение','Сила'],stats:{s:10,t:10,int:-15,ag:-10},wounds:25,woundBonus:10,
    skills:[],talents:[...WT.stub,...WT.heavy,'Автостабилизация','Коренастое','Неуклюжий','Но там темно!','Размер (Крупный)','Сверхъестественная Сила (+2)','Сверхъестественная Выносливость (+2)'],
    branches:[choice('skill','Начальное умение',[['intimidate','Запугивание'],['survival','Выживание']]),choice('talent','Начальный талант',['Крепкий орешек','Железная челюсть'])],
    gear:'дробовик «Потрошитель» среднего качества, 1к5 фраг-гранат'},
  'Ратлинг':{page:87,apt:['Восприятие','Дальний бой','Искусность','Ловкость','Общение','Полевые навыки','Товарищество'],stats:{per:10,fel:10,t:-10},wounds:5,woundBonus:-2,
    skills:['deceive',['trade','cook']],talents:['Орлиный глаз',...WT.laser,...WT.stub,'Размер (Небольшой)'],
    branches:[choice('skill','Начальное умение',[['awareness','Бдительность'],['concealment','Скрытность']]),choice('talent','Начальный талант',['Обострённые чувства (Зрение)','Обострённые чувства (Обоняние)','Обострённые чувства (Вкус)','Чуткий сон'])],
    gear:'длиннолаз хорошего качества или снайперская винтовка хорошего качества с оптическим прицелом, хамелеолиновый плащ'},
  'Санкционированный псайкер':{page:89,apt:['Восприятие','Знания','Интеллект','Псайкерство','Сила воли','Сила'],stats:{wp:5},wounds:8,
    skills:[['forbiddenLore','psykers'],['commonLore','adeptusAstraTelepathica'],'psyniscience',['scholasticLore','cryptology']],talents:['Обострённые чувства (Слух)','Пси-рейтинг (2)','Псайкер',...WT.lowtech],
    branches:[LS],psyker:true,
    gear:'инфопланшет, психофокус, посох высшего качества; психосилы на сумму до 400 ОО; 1к5 порчи (бросается на листе)'},
  'Священник Министорума':{page:91,apt:['Ближний бой','Восприятие','Лидерство','Общение','Сила','Сила воли','Товарищество'],stats:{fel:5},wounds:9,
    skills:[['forbiddenLore','heresy'],['commonLore','ecclesiarchy'],['scholasticLore','imperialCreed']],talents:['Непоколебимая вера',...WT.flame,...WT.lowtech,...WT.chain],
    branches:[choice('skill','Начальное умение',[['charm','Обаяние'],['inquiry','Сбор информации']]),LS,choice('hatred','Ненависть (любая)',['Еретики','Мутанты','Ксеносы','Демоны','Псайкеры'])],
    gear:'ряса, огнемёт среднего качества, цепной меч среднего качества, священные писания'},
  'Техножрец-машиновед':{page:93,apt:['Ближний бой','Выносливость','Дальний бой','Знания','Интеллект','Сила','Сила воли','Техника'],stats:{int:5},wounds:8,
    skills:[['forbiddenLore','adeptusMechanicus'],['commonLore','cultMechanicus'],['commonLore','tech'],'techUse'],talents:[...WT.power,'Механодендрит (Вспомогательный)','Механодендрит (Оружейный)','Имплантаты Механикус'],
    branches:[choice('skill','Начальное умение',[['forbiddenLore.archeotech','Запретное знание (Археотех)'],['logic','Логика']]),LS,choice('talent','Начальный талант',['Ледяное сердце','Ритуал освобождения'])],
    gear:'священные масла, инфопланшет, комбиинструмент, ремесленный или стрелковый механодендрит; блок мыслеуправления хорошего качества (выдаётся сам) и 2 импланта хорошего качества на выбор'},
  'Штурмовик':{page:95,apt:['Выносливость','Дальний бой','Искусность','Ловкость','Нападение','Полевые навыки'],stats:{t:5},wounds:12,
    skills:['awareness',['scholasticLore','tacticaImperialis'],'concealment','silentMove'],talents:['Нокдаун',...WT.lowtech],
    branches:[choice('skill','Начальное умение',[['intimidate','Запугивание'],['security','Безопасность']]),choice('skill2','Начальное умение',[['dodge','Уклонение'],['dodge','Парирование — в Rogue Trader нет такого умения, выдаётся Уклонение']]),
      choice('talent','Начальный талант',['Быстрое выхватывание','Быстрая перезарядка']),LS],
    gear:'пробивной лазган хорошего качества, панцирный доспех штурмовика'},
});
export const OW_CAREER_NAMES=Object.freeze(Object.keys(OW_CAREERS));
export const isOwCareer=name=>Object.hasOwn(OW_CAREERS,String(name||''));
const careerName=actor=>String(actor?.system?.bio?.originPath?.career?.value||'');
const pathValue=(actor,key)=>String(actor?.system?.bio?.originPath?.[key]?.value||'');
/** 0.133.0: правило мира «Смешанное создание персонажа» (без настройки — выключено). */
export function mixedCreation(){const g=globalThis.game;if(!g?.settings?.settings?.has?.('koronus.mixedCreation'))return false;try{return !!g.settings.get('koronus','mixedCreation');}catch{return false;}}
/** 0.150.0: часть системы «Only War» (без настройки — включена). */
export function owPartOn(){const g=globalThis.game;if(!g?.settings?.settings?.has?.('koronus.partOnlyWar'))return true;try{return g.settings.get('koronus','partOnlyWar')!==false;}catch{return true;}}
/** 0.150.0: можно ли персонажу выбирать специальности Only War: галочка «Only War» на листе или уже выбранная специальность Only War (старые персонажи). */
export function owAllowed(actor){if(!owPartOn())return false;return actor?.getFlag?.('koronus','owEnabled')===true||isOwCareer(careerName(actor));}
export const RT_ROW_KEYS=Object.freeze(['homeWorld','birthright','lureOfTheVoid','trialsAndTravails','motivation','legacy']);
/**
 * Виден ли шаг пути. «Смешанное создание» действует только на специальности Only War: такой персонаж видит и свои шаги полка,
 * и шаги Rogue Trader (два родных мира). Специальность Rogue Trader всегда видит только свои шаги.
 */
export function originRowActive(actor,key){
  if(key==='career')return true;
  const ow=isOwCareer(careerName(actor));
  if(OW_ROW_KEYS.includes(key))return ow;
  if(RT_ROW_KEYS.includes(key))return !ow||mixedCreation();
  return true;
}
/** Персонаж создаётся по Only War: специальность Only War и родной мир полка (а не мир Rogue Trader) — база 20, раны и судьба по Only War. */
export function owPath(actor){
  if(!isOwCareer(careerName(actor)))return false;
  if(!mixedCreation())return true;
  return !!pathValue(actor,'owHome')&&!pathValue(actor,'homeWorld');
}
const rowConfirmed=(actor,key)=>{const v=pathValue(actor,key),c=actor?.getFlag?.('koronus','originConfirmed');return v&&originRowActive(actor,key)&&(!c||!Object.hasOwn(c,key)||c[key]===v)?v:'';};
/** Подтверждённые строки полка и их эффекты. */
export function regimentEffects(actor){
  const sel=actor?.getFlag?.('koronus','originSelections')||{},out={stats:{},skills:[],talents:[],features:[],apt:[]};
  for(const key of OW_ROW_KEYS){const v=rowConfirmed(actor,key);if(!v)continue;const e=regimentRowEffects(key,v,sel[key]||{});
    for(const [k,n] of Object.entries(e.stats))out.stats[k]=(out.stats[k]||0)+n;
    out.skills.push(...e.skills);out.talents.push(...e.talents);out.features.push(...e.features);out.apt.push(...e.apt);}
  return out;
}
const confirmedCareer=actor=>{const n=careerName(actor),c=actor?.getFlag?.('koronus','originConfirmed');return c&&c.career===n?n:'';};
/** Особенности рас и специальностей (для листа). */
export const OW_NOTES=Object.freeze({
  'Неуклюжий':'Only War, стр. 86: огрин не может пользоваться оружием без свойства «Огриноустойчивое», не сломав его (следит ведущий).',
  'Но там темно!':'Only War, стр. 86: клаустрофобия — огрин не идёт в пещеры, подвалы, технику, тесные здания; по приказу — Командование −10, а огрин получает −10 ко всем тестам, пока там (ведущий).',
  'Размер (Крупный)':'Only War: размер 5. Стрелять по огрину легче (+10), ему сложнее прятаться (ведущий).',
  'Размер (Небольшой)':'Only War: размер 3. По ратлингу стрелять сложнее (−10), ему легче прятаться (ведущий).',
  'Сверхъестественная Сила (+2)':'Only War: +2 к бонусу Силы (учтено).',
  'Сверхъестественная Выносливость (+2)':'Only War: +2 к бонусу Выносливости (учтено).',
  'Автостабилизация':'Оружие всегда считается установленным на опору (учтено).',
  'Псайкер':'Only War: персонаж — санкционированный псайкер; пси-рейтинг повышается за 200 ОО × новый пси-рейтинг.',
});
/** Выборы «или» в строке рода деятельности. */
export function owBranches(actor){const c=careerName(actor);return isOwCareer(c)?[...OW_CAREERS[c].branches,...(EXTRA_BRANCHES[c]?.()||[])]:[];}
// 0.134.0: стартовые психосилы псайкера (до 400 ОО) и импланты техножреца (два хорошего качества) — выбор в строке.
let POWER_LIST=null,IMPLANT_LIST=null;
export function setOwLists(powers,implants){POWER_LIST=powers;IMPLANT_LIST=implants;}
export const OW_POWER_BUDGET=400;
const EXTRA_BRANCHES={
  'Санкционированный псайкер':()=>POWER_LIST?['pw1','pw2','pw3','pw4'].map((id,n)=>choice(id,`Начальная психосила ${n+1} (всего до 400 ОО)`,[['none','—'],...POWER_LIST.map(p=>[p.id,`${p.name} · ${p.cost} ОО`])])):[],
  'Техножрец-машиновед':()=>IMPLANT_LIST?['implant1','implant2'].map((id,n)=>choice(id,`Имплант хорошего качества (${n+1})`,[['none','—'],...IMPLANT_LIST.map(i=>[i.id,i.name])])):[],
};
/** Сумма стартовых психосил и проверка повторов. */
export function owPowerCheck(selections,powers){
  const ids=['pw1','pw2','pw3','pw4'].map(k=>selections?.[k]).filter(v=>v&&v!=='none');
  const sum=ids.reduce((n,id)=>n+(Number(powers.find(p=>p.id===id)?.cost)||0),0);
  return {ids,sum,duplicate:new Set(ids).size!==ids.length,over:sum>OW_POWER_BUDGET};
}
/** Что даёт подтверждённая специальность: характеристики, умения, таланты (в формате xenosEffects). */
export function owEffects(actor){
  const career=confirmedCareer(actor);if(!isOwCareer(career))return {career:'',stats:{},skills:[],talents:[]};
  const d=OW_CAREERS[career],s=actor.getFlag?.('koronus','originSelections')?.career||{},stats={...d.stats},skills=[],talents=[...d.talents];
  for(const x of d.skills)skills.push(Array.isArray(x)?x.join('.'):x);
  const pick=id=>{const b=d.branches.find(b=>b.id===id),v=s[id];return b&&b.options.some(([k])=>k===v)?v:'';};
  for(const b of d.branches){const v=pick(b.id);if(!v)continue;
    if(b.id==='stat')stats[v]=(stats[v]||0)+5;
    else if(b.id.startsWith('skill')){if(v==='athletics')skills.push('climb','swim');else skills.push(v);}
    else if(b.id.startsWith('wt'))talents.push(...owWeaponTalents(v));
    else if(b.id==='hatred')talents.push(`Ненависть (${v})`);
    else talents.push(v);}
  // 0.133.0: по Only War характеристики 20+2к10 (а не 25+2к10).
  if(owPath(actor))for(const k of ['ws','bs','s','t','ag','int','per','wp','fel'])stats[k]=(stats[k]||0)-5;
  return {career,stats,skills:[...new Set(skills)],talents:[...new Set(talents)]};
}
export function owDescription(actor){
  const c=careerName(actor);if(!isOwCareer(c))return '';const d=OW_CAREERS[c];
  return `${c} · Only War, стр. ${d.page}. Склонности: ${[...d.apt,GENERAL].join(', ')}. Таблиц рангов нет: умения, таланты и характеристики покупаются в окне улучшений по ценам склонностей. Особое снаряжение (выдаёт ведущий): ${d.gear}.`;
}
/** Склонности персонажа со специальностью Only War. */
export function owAptitudes(actor){const c=careerName(actor);return isOwCareer(c)?[...new Set([...OW_CAREERS[c].apt,...regimentEffects(actor).apt,GENERAL])]:[];}

// ---------- цены ----------
export const STAT_APT=Object.freeze({ws:['Ближний бой','Нападение'],bs:['Дальний бой','Искусность'],s:['Сила','Нападение'],t:['Выносливость','Защита'],ag:['Ловкость','Искусность'],
  int:['Интеллект','Знания'],per:['Восприятие','Полевые навыки'],wp:['Сила воли','Псайкерство'],fel:['Товарищество','Общение']});
const STAT_COST=[[500,750,1000,2500],[250,500,750,1000],[100,250,500,750]];
const SKILL_COST=[[300,600,900],[200,400,600],[100,200,300]];
const TALENT_COST=[[600,900,1200],[300,450,600],[200,300,400]];
export const matches=(apt,pair)=>pair.filter(a=>a&&(apt.includes(a)||a.split('/').some(x=>apt.includes(x)))).length;
/** Цены характеристик специальности (для CAREER_STAT_COSTS). */
export function owStatCosts(career){
  if(!isOwCareer(career))return null;const apt=[...OW_CAREERS[career].apt,GENERAL];
  return Object.fromEntries(Object.entries(STAT_APT).map(([k,p])=>[k,STAT_COST[matches(apt,p)]]));
}
/** Склонности умений: по табл. 3-17; [своё] — умения Rogue Trader, которых нет в Only War. */
export const SKILL_APT=Object.freeze({
  'Акробатика':['Ловкость',GENERAL],'Лазанье':['Сила',GENERAL],'Плавание':['Сила',GENERAL],'Бдительность':['Восприятие','Полевые навыки'],
  'Безопасность':['Интеллект','Техника'],'Бесшумный шаг':['Ловкость','Полевые навыки'],'Скрытность':['Ловкость','Полевые навыки'],
  'Вождение':['Ловкость','Полевые навыки'],'Пилотирование':['Ловкость','Полевые навыки'],'Выживание':['Восприятие','Полевые навыки'],
  'Допрос':['Сила воли','Общение'],'Запретное знание':['Интеллект','Знания'],'Запугивание':['Сила','Общение'],'Командование':['Товарищество','Лидерство'],
  'Ловкость рук':['Ловкость','Знания'],'Логика':['Интеллект','Знания'],'Медика':['Интеллект','Полевые навыки'],'Навигация':['Интеллект','Полевые навыки'],
  'Обаяние':['Товарищество','Общение'],'Обман':['Товарищество','Общение'],'Обыденное знание':['Интеллект','Знания'],'Пользование техники':['Интеллект','Техника'],
  'Проницательность':['Восприятие',GENERAL],'Психическое чутьё':['Восприятие','Псайкерство'],'Ремесло':['Интеллект',GENERAL],'Сбор информации':['Товарищество','Общение'],
  'Торговля':['Интеллект','Знания'],'Уклонение':['Ловкость','Защита'],'Учёное знание':['Интеллект','Знания'],'Языкознание':['Интеллект',GENERAL],
  // своё правило
  'Азартные игры':['Интеллект',GENERAL],'Бартер':['Товарищество','Общение'],'Воззвание':['Сила воли','Псайкерство'],'Выслеживание':['Восприятие','Полевые навыки'],
  'Грамотность':['Интеллект','Знания'],'Звероводство':['Восприятие','Полевые навыки'],'Исполнитель':['Товарищество','Общение'],'Кутёж':['Выносливость','Общение'],
  'Маскировка':['Товарищество','Общение'],'Оценка':['Интеллект','Знания'],'Побег':['Ловкость',GENERAL],'Подрывное дело':['Интеллект','Техника'],
  'Поиск':['Восприятие','Полевые навыки'],'Слежка':['Ловкость','Полевые навыки'],'Тайный язык':['Интеллект','Общение'],'Трёп':['Товарищество','Общение'],
  'Химика':['Интеллект','Техника'],'Шифры':['Интеллект','Знания'],
});
export const OWN_SKILLS=new Set(['Азартные игры','Бартер','Воззвание','Выслеживание','Грамотность','Звероводство','Исполнитель','Кутёж','Маскировка','Оценка','Побег','Подрывное дело','Поиск','Слежка','Тайный язык','Трёп','Химика','Шифры','Лазанье','Плавание','Бесшумный шаг','Пилотирование']);
const SPECIALIZED_SKILLS=new Set(['Вождение','Пилотирование','Запретное знание','Навигация','Обыденное знание','Ремесло','Учёное знание','Языкознание','Исполнитель','Тайный язык']);
/** Строки умений: «Умение», «+10», «+20» (ранги Only War 1–3). */
export const OW_SKILL_ROWS=Object.freeze(Object.keys(SKILL_APT).sort((a,b)=>a.localeCompare(b,'ru')).flatMap(base=>{
  const n=SPECIALIZED_SKILLS.has(base)?`${base} (Выберите одно)`:base;
  return [0,1,2].map(r=>({name:r?`${n}+${r*10}`:n,base,rank:r,req:r?(r===1?n:`${n}+10`):'',type:'Умение',apt:SKILL_APT[base],own:OWN_SKILLS.has(base),choose:SPECIALIZED_SKILLS.has(base)}));
}));
const STAT_WORDS=[['Сила воли','Сила воли'],['Ближний бой','Ближний бой'],['Дальний бой','Дальний бой'],['Выносливость','Выносливость'],['Ловкость','Ловкость'],['Интеллект','Интеллект'],['Восприятие','Восприятие'],['Товарищество','Товарищество'],['Сила','Сила']];
const OW_BY_NAME=new Map(OW_TALENT_ROWS.map(r=>[r[0].toLowerCase().replaceAll('ё','е'),r]));
export function owTalentRow(name){return OW_BY_NAME.get(String(name).toLowerCase().replaceAll('ё','е'))||null;}
/** Уровень и склонности таланта: по Only War, иначе своё правило (уровень 2, характеристика из требований + «Универсальная»). */
export function talentAptitudes(name,req=''){
  const r=owTalentRow(name);if(r)return {tier:r[1],apt:[r[2],r[3]],req:r[4],own:false,source:`${r[6]}, стр. ${r[7]}`};
  const stat=STAT_WORDS.find(([w])=>new RegExp(`(^|[ ,])${w}( \\d|$)`).test(String(req||'')));
  return {tier:2,apt:stat?[stat[1],GENERAL]:[],req,own:true,source:''};
}
export const skillCost=(apt,row)=>SKILL_COST[matches(apt,row.apt)][row.rank];
export const talentCost=(apt,info)=>TALENT_COST[matches(apt,info.apt)][info.tier-1];

