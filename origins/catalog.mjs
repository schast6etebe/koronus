import {homeBasics} from './home-traits.mjs';
import {XENOS_CAREERS,XENOS_NOTES,xenosBranches,xenosEffects,xenosCareer} from './xenos.mjs';
import {OW_CAREER_NAMES,OW_CAREERS,OW_NOTES,owBranches,owEffects,isOwCareer,originRowActive,owPath,regimentEffects,setOwLists,mixedCreation} from './only-war-careers.mjs';
import {OW_ROW_KEYS,OW_ROW_LABELS,OW_ROW_DATA,OW_REGIMENT_NOTES,regimentBranches,owFate,OW_HOMES} from './only-war-regiment.mjs';
import {STORM_HOMES,STORM_FEATURES,stormGroups} from './storm-catalog.mjs';
import {stormBranches,stormEffects,isStormChoice} from './storm-model.mjs';
import {CATALOG,subName} from '../character/scripts/skills-catalog.mjs';
import {originRewardCost,MUTATIONS} from './rewards.mjs';
import {careerGearBranches} from './career-gear.mjs';
import {POWERS} from '../psychic/catalog.mjs';
import {IMPLANTS} from '../cyber/catalog.mjs';
const expanded=(row,options)=>[...options,...stormGroups(row).filter(group=>!options.includes(group))];
/** Base Rogue Trader origin path, pp. 14–21. Choices are deliberately unrestricted. */
setOwLists(POWERS.filter(p=>['telepathy','divination','telekinesis'].includes(p.discipline)&&Number(p.cost)<=400),IMPLANTS);
export const ORIGIN_ROWS = Object.freeze([
  {key:'homeWorld',label:'Родной мир',options:expanded('homeWorld',['Мир смерти','Пустота','Мир-кузница','Мир-улей','Имперский мир','Аристократия'])},
  {key:'birthright',label:'Уготованная судьба',options:expanded('birthright',['Нищий','Проходимец','Солдат удачи','Дитя веры','Учёный','Баловень судьбы'])},
  {key:'lureOfTheVoid',label:'Путь в пустоту',options:expanded('lureOfTheVoid',['Скверна','Преступление','Отступничество','Зов долга','Фанатизм','Избрание судьбой'])},
  {key:'trialsAndTravails',label:'Испытания и страдания',options:expanded('trialsAndTravails',['Печать войны','Насильственная вербовка','Бедствие','Потеря корабля','Путешествие во тьму','Вендетта'])},
  {key:'motivation',label:'Устремление',options:expanded('motivation',['Тяга к испытаниям','Алчность','Жажда отмщения','Погоня за славой','Гордыня','Властолюбие'])},
  {key:'career',label:'Род занятий',options:expanded('career',['Великий астропат','Архимилитант','Пустотный волк','Эксплоратор','Миссионер','Сенешаль','Навигатор','Вольный торговец',...XENOS_CAREERS,...OW_CAREER_NAMES])},
  {key:'legacy',label:'Наследие (необязательно)',options:stormGroups('legacy')},
  // 0.133.0: шаги создания по Only War (полк).
  ...OW_ROW_KEYS.map(key=>({key,label:OW_ROW_LABELS[key],options:Object.keys(OW_ROW_DATA[key])})),
]);
export const ORIGIN_PENDING=Object.freeze({
  homeWorld:'Ситуационные штрафы и преимущества в проверках учитываются по известному типу проверки или по отмеченным условиям. Умения, которые родной мир делает «неизученными базовыми», и корабельное наречие пустотников выдаются сами. Влияние аристократии на доход династии считается автоматически. Что не автоматизировано, помечено в списке черт ниже.',
  birthright:'Базовые характеристики, умения, таланты и броски применяются; повторный талант можно обменять на «Одарённый» или 50 ОО ниже.',
  lureOfTheVoid:'Мутация или имплант определяются ниже. Подтверждение применяет эффект и расход опыта; при смене выбора он возвращается. Особые знания и некоторые сложные мутации требуют решения ведущего.',
  trialsAndTravails:'Социальные ограничения Печати войны и Потери корабля можно отметить в подходящих проверках. При насильственной вербовке запишите выбранное умение или талант и добавьте его вручную. Доход группы учитывается.',
  motivation:'Реликвия выдаётся после броска и подтверждения. Специализации «Ненависти», «Связей» и «Одарённого» ещё требуют выбора.',
  owHome:'Only War: родной мир полка задаёт характеристики, умения, таланты, раны; судьба — бросок к10 (1–7: 1, 8–9: 2, 10: 3).',
  owCommander:'Only War: личность командира даёт умение или талант.',owType:'Only War: тип полка — характеристики, умение, талант и полковой набор.',
  owTraining:'Only War: доктрина подготовки — склонность, умения или таланты.',owEquipment:'Only War: доктрина снаряжения — особенности снабжения и набор.',owDrawback:'Only War: недостаток полка — даёт очки полка, но вешает на персонажа ограничение.',
  career:'Перед подтверждением выберите все варианты «или». Подтверждение выдаёт стартовое имущество в соответствующие разделы. Книжные таблицы повышений не ограничивают выбор игрока.',
});
export const HOME_WOUND_BONUS = Object.freeze({
  ...Object.fromEntries(Object.entries(STORM_HOMES).map(([name,home])=>[name,home.woundBonus])),
  'Мир смерти':1,'Пустота':0,'Мир-кузница':1,'Мир-улей':1,'Имперский мир':0,'Аристократия':0,
});
/** Starting packages from the eight careers in the core book. Group specialities and gear are tracked separately. */
export const CAREER_GRANTS=Object.freeze({
  'Воин Огня тау':{skills:['literacy','logic','techUse','dodge'],specialities:[['commonLore','tauEmpire'],['speakLanguage','tau']],talents:['Быстрая перезарядка','Владение оружием касты Огня','Меткий стрелок','Непоколебимая вера','Огневая поддержка']},
  'Круут-наёмник':{skills:['awareness','silentMove','concealment','dodge'],specialities:[['speakLanguage','kroot'],['speakLanguage','lowGothic'],['speakLanguage','tau']],talents:['Владение лёгким оружием (Всё)','Владение холодным оружием (Примитивное)','Владение экзотическим оружием (Круутская винтовка)','Наёмник','Обострённые чувства (Зрение)','Обострённые чувства (Слух)']},
  // «Руководство по персонажам-оркам»: начальные умения чудилы и расхожие умения всех орков.
  'Чудила':{skills:['awareness','psyniscience','survival','intimidate'],specialities:[['commonLore','war'],['commonLore','orks'],['speakLanguage','ork'],['speakLanguage','lowGothic']],talents:['Пси-рейтинг (1)','Сила войны!']},
  'Орксар':{skills:['barter','awareness','carouse','intimidate'],specialities:[['commonLore','war'],['commonLore','orks'],['speakLanguage','ork'],['speakLanguage','lowGothic']],talents:['Владение лёгким оружием (Примитивное)','Владение лёгким оружием (Стабберное)','Владение пистолетами (Примитивное)','Владение пистолетами (Стабберное)','Владение холодным оружием (Всё)']},
  'Вольный торговец':{skills:['literacy','command','evaluate','commerce'],specialities:[['commonLore','imperium'],['scholasticLore','astromancy'],['speakLanguage','highGothic'],['speakLanguage','lowGothic']],talents:['Аура власти','Владение пистолетами (Все)','Владение холодным оружием (Всё)']},
  'Архимилитант':{skills:['intimidate','dodge'],specialities:[['commonLore','war'],['scholasticLore','tacticaImperialis'],['secretTongue','military'],['speakLanguage','lowGothic']],talents:['Владение лёгким оружием (Всё)','Владение метательным оружием (Всё)','Владение пистолетами (Все)','Владение холодным оружием (Всё)','Крепкое телосложение']},
  'Великий астропат':{skills:['awareness','invocation','psyniscience'],specialities:[['forbiddenLore','psykers'],['commonLore','adeptusAstraTelepathica'],['scholasticLore','cryptology'],['speakLanguage','highGothic'],['speakLanguage','lowGothic']],talents:['Владение пистолетами (Все)','Обострённые чувства (Слух)','Пси-рейтинг (2)']},
  'Миссионер':{skills:['medicae'],specialities:[['forbiddenLore','heresy'],['commonLore','imperium'],['commonLore','imperialCreed'],['scholasticLore','imperialCreed'],['speakLanguage','highGothic'],['speakLanguage','lowGothic']],talents:['Владение лёгким оружием (Всё)','Владение холодным оружием (Всё)','Непоколебимая вера','Чистая вера']},
  'Навигатор':{skills:['literacy','psyniscience'],specialities:[['forbiddenLore','warp'],['forbiddenLore','navigators'],['navigation','warp'],['navigation','stellar'],['commonLore','navisNobilite'],['scholasticLore','astromancy'],['speakLanguage','highGothic'],['speakLanguage','lowGothic']],talents:['Владение пистолетами (Все)','Навигатор','Сила навигатора']},
  'Пустотный волк':{skills:[],specialities:[['forbiddenLore','xenos'],['commonLore','war'],['commonLore','imperialNavy'],['navigation','stellar'],['pilot','flyers'],['pilot','spacecraft'],['scholasticLore','astromancy'],['speakLanguage','lowGothic']],talents:['Владение пистолетами (Все)','Владение холодным оружием (Всё)','Стальные нервы']},
  'Сенешаль':{skills:['barter','literacy','deceive','evaluate','inquiry','commerce'],specialities:[['forbiddenLore','archeotech'],['commonLore','underworld'],['speakLanguage','lowGothic'],['speakLanguage','tradersCant']],talents:['Владение лёгким оружием (Всё)','Владение пистолетами (Все)']},
  'Эксплоратор':{skills:['literacy','logic','techUse'],specialities:[['speakLanguage','lowGothic'],['speakLanguage','technalingua'],['speakLanguage','exploratorBinary'],['commonLore','tech'],['commonLore','cultMechanicus'],['forbiddenLore','adeptusMechanicus'],['forbiddenLore','archeotech'],['trade','technomat']],talents:['Владение лёгким оружием (Всё)','Владение холодным оружием (Всё)','Логис-имплантат','Имплантаты Механикус']},
});
/** Базовая книга, стр. 55 и глава VII. */
export const VOID_MASTER=Object.freeze({helm:'Мастер-рулевой',gun:'Мастер-канонир',augur:'Мастер авгуров',pilot:'Мастер-пилот'});
export const NAVIGATOR_HOUSES=Object.freeze({nomad:'Странствующий дом',magisterial:'Властвующий дом',shrouded:'Таящийся дом',renegade:'Опальный дом'});
export const CAREER_FEATURE_NOTES=Object.freeze({
  'Мастер-рулевой':'Пустотный волк. Переброс проваленных тестов манёвров звёздного корабля: отметьте «Манёвр корабля» в окне проверки Пилотирования.',
  'Мастер-канонир':'Пустотный волк. Переброс проваленных тестов стрельбы корабля: отметьте «Стрельба корабля» в окне проверки Дальнего боя.',
  'Мастер авгуров':'Пустотный волк. Переброс проваленных тестов обнаружения на борту: отметьте «Обнаружение авгурами» в окне проверки Внимательности или Бдительности.',
  'Мастер-пилот':'Пустотный волк. Переброс проваленных тестов Пилотирования малых судов (челноки, лихтеры, катера, истребители): отметьте «Малое судно» в окне проверки.',
  'Родословная навигатора (Странствующий дом)':'Близость к Варпу: очко судьбы — автоматический успех силы навигатора (1к5 ступеней, «5» = 0; решает ведущий). Мудрость странников: «Одарённый (Навигация (Варп))» — выдан. Презрение к наземникам: −10 к Товариществу с местными на планете — условие в окне проверки. Одна случайная мутация (таблица 7-1).',
  'Родословная навигатора (Властвующий дом)':'Великая родословная: +10 к социальным тестам с имперской знатью — условие в окне проверки. Сосредоточенный взгляд: раз за игровую встречу враг перебрасывает успешное сопротивление «Немигающему взору» (ведущий). Чистые гены: сопротивление мутации +20 вместо +10. Одна мутация из списка книги.',
  'Родословная навигатора (Таящийся дом)':'Бедняки: доход группы −1 — учтён в династии. Взгляд, что пронзает душу: сила «Взгляд в бездну», доступен уровень «Идеал» (+30). Охотники за наживой: +10 к Торговле, Обаянию и Кутежу — учтено. Одна случайная мутация.',
  'Родословная навигатора (Опальный дом)':'Необузданные мутации: сопротивление мутации +0 и 1к5 безумия. Отступники: 1к5 порчи на старте (бросок в строке рода занятий) и −10 при взаимодействии с имперскими ведомствами — условие в окне проверки. Плоды порченой крови: одна дополнительная сила и +10 к трём выбранным силам. Две случайные мутации.',
});
export const originChoice=(actor,key)=>String(actor?.system?.bio?.originPath?.[key]?.value||'');
/** An absent confirmation flag denotes a character created before this workflow existed. */
export function confirmedOriginChoice(actor,key){
  if(!originRowActive(actor,key))return '';
  const value=originChoice(actor,key),confirmed=actor?.getFlag?.('koronus','originConfirmed');
  return confirmed && Object.hasOwn(confirmed,key) && confirmed[key]!==value?'':value;
}
export function giftedSkillOptions(actor){
  return CATALOG.flatMap(c=>[{value:c.name,label:c.name},...Object.keys(actor.system?.skills?.[c.key]?.specialities||{}).map(sub=>({value:`${c.name} (${subName(c.key,sub)})`,label:`${c.name} (${subName(c.key,sub)})`}))]);
}
export const HOME_STATS=Object.freeze({
  'Мир смерти':{s:5,t:5,wp:-5,fel:-5},'Пустота':{wp:5,s:-5},
  'Мир-кузница':{int:5,ws:-5},'Мир-улей':{fel:5,t:-5},
  'Имперский мир':{wp:3},'Аристократия':{fel:5,wp:-5},
});
const EMPTY_ORIGIN=Object.freeze({stats:Object.freeze({}),skills:Object.freeze([]),specialities:Object.freeze([]),talents:Object.freeze([]),duplicates:Object.freeze([]),mutations:Object.freeze([]),xpBonus:0,originCost:0,mutation:'',fate:0,wounds:0,mutationArmor:0,birth:'',lure:'',lurePath:'',basics:Object.freeze([])});
const statKeys={ws:'weaponSkill',bs:'ballisticSkill',s:'strength',t:'toughness',ag:'agility',int:'intelligence',per:'perception',wp:'willpower',fel:'fellowship'};
export const ORIGIN_BRANCHES={
  'Мир смерти':[{id:'hardened',label:'Закалённый: талант',options:[['Всё видавший','Всё видавший'],['Сопротивляемость (Токсины)','Сопротивляемость (Токсины)']]}],
  'Мир-кузница':[{id:'aptitude',label:'Годен: +3 к характеристике',options:[['ws','Ближний бой'],['bs','Дальний бой'],['s','Сила'],['t','Выносливость'],['ag','Ловкость'],['int','Интеллект'],['per','Восприятие'],['wp','Сила воли'],['fel','Товарищество']]}],
  'Аристократия':[{id:'contact',label:'Вторые связи',options:['Адептус Механикус','Администратум','Астропаты','Военные','Правительство','Преступный мир','Купцы','Экклезиархия'].map(s=>[s,s])}],
  'Нищий':[{id:'stat',label:'+3 к характеристике',options:[['ag','Ловкость'],['wp','Сила воли']]},{id:'talent',label:'Талант',options:[['Сопротивляемость (Страх)','Сопротивляемость (Страх)'],['Непримечательный','Непримечательный']]},{id:'scar',label:'1к5 очков',options:[['corruption','Порча'],['insanity','Безумие']]}],
  'Проходимец':[{id:'stat',label:'+3 к характеристике',options:[['int','Интеллект'],['per','Восприятие']]},{id:'scar',label:'1к5 очков',options:[['insanity','Безумие'],['corruption','Порча']]}],
  'Солдат удачи':[{id:'stat',label:'+5 к характеристике',options:[['ws','Ближний бой'],['bs','Дальний бой']]}],
  'Дитя веры':[{id:'stat',label:'+3 к характеристике',options:[['wp','Сила воли'],['fel','Товарищество']]}],
  'Учёный':[{id:'stat',label:'+3 к характеристике',options:[['int','Интеллект'],['fel','Товарищество']]},{id:'grant',label:'Умение или талант',options:[['logic','Логика'],['Связи (Учёные)','Связи (Учёные)']]}],
  'Баловень судьбы':[{id:'stat',label:'+3 к характеристике',options:[['ag','Ловкость'],['fel','Товарищество']]}],
  'Скверна':[{id:'path',label:'Проявление скверны',options:[['mutant','Мутант'],['madman','Безумец'],['philosopher','Опасный философ']]},{id:'madmanLoss',label:'Безумец: потеря',options:[['fel','−3 к Товариществу'],['fate','−1 очко судьбы']]}],
  'Преступление':[{id:'path',label:'Прошлое',options:[['fugitive','Беглый преступник'],['baron','Враг криминального барона'],['convicted','Судим и признан виновным']]}],
  'Отступничество':[{id:'path',label:'Отступничество',options:[['hardened','Закоренелый преступник'],['freethinker','Вольнодумец'],['oracle','Тёмный оракул']]},{id:'stat',label:'Вольнодумец: +3 к характеристике',options:[['int','Интеллект'],['per','Восприятие']]},{id:'oracleScar',label:'Тёмный оракул: 1к5+1',options:[['corruption','Порча'],['insanity','Безумие']]}],
  'Зов долга':[{id:'path',label:'Перед кем долг',options:[['throne','Трон'],['humanity','Человечество'],['dynasty','Своя династия']]},{id:'stat',label:'Человечество: +3 к характеристике',options:[['per','Восприятие'],['int','Интеллект']]}],
  'Фанатизм':[{id:'path',label:'Проявление веры',options:[['scars','Благословенные шрамы'],['conviction','Пугающая убеждённость'],['favourite','Любимец праведников']]},{id:'convictionLoss',label:'Убеждённость: потеря',options:[['fel','−5 к Товариществу'],['insanity','1к10 безумия']]}],
  'Избрание судьбой':[{id:'path',label:'Судьба',options:[['truth','Искатель истины'],['xenophile','Ксенофил'],['greatness','Обречённый на величие']]},{id:'truthEnemy',label:'Искатель истины: враг',options:[['Учёные','Учёные'],['Экклезиархия','Экклезиархия']]}],
  'Бедствие':[{id:'talent',label:'Дополнительный талант',options:[['Это просто царапина','Это просто царапина'],['Стальные нервы','Стальные нервы']]}],
  'Путешествие во тьму':[{id:'reward',label:'Знание или талант',options:[['Сопротивляемость (Страх)','Сопротивляемость (Страх)'],['forbiddenLore','Запретное знание (специализация)']]}],
  'Вендетта':[{id:'talent',label:'Талант',options:[['Крепкий орешек','Крепкий орешек'],['Паранойя','Паранойя']]}],
  'Погоня за славой':[{id:'talent',label:'Талант',options:[['Аура власти','Аура власти'],['Связи','Связи (специализация вручную)']]}],
  'Гордыня':[{id:'reward',label:'Награда',options:[['t','+3 к Выносливости'],['relic','Реликвия (1к100)']]}],
  'Властолюбие':[{id:'talent',label:'Талант',options:[['Одарённый','Одарённый (специализация вручную)'],['Связи','Связи (специализация вручную)']]}],
};
export function originBranches(actor,key){
  if(isStormChoice(actor,key))return stormBranches(actor,key);
  const value=originChoice(actor,key),selections=actor?.getFlag?.('koronus','originSelections')?.[key]||{};
  const branches=[...(OW_ROW_KEYS.includes(key)?regimentBranches(key,value):[]),...(ORIGIN_BRANCHES[value]||[]),...(key==='career'?[...careerGearBranches(value),...xenosBranches(actor),...owBranches(actor)]:[])];
  if(key==='career'&&value==='Великий астропат')for(const id of ['telepathy1','telepathy2'])branches.push({id,label:`Начальный приём Телепатии (${id==='telepathy1'?'1':'2'})`,options:[['none','Не выбирать'],...POWERS.filter(p=>p.discipline==='telepathy'&&p.cost<=200&&p.id!=='astralTelepathy').map(p=>[p.id,p.name])]});
  if(key==='career'&&value==='Эксплоратор'){
    for(const id of ['implant1','implant2'])branches.push({id,label:`Дополнительный имплант (${id==='implant1'?'1':'2'})`,options:[['none','Без дополнительного импланта'],...IMPLANTS.map(i=>[i.id,i.name])]});
    branches.push({id:'implantUpgrade',label:'Повысить качество стартового импланта',options:[['none','Оба среднего качества · 0 ОО'],['implant1Good','Первый: хорошее · 200 ОО'],['implant1Best','Первый: высшее · 400 ОО'],['implant2Good','Второй: хорошее · 200 ОО'],['implant2Best','Второй: высшее · 400 ОО']]});
  }
  return branches.map(b=>({...b,selection:selections[b.id]||'',options:b.options.map(([id,label])=>({id,label,selected:selections[b.id]===id}))}));
}
export function careerImplantCost(actor){
  if(originChoice(actor,'career')!=='Эксплоратор')return 0;
  const upgrade=actor?.getFlag?.('koronus','originSelections')?.career?.implantUpgrade||'';
  return upgrade.endsWith('Best')?400:upgrade.endsWith('Good')?200:0;
}
export function originEffects(actor){
  const storm=stormEffects(actor);
  const selection=actor?.getFlag?.('koronus','originSelections')||{};
  const home=confirmedOriginChoice(actor,'homeWorld'),birth=confirmedOriginChoice(actor,'birthright'),lure=confirmedOriginChoice(actor,'lureOfTheVoid'),trial=confirmedOriginChoice(actor,'trialsAndTravails'),ambition=confirmedOriginChoice(actor,'motivation'),career=confirmedOriginChoice(actor,'career');
  const storedMutations=actor?.getFlag?.('koronus','extraMutations');
  const extraMutations=[...new Set((Array.isArray(storedMutations)?storedMutations:[]).map(x=>x.name).filter(name=>MUTATIONS.some(m=>m.name===name)))];
  for(const name of storm.mutations)if(!extraMutations.includes(name))extraMutations.push(name);
  const navMutations=[...new Set((Array.isArray(actor?.getFlag?.('koronus','navigatorMutations'))?actor.getFlag('koronus','navigatorMutations'):[]).map(row=>row.name))];
  const mutationParameters=actor?.getFlag?.('koronus','mutationParameters')||{};
  const originMutation=actor?.getFlag?.('koronus','originMutation')?.name;
  if(extraMutations.includes('Истерзанное тело')||originMutation==='Истерзанное тело')for(const name of mutationParameters['Истерзанное тело']?.children||[])if(!extraMutations.includes(name))extraMutations.push(name);
  if(!home&&!birth&&!lure&&!trial&&!ambition&&!career&&!extraMutations.length&&!navMutations.length&&!storm.active)return EMPTY_ORIGIN;
  const selected=(row,id)=>{
    const value=selection[row]?.[id],entry=[...(ORIGIN_BRANCHES[originChoice(actor,row)]||[]),...(row==='career'?[...careerGearBranches(originChoice(actor,row)),...owBranches(actor)]:[])].find(e=>e.id===id);
    return entry?.options.some(([key])=>key===value)?value:'';
  };
  const stats={...HOME_STATS[home]},skills=[],specialities=[],talents=[];
  const addStat=(key,amount)=>{if(statKeys[key])stats[key]=(stats[key]||0)+amount;};
  const addSkill=key=>skills.push(key);
  const addTalent=name=>{if(name)talents.push({id:`origin-${talents.length}-${name}`,name,effect:'none',value:0,source:STORM_FEATURES[name]?'Сквозь шторм · Происхождение':'Происхождение',notes:CAREER_FEATURE_NOTES[name]||STORM_FEATURES[name]||XENOS_NOTES[name]||OW_NOTES[name]||OW_REGIMENT_NOTES[name]||''});};
  const applyMutation=name=>{
    addTalent(`Мутант: ${name}`);
    if(name==='Громила'){addStat('s',10);addStat('t',10);}
    if(name==='Изуродованные руки'){addStat('ws',-10);addStat('bs',-10);}
    if(name==='Здоровяк')addStat('s',10);
    if(name==='Звероподобие'){addStat('s',10);addStat('ag',10);addStat('fel',-10);}
    if(name==='Порождение тьмы'){addStat('s',-10);addStat('t',-10);}
    if(name==='Податливость')addStat('ag',10);
    if(name==='Не зная боли')addTalent('Железная челюсть');
    if(name==='Чудной'&&!Number(actor._source?.system?.psy?.rating??actor.system?.psy?.rating)&&career!=='Великий астропат'&&![...Object.values(actor.getFlag?.('koronus','talents')||{}),...Array.from(actor.items||[])].some(t=>/^пси-рейтинг/i.test(String(t.name||''))))addTalent('Пси-рейтинг (2)');
    if(name==='Трупоед')addStat('t',10);
    if(name==='Лишние руки'){addTalent('Амбидекстрия');addTalent('Парное оружие');}
  };
  if(home==='Мир смерти'){addSkill('survival');addTalent('Владение холодным оружием (Примитивное)');addTalent(selected('homeWorld','hardened'));}
  if(home==='Пустота')specialities.push(['speakLanguage','shipDialect']);
  if(home==='Мир-кузница'){
    addStat(selected('homeWorld','aptitude'),3);addTalent('Ритуал освобождения');
  }
  if(home==='Аристократия'){addTalent('Связи (Аристократия)');if(selected('homeWorld','contact'))addTalent(`Связи (${selected('homeWorld','contact')})`);}
  const b={stat:selected('birthright','stat'),talent:selected('birthright','talent'),scar:selected('birthright','scar'),grant:selected('birthright','grant')};
  if(birth==='Нищий'){addStat(b.stat,3);addTalent(b.talent);}
  if(birth==='Проходимец'){addStat(b.stat,3);addSkill('sleightOfHand');}
  if(birth==='Солдат удачи'){addStat(b.stat,5);addStat('fel',-5);addSkill('intimidate');addTalent('Быстрое выхватывание');}
  if(birth==='Дитя веры'){addStat(b.stat,3);addStat('ws',-3);addTalent('Непоколебимая вера');}
  if(birth==='Учёный'){addStat(b.stat,3);addStat('t',-3);if(b.grant==='logic')addSkill('logic');else if(b.grant)addTalent(b.grant);}
  if(birth==='Баловень судьбы'){addStat(b.stat,3);addStat('per',-3);addTalent('Декадент');}
  const path=selected('lureOfTheVoid','path');
  if(lure==='Скверна'){
    if(path==='mutant'){
      const mutation=actor?.getFlag?.('koronus','originMutation');
      if(mutation?.name)applyMutation(mutation.name);
    }
    if(path==='madman'){addStat('t',3);addTalent('Связи (Безумцы)');if(selected('lureOfTheVoid','madmanLoss')==='fel')addStat('fel',-3);}
    if(path==='philosopher'){addStat('wp',3);addTalent('Враг (Экклезиархия)');}
  }
  if(lure==='Преступление'){
    if(path==='fugitive'){addTalent('Враг (Адептус Арбитрес)');addTalent('Связи (Преступный мир)');}
    if(path==='baron'){addStat('per',3);addTalent('Враг (Преступный мир)');}
    if(path==='convicted')addStat('fel',-5);
  }
  if(lure==='Отступничество'){
    if(path==='hardened'){addTalent('Враг (Адептус Арбитрес)');addTalent('Сопротивляемость (Допросы)');addSkill('concealment');}
    if(path==='freethinker'){addStat(selected('lureOfTheVoid','stat'),3);addStat('wp',-3);addTalent('Враг (Экклезиархия)');}
    if(path==='oracle')addTalent('Тёмная душа');
  }
  if(lure==='Зов долга'){
    if(path==='throne')addStat('wp',3);
    if(path==='humanity')addStat(selected('lureOfTheVoid','stat'),3);
    if(path==='dynasty'){addStat('t',-3);addTalent('Соперник (Династия вольного торговца)');}
  }
  if(lure==='Фанатизм'){
    if(path==='conviction'){addStat('wp',5);if(selected('lureOfTheVoid','convictionLoss')==='fel')addStat('fel',-5);}
    if(path==='favourite'){addStat('fel',5);addStat('t',-5);addTalent('Связи (Экклезиархия)');}
  }
  if(lure==='Избрание судьбой'){
    if(path==='truth'){addStat('wp',-3);addTalent('Дальновидность');const enemy=selected('lureOfTheVoid','truthEnemy');if(enemy)addTalent(`Враг (${enemy})`);}
  }
  if(trial==='Бедствие'){addTalent('Чуткий сон');addTalent(selected('trialsAndTravails','talent'));}
  if(trial==='Потеря корабля'){addTalent('Тёмная душа');addSkill('survival');}
  if(trial==='Путешествие во тьму'&&selected('trialsAndTravails','reward')==='Сопротивляемость (Страх)')addTalent('Сопротивляемость (Страх)');
  if(trial==='Вендетта'){addTalent(selected('trialsAndTravails','talent'));addSkill('inquiry');}
  if(ambition==='Гордыня'&&selected('motivation','reward')==='t')addStat('t',3);
  if(ambition==='Погоня за славой'&&selected('motivation','talent')==='Аура власти')addTalent('Аура власти');
  if(lure==='Зов долга'&&path==='throne'){
    const wp=actor._source?.system?.characteristics?.willpower||actor.system.characteristics?.willpower;
    if(wp&&Number(wp.base)+Number(wp.advance)+Number(wp.modifier)+(stats.wp||0)>=40)addTalent('Броня презрения');
  }
  const xenos=xenosEffects(actor);
  for(const [key,value] of Object.entries(xenos.stats))addStat(key,value);
  for(const grant of xenos.skills){if(grant.includes('.'))specialities.push(grant.split('.'));else addSkill(grant);}
  for(const name of xenos.talents)addTalent(name);
  const ow=owEffects(actor);
  for(const [key,value] of Object.entries(ow.stats))addStat(key,value);
  for(const grant of ow.skills){if(grant.includes('.'))specialities.push(grant.split('.'));else addSkill(grant);}
  for(const name of ow.talents)addTalent(name);
  const reg=regimentEffects(actor);
  for(const [key,value] of Object.entries(reg.stats))addStat(key,value);
  for(const grant of reg.skills){if(grant.includes('.'))specialities.push(grant.split('.'));else addSkill(grant);}
  for(const name of [...reg.talents,...reg.features])addTalent(name);
  for(const skill of CAREER_GRANTS[career]?.skills||[])addSkill(skill);
  for(const speciality of CAREER_GRANTS[career]?.specialities||[])specialities.push(speciality);
  for(const talent of CAREER_GRANTS[career]?.talents||[])addTalent(talent);
  if(career==='Архимилитант'&&selected('career','masterWeapon'))addTalent(`Знаток оружия (${selected('career','masterWeapon')})`);
  if(career==='Пустотный волк'&&VOID_MASTER[selected('career','master')])addTalent(VOID_MASTER[selected('career','master')]);
  if(career==='Навигатор'&&NAVIGATOR_HOUSES[selected('career','house')]){
    const house=selected('career','house');addTalent(`Родословная навигатора (${NAVIGATOR_HOUSES[house]})`);
    if(house==='nomad')addTalent('Одарённый (Навигация (Варп))');
  }
  for(const name of extraMutations)if(name!==actor?.getFlag?.('koronus','originMutation')?.name||lure!=='Скверна'||path!=='mutant')applyMutation(name);
  for(const name of [...extraMutations,originMutation].filter(Boolean))if(mutationParameters[name]?.talent)addTalent(mutationParameters[name].talent);
  if(extraMutations.includes('Лишние руки')||originMutation==='Лишние руки'){addTalent('Парное оружие (Рукопашная)');addTalent('Парное оружие (Стрельба)');}
  for(const name of navMutations)addTalent(`Мутация навигатора: ${name}`);
  if(navMutations.includes('Многосуставчатые конечности')){
    if(Number(actor._source?.system?.skills?.contortionist?.advance??actor.system.skills?.contortionist?.advance)>0)addTalent('Одарённый (contortionist)');else addSkill('contortionist');
  }
  for(const [key,value] of Object.entries(storm.stats))addStat(key,value);
  for(const grant of storm.skills){if(grant.includes('.'))specialities.push(grant.split('.'));else addSkill(grant);}
  for(const talent of storm.talents)addTalent(talent);
  const native=[...Object.values(actor.getFlag?.('koronus','talents')||{}),...Array.from(actor.items||[]).filter(item=>item.type==='talent')];
  const keyOf=name=>String(name||'').toLowerCase().replaceAll('ё','е').replace(/\s+/g,' ').trim();
  const seen=new Set(native.map(t=>keyOf(t.name))),ordinals=new Map(),finalTalents=[],duplicates=[];
  const choices=actor.getFlag?.('koronus','originDuplicateChoices')||{},giftedOptions=giftedSkillOptions(actor);
  const mixedOrigin=isOwCareer(career)&&mixedCreation();
  let xpBonus=0;
  for(const talent of talents){
    const key=keyOf(talent.name),ordinal=(ordinals.get(key)||0)+1;ordinals.set(key,ordinal);
    if(!seen.has(key)){seen.add(key);finalTalents.push(talent);continue;}
    // Смешанное создание (два родных мира): один и тот же талант от двух строк пути выдаётся один раз, обмен повтора не предлагается.
    if(mixedOrigin&&ordinal>1&&!native.some(t=>keyOf(t.name)===key))continue;
    const id=`t_${key.replace(/[^a-zа-я0-9]+/gu,'_').slice(0,70)}_${ordinal}`;
    const choice=choices[id]?.choice||'',skill=choices[id]?.skill||'';
    duplicates.push({id,name:talent.name,choice,skill});
    if(choice==='xp')xpBonus+=50;
    if(choice==='gifted'&&giftedOptions.some(option=>option.value===skill))finalTalents.push({id:`origin-gifted-${id}`,name:`Одарённый (${skill})`,effect:'none',value:0,source:'Обмен повторного таланта происхождения'});
  }
  const careerCost=career==='Эксплоратор'?careerImplantCost(actor):0;
  const originCost=(lure?originRewardCost(actor):0)+careerCost+storm.cost;
  const mutation=lure==='Скверна'&&path==='mutant'?actor?.getFlag?.('koronus','originMutation')?.name:'';
  const mutations=[...new Set([mutation,...extraMutations].filter(Boolean))];
  return {storm,basics:homeBasics(home),stats:Object.fromEntries(Object.entries(stats).filter(([key])=>statKeys[key]).map(([key,value])=>[statKeys[key],value])),skills,specialities,talents:finalTalents,duplicates,xpBonus,originCost,mutation,mutations,
    fate:storm.fate+(ambition==='Алчность'?1:0)-(trial==='Потеря корабля'?1:0)
      +(lure==='Избрание судьбой'&&path==='greatness'?1:0)
      -(lure==='Скверна'&&path==='madman'&&selected('lureOfTheVoid','madmanLoss')==='fate'?1:0),
    wounds:(ambition==='Тяга к испытаниям'?1:0)+mutations.filter(name=>['Не зная боли','Здоровяк','Червь','Раздутое тело'].includes(name)).length*5+(navMutations.includes('Раздутое тело')?5:0),
    mutationArmor:mutations.includes('Прочная шкура')?2:0,
    birth,lure,lurePath:path};
}
/** 0.133.0: судьба по пути персонажа — Only War (табл. 3-13) или родной мир Rogue Trader. */
export function originFate(actor,roll){return owPath(actor)?owFate(roll):homeFate(originChoice(actor,'homeWorld'),roll);}
export function homeFate(home,roll){
  if(!Number.isInteger(roll)||roll<1||roll>10)return null;
  if(STORM_HOMES[home])return STORM_HOMES[home].fate.find(([max])=>roll<=max)?.[1]??null;
  if(home==='Мир смерти')return roll<=5?2:3;
  if(home==='Пустота')return roll<=5?3:4;
  if(home==='Мир-кузница')return roll<=5?2:roll<=9?3:4;
  if(home==='Мир-улей')return roll<=5?2:roll<=8?3:4;
  if(home==='Имперский мир')return roll<=8?3:4;
  if(home==='Аристократия')return roll<=3?2:roll<=9?3:4;
  return null;
}
export function initialWounds(actor,die){
  if(!Number.isInteger(die)||die<1||die>5)throw Error('Результат 1к5 должен быть от 1 до 5.');
  // 0.133.0: Only War — раны специальности + 1к5 + поправка родного мира полка.
  if(owPath(actor)){const home=confirmedOriginChoice(actor,'owHome'),c=originChoice(actor,'career');
    if(!OW_HOMES[home])throw Error('Сначала подтвердите родной мир полка.');
    return OW_CAREERS[c].wounds+die+(OW_HOMES[home].wounds||0);}
  // Раны ксеноса зависят от расы, а не от родного мира: подходит и ещё не подтверждённая карьера.
  const home=confirmedOriginChoice(actor,'homeWorld'),career=xenosCareer(actor)||xenosCareer(actor,{draft:true});
  if(!career&&!(home in HOME_WOUND_BONUS))throw Error('Сначала подтвердите родной мир.');
  const t=actor.system.characteristics.toughness;
  const toughness=Math.floor(((Number(t.base)||0)+(Number(t.advance)||0)+(Number(t.modifier)||0))/10);
  const kindred=actor.getFlag?.('koronus','originSelections')?.career?.kindred;
  const initialToughness=career==='Круут-наёмник'&&kindred==='Гибриды зеленокожих'?Math.floor(((Number(t.base)||0)+(Number(t.advance)||0)+(Number(t.modifier)||0)-10)/10):toughness;
  const ow=originChoice(actor,'career');
  return 2*initialToughness+die+(career==='Круут-наёмник'?3:career==='Орксар'?1:career==='Воин Огня тау'?2:career==='Чудила'?0:HOME_WOUND_BONUS[home])+(confirmedOriginChoice(actor,'motivation')==='Тяга к испытаниям'?1:0)+(isOwCareer(ow)?OW_CAREERS[ow].woundBonus||0:0);
}
