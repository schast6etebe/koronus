// Тау: целеуказатель, ракетный удар, «Единство и разрушение», управление дронами
// («Руководство по персонажам-тау», с. 26–29 и таланты).
import {hasTalent} from './model.mjs';
import {companionsOf,companionInfo} from '../character/companions.mjs';
import {sessionUsed,markSessionUse} from './session.mjs';

const seq=(r,t)=>(Number(r)||0)*1000+(Number(t)||0);
const combatNow=()=>globalThis.game?.combat;
function untilOwnNextTurn(actor,combat){
  const idx=combat.turns?.findIndex?.(t=>t.actor?.id===actor.id),round=Number(combat.round)||0,turn=Number(combat.turn)||0;
  return idx>=0?seq(idx>turn?round:round+1,idx):seq(round+1,turn);
}
const active=(f,combat=combatNow())=>!!(f&&combat?.started&&f.combatId===combat.id&&seq(combat.round,combat.turn)>=f.from&&seq(combat.round,combat.turn)<f.until);

/** Есть ли у персонажа целеуказатель (предмет или дрон-целеуказатель). */
export function hasMarkerlight(actor){
  const ids=[...Array.from(actor?.items||[]).map(i=>i.getFlag?.('koronus','equipment')?.profileId),...((actor?.getFlag?.('koronus','combatData')?.gear)||[]).map(g=>g.profileId)];
  return ids.includes('tauMarkerlight')||!!companionInfo(actor)?.marker;
}
export const isTauActor=a=>{try{return /тау/i.test(String(a?.getFlag?.('koronus','originSelections')?.career?.career||''))||a?.getFlag?.('koronus','species')==='tau'||companionInfo(a)?.group==='drone';}catch{return false;}};

/** Модификаторы атаки по помеченной цели. */
export function markerBonus(attacker,target){
  const f=target?.getFlag?.('koronus','markerlit');if(!active(f))return null;
  return {aim:20,precise:f.precise&&f.byId!==attacker?.id?{modifier:10,ignoreCover:f.precise}:null,by:f.by};
}
export function unityDestructionActive(attacker,target){
  const f=target?.getFlag?.('koronus','unityDestruction');
  return active(f)&&isTauActor(attacker);
}

export const TAU_ACTIONS={
  'Ракетный удар':{id:'seekerStrike',activation:'full',label:'Ракетный удар · раз за сессию: подсветить цель для ракеты (3к10+5 Взр, ББ 10) — удар через 1к5 − ступени раундов'},
  'Единство и разрушение':{id:'unityDestruction',activation:'full',label:'Единство и разрушение · очко судьбы, Дальний бой: союзные тау бросают урон по цели дважды'},
  'Первоочередная цель':{id:'priorityFire',activation:'half',label:'Первоочередная цель · раз за раунд: дрон-цель сразу атакует свободным действием'},
};

/** Отметить цель целеуказателем (запрос 'tau:markerlight'). */
export async function markerlightAction(actor,c){
  const W=await import('../weapons/runtime.mjs'),{featureCheck}=await import('../features/runtime.mjs');
  const log=W.createEventLog(),combat=combatNow();
  if(!hasMarkerlight(actor))throw Error('Нужен целеуказатель.');
  const target=c.target?((await fromUuid(c.target))?.actor||(await fromUuid(c.target))):null;
  if(!target)throw Error('Отметьте цель (T).');
  if(combat?.started)await W.spendAction(actor,1,false,true,false,'Целеуказатель');
  const r=await featureCheck(actor,{stat:'bs',purpose:'markerlight'},log,{modifier:20,label:`${actor.name}: целеуказатель (+20)`});
  if(!r.success){log.lines.push('Луч целеуказателя не попал.');return log;}
  const precise=hasTalent(actor,'Точное целеуказание')?(await import('../features/model.mjs')).effectiveStat(actor,'per').bonus:0;
  await target.setFlag('koronus','markerlit',{combatId:combat?.id||null,from:seq(combat?.round,combat?.turn),until:combat?.started?untilOwnNextTurn(actor,combat):0,by:actor.name,byId:actor.id,precise});
  log.lines.push(`${target.name} помечен до начала следующего хода ${actor.name}: стрелковые атаки по нему считаются сделанными после полного прицеливания (+20).${precise?` Точное целеуказание: остальным ещё +10 и −${precise} ОБ укрытия цели.`:''}`);
  return log;
}

