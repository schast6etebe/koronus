import {malignancies} from './effects.mjs';
import {createEventLog,registerFeatureAction,serial} from '../weapons/runtime.mjs';
import {effectiveStat,modifiersFor,requireResolved} from '../features/model.mjs';
import {hasTalent} from '../talents/model.mjs';
import {test} from '../core/rules.mjs';
import {STAT_OPTIONS,STAT_KEYS} from '../character/scripts/progression.mjs';
import '../origins/rewards.mjs';
import {originEffects} from '../origins/catalog.mjs';
import '../navigator/catalog.mjs';

export const malignancyPenalty=n=>n<=30?0:n<=60?-10:n<=90?-20:-30;
export function corruptionState(actor){
 const saved=actor.getFlag('koronus','corruptionChecks')||{};
 return {pending:[],history:[],usedStats:[],...structuredClone(saved)};
}
export async function observeCorruption(actor,before,after,originSource=null){
 if(Number.isFinite(before)&&Number.isFinite(after)&&after>before&&!actor.getFlag?.('koronus','companion')){try{const {familiarTraits}=await import('../psychic/familiar.mjs');const f=familiarTraits(actor);
  if(f.traits.includes('sinEater')){after-=1;await actor.update({'system.corruption':after});await f.actor.update({'system.corruption':(Number(f.actor.system.corruption)||0)+1});
   globalThis.ChatMessage?.create?.({content:`<p>Пожиратель грехов: ${f.actor.name} поглощает 1 очко порчи хозяина ${actor.name}.</p>`});}}catch(e){console.error(e);}}
 if(!['acolyte','npc'].includes(actor.type)||!Number.isFinite(before)||!Number.isFinite(after)||after<=before)return;
 const state=corruptionState(actor),highest=Math.max(before,Number(state.highest)||0);
 if(originSource){state.originAnchors??={};if(!Object.hasOwn(state.originAnchors,originSource))state.originAnchors[originSource]=Math.min(highest,...Object.values(state.originAnchors).map(Number));}
 for(let threshold=10;threshold<=90;threshold+=10){
  if(threshold<=highest||threshold>after)continue;
  state.pending.push({id:`malignancy-${threshold}`,kind:'malignancy',threshold,value:after,...(originSource?{originSource}:{})});
  if(threshold%30===0)state.pending.push({id:`mutation-${threshold}`,kind:'mutation',threshold,...(originSource?{originSource}:{})});
 }
 state.highest=Math.max(highest,after);
 await actor.setFlag('koronus','corruptionChecks',state);
 if(after>=100)ui.notifications.warn(`${actor.name}: 100 очков порчи — по книге персонаж проклят; дальнейшую судьбу определяет ведущий.`);
 else if(state.pending.length)ui.notifications.info(`${actor.name}: откройте «Порча» на листе — есть непроведённые проверки.`);
}
// The overlapping 81–83 / 81–90 ranges are preserved for an explicit GM choice.
export const MALIGNANCIES=[
 [10,'Дрожь','Ловкость падает на 1к10.','ag'],[15,'Чёрное сердце','Товарищество падает на 1к10.','fel'],
 [20,'Невезение','При использовании очка судьбы бросьте 1к10: на 7–10 оно тратится без эффекта.'],
 [22,'Кожный недуг','−20 к Обаянию.'],[25,'Глаза ночи','Без защиты глаз −10 ко всем тестам на ярком свету.'],
 [30,'Пессимизм','Интеллект падает на 1к10.','int'],[33,'Ведьмина метка','Небольшой физический изъян; его требуется скрывать.'],
 [45,'Странная одержимость','Зловещая навязчивая идея или привычка.'],[50,'Ненависть','Ненависть к выбранной ведущим группе, организации или человеку.'],
 [55,'Ненормальное отвращение','При встрече с раздражителем: тест Выносливости или −10 ко всем тестам в его присутствии.'],
 [60,'Усыхание','Сила падает на 1к10.','s'],[63,'Ночные кошмары','Психическое расстройство «Ночные кошмары».'],
 [70,'Слабость','Выносливость падает на 1к10.','t'],[75,'Недоверчивость','−10 к Товариществу при взаимодействии с незнакомцами.'],
 [80,'Вялый взгляд','Восприятие падает на 1к10.','per'],[83,'Спорный диапазон','В переводе пересекаются «Вкус пепла» и «Кровожадность»; ведущий выбирает результат.'],
 [90,'Кровожадность','Будучи раненым, тест СВ, чтобы позволить врагу сбежать, сдаться или остаться в живых.'],
 [93,'Провалы в памяти','Обстоятельства и действия во время провалов определяет ведущий.'],[100,'Жуткая зависимость','Зловещая зависимость; слабое расстройство «Навязчивая идея или привычка».']
];
export async function corruptionCheck(actor,c,event,author){
 const state=corruptionState(actor),entry=state.pending.find(p=>p.id===c.id);
 if(!entry)throw Error('Эта проверка уже выполнена или не требуется.');
 const log=createEventLog(),result={...entry,event},changes={};
 const rollStat=async(stat,modifier,label)=>{
  const target=effectiveStat(actor,stat).value+requireResolved(modifiersFor(actor,{stat,purpose:entry.kind})).value+modifier;
  const die=await log.roll('1d100'),out=test(die.total,target);
  log.lines.push(`${label}: ${die.total}/${target} — ${out.success?'успех':'провал'} (${out.degrees} степ.).`);
  return {stat,rolled:die.total,target,success:out.success};
 };
 if(entry.kind==='malignancy'){
  const normal=malignancyPenalty(entry.value??entry.threshold),penalty=hasTalent(actor,'Тёмная душа')?normal/2:normal;
  log.lines.push(`Осквернение · рубеж ${entry.threshold} порчи. Штраф ${penalty}${penalty!==normal?' («Тёмная душа»: половина '+normal+')':''}. Это не проверка мутации.`);
  result.tests=[await rollStat('wp',penalty,'Сила воли')];
  if(!result.tests[0].success){
   const existing=new Set(state.history.map(row=>row.malignancy?.name).filter(Boolean));
   let chosen;
   for(let attempt=0;attempt<100;attempt++){
    const die=await log.roll('1d100'),row=MALIGNANCIES.find(([max])=>die.total<=max);
    if(existing.has(row[1])){log.lines.push(`Осквернение ${die.total}: ${row[1]} уже есть — переброс.`);continue;}
    chosen={name:row[1],description:row[2],roll:die.total,stat:row[3]||null};break;
   }
   if(!chosen)throw Error('Не удалось определить новое осквернение.');
   if(chosen.stat){
    const loss=(await log.roll('1d10')).total;
    chosen.loss=loss;
    const key=STAT_KEYS[chosen.stat],value=Number(actor._source?.system?.characteristics?.[key]?.modifier??actor.system.characteristics[key].modifier)||0;
    changes[`system.characteristics.${key}.modifier`]=value-loss;
   }
   result.malignancy=chosen;
   log.lines.push(`${chosen.roll} → ${chosen.name}: ${chosen.description}${chosen.loss?' Потеря характеристики: '+chosen.loss+'.':''}`);
   if(!chosen.stat)log.lines.push('Условные и сюжетные последствия этого осквернения применяет ведущий; запись сохранена в разделе порчи.');
  }
 }else{
  const stats=[c.first,c.second];
  if(stats[0]===stats[1]||stats.some(stat=>!STAT_OPTIONS.some(row=>row.id===stat)||state.usedStats.includes(stat)))throw Error('Выберите две разные характеристики, ещё не использованные против мутаций.');
  log.lines.push(`Мутация · рубеж ${entry.threshold} порчи: нужно успешно пройти оба теста. «Тёмная душа» эти тесты не изменяет.`);
  result.tests=[];
  for(const stat of stats)result.tests.push(await rollStat(stat,0,STAT_OPTIONS.find(row=>row.id===stat).name));
  state.usedStats.push(...stats);
  if(result.tests.some(row=>!row.success)){
   const navigator=hasTalent(actor,'Сила навигатора'),rolled=await (await import('../mutations/runtime.mjs')).rollMutation(actor,navigator,log),name=rolled.name,die={total:rolled.roll};
   result.mutation=rolled;
   if(!name)log.lines.push(`Таблица 14-4: результат ${die.total} отсутствует в переводе. Требуется решение ведущего; повторный тест сопротивления не нужен.`);
   else if(navigator){
    const list=actor.getFlag('koronus','navigatorMutations')||[];
    if(!list.some(row=>row.name===name))changes['flags.koronus.navigatorMutations']=[...list,{name,roll:die.total,source:'Порча '+entry.threshold,...(entry.originSource?{originSource:entry.originSource}:{})}];
    log.lines.push(`Мутация навигатора ${die.total} → ${name}. Числовые последствия и доступные механики применяются системой.`);
   }else{
    const already=originEffects(actor).mutations.includes(name);
    if(!already){
     const list=actor.getFlag('koronus','extraMutations')||[];
     changes['flags.koronus.extraMutations']=[...list,{id:`corruption-${entry.threshold}`,name,roll:die.total,source:'Порча '+entry.threshold,...(entry.originSource?{originSource:entry.originSource}:{})}];
    }
    log.lines.push(`Мутация ${die.total} → ${name}. ${already?'Такая мутация уже есть; повторные последствия определяет ведущий.':'Добавлена особенность «Мутант: '+name+'»; известные механические эффекты применяются системой.'}`);
   }
  }else log.lines.push('Оба теста успешны: мутации нет.');
 }
 state.pending=state.pending.filter(row=>row.id!==entry.id);state.history.push(result);
 await actor.update({...changes,'flags.koronus.corruptionChecks':state});
 return log;
}
registerFeatureAction('corruption:check',corruptionCheck,{preflight:()=>{}});
function originSources(actor){
 const confirmed=actor.getFlag?.('koronus','originConfirmed')||{},choices=actor.getFlag?.('koronus','originSelections')||{},out={};
 for(const row of ['homeWorld','birthright','lureOfTheVoid','trialsAndTravails','motivation','career','legacy'])if(confirmed[row])out[row]=`${row}:${confirmed[row]}:${choices[row]?.stormPath||choices[row]?.path||''}`;
 return out;
}
export async function undoOriginCorruption(actor,source){
 const state=corruptionState(actor),current=Number(actor.system.corruption)||0,retract=row=>row.originSource===source||row.originSource&&row.threshold>current,removed=state.history.filter(retract),changes={};
 if(!removed.length&&!state.pending.some(retract)&&!Object.hasOwn(state.originAnchors||{},source))return;
 for(const row of removed){const malignancy=row.malignancy;if(malignancy?.stat&&malignancy.loss){const key=STAT_KEYS[malignancy.stat],path=`system.characteristics.${key}.modifier`;changes[path]=(changes[path]??Number(actor._source?.system?.characteristics?.[key]?.modifier??actor.system.characteristics[key].modifier))+malignancy.loss;}}
 state.history=state.history.filter(row=>!retract(row));state.pending=state.pending.filter(row=>!retract(row));
 state.usedStats=[...new Set(state.history.filter(row=>row.kind==='mutation').flatMap(row=>(row.tests||[]).map(test=>test.stat)))];
 const anchor=Number(state.originAnchors?.[source])||0;if(state.originAnchors)delete state.originAnchors[source];
 state.highest=Math.max(Number(actor.system.corruption)||0,anchor,...state.pending.map(row=>row.threshold),...state.history.map(row=>row.threshold));
 const mutations=actor.getFlag('koronus','extraMutations')||[];
 const removedMutationSources=new Set(removed.filter(row=>row.kind==='mutation').map(row=>row.originSource));
 changes['flags.koronus.extraMutations']=mutations.filter(row=>row.originSource!==source&&!(removedMutationSources.has(row.originSource)&&removed.some(entry=>entry.kind==='mutation'&&entry.originSource===row.originSource&&row.id===`corruption-${entry.threshold}`)));
 const nav=actor.getFlag('koronus','navigatorMutations')||[];changes['flags.koronus.navigatorMutations']=nav.filter(row=>row.originSource!==source&&!(removedMutationSources.has(row.originSource)&&removed.some(entry=>entry.kind==='mutation'&&entry.originSource===row.originSource&&row.source==='Порча '+entry.threshold)));
 const surviving=Object.values(originSources(actor)).find(key=>key!==source);
 if(surviving)for(let threshold=10;threshold<=Math.min(90,current);threshold+=10){
  if(threshold<=anchor)continue;
  for(const kind of ['malignancy',...(threshold%30===0?['mutation']:[])])if(!state.pending.some(row=>row.kind===kind&&row.threshold===threshold)&&!state.history.some(row=>row.kind===kind&&row.threshold===threshold))state.pending.push({id:`${kind}-${threshold}`,kind,threshold,value:current,originSource:surviving});
 }
 changes['flags.koronus.corruptionChecks']=state;await actor.update(changes);
}
Hooks.on('preUpdateActor',(actor,changes,options={})=>{
 const originChange=Object.keys(changes).some(key=>key.startsWith('flags.koronus.originConfirmed')||key.startsWith('flags.koronus.originSelections'))||changes.flags?.koronus?.originConfirmed;
 if(originChange)options.koronusOriginCorruptionSources=originSources(actor);
 if(originChange||Object.hasOwn(changes,'system.corruption')||Object.hasOwn(changes.system||{},'corruption'))options.koronusCorruptionBefore=Number(actor.system.corruption)||0;
});
Hooks.on('updateActor',(actor,changes,options={},userId)=>{
 if((game.users.activeGM?.id||userId)!==game.user?.id||options?.koronusCorruptionBefore===undefined)return;
 const after=Number(actor.system.corruption)||0,newSources=originSources(actor);
 void serial(async()=>{
  const old=options.koronusOriginCorruptionSources;
  if(old)for(const [row,key] of Object.entries(old))if(newSources[row]!==key)await undoOriginCorruption(actor,key);
  const added=old?Object.entries(newSources).find(([row,key])=>old[row]!==key)?.[1]:null;
  await observeCorruption(actor,options.koronusCorruptionBefore,after,added);
 }).catch(console.error);
});

