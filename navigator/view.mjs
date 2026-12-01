// Изученные силы навигатора персонажа (без зависимостей от интерфейса — нужно и ведущему при расчёте).
import {NAVIGATOR_POWERS,NAVIGATOR_BY_ID,SHIP_ACTIONS} from './catalog.mjs';
import {originChoice,confirmedOriginChoice} from '../origins/catalog.mjs';
import {hasTalent} from '../talents/model.mjs';
export const ranks=['','Послушник','Адепт','Мастер'];
export const MODE_NAMES={area:'зона на сцене',cone:'конус на сцене (оружие)',target:'цель — отметка T',self:'на себя',move:'перемещение в точку',space:'космический бой',info:'сведения в чат'};

export const navigatorAllowed=actor=>originChoice(actor,'career')==='Навигатор'||hasTalent(actor,'Сила навигатора');
export function navigatorView(actor){
 if(!navigatorAllowed(actor))return [];
 const saved=actor.getFlag?.('koronus','navigatorPowers')||{};
 const entries=Object.values(saved).filter(p=>NAVIGATOR_BY_ID[p.id]);
 if(confirmedOriginChoice(actor,'career')==='Навигатор'){
  const selected=actor.getFlag?.('koronus','originSelections')?.career?.power;
  const starting=[{id:'lidless',rank:selected==='upgrade'?2:1},...(selected&&selected!=='upgrade'?[{id:selected,rank:1}]:[])];
  for(const power of starting)if(NAVIGATOR_BY_ID[power.id]){
   const existing=entries.find(p=>p.id===power.id);
   if(existing)existing.rank=Math.max(Number(existing.rank)||1,power.rank);
   else entries.push({...power,originCareer:true});
  }
 }
 for(const item of Array.from(actor.items||[]).filter(i=>i.type==='navigatorpower')){
  const id=item.getFlag?.('koronus','navigatorPower')||NAVIGATOR_POWERS.find(p=>p.name===item.name)?.id;
  if(id&&!entries.some(p=>p.id===id))entries.push({id,rank:Math.max(1,Math.min(3,Number(item.system?.rank)||1)),legacy:true});
 }
 for(const id of SHIP_ACTIONS)if(!entries.some(p=>p.id===id))entries.push({id,rank:1,shipAction:true});
 return entries.map(item=>{const rank=Math.max(1,Math.min(3,Number(item.rank)||1)),power=NAVIGATOR_BY_ID[item.id];const cost=power.ship?'действие на борту':item.id==='course'&&rank>=3?'свободное действие или реакция':power.action==='full'?'полное действие':power.action==='free'?'свободное действие':'частичное действие';
  return {...item,...power,rank,rankName:ranks[rank],statName:power.skill==='psyniscience'?'Психическое чутьё':power.skill==='navigation'?'Навигация (Варп)':power.stat==='wp'?'Сила воли':'Восприятие',actionName:cost,modeName:MODE_NAMES[power.mode]||'',canUpgrade:rank<3&&!power.ship};});
}

