import {createEventLog,registerFeatureAction,serial} from '../weapons/runtime.mjs';
import {effectiveStat,modifiersFor,requireResolved} from '../features/model.mjs';
import {test} from '../core/rules.mjs';
import {insanityBand,GRADES,GRADE_MODIFIER,DISORDER_THRESHOLDS,NEXT_GRADE,DISORDER_BY_ID,traumaRow,XP_PER_POINT} from './catalog.mjs';
import {insanityFlag} from './effects.mjs';
import {insanityPatch,insanitySource} from './points.mjs';

const uid=()=>globalThis.foundry?.utils?.randomID?.(8)??Math.random().toString(36).slice(2,10);
const cleanText=(value,max=60)=>String(value??'').replace(/[<>]/g,'').replace(/\s+/g,' ').trim().slice(0,max);
const sign=n=>n>0?`+${n}`:`${n}`;
const now=()=>Number(globalThis.game?.time?.worldTime);

export const emptyInsanityState=()=>({pending:[],history:[],disorders:[],traumas:[],disorderThresholds:[],highest:0,playerChoose:false});
export function insanityState(actor){
 const saved=insanityFlag(actor);
 return {...emptyInsanityState(),...structuredClone(saved)};
}
/** Степень безумия по книге: после снятия очков за опыт она не снижается (поэтому берём наибольшее достигнутое). */
export function insanityDegree(actor){
 const state=insanityState(actor);
 return insanityBand(Math.max(Number(actor.system.insanity)||0,Number(state.highest)||0));
}

/** Новое значение очков безумия: ставит непроведённые тесты на травму и расстройства на каждом рубеже. */
export async function observeInsanity(actor,before,after,{silent=false}={}){
 if(!['acolyte','npc'].includes(actor.type)||!Number.isFinite(before)||!Number.isFinite(after)||after<=before)return;
 const state=insanityState(actor),highest=Math.max(before,Number(state.highest)||0);
 if(!silent)for(let threshold=10;threshold<=90;threshold+=10){
  if(threshold<=highest||threshold>after)continue;
  state.pending.push({id:`trauma-${threshold}`,kind:'trauma',threshold,value:after});
  const grade=DISORDER_THRESHOLDS[threshold];
  if(grade&&!state.disorderThresholds.includes(threshold)){state.pending.push({id:`disorder-${threshold}`,kind:'disorder',threshold,grade});state.disorderThresholds.push(threshold);}
 }
 state.highest=Math.max(highest,after);
 await actor.setFlag('koronus','insanityState',state);
 if(silent)return;
 if(after>=100)ui.notifications.warn(`${actor.name}: 100 очков безумия — по книге персонаж удаляется из игры; решение за ведущим.`);
 else if(state.pending.length)ui.notifications.info(`${actor.name}: откройте «Безумие» на листе — есть тесты на травму или расстройства.`);
}

const wpTarget=(actor,purpose,extra={})=>effectiveStat(actor,'wp').value+requireResolved(modifiersFor(actor,{stat:'wp',purpose,...extra})).value;

/** Тест на травму: Сила воли с модификатором степени безумия; при провале — таблица 10-6 с +10 за ступень провала. */
export async function insanityCheck(actor,c,event){
 const state=insanityState(actor),entry=state.pending.find(row=>row.id===c.id&&row.kind==='trauma');
 if(!entry)throw Error('Этот тест уже проведён или не требуется.');
 const log=createEventLog(),band=insanityBand(entry.value??entry.threshold);
 const target=wpTarget(actor,'trauma',{hazard:'insanity'})+(band.modifier||0);
 const die=await log.roll('1d100'),out=test(die.total,target);
 const result={id:entry.id,kind:'trauma',threshold:entry.threshold,event,band:band.name,modifier:band.modifier||0,rolled:die.total,target,success:out.success,degrees:out.degrees};
 log.lines.push(`Тест на травму · ${entry.threshold} очков безумия (${band.name}, модификатор ${sign(band.modifier||0)}): Сила воли ${die.total}/${target} — ${out.success?'успех: психической травмы нет':`провал, ступеней провала: ${out.degrees}`}.`);
 if(!out.success){
  const roll=await log.roll('1d100'),total=roll.total+10*out.degrees,row=traumaRow(total);
  const [formula,unit]=row.dur,amount=(await log.roll(formula)).total;
  const trauma={id:`${entry.id}-${uid()}`,source:entry.id,threshold:entry.threshold,roll:roll.total,total,tableId:row.id,name:row.name,text:row.text,amount,unit,effects:row.effects,manual:row.manual||'',phobia:!!row.phobia,started:false,until:null};
  state.traumas.push(trauma);result.trauma={roll:roll.total,total,name:row.name,amount,unit};
  log.lines.push(`Психическая травма: к100 = ${roll.total}${out.degrees?` + ${10*out.degrees} (ступени провала)`:''} = ${total} → «${row.name}»: ${row.text}`);
  log.lines.push(`Длительность: ${amount} ${unit==='hours'?'ч':'дн.'} — отсчёт начнётся после конца сцены (кнопка «Сцена окончена» в панели безумия).${row.manual?' '+row.manual:''}`);
 }
 state.pending=state.pending.filter(row=>row.id!==entry.id);state.history.push(result);
 await actor.setFlag('koronus','insanityState',state);
 return log;
}
registerFeatureAction('insanity:check',insanityCheck,{preflight:()=>{}});