export async function applyCorruptionContext(actor,q,log){
 if(!q.malignancyAversion||!malignancies(actor).includes('Ненормальное отвращение')||actor.getFlag('koronus','aversionExposure')?.active)return;
 const target=effectiveStat(actor,'t').value+requireResolved(modifiersFor(actor,{stat:'t',purpose:'aversion'})).value,die=await log.roll('1d100'),out=test(die.total,target);
 await actor.setFlag('koronus','aversionExposure',{active:true,failed:!out.success});
 log.lines.push(`Ненормальное отвращение: Выносливость ${die.total}/${target} — ${out.success?'успех':'−10 ко всем тестам, пока раздражитель рядом'}. Завершите воздействие в разделе порчи, когда раздражитель исчезнет.`);
}
export async function corruptionContext(actor,c,event,author){
 const log=createEventLog();
 if(c.operation==='resolveMalignancy'){
  if(!author?.isGM)throw Error('Спорный результат перевода разрешает ведущий.');
  const state=corruptionState(actor),row=state.history.find(row=>row.kind==='malignancy'&&row.threshold===Number(c.threshold)&&row.malignancy?.name==='Спорный диапазон');
  if(!row||!['Вкус пепла','Кровожадность'].includes(c.name))throw Error('Нет подходящего спорного результата.');
  row.malignancy.name=c.name;row.malignancy.description=c.name==='Вкус пепла'?'Все отрицательные эффекты усталости удваиваются.':'Будучи раненым, тест СВ, чтобы пощадить врага или позволить ему сбежать.';
  await actor.setFlag('koronus','corruptionChecks',state);log.lines.push('Ведущий разрешил спорный результат: '+c.name+'.');return log;
 }
 if(c.operation==='endAversion'){
  await actor.setFlag('koronus','aversionExposure',null);log.lines.push('Раздражитель исчез: воздействие отвращения завершено.');return log;
 }
 if(c.operation==='mercy'&&malignancies(actor).includes('Кровожадность')){
  if(Number(actor.system.wounds.value)>=Number(actor.system.wounds.max)){log.lines.push('Персонаж не ранен: тест Кровожадности не требуется.');return log;}
  const target=effectiveStat(actor,'wp').value+requireResolved(modifiersFor(actor,{stat:'wp',purpose:'bloodlust'})).value,die=await log.roll('1d100'),out=test(die.total,target);
  log.lines.push(`Кровожадность: СВ ${die.total}/${target} — ${out.success?'можно пощадить врага или позволить ему сбежать':'персонаж должен стремиться убить врага; ведущий контролирует отыгрыш'}.`);return log;
 }
 throw Error('Это действие осквернения недоступно.');
}
registerFeatureAction('corruption:context',corruptionContext,{preflight:()=>{}});
