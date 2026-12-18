// Силы навигаторов на сцене: выполняет главный ведущий (общий обработчик действий), результат — в чат.
// Зоны «взгляда в глаз» рисуются шаблоном на сцене и снимаются в начале следующего хода.
import {insanityPatch} from '../insanity/points.mjs';
import {hallucinationAt,inaccurateReturn,NAVIGATOR_BY_ID,powerModifier,powerCost,gazeRadius,targetRange,gazeDamage,huskDamage,stupefyFatigue,secretBonus,tidesMultiplier} from './catalog.mjs';
import {navigatorView,curseActive,doldrumsAt,roundActive,INVESTIGATION_SKILLS} from './view.mjs';
export {navigatorEffects} from './view.mjs';
import {registerFeatureAction,createEventLog,spendAction,resolvePsychicHits,serial,NAV_IMMOLATE_ID} from '../weapons/runtime.mjs';
import {effectiveStat,tokenDocument,worldTime} from '../features/model.mjs';
import {featureCheck,mainGM} from '../features/runtime.mjs';
import {condition,removeCondition,hasCondition,canAct} from '../weapons/states.mjs';
import {center,scale,sightBlocked,lineBlocked} from '../play/geometry.mjs';
import {activeCombat} from '../play/mode.mjs';
import {turnState} from '../combat/state.mjs';
import {sceneCombat} from '../core/scene-context.mjs';

const MOD='koronus',F=(a,k)=>a?.getFlag?.(MOD,k);
const sign=n=>n>0?`+${n}`:`${n}`;
const getPath=(o,path)=>path.split('.').reduce((v,k)=>v?.[k],o);
const add=async(a,path,n)=>{if(!n)return;const cur=Number(getPath(a,path))||0;await a.update({[path]:cur+n});};
const addFatigue=(a,n)=>add(a,'system.fatigue.value',n);
const addInsanity=async(a,n)=>{if(n)await a.update(insanityPatch(a,n));};
const loseWounds=async(a,n)=>{if(n>0)await a.update({'system.wounds.value':(Number(a.system.wounds?.value)||0)-n});};
const stamp=()=>{const c=activeCombat();return c?.started?{combatId:c.id,round:c.round,turn:c.turn}:{time:worldTime()};};
const tokenUuid=t=>t?.uuid||t?.document?.uuid;
async function docFrom(uuid){if(!uuid)return null;try{const d=await fromUuid(uuid);if(!d)return null;return d.documentName==='Token'||(d.parent&&'x' in d&&d.actor!==undefined)?d:d.token||null;}catch{return null;}}

/** Не подвержен взору навигатора: неприкасаемые, неживые, демоны и иные создания Варпа. */
export function warpImmune(actor){
  if(!actor)return true;
  if(actor.getFlag?.(MOD,'untouchable')||actor.getFlag?.(MOD,'unliving'))return true;
  const names=Array.from(actor.items||[]).map(i=>String(i.name||''));
  if(names.some(n=>/^(демон|машина|неживой|неприкасаем|бездушн)/i.test(n)))return true;
  return /демон/i.test(String(actor.system?.bio?.race||''));
}
export const isDaemon=actor=>!!actor&&(Array.from(actor.items||[]).some(i=>/^демон/i.test(String(i.name||'')))||/демон/i.test(String(actor.system?.bio?.race||'')));
const meters=(a,b,scene)=>Math.hypot(center(a).x-center(b).x,center(a).y-center(b).y)/scale(scene);

/** Все, кто смотрит в варп-глаз: живые токены в радиусе и прямой видимости. */
export function gazeTargets(source,radius,{exclude=[]}={}){
  const scene=source?.parent;if(!scene)return [];
  return Array.from(scene.tokens||[]).filter(t=>t.id!==source.id&&t.actor&&!t.hidden&&!exclude.includes(t.uuid)
    &&meters(source,t,scene)<=radius+0.01&&!sightBlocked(source,t)&&!warpImmune(t.actor)&&!hasCondition(t.actor,'dead'));
}
/** Зона на сцене (видимый шаблон), снимается в начале следующего хода. */
async function zone(source,radius,event,color='#7a2fbf'){
  const scene=source?.parent;if(!scene)return null;const c=center(source);
  const [doc]=await scene.createEmbeddedDocuments('MeasuredTemplate',[{t:'circle',x:c.x,y:c.y,distance:radius,fillColor:color,borderColor:color,
    flags:{[MOD]:{navigatorArea:{event,...stamp()}}}}]);
  return doc;
}

async function navTest(actor,power,log,extra=0,label=''){
  const mod=powerModifier(power.id,power.rank)+extra;
  const q=power.skill?{skill:power.skill,purpose:'navigator'}:{stat:power.stat,purpose:'navigator'};
  return featureCheck(actor,q,log,{modifier:mod,label:`${label||power.name}${power.ship?'':` (${power.rankName})`}: ${power.statName} ${sign(mod)}`});
}
const cur=()=>{const c=activeCombat();return c?.started?{combatId:c.id,round:c.round}:null;};
async function hallucinate(t,log,{rounds=1,bonus=0,times=1}={}){
  for(let i=0;i<times;i++){const n=(await log.roll('1d10')).total,row=hallucinationAt(n);
    log.lines.push(`${t.name}: галлюцинации (5-5: ${n}${bonus?` +${bonus}`:''}) — «${row[0]}» ${row[1]} На ${rounds} раунд.`);
    if(row[2])await condition(t,row[2],rounds);}
}
async function opposed(actor,nav,target,log,mod=0){
  const res=await featureCheck(target,{stat:'wp',purpose:'navigatorOpposed',targetUuid:actor.uuid},log,{modifier:mod,label:`${target.name}: сопротивление (СВ${mod?` ${sign(mod)}`:''})`});
  const win=nav.success&&(!res.success||nav.degrees>res.degrees),margin=win?nav.degrees-(res.success?res.degrees:0):0;
  return {win,margin:Math.max(1,margin),res};
}
async function harm(actor,target,formula,log,event,{ignoreArmor=true,ignoreToughness=true,wardedOnly=false,damageType='Энергетический',penetration=0,sourceToken,targetToken}={}){
  return resolvePsychicHits(actor,target,{id:`nav:${event}`,name:'Сила навигатора',damage:formula,damageType,penetration,traits:[],propertyParameters:{},kind:'ranged',
    weaponClass:'Основное',mode:'single',trained:true,range:999999,ammoMax:0,warp:true},1,{ignoreArmor:wardedOnly?false:ignoreArmor,wardedOnly,ignoreToughness,defense:'none',sourceToken,targetToken,psychic:true},log,event);
}

// ---------- удержание взором ----------
export async function releaseGaze(actor,log,reason='навигатор применил другую силу'){
  const g=F(actor,'navigatorGaze');if(!g)return;
  const t=await docFrom(g.tokenUuid);if(t?.actor){await removeCondition(t.actor,'transfixed');log?.lines.push(`${t.actor.name} освобождён от взора: ${reason}.`);}
  await actor.setFlag(MOD,'navigatorGaze',null);
}

async function endDoldrums(a){
  for(const scene of game.scenes||[]){const list=scene.getFlag?.(MOD,'navigatorDoldrums')||[],mine=list.filter(x=>x.actorUuid===a.uuid);if(!mine.length)continue;
    await scene.setFlag(MOD,'navigatorDoldrums',list.filter(x=>x.actorUuid!==a.uuid));
    const ids=Array.from(scene.templates||[]).filter(t=>mine.some(m=>t.getFlag?.(MOD,'navigatorDoldrums')===m.id)).map(t=>t.id);if(ids.length)await scene.deleteEmbeddedDocuments('MeasuredTemplate',ids);}
}
async function endEbb(a,log){const src=F(a,'navigatorEbbSource');if(!src)return;
  for(const u of src.targets||[]){const t=await docFrom(u);if(t?.actor){await t.actor.setFlag(MOD,'navigatorEbb',null);log?.lines.push(`${t.actor.name}: время снова течёт обычно.`);}}
  await a.setFlag(MOD,'navigatorEbbSource',null);}