export async function runTauAction(actor,id,log,c,{featureCheck,spendAction,effectiveStat}){
  const combat=combatNow();
  if(id==='seekerStrike'){
    if(!hasMarkerlight(actor))throw Error('Нужен целеуказатель.');
    if(sessionUsed(actor,'seekerStrike'))throw Error('Уже использовано в этой сессии.');
    if(!combat?.started)throw Error('Ракетный удар наводится в бою.');
    const t=Array.from(globalThis.game?.user?.targets||[])[0],target=c.targetUuid?((await fromUuid(c.targetUuid))?.actor):t?.actor;
    if(!target)throw Error('Отметьте цель (T).');
    await spendAction(actor,2,false,true,false,'Ракетный удар');await markSessionUse(actor,'seekerStrike');
    const r=await featureCheck(actor,{stat:'bs',purpose:'seekerStrike'},log,{label:'Ракетный удар: Дальний бой'});
    if(!r.success){log.lines.push('Цель не подсвечена.');return log;}
    const delay=Math.max(1,(await log.roll('1d5')).total-(Number(r.degrees)||0));
    await target.setFlag('koronus','seekerStrike',{combatId:combat.id,round:Number(combat.round)+delay,by:actor.uuid,byName:actor.name});
    log.lines.push(`Ракетный удар: самонаводящаяся ракета ударит по ${target.name} через ${delay} раунд(а) — в начале раунда ${Number(combat.round)+delay}. Ведущий подтверждает, что поддержка возможна.`);
    return log;
  }
  if(id==='unityDestruction'){
    const target=c.targetUuid?((await fromUuid(c.targetUuid))?.actor):Array.from(globalThis.game?.user?.targets||[])[0]?.actor;
    if(!target)throw Error('Отметьте цель (T).');
    const {payFate}=await import('../combat/fate.mjs');
    if(combat?.started)await spendAction(actor,2,false,false,false,'Единство и разрушение');
    if(!(await payFate(actor,{log})))return log;
    const r=await featureCheck(actor,{stat:'bs',purpose:'unityDestruction'},log,{label:'Единство и разрушение: Дальний бой'});
    if(!r.success){log.lines.push('Цель не помечена.');return log;}
    const rounds=1+(Number(r.degrees)||0);
    await target.setFlag('koronus','unityDestruction',{combatId:combat?.id||null,from:seq(combat?.round,combat?.turn),until:seq((Number(combat?.round)||0)+rounds,combat?.turn),by:actor.name});
    log.lines.push(`Единство и разрушение: ${target.name} помечен на ${rounds} раунд(а) — союзные тау бросают урон по нему дважды и берут лучший.`);
    return log;
  }
  if(id==='priorityFire'){
    if(!combat?.started)throw Error('Действует в бою.');
    const drone=Array.from(globalThis.game?.user?.targets||[]).map(t=>t.actor).find(a=>companionInfo(a)?.ownerId===actor.id&&companionInfo(a)?.group==='drone')||companionsOf(actor).find(a=>companionInfo(a).group==='drone');
    if(!drone)throw Error('Нет дрона под вашим управлением.');
    const used=actor.getFlag('koronus','priorityFireRound');if(used?.combatId===combat.id&&used.round===combat.round)throw Error('Уже использовано в этом раунде.');
    const ownTurn=combat.combatant?.actor?.id===actor.id;
    await spendAction(actor,ownTurn?1:0,ownTurn?false:'furious',false,false,'Первоочередная цель');
    await actor.setFlag('koronus','priorityFireRound',{combatId:combat.id,round:combat.round});
    await drone.setFlag('koronus','priorityFire',{combatId:combat.id,round:combat.round,used:false});
    log.lines.push(`Первоочередная цель: ${drone.name} может немедленно атаковать любого врага в пределах дальности — свободным действием, даже вне своего хода.`);
    return log;
  }
  return null;
}

