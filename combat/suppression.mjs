// Огонь на подавление и подавление огнём (базовая книга, гл. IX).
// Огонь на подавление: полное действие, длинная очередь, область 45° перед стрелком.
// Все в области — сложный (−20) тест подавления огнём (Сила воли) или «Подавлен».
// Стрелок — сложный (−20) тест Дальнего боя: успех — одно попадание по случайной цели
// в области, ещё одно за каждые две ступени успеха; 94–00 — осечка.
// Подавленный: одно частичное действие в ход, −20 к Дальнему бою; в конце своего хода
// тест Силы воли (+30, если по нему не стреляли с его прошлого хода) снимает эффект;
// вступив в ближний бой, эффект сбрасывается сразу.
import {hasCondition,condition,removeCondition,compatibleTarget,immune} from '../weapons/states.mjs';
import {hasTalent} from '../talents/model.mjs';

const seq=c=>(Number(c?.round)||0)*1000+(Number(c?.turn)||0);
export const SUPPRESSION_ANGLE=45;

/** Эффекты проверок подавленного персонажа (вызываются из featureEffects). */
export function pinnedEffects(actor,q={}){
  if(q.stat!=='bs'||q.skill||!hasCondition(actor,'pinned'))return [];
  return [{type:'modifier',stat:'bs',value:-20,source:'condition:pinned',sourceName:'Подавлен огнём',definitionId:'condition:pinned'}];
}
/** Подавленный может потратить лишь одно частичное действие за ход. */
export const pinnedActionLimit=actor=>hasCondition(actor,'pinned')?1:2;

/** Может ли оружие вести огонь на подавление (длинные очереди). */
export function canSuppress(w){return w?.kind==='ranged'&&!!w.modes?.auto&&Number(w.shots?.auto)>0;}
/** «Стреляй-стреляй-стреляй!»: огонь на подавление — частичное действие. */
export const suppressionCost=actor=>hasTalent(actor,'Стреляй-стреляй-стреляй!')?1:2;

/** Отметить, что по персонажу стреляли (для +30 к снятию подавления). */
export async function markShotAt(actor,combat=globalThis.game?.combat){
  if(!actor||!combat?.started)return;
  await actor.setFlag('koronus','shotAt',{combatId:combat.id,at:seq(combat)});
}
function shotSinceLastTurn(actor,combat){
  const shot=actor.getFlag('koronus','shotAt'),end=actor.getFlag('koronus','turnEndedAt');
  if(!shot||shot.combatId!==combat.id)return false;
  if(!end||end.combatId!==combat.id)return true;
  return shot.at>=end.at-1000;
}

/** Тест подавления огнём одного персонажа. Возвращает true, если подавлен. */
export async function pinningTest(target,{weapon,log,shooter}={}){
  const {featureCheck}=await import('../features/runtime.mjs');
  if(hasCondition(target,'pinned')){log.lines.push(`${target.name}: уже подавлен огнём.`);return true;}
  if(immune(target,'pinning')||immune(target,'pinned')){log.lines.push(`${target.name}: невосприимчив к подавлению огнём.`);return false;}
  const ward=target.getFlag?.('koronus','faithWard');
  if(ward?.pinning){log.lines.push(`${target.name}: ${ward.source} — невосприимчив к подавлению.`);return false;}
  if(hasTalent(target,'Последний герой')&&['Пистолет','Основное','Pistol','Basic'].includes(weapon?.weaponClass)){
    log.lines.push(`${target.name}: Последний герой — пистолеты и лёгкое оружие не подавляют.`);return false;}
  if(hasTalent(target,'Бесстрашие')){log.lines.push(`${target.name}: Бесстрашие — не подавляется огнём.`);return false;}
  const r=await featureCheck(target,{stat:'wp',purpose:'pinning'},log,{modifier:-20,label:`${target.name}: тест подавления огнём (−20)`});
  if(r.success)return false;
  {const {nannyGrabLine}=await import('../character/companions.mjs');const line=nannyGrabLine(target);if(line)log.lines.push(line);}
  await condition(target,'pinned');
  const combat=globalThis.game?.combat;
  await target.setFlag('koronus','pinnedBy',{by:shooter?.uuid||null,combatId:combat?.id||null,at:seq(combat)});
  log.lines.push(`${target.name} подавлен огнём: одно частичное действие в ход, −20 к Дальнему бою. В укрытии — не покидает его (кроме отступления); вне укрытия — следующий ход тратит, чтобы добраться до укрытия или уйти от стрелка.`);
  return true;
}