/** Скованный взором псайкер: прежде чем творить, должен победить навигатора в состязании Силы воли. true — сила заблокирована. */
export async function gazeContest(caster,log){
  const tok=tokenDocument(caster);if(!tok||!hasCondition(caster,'transfixed'))return false;
  const nav=Array.from(game.actors||[]).find(x=>F(x,'navigatorGaze')?.tokenUuid===tok.uuid);if(!nav)return false;
  const n=await featureCheck(nav,{stat:'wp',purpose:'navigatorOpposed'},log,{label:`${nav.name}: удержание взором (СВ)`});
  const c=await featureCheck(caster,{stat:'wp',purpose:'navigatorOpposed'},log,{label:`${caster.name}: вырваться из-под взора (СВ)`});
  const free=c.success&&(!n.success||c.degrees>n.degrees);
  log.lines.push(free?`${caster.name} пересиливает взор навигатора и творит психосилу.`:`${caster.name} скован взором ${nav.name}: психосила не сотворена.`);
  return !free;
}
/** «Дурной глаз» (адепт/мастер): проклятый в 5 м от псайкера. 0 — нет, 2 — феномены, 3 — варп-прорывы. */
export function curseNearby(caster){
  const tok=tokenDocument(caster),scene=tok?.parent;if(!scene)return 0;let rank=0;
  for(const t of scene.tokens||[]){const cu=F(t.actor,'navigatorCurse');if(!cu||!curseActive(cu)||cu.rank<2)continue;
    try{if(meters(tok,t,scene)<=5.01)rank=Math.max(rank,cu.rank);}catch{}}
  return rank;
}

// ---------- действия ----------
const RUN={};
RUN.tides=async(a,p,c,log,event)=>{
  const r=await navTest(a,p,log);await addFatigue(a,1);log.lines.push('+1 уровень усталости в конце раунда.');
  const combat=activeCombat();
  if(r.success){const mult=tidesMultiplier(p.rank),ag=effectiveStat(a,'ag').bonus,extra=ag*(mult-1);
    const cb=combat?.combatants?.find(x=>x.actor?.uuid===a.uuid);
    if(cb&&cb.initiative!=null){await cb.update({initiative:Number(cb.initiative)+extra});}
    await a.setFlag(MOD,'navigatorTides',{combatId:combat?.id||null,round:combat?.round??null,turn:combat?.started?turnState(a,combat).turn:null,added:cb?extra:0,combatantId:cb?.id||null,limit:p.rank<3?1:0,extra:p.rank>=3?2:0});
    log.lines.push(`Бонус Ловкости ×${mult} к инициативе: ${cb?`+${extra} (инициатива ${Number(cb.initiative)})`:`+${extra} (вне боя — учтите вручную)`}.`,
      p.rank<3?'В этот ход — лишь одно частичное действие.':'Мастер: +2 частичных (1 полное) действия в этом раунде.');}
  else if(r.degrees>=3){const t=tokenDocument(a),n=(await log.roll('1d5')).total;
    if(t)await t.update({hidden:true});await a.setFlag(MOD,'navigatorVanish',{tokenUuid:t?.uuid||null,combatId:combat?.id||null,returnRound:(combat?.round||0)+n});
    log.lines.push(`Провал на ${r.degrees} ступени: навигатор выпал из реальности и вернётся через ${n} раунд.`);}
  return log;
};
RUN.abyss=async(a,p,c,log)=>{
  const r=await navTest(a,p,log);if(!r.success)return log.lines.push('Варп молчит — сведений нет.'),log;
  for(const uuid of c.targets||[]){const t=(await docFrom(uuid))?.actor;if(!t)continue;
    const psy=Number(t.system?.psy?.rating)||0,cor=Number(t.system?.corruption)||0,mut=(F(t,'navigatorMutations')||[]).length+(Array.from(t.items||[]).filter(i=>/мутац/i.test(i.type+i.name)).length);
    const tainted=cor>=20||mut>0||isDaemon(t);
    log.lines.push(`${t.name}: ${isDaemon(t)?'создание Варпа; ':''}${psy?`пси-рейтинг ${psy}; `:'не псайкер; '}${tainted?'запятнан скверной':'скверны не видно'}.`);}
  if(!(c.targets||[]).length)log.lines.push('Отметьте цели (T), чтобы узнать их природу.');
  if(p.rank>=2)log.lines.push(`Адепт: чувствует возмущения Варпа в 100 км × ${effectiveStat(a,'per').bonus} (в космосе — ${effectiveStat(a,'per').bonus} ПЕ).`);
  if(p.rank>=3)log.lines.push(`Мастер: чувствует применение психосил в ${10*effectiveStat(a,'per').bonus} м.`);
  return log;
};
RUN.voidWatcher=async(a,p,c,log)=>{const r=await navTest(a,p,log),pb=effectiveStat(a,'per').bonus,k=p.rank===3?5:p.rank===2?2:1;
  log.lines.push(r.success?`Обзор пустоты: ${pb*k} ПЕ (вне боя ${(p.rank===3?100000:p.rank===2?10000:1000)*pb} км). Находки сообщает ведущий.`:'Пустота не раскрывает тайн.');
  if(r.success&&p.rank>=2){const d=await featureCheck(a,{stat:'wp',purpose:'navigator'},log,{modifier:p.rank===3?10:-10,label:`Подробности объекта: СВ ${p.rank===3?'+10':'−10'}`});log.lines.push(d.success?'Подробности объекта раскрыты (сообщает ведущий).':'Подробности скрыты.');}
  return log;};
RUN.tracks=async(a,p,c,log)=>{const r=await navTest(a,p,log),pb=effectiveStat(a,'per').bonus;
  log.lines.push(r.success?`След взят: давностью до ${pb} ${p.rank===3?'лет':p.rank===2?'месяцев (и в Варпе)':'недель'}. Сведения сообщает ведущий.`:'След потерян.');return log;};
RUN.cloud=async(a,p,c,log)=>{const r=await navTest(a,p,log);if(!r.success)return log.lines.push('Покров не сложился.'),log;
  const wb=effectiveStat(a,'wp').bonus;await a.setFlag(MOD,'navigatorCloud',{rank:p.rank,radius:p.rank>=3?wb:0,at:stamp()});
  log.lines.push(`Мгла в Варпе: заметить навигатора пси-зрением и демонам — тест Восприятия ${p.rank>=2?'−10':'+0'}${p.rank>=3?`; укрыты все в ${wb} м`:''}. Пока покров держится, другие силы недоступны.`);return log;};
RUN.wake=async(a,p,c,log)=>{
  if(p.rank===1){await addFatigue(a,1);log.lines.push('Следы корабля заметены: «Следы среди звёзд» по нему −10. +1 усталость. Раз в сутки.');return log;}
  const r=p.rank===2?await navTest(a,p,log):{success:true,degrees:0};
  if(p.rank===2&&!r.success){await addFatigue(a,1);log.lines.push('Сработало как у послушника: −10; +1 усталость.');return log;}
  if(p.rank===2){log.lines.push(`Тесты Восприятия по следу корабля: −${10*r.degrees}.`);const t=await featureCheck(a,{stat:'t',purpose:'navigator'},log,{label:'Выносливость +0'});if(!t.success){await addFatigue(a,r.degrees);log.lines.push(`+${r.degrees} усталости.`);}return log;}
  log.lines.push('Следы уничтожены: «Следами среди звёзд» корабль не отследить.');const t=await featureCheck(a,{stat:'t',purpose:'navigator'},log,{label:'Выносливость +0'});
  if(!t.success){await condition(a,'unconscious');log.lines.push(`Навигатор без сознания ${(await log.roll('1d5+8')).total} ч. (ведущий снимет состояние).`);}return log;};