/** Прямое управление дронами (запрос 'tau:droneControl'): раз за раунд, частичное или реакция, Пользование техники +20. */
export async function droneControlAction(actor,c){
  const W=await import('../weapons/runtime.mjs'),{featureCheck}=await import('../features/runtime.mjs'),{effectiveStat}=await import('../features/model.mjs');
  const log=W.createEventLog(),combat=combatNow();
  const drones=companionsOf(actor).filter(a=>companionInfo(a).group==='drone');
  if(!drones.length)throw Error('Нет дронов под вашим управлением.');
  const used=actor.getFlag('koronus','droneControlRound');
  if(combat?.started&&used?.combatId===combat.id&&used.round===combat.round)throw Error('Прямое управление — раз за раунд.');
  if(combat?.started){const own=combat.combatant?.actor?.id===actor.id;await W.spendAction(actor,own?1:0,own?false:'furious',false,false,'Управление дронами');}
  const r=await featureCheck(actor,{skill:'techUse',purpose:'droneControl'},log,{modifier:20,label:'Управление дронами: Пользование техники (+20)'});
  if(combat?.started)await actor.setFlag('koronus','droneControlRound',{combatId:combat.id,round:combat.round});
  if(!r.success){log.lines.push('Связь с дронами не установлена.');return log;}
  const limit=hasTalent(actor,'Стайная тактика')?Math.max(1,effectiveStat(actor,'int').bonus):1;
  const picked=(c.droneIds?.length?drones.filter(d=>c.droneIds.includes(d.id)):drones).slice(0,limit);
  const bs=effectiveStat(actor,'bs').value;
  for(const d of picked)await d.setFlag('koronus','directControl',{combatId:combat?.id||null,round:combat?.round??null,bs,by:actor.name});
  log.lines.push(`Прямое управление до конца раунда: ${picked.map(d=>d.name).join(', ')} используют Дальний бой оператора (${bs}).${limit>1?' Стайная тактика: несколько дронов одним действием.':''}`);
  return log;
}
/** Эффект прямого управления для дрона. */
export function directControlEffects(actor,q={}){
  if(q.stat!=='bs'||q.skill)return [];
  const f=actor?.getFlag?.('koronus','directControl'),combat=combatNow();
  if(!f||!(combat?.started?f.combatId===combat.id&&f.round===combat.round:true))return [];
  const own=Number(actor.system?.characteristics?.ballisticSkill?.base)||0;
  return f.bs>own?[{type:'modifier',stat:'bs',value:f.bs-own,source:'droneControl',sourceName:`Прямое управление (${f.by})`,definitionId:'tau:directControl',stackableWithOthers:true}]:[];
}
/** «Первоочередная цель»: бесплатная атака дрона вне хода. */
export function priorityFireReady(actor,combat=combatNow()){
  const f=actor?.getFlag?.('koronus','priorityFire');return !!(f&&!f.used&&combat?.started&&f.combatId===combat.id&&f.round===combat.round);
}

/** Начало раунда: прилетают ракеты. Ведущий. */
export function registerTau(){
  import('../weapons/runtime.mjs').then(W=>{W.registerFeatureAction('tau:markerlight',markerlightAction,{preflight:()=>{}});W.registerFeatureAction('tau:droneControl',droneControlAction,{preflight:()=>{}});});
  globalThis.Hooks?.on?.('updateCombat',async(combat,change)=>{
    const game=globalThis.game;if(!game?.user?.isGM||!combat.started||!('round' in change))return;
    const {mainGM}=await import('../features/runtime.mjs');if(mainGM()?.id!==game.user.id)return;
    for(const c of combat.combatants){
      const a=c.actor,f=a?.getFlag('koronus','seekerStrike');if(!f||f.combatId!==combat.id||Number(f.round)>Number(combat.round))continue;
      await a.unsetFlag('koronus','seekerStrike');
      const W=await import('../weapons/runtime.mjs'),R=await import('../weapons/rules.mjs'),{newWeapon}=await import('../character/scripts/combat.mjs');
      const log=W.createEventLog(),shooter=f.by?(await fromUuid(f.by)):null;
      const missile={...newWeapon('seeker-missile','ranged'),name:'Самонаводящаяся ракета',damage:'3d10+5',damageType:'Взрывной',penetration:10,traits:[],weaponClass:'Тяжёлое'};
      log.lines.push(`Ракетный удар: ракета, наведённая ${f.byName}, бьёт по ${a.name}.`);
      await W.applyWeaponHit(shooter||a,missile,a,R.location((await log.roll('1d100')).total),{degrees:0,cover:0},log,`seeker:${a.id}:${combat.round}`);
      await ChatMessage.create({speaker:{alias:'Ракетный удар'},content:`<p>${log.lines.join('</p><p>')}</p>`,rolls:log.rolls});
    }
  });
}
