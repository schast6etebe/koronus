import {xenosRolls,xenosCareer} from './xenos.mjs';
import {stormRecipe} from './storm-catalog.mjs';
import {stormRolls} from './storm-model.mjs';
import {mutationAt,relicAt} from './rewards.mjs';
import {originEffects} from './catalog.mjs';
import {withoutOriginAssets,syncCareerPowerItems} from './assets.mjs';
export async function rollStormOrigin(actor,row,id){
 if(!actor.isOwner&&!actor.testUserPermission?.(game.user,'OWNER'))throw Error('Нет прав на происхождение.');
 const definition=(row==='career'||row==='owDrawback'||row==='owHome'?xenosRolls(actor,row):stormRolls(actor,row)).find(r=>r.id===id);if(!definition)throw Error('Бросок не требуется для этого варианта.');
 const recipe=stormRecipe(actor,row)||{name:xenosCareer(actor,{draft:true})||actor.system?.bio?.originPath?.[row]?.value||''};let value,name='',roll;
 for(let attempt=0;attempt<100;attempt++){
  roll=await new Roll(definition.formula).evaluate();value=Number(roll.total);
  let again=false;
  if(definition.type==='mutation'){
   const mutation=mutationAt(value);
   again=value>(definition.max||100)||!!mutation&&originEffects(actor).mutations.includes(mutation.name);
   if(!again&&!mutation){await roll.toMessage({speaker:ChatMessage.getSpeaker({actor}),flavor:`${recipe.name} · ${definition.label}: ${value}. Результат отсутствует в переводе; требуется решение ГМ.`});return;}
   name=mutation?.name||'';
  }
  if(definition.type==='relic')name=relicAt(value)?.name||'';
  await roll.toMessage({speaker:ChatMessage.getSpeaker({actor}),flavor:`${recipe.name} · ${definition.label}: ${value}${name?' → '+name:''}${again?' · переброс по правилам':' · применится после подтверждения строки происхождения'}`});
  if(!again)break;
  if(attempt===99)throw Error('Не удалось определить допустимый результат.');
 }
 await actor.update({[`flags.koronus.stormRolls.${row}.${id}`]:{value,name,formula:definition.formula},[`flags.koronus.originConfirmed.${row}`]:'','flags.koronus.combatData':withoutOriginAssets(actor,row)});
 if(row==='legacy')await syncCareerPowerItems(actor);
 return {value,name};
}