RUN.refresh=async(a,p,c,log)=>{const r=await navTest(a,p,log);if(!r.success)return log.lines.push('Ничего не произошло.'),log;
  const tb=Math.max(1,effectiveStat(a,'t').bonus),now=worldTime(),cur=Number(a.system.fatigue?.value)||0;
  if(p.rank===3){const days=(await log.roll('1d5+1')).total;await a.update({'system.fatigue.value':0});
    await a.setFlag(MOD,'navigatorRefresh',{amount:cur,until:now+days*86400,coma:true,days});log.lines.push(`Без сна и усталости ${days} дн.; затем кома на ${Math.max(1,days-tb)} дн. Снятая усталость (${cur}) вернётся.`);return log;}
  const n=Math.min(cur,r.degrees),hours=tb*(p.rank===2?2:1);await a.update({'system.fatigue.value':cur-n});
  await a.setFlag(MOD,'navigatorRefresh',{amount:n,until:now+hours*3600,adept:p.rank===2});
  log.lines.push(`Снято ${n} ур. усталости на ${hours} ч.; затем они вернутся${p.rank===2?' (без 8 часов отдыха — столько же ран)':''}.`);return log;};
RUN.foreshadow=async(a,p,c,log)=>{
  const now=worldTime(),uses=(F(a,'navigatorForeshadow')||[]).filter(t=>now-t<3600);
  const r=await navTest(a,p,log);
  if(uses.length){const n=(await log.roll(`${uses.length}d5`)).total;await addInsanity(a,n);log.lines.push(`Повторное прозрение за час: +${n} безумия.`);}
  await a.setFlag(MOD,'navigatorForeshadow',[...uses,now]);
  if(!r.success)return log.lines.push('Будущее затуманено.'),log;
  const combat=activeCombat();
  await a.setFlag(MOD,'navigatorSecrets',{count:3,rank:p.rank,combatId:combat?.started?combat.id:null,untilRound:combat?.started?combat.round+(p.rank>=3?5:1):null,untilTime:combat?.started?null:now+(p.rank>=3?30:12)});
  log.lines.push(`Три секрета будущего. Потратьте их кнопкой «Секреты прозрения» перед тестом: +10 за секрет. Пропадут ${p.rank>=3?'через 5 раундов':'после следующего раунда'}.`);return log;};
RUN.course=async(a,p,c,log,event,ctx)=>{
  const r=await navTest(a,p,log);await addFatigue(a,1);log.lines.push('+1 уровень усталости.');
  if(r.success){const t=ctx.source,gs=t.parent.grid.size;await t.update({x:Math.round(c.point.x-t.width*gs/2),y:Math.round(c.point.y-t.height*gs/2)},{koronusGrappleMove:true,animate:false,koronusTeleport:true});
    log.lines.push(`Навигатор шагнул в иное будущее и оказался в ${ctx.distance.toFixed(1)} м от прежнего места.`);}
  else if(r.degrees>=3){const n=(await log.roll('1d10')).total;await condition(a,'stunned',n);await addInsanity(a,1);log.lines.push(`Провал на ${r.degrees} ступени: оглушение на ${n} раунд., +1 безумие.`);}
  else{await condition(a,'stunned',1);log.lines.push('Провал: оглушение на 1 раунд, перемещения нет.');}
  return log;};
RUN.gaze=async(a,p,c,log,event,ctx)=>{
  const t=ctx.target.actor,nav=await navTest(a,p,log),o=await opposed(a,nav,t,log);
  if(!o.win)return log.lines.push(`${t.name} выдерживает взор.`),log;
  if(isDaemon(t)){
    if(p.rank>=3){await condition(t,'dead');log.lines.push(`${t.name}: варп-нестабильность — развоплощён и изгнан в Варп.`);return log;}
    await harm(a,t,p.rank===2?'2d10':'1',log,event,{sourceToken:ctx.source,targetToken:ctx.target});log.lines.push(`${t.name}: урон «Варп-нестабильности».`);}
  await condition(t,'transfixed');await a.setFlag(MOD,'navigatorGaze',{tokenUuid:ctx.target.uuid,sourceUuid:ctx.source.uuid,range:targetRange('gaze',p.rank,effectiveStat(a,'per').bonus),needSight:p.rank<3});
  log.lines.push(`${t.name} скован взором: не может двигаться; чтобы применить психосилу или «Демоническое присутствие», должен победить навигатора в состязании Силы воли. Освобождение — когда навигатор применит другую силу или цель выйдет за ${Number.isFinite(targetRange('gaze',p.rank,1))?`${targetRange('gaze',p.rank,effectiveStat(a,'per').bonus)} м`:'пределы'}${p.rank<3?' или из поля зрения':''}.`);
  return log;};
RUN.corrupt=async(a,p,c,log,event,ctx)=>{
  const t=ctx.target.actor,nav=await navTest(a,p,log),o=await opposed(a,nav,t,log);
  if(!o.win){const n=p.rank===1?1:(await log.roll(p.rank===2?'1d5':'1d10')).total;await addInsanity(a,n);log.lines.push(`${t.name} устоял. Навигатор получает ${n} безумия.`);return log;}
  {const {wardedAt}=await import('../defenses/armor-catalog.mjs');if(wardedAt(t,'body')||wardedAt(t,'head')){log.lines.push(`${t.name}: печати-обереги на броне отводят искажающую силу Варпа — порчи нет.`);return log;}}
  if(p.rank>=3){const {corruptionState}=await import('../corruption/runtime.mjs'),st=corruptionState(t),cur=Number(t.system.corruption)||0;
    st.pending.push({id:`malignancy-navigator-${event}`,kind:'malignancy',threshold:Math.max(10,Math.floor(cur/10)*10),value:cur});await t.setFlag(MOD,'corruptionChecks',st);
    log.lines.push(`${t.name} должен немедленно пройти тест осквернения (вкладка «Порча» листа).`);return log;}
  const n=(await log.roll(p.rank===2?'1d10':'1d5')).total,before=Number(t.system.corruption)||0;await t.update({'system.corruption':before+n});
  const {observeCorruption}=await import('../corruption/runtime.mjs');await observeCorruption(t,before,before+n);
  log.lines.push(`${t.name} получает ${n} очков порчи.`);return log;};
RUN.husk=async(a,p,c,log,event,ctx)=>{
  const t=ctx.target.actor,nav=await navTest(a,p,log),o=await opposed(a,nav,t,log);
  if(!o.win)return log.lines.push(`${t.name} выдерживает взор.`),log;
  await harm(a,t,huskDamage(p.rank,o.margin),log,event,{ignoreToughness:false,wardedOnly:true,damageType:'Режущий',sourceToken:ctx.source,targetToken:ctx.target});
  await condition(t,'prone');log.lines.push(`${t.name} сбит с ног.`);
  if(p.rank>=3){await condition(t,'pinned');log.lines.push(`${t.name} подавлен огнём.`);}
  return log;};
