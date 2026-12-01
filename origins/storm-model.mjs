import {CAREER_GRANTS} from './catalog.mjs';
import {CATALOG_BY_KEY,subName} from '../character/scripts/skills-catalog.mjs';
import {STORM_RECIPES,stormRecipe,stormActive,stormValue} from './storm-catalog.mjs';
import {DISCIPLINES,POWERS} from '../psychic/catalog.mjs';
const selected=(actor,row)=>actor?.getFlag?.('koronus','originSelections')?.[row]||{};
export const isStormChoice=(actor,row)=>STORM_RECIPES.some(r=>r.row===row&&r.group===actor?.system?.bio?.originPath?.[row]?.value);
export function stormRolls(actor,row){
 const recipe=stormRecipe(actor,row),selection=selected(actor,row),stored=actor.getFlag?.('koronus','stormRolls')?.[row]||{};
 return (recipe?.rolls||[]).filter(r=>stormActive(r,selection)).map(r=>({...r,type:stormValue(r.type,selection),result:stored[r.id]?.value,detail:stored[r.id]?.name||'',formulaLabel:r.formula.replace(/d/g,'к'),ready:stored[r.id]?.formula===r.formula&&Number.isFinite(stored[r.id]?.value)}));
}
export function stormBranches(actor,row){
 const group=actor?.system?.bio?.originPath?.[row]?.value,selection=selected(actor,row),list=STORM_RECIPES.filter(r=>r.row===row&&r.group===group);
 if(!list.length)return [];
 const recipe=stormRecipe(actor,row),branches=row==='homeWorld'?[]:[{id:'stormPath',label:'Вариант · стоимость опыта',options:list.map(r=>[r.name,`${r.name} · ${r.cost} ОО`])}];
 for(const branch of recipe?.branches||[]){
  if(branch.id==='lore3'&&selection.extraLore!=='yes')continue;
  if(branch.id==='lore2'&&recipe.branches.some(b=>b.id==='extraLore')&&selection.extraLore!=='yes')continue;
  let options=branch.options;
  if(branch.id==='gifted'){const career=actor?.system?.bio?.originPath?.career?.value,grants=CAREER_GRANTS[career];options=[...(grants?.skills||[]).map(key=>[key,CATALOG_BY_KEY[key]?.name||key]),...(grants?.specialities||[]).map(([key,sub])=>[`${key}.${sub}`,`${CATALOG_BY_KEY[key]?.name} (${subName(key,sub)})`])];}
  if(branch.id==='discipline')options=Object.entries(DISCIPLINES);
  if(branch.id==='power')options=POWERS.filter(p=>p.discipline===selection.discipline&&p.cost<=100).map(p=>[p.id,`${p.name} · ${p.cost} ОО (включено)`]);
  branches.push({...branch,isText:branch.id==='gifted'?false:branch.isText,options});
 }
 if(stormDuplicateSkills(actor,row).length)branches.push({id:'duplicateSkills',label:'Повторные изученные умения',options:[['advance','Повысить подготовку по книге'],['discount','Скидка 50 ОО за каждое повторное умение']]});
 return branches.map(b=>{const value=selection[b.id]||(b.id==='duplicateSkills'?'advance':b.options.some(([id])=>id==='no')?'no':'');return {...b,selection:value,options:b.options.map(([id,label])=>({id,label,selected:value===id}))};});
}
function learnedGrants(recipe,selection){return (recipe?.effects||[]).filter(e=>stormActive(e,selection)&&['skill','grant'].includes(e.type)).map(e=>stormValue(e.key,selection)).filter(key=>/^[a-zA-Z]+(?:\.[a-zA-Z]+)?$/.test(key));}
function alreadyKnown(actor,grant,row){
 const [key,sub]=grant.split('.'),skill=(actor._source?.system||actor.system)?.skills?.[key];
 if(sub?skill?.specialities?.[sub]?.taken:Number(skill?.advance)>0)return true;
 const career=actor?.system?.bio?.originPath?.career?.value;
 if(actor.getFlag?.('koronus','originConfirmed')?.career===career&&career){const pack=CAREER_GRANTS[career];if(sub?(pack?.specialities||[]).some(([k,s])=>k===key&&s===sub):(pack?.skills||[]).includes(key))return true;}
 for(const other of ['homeWorld','birthright','lureOfTheVoid','trialsAndTravails','motivation','legacy'])if(other!==row){const recipe=stormRecipe(actor,other,true);if(recipe&&learnedGrants(recipe,selected(actor,other)).includes(grant))return true;}
 return false;
}
export function stormDuplicateSkills(actor,row){const recipe=stormRecipe(actor,row);return [...new Set(learnedGrants(recipe,selected(actor,row)))].filter(grant=>alreadyKnown(actor,grant,row));}
export function stormCost(actor,row){
 const recipe=stormRecipe(actor,row),selection=selected(actor,row);
 if(!recipe)return 0;
 const raw=recipe.cost+recipe.effects.filter(e=>e.type==='xp'&&stormActive(e,selection)).reduce((n,e)=>n+e.value,0);
 return Math.max(0,raw-(selection.duplicateSkills==='discount'?50*stormDuplicateSkills(actor,row).length:0));
}
export function stormValidation(actor,row){
 const recipe=stormRecipe(actor,row);if(!recipe)return 'Выберите вариант жизненного пути.';
 const selection=selected(actor,row),branches=stormBranches(actor,row);
 if(branches.some(b=>b.id==='gifted'&&!b.options.length))return 'Сначала выберите род занятий: «Одарённый» выбирается среди его стартовых умений.';
 const missing=branches.filter(b=>{
  if(b.isText&&!recipe.effects.some(e=>e.key.includes('@'+b.id)))return false;
  const value=selection[b.id]||b.selection;return !value||!b.isText&&!b.options.some(o=>o.id===value);
 });
 if(missing.length)return 'Завершите выбор: '+missing.map(b=>b.label).join(', ');
 const uniqueSets=[['stat1','stat2','loss'],['basic1','basic2'],['grant1','grant2'],['lore1','lore2','lore3'],['peer1','peer2','peer3']];
 for(const keys of uniqueSets){const visible=keys.filter(key=>branches.some(b=>b.id===key));const values=visible.map(k=>selection[k]?.trim().toLowerCase()).filter(Boolean);if(new Set(values).size!==values.length)return 'Повторные варианты не допускаются: выберите разные характеристики, умения или группы.';}
 const pending=stormRolls(actor,row).filter(r=>!r.ready);if(pending.length)return 'Сначала бросьте: '+pending.map(r=>r.label).join(', ');
 return null;
}
export function stormEffects(actor){
 const out={active:false,stats:{},skills:[],basics:[],talents:[],mutations:[],powers:[],modifiers:[],cost:0,fate:0,wounds:0,insanity:0,corruption:0,profit:0,shipPoints:0,endeavour:0};
 for(const row of ['homeWorld','birthright','lureOfTheVoid','trialsAndTravails','motivation','legacy']){
  const recipe=stormRecipe(actor,row,true);if(!recipe)continue;
  const selection=selected(actor,row);out.active=true;out.cost+=stormCost(actor,row);
  for(const effect of recipe.effects.filter(e=>stormActive(e,selection))){
   const key=stormValue(effect.key,selection);if(effect.key.includes('@')&&[...effect.key.matchAll(/@([a-zA-Z0-9]+)/g)].some(match=>!selection[match[1]]))continue;
   if(effect.type==='stat')out.stats[key]=(out.stats[key]||0)+effect.value;
   else if(effect.type==='talent'){let name=key;if(recipe.name==='Несомненный наследник'){const [skill,sub]=selection.gifted.split('.');name=`Одарённый (${sub?`${CATALOG_BY_KEY[skill]?.name||skill} (${subName(skill,sub)})`:CATALOG_BY_KEY[skill]?.name||skill})`;}out.talents.push(name);}
   else if(effect.type==='skill'||effect.type==='basic'){if(effect.type!=='skill'||selection.duplicateSkills!=='discount'||!alreadyKnown(actor,key,row))out[effect.type==='skill'?'skills':'basics'].push(key);}
   else if(effect.type==='grant'){const skill=/^[a-zA-Z]+(?:\.[a-zA-Z]+)?$/.test(key);if(!skill||selection.duplicateSkills!=='discount'||!alreadyKnown(actor,key,row))out[skill?'skills':'talents'].push(key);}
   else if(effect.type==='psychic')out.powers.push({id:key,row,unsanctioned:true});
   else if(effect.type==='modifier')out.modifiers.push({skill:key,value:effect.value,sourceName:recipe.name});
   else if(effect.type!=='xp'&&Object.hasOwn(out,effect.type))out[effect.type]+=effect.value;
  }
  for(const roll of stormRolls(actor,row).filter(r=>r.ready)){
   if(['insanity','corruption'].includes(roll.type))out[roll.type]+=roll.result;
   if(roll.type==='mutation'&&roll.detail)out.mutations.push(roll.detail);
  }
 }
 return out;
}
export function stormDescription(actor,row){
 const recipe=stormRecipe(actor,row);
 if(!recipe)return 'Сквозь шторм: выберите подвариант. Соседство на схеме происхождения не ограничивает выбор.';
 const stats={ws:'Ближний бой',bs:'Дальний бой',s:'Сила',t:'Выносливость',ag:'Ловкость',int:'Интеллект',per:'Восприятие',wp:'Сила воли',fel:'Товарищество'},selection=selected(actor,row);
 const benefits=recipe.effects.filter(e=>stormActive(e,selection)&&e.type!=='xp').map(e=>{
  const key=stormValue(e.key,selection);if(e.type==='stat')return `${stats[key]||'Выбранная характеристика'} ${e.value>0?'+':''}${e.value}`;
  if(['talent','skill','grant','basic'].includes(e.type)){const [skill,sub]=key.split('.'),label=CATALOG_BY_KEY[skill]?`${CATALOG_BY_KEY[skill].name}${sub?' ('+subName(skill,sub)+')':''}`:key;return `${e.type==='basic'?'Базовое неизученное умение: ':''}${label||'Сделайте подвыбор'}`;}
  if(e.type==='profit')return `Доход группы ${e.value>0?'+':''}${e.value}`;
  if(e.type==='fate')return `Очки судьбы ${e.value>0?'+':''}${e.value}`;
  if(e.type==='corruption')return `Порча +${e.value}`;
  if(e.type==='insanity')return `Безумие +${e.value}`;
  if(e.type==='endeavour')return `Очки за выполненную задачу авантюры +${e.value}`;
  if(e.type==='shipPoints')return e.value?`Очки корабля +${e.value}`:'';
  if(e.type==='modifier')return `${key}: +${e.value}`;
  if(e.type==='psychic')return 'Психический приём включён в стоимость';
  return `${e.type}: ${e.value}`;
 }).filter(Boolean).join('; ');
 return `${STORM_SOURCE_SAFE}, стр. ${recipe.page}. Стоимость: ${stormCost(actor,row)} ОО — ${actor.getFlag?.('koronus','originConfirmed')?.[row]===actor.system.bio.originPath[row].value?'учтена в затратах':'списывается при подтверждении'}. ${benefits}. ${recipe.note}`;
}
const STORM_SOURCE_SAFE='Сквозь шторм';
