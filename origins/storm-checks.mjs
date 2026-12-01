import {hasTalent} from '../talents/model.mjs';
import {stormEffects} from './storm-model.mjs';
import {stormRecipe} from './storm-catalog.mjs';
const home=actor=>{const value=actor?.system?.bio?.originPath?.homeWorld?.value;return value&&actor?.getFlag?.('koronus','originConfirmed')?.homeWorld===value?value:'';};
const social=q=>q.stat==='fel'||['barter','charm','command','commerce','deceive','inquiry','interrogation','intimidate'].includes(q.skill);
export function stormCheckOptions(actor,q={}){
 const world=home(actor),options=[],add=(id,label,value)=>options.push({id,label,value});
 if(hasTalent(actor,'Флагеллант')&&actor.getFlag('koronus','flagellantDay')===Math.floor((Number(globalThis.game?.time?.worldTime)||0)/86400)&&q.stat==='wp'&&!['malignancy'].includes(q.purpose))add('flagellantMindControl','Флагеллант: сопротивление контролю разума',10);
 if(world==='Мир-фронтир'){
  if(social(q))add('frontierCult','Знакомство с ксеносами: общение с Имперским культом',-5);
  if(q.stat==='fel')add('frontierStranger','Недоверие к посторонним: незнакомый собеседник',-10);
 }
 if(world==='Поступь'&&q.skill==='scholasticLore')add('outsideKoronus','Дитя улиц: знание не касается Пространства Коронус',-5);
 if(world==='Мир-крепость'&&social(q))add('fortressNonWar','Беспрестанные тренировки: общение не о войне и сражениях',-5);
 if(world==='Линейный флот'){
  if(q.skill==='command')add('aboardShip','Офицер на палубе: на борту космического корабля',5);
  if(q.purpose==='attack')add('fleetPlanetOpen','Бортовой боец: дальний выстрел на открытой поверхности планеты',-10);
 }
 if(world==='Каторжный мир'&&social(q))add('convictKnown','Преступники: силовикам / военным / Экклезиархии известно место рождения',-20);
 if(world==='Династия'&&q.stat==='fel')add('dynastyFormal','Сословная мораль: официальное общение с аристократами и высшими чиновниками',5);
 if(stormRecipe(actor,'motivation',true)?.name==='Преданность кораблю'&&['wp','fel'].includes(q.stat))add('ownShip','Преданность: на борту своего корабля',5);
 return options;
}
export function stormCheckEffects(actor,q={}){
 const effects=[],add=(id,value)=>effects.push({type:'modifier',stat:q.stat,skill:q.skill,value,definitionId:'storm:'+id,sourceName:id,group:'storm:'+id});
 const flagellant=hasTalent(actor,'Флагеллант'),day=Math.floor((Number(globalThis.game?.time?.worldTime)||0)/86400),last=actor?.getFlag?.('koronus','flagellantDay');
 if(flagellant&&last===day&&q.stat==='wp'&&(q.purpose==='malignancy'||q.hazard==='mindControl')&&!q.flagellantMindControl)add('Флагеллант',10);
 if(flagellant&&Number.isInteger(last)&&day>last+1)add('Флагеллант · пропущен ежедневный ритуал',-5);
 for(const option of stormCheckOptions(actor,q))if(q[option.id]&&option.id!=='fleetPlanetOpen')add(option.label,option.value);
 const ship=stormRecipe(actor,'motivation',true)?.name==='Преданность кораблю';
 if(ship&&q.environment?.ownShip&&['wp','fel'].includes(q.stat)&&!q.ownShip)add('Преданность своему кораблю',5);
 for(const effect of stormEffects(actor).modifiers)if(effect.skill===q.skill)add(effect.sourceName,effect.value);
 return effects;
}