async function areaPower(a,p,c,log,event,ctx,apply,{onLose}={}){
  const nav=await navTest(a,p,log),averts=new Set(c.averts||[]);
  await zone(ctx.source,ctx.radius,event,p.id==='redTide'?'#b3261e':'#7a2fbf');
  if(!ctx.targets.length)log.lines.push(`В ${ctx.radius} м никто не смотрит в варп-глаз.`);
  for(const tok of ctx.targets){const t=tok.actor,bonus=averts.has(tok.uuid)&&!(p.id==='redTide'&&p.rank>=3)?30:0;
    const o=await opposed(a,nav,t,log,bonus);if(bonus)log.lines.push(`${t.name} отворачивается: +30.`);
    if(!o.win){log.lines.push(`${t.name} выдерживает взор.`);if(onLose&&o.res.success)await onLose(t);continue;}
    await apply(t,tok,o,nav);}
  return nav;
}
RUN.lidless=async(a,p,c,log,event,ctx)=>{const wb=effectiveStat(a,'wp').bonus;
  const nav=await areaPower(a,p,c,log,event,ctx,async(t,tok)=>{
    await harm(a,t,gazeDamage('lidless',p.rank,wb),log,event,{sourceToken:ctx.source,targetToken:tok});
    const rounds=p.rank===1?1:(await log.roll('1d5')).total;await condition(t,'stunned',rounds);log.lines.push(`${t.name} скручен агонией: оглушён на ${rounds} раунд.`);
    if(p.rank>=3&&(effectiveStat(t,'int').value>=20)){const sv=await featureCheck(t,{stat:'t',purpose:'navigatorDeath'},log,{modifier:-10,label:`${t.name}: трудный (−10) тест Выносливости`});
      if(!sv.success){await condition(t,'dead');log.lines.push(`${t.name} погибает от немигающего взора.`);return;}
      const n=(await log.roll('1d10')).total;await addInsanity(t,n);log.lines.push(`${t.name}: +${n} безумия.`);}
    else if(p.rank>=2){const n=(await log.roll('1d5')).total;await addInsanity(t,n);log.lines.push(`${t.name}: +${n} безумия.`);}
  });
  const f=nav.success?1:2;await addFatigue(a,f);log.lines.push(`Навигатор: +${f} усталости.`);return log;};
RUN.redTide=async(a,p,c,log,event,ctx)=>{const wb=effectiveStat(a,'wp').bonus;
  const nav=await areaPower(a,p,c,log,event,ctx,async(t,tok,o)=>{
    await harm(a,t,gazeDamage('redTide',p.rank,wb,o.margin),log,event,{ignoreToughness:false,wardedOnly:true,sourceToken:ctx.source,targetToken:tok});});
  if(p.rank===2){await addFatigue(a,1);log.lines.push('Навигатор: +1 усталость.');if(!nav.success){await loseWounds(a,2);log.lines.push('Провал: навигатор теряет 2 раны.');}}
  if(p.rank>=3){const w=(await log.roll('1d5')).total;await loseWounds(a,w);await a.setFlag(MOD,'navigatorLockout',{combatId:activeCombat()?.id||'free'});
    log.lines.push(`Навигатор теряет ${w} ран и до конца боя не может применять силы.`);
    if(!nav.success){const n=(await log.roll('1d10')).total;await addFatigue(a,n);log.lines.push(`Провал: +${n} усталости.`);}}
  return log;};
RUN.stupefy=async(a,p,c,log,event,ctx)=>{
  const nav=await areaPower(a,p,c,log,event,ctx,async t=>{
    const n=stupefyFatigue((await log.roll('1d5+4')).total,effectiveStat(t,'t').bonus);await addFatigue(t,n);log.lines.push(`${t.name}: +${n} усталости.`);
    if(p.rank>=2){const {fearTest}=await import('../combat/fear.mjs');await fearTest(t,{level:p.rank>=3?3:2,sourceKey:`navigator:${event}`,sourceToken:ctx.source.uuid},log);}});
  if(p.rank===2&&!nav.success){await addFatigue(a,2);log.lines.push('Провал: навигатор +2 усталости.');}
  if(p.rank>=3){await addFatigue(a,2);log.lines.push('Навигатор: +2 усталости.');}
  return log;};
RUN.disrupt=async(a,p,c,log,event,ctx)=>{
  const r=await navTest(a,p,log);if(!r.success)return log.lines.push('Варп не поддался.'),log;
  const wb=effectiveStat(a,'wp').bonus,s=ctx.ship.state,round=ctx.combat?.round||0;
  s.effects.navDisrupt={radius:wb*(p.rank>=2?2:1),dos:r.degrees,rank:p.rank,untilRound:round+1,by:a.name};
  await ctx.ship.actor.setFlag(MOD,'spaceShip',s);
  log.lines.push(`Варп вокруг «${s.name}» бурлит в ${s.effects.navDisrupt.radius} ПЕ до конца следующего раунда: уходящие в Варп корабли — Пилотирование −${10*r.degrees}, провал — ${p.rank===1?'1 урон':p.rank===2?'1к5 урона':`1к5+${r.degrees} урона`} корпусу и прыжок откладывается.`);return log;};
RUN.deck=async(a,p,c,log,event,ctx)=>{
  const s=ctx.ship.state,ib=effectiveStat(a,'int').bonus;
  if(p.rank>=2&&s.effects.navBoostUsed)throw Error('«Перебор колоды» (адепт) — раз за космический бой для этого корабля.');
  const r=await navTest(a,p,log);
  if(!r.success){if(p.rank>=2&&r.degrees>=1){const f=p.rank===3?4:2;await addFatigue(a,f);log.lines.push(`Провал: +${f} усталости.`);}return log.lines.push('Будущее не выстроилось.'),log;}
  if(p.rank===1){s.effects.navDeck={value:5*ib,by:a.name};log.lines.push(`«${s.name}»: +${5*ib} к следующему манёвру или стрельбе.`);}
  else{const round=ctx.combat?.round||0,n=p.rank===3?(await log.roll('1d5')).total:1;
    s.effects.navBoost={speed:ib,armour:ib,untilRound:round+n-1,by:a.name};s.effects.navBoostUsed=true;
    log.lines.push(`«${s.name}»: скорость и броня +${ib} на ${n} стратегический ход.`);
    if(p.rank===3){await addFatigue(a,2);log.lines.push('Навигатор: +2 усталости.');}}
  await ctx.ship.actor.setFlag(MOD,'spaceShip',s);return log;};

// ---------- «Руководство по силам Варпа» ----------
RUN.inward=async(a,p,c,log)=>{
  const now=worldTime(),last=Number(F(a,'navigatorInwardAt'));if(Number.isFinite(last)&&now-last<86400)throw Error('«Внутренний взор» — не чаще раза в 24 часа.');
  const r=await navTest(a,p,log);await a.setFlag(MOD,'navigatorInwardAt',now);if(!r.success)return log.lines.push('Покой не достигнут.'),log;
  const n=Math.min(Number(a.system.fatigue?.value)||0,p.rank);if(n)await a.update({'system.fatigue.value':(Number(a.system.fatigue.value)||0)-n});
  const bonus=p.rank===1?{investigation:10,until:now+3600}:{navigation:p.rank===2?5:10,until:now+(p.rank===2?3600:8*3600)};
  await a.setFlag(MOD,'navigatorInward',bonus);
  log.lines.push(`Медитация (5 минут): снято ${n} ур. усталости. ${p.rank===1?'+10 к первому следственному тесту в течение часа.':`+${bonus.navigation} к «Навигации (Варп)» на ${p.rank===2?'час':'8 часов'}.`}`);return log;};
RUN.evilEye=async(a,p,c,log,event,ctx)=>{
  const t=ctx.target.actor;if(F(t,'navigatorCurse')&&curseActive(F(t,'navigatorCurse')))throw Error(`${t.name} уже проклят.`);
  const nav=await navTest(a,p,log),o=await opposed(a,nav,t,log);if(!o.win)return log.lines.push(`${t.name} устоял перед дурным глазом.`),log;
  const days=(await log.roll('1d5')).total+o.margin;
  await t.setFlag(MOD,'navigatorCurse',{rank:p.rank,by:a.name,until:worldTime()+days*86400});
  log.lines.push(`${t.name} проклят на ${days} дн.: оружие «Ненадёжное», −10 ко всем тестам${p.rank>=2?', −20 к социальным':''}. Снять — потратить очко судьбы (кнопка в боевом окне).${p.rank>=2?` Псайкеры в 5 м от проклятого бросают ${p.rank>=3?'варп-прорывы':'психические феномены'} при сотворении.`:''}`);return log;};
