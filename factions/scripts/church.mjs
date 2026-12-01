// Связи с Экклезиархией (вера, храмы, чудеса) и Инквизицией (подозрение) — по согласованным спецификациям
// claude/relations-spec-ecclesiarchy.md и claude/relations-spec-inquisition.md. Чистые функции над данными фракции.
import {relationOf,FACTION_BY_KEY,RELATION_FACTIONS} from './relations.mjs';

const lvl=(d,k)=>relationOf(d||{},k).level;
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));

// ================= Экклезиархия =================
export const FAITH_MAX=30;
export const ecclLevel=d=>lvl(d,'ecclesiarchy');
/** Лимит веры: 5 за храм + 5 за каждый положительный уровень отношений, не больше 30. */
export const faithLimit=(d,temples=0)=>Math.min(FAITH_MAX,5*Math.max(0,Number(temples)||0)+5*Math.max(0,ecclLevel(d)));
export const faithOf=d=>Math.max(0,Number(d?.church?.faith)||0);
export const excommunicated=d=>ecclLevel(d)<=-3;
/** Изменить веру. deed — поступок (на −1 вдвое меньше). Не выше лимита, не ниже 0; при отлучении всегда 0. */
export function addFaith(d,n,{temples=0,deed=false}={}){
  d.church??={};
  if(excommunicated(d)){d.church.faith=0;return 0;}
  let v=Number(n)||0;if(deed&&v>0&&ecclLevel(d)===-1)v=Math.floor(v/2);
  const cur=faithOf(d);d.church.faith=v>=0?Math.max(cur,Math.min(faithLimit(d,temples),cur+v)):Math.max(0,cur+v);
  return d.church.faith;
}
export function setFaith(d,v,{temples=0}={}){d.church??={};d.church.faith=excommunicated(d)?0:clamp(Math.trunc(Number(v)||0),0,FAITH_MAX);return d.church.faith;}
/** Доход веры за цикл: +1 за храм (при отлучении храмы веры не дают). */
export function cycleFaith(d,temples){if(excommunicated(d)||!temples)return 0;const before=faithOf(d);addFaith(d,temples,{temples});return faithOf(d)-before;}
/** Мораль армий от Экклезиархии: −1 даёт −5%, пока веры меньше 10. */
export const ecclMoralePct=d=>ecclLevel(d)===-1&&faithOf(d)<10?-5:0;
/** −2: враги получают +10 к тестам героев на землях династии. */
export const unblessed=d=>ecclLevel(d)<=-2;
/** +3: «Святой мир» — чужие армии на землях с храмом теряют 10% хитов за ход. */
export const holyPeace=d=>ecclLevel(d)>=3;

export const MIRACLES=[
  {id:'act',tier:1,cost:5,name:'Акт веры',text:'Переброс проваленного теста героя на карте.',target:'none'},
  {id:'bless',tier:1,cost:3,name:'Благословение воинов',text:'+10% морали армии в следующей битве.',target:'army',auto:'morale'},
  {id:'banish',tier:1,cost:3,name:'Изгнание скверны',text:'Снять отрицательное знамение с армии.',target:'army',auto:'omen'},
  {id:'martyrs',tier:2,cost:7,name:'Мученики',text:'Армия восстанавливает 20% хитов.',target:'army',auto:'heal'},
  {id:'militia',tier:2,cost:5,name:'Ополчение верующих',text:'2 отряда фратерис милиции в армию на следующую битву.',target:'army',auto:'militia'},
  {id:'fury',tier:2,cost:10,name:'Священная ярость',text:'+1d3 урона по Хаосу на каждую атаку, до первой победы над Хаосом.',target:'army',auto:'effect'},
  {id:'relic',tier:3,cost:12,name:'Святая реликвия',text:'+10% к итоговому урону каждой атаки (вниз: 22 → +2), до конца цикла.',target:'none'},
  {id:'crusade',tier:3,cost:20,name:'Святой поход',text:'Армия или город (свой регион): 10 дешёвых отрядов фанатиков-рукопашников на один бой — с армией в её следующей битве, с городом при защите столицы.',target:'armyOrCity',auto:'fanatics'},
  {id:'miracle',tier:3,cost:30,name:'Чудо',text:'Ведущий даёт оружию или броне особенность «Священное»; или «Проявление Императора» — раз за игру, вредит только злу.',target:'none'},
];
export const MIRACLE_BY_ID=Object.fromEntries(MIRACLES.map(m=>[m.id,m]));
export const TIER_LABELS={1:'слабое',2:'среднее',3:'высшее'};
/** Почему чудо недоступно (или '' — доступно). */
export function miracleBlock(d,id){
  const m=MIRACLE_BY_ID[id];if(!m)return 'Неизвестное чудо.';
  const l=ecclLevel(d);if(l<m.tier)return `Нужны отношения с Экклезиархией не ниже +${m.tier}.`;
  if(faithOf(d)<m.cost)return `Нужно ${m.cost} веры, есть ${faithOf(d)}.`;
  return '';
}
export function spendFaith(d,id){const why=miracleBlock(d,id);if(why)throw new Error(why);d.church.faith=faithOf(d)-MIRACLE_BY_ID[id].cost;return MIRACLE_BY_ID[id];}
/** Победа над Хаосом: +2 веры Экклезиархии или −1 подозрения Инквизиции. */
export function dedicateVictory(d,to,{temples=0}={}){
  if(to==='ecclesiarchy'){const b=faithOf(d);addFaith(d,2,{temples,deed:true});return `Победа посвящена Экклезиархии: вера ${b} → ${faithOf(d)}.`;}
  const r=changeSuspicion(d,-1,'победа над Хаосом посвящена Инквизиции');return r.lines.join(' ');
}