const unitSeconds={hours:3600,days:86400};
const unitLabel=unit=>unit==='hours'?'ч':'дн.';
export const traumaRemaining=(row,time=now())=>row.started&&row.until!=null&&Number.isFinite(time)?Math.max(0,row.until-time):null;

function requireGM(author,text){if(!author?.isGM)throw Error(text);}

/** Управление безумием: расстройства, запуск и снятие травм, тест расстройства, очки за опыт. */
export async function insanityManage(actor,c,event,author){
 const log=createEventLog(),state=insanityState(actor),op=c.operation;
 if(op==='startTraumas'){
  const list=state.traumas.filter(row=>!row.started&&(!c.id||row.id===c.id));
  if(!list.length)throw Error('Нет травм, ожидающих конца сцены.');
  const time=now();
  for(const row of list){
   row.started=true;row.until=Number.isFinite(time)?time+row.amount*unitSeconds[row.unit]:null;
   log.lines.push(`Сцена окончена: «${row.name}» начинает действовать на ${row.amount} ${unitLabel(row.unit)}.`);
   if(row.phobia){state.disorders.push({id:uid(),type:'phobia',sub:'',grade:'serious',temporary:true,until:row.until,fromTrauma:row.id});log.lines.push('Добавлена временная серьёзная фобия: уточните, чего боится персонаж, в списке расстройств.');}
   if(row.manual)log.lines.push(row.manual);
  }
 }else if(op==='endTrauma'){
  const row=state.traumas.find(item=>item.id===c.id);if(!row)throw Error('Травма не найдена.');
  state.traumas=state.traumas.filter(item=>item.id!==row.id);
  state.disorders=state.disorders.filter(item=>item.fromTrauma!==row.id);
  log.lines.push(`«${row.name}» снята.`);
 }else if(op==='disorder'){
  const entry=state.pending.find(row=>row.id===c.id&&row.kind==='disorder');
  if(!entry)throw Error('Это расстройство уже назначено или не требуется.');
  if(!author?.isGM&&!state.playerChoose)throw Error('Расстройство определяет ведущий. Он может разрешить выбор игроку кнопкой в панели.');
  const grade=entry.grade;
  if(c.aggravate){
   const old=state.disorders.find(row=>row.id===c.aggravate&&!row.temporary);
   if(!old)throw Error('Выберите расстройство, которое нужно усугубить.');
   if(NEXT_GRADE[old.grade]!==grade)throw Error(`Усугубить можно только расстройство слабее на одну ступень: сейчас нужна форма «${GRADES[grade]}», значит у персонажа уже должна быть форма «${GRADES[Object.keys(NEXT_GRADE).find(key=>NEXT_GRADE[key]===grade)]}».`);
   const was=old.grade;old.grade=grade;
   log.lines.push(`Расстройство «${DISORDER_BY_ID[old.type].name}${old.sub?': '+old.sub:''}» усугубилось: ${GRADES[was]} → ${GRADES[grade]} (${entry.threshold} очков безумия).`);
  }else{
   const type=DISORDER_BY_ID[c.type];
   if(!type)throw Error('Выберите тип расстройства.');
   if(!type.grades.includes(grade))throw Error(`«${type.name}» не бывает в форме «${GRADES[grade]}». Допустимо: ${type.grades.map(g=>GRADES[g]).join(', ')}.`);
   state.disorders.push({id:uid(),type:type.id,sub:cleanText(c.sub),grade,since:entry.threshold});
   log.lines.push(`Новое расстройство (${entry.threshold} очков безумия): ${GRADES[grade]} «${type.name}»${c.sub?': '+cleanText(c.sub):''}.`);
  }
  state.pending=state.pending.filter(row=>row.id!==entry.id);state.playerChoose=false;
 }else if(op==='disorderSub'){
  const row=state.disorders.find(item=>item.id===c.id);if(!row)throw Error('Расстройство не найдено.');
  row.sub=cleanText(c.sub);log.lines.push(`Расстройство «${DISORDER_BY_ID[row.type].name}»: уточнение «${row.sub||'—'}».`);
 }else if(op==='disorderTest'){
  const row=state.disorders.find(item=>item.id===c.id);if(!row)throw Error('Расстройство не найдено.');
  const type=DISORDER_BY_ID[row.type],modifier=GRADE_MODIFIER[row.grade],target=wpTarget(actor,'disorder')+modifier;
  const die=await log.roll('1d100'),out=test(die.total,target);
  log.lines.push(`Расстройство «${type.name}${row.sub?': '+row.sub:''}» (${GRADES[row.grade].toLowerCase()}, ${sign(modifier)}): Сила воли ${die.total}/${target} — ${out.success?'успех: персонаж отстранился от расстройства до конца сцены':'провал: расстройство проявляется, штраф или запрет определяет ведущий'}.`);
 }else if(op==='removeDisorder'){
  requireGM(author,'Убрать расстройство может только ведущий.');
  const row=state.disorders.find(item=>item.id===c.id);if(!row)throw Error('Расстройство не найдено.');
  state.disorders=state.disorders.filter(item=>item.id!==row.id);log.lines.push(`Ведущий убрал расстройство «${DISORDER_BY_ID[row.type].name}${row.sub?': '+row.sub:''}».`);
 }else if(op==='playerChoose'){
  requireGM(author,'Это решение ведущего.');
  state.playerChoose=!state.playerChoose;log.lines.push(state.playerChoose?'Ведущий разрешил игроку выбрать расстройство.':'Выбор расстройства снова за ведущим.');
 }else if(op==='reduce'){
  requireGM(author,'Снятие очков безумия разрешает ведущий.');
  const points=Math.trunc(Number(c.points)||0),cost=points*XP_PER_POINT,current=insanitySource(actor);
  if(points<1||points>current)throw Error(`Можно снять от 1 до ${current} очков безумия.`);
  const xp=actor.system.experience,available=(Number(xp?.total)||0)-(Number(xp?.used)||0);
  if(cost>available)throw Error(`Нужно ${cost} ОО, доступно ${available}.`);
  const {applyPurchase,rankForXp}=await import('../core/advance.mjs');
  await actor.update(insanityPatch(actor,-points));
  await applyPurchase(actor,{type:'manual',label:`Снятие очков безумия: −${points}`,cost,rank:rankForXp(xp.used)});
  log.lines.push(`Снято очков безумия: ${points} (${cost} ОО). Степень безумия и расстройства по книге остаются.`);
 }else if(op==='sync'){
  requireGM(author,'Это действие ведущего.');
  const total=Number(actor.system.insanity)||0,added=[];
  for(const [threshold,grade] of Object.entries(DISORDER_THRESHOLDS)){
   const t=Number(threshold);
   if(t<=total&&!state.disorderThresholds.includes(t)){state.pending.push({id:`disorder-${t}`,kind:'disorder',threshold:t,grade});state.disorderThresholds.push(t);added.push(t);}
  }
  state.highest=Math.max(Number(state.highest)||0,total);
  log.lines.push(added.length?`Добавлены расстройства по текущему значению (${total}): рубежи ${added.join(', ')}.`:'Все рубежи расстройств уже учтены.');
 }else if(op==='reset'){
  requireGM(author,'Это действие ведущего.');
  state.pending=[];state.highest=Number(actor.system.insanity)||0;
  log.lines.push(`Рубежи пересчитаны: новые тесты начнутся выше ${state.highest} очков безумия.`);
 }else throw Error('Это действие безумия недоступно.');
 await actor.setFlag('koronus','insanityState',state);
 return log;
}
registerFeatureAction('insanity:manage',insanityManage,{preflight:()=>{}});