RUN.watcher=async(a,p,c,log,event,ctx)=>{
  const t=ctx.target.actor,r=await navTest(a,p,log);if(!r.success)return log.lines.push('Природа цели скрыта.'),log;
  const {record}=await import('../weapons/runtime.mjs'),arm=record(t).armor||{},names={head:'голова',body:'тело',leftArm:'л. рука',rightArm:'п. рука',leftLeg:'л. нога',rightLeg:'п. нога'};
  log.lines.push(`${t.name}: броня — ${Object.entries(names).map(([k,n])=>`${n} ${Number(arm[k]?.rating)||0}${arm[k]?.warded?' (обереги)':''}`).join(', ')}; БВ ${effectiveStat(t,'t').bonus}; пси-рейтинг ${Number(t.system?.psy?.rating)||0}.`);
  if(p.rank>=2){const field=t.getFlag?.(MOD,'combatData')?.field,{activeCasts}=await import('../psychic/model.mjs'),casts=activeCasts(t).map(x=>x.name||x.powerId);
    log.lines.push(`Скрытая защита: ${field?.active&&field.rating>0?`поле ${field.name||''} (${field.rating})`:'поля нет'}; поддерживаемые психосилы: ${casts.join(', ')||'нет'}.`);}
  if(p.rank>=3){const {learned}=await import('../psychic/catalog.mjs'),psy=learned(t).map(x=>x.power.name),nav=navigatorView(t).filter(x=>!x.ship).map(x=>x.name);
    log.lines.push(`Известные психосилы: ${psy.join(', ')||'нет'}; силы навигатора: ${nav.join(', ')||'нет'}.`);}
  return log;};
RUN.vigil=async(a,p,c,log,event,ctx)=>{
  const r=await navTest(a,p,log);if(!r.success)return log.lines.push('Течения Варпа не прочитаны.'),log;
  const combat=activeCombat(),ally=ctx.ally?.actor;
  const who=p.rank>=3&&ally?ally:a;
  await who.setFlag(MOD,'navigatorVigil',{combatId:combat?.id||null,rank:p.rank,debtor:a.uuid,by:a.name});
  log.lines.push(`${who.name}: до конца сцены — ещё одно уклонение за раунд; оно тратит частичное действие следующего хода ${a.name}.${p.rank>=2?' При этом уклонении — свободное передвижение на половинную скорость.':''}`);return log;};
RUN.pass=async(a,p,c,log,event,ctx)=>{
  const r=await navTest(a,p,log);if(!r.success)return log.lines.push('Оберег не сложился.'),log;
  const minutes=effectiveStat(a,'wp').bonus*(p.rank>=3?2:1),until=worldTime()+minutes*60,targets=ctx.targets.length?ctx.targets:[ctx.target].filter(Boolean);
  for(const tok of targets){const t=tok.actor;if(F(t,'navigatorPass')&&worldTime()<F(t,'navigatorPass').until){log.lines.push(`${t.name}: оберег уже действует.`);continue;}
    await t.setFlag(MOD,'navigatorPass',{reduce:p.rank>=2?2:1,min:p.rank>=2?0:1,until,by:a.uuid});log.lines.push(`${t.name}: получаемая порча −${p.rank>=2?2:1}${p.rank>=2?'':' (не ниже 1)'} на ${minutes} мин.`);}
  return log;};
RUN.visions=async(a,p,c,log,event,ctx)=>{
  const nav=await areaPower(a,p,c,log,event,ctx,async(t,tok,o)=>{
    await hallucinate(t,log,{rounds:o.margin,bonus:p.rank===2?20:p.rank>=3?50:0,times:p.rank>=3?2:1});
    if(p.rank===2){await addInsanity(t,2);log.lines.push(`${t.name}: +2 безумия.`);}
    if(p.rank>=3){const n=(await log.roll('1d5+1')).total;await addInsanity(t,n);log.lines.push(`${t.name}: +${n} безумия.`);}
  },{onLose:async t=>{if(p.rank===2){await addInsanity(a,1);log.lines.push(`Проигрыш против ${t.name}: навигатор +1 безумие.`);}
    if(p.rank>=3){await addInsanity(a,1);await hallucinate(a,log,{rounds:1});}}});
  await addFatigue(a,1);log.lines.push('Навигатор: +1 усталость.');return log;};
RUN.oblivion=async(a,p,c,log,event,ctx)=>{
  const r=await navTest(a,p,log);if(!r.success)return log.lines.push('Уязвимые места не найдены.'),log;
  const pb=effectiveStat(a,'per').bonus,combat=activeCombat();
  await a.setFlag(MOD,'navigatorOblivion',{target:ctx.target.actor.uuid,bonus:pb*(p.rank>=3?2:1),pierce:p.rank>=2,ignoreFields:p.rank>=3,combatId:combat?.id||null,untilRound:(combat?.round||0)+1+r.degrees,usedTurn:null});
  log.lines.push(`${ctx.target.actor.name}: первая атака навигатора за ход наносит +${pb*(p.rank>=3?2:1)} урона${p.rank>=2?' без брони и БВ':''}${p.rank>=3?', поля и психическая защита не помогают':''} — до конца раунда ${(combat?.round||0)+1+r.degrees}.`);return log;};
RUN.seekPath=async(a,p,c,log)=>{
  const r=await navTest(a,p,log);if(!r.success)return log.lines.push('Путь не найден.'),log;
  const combat=activeCombat();
  await a.setFlag(MOD,'navigatorSeekPath',{rank:p.rank,combatId:combat?.id||null,untilRound:(combat?.round||0)+1+r.degrees});
  log.lines.push(`Восприятие вместо Ближнего и Дальнего боя до конца раунда ${(combat?.round||0)+1+r.degrees}.${p.rank>=2?` Парирование и уклонение от атак навигатора −${p.rank>=3?20:10}.`:''}`);return log;};
RUN.doldrums=async(a,p,c,log,event,ctx)=>{
  const r=await navTest(a,p,log);if(!r.success)return log.lines.push('Затишье не найдено.'),log;
  const radius=5*effectiveStat(a,'per').bonus,rounds=p.rank>=3?4+2*r.degrees:2+r.degrees,combat=activeCombat(),src=ctx.source||tokenDocument(a);
  const entry={id:event,tokenUuid:src?.uuid,actorUuid:a.uuid,radius,rank:p.rank,combatId:combat?.id||null,untilRound:(combat?.round||0)+rounds};
  if(src?.parent){const list=(src.parent.getFlag?.(MOD,'navigatorDoldrums')||[]).filter(x=>x.actorUuid!==a.uuid);await src.parent.setFlag?.(MOD,'navigatorDoldrums',[...list,entry]);
    const cc=center(src);await src.parent.createEmbeddedDocuments('MeasuredTemplate',[{t:'circle',x:cc.x,y:cc.y,distance:radius,fillColor:'#3b6ea8',borderColor:'#3b6ea8',flags:{[MOD]:{navigatorDoldrums:event}}}]);}
  log.lines.push(`Тишина в Эфире: радиус ${radius} м на ${rounds} раунд. Псайкеры в зоне −10 к сотворению${p.rank>=2?' и без бонуса пси-рейтинга':''}; демоны в конце хода — Выносливость или ${p.rank>=2?`1к5+${effectiveStat(a,'per').bonus} урона`:'оглушение'}. Навигатор в конце хода — Выносливость или 1 усталость.`);return log;};
