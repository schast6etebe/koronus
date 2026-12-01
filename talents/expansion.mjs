// 0.53: таланты, ранее только описанные, а теперь подключённые к механике.
// Каждый эффект ниже соответствует тексту книги; всё, что зависит от повествования,
// остаётся на ведущем и честно указано в talents/coverage.mjs.
import {hasTalent} from './model.mjs';

const seq=(round,turn)=>(Number(round)||0)*1000+(Number(turn)||0);
const combatNow=()=>globalThis.game?.combat;
const has=(actor,...names)=>names.some(n=>hasTalent(actor,n));
export const MONTKA=['Приверженец монт’ка',"Приверженец монт'ка",'Приверженец монтка'];

/** Окно действия: от текущего хода на `rounds` раундов вперёд; `throughTurn` — включая ход того же участника. */
export function talentWindow(combat,rounds=1,throughTurn=false){
  const round=Number(combat?.round)||0,turn=Number(combat?.turn)||0;
  return {combatId:combat?.id||null,from:seq(round,turn),until:seq(round+rounds,turn+(throughTurn?1:0))};
}
export function windowActive(flag,combat=combatNow()){
  if(!flag||!combat?.started||flag.combatId!==combat.id)return false;
  const now=seq(combat.round,combat.turn);return now>=flag.from&&now<flag.until;
}
const flagOf=(actor,key)=>actor?.getFlag?.('koronus',key);

/** Эффекты проверок (вызывается из talentEffects). */
export function expansionEffects(actor,q={}){
  const out=[],push=(sourceName,e)=>out.push({...e,source:'talent:'+sourceName,sourceName,definitionId:'talent:'+sourceName,stackableWithOthers:true});
  // Логис-имплантат: +10 ко всем тестам Ближнего и Дальнего боя до конца следующего хода.
  if(['ws','bs'].includes(q.stat)&&!q.skill&&windowActive(flagOf(actor,'logisImplant')))push('Логис-имплантат',{type:'modifier',stat:q.stat,value:10});
  // Химическое оскопление: тесты «Обаяния», направленные на персонажа, сложнее на одну ступень.
  if(q.skill==='charm'&&has(actor,'Химическое оскопление'))push('Химическое оскопление',{type:'opposedPenalty',value:-10});
  // Непримечательный: заметить в толпе, описать или вспомнить персонажа — −20.
  if(['awareness','scrutiny','inquiry'].includes(q.skill)&&has(actor,'Непримечательный'))push('Непримечательный',{type:'opposedPenalty',value:-20});
  // Светящийся пузырь: −30 к Маскировке.
  if(q.skill==='disguise'&&has(actor,'Светящийся пузырь'))push('Светящийся пузырь',{type:'modifier',skill:'disguise',value:-30});
  return out;
}

/** «Благословение предков»: +2 к урону в ближнем бою, пока действует ритуал. */
export function ancestorDamage(actor,kind){
  return kind==='melee'&&windowActive(flagOf(actor,'ancestorBlessing'))?2:0;
}
/** «Солдатское озарение»: непривычное оружие без штрафа, пока действует окно. */
export function soldierInsightActive(actor,weapon){
  const f=flagOf(actor,'soldierInsight');return !!(f&&windowActive(f)&&(!f.weaponId||!weapon?.id||f.weaponId===weapon.id));
}
/** «Наёмник»: для страха и подавления можно взять уровень дохода вместо Силы воли. */
export function mercenaryBase(actor,wpValue){
  if(!has(actor,'Наёмник'))return null;
  const s=actor.system||{},pf=Number(s.profitFactor?.value??s.profitFactor??s.profit?.factor??s.resources?.profitFactor?.value)||0;
  return pf>wpValue?pf:null;
}
/** «Последний герой»: укрытие от стрелковых атак получает +1 к очкам брони. */
export function coverBonus(target,weapon,cover){
  return cover>0&&weapon?.kind==='ranged'&&has(target,'Последний герой')?1:0;
}
/** «Совершенная подготовка»: противники не получают бонус за размер боескафандра. */
export function ignoresSuitSize(target){return has(target,'Совершенная подготовка');}

const tokenOf=(actor,scene)=>Array.from(scene?.tokens||[]).find(t=>t.actor?.id===actor?.id||t.actorId===actor?.id);
const meters=(scene,a,b)=>{
  const size=Number(scene?.grid?.size)||100,dist=Number(scene?.grid?.distance)||1;
  const ca={x:a.x+(a.width||1)*size/2,y:a.y+(a.height||1)*size/2},cb={x:b.x+(b.width||1)*size/2,y:b.y+(b.height||1)*size/2};
  return Math.hypot(ca.x-cb.x,ca.y-cb.y)/size*dist;
};
const aliveToken=t=>{const w=t.actor?.system?.wounds;return !!t.actor&&!(w&&Number(w.value)<0&&Number(w.value)<=-Math.abs(Number(w.max)||0));};

