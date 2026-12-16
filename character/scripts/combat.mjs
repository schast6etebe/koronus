import {cleanImplant} from '../../cyber/model.mjs';
import {cleanField} from '../../defenses/fields.mjs';
import {cleanEquipment} from '../../features/model.mjs';
import {effectiveIds} from '../../weapons/registry.mjs';
import {upgradeAttackBonus,upgradeIds} from '../../weapons/upgrades.mjs';
import {cleanStock} from '../../weapons/stock.mjs';
/** Character-local Gothic combat inventory (v0.5.0).
 * No assumptions about Rogue Trader Item schemas. Data is stored on the existing Actor flag.
 * Numeric and dice calculations are pure and covered by tests.
 */
export const COMBAT_SECTIONS=Object.freeze([
  {id:'weapons',label:'Оружие',icon:'fa-solid fa-gun'},
  {id:'gear',label:'Снаряжение',icon:'fa-solid fa-toolbox'},
  {id:'armor',label:'Броня',icon:'fa-solid fa-shield-halved'},
  {id:'field',label:'Силовое поле',icon:'fa-solid fa-burst'},
  {id:'cyber',label:'Кибернетика',icon:'fa-solid fa-microchip'},
  {id:'abilities',label:'Способности',icon:'fa-solid fa-bolt'}
]);
export const DAMAGE_TYPES=['Энергетический','Взрывной','Ударный','Режущий'];
export const WEAPON_KINDS=['Дальнобойное','Холодное'];
export {WEAPON_PROPERTIES as WEAPON_TRAITS} from '../../weapons/registry.mjs';
export const GEAR_TRAITS=Object.freeze([
  {id:'auspex',name:'Ауспекс',detail:'Помогает обнаруживать скрытые объекты.'},
  {id:'vox',name:'Вокс-связь',detail:'Средства связи с союзниками.'},
  {id:'medkit',name:'Полевой меднабор',detail:'Инструменты первой помощи.'},
  {id:'gas',name:'Противогаз',detail:'Защита от вредных газов.'},
  {id:'night',name:'Ночное видение',detail:'Помогает видеть при слабом освещении.'},
  {id:'scanner',name:'Сканер',detail:'Средства обнаружения и обследования.'},
  {id:'survival',name:'Набор выживания',detail:'Инструменты для выживания.'}
]);
export const CYBER_TRAITS=Object.freeze([
  {id:'eye',name:'Аугметические глаза',detail:'Кибернетическое зрение.'},
  {id:'arm',name:'Кибернетическая рука',detail:'Механический протез руки.'},
  {id:'leg',name:'Кибернетическая нога',detail:'Механический протез ноги.'},
  {id:'lungs',name:'Фильтрующие лёгкие',detail:'Кибернетическая поддержка дыхания.'},
  {id:'mind',name:'Мнемопротез',detail:'Имплант памяти и обработки информации.'},
  {id:'mech',name:'Мехадендрит',detail:'Дополнительный технический манипулятор.'}
]);
export const ARMOR_ZONES=Object.freeze([
  {id:'head',name:'Голова',short:'ГОЛ'},
  {id:'body',name:'Туловище',short:'ТЕЛ'},
  {id:'leftArm',name:'Левая рука',short:'ЛР'},
  {id:'rightArm',name:'Правая рука',short:'ПР'},
  {id:'leftLeg',name:'Левая нога',short:'ЛН'},
  {id:'rightLeg',name:'Правая нога',short:'ПН'}
]);
export const integer=(value,minimum=0,maximum=9999)=>{
  const number=Number(value);
  return Number.isFinite(number)?Math.max(minimum,Math.min(maximum,Math.trunc(number))):minimum;
};
const safeTitle=(value,max=120)=>String(value??'').trim().slice(0,max);
const validIds=(input,catalog)=>[...new Set(Array.isArray(input)?input:[])].filter(id=>catalog.some(t=>t.id===id));
export function newWeapon(id,kind='ranged'){
  return {id,name:'Новое оружие',kind:kind==='melee'?'melee':'ranged',blade:false,carried:true,equipped:false,weight:null,jammed:false,damage:kind==='melee'?'1d10+5+СИЛ':'1d10+5',damageType:'Энергетический',penetration:0,range:kind==='melee'?1:5,
    weaponClass:kind==='melee'?'Холодное':'Тяжёлое',modes:{single:true,semi:false,auto:false},shots:{single:1,semi:5,auto:10},mode:'single',ammo:18,ammoMax:36,reload:2,
    modifier:0,modifiers:[],traits:[],propertyParameters:{radius:3},propertyRulings:{},quality:'common',trained:true,braced:false,natural:false,warp:false,cooldown:0,cooldownKind:'',reloadRemaining:0,destroyed:false,notes:''};
}
export function cleanWeapon(raw){
  const w={...newWeapon(String(raw?.id||''),raw?.kind),...raw};
  const kind=w.kind==='melee'?'melee':'ranged';
  return {...w,id:safeTitle(w.id,100),kind,blade:Boolean(w.blade),name:safeTitle(w.name)||'Без названия',carried:w.carried!==false,equipped:Boolean(w.equipped)&&w.carried!==false,weight:w.weight==null||w.weight===''?null:Math.max(0,Math.min(100000,Number(w.weight)||0)),jammed:Boolean(w.jammed),
    damage:safeTitle(w.damage,120)||'1d10+0',damageType:DAMAGE_TYPES.includes(w.damageType)?w.damageType:'Энергетический',
    range:kind==='melee'?integer(w.meleeReach||1,1,10):integer(w.range,1,9999),penetration:integer(w.penetration,0,999),
    mode:['single','semi','auto'].includes(w.mode)?w.mode:'single',
    modes:{single:w.modes?.single!==false,semi:Boolean(w.modes?.semi),auto:Boolean(w.modes?.auto)},
    shots:{single:1,semi:integer(w.shots?.semi,1,100),auto:integer(w.shots?.auto,1,100)},
    ammo:integer(w.ammo,0,9999),ammoMax:integer(w.ammoMax,0,9999),reload:integer(w.reload,0,20),
    modifier:integer(w.modifier,-1000,1000),
    modifiers:(Array.isArray(w.modifiers)?w.modifiers:[]).slice(0,25).map(m=>({name:safeTitle(m.name,100),value:integer(m.value,-1000,1000)})),
    traits:[...new Set(Array.isArray(w.traits)?w.traits:[])].filter(id=>typeof id==='string'&&!(upgradeIds(w).has('mono')&&id==='primitive')).slice(0,60),
    monoSuppressedPrimitive:!!w.monoSuppressedPrimitive||(upgradeIds(w).has('mono')&&w.traits?.includes('primitive')),
    upgrades:[...upgradeIds(w)],bookFamily:safeTitle(w.bookFamily,30),orkMade:!!w.orkMade,
    customParameters:Object.fromEntries(['attack','damage','penetration','range','weight'].map(key=>{const n=Number(w.customParameters?.[key]??0);return [key,Number.isFinite(n)?Math.max(-999,Math.min(999,key==='weight'?n:Math.trunc(n))):0];})),
    propertyParameters:{...w.propertyParameters,radius:integer(w.propertyParameters?.radius??3,1,999)},
    combi:w.combi&&typeof w.combi==='object'&&w.combi.other&&typeof w.combi.other==='object'?{role:w.combi.role==='under'?'under':'main',other:{...w.combi.other},weight:w.combi.weight??null,restore:w.combi.restore&&typeof w.combi.restore==='object'?{...w.combi.restore}:{}}:undefined,
    propertyStacks:Object.fromEntries(Object.entries(w.propertyStacks&&typeof w.propertyStacks==='object'?w.propertyStacks:{}).filter(([id,n])=>['twinLinked','tearing','accurate','blast','storm'].includes(id)&&(w.traits||[]).includes(id)&&Number(n)>1).map(([id,n])=>[id,Math.min(4,Math.trunc(Number(n)))])),
    propertyRulings:{...w.propertyRulings},quality:['poor','common','good','best'].includes(w.quality)?w.quality:'common',
    trainingTalent:safeTitle(w.trainingTalent,150),heldHand:w.heldHand==='leftArm'?'leftArm':'rightArm',trained:w.trained!==false,braced:Boolean(w.braced),natural:Boolean(w.natural)||w.weaponClass==='Безоружное',warp:Boolean(w.warp),
    cooldown:integer(w.cooldown,0,2),cooldownKind:safeTitle(w.cooldownKind,20),reloadRemaining:integer(w.reloadRemaining,0,80),destroyed:Boolean(w.destroyed),notes:safeTitle(w.notes,2000)};
}
export function jamThreshold(weapon){
  const w=cleanWeapon(weapon);
  if(w.kind!=='ranged'||w.quality==='best')return null;
  const traits=effectiveIds(w);
  if(traits.has('unreliable')||traits.has('overheat'))return 91;
  return w.mode==='single'?96:94;
}
export function jammed(weapon,roll){const threshold=jamThreshold(weapon);return threshold!==null&&Number(roll)>=threshold;}
// Historical persistent weapon modifiers remain readable in old saves, but are
// no longer applied: the player enters the current GM modifier for each attack.
export function weaponModifier(w){return upgradeAttackBonus(w);}
/** Only enabled fire modes are options. Stored shot counts for disabled modes are ignored. */
export function fireModeOptions(w){
  if(w?.kind==='melee')return [['single',1]];
  const options=[];
  if(w?.modes?.single!==false)options.push(['single',1]);
  if(w?.modes?.semi)options.push(['semi',Math.max(1,Number(w.shots?.semi)||1)]);
  if(w?.modes?.auto)options.push(['auto',Math.max(1,Number(w.shots?.auto)||1)]);
  return options;
}
/** Validated dice expression; strength bonus is the character's tens digit. */
export function compileDamageFormula(raw,strengthBonus=0){
  const expr=String(raw||'').trim().replace(/\s+/g,'').replace(/(СИЛА|СИЛ|СБ|SB)/gi,String(integer(strengthBonus,0,99)));
  if(!/^(?:\d{1,2}d\d{1,4}|\d{1,5})(?:[+-](?:\d{1,2}d\d{1,4}|\d{1,5}))*$/i.test(expr))throw new Error('Формула урона: число, кубики (1d10) и +/−; допускается СИЛ.');
  return expr;
}
export function emptyCombat(){
  return {weapons:[],ammunition:[],gear:[],cyber:[],field:{name:'',rating:0,notes:''},armor:Object.fromEntries(ARMOR_ZONES.map(z=>[z.id,{name:'',rating:0,primitive:false}]))};
}
export function readCombat(raw){
  const defaults=emptyCombat();const source=raw&&typeof raw==='object'?raw:{};
  return {...source,weapons:(Array.isArray(source.weapons)?source.weapons:[]).map(cleanWeapon),ammunition:cleanStock(source.ammunition),
    gear:(Array.isArray(source.gear)?source.gear:[]).map(cleanEquipment),
    cyber:(Array.isArray(source.cyber)?source.cyber:[]).map(cleanImplant),
    field:cleanField(source.field),
    armor:Object.fromEntries(ARMOR_ZONES.map(z=>[z.id,{...source.armor?.[z.id],name:safeTitle(source.armor?.[z.id]?.name,150),rating:integer(source.armor?.[z.id]?.rating,0,999),primitive:Boolean(source.armor?.[z.id]?.primitive),warded:Boolean(source.armor?.[z.id]?.warded)}]))};
}
export function cleanItem(raw,catalog){if(catalog===GEAR_TRAITS)return cleanEquipment(raw);return {id:safeTitle(raw?.id,100),name:safeTitle(raw?.name,120)||'Новый предмет',traits:validIds(raw?.traits,catalog),notes:safeTitle(raw?.notes,2000)};}
export function displayArmor(armor){return ARMOR_ZONES.map(z=>{
  const data=armor[z.id]||{};
  const value=integer(data.rating,0,999);
  return {...z,name:z.name,itemName:data.name||'Нет брони',rating:value,protected:value>0,shade:value>=8?'#ad8350':value>=4?'#7d755e':value>0?'#52655c':'#182320'};
});}
export function upsertById(items,item){return items.some(w=>w.id===item.id)?items.map(w=>w.id===item.id?item:w):[...items,item];}