RUN.ebb=async(a,p,c,log,event,ctx)=>{
  const nav=await navTest(a,p,log),main=ctx.target,wb=effectiveStat(a,'wp').bonus,combat=activeCombat();
  const victims=[main,...(p.rank>=2?Array.from(main.parent.tokens||[]).filter(t=>t.id!==main.id&&t.id!==ctx.source.id&&t.actor&&meters(main,t,main.parent)<=wb+0.01):[])];
  const held=[];
  for(const tok of victims){const o=await opposed(a,nav,tok.actor,log);if(!o.win){log.lines.push(`${tok.actor.name} не замедлен.`);continue;}
    await tok.actor.setFlag(MOD,'navigatorEbb',{by:a.uuid,rank:p.rank,combatId:combat?.id||null});held.push(tok.uuid);
    if(p.rank>=3){await condition(tok.actor,'stunned',1);log.lines.push(`${tok.actor.name} выпал из времени — оглушён.`);}
    log.lines.push(`${tok.actor.name}: без реакций, замедлен; уклонение и парирование против его атак +${p.rank>=2?20:10}.`);}
  if(held.length){const turn=combat?.started?turnState(a,combat).turn:null;await a.setFlag(MOD,'navigatorEbbSource',{targets:held,turn,sustained:turn,combatId:combat?.id||null});
    log.lines.push('Поддерживать — частичное действие каждый ход (кнопка «Поддержать “Приливы и отливы”»), иначе сила закончится в конце хода.');}
  return log;};
// ---------- действия на борту ----------
RUN.interference=async(a,p,c,log,event,ctx)=>{
  const t=ctx.foe;if(!t)throw Error('Отметьте вражеский корабль (T).');
  const r=await navTest(a,p,log);if(!r.success)return log.lines.push('Варп не скрыл корабль.'),log;
  const round=ctx.combat?.round||0;t.state.effects.navInterfere={value:-10,untilRound:round+r.degrees,by:a.name};await t.actor.setFlag(MOD,'spaceShip',t.state);
  log.lines.push(`«${t.state.name}»: −10 к обнаружению до конца раунда ${round+r.degrees}.`);return log;};
RUN.scanAether=async(a,p,c,log,event,ctx)=>{
  const r=await navTest(a,p,log);if(!r.success)return log.lines.push('Тени Варпа не прочитаны.'),log;
  const range=3*effectiveStat(a,'per').bonus,me=ctx.ship.token,gs=me.parent.grid.size,cell=t=>({x:Math.round(t.x/gs),y:Math.round(t.y/gs)});
  const dist=(p1,p2)=>Math.max(Math.abs(p1.x-p2.x),Math.abs(p1.y-p2.y));
  const found=Array.from(me.parent.tokens).filter(t=>t.id!==me.id&&t.actor?.getFlag?.(MOD,'spaceShip')&&dist(cell(t),cell(me))<=range).map(t=>`${t.actor.getFlag(MOD,'spaceShip').name} (${dist(cell(t),cell(me))} ПЕ)`);
  const s=ctx.ship.state;s.effects.navAugur={untilRound:(ctx.combat?.round||0)+1};await ctx.ship.actor.setFlag(MOD,'spaceShip',s);
  log.lines.push(`Сканирование Эфира на ${range} ПЕ: ${found.join(', ')||'кораблей нет'}. Ауспик «${s.name}» считается исправным до следующего стратегического хода.`);return log;};
RUN.emergencyJump=async(a,p,c,log,event,ctx)=>{
  const s=ctx.ship.state,tok=ctx.ship.token,round=ctx.combat?.round||0;if(s.effects.warpJump)throw Error('Корабль уже в Варпе.');
  const r=await navTest(a,p,log);
  const jump={returnRound:round+1,x:tok.x,y:tok.y,failed:!r.success,by:a.name};
  if(!r.success){const d1=(await log.roll('1d10')).total%10,d2=(await log.roll('1d10')).total%10,n=d1*10+d2||100,total=n+(d1===d2?50:0);
    jump.where=inaccurateReturn(total);jump.roll=total;jump.incursion=d1===9||d2===9;}
  s.effects.warpJump=jump;await ctx.ship.actor.setFlag(MOD,'spaceShip',s);await tok.update({hidden:true});
  log.lines.push(r.success?`«${s.name}» ушёл в Варп и вернётся на то же место в начале своего следующего хода (если там окажется корабль — оба будут уничтожены). Возможны наваждения Варпа.`
    :`Провал: «${s.name}» ушёл в Варп, но вернётся не туда — неточное возвращение ${jump.roll}: ${jump.where}.${jump.incursion?' Выпала девятка: ведущий бросает по таблице 2-8 «Вторжения из Варпа».':''}`);return log;};
// ---------- подготовка цели и проверки до траты действий ----------
async function prepare(a,p,c,author){
  const ctx={};
  if(['area','target','move','cone'].includes(p.mode)||['abyss','doldrums','vigil'].includes(p.id)){
    ctx.source=(await docFrom(c.source))||tokenDocument(a);
  }
  if(p.id==='doldrums'&&!ctx.source)throw Error('Нужен токен навигатора на сцене.');
  if(p.mode==='area'){if(!ctx.source)throw Error('Нужен токен навигатора на сцене.');
    ctx.radius=gazeRadius({smoke:!!c.smoke});ctx.targets=gazeTargets(ctx.source,ctx.radius);}
  if(p.mode==='target'){if(!ctx.source)throw Error('Нужен токен навигатора на сцене.');
    ctx.target=await docFrom(c.target||c.targets?.[0]);
    if(p.id==='evilEye'&&ctx.target?.actor&&curseActive(F(ctx.target.actor,'navigatorCurse')))throw Error(`${ctx.target.actor.name} уже проклят.`);if(!ctx.target?.actor)throw Error('Отметьте цель (T).');
    if(ctx.target.parent?.id!==ctx.source.parent?.id)throw Error('Цель на другой сцене.');
    if(warpImmune(ctx.target.actor)&&['corrupt','husk','evilEye','ebb'].includes(p.id))throw Error(`${ctx.target.actor.name}: взор навигатора не действует (неприкасаемый, неживой или демон).`);
    const range=targetRange(p.id,p.rank,effectiveStat(a,'per').bonus),d=meters(ctx.source,ctx.target,ctx.source.parent);
    if(d>range+0.01)throw Error(`Цель дальше ${range} м (${d.toFixed(1)} м).`);
    if(!(p.id==='gaze'&&p.rank>=3)&&sightBlocked(ctx.source,ctx.target))throw Error('Цель вне поля зрения навигатора.');}
  if(p.mode==='move'){if(!ctx.source)throw Error('Нужен токен навигатора на сцене.');
    if(!c.point||!Number.isFinite(c.point.x)||!Number.isFinite(c.point.y))throw Error('Выберите точку назначения.');
    const sc=ctx.source.parent,from=center(ctx.source),max=effectiveStat(a,'per').bonus*(p.rank>=2?2:1);
    ctx.distance=Math.hypot(c.point.x-from.x,c.point.y-from.y)/scale(sc);
    if(ctx.distance>max+0.01)throw Error(`Точка дальше ${max} м (${ctx.distance.toFixed(1)} м).`);
    if(lineBlocked(sc,from,c.point,'move'))throw Error('Туда нельзя пройти обычным способом — путь перекрыт.');}
  if(p.id==='vigil'&&p.rank>=3&&c.target){ctx.source=(await docFrom(c.source))||tokenDocument(a);ctx.ally=await docFrom(c.target);
    if(ctx.ally&&ctx.source&&meters(ctx.source,ctx.ally,ctx.source.parent)>effectiveStat(a,'per').bonus+0.01)throw Error(`Союзник дальше ${effectiveStat(a,'per').bonus} м.`);}
  if(p.id==='pass'&&p.rank>=2&&(c.targets||[]).length>1){ctx.targets=[];for(const u of c.targets.slice(0,effectiveStat(a,'per').bonus)){const t=await docFrom(u);
    if(t?.actor&&ctx.source&&meters(ctx.source,t,ctx.source.parent)<=3*effectiveStat(a,'per').bonus+0.01)ctx.targets.push(t);}}
  else if(p.id==='pass')ctx.targets=[];
  if(p.mode==='space'){const scene=game.scenes.get(c.sceneId),tok=scene?.tokens?.get(c.shipTokenId),ship=tok?.actor,state=ship?.getFlag(MOD,'spaceShip');
    if(!state)throw Error('Выберите свой корабль в космическом бою.');
    if(!ship.testUserPermission(author,'OWNER'))throw Error('Это не ваш корабль.');
    state.effects??={};ctx.ship={actor:ship,state:structuredClone(state),token:tok};ctx.combat=sceneCombat(scene);
    const turn=`${ctx.combat?.id}:${ctx.combat?.round}`,used=F(a,'navigatorSpaceTurn');
    if(ctx.combat?.started&&used===turn&&!author.isGM)throw Error('В космическом бою — одна сила навигатора за стратегический ход.');
    ctx.spaceTurn=p.id==='emergencyJump'?null:turn;
    if(p.id==='interference'){const foe=scene.tokens.get(c.foeTokenId),fs=foe?.actor?.getFlag(MOD,'spaceShip');if(!fs||fs.side===state.side)throw Error('Отметьте вражеский корабль (T).');
      const gs=scene.grid.size,d=Math.max(Math.abs(Math.round(foe.x/gs)-Math.round(tok.x/gs)),Math.abs(Math.round(foe.y/gs)-Math.round(tok.y/gs)));
      if(d>effectiveStat(a,'per').bonus)throw Error(`Корабль дальше ${effectiveStat(a,'per').bonus} ПЕ.`);fs.effects??={};ctx.foe={actor:foe.actor,state:structuredClone(fs)};}}
  return ctx;
}