/** «Сила в единстве»: +5 к проверке и +1 к урону за каждого союзника с «Ритуалом единения» у той же цели. */
export function unityAllies(actor,targetToken,sourceToken){
  if(!has(actor,'Сила в единстве')||!targetToken?.parent)return 0;
  const scene=targetToken.parent,me=sourceToken||tokenOf(actor,scene);if(!me)return 0;
  const reach=Math.max(1.5,Number(scene.grid?.distance)||1)*1.01;
  return Array.from(scene.tokens||[]).filter(t=>t.id!==me.id&&t.id!==targetToken.id&&aliveToken(t)&&t.disposition===me.disposition&&has(t.actor,'Ритуал единения')&&meters(scene,t,targetToken)<=reach).length;
}
/** «Приверженец монт’ка»: по ничего не подозревающей цели к урону добавляются ступени успеха. */
export function montkaDamage(actor,target,degrees,surprised){
  return surprised&&has(actor,...MONTKA)?Math.max(0,Number(degrees)||0):0;
}

/** «Рискованное уклонение»: после успешной защиты отметить атакующего. */
export async function markRiskyDodge(defender,attacker,c={},log){
  if(!attacker||!has(defender,'Рискованное уклонение'))return;
  const combat=combatNow();if(!combat?.started)return;
  const dt=c.targetToken||tokenOf(defender,canvasScene()),at=c.attackerToken||tokenOf(attacker,dt?.parent);
  if(dt&&at&&meters(dt.parent,dt,at)>20)return;
  const turnIdx=combat.turns?.findIndex?.(t=>t.actor?.id===defender.id),round=Number(combat.round)||0,turn=Number(combat.turn)||0;
  const until=turnIdx>=0?seq(turnIdx>turn?round:round+1,turnIdx):seq(round+1,turn);
  await attacker.setFlag('koronus','riskyDodgeMark',{combatId:combat.id,from:seq(round,turn),until,by:defender.uuid,byId:defender.id,disposition:dt?.disposition??null});
  log?.lines.push(`Рискованное уклонение: союзники ${defender.name} получают +20 на попадание по ${attacker.name} до начала следующего хода ${defender.name}.`);
}
const canvasScene=()=>globalThis.canvas?.scene||globalThis.game?.scenes?.active;
export function riskyDodgeBonus(attacker,target,attackerToken){
  const f=flagOf(target,'riskyDodgeMark');if(!f||!windowActive(f))return 0;
  if(attacker?.id===f.byId)return 0;
  const token=attackerToken||tokenOf(attacker,canvasScene());
  if(f.disposition!=null&&token&&token.disposition!==f.disposition)return 0;
  return 20;
}

/** Действия талантов (кнопки в списке действий). */
export const EXPANSION_ACTIONS={
  'Логис-имплантат':{id:'logisImplant',activation:'reaction',label:'Логис-имплантат · реакция: тест Пользования техники, +10 к Ближнему и Дальнему бою до конца следующего хода'},
  'Благословение предков':{id:'ancestorBlessing',activation:'full',label:'Благословение предков · ритуал: +2 к урону в ближнем бою вам и выбранным союзникам на БСВ раундов (раз в день)'},
  'Солдатское озарение':{id:'soldierInsight',activation:'half',label:'Солдатское озарение · тест Пользования техники: непривычное оружие без штрафа'},
  'Печать судьбы':{id:'fateSeal',activation:'free',label:'Печать судьбы · выставить очки судьбы NPC (половина БСВ)'},
};