const worldNow=()=>Number(globalThis.game?.time?.worldTime)||0;
const F=(a,k)=>a?.getFlag?.('koronus',k);
/** Эффект «до конца раунда N» текущего боя (вне боя — бессрочно до снятия). */
export function roundActive(f,combat=globalThis.game?.combat){if(!f)return false;if(!f.combatId)return true;return combat?.id===f.combatId&&(Number(combat.round)||0)<=Number(f.untilRound);}
export const curseActive=c=>!!c&&worldNow()<Number(c.until);
export const SOCIAL_SKILLS=Object.freeze(['barter','blather','charm','command','deceive','inquiry','interrogation','intimidate','scrutiny']);
export const INVESTIGATION_SKILLS=Object.freeze(['inquiry','interrogation','scrutiny','search','evaluate','logic','forbiddenLore','commonLore','scholasticLore']);
const actorToken=a=>a?.token||a?.getActiveTokens?.()[0]?.document||null;
const cpoint=t=>({x:t.x+(t.width||1)*(t.parent?.grid?.size||100)/2,y:t.y+(t.height||1)*(t.parent?.grid?.size||100)/2});
const metersBetween=(a,b)=>{const sc=a.parent,px=(sc?.grid?.size||100)/(sc?.grid?.distance||1);return Math.hypot(cpoint(a).x-cpoint(b).x,cpoint(a).y-cpoint(b).y)/px;};
/** Зона «Тишины в Эфире», в которой стоит персонаж (или null). */
export function doldrumsAt(actor){
 const tok=actorToken(actor),scene=tok?.parent;if(!scene)return null;
 for(const e of scene.getFlag?.('koronus','navigatorDoldrums')||[]){if(!roundActive(e))continue;
  const src=Array.from(scene.tokens||[]).find(t=>t.uuid===e.tokenUuid);if(src&&metersBetween(src,tok)<=e.radius+0.01)return e;}
 return null;
}
/** Модификаторы проверок от сил навигаторов: секреты, проклятие, медитация, затишье в Варпе. */
export function navigatorEffects(actor,query={}){
 const out=[];
 const armed=F(actor,'navigatorSecretArmed');if(armed?.value)out.push({type:'modifier',skill:'*',value:armed.value,sourceName:'Секреты прозрения',definitionId:'navigator:secrets'});
 const curse=F(actor,'navigatorCurse');
 if(curseActive(curse)){out.push({type:'modifier',skill:'*',value:-10,sourceName:'Дурной глаз',definitionId:'navigator:curse'});
  if(curse.rank>=2&&SOCIAL_SKILLS.includes(query.skill))out.push({type:'modifier',skill:query.skill,value:-10,sourceName:'Дурной глаз: социальные −20',definitionId:'navigator:curseSocial'});}
 const inward=F(actor,'navigatorInward');
 if(inward&&worldNow()<Number(inward.until)){
  if(inward.investigation&&INVESTIGATION_SKILLS.includes(query.skill))out.push({type:'modifier',skill:query.skill,value:inward.investigation,sourceName:'Внутренний взор',definitionId:'navigator:inward'});
  if(inward.navigation&&query.skill==='navigation')out.push({type:'modifier',skill:'navigation',value:inward.navigation,sourceName:'Внутренний взор',definitionId:'navigator:inwardNav'});}
 if(query.purpose==='psychic'){const d=doldrumsAt(actor);
  if(d){out.push({type:'modifier',skill:'*',value:-10,sourceName:'Тишина в Эфире',definitionId:'navigator:doldrums'});
   if(d.rank>=2){const pr=Number(actor.system?.psy?.rating)||0;if(pr)out.push({type:'modifier',skill:'*',value:-5*pr,sourceName:'Тишина в Эфире: без бонуса пси-рейтинга',definitionId:'navigator:doldrumsPr'});}}}
 return out;
}
/** Поправка к уклонению и парированию защищающегося от атаки attacker. */
export function navigatorDefense(defender,attacker){
 let mod=0;
 const seek=F(attacker,'navigatorSeekPath');if(roundActive(seek)&&seek.rank>=2)mod-=seek.rank>=3?20:10;
 const ebb=F(attacker,'navigatorEbb');if(ebb&&(!ebb.combatId||ebb.combatId===globalThis.game?.combat?.id))mod+=ebb.rank>=2?20:10;
 return mod;
}
/** «Поиск пути»: можно атаковать Восприятием. */
export const seekPathActive=actor=>roundActive(F(actor,'navigatorSeekPath'));
/** «Приливы и отливы»: цель без реакций. */
export const ebbHeld=actor=>{const e=F(actor,'navigatorEbb');return !!e&&(!e.combatId||e.combatId===globalThis.game?.combat?.id);};
/** «Надзор сквозь Варп»: дополнительное уклонение за раунд в этой сцене. */
export const vigilActive=actor=>{const v=F(actor,'navigatorVigil');return !!v&&(!v.combatId||v.combatId===globalThis.game?.combat?.id);};
/** «Волны времени и пространства»: лимит действий в этот ход (послушник/адепт — 1 ЧД) и дополнительные ОД мастера. */
export function tidesTurn(actor,turn){
 const t=actor?.getFlag?.('koronus','navigatorTides');if(!t||t.turn!==turn)return {limit:0,extra:0};
 return {limit:Number(t.limit)||0,extra:Number(t.extra)||0};
}
