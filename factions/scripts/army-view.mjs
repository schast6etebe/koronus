// Раздел «Армия» листа фракции: страницы «Армии» и «Переброска».
// Армии фракции хранятся в её журнале (флаг strategy[sceneId].armies) — тот же источник, что у стратегической карты
// и тактического боя: итоги боёв и переброски сразу видны и здесь, и на карте. Чистые функции.
import {armyMP} from '../../strategy/terrain.mjs';
import {regionOfHex} from '../../strategy/map.mjs';
import {canLand} from '../../strategy/orbit.mjs';
import {moraleState} from '../../battle/scripts/omens.mjs';
import {UNIT_TYPES,EQUIPMENT,TECHNOLOGY} from '../../battle/scripts/rules.mjs';

export const EQUIPMENT_LABELS={light:'Лёгкое',medium:'Среднее',heavy:'Тяжёлое'};
export const TECHNOLOGY_LABELS={feral:'Дикарская',feudal:'Феодальная',industrial:'Индустриальная',technological:'Технологическая',imperial:'Имперская'};
const INFANTRY=new Set(['lightInfantry','infantry','heavyInfantry']);
/** Род войск для счётчиков армии. */
export function branchOf(u){
  if(u?.air)return 'air';
  if(INFANTRY.has(u?.kind))return 'infantry';
  if(u?.kind==='artillery')return 'artillery';
  return 'vehicles';
}
export const BRANCH_LABELS={infantry:'Пехота',vehicles:'Техника',artillery:'Артиллерия',air:'Авиация'};
const alive=u=>u&&u.status!=='destroyed'&&(Number(u.hp)||0)>0;
const one=n=>Math.round(Number(n)*10)/10;
const pct=(a,b)=>b>0?Math.round(a/b*100):0;
/** Устойчивый «случайный» выбор: по id армии, чтобы командир не менялся при каждой перерисовке. */
function stableIndex(id,n){let h=0;for(const ch of String(id))h=(h*31+ch.charCodeAt(0))>>>0;return n?h%n:0;}

export function unitRow(u){
  const m=moraleState(u);
  return {id:u.id,name:u.name||u.designName||'Отряд',img:u.img||'',designName:u.designName||'',hp:Number(u.hp)||0,maxHp:Number(u.maxHp)||0,
    morale:one(m.current),maxMorale:one(m.maximum),branch:branchOf(u),branchLabel:u.air?'Авиация':UNIT_TYPES[u.kind]||'Другой',
    destroyed:!alive(u),routed:u.status==='routed',weak:alive(u)&&(m.maximum>0&&m.current/m.maximum<0.5||Number(u.maxHp)>0&&u.hp/u.maxHp<0.5)};
}

/**
 * Карточка армии. actorInfo(id) → {name,img,canCommand} | null.
 * Командир — назначенный герой, которому ведущий разрешил командовать; без него — случайный отряд армии.
 */
export function armyCard(a,map,{actorInfo=()=>null}={}){
  const units=a.units||[],live=units.filter(alive),rows=units.map(unitRow);
  let hp=0,maxHp=0,mor=0,maxMor=0;const counts={infantry:0,vehicles:0,artillery:0,air:0};
  for(const u of units){const m=moraleState(u);maxHp+=Number(u.maxHp)||0;maxMor+=m.maximum;if(alive(u)){hp+=Number(u.hp)||0;mor+=m.current;counts[branchOf(u)]++;}}
  const actor=a.commanderActorId?actorInfo(a.commanderActorId):null;
  const lead=live[stableIndex(a.id,live.length)]||units[0]||null;
  const commander=actor?.canCommand?{name:actor.name,img:actor.img,hero:true}:lead?{name:lead.name||'Отряд',img:lead.img||'',hero:false}:{name:'—',img:'',hero:false};
  const region=map?regionOfHex(map,a.hex):null,path=a.order?.path?.length||0;
  return {id:a.id,name:a.name,img:a.img||'',hex:a.hex,region:region?.name||'',engaged:!!a.engaged,commander,commanderActorId:a.commanderActorId||'',
    hpPct:pct(hp,maxHp),moralePct:pct(mor,maxMor),mp:live.length?armyMP(a,map||{}):0,moving:path,size:live.length,counts,units:rows};
}

/** Страница «Армии»: карты со своими армиями. scenes — [{id,name,map}], strategy — флаг журнала. */
export function armiesView(strategy,scenes,opts={}){
  return scenes.map(sc=>{const f=strategy?.[sc.id];if(!f)return null;
    return {sceneId:sc.id,scene:sc.name,armies:(f.armies||[]).map(a=>armyCard(a,sc.map,opts))};}).filter(Boolean);
}

/**
 * Страница «Переброска»: армии одной карты, сгруппированные по гексу. В группе — все отряды с галочками,
 * цели переброски (другая армия здесь, новая армия, резерв) и, если регион со своей базой или площадкой, — резерв.
 */
