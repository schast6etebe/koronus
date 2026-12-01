// Психосиловое оружие («Сквозь шторм», с. 114) и талант чудилы «Светящаяся палка».
// У псайкера (не навигатора): урон и ББ +ПР, урон энергетический. После ранения противника —
// частичное действие «Сотворение психосилы»: состязание Силы воли, +1к10 за ступень успеха
// без брони и БВ. Силовое поле не уничтожает психосиловое оружие.
import {hasTalent} from '../talents/model.mjs';
export const isForceWeapon=w=>!!w&&(w.bookFamily==='force'||w.family==='force'||w.force===true||(w.traits||[]).includes('force'));
export const forcePsyker=actor=>Number(actor?.system?.psy?.rating)>0&&!hasTalent(actor,'Навигатор');
export const glowStick=(actor,w)=>w?.kind==='melee'&&hasTalent(actor,'Светящаяся палка')&&forcePsyker(actor);
/** Профиль оружия в руках конкретного персонажа. */
export function forceProfile(actor,w){
  const force=isForceWeapon(w)||glowStick(actor,w);
  if(!force)return w;
  if(!forcePsyker(actor))return isForceWeapon(w)?{...w,quality:'best',forceInert:true}:w;
  const pr=Math.max(0,Number(actor.system.psy.rating)||0);
  return {...w,forceActive:true,damage:`${w.damage}+${pr}`,penetration:(Number(w.penetration)||0)+pr,damageType:'Энергетический',
    forceSource:isForceWeapon(w)?'Психосиловое':'Светящаяся палка'};
}
const stamp=()=>{const c=globalThis.game?.combat;return c?.started?`${c.id}:${c.round}:${c.turn}`:'free';};
export function forceReady(actor){const f=actor?.getFlag?.('koronus','forceReady');return f&&f.stamp===stamp()?f:null;}
export async function markForceHit(attacker,w,target){
  if(!w?.forceActive||!target)return;
  await attacker.setFlag('koronus','forceReady',{stamp:stamp(),weaponId:w.id,targetUuid:target.uuid,targetName:target.name,source:w.forceSource});
}
export const forceUnbreakable=w=>isForceWeapon(w)||!!w?.forceActive;

/** «Сотворение психосилы» через оружие: вызывается на стороне ведущего. */
export async function channelForce(actor,c,event){
  const {createEventLog,spendAction,applyWeaponHit,record}=await import('./runtime.mjs');
  const {canAct}=await import('./states.mjs');
  const {featureCheck}=await import('../features/runtime.mjs');
  const log=createEventLog(),ready=forceReady(actor);
  if(!ready)throw Error('Влить силу можно сразу после того, как психосиловое оружие ранило противника в этот ход.');
  const target=await fromUuid(ready.targetUuid);if(!target)throw Error('Цель не найдена.');
  const weapon=record(actor).weapons.find(w=>w.id===ready.weaponId);if(!weapon)throw Error('Оружие не найдено.');
  canAct(actor);
  await spendAction(actor,1,false,false,false,'Влить силу в оружие');
  await actor.setFlag('koronus','forceReady',null);
  const mine=await featureCheck(actor,{stat:'wp',purpose:'psychicOpposed',targetUuid:target.uuid},log,{label:`${ready.source}: Сотворение психосилы`});
  const theirs=await featureCheck(target,{stat:'wp',purpose:'psychicOpposed',targetUuid:actor.uuid},log,{label:'Сопротивление психосиловому удару'});
  const win=mine.success&&(!theirs.success||mine.degrees>theirs.degrees);
  const degrees=win?Math.max(1,mine.degrees):0;
  log.lines.push(`${ready.source}: ${actor.name} ${mine.success?`${mine.degrees} ст. успеха`:'провал'} против ${target.name} ${theirs.success?`${theirs.degrees} ст. успеха`:'провал'} — ${win?`+${degrees}к10 энергетического урона без брони и БВ`:'сила не прошла'}.`);
  if(!win)return log;
  const dmg=(await log.roll(`${degrees}d10`)).total;
  await applyWeaponHit(actor,{...weapon,traits:[],damageType:'Энергетический'},target,'body',{fixedDamage:dmg,ignoreArmor:true,ignoreToughness:true,forceChannel:true,damageType:'Энергетический'},log,event+':force');
  return log;
}
