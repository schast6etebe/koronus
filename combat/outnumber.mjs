// Численное превосходство (базовая книга, «Численное превосходство»):
// группа, вдвое превосходящая врага числом, получает +10 к Ближнему бою, втрое — +20.
// Связанные таланты: Мастер рукопашной, Плечом к плечу, Все на одного, Первый после Императора.
import {hasTalent} from '../talents/model.mjs';

export const OUTNUMBER_CHOICES=[
  ['', 'Нет численного превосходства'],
  ['us2', 'Наша сторона вдвое больше'],
  ['us3', 'Наша сторона втрое больше'],
  ['them2', 'Противников вдвое больше нас'],
  ['them3', 'Противников втрое больше нас'],
];
export const ratioBonus=ratio=>ratio>=3?20:ratio>=2?10:0;

const sequence=(combat,round,turn)=>(Number(round)||0)*1000+(Number(turn)||0);
/** «Первый после Императора»: флаг действует до начала следующего хода командира. */
export function commandActive(actor,combat=globalThis.game?.combat){
  const flag=actor?.getFlag?.('koronus','masterCommander');
  if(!flag||!combat?.started||flag.combatId!==combat.id)return false;
  const now=sequence(combat,combat.round,combat.turn);
  return now>=flag.from&&now<flag.until;
}
export function commandWindow(combat){
  const round=Number(combat.round)||0,turn=Number(combat.turn)||0;
  return {combatId:combat.id,from:sequence(combat,round,turn),until:sequence(combat,round+1,turn)};
}

const alive=token=>{
  const a=token?.actor;if(!a)return false;
  if(token.combatant?.isDefeated||a.statuses?.has?.('dead')||a.statuses?.has?.('unconscious'))return false;
  return true;
};
const centerOf=token=>{const g=token.parent?.grid?.size||100;return {x:token.x+(token.width||1)*g/2,y:token.y+(token.height||1)*g/2};};
const metersBetween=(a,b)=>{const scene=a.parent,g=scene?.grid?.size||100,d=scene?.grid?.distance||1;const p=centerOf(a),q=centerOf(b);return Math.hypot(p.x-q.x,p.y-q.y)/g*d;};
const reachOf=scene=>Math.max(2,Number(scene?.grid?.distance)||2)+0.01;

/** Подсчёт по токенам сцены: кто в ближнем бою с целью и с атакующим. */
export function sceneOutnumber(source,target){
  const scene=source?.parent;
  if(!scene||!target||target.parent?.id!==scene.id)return null;
  const reach=reachOf(scene),tokens=Array.from(scene.tokens||[]).filter(alive);
  const sideOf=token=>token.disposition;
  const ours=tokens.filter(t=>sideOf(t)===sideOf(source)&&sideOf(t)!==sideOf(target)&&metersBetween(t,target)<=reach);
  const theirs=tokens.filter(t=>sideOf(t)===sideOf(target)&&sideOf(t)!==sideOf(source)&&metersBetween(t,source)<=reach);
  if(!ours.some(t=>t.id===source.id))ours.push(source);
  if(!theirs.some(t=>t.id===target.id))theirs.push(target);
  const commander=tokens.some(t=>sideOf(t)===sideOf(target)&&hasTalent(t.actor,'Первый после Императора')&&commandActive(t.actor));
  return {
    us:ours.length,them:theirs.length,
    ratioUs:ours.length/Math.max(1,theirs.length),ratioThem:theirs.length/Math.max(1,ours.length),
    allyDoubleTeam:ours.some(t=>t.id!==source.id&&hasTalent(t.actor,'Плечом к плечу')),
    targetCombatMaster:hasTalent(target.actor,'Мастер рукопашной'),
    commanderShield:commander,
  };
}
/** Ручной выбор в окне атаки без токенов. */
export function manualOutnumber(c={}){
  const v=String(c.outnumber||'');if(!v)return null;
  const n=Number(v.slice(-1))||0,us=v.startsWith('us');
  return {ratioUs:us?n:0,ratioThem:us?0:n,allyDoubleTeam:!!c.allyDoubleTeam,targetCombatMaster:!!c.targetCombatMaster,commanderShield:false,manual:true};
}
/** Итоговый бонус к Ближнему бою атакующего. */
export function outnumberBonus(actor,state){
  if(!state)return {bonus:0,lines:[]};
  const lines=[];let bonus=0;
  const base=ratioBonus(state.ratioUs);
  if(base){
    if(state.targetCombatMaster)lines.push('Численное превосходство не действует: у цели «Мастер рукопашной».');
    else if(state.commanderShield)lines.push('Численное превосходство не действует: «Первый после Императора» направляет союзников цели.');
    else{
      bonus+=base;lines.push(`Численное превосходство ${state.us&&state.them?`${state.us} против ${state.them}`:`×${Math.floor(state.ratioUs)}`}: +${base} к Ближнему бою.`);
      if(hasTalent(actor,'Плечом к плечу')){const extra=state.allyDoubleTeam?20:10;bonus+=extra;lines.push(`Плечом к плечу: ещё +${extra}${state.allyDoubleTeam?' (союзник с тем же талантом бьёт эту цель)':''}.`);}
    }
  }
  const against=ratioBonus(state.ratioThem);
  if(against&&hasTalent(actor,'Все на одного')){bonus+=against;lines.push(`Все на одного: противников больше, орк сам получает +${against}.`);}
  return {bonus,lines};
}