export async function runExpansionAction(actor,id,log,{spendAction,featureCheck,effectiveStat}){
  const combat=combatNow();
  if(id==='logisImplant'){
    if(!combat?.started)throw Error('Логис-имплантат применяется в начатом бою.');
    await spendAction(actor,0,'furious',false,false,'Логис-имплантат');
    const r=await featureCheck(actor,{skill:'techUse',purpose:'talent:logisImplant'},log,{label:'Логис-имплантат'});
    if(r.success){await actor.setFlag('koronus','logisImplant',talentWindow(combat,1,true));log.lines.push('Логис-имплантат: +10 ко всем тестам Ближнего и Дальнего боя до конца следующего хода.');}
    else log.lines.push('Логис-имплантат: тест провален, бонуса нет.');
    const t=await featureCheck(actor,{stat:'t',purpose:'talent:logisImplantCost'},log,{label:'Логис-имплантат: нагрузка'});
    if(!t.success){await actor.update({'system.fatigue.value':(Number(actor.system.fatigue?.value)||0)+1});log.lines.push('Логис-имплантат: +1 уровень усталости.');}
    return log;
  }
  if(id==='ancestorBlessing'){
    if(!combat?.started)throw Error('Благословение предков действует в раундах начатого боя.');
    const day=Math.floor((Number(globalThis.game?.time?.worldTime)||0)/86400);
    if(actor.getFlag('koronus','ancestorBlessingDay')===day)throw Error('Ритуал уже проведён сегодня.');
    await spendAction(actor,2,false,false,false,'Благословение предков');
    const wpb=effectiveStat(actor,'wp').bonus,win=talentWindow(combat,Math.max(1,wpb),false);
    const allies=Array.from(globalThis.game?.user?.targets||[]).map(t=>t.actor).filter(a=>a&&a.id!==actor.id).slice(0,Math.max(0,wpb));
    for(const a of [actor,...allies])await a.setFlag('koronus','ancestorBlessing',{...win,by:actor.name});
    await actor.setFlag('koronus','ancestorBlessingDay',day);
    log.lines.push(`Благословение предков: +2 к урону в ближнем бою на ${Math.max(1,wpb)} раунд(а) — ${[actor,...allies].map(a=>a.name).join(', ')}. Союзников выбирайте целями (до БСВ).`);
    return log;
  }
  if(id==='soldierInsight'){
    await spendAction(actor,1,false,false,false,'Солдатское озарение');
    const r=await featureCheck(actor,{skill:'techUse',purpose:'talent:soldierInsight'},log,{label:'Солдатское озарение'});
    if(!r.success){log.lines.push('Солдатское озарение: тест провален.');return log;}
    const rounds=1+(Number(r.degrees)||0);
    if(combat?.started)await actor.setFlag('koronus','soldierInsight',talentWindow(combat,rounds,true));
    log.lines.push(`Солдатское озарение: непривычное оружие без штрафа ${rounds} раунд(а)${combat?.started?'':' (вне боя окно не отслеживается)'}.`);
    return log;
  }
  if(id==='fateSeal'){
    if(actor.type==='acolyte')throw Error('Печать судьбы предназначена только для NPC.');
    const max=Math.ceil(effectiveStat(actor,'wp').bonus/2);
    await actor.update({'system.fate.max':max,'system.fate.value':Math.min(max,Math.max(Number(actor.system.fate?.value)||0,max))});
    log.lines.push(`Печать судьбы: очки судьбы ${max}/${max} (половина бонуса Силы воли с округлением вверх).`);
    return log;
  }
  return null;
}