export function transferView(strategy,scene,{jid,reserve=[],isGM=false}={}){
  const f=strategy?.[scene.id];if(!f)return [];
  const groups=new Map();
  for(const a of f.armies||[]){const g=groups.get(a.hex)||groups.set(a.hex,{hex:a.hex,armies:[]}).get(a.hex);g.armies.push(a);}
  const resGroups=[];{const m=new Map();for(const u of reserve.filter(x=>!x.resting)){const k=u.designId||u.templateId||u.name;const g=m.get(k)||m.set(k,{designId:u.designId,name:u.designName||u.name,img:u.img,count:0}).get(k);g.count++;}resGroups.push(...m.values());}
  return [...groups.values()].map(g=>{
    const region=scene.map?regionOfHex(scene.map,g.hex):null;
    const base=!!(scene.map&&region&&canLand(structuredClone(scene.map),jid,region));
    return {hex:g.hex,region:region?.name||`Гекс ${g.hex}`,base,canReserve:base||isGM,engaged:g.armies.some(a=>a.engaged),
      armies:g.armies.map(a=>({id:a.id,name:a.name,img:a.img||'',engaged:!!a.engaged,units:(a.units||[]).filter(u=>u.status!=='destroyed').map(unitRow)})),
      reserve:base||isGM?resGroups:[]};
  });
}

/**
 * Правка отряда из шестерёнки. Игрок меняет только имя; ведущий — всё.
 * Возвращает новый объект отряда (исходный не меняется). computePower/computeArmor передаются снаружи.
 */
export function editUnit(u,patch,{isGM=false,computePower,computeArmor}={}){
  const out={...u};
  if(patch.name!==undefined){const n=String(patch.name).trim().slice(0,80);if(n)out.name=n;}
  if(!isGM)return out;
  const num=(k,min=0,max=1e6)=>{if(patch[k]===undefined||patch[k]==='')return;const v=Number(patch[k]);if(Number.isFinite(v))out[k]=Math.max(min,Math.min(max,v));};
  num('maxHp',1);num('hp',0);num('quality',1,100);num('personnel',1);num('basePower',0,100);num('movement',0,20);num('moralePenalty',0,1000);num('cover',0,100);
  if(patch.moraleBonus!==undefined&&patch.moraleBonus!=='')out.moraleBonus=Number(patch.moraleBonus)||0;
  if(patch.equipment in EQUIPMENT)out.equipment=patch.equipment;
  if(patch.technology in TECHNOLOGY)out.technology=patch.technology;
  if(patch.kind&&(patch.kind in UNIT_TYPES))out.kind=patch.kind;
  if(patch.air!==undefined)out.air=!!patch.air;
  if(patch.weapon){const w={...(u.weapon||{})};if(patch.weapon.name!==undefined)w.name=String(patch.weapon.name).slice(0,80);
    for(const k of ['range','penetration','bonus'])if(patch.weapon[k]!==undefined&&patch.weapon[k]!=='')w[k]=Number(patch.weapon[k])||0;out.weapon=w;}
  for(const k of ['improvements','features','gear'])if(patch[k]!==undefined)out[k]=(Array.isArray(patch[k])?patch[k]:String(patch[k]).split(/\r?\n/)).map(x=>String(x).trim().slice(0,200)).filter(Boolean).slice(0,40);
  out.hp=Math.min(out.hp,out.maxHp);
  if(computePower)out.power=computePower(out.basePower,out.equipment,out.technology);
  if(computeArmor)out.armor=computeArmor(out); // 0.103.0: пехота — природная броня, техника — мощь
  return out;
}

/**
 * Переброска отмеченных отрядов между армиями одного гекса.
 * to: id армии в этом гексе | 'new' | 'reserve'. Возвращает {armies, moved, toReserve}.
 */
export function transferUnits(armies,{hex,unitIds=[],to,name='',newArmy}){
  const ids=new Set(unitIds);const here=armies.filter(a=>a.hex===hex);
  if(!ids.size)throw new Error('Отметьте отряды.');
  if(here.some(a=>a.engaged&&(a.units||[]).some(u=>ids.has(u.id))))throw new Error('Армия в бою: переброска после итога битвы.');
  const moved=[];for(const a of here){const keep=[];for(const u of a.units||[])(ids.has(u.id)?moved:keep).push(u);a.units=keep;}
  if(!moved.length)throw new Error('Отмеченные отряды не найдены в этом гексе.');
  if(to==='reserve')return {armies,moved:[],toReserve:moved};
  let target;
  if(to==='new'){target=newArmy({name:name||'Новая армия',hex,units:[]});armies.push(target);}
  else{target=here.find(a=>a.id===to);if(!target)throw new Error('Армия-получатель должна стоять в том же гексе.');if(target.engaged)throw new Error('Армия-получатель в бою.');}
  target.units=[...(target.units||[]),...moved];
  return {armies,moved,toReserve:[]};
}
