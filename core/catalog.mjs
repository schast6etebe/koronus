import {STORM_SPECIALITIES} from '../origins/storm-catalog.mjs';
import {TAU_SPECIALITIES} from '../origins/tau-specialities.mjs';
import {CATALOG, LANGUAGE_NAMES, DRIVE_NAMES} from '../character/scripts/skills-catalog.mjs';
import {STAT_KEYS} from '../character/scripts/progression.mjs';
import {ORIGIN_FIELDS} from '../character/scripts/edits.mjs';

const governing={
 per:'awareness scrutiny search psyniscience tracking',
 fel:'barter charm command deceive disguise inquiry blather commerce performer',
 t:'carouse',s:'climb intimidate swim',wp:'interrogation invocation',
 ag:'concealment contortionist dodge silentMove acrobatics shadowing sleightOfHand drive pilot',
 int:'evaluate gamble logic chemUse demolitions literacy medicae security survival techUse wrangling speakLanguage navigation secretTongue ciphers trade commonLore scholasticLore forbiddenLore'
};
const specialties={speakLanguage:Object.keys(LANGUAGE_NAMES),drive:Object.keys(DRIVE_NAMES),
 navigation:['surface','stellar','warp'], pilot:['personal','flyers','spacecraft'], performer:['singer','dancer','storyteller'],
 secretTongue:['rogueTrader','underdeck','military'],ciphers:['rogueTrader','underworld'],
 trade:['armourer','explorator','shipwright'],commonLore:['imperium','imperialNavy','war','orks','navisNobilite'],
 scholasticLore:['astromancy','beasts','philosophy'],forbiddenLore:['daemonology','warp','xenos','navigators']};
for(const [key,entries] of Object.entries(STORM_SPECIALITIES))specialties[key]=[...new Set([...(specialties[key]||[]),...Object.keys(entries)])];
for(const [key,entries] of Object.entries(TAU_SPECIALITIES))specialties[key]=[...new Set([...(specialties[key]||[]),...Object.keys(entries)])];
const keyed=(keys,value)=>Object.fromEntries(keys.map(key=>[key,value(key)]));
export function explorer(){
 return {
  characteristics:keyed(Object.values(STAT_KEYS),()=>({base:25,advance:0,modifier:0})),
  skills:Object.fromEntries(CATALOG.map(({key,name})=>{
   const stat=Object.keys(governing).find(s=>governing[s].split(' ').includes(key));
   if(!stat)throw Error('Missing characteristic: '+key);
   return [key,{label:name,characteristic:stat,selectedCharacteristic:stat,characteristics:Object.keys(STAT_KEYS),
    advance:0,modifier:0,isSpecialist:!!specialties[key],specialities:keyed(specialties[key]||[],()=>({advance:0,taken:false}))}];
  })),
  bio:{notes:'',originPath:keyed(ORIGIN_FIELDS.map(([k])=>k),()=>({value:''}))},
  wounds:{value:10,max:10},fatigue:{value:0},fate:{value:2,max:2},insanity:0,corruption:0,psy:{rating:0},experience:{total:5000,used:4500}
 };
}
// Field specifications drive both Foundry data models and their editors.
export const records={
 vehicle:{kind:["Тип машины","Наземная"],integrity:["Структурная целостность",20],front:["Лобовая броня",18],side:["Бортовая броня",12],rear:["Кормовая броня",8],handling:["Манёвренность",0],speed:["Тактическая скорость",12],capacity:["Вместимость и груз",""],notes:["Экипаж, вооружение и повреждения",""]},
 voidship:{hull:['Прочность корпуса',35],armor:['Броня',16],shields:['Щиты за ход',1],crew:['Численность экипажа, %',100],morale:['Мораль',100],rating:['Подготовка экипажа',30],detection:['Обнаружение',0],handling:['Манёвренность',0],speed:['Скорость, VU',5],space:['Вместимость корпуса',40],power:['Мощность плазмореактора',45],notes:['Офицеры, повреждения и ремонт','']},
 colony:{kind:['Тип колонии',''],size:['Размер (1–10)',1],adjustment:['Поправка к прибыли',0],complacency:['Удовлетворённость',2],order:['Порядок',1],productivity:['Производительность',1],piety:['Благочестие',1],governor:['Наместник',''],notes:['Инфраструктура и события','']},
 endeavour:{required:['Необходимо очков достижения',900],reward:['Награда в факторе прибыли',1],notes:['Заказчик, условия и последствия','']},
 unit:{notes:['Заметки командира','']},
 component:{power:['Потребление мощности',0],space:['Занимаемое место',1],notes:['Слот, повреждения, эффекты','']},
 objective:{theme:['Тема','Торговля'],points:['Заработано очков достижения',0],notes:['Условия и ход выполнения','']},
 battery:{strength:['Сила батареи',3],bonus:['Модификатор урона к 1к10',2],range:['Дальность, VU',6],crit:['Порог критического попадания',4],notes:['Дуга огня и свойства','']},
 talent:{activation:['Применение способности','passive'],effect:['Автоматический эффект','none'],value:['Величина эффекта',0],notes:['Эффект и условия','']},trait:{activation:['Применение способности','passive'],notes:['Эффект и условия','']},psychicpower:{notes:['Фокус, дистанция, поддержание и эффект','']},navigatorpower:{notes:['Ступень, проверка и эффект','']},gear:{notes:['Описание, количество и вес','']}
};
export const actorTypes={acolyte:'Исследователь',vehicle:'Машина',npc:'Персонаж ведущего',voidship:'Пустотный корабль',endeavour:'Предприятие',colony:'Колония',unit:'Тактический отряд'};
export const itemTypes={component:'Корабельный компонент',battery:'Макробатарея',objective:'Цель предприятия',talent:'Талант',trait:'Черта',psychicpower:'Психическая техника',navigatorpower:'Сила навигатора',gear:'Снаряжение'};
export const explorerFields={'wounds.value':'Текущие раны (остаток)','wounds.max':'Базовый максимум ран (без таланта)','fate.value':'Очки судьбы','fate.max':'Максимум судьбы','experience.total':'Всего опыта','experience.used':'Потрачено опыта','psy.rating':'Пси-рейтинг'};