// ================= Инквизиция =================
export const SUSPICION_MIN=-10,SUSPICION_MAX=10;
export const inqEnabled=d=>d?.inquisition?.enabled??((d?.factionType||'rogue-trader')==='rogue-trader');
export const suspicionOf=d=>clamp(Math.trunc(Number(d?.inquisition?.suspicion)||0),SUSPICION_MIN,SUSPICION_MAX);
/** Сила эффектов: при положительных отношениях — −П (только при отрицательном П), при отрицательных — +П (только при положительном). */
export function strengthOf(d){
  if(!inqEnabled(d))return 0;const l=lvl(d,'inquisition'),p=suspicionOf(d);
  if(l>0&&p<0)return -p;if(l<0&&p>0)return p;return 0;
}
/**
 * Изменить подозрение (с триггерами). Возвращает {lines}.
 * П ≥ +4 → отношения с Инквизицией не выше −1; П = +10 → −3. Отношения +1 хотя бы раз — вечная отметка «связь с Инквизицией».
 */
export function changeSuspicion(d,delta,why=''){
  const lines=[];if(!inqEnabled(d))return {lines};
  d.inquisition??={};const before=suspicionOf(d),after=clamp(before+Math.trunc(Number(delta)||0),SUSPICION_MIN,SUSPICION_MAX);
  d.inquisition.suspicion=after;
  if(after!==before)lines.push(`Подозрение Инквизиции ${before>0?'+':''}${before} → ${after>0?'+':''}${after}${why?` (${why})`:''}.`);
  lines.push(...inqTriggers(d));
  return {lines};
}
export function setSuspicion(d,v){d.inquisition??={};d.inquisition.suspicion=clamp(Math.trunc(Number(v)||0),SUSPICION_MIN,SUSPICION_MAX);return inqTriggers(d);}
function inqTriggers(d){
  const out=[],p=suspicionOf(d),r=relationOf(d,'inquisition');
  if(relationOf(d,'inquisition').level>=1&&!d.inquisition?.marked){d.inquisition={...(d.inquisition||{}),marked:true};out.push('Династия получает отметку «связь с Инквизицией».');}
  const set=v=>{d.relations={...(d.relations||{}),inquisition:{...(d.relations?.inquisition||{}),level:v}};};
  if(p>=10&&r.level>-3){set(-3);out.push('Подозрение +10: отношения с Инквизицией падают до −3.');}
  else if(p>=4&&r.level>-1){set(-1);out.push('Подозрение +4 и выше: отношения с Инквизицией падают до −1.');}
  return out;
}
const XENOS=RELATION_FACTIONS.filter(f=>f.group==='xenos').map(f=>f.key);
const CHAOS=['chaos','traitorAstartes','darkMechanicum'];
/**
 * Автоматические триггеры на смену отношений (до → после): П1 — связь или плюс с Хаосом / Предателями / Тёмным Механикумом
 * появилась заново: +2; П3 — отношения с ксеносами впервые дошли до +2: +1 за фракцию. Экклезиархия −3 — вера сгорает,
 * Инквизиция −1 (один раз). Инквизиция +3 — защищённая имперская фракция не падает ниже порога.
 */
