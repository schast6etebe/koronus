import {effectiveStat,modifiersFor} from '../features/model.mjs';
import {trainedWith} from '../talents/model.mjs';
import {parryModifier} from './rules.mjs';
import {effectiveWeapon} from './upgrades.mjs';

/** A tabletop parry check. No token, attacker, or combat is required. */
export function manualParryTarget(actor,weapon,gmModifier=0){
  const w=effectiveWeapon(weapon);
  const base=effectiveStat(actor,'ws').value;
  const weaponBonus=parryModifier(w,null,{trained:trainedWith(actor,w),fatigue:Number(actor.system?.fatigue?.value)>0});
  const features=modifiersFor(actor,{stat:'ws',purpose:'parry'});
  const gm=Math.max(-100,Math.min(100,Number(gmModifier)||0));
  return {base,weaponBonus,features:Number(features.value)||0,gm,target:base+weaponBonus+(Number(features.value)||0)+gm,
    unresolved:features.unresolved||[]};
}

export async function rollManualParry(actor,weapon){
  const w=effectiveWeapon(weapon);
  if(w.kind!=='melee')throw Error('Парировать можно только холодным оружием.');
  if(w.destroyed)throw Error('Оружие уничтожено.');
  const form=await foundry.applications.api.DialogV2.input({window:{title:`Парирование · ${w.name}`},position:{width:400},
    content:'<p>Проверка для игры без токенов. Выберите момент применения с ведущим.</p><label>Модификатор ГМ<input name="modifier" type="number" min="-100" max="100" value="0"></label>',ok:{label:'Бросить парирование'}});
  if(!form)return;
  const value=form.get?.('modifier')??form.object?.modifier??form.modifier??0;
  const data=manualParryTarget(actor,w,value);
  const roll=await new Roll('1d100').evaluate();
  const success=roll.total<=data.target;
  const esc=s=>foundry.utils.escapeHTML(String(s));
  const missing=Array.isArray(data.unresolved)&&data.unresolved.length?' Условия, требующие решения ведущего: '+data.unresolved.map(x=>x.label||x.name||String(x)).join(', ')+'.':'';
  await roll.toMessage({speaker:ChatMessage.getSpeaker({actor}),flavor:`<b>${esc(actor.name)} · Парирование · ${esc(w.name)}</b><br>НББ ${data.base}, оружие ${data.weaponBonus>=0?'+':''}${data.weaponBonus}, способности ${data.features>=0?'+':''}${data.features}, ГМ ${data.gm>=0?'+':''}${data.gm}. Цель ${data.target}; к100 = ${roll.total}: <b>${success?'успех':'провал'}</b>. Степени ${Math.floor(Math.abs(data.target-roll.total)/10)}.${esc(missing)}<br>Применимость к конкретной атаке определяет ведущий.`});
  return {roll,target:data.target,success};
}
