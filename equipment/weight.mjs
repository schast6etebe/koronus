import {effectiveStat,equipment} from '../features/model.mjs';
import {armorItems,ARMOR_BY_ID} from '../defenses/armor-catalog.mjs';
import {readCombat} from '../character/scripts/combat.mjs';
import {effectiveWeapon} from '../weapons/upgrades.mjs';
import {cleanStock,stockLabel} from '../weapons/stock.mjs';
import {cleanField} from '../defenses/fields.mjs';

// Rogue Trader RU 1.03.01, table 9-33, p. 251.
export const CARRY_KG=[0.9,2.25,4.5,9,18,27,36,45,56,67,78,90,112,225,337,450,675,900,1350,1800,2250];
export function carriedWeight(actor){
  const rawBonus=effectiveStat(actor,'s').bonus+effectiveStat(actor,'t').bonus;
  const bonus=Number.isFinite(rawBonus)?Math.max(0,Math.trunc(rawBonus)):0;
  const outsideTable=bonus>CARRY_KG.length-1;
  const max=outsideTable?null:CARRY_KG[bonus];
  const combat=readCombat(actor.getFlag?.('koronus','combatData'));
  const weapons=combat.weapons.filter(i=>i.carried);
  const armor=armorItems(actor).filter(i=>i.carried);
  const gear=equipment(actor).filter(i=>i.carried);
  const field=cleanField(combat.field);
  const entries=[...weapons.map(i=>({name:i.name,weight:i.weight==null?NaN:i.grenade?(i.ammo>0?Number(effectiveWeapon(i).weight):0):Number(effectiveWeapon(i).weight)})),...armor.map(i=>({name:i.name||ARMOR_BY_ID[i.profileId]?.name,weight:(ARMOR_BY_ID[i.profileId]?.weight??NaN)*(i.quality==='best'?0.5:1)})),...gear.map(i=>({name:i.name,weight:i.weight==null?NaN:Number(i.weight)})),...cleanStock(combat.ammunition).filter(i=>i.carried&&i.quantity>0).map(i=>({name:stockLabel(i.key,combat),weight:i.unitWeight==null?NaN:i.quantity*i.unitWeight})),...(field.name&&field.carried?[{name:field.name,weight:field.weight??NaN}]:[])];
  const current=entries.reduce((sum,i)=>sum+(Number.isFinite(i.weight)&&i.weight>=0?i.weight:0),0);
  return {current,max:outsideTable?'—':max,unknown:entries.filter(i=>!Number.isFinite(i.weight)).map(i=>i.name),overloaded:!outsideTable&&current>max,outsideTable};
}