/** Попытка снять подавление в конце своего хода. */
export async function pinningRecovery(actor,log,combat=globalThis.game?.combat){
  if(!hasCondition(actor,'pinned'))return false;
  const {featureCheck}=await import('../features/runtime.mjs');
  const calm=combat?.started?!shotSinceLastTurn(actor,combat):false;
  const r=await featureCheck(actor,{stat:'wp',purpose:'pinningRecovery'},log,{modifier:calm?30:0,label:`${actor.name}: снять подавление огнём${calm?' (+30, по нему не стреляли)':''}`});
  if(r.success){await removeCondition(actor,'pinned');log.lines.push(`${actor.name} больше не подавлен и со следующего хода действует как обычно.`);}
  return r.success;
}
/** Вступив в ближний бой, персонаж сразу сбрасывает подавление. */
export async function breakPinningByMelee(actors,log){
  for(const a of actors)if(a&&hasCondition(a,'pinned')){await removeCondition(a,'pinned');log?.lines.push(`${a.name}: вступил в ближний бой — подавление огнём снято.`);}
}

const tokenCenter=t=>{const s=Number(t.parent?.grid?.size)||100;return {x:t.x+(t.width||1)*s/2,y:t.y+(t.height||1)*s/2};};
export function inSuppressionCone(point,origin,aim,range,angle=SUPPRESSION_ANGLE){
  const d=Math.hypot(point.x-origin.x,point.y-origin.y);if(d>range||d===0)return false;
  const delta=Math.atan2(point.y-origin.y,point.x-origin.x)-Math.atan2(aim.y-origin.y,aim.x-origin.x);
  return Math.abs(Math.atan2(Math.sin(delta),Math.cos(delta)))<=angle*Math.PI/360;
}

/** Выполняется у ведущего (запрос 'combat:suppress'). */
export async function suppressionAction(actor,c,event){
  const W=await import('../weapons/runtime.mjs'),R=await import('../weapons/rules.mjs'),{fromUuidSafe}=await helpers();
  const {featureCheck}=await import('../features/runtime.mjs');
  const log=W.createEventLog(),combat=globalThis.game?.combat;
  const data=W.record(actor);let w=data.weapons.find(x=>x.id===(c.weaponId||c.weapon));
  if(!w)throw Error('Оружие не найдено.');
  if(!canSuppress(w))throw Error('Огонь на подавление ведётся только оружием с длинными очередями.');
  w={...w,mode:'auto'};
  R.readiness(w,{braced:w.braced});
  const cost=suppressionCost(actor);
  if(combat?.started)await W.spendAction(actor,cost,false,true,false,'Огонь на подавление');
  if(cost===1)log.lines.push('Стреляй-стреляй-стреляй!: огонь на подавление — частичное действие.');
  // Кто в области.
  let victims=[];
  const source=c.source?await fromUuidSafe(c.source):null,aimToken=c.target?await fromUuidSafe(c.target):null;
  if(source&&aimToken&&source.parent){
    const scene=source.parent,px=(Number(scene.grid?.size)||100)/(Number(scene.grid?.distance)||1);
    const origin=tokenCenter(source),aim=tokenCenter(aimToken),range=Number(w.range||30)*2*px;
    victims=Array.from(scene.tokens||[]).filter(t=>t.id!==source.id&&t.actor&&compatibleTarget(t.actor)&&!t.hidden&&inSuppressionCone(tokenCenter(t),origin,aim,range)).map(t=>t.actor);
    try{await scene.createEmbeddedDocuments('MeasuredTemplate',[{t:'cone',x:origin.x,y:origin.y,distance:Number(w.range||30)*2,angle:SUPPRESSION_ANGLE,direction:Math.atan2(aim.y-origin.y,aim.x-origin.x)*180/Math.PI,fillColor:'#c0392b',borderColor:'#ff7766',flags:{koronus:{weaponArea:event,suppression:true}}}]);}catch{}
    log.lines.push(`Огонь на подавление: область 45° на ${Number(w.range||30)*2} м — ${victims.length?victims.map(a=>a.name).join(', '):'никого'}.`);
  }else{
    for(const uuid of c.narrativeTargets||[]){const a=await fromUuidSafe(uuid);const actorDoc=a?.actor||a;if(actorDoc&&compatibleTarget(actorDoc)&&actorDoc.id!==actor.id)victims.push(actorDoc);}
    log.lines.push(`Огонь на подавление (повествовательно): под огнём ${victims.length?victims.map(a=>a.name).join(', '):'никого не отмечено'}.`);
  }
  // Боеприпасы и тест стрелка.
  const shots=R.ammoCost(w,{});
  const bs=await featureCheck(actor,{stat:'bs',purpose:'attack'},log,{modifier:-20,label:`${actor.name}: Дальний бой при подавлении (−20)`});
  const rolled=Number(log.rolls?.at?.(-1)?.total)||Number(bs.roll)||0;
  const fault=R.failure(w,rolled,bs.success,10,{});
  let hits=0;
  if(fault.potential){
    if(fault.overheat)await W.overheat(actor,w,{},log,event,source);
    else if(fault.jam){w.jammed=true;log.lines.push(`Осечка (${rolled}): оружие заклинило.`);}
  }else if(bs.success)hits=1+Math.floor((Number(bs.degrees)||0)/2);
  w.ammo=Math.max(0,(Number(w.ammo)||0)-shots);
  log.lines.push(`Расход: ${shots} выстр.; осталось ${w.ammo}.`);
  await W.saveWeapon(actor,{...w,mode:(data.weapons.find(x=>x.id===w.id)||w).mode});
  for(const v of victims)await markShotAt(v,combat);
  // Попадания по случайным целям.
  if(hits&&victims.length){
    log.lines.push(`Попаданий: ${hits} — по случайным целям в области.`);
    for(let i=0;i<hits;i++){
      const pick=victims.length===1?victims[0]:victims[(await log.roll(`1d${victims.length}`)).total-1];
      const zone=R.location((await log.roll('1d100')).total);
      await W.applyWeaponHit(actor,w,pick,zone,{degrees:0,cover:0,suppression:true},log,`${event}:supp:${i}`);
    }
  }else if(hits)log.lines.push(`Попаданий: ${hits}, но в области нет целей.`);
  else log.lines.push('Пули никого не задели.');
  // Тесты подавления огнём.
  for(const v of victims)await pinningTest(v,{weapon:w,log,shooter:actor});
  return log;
}
async function helpers(){
  return {fromUuidSafe:async uuid=>{try{return await globalThis.fromUuid?.(uuid);}catch{return null;}}};
}