// ---- 0.54: отдельные боевые правила талантов ----
/** «Зверь в засаде»: внезапная атака по цели, которая его не видела, — Страх (1) или +1 к Страху. */
export function fearRatingOf(actor){
  const names=[...Array.from(actor?.items||[]).map(i=>i.name),...Object.values(actor?.getFlag?.('koronus','talents')||{}).map(t=>t.name)];
  return names.map(n=>String(n||'').match(/^Страх\s*\((\d)\)/i)).filter(Boolean).reduce((m,x)=>Math.max(m,Number(x[1])),0);
}
export async function dedSneakyFear(attacker,target,surprised,log){
  if(!surprised||!has(attacker,'Зверь в засаде'))return;
  const level=Math.min(4,fearRatingOf(attacker)+1);
  log.lines.push(`Зверь в засаде: внезапная атака — ${target.name} проходит тест Страха (${level}).`);
  const {fearTest}=await import('../combat/fear.mjs');
  const sub=await fearTest(target,{level,sourceKey:'dedSneaky:'+attacker.id});
  log.lines.push(...(sub?.lines||[]));log.rolls?.push?.(...(sub?.rolls||[]));
}
/** «Светящийся пузырь»: в бою — укрытие с бронёй, равной пси-рейтингу. */
export function glowyBubbleCover(target,weapon){
  if(!has(target,'Светящийся пузырь')||!combatNow()?.started||weapon?.kind!=='ranged')return 0;
  const off=flagOf(target,'glowyBubbleOff');if(off&&off.combatId===combatNow().id)return 0;
  return Math.max(0,Number(target.system?.psy?.rating)||0);
}
/** «Кровь охотника»: +1 ступень на успешных Скрытности, Слежке и Бесшумном шаге. */
export function stalkerBloodActive(actor,skill){
  if(!['concealment','shadowing','silentMove'].includes(skill))return false;
  const f=flagOf(actor,'stalkerBlood');if(!f)return false;
  try{const s=Number(globalThis.game?.settings?.get('koronus','session'))||1;return Number(f.session)===s;}catch{return Number(f.session)===1;}
}
/** «Рефлексы ветерана»: в боескафандре Пилотирование (личное/прыжковый ранец) вместо Уклонения и Парирования. */
const SUITS=['tauXV25','tauXV8','tauXV9','tauXV805','tauXV88','tauXV104','tauXV802'];
export function inBattlesuit(actor){
  const items=actor?.getFlag?.('koronus','combatData')?.armorItems||[];
  return items.some(i=>i.equipped!==false&&SUITS.includes(i.profileId));
}
export const veteranReflexes=actor=>has(actor,'Рефлексы ветерана')&&inBattlesuit(actor);
export const COMBAT_EXTRA_ACTIONS={
  'Кровь охотника':{id:'stalkerBlood',activation:'full',label:'Кровь охотника · ритуал: +1 ступень к успешным Скрытности, Слежке, Бесшумному шагу — вам и союзникам (до БСВ) до конца сессии'},
  'Органическая машина':{id:'organicMachine',activation:'free',label:'Органическая машина · выбрать мутацию или особенность за ранг'},
  'Светящийся пузырь':{id:'glowyBubble',activation:'half',label:'Светящийся пузырь · восстановить поле: тест Силы воли'},
};
export const ORGANIC_CHOICES=['Здоровяк','Когти и клыки','Не зная боли','Ночник','Прочная шкура','Яд','Коренастое','Регенерация','Эхолокация'];
export async function runCombatExtraAction(actor,id,log,c,{featureCheck,spendAction,effectiveStat}){
  const combat=combatNow();
  if(id==='stalkerBlood'){
    if(combat?.started)await spendAction(actor,2,false,false,false,'Кровь охотника');
    const wpb=effectiveStat(actor,'wp').bonus,picked=Array.from(globalThis.game?.user?.targets||[]).map(t=>(t.document||t).actor).filter(a=>a&&a.id!==actor.id).slice(0,wpb);
    const {xenosCareer}=await import('../origins/xenos.mjs');const kroot=a=>/круут/i.test(String(xenosCareer(a)||''))||a.getFlag?.('koronus','species')==='kroot';
    let others=picked;
    if(picked.some(a=>!kroot(a))){const r=await featureCheck(actor,{stat:'wp',purpose:'talent:stalkerBlood'},log,{label:'Кровь охотника: благословить не-круутов'});if(!r.success){others=picked.filter(kroot);log.lines.push('Кровь охотника: не-крууты не благословлены.');}}
    let s=1;try{s=Number(globalThis.game?.settings?.get('koronus','session'))||1;}catch{}
    for(const a of [actor,...others])await a.setFlag('koronus','stalkerBlood',{session:s,by:actor.name});
    log.lines.push(`Кровь охотника: ${[actor,...others].map(a=>a.name).join(', ')} — +1 ступень успеха на успешных Скрытности, Слежке и Бесшумном шаге до конца сессии.`);
    return log;
  }
  if(id==='organicMachine'){
    const {talentRank}=await import('./model.mjs');const rank=Math.max(1,talentRank(actor,'Органическая машина'));
    const chosen=Array.isArray(flagOf(actor,'organicMachine'))?flagOf(actor,'organicMachine'):[];
    if(chosen.length>=rank)throw Error(`Все ${rank} выбор(а) по рангам уже сделаны: ${chosen.join(', ')}.`);
    if(!c.choice||!ORGANIC_CHOICES.includes(c.choice))throw Error('Выберите мутацию или особенность из списка книги.');
    if(chosen.includes(c.choice))throw Error('Уже выбрано.');
    const next=[...chosen,c.choice];await actor.setFlag('koronus','organicMachine',next);
    const {MUTATIONS}=await import('../origins/rewards.mjs');
    if(MUTATIONS.some(m=>m.name===c.choice)){const extra=Array.isArray(flagOf(actor,'extraMutations'))?flagOf(actor,'extraMutations'):[];if(!extra.some(x=>x.name===c.choice))await actor.setFlag('koronus','extraMutations',[...extra,{name:c.choice,source:'Органическая машина'}]);
      log.lines.push(`Органическая машина: получена мутация «${c.choice}» — её механика применяется сама.`);}
    else log.lines.push(`Органическая машина: получена особенность «${c.choice}». Её механику применяет ведущий (в системе пока нет этой особенности).`);
    return log;
  }
  if(id==='glowyBubble'){
    if(combat?.started)await spendAction(actor,1,false,false,false,'Светящийся пузырь');
    const r=await featureCheck(actor,{stat:'wp',purpose:'talent:glowyBubble'},log,{label:'Светящийся пузырь: восстановить поле'});
    log.lines.push(r.success?`Светящийся пузырь: поле горит — укрытие ${Number(actor.system?.psy?.rating)||0} ОБ от выстрелов.`:'Светящийся пузырь: поле не вспыхнуло.');
    if(!r.success)await actor.setFlag('koronus','glowyBubbleOff',{combatId:combat?.id||null});else await actor.unsetFlag?.('koronus','glowyBubbleOff');
    return log;
  }
  return null;
}
