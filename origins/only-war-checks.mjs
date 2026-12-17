// 0.138.0: условные модификаторы Only War, которые меняют проверки персонажа.
// Родной мир и недостаток полка («Молот Императора», «Щит Человечества») — флажки в диалоге броска и штрафы, которые видны из листа без вопросов.
// Всё, что зависит от оружия, цели в бою, снабжения или решения ведущего, остаётся текстом особенности.
import {confirmedOriginChoice} from './catalog.mjs';

const SOCIAL_SKILLS=new Set(['barter','charm','command','commerce','deceive','inquiry','interrogation','intimidate']);
const social=q=>q.social===true||SOCIAL_SKILLS.has(q.skill)||(!q.skill&&q.stat==='fel');
const fel=q=>q.stat==='fel';
const skillIn=(...k)=>q=>k.includes(q.skill);
const trainedIn=(actor,q)=>{const rec=actor?.system?.skills?.[q.skill];return Number((q.speciality?rec?.specialities?.[q.speciality]:rec)?.advance)>0;};

/** Флажки: ставит игрок, когда ситуация из книги действительно возникла. */
export const OW_CHECK_RULES=Object.freeze([
  {row:'owHome',name:'Аристократия',id:'owLowborn',label:'Долг и честь: общение с неблагородными',value:-10,when:skillIn('charm','inquiry','deceive')},
  {row:'owHome',name:'Аристократия',id:'owNobles',label:'Долг и честь: знать или власти, официальная обстановка',value:10,when:skillIn('charm','inquiry','deceive')},
  {row:'owHome',name:'Мир смерти',id:'owDeathFormal',label:'Недоверие к чужакам: официальная обстановка',value:-10,when:social},
  {row:'owHome',name:'Агромир',id:'owFarm',label:'Едины с землёй: домашние животные или съедобные растения',value:10,when:skillIn('commonLore','scholasticLore','survival','trade')},
  {row:'owHome',name:'Агромир',id:'owVsDeceive',label:'Слепы к ужасам: проверка против «Обмана»',value:-10,when:skillIn('scrutiny')},
  {row:'owHome',name:'Мир-кузница',id:'owOutsiders',label:'Окружённые машинами: собеседник не из кузниц и не посвящённый Механикус',value:-10,when:social},
  {row:'owHome',name:'Миры-Станки',id:'owOutsiders',label:'Окружённые машинами: собеседник не из Станков и не посвящённый Механикус',value:-10,when:social},
  {row:'owHome',name:'Мир-фронтир',id:'owUnfamiliarSuperior',label:'Недоверие к вышестоящим: незнакомое начальство',value:-20,when:social},
  {row:'owHome',name:'Шахтёрская колония',id:'owUnderground',label:'Туннельные крысы: под землёй',value:10,when:q=>q.skill==='awareness'||(q.skill==='navigation'&&q.speciality==='surface')},
  {row:'owHome',name:'Шахтёрская колония',id:'owBrightLight',label:'Непривычны к свету: яркий дневной или мощный искусственный свет (без защиты глаз)',value:-10,when:q=>q.stat==='per'||q.skill==='awareness'},
  {row:'owHome',name:'Постапокалиптический мир',id:'owScavenge',label:'Изобретательные: добыть еду и воду',value:10,when:skillIn('survival')},
  {row:'owHome',name:'Постапокалиптический мир',id:'owLowTechRepair',label:'Изобретательные: починить или смастерить низкотехнологичное',value:10,when:skillIn('techUse')},
  {row:'owHome',name:'Пустота',id:'owNonVoid',label:'Зловещие: собеседник рождён не в пустоте',value:-10,when:social},
  {row:'owDrawback',name:'Культ рыцарства',id:'owHonor',label:'Кодекс чести: состязание «Проницательности» против «Обмана»',value:-10,when:skillIn('scrutiny')},
  {row:'owDrawback',name:'Недостойные доверия',id:'owBadRep',label:'Дурная репутация: другие полки, Муниторум, должностные лица',value:-10,when:fel},
  {row:'owDrawback',name:'Неумелое командование',id:'owFoolsCommand',label:'Приказы дураков: «Командование» в бою',value:-10,when:skillIn('command')},
  {row:'owDrawback',name:'Приговоренные',id:'owNoRedemption',label:'Без надежды на искупление: другие полки, свои командиры, Муниторум, должностные лица',value:-20,when:fel},
  {row:'owDrawback',name:'Вольнодумцы',id:'owEcclesiarchy',label:'В тени света Императора: представитель Экклезиархии',value:-10,when:social},
  {row:'owDrawback',name:'Призывники',id:'owConscripts',label:'Недобровольцы: «Командование» над членами своего полка',value:-10,when:skillIn('command')},
]);

const confirmed=(actor,row)=>confirmedOriginChoice(actor,row);

export function owCheckOptions(actor,q={}){
  const seen=new Set(),out=[];
  for(const r of OW_CHECK_RULES){
    if(confirmed(actor,r.row)!==r.name||!r.when(q)||seen.has(r.id))continue;
    seen.add(r.id);out.push({id:r.id,label:r.label,value:r.value});
  }
  return out;
}

export function owCheckEffects(actor,q={}){
  const out=[];
  const add=(value,sourceName,id)=>out.push({type:'modifier',stat:q.stat,skill:q.skill,value,source:'origin:regiment',sourceName,definitionId:`ow:${id}:${out.length}`,stackableWithOthers:true});
  const home=confirmed(actor,'owHome'),drawback=confirmed(actor,'owDrawback');
  for(const r of OW_CHECK_RULES)if(q[r.id]&&confirmed(actor,r.row)===r.name&&r.when(q)&&!out.some(e=>e.definitionId.startsWith(`ow:${r.id}:`)))add(r.value,`${r.name} · ${r.label.split(':')[0]}`,r.id);
  // Штрафы без вопроса: условие видно по листу.
  if(home==='Имперский мир'&&q.skill==='forbiddenLore')add(-5,'Имперский мир · Блаженное неведение','ignorance');
  if(home==='Мир-храм'&&q.skill==='forbiddenLore')add(-10,'Мир-храм · Добродетельное неведение','virtuousIgnorance');
  if(['Дикий мир','Феодальный мир'].includes(home)&&(q.skill==='techUse'||q.skill==='medicae'||(q.skill==='commonLore'&&q.speciality==='tech'))&&!trainedIn(actor,q))add(-10,`${home} · Сторонящиеся машинных духов`,'machineSpirits');
  if(drawback==='Призывники'&&q.stat==='wp')add(-10,'Призывники · Недобровольцы','conscriptWill');
  return out;
}