export function relationChangeEffects(before,after){
  const lines=[];
  if(inqEnabled(after)){
    for(const k of CHAOS){const was=relationOf(before,k),now=relationOf(after,k);if(!(was.link||was.level>0)&&(now.link||now.level>0))lines.push(...changeSuspicion(after,2,`связь с «${FACTION_BY_KEY[k].name}»`).lines);}
    after.inquisition??={};const seen=new Set(after.inquisition.xenosPlus||[]);
    for(const k of XENOS)if(relationOf(after,k).level>=2&&!seen.has(k)){seen.add(k);lines.push(...changeSuspicion(after,1,`отношения с «${FACTION_BY_KEY[k].name}» +2`).lines);}
    after.inquisition.xenosPlus=[...seen];
  }
  if(ecclLevel(before)>-3&&ecclLevel(after)<=-3){
    if(faithOf(after))lines.push(`Отлучение: вера сгорает (${faithOf(after)} → 0).`);after.church={...(after.church||{}),faith:0};
    if(!after.church.excomInq){after.church.excomInq=true;const l=relationOf(after,'inquisition').level;
      after.relations={...(after.relations||{}),inquisition:{...(after.relations?.inquisition||{}),level:Math.max(-3,l-1)}};lines.push('Отлучение: отношения с Инквизицией −1.');}
  }
  // Друг-инквизитор (+3): выбранная имперская фракция не падает ниже порога.
  const prot=after.inquisition?.protected,floor=protectedFloor(after);
  if(prot&&floor!=null&&relationOf(after,prot).level<floor){after.relations[prot]={...(after.relations[prot]||{}),level:floor};lines.push(`Друг-инквизитор: отношения с «${FACTION_BY_KEY[prot]?.name}» не ниже ${floor>0?'+':''}${floor}.`);}
  lines.push(...inqTriggers(after));
  return lines;
}
/** Порог защищённой фракции по силе С: 5–6 → 0, 7–8 → +1, 9–10 → +2; меньше 5 — нет защиты. */
export function protectedFloor(d){if(lvl(d,'inquisition')<3)return null;const s=strengthOf(d);return s>=9?2:s>=7?1:s>=5?0:null;}
/** Мораль армий от Инквизиции: +1 → +С%, −1 → −С%. Вместе с Экклезиархией. */
export function factionMoralePct(d){const l=lvl(d,'inquisition'),s=strengthOf(d);return (l>=1?s:l<=-1?-s:0)+ecclMoralePct(d);}
/** +2: +С к тестам героев на «Устрашение». */
export const inqTerrorBonus=d=>lvl(d,'inquisition')>=2?strengthOf(d):0;
/** −2: инициатива армий −С; другие видят размеры армий. */
export const inqInitiative=d=>lvl(d,'inquisition')<=-2?-strengthOf(d):0;
export const inqExposed=d=>lvl(d,'inquisition')<=-2&&strengthOf(d)>0;
/** −3: конфискация — снабжение цикла −1,5 × С% (до −15%). */
export const inqConfiscationPct=d=>lvl(d,'inquisition')<=-3?-Math.min(15,Math.round(1.5*strengthOf(d))):0;
/** Герой применил «Шёпот», «Разложение», «Скрап-код» или «Восстание» — П4: +1. */
export const SUSPICIOUS_ACTIONS=['whisper','corrupt','scrapcode','uprising'];
/** Пожертвование Экклезиархии (Н1): 50 снабжения, −1 подозрения, раз за цикл (номер цикла — снаружи). */
export const DONATION_COST=50;
export function donate(d,cycle){
  if(d?.church?.donatedCycle===cycle)throw new Error('Пожертвование уже было в этом цикле.');
  const have=Number(d?.resources?.supplyPoints)||0;if(have<DONATION_COST)throw new Error(`Нужно ${DONATION_COST} снабжения, есть ${have}.`);
  d.resources={...(d.resources||{}),supplyPoints:Math.round((have-DONATION_COST)*100)/100};d.church={...(d.church||{}),donatedCycle:cycle};
  return changeSuspicion(d,-1,'пожертвование Экклезиархии').lines;
}

/** Данные карточек «Экклезиархия» и «Инквизиция» во вкладке отношений. */
export function churchView(d,{temples=0}={}){
  const l=ecclLevel(d);
  const lim=faithLimit(d,temples);
  return {faith:faithOf(d),limit:lim,faithPct:lim?Math.min(100,Math.round(100*faithOf(d)/lim)):0,suspPct:(suspicionOf(d)+10)*5,temples,excommunicated:excommunicated(d),moralePct:ecclMoralePct(d),
    miracles:MIRACLES.map(m=>({...m,tierLabel:TIER_LABELS[m.tier],open:l>=m.tier,block:miracleBlock(d,m.id)})),
    inq:{enabled:inqEnabled(d),suspicion:suspicionOf(d),strength:strengthOf(d),marked:!!d?.inquisition?.marked,protected:d?.inquisition?.protected||'',
      protectedName:FACTION_BY_KEY[d?.inquisition?.protected]?.name||'',floor:protectedFloor(d),morale:lvl(d,'inquisition')>=1||lvl(d,'inquisition')<=-1?factionMoralePct(d)-ecclMoralePct(d):0,
      terror:inqTerrorBonus(d),initiative:inqInitiative(d),exposed:inqExposed(d),confiscation:inqConfiscationPct(d),
      imperial:RELATION_FACTIONS.filter(f=>f.group==='imperium'&&f.key!=='inquisition').map(f=>({key:f.key,name:f.name,selected:f.key===d?.inquisition?.protected}))}};
}