/** Кнопка у игрока: тактически — направление на отмеченную цель (T), повествовательно — выбор участников. */
export async function requestSuppression(actor,weapon){
  const {request}=await import('../weapons/runtime.mjs'),{selectedAttackTokens}=await import('../weapons/scene-context.mjs'),{gameplayMode}=await import('../play/mode.mjs');
  if(!canSuppress(weapon))throw Error('Огонь на подавление ведётся только оружием с длинными очередями.');
  const tokens=gameplayMode()==='narrative'?null:selectedAttackTokens(actor);
  if(tokens)return request(actor,weapon,'combat:suppress',{weaponId:weapon.id,...tokens});
  const combatants=Array.from(globalThis.game?.combat?.combatants||[]).filter(x=>x.actor&&x.actor.id!==actor.id&&(!x.hidden||globalThis.game.user.isGM));
  if(!combatants.length)throw Error('Отметьте цель на сцене (T) — по направлению на неё ляжет область 45°; или начните бой, чтобы выбрать участников.');
  const content=`<p>Кто находится в подавляемой области (45° перед стрелком)?</p>${combatants.map(x=>`<label style="display:block"><input type="checkbox" name="t" value="${x.actor.uuid}"> ${x.name}</label>`).join('')}`;
  const picked=await foundry.applications.api.DialogV2.prompt({window:{title:`Огонь на подавление · ${weapon.name}`},content,ok:{label:'Открыть огонь',callback:(e,b)=>Array.from(b.form.querySelectorAll('input[name="t"]:checked')).map(i=>i.value)}});
  if(!picked)return null;
  return request(actor,weapon,'combat:suppress',{weaponId:weapon.id,narrativeTargets:picked});
}

/** Конец хода подавленного: тест снятия. Ведущий. */
export function registerSuppression(){
  import('../weapons/runtime.mjs').then(W=>W.registerFeatureAction('combat:suppress',suppressionAction,{preflight:()=>{}}));
  globalThis.Hooks?.on?.('updateCombat',async(combat,change)=>{
    const game=globalThis.game;if(!game?.user?.isGM||!combat.started||!('turn' in change||'round' in change))return;
    const {mainGM}=await import('../features/runtime.mjs');if(mainGM()?.id!==game.user.id)return;
    const prev=combat.previous,ended=prev?.combatantId?combat.combatants.get(prev.combatantId)?.actor:null;
    if(!ended)return;
    await ended.setFlag('koronus','turnEndedAt',{combatId:combat.id,at:(Number(prev.round)||0)*1000+(Number(prev.turn)||0)});
    if(!hasCondition(ended,'pinned'))return;
    const W=await import('../weapons/runtime.mjs'),log=W.createEventLog();
    await pinningRecovery(ended,log,combat);
    await globalThis.ChatMessage?.create?.({speaker:{alias:ended.name},content:`<p>${log.lines.join('</p><p>')}</p>`,rolls:log.rolls});
  });
}