export async function navigatorPowerAction(a,c,event,author){
  const log=createEventLog(),op=c.operation||'use';
  if(op==='endCloud'){await a.setFlag(MOD,'navigatorCloud',null);log.lines.push('Мгла в Варпе снята.');return log;}
  if(op==='releaseGaze'){await releaseGaze(a,log,'навигатор отпустил');return log;}
  if(op==='removeCurse'){const cu=F(a,'navigatorCurse');if(!cu)throw Error('Проклятия нет.');const fate=Number(a.system.fate?.value)||0;if(fate<1)throw Error('Нет очков судьбы.');
    await a.update({'system.fate.value':fate-1});await a.setFlag(MOD,'navigatorCurse',null);log.lines.push(`${a.name} тратит очко судьбы и сбрасывает «Дурной глаз».`);return log;}
  if(op==='dispelDoldrums'){await endDoldrums(a);log.lines.push('Тишина в Эфире развеяна (свободное действие).');return log;}
  if(op==='sustainEbb'){const src=F(a,'navigatorEbbSource');if(!src)throw Error('«Приливы и отливы» не действуют.');canAct(a);
    await spendAction(a,1,false,false,false,'Навигатор: поддержание «Приливов и отливов»');const combat=activeCombat();
    await a.setFlag(MOD,'navigatorEbbSource',{...src,sustained:combat?.started?turnState(a,combat).turn:null});log.lines.push('«Приливы и отливы» поддержаны в этом ходу.');return log;}
  if(op==='endEbb'){await endEbb(a,log);return log;}
  if(op==='secrets'){const s=F(a,'navigatorSecrets'),n=Math.max(1,Math.min(3,Number(c.count)||1));
    if(!s||!secretsActive(s))throw Error('Секретов прозрения нет или они уже пропали.');if(n>s.count)throw Error(`Осталось секретов: ${s.count}.`);
    const back=[];for(let i=1;i<n;i++)back.push((await log.roll('1d10')).total);
    const value=secretBonus(n,s.rank,back);await a.setFlag(MOD,'navigatorSecrets',{...s,count:s.count-n});
    await a.setFlag(MOD,'navigatorSecretArmed',{value,at:Date.now()});
    log.lines.push(`Потрачено секретов: ${n}${back.length?` (к10: ${back.join(', ')})`:''}. Следующий тест: ${sign(value)}.`);return log;}
  const p=navigatorView(a).find(x=>x.id===c.id);if(!p)throw Error('Сила навигатора не изучена.');
  if(p.id==='immolate')throw Error('«Сожжение души» применяется как оружие «Сожжение души (сила навигатора)» в боевом окне.');
  if(F(a,'navigatorCloud')&&p.id!=='cloud')throw Error('Пока поддерживается «Мгла в Варпе», другие силы недоступны. Сначала снимите покров.');
  const lock=F(a,'navigatorLockout');if(lock&&lock.combatId===(activeCombat()?.id||'free'))throw Error('После «Кары Красной волны» (мастер) силы недоступны до конца боя.');
  canAct(a);
  const ctx=await prepare(a,p,c,author);
  const cost=powerCost(p.id,p.rank),reaction=p.id==='course'&&p.rank>=3&&!!c.reaction;
  await spendAction(a,reaction?0:cost,reaction,false,false,`Навигатор: ${p.name}`);
  if(p.id!=='gaze')await releaseGaze(a,log);
  if(ctx.spaceTurn)await a.setFlag(MOD,'navigatorSpaceTurn',ctx.spaceTurn);
  log.lines.push(`${p.name} (${p.rankName}) — ${cost===2?'полное':cost===1?'частичное':reaction?'реакция':'свободное'} действие. Прорывы Варпа и феномены не бросаются.`);
  await RUN[p.id](a,p,c,log,event,ctx);
  return log;
}
registerFeatureAction('navigator:power',navigatorPowerAction,{preflight:()=>{}});

// ---------- секреты «Прозрения» как бонус к следующему тесту ----------
export function secretsActive(s){if(!s)return false;const combat=activeCombat();
  if(s.untilRound!=null)return combat?.id===s.combatId&&combat.round<=s.untilRound;
  return s.untilTime!=null&&worldTime()<=s.untilTime;}
// ---------- обслуживание: зоны, исчезновение, взор, волны, восстановление сил ----------
const isMain=()=>mainGM()?.id===game.user?.id;
Hooks.on('updateCombat',(combat,changes)=>{
  if(!isMain()||!('turn' in changes||'round' in changes))return;
  void serial(async()=>{
    for(const scene of game.scenes||[]){const old=Array.from(scene.templates||[]).filter(t=>{const f=t.getFlag?.(MOD,'navigatorArea');return f&&(f.combatId!==combat.id||f.round!==combat.round||f.turn!==combat.turn);}).map(t=>t.id);
      if(old.length)await scene.deleteEmbeddedDocuments('MeasuredTemplate',old);}
    if(!('round' in changes))return;
    for(const actor of game.actors||[]){
      const v=F(actor,'navigatorVanish');if(v&&v.combatId===combat.id&&combat.round>=v.returnRound){const t=await docFrom(v.tokenUuid);if(t)await t.update({hidden:false});await actor.setFlag(MOD,'navigatorVanish',null);
        await ChatMessage.create({speaker:ChatMessage.getSpeaker({actor}),content:`<p>${foundry.utils.escapeHTML(actor.name)} вернулся из потоков времени.</p>`});}
      const t=F(actor,'navigatorTides');if(t&&t.combatId===combat.id&&combat.round!==t.round){const cb=combat.combatants.get(t.combatantId);if(cb&&t.added&&cb.initiative!=null)await cb.update({initiative:Number(cb.initiative)-t.added});await actor.setFlag(MOD,'navigatorTides',null);}
      const s=F(actor,'navigatorSecrets');if(s&&!secretsActive(s)){await actor.setFlag(MOD,'navigatorSecrets',null);await actor.setFlag(MOD,'navigatorSecretArmed',null);}
    }
  }).catch(console.error);
});
Hooks.on('updateToken',(token,changes)=>{
  if(!isMain()||!('x' in changes||'y' in changes))return;
  void serial(async()=>{for(const actor of game.actors||[]){const g=F(actor,'navigatorGaze');if(!g||(g.tokenUuid!==token.uuid&&g.sourceUuid!==token.uuid))continue;
    const src=await docFrom(g.sourceUuid),tgt=await docFrom(g.tokenUuid);if(!src||!tgt)continue;
    const far=Number.isFinite(g.range)&&meters(src,tgt,src.parent)>g.range+0.01,hidden=g.needSight&&sightBlocked(src,tgt);
    if(far||hidden){const log=createEventLog();await releaseGaze(actor,log,far?'цель вне дальности':'цель скрылась из виду');
      await ChatMessage.create({speaker:ChatMessage.getSpeaker({actor}),content:log.lines.map(l=>`<p>${foundry.utils.escapeHTML(l)}</p>`).join('')});}}}).catch(console.error);
});
// Подготовленные секреты тратятся на первый бросок к100 персонажа.
Hooks.on('createChatMessage',message=>{
  if(!isMain())return;const actor=game.actors?.get?.(message.speaker?.actor);if(!actor?.getFlag?.(MOD,'navigatorSecretArmed'))return;
  const armed=actor.getFlag(MOD,'navigatorSecretArmed');if(Date.now()-armed.at<500)return;
  if(!(message.rolls||[]).some(r=>/d100/i.test(r.formula||'')))return;
  void actor.setFlag(MOD,'navigatorSecretArmed',null);
});
// Снятая «Освежением» усталость возвращается.
Hooks.on('updateWorldTime',now=>{
  if(!isMain())return;
  void serial(async()=>{for(const actor of game.actors||[]){const r=F(actor,'navigatorRefresh');if(!r||now<r.until)continue;
    await addFatigue(actor,r.amount);await actor.setFlag(MOD,'navigatorRefresh',null);
    await ChatMessage.create({speaker:ChatMessage.getSpeaker({actor}),content:`<p>${foundry.utils.escapeHTML(actor.name)}: действие «Освежения и оживления» закончилось — вернулось ${r.amount} ур. усталости.${r.adept?' Если не было 8 часов отдыха — столько же ран (ведущий).':''}${r.coma?' Навигатор впадает в кому.':''}</p>`});}}).catch(console.error);
});
export {NAV_IMMOLATE_ID};

