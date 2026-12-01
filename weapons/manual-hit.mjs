import {ARMOR_ZONES,DAMAGE_TYPES,newWeapon} from '../character/scripts/combat.mjs';
import {record,saveWeapon,registerFeatureAction,createEventLog,applyWeaponHit,beginArmorAttack} from './runtime.mjs';
import {effectiveWeapon} from './upgrades.mjs';

/** Атакующий-заглушка: без листа, талантов и флагов. */
const NO_SOURCE=Object.freeze({name:'Без источника',uuid:'',id:'',type:'npc',items:[],effects:[],flags:{},system:{characteristics:{},wounds:{value:0,max:0},fatigue:{value:0}},getFlag:()=>undefined,setFlag:async()=>{},unsetFlag:async()=>{},update:async()=>{}});
/** Apply a damage total already rolled in chat; this action never rolls the damage dice again. */
export async function manualHit(target,c,event){
  if(!ARMOR_ZONES.some(z=>z.id===c.zone))throw Error('Выберите зону попадания.');
  const damage=Number(c.damage),penetration=Number(c.penetration),cover=Number(c.cover||0);
  if(!Number.isInteger(damage)||damage<0||damage>999)throw Error('Урон должен быть целым числом от 0 до 999.');
  if(!Number.isInteger(penetration)||penetration<0||penetration>999)throw Error('ББ должно быть целым числом от 0 до 999.');
  if(!Number.isInteger(cover)||cover<0||cover>100)throw Error('Укрытие должно иметь ОБ от 0 до 100.');
  if(!DAMAGE_TYPES.includes(c.damageType))throw Error('Выберите тип урона.');
  // Источник не обязателен: «без источника» — урон без талантов атакующего (ловушка, окружение, урон из чата).
  const attacker=c.sourceUuid?await fromUuid(c.sourceUuid):NO_SOURCE;
  if(!attacker||(attacker!==NO_SOURCE&&!['acolyte','npc'].includes(attacker.type)))throw Error('Выберите персонажа или NPC, нанёсшего попадание.');
  const selected=c.weaponId?record(attacker).weapons.find(w=>w.id===c.weaponId):null;
  if(c.weaponId&&!selected)throw Error('Выбранное оружие атакующего не найдено.');
  const base=selected?effectiveWeapon(selected):newWeapon('manual-hit'),
    weapon={...base,name:selected?.name||'Нарративное попадание',penetration,damageType:c.damageType,traits:selected?.traits||[],
      kind:selected?.kind||'ranged',quality:selected?.quality||'common',effectiveUpgrades:true};
  const log=createEventLog();
  log.lines.push(`Ручное применение попадания: ${attacker.name} → ${target.name}; ${weapon.name}; ${damage} урона после всех бросков, ББ ${penetration}, ${c.damageType}, укрытие ${cover} ОБ.`);
  const firstAttack=await beginArmorAttack(target,event);
  const applied=await applyWeaponHit(attacker,weapon,target,c.zone,{fixedDamage:damage,damageType:c.damageType,cover,firstAttack,
    flameNaturalNine:!!c.flameNaturalNine},log,event);
  if(applied.flameJam&&selected&&selected.quality!=='best'){
    await saveWeapon(attacker,{...selected,jammed:true});
    log.lines.push(`${selected.name}: натуральная 9 на кости урона; огненное оружие заклинило.`);
  }
  return log;
}
registerFeatureAction('combat:manualHit',manualHit,{preflight:()=>{}});