/** Hand limit: at most two occupied hands. "Carried" is independent of "In hands". */
export function handsRequired(w,options={}){
  if(w?.natural||w?.cyberSource||w?.mountedTo)return 0;
  if([0,1,2].includes(w?.hands))return w.hands;
  if(upgradeIds(w).has('blackPistolGrip')&&w?.kind==='ranged'&&['Основное','Basic'].includes(w.weaponClass))return 1; // 0.117.0: пистолетная рукоять — одной рукой без штрафа
  if(w?.oneHandedBasic&&w?.kind==='ranged'&&['Основное','Basic'].includes(w.weaponClass))return 1; // 0.116.0: лёгкое оружие одной рукой (−20)
  if(upgradeIds(w).has('wristMount'))return 0;
  if(options.oneHanded&&w?.kind==='ranged'&&['Основное','Basic','Пистолет','Лёгкое'].includes(w.weaponClass))return 1;
  if(w?.kind==='melee')return w.weaponClass==='Двуручное'||w.weaponClass==='Экзотическое'?2:1;
  return ['Лёгкое','Пистолет','Метательное'].includes(w?.weaponClass)?1:2; // Main/heavy/exotic ranged weapons require both hands.
}
export function handsUsed(weapons,options={}){return (weapons||[]).filter(w=>w.equipped).reduce((n,w)=>n+handsRequired(w,options),0);}
export function changeWeaponHands(weapons,id,options={}){
  const list=weapons.map(cleanWeapon),weapon=list.find(w=>w.id===id);
  if(!weapon)throw new Error('Оружие не найдено.');
  if(!weapon.carried)throw new Error('Сначала отметь оружие как «При себе».');
  if(weapon.equipped){weapon.equipped=false;weapon.oneHandedBasic=false;
    const rest=list.filter(w=>w.equipped&&handsRequired(w,options)>0);if(rest.length===1&&rest[0].oneHandedBasic)rest[0].oneHandedBasic=false;return list;}
  // 0.116.0: лёгкое (Basic) оружие можно взять в одну руку со штрафом −20 к стрельбе из него.
  const basic=w=>w?.kind==='ranged'&&['Основное','Basic'].includes(w.weaponClass)&&!w.natural&&!w.mountedTo&&!upgradeIds(w).has('wristMount');
  if(basic(weapon)&&handsUsed(list,options)+handsRequired(weapon,options)>2){
    const held=list.filter(w=>w.equipped&&handsRequired(w,options)>0);
    if(held.length===1&&basic(held[0])&&handsRequired(held[0],options)===2){held[0].oneHandedBasic=true;if(!held[0].heldHand)held[0].heldHand='rightArm';}
    if(handsUsed(list,options)<2)weapon.oneHandedBasic=true;
  }
  if(handsUsed(list,options)+handsRequired(weapon,options)>2)throw new Error('Руки заняты. Освободи нужное количество рук перед сменой оружия.');
  if(handsRequired(weapon,options)===1){
    const occupied=list.find(w=>w.equipped&&handsRequired(w,options)===1);
    if(occupied&&occupied.heldHand===weapon.heldHand)weapon.heldHand=occupied.heldHand==='rightArm'?'leftArm':'rightArm';
  }
  weapon.equipped=true;
  return list;
}
/** 0.117.0: в какой руке оружие. hand: 'rightArm' | 'leftArm' | 'both'. Лёгкое в одной руке — «Взято в одну руку» (−20). */
export const isBasicRanged=w=>w?.kind==='ranged'&&['Основное','Basic'].includes(w.weaponClass)&&!w.natural&&!w.mountedTo;
export function weaponHandOptions(w,options={}){
  if(!w?.equipped||handsRequired(w,options)===0)return [];
  if(isBasicRanged(w)&&!upgradeIds(w).has('blackPistolGrip')&&!options.oneHanded)return ['both','rightArm','leftArm'];
  return handsRequired(w,options)===1?['rightArm','leftArm']:[];
}
export function setWeaponHand(weapons,id,hand,options={}){
  const list=weapons.map(cleanWeapon),w=list.find(x=>x.id===id);
  if(!w)throw new Error('Оружие не найдено.');
  if(!w.equipped)throw new Error('Сначала возьми оружие в руки.');
  const allowed=weaponHandOptions(w,options);
  if(!allowed.includes(hand))throw new Error(w.weaponClass==='Тяжёлое'?'Тяжёлое оружие держат только двумя руками.':'Это оружие нельзя так взять.');
  const others=list.filter(x=>x!==w&&x.equipped&&handsRequired(x,options)>0);
  if(hand==='both'){
    if(others.length)throw new Error('Освободи вторую руку, чтобы держать оружие двумя руками.');
    w.oneHandedBasic=false;return list;
  }
  if(isBasicRanged(w)&&!upgradeIds(w).has('blackPistolGrip')&&!options.oneHanded)w.oneHandedBasic=true;
  w.heldHand=hand;
  const clash=others.find(x=>handsRequired(x,options)===1&&x.heldHand===hand);
  if(clash)clash.heldHand=hand==='rightArm'?'leftArm':'rightArm';
  return list;
}
export function setWeaponCarried(weapons,id){
  const list=weapons.map(cleanWeapon),w=list.find(x=>x.id===id);
  if(!w)throw new Error('Оружие не найдено.');
  w.carried=!w.carried;
  if(!w.carried)w.equipped=false;
  return list;
}
/** Each fire uses selected mode's burst size. This does not invent reload-action costs. */
export function fireWeapon(weapon,roll){
  const w=cleanWeapon(weapon);
  if(w.kind!=='ranged')return {weapon:w,shots:0,jam:false};
  if(!w.carried||!w.equipped)throw new Error('Чтобы стрелять, нужно взять оружие в руки.');
  if(w.jammed)throw new Error('Оружие заклинило — требуется устранение заклинивания.');
  const shots=w.mode==='auto'?w.shots.auto:w.mode==='semi'?w.shots.semi:1;
  if(w.ammo<shots)throw new Error(`Недостаточно патронов: нужно ${shots}, осталось ${w.ammo}.`);
  return {weapon:{...w,ammo:w.ammo-shots,jammed:jammed(w,roll)},shots,jam:jammed(w,roll)};
}