/** Для листа: сколько дел ждёт игрока (тесты, расстройства, травмы до конца сцены). */
export const insanityPendingCount=actor=>{const s=insanityState(actor);return s.pending.length+s.traumas.filter(row=>!row.started).length;};

Hooks.on('preUpdateActor',(actor,changes,options={})=>{
 const flagKeys=['originConfirmed','originSelections','extraMutations','mutationParameters','navigatorMutations'];
 const derived=Object.keys(changes).some(key=>flagKeys.some(name=>key.startsWith(`flags.koronus.${name}`)))||flagKeys.some(name=>changes.flags?.koronus?.[name]!==undefined);
 const direct=Object.hasOwn(changes,'system.insanity')||Object.hasOwn(changes.system||{},'insanity');
 if(derived||direct){options.koronusInsanityBefore=Number(actor.system.insanity)||0;options.koronusInsanitySilent=derived&&!direct;}
});
Hooks.on('updateActor',(actor,changes,options={},userId)=>{
 if((game.users.activeGM?.id||userId)!==game.user?.id||options?.koronusInsanityBefore===undefined)return;
 const after=Number(actor.system.insanity)||0;
 void serial(()=>observeInsanity(actor,options.koronusInsanityBefore,after,{silent:!!options.koronusInsanitySilent})).catch(console.error);
});