// Конец хода: «Тишина в Эфире» (навигатор и демоны), «Приливы и отливы» без поддержки, сроки зон.
Hooks.on('updateCombat',(combat,changes)=>{
  if(!isMain()||!('turn' in changes||'round' in changes))return;
  const prev=combat.previous?.combatantId?combat.combatants.get(combat.previous.combatantId):null,ended=prev?.actor;
  void serial(async()=>{
    const log=createEventLog();
    for(const scene of game.scenes||[]){const list=scene.getFlag?.(MOD,'navigatorDoldrums')||[];if(!list.length)continue;
      const keep=list.filter(e=>roundActive(e,combat)),gone=list.filter(e=>!keep.includes(e));
      if(gone.length){await scene.setFlag(MOD,'navigatorDoldrums',keep);const ids=Array.from(scene.templates||[]).filter(t=>gone.some(g=>t.getFlag?.(MOD,'navigatorDoldrums')===g.id)).map(t=>t.id);
        if(ids.length)await scene.deleteEmbeddedDocuments('MeasuredTemplate',ids);log.lines.push('Тишина в Эфире рассеялась.');}
      if(!ended)continue;
      for(const e of keep){
        if(e.actorUuid===ended.uuid){const r=await featureCheck(ended,{stat:'t',purpose:'navigatorStrain'},log,{label:`${ended.name}: удержание затишья (Выносливость)`});if(!r.success){await addFatigue(ended,1);log.lines.push(`${ended.name}: +1 усталость.`);}}
        if(isDaemon(ended)&&doldrumsAt(ended)?.id===e.id){const r=await featureCheck(ended,{stat:'t',purpose:'navigatorDoldrums'},log,{label:`${ended.name}: демон в затишье Варпа (Выносливость)`});
          if(!r.success){if(e.rank>=2){const src=await fromUuid(e.actorUuid).catch(()=>null),pb=src?effectiveStat(src,'per').bonus:0,n=(await log.roll(`1d5+${pb}`)).total;await loseWounds(ended,n);log.lines.push(`${ended.name}: ${n} энергетического урона без брони, БВ и «Демона».`);}
            else{await condition(ended,'stunned',1);log.lines.push(`${ended.name} оглушён на раунд.`);}}}}}
    if(ended){const src=F(ended,'navigatorEbbSource');if(src&&src.combatId===combat.id){const turn=`${combat.id}:${combat.previous?.round??combat.round}:${prev.id}`;
      if(src.sustained!==turn&&src.turn!==turn){await endEbb(ended,log);log.lines.push(`${ended.name} не поддержал «Приливы и отливы» — сила закончилась.`);}}}
    if(log.lines.length)await ChatMessage.create({rolls:log.rolls,content:`<section class="gwcs-chat"><h3>Силы навигаторов</h3>${log.lines.map(l=>`<p>${foundry.utils.escapeHTML(l)}</p>`).join('')}</section>`});
  }).catch(console.error);
});
Hooks.on('deleteCombat',combat=>{if(!isMain())return;void serial(async()=>{for(const actor of game.actors||[])for(const k of ['navigatorVigil','navigatorEbb','navigatorEbbSource','navigatorSeekPath','navigatorOblivion','navigatorLockout'])if(F(actor,k)?.combatId===combat.id)await actor.setFlag(MOD,k,null);}).catch(console.error);});
// «Оберег от порчи»: получаемая порча меньше.
Hooks.on('preUpdateActor',(actor,changes)=>{
  const next=foundry.utils.getProperty?.(changes,'system.corruption')??changes?.system?.corruption;if(next==null)return;
  const w=F(actor,'navigatorPass');if(!w||(Number(game.time?.worldTime)||0)>=w.until)return;
  const before=Number(actor.system?.corruption)||0,gain=Number(next)-before;if(!(gain>0))return;
  const reduced=Math.max(w.min,gain-w.reduce);if(reduced===gain)return;
  if(changes.system&&'corruption' in changes.system)changes.system.corruption=before+reduced;else changes['system.corruption']=before+reduced;
  ui.notifications?.info?.(`${actor.name}: «Оберег от порчи» — порча ${gain} → ${reduced}.`);
});
Hooks.on('updateWorldTime',now=>{
  if(!isMain())return;
  void serial(async()=>{for(const actor of game.actors||[]){const w=F(actor,'navigatorPass');if(!w||now<w.until)continue;await actor.setFlag(MOD,'navigatorPass',null);
    const nav=await fromUuid(w.by).catch(()=>null);if(!nav)continue;const log=createEventLog(),r=await featureCheck(nav,{stat:'t',purpose:'navigatorStrain'},log,{label:`${nav.name}: «Оберег от порчи» закончился (Выносливость)`});
    if(!r.success){await addFatigue(nav,1);log.lines.push(`${nav.name}: +1 усталость.`);}
    await ChatMessage.create({speaker:ChatMessage.getSpeaker({actor:nav}),rolls:log.rolls,content:log.lines.map(l=>`<p>${foundry.utils.escapeHTML(l)}</p>`).join('')});}}).catch(console.error);
});
// «Внутренний взор»: бонус к первому следственному тесту снимается после него.
const INVESTIGATION_NAMES=/Расспрос|Допрос|Проницательност|Поиск|Оценк|Логик|Запретн|Общие знания|Научные знания/i;
Hooks.on('createChatMessage',message=>{
  if(!isMain())return;const actor=game.actors?.get?.(message.speaker?.actor),w=actor?.getFlag?.(MOD,'navigatorInward');if(!w?.investigation)return;
  if(!(message.rolls||[]).some(r=>/d100/i.test(r.formula||''))||!INVESTIGATION_NAMES.test(`${message.flavor||''} ${message.content||''}`))return;
  void actor.setFlag(MOD,'navigatorInward',{...w,investigation:0});
});
