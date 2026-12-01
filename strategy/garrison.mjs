// Гарнизоны укреплений: отдельная армия столицы региона. Вступает в бой, только когда атакуют столицу.
import {fortLevelOf} from './map.mjs';
// Слоты по уровню укрепления заполняются бесплатно своими проектами казармы подходящего типа.
// Отношения с Военными меняют численность базовых слотов (вверх, минимум 1), мораль и прочность стен.
// Чистые функции: данные гарнизона лежат в регионе карты (region.garrison).

/** Категории слотов и типы отрядов, которые в них можно поставить. */
export const SLOT_TYPES={
  infantry:{label:'Пехота',kinds:['lightInfantry','infantry','heavyInfantry','other']},
  lightVehicle:{label:'Лёгкая техника',kinds:['lightVehicle']},
  tank:{label:'Танки',kinds:['mediumTank','heavyTank','lightVehicle']},
  artillery:{label:'Артиллерия',kinds:['artillery']},
};
/** Базовые слоты по уровню укрепления. */
export const FORT_SLOTS={
  1:{infantry:3},
  2:{infantry:5},
  3:{infantry:10},
  4:{infantry:10,lightVehicle:5},
  5:{infantry:13,tank:5,artillery:2},
};
export const FORT_SLOT_TEXT={
  1:'3 слабых отряда пехоты (базовые первые отряды)',
  2:'5 отрядов пехоты посильнее',
  3:'10 средних отрядов (специалисты, не элита)',
  4:'10 средних отрядов + 5 лёгкой техники',
  5:'13 средних отрядов + 5 танков + 2 артиллерии',
};
export const MAX_FORT=5;
const clampLevel=l=>Math.max(0,Math.min(MAX_FORT,Math.trunc(Number(l)||0)));

/** Изменение базовых слотов на процент: округление вверх, минимум 1 отряд; результат не меньше 0. */
export function scaledCount(base,pct){
  if(!base||!pct)return base;
  const delta=Math.max(1,Math.ceil(base*Math.abs(pct)/100-1e-9));
  return Math.max(0,base+(pct>0?delta:-delta));
}
/** Слоты гарнизона региона с учётом процента: {infantry:n,...}. */
export function garrisonSlots(fortLevel,pct=0){
  const base=FORT_SLOTS[clampLevel(fortLevel)]||{};
  return Object.fromEntries(Object.entries(base).map(([k,n])=>[k,scaledCount(n,pct)]));
}
export const slotFits=(slot,kind)=>!!SLOT_TYPES[slot]?.kinds.includes(kind||'other');
const alive=u=>u&&u.status!=='destroyed'&&(Number(u.hp)||0)>0;
/** Гарнизон региона, если принадлежит владельцу региона. */
export function garrisonOf(region){
  const g=region?.garrison;if(!g||!region.owner||g.jid!==region.owner)return {jid:region?.owner||'',units:[]};
  return {jid:g.jid,units:(g.units||[]).filter(u=>u)};
}
export const garrisonAlive=region=>garrisonOf(region).units.filter(alive);
/** Сколько занято и свободно в каждом слоте. */
export function slotUsage(region,pct=0){
  const slots=garrisonSlots(region?fortLevelOf(region):0,pct),units=garrisonOf(region).units;
  return Object.fromEntries(Object.entries(slots).map(([k,n])=>{const used=units.filter(u=>u.slot===k).length;return [k,{max:n,used,free:Math.max(0,n-used)}];}));
}
/** Добавить отряд в слот (проверка типа и свободного места). unit — уже созданный отряд проекта. */
export function addToGarrison(region,slot,unit,pct=0){
  if(!region)throw new Error('Регион не найден.');
  const use=slotUsage(region,pct)[slot];if(!use)throw new Error('На этом уровне укрепления такого слота нет.');
  if(!use.free)throw new Error(`Слоты «${SLOT_TYPES[slot].label}» заняты: ${use.used}/${use.max}.`);
  if(!slotFits(slot,unit.kind))throw new Error(`В слот «${SLOT_TYPES[slot].label}» нельзя поставить такой отряд.`);
  const g=garrisonOf(region);region.garrison={jid:region.owner,units:[...g.units,{...unit,slot,status:'active'}]};
  return region.garrison;
}
export function removeFromGarrison(region,unitId){
  const g=garrisonOf(region);region.garrison={jid:region.owner,units:g.units.filter(u=>u.id!==unitId)};return region.garrison;
}
/** Отряды сверх слотов (после падения уровня или процента) — не участвуют в бою, пока не освободится место. */
export function activeGarrison(region,pct=0){
  const slots=garrisonSlots(region?fortLevelOf(region):0,pct),count={},out=[];
  for(const u of garrisonAlive(region)){count[u.slot]=(count[u.slot]||0)+1;if(count[u.slot]<=(slots[u.slot]||0))out.push(u);}
  return out;
}
/** Пассивное лечение: share от максимума каждому раненому отряду. */
export function healGarrison(region,share=0.05){
  let healed=0;
  for(const u of garrisonAlive(region)){const max=Number(u.maxHp)||0,hp=Number(u.hp)||0;if(hp>=max)continue;
    const add=Math.min(max-hp,Math.ceil(max*share));u.hp=hp+add;healed+=add;}
  return healed;
}
/**
 * Лечение за снабжение: раз за ход, один регион. Каждый раненый отряд восстанавливает 10% недостающих хитов (минимум 1);
 * цена — 10% от полной цены лечения. Полная цена отряда = цена проекта × доля недостающих хитов.
 * priceOf(unit) — цена отряда в снабжении.
 */
export function supplyHealPlan(region,priceOf,share=0.10){
  const rows=[];let full=0;
  for(const u of garrisonAlive(region)){const max=Number(u.maxHp)||0,hp=Number(u.hp)||0;if(hp>=max)continue;
    const miss=max-hp,cost=(Number(priceOf(u))||0)*miss/max;full+=cost;
    rows.push({id:u.id,name:u.name,hp,max,missing:miss,heal:Math.min(miss,Math.max(1,Math.ceil(miss*share))),fullCost:cost});}
  const round=x=>Math.round(x*100)/100;
  return {rows,wounded:rows.length,missing:rows.reduce((s,r)=>s+r.missing,0),fullCost:round(full),cost:round(full*share)};
}
export function applyHealPlan(region,plan){
  const by=new Map(plan.rows.map(r=>[r.id,r]));
  for(const u of garrisonAlive(region)){const r=by.get(u.id);if(r)u.hp=Math.min(Number(u.maxHp)||0,(Number(u.hp)||0)+r.heal);}
}
/** Прочность стены для гарнизона: × (1 + %), всегда вниз. */
export const wallStrength=(strength,pct=0)=>Math.max(0,Math.floor(Number(strength)*(1+pct/100)+1e-9));
/** При смене владельца: укрепление падает до 1 уровня, гарнизон уничтожен. */
export function onOwnerChange(region){
  if(fortLevelOf(region)>1)region.fortLevel=1;
  delete region.garrison;
}
/** Гарнизон для разведки чужих: только уровень укрепления. */
export const garrisonIntel=region=>region?`укрепление ${fortLevelOf(region)} ур.`:'';
