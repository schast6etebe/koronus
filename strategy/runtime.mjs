// Стратегическая карта в Foundry: где лежат данные, запросы игроков к ведущему, разрешение хода.
// Карта (местность, регионы, ход) — во флаге сцены koronus.strategy, она общая.
// Армии, приказы и разведка фракции — во флаге её журнала koronus.strategy[sceneId]: чужие армии игроку не видны.
import {neighbors,hexCount,distance,within} from './hexgrid.mjs';
import {enterCost,armyMoveClass,TERRAIN} from './terrain.mjs';
import {blankMap,growRegions,pickSeeds,importMap,exportMap,region,regionIndex,encodeRegionMap,regionOfHex,fixCapitals,BUILDINGS,stepsThisTurn,stepCost} from './map.mjs';
import {hero,canAct,signalByRole,degrees,armyMods,ACTIONS,ROLES,BUILD_CHOICES,isWounded,isOut,lightWounded,LIGHT_WOUND,heroActions} from './heroes.mjs';
import * as RE from './relation-effects.mjs';
import {poi,POI_TYPES,ringMeasure,explorePoi,record,EVENTS,visionMod,landingBlocked,secretOf,clockOf,signalProgress,signalStageDos,STEAL_SIGNAL} from './signal.mjs';
import * as RO from './region-order.mjs';
import {branchOf} from '../factions/scripts/army-view.mjs';
import {phenomenonFor,heroStatus} from './heroes.mjs';
import {army,bleed,runTurn,intelFor,applyBattleResult,armySize,sizeBucket,cycleIncome,visibleHexes,factionIncome,supplyWindow,nextSupplyTurn} from './turn.mjs';
import {astartesAllied,isAstartesUnit,mechVehicleRegen,mechLevel,connection} from '../factions/scripts/relations.mjs';
import * as MC from '../battle/scripts/mechanicus.mjs';
import * as OM from './omens.mjs';
import * as GA from './garrison.mjs';
import * as ST from './start.mjs';
import {traitsOf} from '../factions/scripts/dynasty-traits.mjs';
/** Поставка по умолчанию с учётом особенностей династии (Фон Манибег — 300). */
export const dynastyIncome=jid=>traitsOf(G.dynastySlotFor(game.journal?.get(jid)))?.income??200;
import * as CH from '../factions/scripts/church.mjs';
import * as MM from './map-morale.mjs';
import {regionHas,REGION_FEATURES,fortLevelOf,secondBuilding} from './map.mjs';
import {breachStep,heroesKilled} from './breach.mjs';
import * as G from '../factions/scripts/ground.mjs';
import {fleetsOf,shipsOf,createFleet,transferShips} from '../factions/scripts/fleets.mjs';
import {supplyChain} from '../factions/scripts/model.mjs';
import * as AV from '../factions/scripts/army-view.mjs';
import {computePower,unitBaseArmor} from '../battle/scripts/rules.mjs';
import {orbitOf,finaleOf,syncFleets,orderFleet,resolveOrbit,orbitBattleResult,scanHexes,canLand,mainBase,syncArtifact,artifactHex,canEvacuate,STANCES} from './orbit.mjs';

export const MOD='koronus',FLAG='strategy';
const esc=s=>foundry.utils.escapeHTML(String(s??''));
const clone=x=>foundry.utils.deepClone(x);
const primaryGM=()=>game.users.activeGM||game.users.filter(u=>u.active&&u.isGM).sort((a,b)=>a.id.localeCompare(b.id))[0];
export const PALETTE=[0xd4a017,0x3f88c5,0xc0392b,0x27ae60,0x8e44ad,0xe67e22,0x16a085,0xd35400,0x7f8c8d,0x2c3e50];

// ---------- чтение ----------
export const mapOf=(scene=canvas?.scene)=>scene?.getFlag?.(MOD,FLAG)||null;
export const dynasties=()=>(game.journal?.contents||[]).filter(j=>j.getFlag?.(MOD,'kind')==='dynasty');
const factionData=j=>j?.getFlag?.(MOD,'data')||{};
export const jidName=jid=>game.journal?.get(jid)?.name||'Фракция';
/** Модификаторы армий фракции от отношений (Дикари: сложная местность, потери вне снабжения). */
/** Элитные командиры — галочка ведущего на листе (флаг koronus.eliteCommander). */
export const eliteActors=()=>new Set((game.actors?.contents||game.actors||[]).filter(a=>a.getFlag?.('koronus','eliteCommander')).map(a=>a.id));
export const factionArmyMods=jid=>{const d=factionData(game.journal?.get(jid))||{};return {terrainDelta:RE.terrainDelta(d),attritionHalf:RE.savageAttritionHalf(d),elite:eliteActors()};};
/** Фракции, в которых состоит пользователь. Ведущий — во всех. */
export function myJids(user=game.user){
  return dynasties().filter(j=>user.isGM||(factionData(j).userIds||[]).includes(user.id)).map(j=>j.id);
}
export const isMember=(user,jid)=>user.isGM||(factionData(game.journal.get(jid)).userIds||[]).includes(user.id);
export function forceOf(jid,sceneId=canvas?.scene?.id){
  const s=game.journal.get(jid)?.getFlag(MOD,FLAG)?.[sceneId];
  return {armies:(s?.armies||[]).map(a=>army(a)),ready:!!s?.ready,intel:s?.intel||null,heroes:(s?.heroes||[]).map(h=>hero(h)),
    signal:s?.signal||[],scouted:s?.scouted||[],revealed:s?.revealed||[],ops:s?.ops||{},keys:Number(s?.keys)||0,pendingSignal:Array.isArray(s?.pendingSignal)?s.pendingSignal:[],bannerCycle:s?.bannerCycle??null,orbitalCycle:s?.orbitalCycle??null};
}
/** Все фракции, у которых есть что-то на этой карте (армии или регионы) или которых ведущий добавил. */
export function participants(map,sceneId){
  const ids=new Set(map?.participants||[]);
  for(const r of map?.regions||[])if(r.owner)ids.add(r.owner);
  for(const j of dynasties())if(j.getFlag(MOD,FLAG)?.[sceneId])ids.add(j.id);
  return [...ids].filter(id=>game.journal.get(id));
}
export function colorOf(map,jid){
  if(map?.colors?.[jid]!=null)return Number(map.colors[jid]);
  const k=dynasties().findIndex(j=>j.id===jid);return PALETTE[(k<0?0:k)%PALETTE.length];
}
/** Ростер армии фракции: проекты в ростере с резервом и ценой. */
export function rosterFor(jid){
  const data=factionData(game.journal.get(jid)),b=G.barracksOf(clone(data));
  return b.roster.map(e=>{const d=b.designs.find(x=>x.id===e.designId);if(!d)return null;const t=G.templateById(d.templateId);
    return {entryId:e.id,designId:d.id,name:d.name,img:d.img,free:e.free!==false,price:G.designPriceOf(data,d),reserve:b.reserve.filter(u=>u.designId===d.id).length};}).filter(Boolean);
}

// ---------- запись ----------
async function saveMap(scene,map){await scene.setFlag(MOD,FLAG,clone(map));}
async function saveForce(jid,sceneId,patch){
  const j=game.journal.get(jid);if(!j)throw new Error('Фракция не найдена.');
  const all=clone(j.getFlag(MOD,FLAG)||{}),cur=all[sceneId]||{armies:[],ready:false,intel:null};
  all[sceneId]={...cur,...patch};
  await j.setFlag(MOD,FLAG,all);
}
const sceneOf=id=>game.scenes.get(id)||canvas.scene;
function needMap(sceneId){const scene=sceneOf(sceneId),map=mapOf(scene);if(!map)throw new Error('На этой сцене нет стратегической карты.');return {scene,map:clone(map)};}

// ---------- запросы ----------
const handlers={};
let queue=Promise.resolve();
export async function strategyRequest(op,payload={}){
  if(game.user.id===primaryGM()?.id)return runRequest(op,payload,game.user);
  if(!primaryGM())throw new Error('Для стратегической карты нужен подключённый ведущий.');
  game.socket.emit('system.koronus',{type:'strategyRequest',op,payload,userId:game.user.id});
}
/** Запросы выполняются строго по очереди: иначе два приказа одновременно затрут друг друга. */
function runRequest(op,payload,user){
  const run=queue.then(async()=>{
    const h=handlers[op];if(!h)throw new Error('Неизвестное действие стратегической карты.');
    if(h.gm&&!user.isGM)throw new Error('Только ведущий.');
    if(h.member&&!isMember(user,payload.jid))throw new Error('Это не ваша фракция.');
    return h.run(payload,user);
  }).catch(err=>{console.error('Koronus strategy',op,err);
    if(user.id===game.user.id)ui.notifications.error(err.message);else game.socket.emit('system.koronus',{type:'strategyError',userId:user.id,message:err.message});});
  queue=run.then(()=>{},()=>{});
  return run;
}
Hooks.once('ready',()=>{
  game.socket.on('system.koronus',p=>{
    if(p?.type==='strategyRequest'&&game.user.id===primaryGM()?.id)runRequest(p.op,p.payload,game.users.get(p.userId));
    if(p?.type==='strategyError'&&p.userId===game.user.id)ui.notifications.error(p.message);
  });
});
const whisperTo=jid=>[...new Set([...(factionData(game.journal.get(jid)).userIds||[]),...game.users.filter(u=>u.isGM).map(u=>u.id)])];
async function report(title,lines,whisper){
  if(!lines.length||!whisper?.length)return;
  await ChatMessage.create({whisper,content:`<div class="kor-strat-chat"><h3>${esc(title)}</h3>${lines.map(l=>`<p>${esc(l)}</p>`).join('')}</div>`});
}

// ---------- ведущий: карта ----------
/** Новая карта на сцене: сетка, местность (по цвету картинки, если передана) и регионы от равномерных центров. */
handlers.initMap={gm:true,async run({sceneId,cols=60,regions=24,terrain=null,name,seed}){
  const scene=sceneOf(sceneId);
  let map=blankMap({name:name||scene.name,width:scene.width,height:scene.height,cols});
  if(terrain&&terrain.length===hexCount(map.grid))map.terrain=terrain;
  map=growRegions(map,pickSeeds(map,regions,Number.isFinite(Number(seed))&&seed!=null?Number(seed):undefined));
  await saveMap(scene,map);
}};
handlers.importMap={gm:true,async run({sceneId,text,keepState=true}){
  const scene=sceneOf(sceneId),old=mapOf(scene);
  const map=importMap(text,{keep:keepState?old:null});
  if(Math.abs(map.grid.width-scene.width)>1||Math.abs(map.grid.height-scene.height)>1)
    ui.notifications.warn(`Размер карты ${map.grid.width}×${map.grid.height} отличается от сцены ${scene.width}×${scene.height}: сетка растянется не так, как задумано.`);
  await saveMap(scene,map);
}};
/** Новая сцена по строке импорта: фон, размеры, без сетки Foundry (у карты своя сетка гексов). */
handlers.createScene={gm:true,async run({text}){
  const o=JSON.parse(text);const map=importMap(o);
  const {folderId,PATHS}=await import('../core/folders.mjs'),folder=await folderId('Scene',PATHS.mapScenes());
  const scene=await Scene.create({name:o.name||'Стратегическая карта',folder,width:map.grid.width,height:map.grid.height,padding:0,
    background:{src:o.image||''},grid:{type:0,size:Math.max(50,Math.round(map.grid.size*2))},tokenVision:false,fog:{exploration:false},
    flags:{[MOD]:{[FLAG]:map}}});
  await scene.view();
  return scene;
}};
handlers.paint={gm:true,async run({sceneId,hexes,terrain,regionId}){
  const {scene,map}=needMap(sceneId);
  if(terrain){if(!TERRAIN[terrain])throw new Error('Неизвестная местность.');const t=[...map.terrain];for(const h of hexes)if(t[h]!=null)t[h]=terrain;map.terrain=t.join('');}
  if(regionId!=null){const k=regionId===''?-1:map.regions.findIndex(r=>r.id===regionId);const arr=[...regionIndex(map)];for(const h of hexes)arr[h]=k;map.regionMap=encodeRegionMap(arr);}
  await saveMap(scene,fixCapitals(map));
}};
handlers.region={gm:true,async run({sceneId,regionId,patch={},remove=false,add=null}){
  const {scene,map}=needMap(sceneId);
  if(add){map.regions.push(region({name:add.name,capital:add.hex}));const arr=[...regionIndex(map)];arr[add.hex]=map.regions.length-1;map.regionMap=encodeRegionMap(arr);}
  else{const k=map.regions.findIndex(r=>r.id===regionId);if(k<0)throw new Error('Регион не найден.');
    if(remove){const arr=regionIndex(map).map(v=>v===k?-1:v>k?v-1:v);map.regions.splice(k,1);map.regionMap=encodeRegionMap(arr);}
    else map.regions[k]=region({...map.regions[k],...patch,id:map.regions[k].id});}
  await saveMap(scene,fixCapitals(map));
}};
/** Перестроить границы от текущих столиц (после того как ведущий передвинул их). */
handlers.regrow={gm:true,async run({sceneId}){
  const {scene,map}=needMap(sceneId);
  await saveMap(scene,growRegions(map,map.regions.map(r=>r.capital)));
}};
handlers.river={gm:true,async run({sceneId,a,b}){
  const {scene,map}=needMap(sceneId);
  if(!neighbors(map.grid,a).includes(b))throw new Error('Река проходит только между соседними гексами.');
  const key=a<b?`${a}-${b}`:`${b}-${a}`;map.rivers=map.rivers.includes(key)?map.rivers.filter(k=>k!==key):[...map.rivers,key];
  await saveMap(scene,map);
}};
handlers.settings={gm:true,async run({sceneId,patch}){
  const {scene,map}=needMap(sceneId);
  for(const k of ['cycle','vision','income','colors','prices','costs','unitMP','participants','name','buildCosts'])if(patch[k]!==undefined)map[k]=patch[k];
  await saveMap(scene,map);
}};
handlers.exportMap={gm:true,async run({sceneId}){const scene=sceneOf(sceneId);return exportMap(mapOf(scene),{image:scene.background?.src||''});}};

// ---------- армии ----------
function findArmy(jid,sceneId,armyId){const f=forceOf(jid,sceneId),a=f.armies.find(x=>x.id===armyId);if(!a)throw new Error('Армия не найдена.');return {f,a};}
handlers.placeArmy={gm:true,async run({sceneId,jid,hex,name}){
  const {map}=needMap(sceneId);if(hex<0||hex>=hexCount(map.grid))throw new Error('Гекс за пределами карты.');
  const f=forceOf(jid,sceneId);f.armies.push(army({name:name||`Армия ${f.armies.length+1}`,hex}));
  await saveForce(jid,sceneId,{armies:f.armies});await refreshIntel(sceneId);
}};
handlers.removeArmy={gm:true,async run({sceneId,jid,armyId}){
  const f=forceOf(jid,sceneId);await saveForce(jid,sceneId,{armies:f.armies.filter(a=>a.id!==armyId)});await refreshIntel(sceneId);
}};
/** Ведущий переставляет армию или правит отряды (потери, состав). */
handlers.editArmy={gm:true,async run({sceneId,jid,armyId,hex,units,name}){
  const {f,a}=findArmy(jid,sceneId,armyId);
  if(Number.isInteger(hex))a.hex=hex;if(Array.isArray(units))a.units=units.map(u=>({...u,hp:Math.max(0,Math.min(Number(u.maxHp)||1,Number(u.hp)||0))})).filter(u=>u.hp>0);
  if(name)a.name=String(name).slice(0,80);a.engaged=Number.isInteger(hex)?'':a.engaged;
  await saveForce(jid,sceneId,{armies:f.armies});await refreshIntel(sceneId);
}};
/** Приказ на ход: маршрут по соседним гексам. Проверяется проходимость для класса армии. */
handlers.order={member:true,async run({sceneId,jid,armyId,path=[],forced=false}){
  const {map}=needMap(sceneId),{f,a}=findArmy(jid,sceneId,armyId);
  if(a.engaged)throw new Error('Армия в бою: приказ после итога битвы.');
  if(a.ambush&&path.length)throw new Error('Армия в засаде стоит на месте — сначала снимите засаду.');
  const cls=armyMoveClass(a);let at=a.hex;a.mods=armyMods(a,f.heroes,map.turn,factionArmyMods(jid));
  for(const h of path){if(!neighbors(map.grid,at).includes(h))throw new Error('Маршрут должен идти по соседним гексам.');if(!stepCost(map,at,h,cls,a))throw new Error(`Армия не пройдёт через «${TERRAIN[map.terrain[h]]?.label}».`);at=h;}
  a.order={type:path.length?'move':'hold',path:path.map(Number),forced:!!forced&&path.length>0};delete a.mods;
  await saveForce(jid,sceneId,{armies:f.armies,ready:false});
}};
handlers.ready={member:true,async run({sceneId,jid,on}){await saveForce(jid,sceneId,{ready:!!on});}};
handlers.rename={member:true,async run({sceneId,jid,armyId,name,commanderActorId}){
  const {f,a}=findArmy(jid,sceneId,armyId);if(name)a.name=String(name).slice(0,80);if(commanderActorId!==undefined)a.commanderActorId=String(commanderActorId||'');
  await saveForce(jid,sceneId,{armies:f.armies});
}};
/** Разделить армию: выбранные отряды уходят в новую армию в том же гексе. */
handlers.split={member:true,async run({sceneId,jid,armyId,unitIds=[],name}){
  const {f,a}=findArmy(jid,sceneId,armyId);if(a.engaged)throw new Error('Армия в бою.');
  const take=a.units.filter(u=>unitIds.includes(u.id));if(!take.length||take.length===a.units.length)throw new Error('Отметьте часть отрядов, но не все.');
  a.units=a.units.filter(u=>!unitIds.includes(u.id));
  f.armies.push(army({name:name||`${a.name} (отряд)`,hex:a.hex,units:take}));
  await saveForce(jid,sceneId,{armies:f.armies});
}};
handlers.merge={member:true,async run({sceneId,jid,armyIds=[]}){
  const f=forceOf(jid,sceneId),list=f.armies.filter(a=>armyIds.includes(a.id));
  if(list.length<2)throw new Error('Выберите хотя бы две армии.');if(new Set(list.map(a=>a.hex)).size>1)throw new Error('Объединять можно армии в одном гексе.');
  if(list.some(a=>a.engaged))throw new Error('Армия в бою.');
  const [first,...rest]=list;for(const a of rest)first.units.push(...a.units);first.order={type:'hold',path:[]};
  await saveForce(jid,sceneId,{armies:f.armies.filter(a=>!rest.includes(a))});
}};
/** Армия стоит на своей главной базе или посадочной площадке: туда прибывают и оттуда уходят в резерв отряды. */
function atOwnBase(map,jid,a){return canLand(map,jid,regionOfHex(map,a.hex));}
/** Цепочка снабжения фракции до системы этой планеты. */
export function chainOf(map,jid){const o=orbitOf(map);if(!o.chain)return {broken:false,at:''};return supplyChain(factionData(game.journal.get(jid)),o.links?.[jid]||'');}
const CHAIN_CUT=c=>`Цепочка снабжения оборвана (захвачена система «${c.at}»): подкрепления из дома не приходят.`;
const BASE_ONLY='Отряды прибывают и уходят в резерв только на своей главной базе или на посадочной площадке под своей орбитой.';
async function saveFaction(jid,data){await game.journal.get(jid).setFlag(MOD,'data',data);}
/** Новая пустая армия в столице своего региона с базой (игрок) или в любом регионе (ведущий). */
handlers.createArmy={member:true,async run({sceneId,jid,regionId,name},user){
  const {map}=needMap(sceneId),r=map.regions.find(x=>x.id===regionId);
  if(!r||r.capital<0)throw new Error('Выберите регион.');
  if(!user.isGM&&!canLand(map,jid,r))throw new Error('Новую армию можно собрать только на своей главной базе или на посадочной площадке под своей орбитой.');
  const f=forceOf(jid,sceneId);f.armies.push(army({name:name||`Армия ${f.armies.length+1}`,hex:r.capital}));
  await saveForce(jid,sceneId,{armies:f.armies});await refreshIntel(sceneId);
}};
/** Высадка из резерва фракции в армию. */
handlers.deploy={member:true,async run({sceneId,jid,armyId,designId,count=1},user){
  const {map}=needMap(sceneId),{f,a}=findArmy(jid,sceneId,armyId);
  if(!user.isGM&&landingBlocked(map))throw new Error('Варп-шторм: подкрепления не прибывают до конца следующего хода.');
  if(!user.isGM&&!atOwnBase(map,jid,a))throw new Error(BASE_ONLY);
  {const c=chainOf(map,jid);if(!user.isGM&&c.broken)throw new Error(CHAIN_CUT(c));}
  const data=clone(factionData(game.journal.get(jid))),units=G.takeFromReserve(data,designId,count);
  a.units.push(...units);
  await saveFaction(jid,data);await saveForce(jid,sceneId,{armies:f.armies});
}};
/** Отряды армии уходят в резерв фракции. */
handlers.embark={member:true,async run({sceneId,jid,armyId,unitIds=[]},user){
  const {map}=needMap(sceneId),{f,a}=findArmy(jid,sceneId,armyId);
  if(!user.isGM&&!atOwnBase(map,jid,a))throw new Error(BASE_ONLY);
  if(a.engaged)throw new Error('Армия в бою.');
  const out=a.units.filter(u=>unitIds.includes(u.id));if(!out.length)throw new Error('Отметьте отряды.');
  a.units=a.units.filter(u=>!unitIds.includes(u.id));
  const data=clone(factionData(game.journal.get(jid)));G.returnToReserve(data,out,{rest:true});
  await saveFaction(jid,data);await saveForce(jid,sceneId,{armies:f.armies});
}};
/** Набор по ростеру прямо на карте: пополнение (бесплатно или за снабжение) и сразу высадка в армию на базе. */
/** Вольные торговцы закупаются только в ход поставки (кратный циклу) и на первом ходу — своё правило. */
function supplyGate(map,data){if((data?.factionType||'rogue-trader')!=='rogue-trader')return;
  const len=RE.cycleLengthFor(data,Math.max(1,Number(map.cycle?.length)||10));
  if(!supplyWindow(map.turn,len))throw new Error(`Закупка — только в ход поставки: следующая на ходу ${nextSupplyTurn(map.turn,len)} (сейчас ${map.turn}).`);}
handlers.buy={member:true,async run({sceneId,jid,armyId,entryId,count=1},user){
  const {map}=needMap(sceneId),{f,a}=findArmy(jid,sceneId,armyId);
  if(!user.isGM&&landingBlocked(map))throw new Error('Варп-шторм: подкрепления не прибывают до конца следующего хода.');
  if(!user.isGM&&!atOwnBase(map,jid,a))throw new Error(BASE_ONLY);
  {const c=chainOf(map,jid);if(!user.isGM&&c.broken)throw new Error(CHAIN_CUT(c));}
  const j=game.journal.get(jid),data=clone(factionData(j));
  if(!user.isGM)supplyGate(map,data);
  const {units,cost}=G.addUnits(data,entryId,count,{isGM:user.isGM,by:user.name,reason:'Набор на карте',deployed:G.deployedUnits(j)});
  G.takeFromReserve(data,units[0].designId,units.length);a.units.push(...units);
  await saveFaction(jid,data);await saveForce(jid,sceneId,{armies:f.armies});
  await report(`${j.name}: подкрепления`,[`${units[0].name} ×${units.length} прибыли в «${a.name}».${cost?` Потрачено ${cost} снабжения, осталось ${data.resources.supplyPoints}.`:''}`],whisperTo(jid));
}};

/** Переброска из листа фракции: отмеченные отряды армий одного гекса — в другую армию здесь, в новую или в резерв. */
handlers.transfer={member:true,async run({sceneId,jid,hex,unitIds=[],to,name},user){
  const {map}=needMap(sceneId),f=forceOf(jid,sceneId);
  if(to==='reserve'&&!user.isGM&&!canLand(map,jid,regionOfHex(map,hex)))throw new Error(BASE_ONLY);
  const r=AV.transferUnits(f.armies,{hex:Number(hex),unitIds,to,name,newArmy:army});
  if(r.toReserve.length){const data=clone(factionData(game.journal.get(jid)));G.returnToReserve(data,r.toReserve,{rest:true});await saveFaction(jid,data);}
  await saveForce(jid,sceneId,{armies:r.armies});await refreshIntel(sceneId);
}};
/** Высадка отмеченных отрядов резерва в армию (страница «Резерв» листа фракции). */
handlers.deployUnits={member:true,async run({sceneId,jid,armyId,unitIds=[]},user){
  const {map}=needMap(sceneId),{f,a}=findArmy(jid,sceneId,armyId);
  if(!user.isGM&&landingBlocked(map))throw new Error('Варп-шторм: подкрепления не прибывают до конца следующего хода.');
  if(!user.isGM&&!atOwnBase(map,jid,a))throw new Error(BASE_ONLY);
  {const c=chainOf(map,jid);if(!user.isGM&&c.broken)throw new Error(CHAIN_CUT(c));}
  if(a.engaged)throw new Error('Армия в бою.');
  const data=clone(factionData(game.journal.get(jid))),b=G.barracksOf(data),ids=new Set(unitIds);
  const take=b.reserve.filter(u=>ids.has(u.id)&&!u.resting);if(!take.length)throw new Error('Нет готовых отрядов среди отмеченных.');
  b.reserve=b.reserve.filter(u=>!take.includes(u));a.units.push(...take);
  await saveFaction(jid,data);await saveForce(jid,sceneId,{armies:f.armies});
}};
/** Шестерёнка отряда: игрок меняет имя, ведущий — всё. */
handlers.editUnit={member:true,async run({sceneId,jid,armyId,unitId,patch={}},user){
  const {f,a}=findArmy(jid,sceneId,armyId),i=a.units.findIndex(u=>u.id===unitId);if(i<0)throw new Error('Отряд не найден.');
  a.units[i]=AV.editUnit(a.units[i],patch,{isGM:user.isGM,computePower,computeArmor:unitBaseArmor});
  await saveForce(jid,sceneId,{armies:f.armies});
}};

/** Орки: эволюция, улучшение и снаряжение отряда — только в разделе «Армия», не в бою. Платят зубами и металлом. */
async function orkUnitOp(jid,sceneId,armyId,unitId,user,fn){
  const {f,a}=findArmy(jid,sceneId,armyId);if(a.engaged)throw new Error('Армия в бою: улучшать отряды можно только вне боя.');
  const i=a.units.findIndex(u=>u.id===unitId);if(i<0)throw new Error('Отряд не найден.');
  const j=game.journal.get(jid),data=clone(factionData(j));if((data.factionType||'')!=='orks')throw new Error('Это механика орков.');
  const OA=await import('../factions/scripts/ork-army.mjs'),r=fn(OA,data,a.units[i]);a.units[i]=r.unit;
  await saveFaction(jid,data);await saveForce(jid,sceneId,{armies:f.armies});
  await report(`${j.name}: ${r.title}`,[r.line],whisperTo(jid));
}
handlers.orkBrawl={member:true,async run({sceneId,jid,armyId}){
  const {map}=needMap(sceneId),{f,a}=findArmy(jid,sceneId,armyId),j=game.journal.get(jid),data=clone(factionData(j));
  if((data.factionType||'')!=='orks')throw new Error('Это механика орков.');
  const OA=await import('../factions/scripts/ork-army.mjs'),r=OA.orkBrawl(a,map.turn);
  f.armies[f.armies.indexOf(a)]=r.army;data.resources={...(data.resources||{}),teeth:(Number(data.resources?.teeth)||0)+r.teeth};
  await saveFaction(jid,data);await saveForce(jid,sceneId,{armies:f.armies});
  await report(`${j.name}: хорошая драка`,[`«${a.name}» бьёт друг другу морды: хиты −50%, +${r.teeth} зубов (броски ${r.rolls.join(', ')||'—'} × ${OA.BRAWL_MULT}). Следующая драка — на ходу ${map.turn+OA.BRAWL_COOLDOWN}.`],whisperTo(jid));
}};
handlers.orkEvolve={member:true,async run({sceneId,jid,armyId,unitId,targetId},user){
  await orkUnitOp(jid,sceneId,armyId,unitId,user,(OA,data,u)=>{const r=OA.evolveUnit(data,u,String(targetId||''),{isGM:user.isGM});
    return {...r,title:'эволюция',line:`«${u.name}» → ${r.unit.designName}.${r.cost.teeth||r.cost.metal?` Потрачено ${r.cost.teeth} зубов и ${r.cost.metal} металла.`:''}${r.lost.length?` Потеряно снаряжение: ${r.lost.join(', ')}.`:''}`};});
}};
handlers.orkUpgrade={member:true,async run({sceneId,jid,armyId,unitId,upgradeId},user){
  await orkUnitOp(jid,sceneId,armyId,unitId,user,(OA,data,u)=>{const r=OA.buyOrkUpgrade(data,u,String(upgradeId||''),{isGM:user.isGM});
    return {...r,title:'улучшение',line:`«${u.name}»: ${OA.ORK_UPGRADES.find(x=>x.id===upgradeId)?.name||upgradeId}${r.cost?` за ${r.cost} металла`:''}.`};});
}};
handlers.orkGear={member:true,async run({sceneId,jid,armyId,unitId,line},user){
  await orkUnitOp(jid,sceneId,armyId,unitId,user,(OA,data,u)=>{const r=OA.buyOrkGear(data,u,String(line||''),{isGM:user.isGM});
    return {...r,title:'снаряжение',line:`«${u.name}»: ${line}${r.cost?` за ${r.cost} металла`:''}.`};});
}};

// ---------- ход ----------
/** Пересчитать разведку всех фракций карты. */
export async function refreshIntel(sceneId){
  const scene=sceneOf(sceneId),map=clone(mapOf(scene));if(!map)return;
  const ids=participants(map,scene.id),all=Object.fromEntries(ids.map(jid=>[jid,forceOf(jid,scene.id)]));
  const forces=ids.map(jid=>({jid,armies:all[jid].armies})),names=Object.fromEntries(ids.map(id=>[id,jidName(id)]));
  const extra=Object.fromEntries(ids.map(jid=>[jid,{heroes:all[jid].heroes,scouted:[...all[jid].scouted.filter(x=>x.until>=map.turn).map(x=>x.hex),...(all[jid].ops?.dug||[])],heroVision:RE.heroVisionBonus(factionData(game.journal.get(jid))||{}),exposed:CH.inqExposed(factionData(game.journal.get(jid))||{}),
    revealed:(all[jid].revealed||[]).filter(x=>x.until>=map.turn).map(x=>x.armyId),
    spyOn:all[jid].heroes.filter(h=>h.spy?.armyId).map(h=>({armyId:h.spy.armyId}))}]));
  const mod=visionMod(map);let poisChanged=false;
  for(const f of forces)for(const a of f.armies)a.mods=armyMods(a,all[f.jid].heroes,map.turn,factionArmyMods(f.jid));
  for(const jid of ids){
    const intel=intelFor(map,jid,forces,names,{extra,mod}),seen=new Set(intel.hexes);
    for(const p of map.pois||[])if(seen.has(p.hex)&&!p.discovered.includes(jid)){p.discovered.push(jid);poisChanged=true;}
    await saveForce(jid,scene.id,{intel});
  }
  if(poisChanged)await saveMap(scene,map);
}
handlers.refreshIntel={gm:true,async run({sceneId}){await refreshIntel(sceneId);}};
/** Снимок перед «Разрешить ход»: карта сцены и данные всех фракций (армии, герои с их действиями, ресурсы). */
const UNDO='strategyUndo';
async function saveTurnSnapshot(scene,map){
  const factions={};for(const j of dynasties())factions[j.id]={strategy:clone(j.getFlag(MOD,FLAG)?.[scene.id]??null),data:clone(j.getFlag(MOD,'data')||{})};
  await scene.setFlag(MOD,UNDO,{turn:(Number(map.turn)||0)+1,at:new Date().toLocaleString('ru-RU'),map:clone(map),factions});
}
export const turnUndoOf=scene=>scene?.getFlag?.(MOD,UNDO)||null;
/** Отменить последний ход карты: вернуть карту и фракции к снимку перед «Разрешить ход». */
handlers.undoTurn={gm:true,async run({sceneId}){
  const scene=sceneOf(sceneId),u=turnUndoOf(scene);if(!u?.map)throw new Error('Нечего отменять: снимка последнего хода нет.');
  for(const [jid,f] of Object.entries(u.factions||{})){const j=game.journal.get(jid);if(!j)continue;
    const all=clone(j.getFlag(MOD,FLAG)||{});if(f.strategy==null)delete all[scene.id];else all[scene.id]=f.strategy;
    await j.unsetFlag?.(MOD,FLAG);await j.setFlag(MOD,FLAG,all);await j.setFlag(MOD,'data',f.data);}
  await scene.unsetFlag?.(MOD,FLAG);await saveMap(scene,u.map);await scene.setFlag(MOD,UNDO,null);
  await report('Ход отменён',[`Карта и фракции возвращены к состоянию перед ходом ${u.turn} (${u.at}).`],game.users.filter(x=>x.isGM).map(x=>x.id));
}};
// ---------- Экклезиархия: храмы, чудеса, покаяние; Инквизиция: посвящение побед ----------
/** Число храмов фракции на карте сцены. */
export const templesOf=(map,jid)=>(map?.regions||[]).filter(r=>r.owner===jid&&r.building==='temple').length;
handlers.miracle={member:true,async run({sceneId,jid,id,armyId,regionId},user){
  const {scene,map}=needMap(sceneId),m=CH.MIRACLE_BY_ID[id];if(!m)throw new Error('Неизвестное чудо.');
  const j=game.journal.get(jid),data=clone(factionData(j));
  let a=null,f=null,city=null;
  if(m.target==='armyOrCity'&&regionId){city=map.regions.find(r=>r.id===regionId);if(!city||city.owner!==jid)throw new Error('Город — только свой регион.');}
  else if(m.target==='army'||m.target==='armyOrCity'){({f,a}=findArmy(jid,sceneId,armyId));if(!armySize(a))throw new Error('В армии нет отрядов.');}
  if(id==='banish'&&!(a.omen&&a.omen.until>=map.turn&&!a.omen.good))throw new Error('На армии нет отрицательного знамения.');
  CH.spendFaith(data,id);const lines=[`${m.name} (−${m.cost} веры, осталось ${CH.faithOf(data)}).`];
  if(a){a.church={...(a.church||{})};
    if(id==='bless'){a.church.bless=true;lines.push(`«${a.name}»: +10% морали в следующей битве.`);}
    if(id==='banish'){delete a.omen;lines.push(`С «${a.name}» снято знамение.`);}
    if(id==='martyrs'){heal(a,0.20);lines.push(`«${a.name}» восстанавливает 20% хитов.`);}
    if(id==='militia'){a.church.militia=(Number(a.church.militia)||0)+2;lines.push(`К «${a.name}» в следующей битве присоединятся 2 отряда фратерис милиции.`);}
    if(id==='fury'){a.church.fury=true;lines.push(`«${a.name}»: +1d3 урона по Хаосу на каждую атаку до первой победы над Хаосом.`);}
    if(id==='crusade'){a.church.crusade=true;lines.push(`«${a.name}»: 10 отрядов фанатиков в следующем бою.`);}
    await saveForce(jid,scene.id,{armies:f.armies});}
  if(city){city.church={...(city.church||{}),crusade:true};lines.push(`Город «${city.name}»: 10 отрядов фанатиков встанут на защиту столицы в следующем бою за неё.`);await saveMap(scene,map);}
  if(id==='act'){data.church.rerolls=(Number(data.church.rerolls)||0)+1;lines.push('Следующий проваленный тест героя на карте будет переброшен автоматически.');}
  if(id==='relic'){data.church.relic={sceneId:scene.id,until:cycleEnd(map,jid)};lines.push(`До конца цикла (ход ${data.church.relic.until}): +10% к итоговому урону каждой атаки.`);}
  if(id==='miracle')lines.push('Ведущий решает: особенность «Священное» оружию или броне, либо «Проявление Императора» (раз за игру).');
  await saveFaction(jid,data);
  await report(`${jidName(jid)}: чудо`,lines,[...new Set([...whisperTo(jid),...game.users.filter(u=>u.isGM).map(u=>u.id)])]);
  return {lines};
}};
handlers.spyRecall={member:true,async run({sceneId,jid,heroId}){const {f,h}=findHero(jid,sceneId,heroId);delete h.spy;await saveForce(jid,sceneId,{heroes:f.heroes});await refreshIntel(sceneId);}};
/** Засада обычного командира (своё правило): любая армия в укрывающей местности, стоит на месте.
 *  Слабее геройской: замечается вставшей вплотную чужой армией и не даёт «бьют первыми» — только скрытую расстановку в бою. */
handlers.ambushOn={member:true,async run({sceneId,jid,armyId}){const {map}=needMap(sceneId),{f,a}=findArmy(jid,sceneId,armyId);
  if(a.ambush)throw new Error('Армия уже в засаде.');if(a.engaged)throw new Error('Армия в бою.');
  a.ambush='army';a.order={type:'hold',path:[]};await saveForce(jid,sceneId,{armies:f.armies});await refreshIntel(sceneId);}};
handlers.ambushOff={member:true,async run({sceneId,jid,armyId}){const {f,a}=findArmy(jid,sceneId,armyId);delete a.ambush;await saveForce(jid,sceneId,{armies:f.armies});await refreshIntel(sceneId);}};
handlers.penance={member:true,async run({sceneId,jid,armyId,regionId,on=true}){
  const {scene,map}=needMap(sceneId);
  if(regionId){const r=map.regions.find(x=>x.id===regionId);if(!r||r.owner!==jid)throw new Error('Регион не ваш.');if(!r.garrison)throw new Error('В регионе нет гарнизона.');r.penance=!!on;await saveMap(scene,map);return;}
  const {f,a}=findArmy(jid,sceneId,armyId);a.penance=!!on;await saveForce(jid,scene.id,{armies:f.armies});
}};
/** Посвятить победу над Хаосом: Экклезиархии (+2 веры) или Инквизиции (подозрение −1). */
handlers.dedicate={member:true,async run({sceneId,jid,to}){
  const {map}=needMap(sceneId),j=game.journal.get(jid),data=clone(factionData(j));
  const n=Number(data.church?.victories)||0;if(n<=0)throw new Error('Нет непосвящённых побед над Хаосом.');
  const line=CH.dedicateVictory(data,to==='ecclesiarchy'?'ecclesiarchy':'inquisition',{temples:templesOf(map,jid)});
  data.church={...(data.church||{}),victories:n-1};await saveFaction(jid,data);
  await report(`${jidName(jid)}: победа посвящена`,[line],[...new Set([...whisperTo(jid),...game.users.filter(u=>u.isGM).map(u=>u.id)])]);
}};
/** Конец хода: мораль на карте, покаяние, «Святой мир», вера за цикл. Мутирует forces, map и данные фракций; возвращает строки по фракциям. */
async function churchTurn(map,forces,fdata,engagedIds,cycleLen){
  const by={},say=(jid,l)=>(by[jid]??=[]).push(l),changed=new Set(),cd={},D=jid=>cd[jid]??=clone(fdata[jid]||{});
  for(const f of forces){const d=D(f.jid);
    for(const a of f.armies){if(!armySize(a))continue;const r=regionOfHex(map,a.hex);
      if(a.penance&&!engagedIds.has(a.id)){for(const u of a.units)if(u.status!=='destroyed'&&u.hp>0)u.hp=Math.max(1,u.hp-Math.ceil((Number(u.maxHp)||1)*0.10));
        MM.armyMoraleShift(a,0.05);const cyc=Math.floor(map.turn/(cycleLen[f.jid]||10));
        if(a.penanceCycle!==cyc){a.penanceCycle=cyc;const gain=a.units.filter(u=>u.status!=='destroyed'&&u.hp>0).length>=6?2:1,b=CH.faithOf(d);
          CH.addFaith(d,gain,{temples:templesOf(map,f.jid),deed:true});changed.add(f.jid);say(f.jid,`«${a.name}» в покаянии: −10% хитов, +5% морали; вера ${b} → ${CH.faithOf(d)}.`);}
        else say(f.jid,`«${a.name}» в покаянии: −10% хитов, +5% морали.`);}
      else if(r?.owner===f.jid&&!engagedIds.has(a.id))MM.armyMoraleShift(a,0.05);
      // «Святой мир»: чужие Хаос и орки на землях с храмом династии с Экклезиархией +3.
      if(r?.building==='temple'&&r.owner&&r.owner!==f.jid&&CH.holyPeace(D(r.owner))&&['chaos','orks'].includes(d.factionType)){bleed(a,0.10);say(f.jid,`«${a.name}» в «${r.name}» под «Святым миром»: −10% хитов.`);say(r.owner,`«Святой мир» в «${r.name}»: чужая армия теряет 10% хитов.`);}}}
  // Гарнизоны: мораль +5% за ход; покаяние гарнизона — ещё −10% хитов, +5% морали, +1 веры (не больше +3 за цикл на фракцию).
  for(const r of map.regions){if(!r.garrison)continue;const live=GA.garrisonAlive(r);for(const u of live)MM.shiftMorale(u,0.05);
    if(r.penance&&r.owner&&game.journal.get(r.owner)){for(const u of live){u.hp=Math.max(1,u.hp-Math.ceil((Number(u.maxHp)||1)*0.10));MM.shiftMorale(u,0.05);}
      const d=D(r.owner),cyc=Math.floor(map.turn/(cycleLen[r.owner]||10));d.church??={};if(d.church.garCycle!==cyc){d.church.garCycle=cyc;d.church.garFaith=0;}
      if((Number(d.church.garFaith)||0)<3){const b=CH.faithOf(d);CH.addFaith(d,1,{temples:templesOf(map,r.owner),deed:true});if(CH.faithOf(d)>b)d.church.garFaith=(Number(d.church.garFaith)||0)+1;changed.add(r.owner);say(r.owner,`Гарнизон «${r.name}» в покаянии: вера ${b} → ${CH.faithOf(d)}.`);}}}
  // Цикл: +1 веры за храм.
  for(const f of forces){const len=cycleLen[f.jid]||10;if(map.turn%len!==0)continue;const d=D(f.jid),t=templesOf(map,f.jid);
    if(t){const b=CH.faithOf(d),g=CH.cycleFaith(d,t);if(g){changed.add(f.jid);say(f.jid,`Храмы (${t}): вера ${b} → ${CH.faithOf(d)}.`);}}}
  for(const jid of changed)await saveFaction(jid,cd[jid]);
  return by;
}
// ---------- порядок и скверна регионов, мятежи ----------
async function rebelFaction(){
  let j=dynasties().find(x=>factionData(x)?.rebels);if(j||!globalThis.JournalEntry?.create)return j||null;
  const {freshDynasty}=await import('../factions/scripts/model.mjs'),FD=await import('../core/folders.mjs');
  const data={...freshDynasty('Мятежники','rogue-trader'),rebels:true,inquisition:{enabled:false}};
  return JournalEntry.create({name:'Мятежники',folder:await FD.folderId('JournalEntry',FD.PATHS.factionJournals()),ownership:{default:0},flags:{[MOD]:{kind:'dynasty',data}}});
}
/**
 * Каждый ход: скверна регионов ↔ уровень скверны Хаоса; по циклу — порядок по скверне и вере, мятеж при −100%.
 * Мятеж: армия мятежников у города; если её не разбить за цикл — она забирает 10 случайных отрядов гарнизона и штурмует город.
 * Гарнизон отбился (мятежники разбиты) — переманенные отряды возвращаются с 1 хитом и 1 морали, порядок −40%.
 */
async function regionTurn(scene,map,forces,cycleLen){
  const by={},gm=[],say=(jid,l)=>{if(jid)(by[jid]??=[]).push(l);};
  // Цикл: порядок и скверна по регионам (у ничейных — цикл карты).
  const lenOf=jid=>Number(cycleLen[jid])||Math.max(1,Number(map.cycle?.length)||10);
  const due=map.regions.filter(r=>map.turn%lenOf(r.owner)===0);
  if(due.length){const {lines,rebels}=RO.cycleRegions(map,due,jid=>CH.faithOf(factionData(game.journal.get(jid))||{}));
    for(const l of lines){const r=due.find(x=>l.startsWith(`«${x.name}»`));say(r?.owner,l);}
    for(const r of rebels){const rj=await rebelFaction();if(!rj)continue;
      const near=neighbors(map.grid,r.capital).find(h=>enterCost(map,h,'foot')!=null)??r.capital;
      const t=G.templateById('aux-pdf'),{auxUnitFromTemplate}=await import('../battle/scripts/roster.mjs');
      const units=t?Array.from({length:4},()=>({...auxUnitFromTemplate(t,'rt1'),id:foundry.utils.randomID(),name:'Мятежники',img:t.img||'',status:'active',noAttrition:true})):[];
      const rf=forceOf(rj.id,scene.id),a=army({name:`Мятеж в «${r.name}»`,hex:near,units});rf.armies.push(a);await saveForce(rj.id,scene.id,{armies:rf.armies});
      map.participants=[...new Set([...(map.participants||[]),rj.id])];
      r.rebellion={jid:rj.id,armyId:a.id,owner:r.owner,deadline:map.turn+lenOf(r.owner),lured:[]};
      say(r.owner,`Порядок «${r.name}» упал до −100%: у города мятежники (${units.length} отр.). Разбейте их до хода ${r.rebellion.deadline}, иначе они переманят 10 отрядов гарнизона и пойдут на штурм.`);
      gm.push(`Мятеж в «${r.name}» (${jidName(r.owner)}).`);}}
  // Скверна ↔ Хаос.
  const dt=RO.taintSync(map);
  if(dt)for(const j of dynasties().filter(x=>factionData(x)?.factionType==='chaos')){const d=clone(factionData(j)),b=Number(d.chaosMechanics?.taintLevel)||0;
    d.chaosMechanics={...(d.chaosMechanics||{}),taintLevel:Math.max(0,b+dt)};await saveFaction(j.id,d);say(j.id,`Скверна регионов ${dt>0?'+':''}${dt}: уровень скверны ${b} → ${d.chaosMechanics.taintLevel}.`);}
  // Текущие мятежи.
  for(const r of map.regions){const rb=r.rebellion;if(!rb)continue;const rf=forceOf(rb.jid,scene.id),a=rf.armies.find(x=>x.id===rb.armyId);
    const alive=!!a&&armySize(a)>0;
    if(r.owner!==rb.owner){delete r.rebellion;say(rb.owner,`«${r.name}» потерян — мятеж победил.`);continue;}
    if(!alive){r.garrison??={units:[]};r.garrison.units??=[];for(const u of rb.lured||[]){const x={...u,hp:1,status:'active'};x.moralePenalty=0;x.moralePenalty=Math.max(0,MM.unitMorale(x).cur-1);r.garrison.units.push(x);}
      if(rb.lured?.length){RO.addOrder(r,RO.REBEL_RETURN_ORDER-RO.orderOf(r));say(r.owner,`Мятеж у «${r.name}» подавлен: ${rb.lured.length} отр. вернулись в гарнизон с 1 хитом, порядок ${RO.orderOf(r)}%.`);}
      else{RO.addOrder(r,RO.REBEL_RETURN_ORDER-RO.orderOf(r));say(r.owner,`Мятеж у «${r.name}» подавлен; порядок ${RO.orderOf(r)}%.`);}
      delete r.rebellion;continue;}
    if(map.turn>=rb.deadline&&!rb.stormed){const gar=GA.garrisonAlive(r),take=[...gar].sort(()=>Math.random()-0.5).slice(0,10);
      r.garrison.units=(r.garrison.units||[]).filter(u=>!take.includes(u));rb.lured=take.map(u=>({...u}));rb.stormed=true;
      a.units.push(...take.map(u=>({...u,id:foundry.utils.randomID()})));a.order={type:'move',path:[r.capital]};await saveForce(rb.jid,scene.id,{armies:rf.armies});
      say(r.owner,`Мятежники переманили ${take.length} отр. гарнизона «${r.name}» и идут на штурм.`);gm.push(`Мятежники штурмуют «${r.name}».`);}}
  return {by,gm};
}
handlers.resolveTurn={gm:true,async run({sceneId}){
  const {scene,map}=needMap(sceneId);
  await saveTurnSnapshot(scene,map);
  const ids=participants(map,scene.id),forces=ids.map(jid=>({jid,armies:forceOf(jid,scene.id).armies}));
  const names=Object.fromEntries(ids.map(id=>[id,jidName(id)]));
  const all=Object.fromEntries(ids.map(jid=>[jid,forceOf(jid,scene.id)]));
  for(const f of forces)for(const a of f.armies)a.mods=armyMods(a,all[f.jid].heroes,map.turn+1,factionArmyMods(f.jid));
  const broken=new Set(ids.filter(jid=>chainOf(map,jid).broken));
  const {cycleLengthFor}=await import('./relation-effects.mjs');
  const cycleLen=Object.fromEntries(ids.map(jid=>[jid,cycleLengthFor(factionData(game.journal.get(jid))||{},Math.max(1,Number(map.cycle?.length)||10))]));
  const fdata=Object.fromEntries(ids.map(jid=>[jid,factionData(game.journal.get(jid))||{}]));
  // Небоевые потери от регионов и отношений; восстановление 5% на своих землях.
  const attrition=(jid,a)=>{const r=regionOfHex(map,a.hex),out=[];
    if(regionHas(r,'guaranteedLoss'))out.push({share:0.10,why:`«${r.name}»: гарантированные потери`});
    const sv=RE.savageAttrition(fdata[jid],{owner:r?.owner||'',jid,surveyed:(r?.surveyed||[]).includes(jid)});
    if(sv)out.push({share:sv,current:true,why:sv>=0.1?'дикари на ничейной земле':'дикари в неизученном регионе'});
    return out;};
  // Восстановление: 5% на своих землях; техника — по отношениям с Механикусом; Техножрец в армии — техника 10% и на чужой земле.
  const logiOf=jid=>['orks','chaos'].includes(fdata[jid]?.factionType);
  const regenShare=(jid,a,{lost,engaged})=>{if(engaged)return 0;const r=regionOfHex(map,a.hex),own=!!r&&r.owner===jid;
    if(logiOf(jid)&&!own&&(Number(a.logistics)||0)>0&&!lost)return 0.05; // логистика в плюсе — лечится и вне своих земель
    if(lost&&RE.savageNoRegen(fdata[jid]))return 0;const field=!!a.mods?.fieldRepair;if(!own&&!field)return 0;
    const com=own?connection(fdata[jid]||{},'commoners')/100:0,base=Math.max(0,0.05+com);
    const veh=MC.isVehicle,vehShare=Math.max(own?Math.max(0,mechVehicleRegen(fdata[jid]||{},0.05)+com):0,field?0.10:0);
    return u=>veh(u)?vehShare:own?base:0;};
  const income=Object.fromEntries(ids.map(jid=>[jid,factionIncome(map,jid,fdata[jid]?.factionType,dynastyIncome(jid))]));
  const rep=runTurn(map,forces,{names,broken,cycleLen,attrition,regenShare,logistics:logiOf,income});
  // Гарнизоны: пассивное восстановление 5% за ход.
  for(const r of map.regions)if(r.garrison)GA.healGarrison(r,0.05);
  const churchLines=await churchTurn(map,forces,fdata,new Set((rep.battles||[]).flatMap(b=>b.sides.flatMap(s=>s.armies))),cycleLen);
  // Знамения Безумцев: истекают в конце цикла; в начале нового цикла каждая армия бросает шанс.
  for(const f of forces){const len=Number(cycleLen[f.jid])||Math.max(1,Number(map.cycle?.length)||10);
    for(const a of f.armies)if(a.omen&&a.omen.until<map.turn)delete a.omen;
    if(map.turn%len!==0)continue;
    const d=fdata[f.jid],level=RE.madmenLevel(d),chance=RE.omenChance(d);if(!level)continue;
    for(const a of f.armies){if(!armySize(a))continue;delete a.omen;const res=OM.rollOmen(level,chance);
      if(!res.hit)continue;a.omen=OM.omenRecord(res,{turn:map.turn,until:map.turn+len-1});
      if(OM.OMEN_EFFECTS[res.id]?.map?.mp)a.effects=[...(a.effects||[]),{kind:'mp',value:OM.OMEN_EFFECTS[res.id].map.mp,until:map.turn+1}];
      (rep.omens??=[]).push({jid:f.jid,id:a.id,text:OM.omenLine(a.omen),chance,roll:res.chanceRoll});}}
  const extraLines=await afterTurn(scene,map,forces,all,rep,names);
  for(const jid of ids){const l=[...await syncMissionary(map,jid,{armies:forces.find(f=>f.jid===jid).armies,heroes:all[jid].heroes}),...holyFor(map,jid,all[jid].heroes)];if(l.length)(extraLines.by[jid]??=[]).push(...l);}
  // Орбита: флоты в системе планеты, ходы на соседние секторы, встречи и захват.
  syncFleets(map,orbitFleetList(map,ids));
  const orb=resolveOrbit(map),regionNm=id=>map.regions.find(r=>r.id===id)?.name||'сектор',fleetNm=id=>orbitOf(map).fleets[id]?.name||'флот';
  for(const b of orb.battles){const l=`Бой на орбите над «${regionNm(b.region)}»: ${b.sides.map(x=>`${names[x.jid]} (${x.fleets.map(fleetNm).join(', ')})`).join(' против ')}.`;extraLines.gm.push(l);for(const x of b.sides)(extraLines.by[x.jid]??=[]).push(l);}
  for(const c of orb.captured){const l=`${names[c.jid]} заняли сектор орбиты над «${regionNm(c.region)}»${c.from?` у ${names[c.from]||'противника'}`:''}.`;extraLines.gm.push(l);(extraLines.by[c.jid]??=[]).push(l);if(c.from&&c.from!==c.jid)(extraLines.by[c.from]??=[]).push(l);}
  for(const r of orb.retreats){const l=`${fleetNm(r.id)} отступил без боя в сектор «${regionNm(r.to)}».`;extraLines.gm.push(`${names[r.jid]}: ${l}`);(extraLines.by[r.jid]??=[]).push(l);}
  for(const [jid,l] of Object.entries(churchLines))(extraLines.by[jid]??=[]).push(...l);
  {const rl=await regionTurn(scene,map,forces,cycleLen);for(const [jid,l] of Object.entries(rl.by))(extraLines.by[jid]??=[]).push(...l);extraLines.gm.push(...rl.gm);}
  for(const jid of broken){const c=chainOf(map,jid);(extraLines.by[jid]??=[]).push(`${CHAIN_CUT(c)} Доход за цикл — только со своих регионов.`);}
  // Артефакт: носитель потерян — падает; лежащий подбирает армия.
  const art=syncArtifact(map,ids.map(jid=>({jid,armies:forces.find(f=>f.jid===jid).armies,heroes:all[jid].heroes})));
  if(art?.picked)extraLines.public=`${names[art.picked.jid]} подобрали артефакт.`;
  if(art?.dropped!=null)extraLines.public=`Носитель артефакта пал — артефакт лежит на земле.`;
  // Конвои жертв Хаоса: движение, освобождение, ритуал в ход поставки.
  {const CV=await import('./convoy.mjs'),mv=CV.moveConvoys(map,forces),say=(jid,l)=>(extraLines.by[jid]??=[]).push(l);
   for(const {convoy:c,by} of mv.freed){say(c.jid,`Колонну пленных (${c.value} жертв) освободили ${names[by]||'враги'}.`);say(by,`Армия освободила колонну пленных Хаоса.`);}
   for(const c of mv.arrived)say(c.jid,`Колонна пленных (${c.value} жертв) дошла до «${map.regions.find(r=>r.id===c.regionId)?.name||'храма'}» и ждёт ритуала.`);
   const gain={};for(const c of mv.instant){gain[c.jid]=(gain[c.jid]||0)+c.value;say(c.jid,`Храмов не осталось: колонна пленных сразу принесена в жертву (+${c.value}).`);}
   for(const jid of ids){const d=factionData(game.journal.get(jid))||{};if(d.factionType!=='chaos')continue;
     const len=RE.cycleLengthFor(d,Math.max(1,Number(map.cycle?.length)||10));if(map.turn%len!==0)continue;
     const r=CV.ritual(map,jid);if(r.value){gain[jid]=(gain[jid]||0)+r.value;say(jid,`Ритуал: ${r.count} колонн(ы) пленных принесены в жертву — +${r.value} жертв.`);}}
   for(const [jid,v] of Object.entries(gain)){const j=game.journal.get(jid),d=clone(factionData(j));d.resources={...(d.resources||{}),sacrifices:(Number(d.resources?.sacrifices)||0)+v};await saveFaction(jid,d);}}
  for(const f of forces){for(const a of f.armies){delete a.mods;a.effects=(a.effects||[]).filter(e=>e.until>=map.turn);}
    await saveForce(f.jid,scene.id,{armies:f.armies,ready:false,heroes:all[f.jid].heroes,signal:all[f.jid].signal,pendingSignal:all[f.jid].pendingSignal||[],keys:all[f.jid].keys,scouted:all[f.jid].scouted.filter(x=>x.until>=map.turn),ops:all[f.jid].ops||{},revealed:(all[f.jid].revealed||[]).filter(x=>x.until>=map.turn)});}
  {const {supplyPercent,applySupply}=await import('../factions/scripts/relations.mjs');
   const allData=(game.journal?.contents||[]).filter(j=>j.getFlag(MOD,'kind')==='dynasty');
   for(const inc of rep.income){const j=game.journal.get(inc.jid),own=factionData(j),others=allData.filter(x=>x.id!==inc.jid).map(x=>x.getFlag(MOD,'data')||{});
     const {pct,lines}=supplyPercent(own,others);if(pct){inc.base=inc.amount;inc.amount=applySupply(inc.amount,pct);inc.pct=pct;inc.pctLines=lines;}}}
  for(const inc of rep.income){const j=game.journal.get(inc.jid),data=clone(factionData(j));
    data.resources={...(data.resources||{}),supplyPoints:Math.round(((Number(data.resources?.supplyPoints)||0)+inc.amount)*100)/100};await j.setFlag(MOD,'data',data);}
  // Сбор ВАААГХ: раз в 10 ходов орки получают Бойз — 10% от всех живых и погибших отрядов (отряд = 50 орков).
  {const OA=await import('../factions/scripts/ork-army.mjs');
   for(const j of (game.journal?.contents||[]).filter(x=>x.getFlag(MOD,'kind')==='dynasty'&&(x.getFlag(MOD,'data')||{}).factionType==='orks')){
     const data=clone(factionData(j)),alive=[...G.deployedUnits(j),...G.barracksOf(data).reserve].map(u=>u.id);
     const {muster,boyz}=OA.orkMuster(data.orkMuster,alive,map.turn);data.orkMuster=muster;
     if(boyz){G.grantUnits(data,OA.ORK_STARTER,boyz,{reason:'Сбор ВАААГХ'});await report(`${j.name}: сбор ВАААГХ`,[`В резерв пришли Бойз ×${boyz}.`],whisperTo(j.id));}
     await j.setFlag(MOD,'data',data);}}
  // Победа над всеми — только сигнал ведущему: объявляет он.
  {const alive=ids.filter(jid=>forceOf(jid,scene.id).armies.some(a=>armySize(a))||map.regions.some(r=>r.owner===jid)),fin=finaleOf(map);
   const last=alive.length===1&&ids.length>1?alive[0]:'';
   if(last&&fin.lastStanding!==last){fin.lastStanding=last;await ChatMessage.create({content:`<div class="kor-strat-chat"><h3>Осталась одна фракция</h3><p>На карте не осталось армий и регионов ни у кого, кроме «${esc(jidName(last))}». Победу над всеми объявляет ведущий.</p></div>`,whisper:game.users.filter(u=>u.isGM).map(u=>u.id)});}
   else if(!last&&fin.lastStanding)delete fin.lastStanding;}
  await saveMap(scene,map);
  await refreshIntel(scene.id);
  // Отчёты: ведущему — всё, фракциям — только своё.
  const armyName=(jid,id)=>forces.find(f=>f.jid===jid)?.armies.find(a=>a.id===id)?.name||'армия';
  const regionName=id=>map.regions.find(r=>r.id===id)?.name||'регион';
  const lines=jid=>[
    ...rep.battles.filter(b=>!jid||b.sides.some(s=>s.jid===jid)).map(b=>`Битва в «${regionName(b.region)}»: ${b.sides.map(s=>`${names[s.jid]} (${s.armies.map(id=>armyName(s.jid,id)).join(', ')})`).join(' против ')}.`),
    ...rep.captures.filter(c=>!jid||c.to===jid||c.from===jid).map(c=>`${names[c.to]} заняли «${regionName(c.region)}»${c.from?` у ${names[c.from]||'прежнего владельца'}`:''}.`),
    ...rep.attrition.filter(x=>!jid||x.jid===jid).map(x=>`${!jid?names[x.jid]+': ':''}«${armyName(x.jid,x.id)}» ${x.why||'вне снабжения'}: −${Math.round(100*(x.share??0.1))}% ${x.current?'текущих хитов':'хитов'}.`),
    ...(rep.regen||[]).filter(x=>!jid||x.jid===jid).map(x=>`${!jid?names[x.jid]+': ':''}«${armyName(x.jid,x.id)}» на своей земле восстановила ${x.hp} хит.`),
    ...(rep.omens||[]).filter(x=>!jid||x.jid===jid).map(x=>`${!jid?names[x.jid]+': ':''}знамение над «${armyName(x.jid,x.id)}» (d100 ${x.roll} ≤ ${x.chance}%) — ${x.text}`),
    ...rep.income.filter(x=>!jid||x.jid===jid).map(x=>`${!jid?names[x.jid]+': ':''}пополнение цикла +${x.amount} снабжения${x.pct?` (база ${x.base}, отношения ${x.pct>0?'+':''}${x.pct}%: ${x.pctLines.join('; ')})`:''}.`)];
  const gmLines=[...lines(null),...extraLines.gm];
  await report(`Ход ${map.turn}: итоги (ведущему)`,gmLines.length?gmLines:['Без встреч и захватов.'],game.users.filter(u=>u.isGM).map(u=>u.id));
  // Отчёт фракции — только её игрокам; без игроков не отправляется (пустой whisper ушёл бы в общий чат).
  for(const jid of ids){const l=[...lines(jid),...(extraLines.by[jid]||[])],to=whisperTo(jid).filter(id=>!game.users.get(id)?.isGM);if(l.length&&to.length)await report(`Ход ${map.turn}: ${names[jid]}`,l,to);}
  if(extraLines.public)await ChatMessage.create({content:`<div class="kor-strat-chat"><h3>Артефакт</h3><p>${esc(extraLines.public)}</p></div>`});
  if(extraLines.event)await ChatMessage.create({content:`<div class="kor-strat-chat"><h3>Событие планеты: ${esc(extraLines.event.label)}</h3><p>${esc(extraLines.event.text)}</p></div>`});
  return rep;
}};
/** Победа над Хаосом: снять «Священную ярость» с армий победителя; при армии от 6 отрядов — победу можно посвятить. Возвращает строки. */
/**
 * После боя (до записи потерь): «Эвакуация раненых» — у армии с элитным командиром с этим пассивом половина уничтоженных отрядов
 * уходит в резерв фракции ранеными (25% хитов, на отдыхе); победителю — отметка для «Допроса пленных». Возвращает строки.
 */
export async function battleAftermath(scene,map,b,forces,winner){
  const lines=[];
  for(const s of b.sides){const f=forces.find(x=>x.jid===s.jid);if(!f)continue;const heroes=forceOf(s.jid,scene.id).heroes;
    for(const a of f.armies.filter(x=>s.armies.includes(x.id))){const m=armyMods(a,heroes,map.turn,factionArmyMods(s.jid));if(!m.evacuate)continue;
      const dead=a.units.filter(u=>u.status==='destroyed'||!(Number(u.hp)>0));const save=dead.slice(0,Math.floor(dead.length/2));if(!save.length)continue;
      const j=game.journal.get(s.jid),d=clone(factionData(j));G.returnToReserve(d,save.map(u=>({...u,status:'active',hp:Math.max(1,Math.ceil((Number(u.maxHp)||1)*0.25))})),{rest:true});await saveFaction(s.jid,d);
      a.units=a.units.filter(u=>!save.includes(u));lines.push(`${jidName(s.jid)}: эвакуация раненых — ${save.length} отр. из «${a.name}» ушли в резерв.`);}}
  if(winner){const wf=forceOf(winner,scene.id);await saveForce(winner,scene.id,{ops:{...(wf.ops||{}),victoryTurn:map.turn}});}
  return lines;
}
/** Трофеи орков и Хаоса за уничтоженные вражеские отряды: начисляет в ресурсы, возвращает строки отчёта. */
export async function awardSpoils(map,b,forces,before,winner){
  const SP=await import('./spoils.mjs'),type=jid=>factionData(game.journal.get(jid))?.factionType;
  const got=SP.battleSpoils(map,b,forces,before,{winner,who:j=>['orks','chaos'].includes(type(j)),tpl:G.templateById,mult:j=>type(j)==='chaos'?SP.CHAOS_TUNE.spoils:1}),lines=[];
  for(const [jid,r] of Object.entries(got)){if(!r.blood&&!r.metal)continue;const j=game.journal.get(jid),d=clone(factionData(j)),orks=type(jid)==='orks';
    const bk=orks?'teeth':'sacrifices',mk=orks?'orkMetal':'chaosMetal',res={...(d.resources||{})};
    res[bk]=(Number(res[bk])||0)+r.blood;res[mk]=(Number(res[mk])||0)+r.metal;d.resources=res;await saveFaction(jid,d);
    lines.push(`${jidName(jid)}: трофеи за ${r.count} уничт. отр. — +${r.blood} ${orks?'зубов':'жертв'}${r.metal?`, +${r.metal} металла`:''}${winner&&winner!==jid?' (половина: поражение)':''}.`);}
  // Орки-победители: металлолом от живых штурмбоев, тровещиков и меков.
  if(winner&&type(winner)==='orks'){const units=forces.find(f=>f.jid===winner)?.armies.filter(a=>b.sides.some(s=>s.jid===winner&&s.armies.includes(a.id))).flatMap(a=>a.units||[])||[],add=SP.orkScrap(units);
    if(add){const j=game.journal.get(winner),d=clone(factionData(j));d.resources={...(d.resources||{}),orkMetal:(Number(d.resources?.orkMetal)||0)+add};await saveFaction(winner,d);
      lines.push(`${jidName(winner)}: штурмбои растащили металлолом — +${add} металла.`);}}
  // Хаос-победитель: пленные из уничтоженной вражеской пехоты идут колонной к храму.
  if(winner&&type(winner)==='chaos'){const CV=await import('./convoy.mjs'),UV=await import('../battle/scripts/unit-value.mjs'),lost=SP.lostUnits(map,b,forces,before),prices=[];
    for(const [jid,list] of Object.entries(lost)){if(jid===winner)continue;const d=factionData(game.journal.get(jid))||{};
      for(const u of list){const t=G.templateById(u.templateId);if(t&&!UV.isVehicleTpl(t))prices.push(G.unitPriceOf(d,u));}}
    const r=CV.startConvoy(map,{jid:winner,hex:b.hex,value:CV.captiveValue(prices),from:b.id});
    if(r.convoy)lines.push(`${jidName(winner)}: пленные (${r.convoy.value} жертв) идут колонной к «${map.regions.find(x=>x.id===r.convoy.regionId)?.name||'храму'}»; ритуал — в ход поставки. Колонну могут освободить.`);
    if(r.instant){const j=game.journal.get(winner),d=clone(factionData(j));d.resources={...(d.resources||{}),sacrifices:(Number(d.resources?.sacrifices)||0)+r.instant};await saveFaction(winner,d);lines.push(`${jidName(winner)}: храмов нет — пленные сразу принесены в жертву (+${r.instant}).`);}}
  // Хаос-победитель возвращает 20% стоимости своих погибших — в той валюте, в которой они призывались.
  if(winner&&type(winner)==='chaos'){const own=SP.lostUnits(map,b,forces,before)[winner]||[];
    if(own.length){const j=game.journal.get(winner),d=clone(factionData(j)),add={};
      for(const u of own){const t=G.templateById(u.templateId);if(!t)continue;const cur=G.currencyOf(d,t);add[cur]=(add[cur]||0)+Math.floor(G.unitPriceOf(d,u)*SP.CHAOS_TUNE.refund);}
      const res={...(d.resources||{})};for(const [k,v] of Object.entries(add))res[k]=(Number(res[k])||0)+v;d.resources=res;await saveFaction(winner,d);
      const txt=Object.entries(add).filter(([,v])=>v).map(([k,v])=>`+${v} ${k==='chaosMetal'?'металла':'жертв'}`).join(', ');
      if(txt)lines.push(`${jidName(winner)}: павшие сородичи вернули ${Math.round(SP.CHAOS_TUNE.refund*100)}% стоимости — ${txt}.`);}}
  return lines;
}
export async function chaosVictory(b,forces,winner){
  if(!winner)return [];const lines=[],foe=b.sides.filter(s=>s.jid!==winner).map(s=>s.jid);
  if(!foe.some(j=>(factionData(game.journal.get(j))?.factionType)==='chaos'))return [];
  const mine=forces.find(f=>f.jid===winner)?.armies.filter(a=>b.sides.some(s=>s.jid===winner&&s.armies.includes(a.id)))||[];
  for(const a of mine)if(a.church?.fury){a.church={...a.church};delete a.church.fury;lines.push(`«${a.name}»: «Священная ярость» исчерпана победой над Хаосом.`);}
  const foeArmies=forces.filter(f=>foe.includes(f.jid)).flatMap(f=>f.armies.filter(a=>b.sides.some(s=>s.jid===f.jid&&s.armies.includes(a.id))));
  const foeUnits=foeArmies.flatMap(a=>a.units||[]),value=foeArmies.reduce((t,a)=>{const d=factionData(game.journal.get(forces.find(f=>f.armies.includes(a)).jid))||{};return t+(a.units||[]).reduce((x,u)=>x+(Number(G.basePriceOf(d,G.templateById(u.templateId)))||0),0);},0);
  if(foeUnits.length>=6&&value>=2000){const j=game.journal.get(winner),d=clone(factionData(j));d.church={...(d.church||{}),victories:(Number(d.church?.victories)||0)+1};await saveFaction(winner,d);
    lines.push(`${jidName(winner)}: победу над Хаосом можно посвятить Экклезиархии (+2 веры) или Инквизиции (подозрение −1) — лист фракции, вкладка «Отношения».`);}
  return lines;
}
handlers.battleResult={gm:true,async run({sceneId,battleId,winner='',losses={}}){
  const {scene,map}=needMap(sceneId),b=map.battles.find(x=>x.id===battleId);if(!b)throw new Error('Битва не найдена.');
  const ids=[...new Set(b.sides.map(s=>s.jid))],forces=ids.map(jid=>({jid,armies:forceOf(jid,scene.id).armies}));
  const fin=finaleOf(map),car=fin.artifact?.carrier,lostArt=winner&&car?.kind==='army'&&car.jid!==winner&&b.sides.some(s=>s.jid===car.jid&&s.armies.includes(car.id));
  const before=(await import('./spoils.mjs')).battleSnapshot(map,b,forces);
  const holy=[...await battleAftermath(scene,map,b,forces,winner),...await chaosVictory(b,forces,winner)];
  const out=applyBattleResult(map,forces,b,{winner,losses});
  holy.push(...await awardSpoils(map,b,forces,before,winner));
  if(lostArt){const to=b.sides.find(s=>s.jid===winner)?.armies.find(id=>forces.find(f=>f.jid===winner)?.armies.some(a=>a.id===id&&armySize(a)));
    if(to){fin.artifact.carrier={jid:winner,kind:'army',id:to};await ChatMessage.create({content:`<div class="kor-strat-chat"><h3>Артефакт</h3><p>${esc(jidName(winner))} отбили артефакт в бою.</p></div>`});}}
  for(const f of forces)await saveForce(f.jid,scene.id,{armies:f.armies});
  map.battles=map.battles.filter(x=>x.status==='pending');
  await saveMap(scene,map);await refreshIntel(scene.id);
  const names=Object.fromEntries(ids.map(id=>[id,jidName(id)]));
  await report('Итог битвы',[winner?`Победа: ${names[winner]}.`:'Ничья.',...holy,...out.retreated.map(r=>`${names[r.jid]}: армия отступила.`),...out.destroyed.map(r=>`${names[r.jid]}: армия окружена и сдалась.`)],[...new Set(ids.flatMap(whisperTo))]);
}};
// ---------- после движения: мины, герои, исследования, пеленгаторы, склеп, события ----------
const cycleIndex=map=>Math.floor(map.turn/Math.max(1,Number(map.cycle?.length)||10));
/** Последний ход текущего цикла снабжения фракции. */
function cycleEnd(map,jid){const len=RE.cycleLengthFor(factionData(game.journal.get(jid))||{},Math.max(1,Number(map.cycle?.length)||10));return (Math.floor(map.turn/len)+1)*len-1;}
async function addSupply(jid,n){if(!n)return;const j=game.journal.get(jid),data=clone(factionData(j));
  data.resources={...(data.resources||{}),supplyPoints:Math.round(((Number(data.resources?.supplyPoints)||0)+n)*100)/100};await j.setFlag(MOD,'data',data);}
function heal(a,share){for(const u of a.units||[]){if(u.status==='destroyed'||!(u.hp>0))continue;u.hp=Math.min(Number(u.maxHp)||u.hp,u.hp+Math.ceil((Number(u.maxHp)||1)*share));}}
/** Итог исследования точки интереса фракцией (армией или героем). */
async function applyExplore(map,jid,force,p,army,lines,sceneId){
  const out=explorePoi(map,p,jid);lines.push(...out.lines);
  if(out.supply)await addSupply(jid,out.supply);
  if(out.clue)force.signal.push(record(out.clue,map.turn,'исследование'));
  if(out.key){force.keys+=1;const st=force.ops.signal||={};if((Number(st.stage)||0)<3){const need=signalStageDos(map)-(Number(st.dos)||0);const r=signalProgress(map,st,Math.max(1,need));
    lines.push('Ключ склепа: этап пеленга пройден сразу.');for(const m of r.measures)await deliverMeasurement(sceneId,map,jid,force,m,'ключ склепа',lines);}}
  if(out.heal&&army)heal(army,out.heal);
}
async function afterTurn(scene,map,forces,all,rep,names){
  const by={},gm=[],say=(jid,l)=>(by[jid]??=[]).push(l);
  const armyOf=id=>{for(const f of forces){const a=f.armies.find(x=>x.id===id);if(a)return {f,a};}return null;};
  // Мины: враг, прошедший через заминированный гекс, теряет хиты; поле расходуется.
  map.mines=map.mines||[];
  for(const [id,path] of Object.entries(rep.paths||{})){const x=armyOf(id);if(!x||!path?.length)continue;
    for(const h of path){const k=map.mines.findIndex(m=>m.hex===h&&m.jid!==x.f.jid);if(k<0)continue;const m=map.mines[k];
      map.mines.splice(k,1);
      if(!m.type){bleed(x.a,0.05*m.strength);say(x.f.jid,`«${x.a.name}» подорвалась на минах: −${5*m.strength}% хитов.`);say(m.jid,`Ваши мины сработали против ${names[x.f.jid]}.`);break;}
      // Мины по типу: каждый отряд нужного типа бросает d100 против сложности (ключевая характеристика подрывника); ниже — 1d5 чистого урона.
      const hit=[],pick=u=>m.type==='tank'?['vehicles','artillery'].includes(branchOf(u)):branchOf(u)==='infantry';
      for(const u of x.a.units){if(u.status==='destroyed'||!(u.hp>0)||!pick(u))continue;const r=(await new Roll('1d100').evaluate()).total;if(r>m.difficulty)continue;
        const dmg=(await new Roll('1d5').evaluate()).total;u.hp=Math.max(0,u.hp-dmg);if(u.hp<=0)u.status='destroyed';hit.push(`${u.name||'отряд'} −${dmg}`);}
      const kind=m.type==='tank'?'противотанковые':'противопехотные';
      say(x.f.jid,`«${x.a.name}» вошла на ${kind} мины (сложность ${m.difficulty}): ${hit.length?hit.join(', '):'никто не пострадал'}.`);say(m.jid,`Ваши ${kind} мины сработали против ${names[x.f.jid]}: задето отрядов ${hit.length}.`);break;}}
  // Герои: следуют за армией или идут своим маршрутом.
  for(const jid of Object.keys(all))for(const h of all[jid].heroes){
    if(h.attached){const x=armyOf(h.attached);if(x&&x.f.jid===jid&&x.a.units.length)h.hex=x.a.hex;else{h.attached='';say(jid,`${h.name}: армия потеряна, герой действует сам.`);}continue;}
    if(isOut(h,map.turn)||h.spy||h.dig||!h.order?.path?.length||h.noMoveTurn===map.turn-1)continue;
    const steps=stepsThisTurn(map,{hex:h.hex,units:[{kind:'infantry',hp:1,maxHp:1}],order:h.order});
    if(steps.length){h.hex=steps.at(-1).hex;h.order={...h.order,path:h.order.path.slice(steps.length)};}
    if(!h.order.path.length)h.order={type:'hold',path:[]};}
  // Шпионы: следуют за целью; каждый ход тест (Обман / Расследование); раскрыт — бежит на соседний гекс, шанс гибели — средний навык армии.
  for(const jid of Object.keys(all))for(const h of all[jid].heroes){if(!h.spy)continue;
    const tf=forces.find(f=>f.jid===h.spy.jid),ta=h.spy.armyId?tf?.armies.find(a=>a.id===h.spy.armyId&&a.units.length):null,tr=h.spy.regionId?map.regions.find(r=>r.id===h.spy.regionId&&r.owner===h.spy.jid):null;
    if(!ta&&!tr){delete h.spy;say(jid,`${h.name}: цель шпионажа исчезла — герой выходит из сети.`);continue;}
    h.hex=ta?ta.hex:tr.capital;
    const t=await heroTarget(h,['deceive','inquiry']),r=(await new Roll('1d100').evaluate()).total;
    if(r<=t.target){say(jid,ta?`${h.name}: «${ta.name}» — ${ta.units.filter(u=>u.hp>0).length} отр., ${MM.armyMorale(ta)}% морали, ${ta.order?.path?.length?`идёт к гексу ${ta.order.path.at(-1)}`:'стоит'}.`:`${h.name}: «${tr.name}» — укрепление ${fortLevelOf(tr)} ур., гарнизон ${GA.garrisonAlive(tr).length} отр., порядок ${RO.orderOf(tr)}%.`);continue;}
    const skill=ta?Math.round(ta.units.reduce((x,u)=>x+(Number(u.quality)||30),0)/Math.max(1,ta.units.length)):40,die=(await new Roll('1d100').evaluate()).total;
    const flee=neighbors(map.grid,h.hex).filter(x=>enterCost(map,x,'foot')!=null);if(flee.length)h.hex=flee[Math.floor(Math.random()*flee.length)];
    delete h.spy;
    if(die<=skill){h.woundedUntil=Math.max(h.woundedUntil,map.turn+2);say(jid,`${h.name} раскрыт (${r}/${t.target}) и схвачен при бегстве (${die}/${skill}): тяжело ранен на 2 хода.`);}
    else say(jid,`${h.name} раскрыт (${r}/${t.target}) и бежал на соседний гекс.`);
    {const victim=tf?.jid||tr?.owner;if(victim)say(victim,`В ваших рядах найден шпион (${names[jid]}).`);}}
  // Раскопки: через 2 хода гекс открывается насовсем; склеп или уникальная находка.
  for(const jid of Object.keys(all))for(const h of all[jid].heroes){if(!h.dig||map.turn<h.dig.ready)continue;const hex=h.dig.hex;delete h.dig;
    const f=all[jid];f.ops={...(f.ops||{}),dug:[...new Set([...(f.ops?.dug||[]),hex])]};
    const sec=secretOf(map);
    if(sec.tomb===hex){if(!(sec.foundBy||[]).includes(jid))map.secret={...sec,foundBy:[...(sec.foundBy||[]),jid]};say(jid,`${h.name}: раскопки в гексе ${hex} — найден СКЛЕП! Вскрыть его решает ведущий.`);gm.push(`${names[jid]} раскопали склеп (гекс ${hex}).`);}
    else if(Math.random()<0.2){say(jid,`${h.name}: раскопки в гексе ${hex} — древнее сооружение (уникальная постройка; что это — решает ведущий).`);gm.push(`${names[jid]}: раскопки в гексе ${hex} нашли уникальную постройку — назначьте её.`);}
    else say(jid,`${h.name}: раскопки в гексе ${hex} закончены — местность открыта насовсем, ничего ценного.`);}
  // Карательные экспедиции: отсчёт; корабль у системы — династия выбирает: перехват или не мешать высадке.
  for(const p of map.punitive||[]){if(p.status!=='pending')continue;const r=map.regions.find(x=>x.id===p.region),P=PUNITIVE[p.by||'astartes'];
    const left=p.arrive-map.turn;if(left>0){say(p.jid,`${P.label}: корабль у «${r?.name||'регион'}» через ${left} ход.`);continue;}
    p.status='orbit';
    say(p.jid,`${P.label}: «${P.ship}» у системы «${r?.name||'цели'}». В карточке региона: «Перехватить» (космический бой) или «Не мешать высадке».`);
    gm.push(`${P.label}: «${P.ship}» у «${r?.name||'цели'}» (${jidName(p.jid)}). Ждём выбора династии; итог перехвата отмечаете вы в карточке региона.`);}
  // Изучение регионов героями: стоит в регионе 4 хода (Дикари ±1); ушёл, задержан или ранен — сброс.
  for(const jid of Object.keys(all))for(const h of all[jid].heroes){if(!h.survey)continue;
    const r=regionOfHex(map,h.hex);
    if(isOut(h,map.turn)||!r||r.id!==h.survey.region){const rn=map.regions.find(x=>x.id===h.survey.region)?.name||'регион';delete h.survey;say(jid,`${h.name}: изучение «${rn}» сорвано — герой ${isWounded(h,map.turn)?'выведен из строя':'покинул регион'}.`);continue;}
    if(map.turn<h.survey.ready)continue;
    delete h.survey;r.surveyed=[...new Set([...(r.surveyed||[]),jid])];
    say(jid,`${h.name}: регион «${r.name}» изучен.${r.resource?` Особый ресурс: ${r.resource}.`:' Особых ресурсов не найдено.'}${r.notes?` Сведения: ${r.notes}`:''}`);gm.push(`${names[jid]} изучили регион «${r.name}».`);}
  // Исследование армиями (приказ «исследовать»: армия стоит на точке интереса весь ход).
  for(const f of forces)for(const a of f.armies){if(a.order?.type!=='explore')continue;a.order={type:'hold',path:[]};
    if(a.engaged){say(f.jid,`«${a.name}» в бою — исследование сорвано.`);continue;}
    const p=(map.pois||[]).find(x=>x.hex===a.hex);if(!p){say(f.jid,`«${a.name}»: здесь нечего исследовать.`);continue;}
    const lines=[];await applyExplore(map,f.jid,all[f.jid],p,a,lines,scene.id);lines.forEach(l=>say(f.jid,`«${a.name}»: ${l}`));gm.push(`${names[f.jid]} исследовали «${p.name}».`);}
  // Обнаружение засад (своё правило): броски d100 чужих армий в пределах 2 гексов; итог — фракциям и ведущему.
  {const AM=await import('./ambush.mjs'),stealth={},perc={},cmd=(jid,id)=>(all[jid]?.heroes||[]).find(x=>x.attached===id&&!isOut(x,map.turn));
    const amb=[];for(const f of forces)for(const a of f.armies)if(a.ambush){amb.push(a);const h=cmd(f.jid,a.id);if(h){const t=await heroTarget(h,['concealment']);stealth[a.id]=t.skill?Number(t.target)||0:0;}}
    if(amb.length)for(const f of forces)for(const b of f.armies){if(!amb.some(a=>distance(map.grid,a.hex,b.hex)<=AM.AMBUSH_SPOT_RANGE))continue;const h=cmd(f.jid,b.id);if(h){const t=await heroStat(h,'per');perc[b.id]=Number(t.target)||0;}}
    const cr=map.finale?.artifact?.carrier,checks=AM.ambushChecks(map,forces,{stealthOf:id=>stealth[id]||0,perceptionOf:id=>perc[id]||0,carreon:jid=>G.dynastySlotFor(game.journal.get(jid))==='rt3',
      artifactArmy:cr?.kind==='army'?cr.id:'',revealed:(jid,id)=>(all[jid]?.revealed||[]).some(x=>x.armyId===id&&x.until>=map.turn)});
    for(const c of checks){const txt=`засада «${c.armyName}» (${names[c.owner]||'враг'}): «${c.by}» ${c.roll} против ${c.chance}% — ${c.seen?'замечена':'не замечена'}`;
      gm.push(`Обнаружение: ${txt}.`);
      if(c.seen){const f=all[c.spotter];f.revealed=[...(f.revealed||[]).filter(x=>x.armyId!==c.armyId),{armyId:c.armyId,until:map.turn}];
        say(c.spotter,`«${c.by}» заметила засаду «${c.armyName}» (${names[c.owner]||'враг'}): ${c.roll} против ${c.chance}%.`);say(c.owner,`Засаду «${c.armyName}» заметили (${c.roll} против ${c.chance}%).`);}}}
  // Пеленгаторы: замер из столицы каждого своего региона с пеленгатором.
  const sec=secretOf(map);
  if(sec.tomb>=0)for(const r of map.regions)if(r.building==='auspex'&&r.owner&&all[r.owner]&&r.capital>=0){
    // Пеленгатор: +1 ступень к пеленгу владельца за ход (этапы — документ «навыки героев»; ступеней на этап — 15, своё правило 0.109.0).
    const f=all[r.owner];f.ops={...(f.ops||{})};const st=f.ops.signal||={};const res=signalProgress(map,st,1),ln=[];
    for(const m of res.measures)await deliverMeasurement(scene.id,map,r.owner,f,m,`пеленгатор «${r.name}»`,ln,all);if(!res.measures.length)ln.push(`Пеленгатор «${r.name}»: ${res.lines.at(-1)||''}`);
    ln.forEach(l=>say(r.owner,l));}
  // Финал: взлом склепа армией (0.113.0, strategy/breach.mjs).
  if(sec.tomb>=0)breachStep(map,forces,{located:jid=>(Number(all[jid]?.ops?.signal?.stage)||0)>=3,makeKit:startGarrisonKit,say,
    sayAll:t=>{for(const jid of Object.keys(all))say(jid,t);},gm:t=>gm.push(t),regionName:regionOfHex(map,sec.tomb)?.name||'регион склепа',names});
  // Отложенные замеры (астропаты −1) и завершение строек.
  for(const [jid,f] of Object.entries(all)){const ready=(f.pendingSignal||[]).filter(p=>p.ready<=map.turn);if(!ready.length)continue;
    f.pendingSignal=(f.pendingSignal||[]).filter(p=>p.ready>map.turn);for(const p of ready){f.signal.push(record(p.m,map.turn,p.source));say(jid,`Астропаты наконец передали: ${p.m.text}`);}}
  for(const d of finishConstruction(map))say(d.jid,d.text);
  // Склеп найден армией, вставшей на его гекс.
  map.clocks={awakening:clockOf(map),...(map.clocks||{})};
  if(sec.tomb>=0)for(const f of forces)for(const a of f.armies){if(a.hex!==sec.tomb||!a.units.length)continue;
    if(!(sec.foundBy||[]).includes(f.jid)){map.secret={...sec,foundBy:[...(sec.foundBy||[]),f.jid]};sec.foundBy=map.secret.foundBy;
      all[f.jid].signal.push(record({kind:'found',hex:sec.tomb,text:'Склеп найден! Источник сигнала — прямо здесь.'},map.turn,a.name));
      say(f.jid,`«${a.name}» нашла склеп!`);gm.push(`${names[f.jid]} нашли склеп.`);map.clocks.awakening+=10;}}
  // Пробуждение: +1 за ход, +3 за битву рядом со склепом.
  map.clocks.awakening+=1;
  if(sec.tomb>=0)for(const b of rep.battles)if(distance(map.grid,b.hex,sec.tomb)<=3)map.clocks.awakening+=3;
  // События планеты.
  map.effects=(map.effects||[]).filter(e=>e.until>=map.turn);
  let event=null;
  if(map.events?.enabled!==false){event=EVENTS[Math.floor(Math.random()*EVENTS.length)];
    const until=map.turn+1,onTerrain=(keys,share)=>{for(const f of forces)for(const a of f.armies)if(keys.includes(map.terrain[a.hex])){bleed(a,share);say(f.jid,`«${a.name}»: ${event.label.toLowerCase()}, −${share*100}% хитов.`);}};
    if(event.id==='dust')map.effects.push({kind:'vision',value:-1,until});
    if(event.id==='clear')map.effects.push({kind:'vision',value:1,until});
    if(event.id==='warp')map.effects.push({kind:'noLanding',until});
    if(event.id==='acid')onTerrain(['p','d'],0.05);
    if(event.id==='fauna')onTerrain(['f'],0.05);
    if(event.id==='mutation')onTerrain(['r'],0.1);
    if(event.id==='stir')map.clocks.awakening+=5;
    if(event.id==='quake'){const hidden=(map.pois||[]).filter(p=>p.discovered.length<Object.keys(all).length);
      const p=hidden[Math.floor(Math.random()*hidden.length)];if(p){p.discovered=[...new Set([...p.discovered,...Object.keys(all)])];event={...event,text:`${event.text} Открыто: «${p.name}».`};}}
    if(event.id==='echo'&&sec.tomb>=0){const caps=map.regions.filter(r=>r.capital>=0);
      for(const jid of Object.keys(all)){const r=caps[Math.floor(Math.random()*caps.length)];if(!r)break;const m=ringMeasure(map,r.capital,{dos:-2});all[jid].signal.push(record(m,map.turn,'эхо сигнала'));say(jid,m.text);}}}
  map.clocks.awakening=Math.min(100,map.clocks.awakening);
  return {by,gm,event};
}

// ---------- ведущий: точки интереса, склеп, часы ----------
handlers.poi={gm:true,async run({sceneId,add,poiId,patch,remove}){
  const {scene,map}=needMap(sceneId);map.pois=(map.pois||[]).map(p=>poi(p));
  if(add){if(map.pois.some(p=>p.hex===add.hex))throw new Error('В этом гексе уже есть точка интереса.');map.pois.push(poi(add));}
  else{const k=map.pois.findIndex(p=>p.id===poiId);if(k<0)throw new Error('Точка не найдена.');
    if(remove)map.pois.splice(k,1);else map.pois[k]=poi({...map.pois[k],...patch,id:poiId});}
  await saveMap(scene,map);
}};
handlers.secret={gm:true,async run({sceneId,tomb,awakening,events,signalDos}){
  const {scene,map}=needMap(sceneId);
  if(signalDos!==undefined)map.signalDos=Math.max(1,Math.min(20,Math.trunc(Number(signalDos)||3)));
  if(tomb!==undefined){if(tomb>=0&&map.terrain[tomb]==='x')throw new Error('Склеп не может быть вне карты.');map.secret={...secretOf(map),tomb:Number(tomb),foundBy:[]};}
  if(awakening!==undefined)map.clocks={...(map.clocks||{}),awakening:Math.max(0,Math.min(100,Number(awakening)||0))};
  if(events!==undefined)map.events={...(map.events||{}),enabled:!!events};
  await saveMap(scene,map);
}};

// ---------- армии: разделение по проектам, значок, исследование ----------
/** Перебросить отряды по проектам: counts — {designId: число}; в другую армию в том же гексе или в новую. */
handlers.splitCounts={member:true,async run({sceneId,jid,armyId,counts={},toArmyId='',name}){
  const {f,a}=findArmy(jid,sceneId,armyId);if(a.engaged)throw new Error('Армия в бою.');
  const take=[];
  for(const [key,n] of Object.entries(counts)){const want=Math.max(0,Math.trunc(Number(n)||0));if(!want)continue;
    const pool=a.units.filter(u=>(u.designId||u.templateId||u.name)===key&&!take.includes(u));
    if(pool.length<want)throw new Error(`В армии только ${pool.length} отрядов «${pool[0]?.name||key}».`);take.push(...pool.slice(0,want));}
  if(!take.length)throw new Error('Укажите, сколько отрядов перебросить.');
  let to=toArmyId?f.armies.find(x=>x.id===toArmyId):null;
  if(toArmyId&&!to)throw new Error('Армия назначения не найдена.');
  if(to&&to.hex!==a.hex)throw new Error('Перебросить можно только в армию в том же гексе.');
  if(to?.engaged)throw new Error('Армия назначения в бою.');
  if(!to){to=army({name:name||`${a.name} (отряд)`,hex:a.hex,img:a.img,color:a.color});f.armies.push(to);}
  a.units=a.units.filter(u=>!take.includes(u));to.units.push(...take);
  f.armies=f.armies.filter(x=>x.units.length||x.id===to.id||x.id===a.id);
  await saveForce(jid,sceneId,{armies:f.armies});
}};
handlers.armyStyle={member:true,async run({sceneId,jid,armyId,img,color,name}){
  const {f,a}=findArmy(jid,sceneId,armyId);
  if(img!==undefined)a.img=String(img||'').slice(0,500);if(color!==undefined)a.color=color===''||color==null?null:Number(color);if(name)a.name=String(name).slice(0,80);
  await saveForce(jid,sceneId,{armies:f.armies});
}};
handlers.explore={member:true,async run({sceneId,jid,armyId}){
  const {map}=needMap(sceneId),{f,a}=findArmy(jid,sceneId,armyId);
  if(!(map.pois||[]).some(p=>p.hex===a.hex&&p.discovered.includes(jid)))throw new Error('В гексе армии нет известной точки интереса.');
  a.order={type:'explore',path:[]};await saveForce(jid,sceneId,{armies:f.armies,ready:false});
}};
handlers.disband={member:true,async run({sceneId,jid,armyId}){
  const {f,a}=findArmy(jid,sceneId,armyId);if(a.units.length)throw new Error('Распустить можно только пустую армию: сначала отправьте отряды в резерв или другую армию.');
  await saveForce(jid,sceneId,{armies:f.armies.filter(x=>x.id!==armyId)});
}};

// ---------- замеры сигнала ----------
handlers.shareSignal={member:true,async run({sceneId,jid,toJid,ids=[]}){
  if(!game.journal.get(toJid))throw new Error('Фракция не найдена.');
  const from=forceOf(jid,sceneId),list=from.signal.filter(m=>ids.includes(m.id));if(!list.length)throw new Error('Отметьте замеры.');
  const to=forceOf(toJid,sceneId),have=new Set(to.signal.map(m=>m.id));
  await saveForce(toJid,sceneId,{signal:[...to.signal,...list.filter(m=>!have.has(m.id)).map(m=>({...m,by:`${m.by||''} · от ${jidName(jid)}`}))]});
  await report('Сведения о сигнале',[`${jidName(jid)} передали ${list.length} замер(а) фракции ${jidName(toJid)}.`],[...new Set([...whisperTo(jid),...whisperTo(toJid)])]);
}};
handlers.forgetSignal={member:true,async run({sceneId,jid,ids=[]}){const f=forceOf(jid,sceneId);await saveForce(jid,sceneId,{signal:f.signal.filter(m=>!ids.includes(m.id))});}};

// ---------- герои ----------
function findHero(jid,sceneId,heroId){const f=forceOf(jid,sceneId),h=f.heroes.find(x=>x.id===heroId);if(!h)throw new Error('Герой не найден.');return {f,h};}
handlers.heroAdd={member:true,async run({sceneId,jid,actorId,name,role:role,customActions,customPassive,img,hex},user){
  const {map}=needMap(sceneId),f=forceOf(jid,sceneId);
  const actor=game.actors.get(actorId);if(!actor)throw new Error('Выберите персонажа.');
  if(!user.isGM&&!actor.testUserPermission?.(user,'OWNER'))throw new Error('Героем может стать только ваш персонаж.');
  if(participants(map,sceneId).some(j=>forceOf(j,sceneId).heroes.some(h=>h.actorId===actorId)))throw new Error('Этот персонаж уже на карте.');
  let styleName='';
  {const rh=actor.getFlag?.('koronus','relationHero');const {ROLES}=await import('./heroes.mjs');
   if(rh?.type&&ROLES[rh.type])role=rh.type;
   else{
     // Стиль — основа героя: берётся из листа фракции (вкладка «Герои»), иначе — выбранный.
     const d=factionData(game.journal.get(jid))||{},st=d.heroes?.['a:'+actorId]?.style||'';
     if(st&&(ROLES[st]?.style||st.startsWith('tpl:')))role=st;
     if(!role)role='commander';
     if(String(role).startsWith('tpl:')){const t=(d.styleTemplates||[]).find(x=>'tpl:'+x.id===role);if(!t)throw new Error('Шаблон стиля не найден.');
       customActions=t.actions;customPassive=t.passive;styleName=t.name;role='custom';}
     else if(role==='custom'&&!user.isGM)throw new Error('Своя роль — только у ведущего; создайте шаблон стиля во вкладке «Герои».');
     else if(ROLES[role]?.relationHero)throw new Error('Эту роль может занять только герой, нанятый через отношения фракции.');
     else if(ROLES[role]?.legacy&&!user.isGM)throw new Error('Эта роль устарела — выберите стиль.');}}
  let at=Number.isInteger(hex)&&user.isGM?hex:-1;
  if(at<0){const base=mainBase(map,jid)||map.regions.find(r=>r.capital>=0&&canLand(map,jid,r))||(user.isGM?map.regions.find(r=>r.capital>=0):null);
    if(!base)throw new Error('Герои прибывают на главную базу или посадочную площадку фракции.');at=base.capital;}
  f.heroes.push(hero({actorId,name:name||actor.name,role,customActions,customPassive,styleName,img:img||actor.img,hex:at}));
  await saveForce(jid,sceneId,{heroes:f.heroes});await refreshIntel(sceneId);
}};
handlers.heroEdit={member:true,async run({sceneId,jid,heroId,patch={},remove}){
  const {f,h}=findHero(jid,sceneId,heroId);
  if(patch.role!==undefined){const {ROLES}=await import('./heroes.mjs');const rh=game.actors.get(h.actorId)?.getFlag?.('koronus','relationHero');if(rh?.type&&patch.role!==rh.type)throw new Error('Роль героя фракции не меняется.');if(!rh?.type&&ROLES[patch.role]?.relationHero)throw new Error('Эту роль может занять только герой фракции.');}
  if(remove)f.heroes=f.heroes.filter(x=>x.id!==heroId);
  else Object.assign(h,hero({...h,...['name','role','customActions','customPassive','img'].reduce((o,k)=>patch[k]!==undefined?{...o,[k]:patch[k]}:o,{}),id:h.id}));
  await saveForce(jid,sceneId,{heroes:f.heroes});
}};
handlers.heroOrder={member:true,async run({sceneId,jid,heroId,path=[]}){
  const {map}=needMap(sceneId),{f,h}=findHero(jid,sceneId,heroId);let at=h.hex;
  if(path.length&&h.noMoveTurn===map.turn)throw new Error(`${h.name} только что поднялся на святой земле — в этот ход не двигается.`);
  for(const x of path){if(!neighbors(map.grid,at).includes(x))throw new Error('Маршрут должен идти по соседним гексам.');at=x;}
  h.attached='';h.order={type:path.length?'move':'hold',path};
  if(path.length&&h.survey)delete h.survey;
  await syncMissionary(map,jid,f);
  await saveForce(jid,sceneId,{heroes:f.heroes,armies:f.armies});
}};
handlers.surveyCancel={member:true,async run({sceneId,jid,heroId}){const {f,h}=findHero(jid,sceneId,heroId);delete h.survey;await saveForce(jid,sceneId,{heroes:f.heroes});}};
handlers.heroAttach={member:true,async run({sceneId,jid,heroId,armyId=''}){
  const {f,h}=findHero(jid,sceneId,heroId);
  if(armyId){const a=f.armies.find(x=>x.id===armyId);if(!a)throw new Error('Армия не найдена.');if(a.hex!==h.hex)throw new Error('Герой и армия должны стоять в одном гексе.');}
  h.attached=armyId;h.order={type:'hold',path:[]};
  {const {map}=needMap(sceneId),l=await syncMissionary(map,jid,f);if(l.length)await report(h.name,l,whisperTo(jid));}
  await saveForce(jid,sceneId,{heroes:f.heroes,armies:f.armies});
}};
/**
 * «Святая земля» (Экклезиархия +3): свой герой, выведенный из строя на своей земле с храмом, встаёт на ход раньше (один раз за ранение).
 * Если ранение было на 1 ход — встаёт сразу, но в этот ход не двигается (способности применять можно). Мутирует heroes; возвращает строки.
 */
export function holyLand(map,jid,heroes,data){
  const out=[];if(!CH.holyPeace(data||{}))return out;
  for(const h of heroes||[]){if(!isWounded(h,map.turn)||h.holyFor===h.woundedUntil)continue;const r=regionOfHex(map,h.hex);
    if(!r||r.owner!==jid||secondBuilding(r)!=='temple')continue;
    h.woundedUntil-=1;h.holyFor=h.woundedUntil;
    if(h.woundedUntil<=map.turn){h.noMoveTurn=map.turn;out.push(`Святая земля «${r.name}»: ${h.name} снова в строю, но в этот ход не двигается.`);}
    else out.push(`Святая земля «${r.name}»: ${h.name} встанет на ход раньше (к ходу ${h.woundedUntil}).`);}
  return out;
}
/**
 * Миссионер на +2/+3: со свитой он — отдельный уникальный отряд армии, к которой присоединён (аватар героя — токен в бою).
 * На +1 он знамя («Воодушевлён»). Свита уничтожена — миссионер выведен из строя на 2 хода; после — свита собирается снова.
 * Мутирует armies и heroes фракции; возвращает строки.
 */
export async function syncMissionary(map,jid,force){
  const out=[],lvl=CH.ecclLevel(factionData(game.journal.get(jid))||{});let t=null,mk=null;
  for(const a of force.armies){const keep=[];for(const u of a.units){if(!u.missionaryOf){keep.push(u);continue;}
      const h=force.heroes.find(x=>x.id===u.missionaryOf);
      if(h&&(u.status==='destroyed'||!(Number(u.hp)>0)))continue;
      if(h&&h.role==='missionary'&&h.attached===a.id&&lvl>=2&&!isWounded(h,map.turn))keep.push(u);else if(h)delete h.retinue;}
    a.units=keep;}
  // Свита пропала из армии (уничтожена в бою) — миссионер выведен из строя.
  for(const h of force.heroes)if(h.retinue&&!force.armies.some(a=>a.units.some(u=>u.id===h.retinue))){delete h.retinue;h.woundedUntil=Math.max(Number(h.woundedUntil)||0,map.turn+2);out.push(`Свита миссионера уничтожена: ${h.name} выведен из строя на 2 хода.`);}
  for(const h of force.heroes){if(h.role!=='missionary'||lvl<2||!h.attached||isWounded(h,map.turn))continue;
    const a=force.armies.find(x=>x.id===h.attached);if(!a||a.units.some(u=>u.missionaryOf===h.id))continue;
    t??=G.templateById('aux-missionary');if(!t)break;mk??=(await import('../battle/scripts/roster.mjs')).auxUnitFromTemplate;
    const u=mk(t,G.rosterKind(factionData(game.journal.get(jid))||{}));
    if(lvl>=3){u.quality=(Number(u.quality)||35)+10;u.personnel=Math.round((Number(u.personnel)||100)*1.5);u.maxHp=Math.ceil(u.maxHp*1.5);u.hp=u.maxHp;}
    const uid=foundry.utils.randomID();h.retinue=uid;
    a.units.push({...u,id:uid,name:`${h.name} и свита`,img:h.img||'systems/koronus/art/tokens/aux-missionary.webp',status:'active',noAttrition:true,missionaryOf:h.id});
    out.push(`${h.name} ведёт свиту в «${a.name}» — отдельный отряд${lvl>=3?' (усиленная свита, +3)':''}.`);}
  return out;
}
const holyFor=(map,jid,heroes)=>holyLand(map,jid,heroes,factionData(game.journal.get(jid))||{});
handlers.heroWound={gm:true,async run({sceneId,jid,heroId,turns=0}){const {map}=needMap(sceneId),{f,h}=findHero(jid,sceneId,heroId);h.woundedUntil=turns>0?map.turn+turns:0;{const l=holyFor(map,jid,f.heroes);if(l.length)await report('Святая земля',l,whisperTo(jid));}await saveForce(jid,sceneId,{heroes:f.heroes});}};
/** Цель теста героя: из листа персонажа; если навыка нет — половина Силы воли (как необученный базовый). */
async function heroStat(h,id){
  const actor=game.actors.get(h.actorId);if(!actor)return {target:25,label:'нет листа персонажа'};
  try{const {statTargetFor}=await import('./heroskill.mjs');return statTargetFor(actor,id);}catch(e){console.warn('Koronus strategy: stat target',e);return {target:25,label:id};}
}
/** Ключевая характеристика героя для мин: характеристика, что ведёт его лучший навык теста. */
async function heroKeyStat(h,keys){
  const best=await heroTarget(h,keys),{skillStat}=await import('../factions/scripts/npc-hero-gen.mjs'),id=skillStat(best.skill)||'int',st=await heroStat(h,id);
  return {value:Math.max(1,Math.min(99,Number(st.target)||25)),label:st.label};
}
/** Восстановление выбранных отрядов армии: доля максимума. */
function healBy(a,pick,share){for(const u of a.units||[]){if(u.status==='destroyed'||!(u.hp>0)||!pick(u))continue;u.hp=Math.min(Number(u.maxHp)||u.hp,u.hp+Math.ceil((Number(u.maxHp)||1)*share));}}
/** «Арест»: 3 этапа состязания. Возвращает {margin (ступени арестующего минус цели), lines}. */
async function arrestContest(h,foe){
  const lines=[],stage=async(hero,kind)=>{const t=kind.stat?await heroStat(hero,kind.stat):await heroTarget(hero,kind.skills);const r=(await new Roll('1d100').evaluate()).total;return {d:degrees(r,Math.max(1,Math.min(99,t.target))),txt:`${t.label} ${r}/${t.target}`};};
  const A=[{stat:'ag'},{stat:'s'},{skills:['command','intimidate','interrogation']}],D=[{stat:'s'},{stat:'t'},{stat:'wp'}];let margin=0;
  for(let i=0;i<3;i++){const a=await stage(h,A[i]),d=await stage(foe,D[i]);margin+=a.d-d.d;lines.push(`Этап ${i+1}: ${h.name} — ${a.txt} (${a.d}); ${foe.name} — ${d.txt} (${d.d}).`);}
  lines.push(`Итог ареста: перевес ${margin>0?'+':''}${margin}.`);return {margin,lines};
}
/** «Арест»/«Расследование» находят шпионов в своих армиях и городах рядом с героем: шпион арестован на 3 хода. */
async function catchSpies(map,sceneId,jid,h){
  const out=[],g=map.grid,mine=forceOf(jid,sceneId);
  for(const j of participants(map,sceneId).filter(x=>x!==jid)){const f=forceOf(j,sceneId);let ch=false;
    for(const s of f.heroes){if(!s.spy||s.spy.jid!==jid)continue;const hex=s.spy.armyId?mine.armies.find(a=>a.id===s.spy.armyId)?.hex:map.regions.find(r=>r.id===s.spy.regionId)?.capital;
      if(hex==null||distance(g,hex,h.hex)>1)continue;delete s.spy;s.arrestedUntil=map.turn+3;ch=true;out.push(`Найден шпион: ${s.name} (${jidName(j)}) — арестован на 3 хода.`);
      await report('Шпион раскрыт',[`${s.name} схвачен — арест на 3 хода.`],whisperTo(j));}
    if(ch)await saveForce(j,sceneId,{heroes:f.heroes});}
  return out;
}
/** Дуэль: сцена с двумя токенами из листов персонажей (карту рисует ведущий). */
async function duelScene(map,jid,h,foeJid,foe){
  if(!globalThis.Scene?.create)return null;
  const FD=await import('../core/folders.mjs'),name=`Дуэль: ${h.name} — ${foe.name} · ход ${map.turn}`;
  const sc=await Scene.create({name,folder:await FD.folderId('Scene',FD.PATHS.battleScenes()),width:2000,height:1400,padding:0.1,grid:{type:CONST.GRID_TYPES?.SQUARE??1,size:100,distance:1},flags:{[MOD]:{duel:{a:{jid,heroId:h.id},b:{jid:foeJid,heroId:foe.id},turn:map.turn}}}});
  const toks=[];for(const [x,hh] of [[300,h],[1600,foe]]){const actor=game.actors.get(hh.actorId);if(!actor)continue;
    const td=await actor.getTokenDocument?.({x,y:600})??{actorId:actor.id,x,y:600,name:actor.name};toks.push(td.toObject?td.toObject():td);}
  if(toks.length)await sc.createEmbeddedDocuments('Token',toks);
  await report('Дуэль',[`${h.name} (${jidName(jid)}) вызывает ${foe.name} (${jidName(foeJid)}). Сцена «${name}» создана в папке «Коронус / Бои»: нарисуйте карту и проведите бой по правилам.`],[...whisperTo(jid),...whisperTo(foeJid)]);
  return sc;
}
async function heroTarget(h,keys){
  const actor=game.actors.get(h.actorId);if(!actor)return {target:25,label:'нет листа персонажа'};
  try{const {skillTargetFor}=await import('./heroskill.mjs');const r=skillTargetFor(actor,keys);if(r)return r;}catch(e){console.warn('Koronus strategy: skill target',e);}
  return {target:25,label:'навык не изучен'};
}
/**
 * Действие героя: тест навыка из листа (лучший из подходящих) + модификатор действия. Результат сразу и тайно — фракции и ведущему.
 * target: {armyId, jid (чужая фракция), heroId, hex, building}. testTarget — ручная цель ведущего (переопределяет лист).
 */
/** Замер сигнала с учётом астропатов: задержка на ход (−1) и утечка другой фракции (−3). f — сила фракции (сохраняет вызывающий). */
async function deliverMeasurement(sceneId,map,jid,f,m,source,lines,allForces=null){
  if(!m)return;
  const data=factionData(game.journal.get(jid))||{};
  if(RE.signalDelay(data)){f.pendingSignal=[...(f.pendingSignal||[]),{m,source,ready:map.turn+1}];lines.push('Задержка сообщений: астропаты передадут результат замера в следующем ходу.');}
  else{f.signal.push(record(m,map.turn,source));lines.push(m.text);}
  if(RE.signalBlocked(data)||Number(relationLevel(data,'astropaths'))<=-3){
    const others=participants(map,sceneId).filter(x=>x!==jid);if(!others.length)return;
    const counts=Object.fromEntries(others.map(o=>[o,(allForces?.[o]||forceOf(o,sceneId)).signal.length]));const to=RE.leakRecipient(counts);
    const leak=record(m,map.turn,`утечка от астропатов (${jidName(jid)})`);
    if(allForces?.[to])allForces[to].signal.push(leak);else{const of=forceOf(to,sceneId);await saveForce(to,sceneId,{signal:[...of.signal,leak]});}
    await report(`${jidName(to)}: сведения астропатов`,[`Продажные астропаты передали замер сигнала фракции «${jidName(jid)}»: ${m.text}`],whisperTo(to));
  }
}
const relationLevel=(data,key)=>Number(data?.relations?.[key]?.level)||0;
/** Гарнизон Арбитрес (+3): один регион фракции, смена раз в 10 ходов. */
handlers.garrison={member:true,async run({sceneId,jid,regionId}){
  const {scene,map}=needMap(sceneId),r=map.regions.find(x=>x.id===regionId);if(!r||r.owner!==jid)throw new Error('Гарнизон — только в своём регионе.');
  if(!RE.canGarrison(factionData(game.journal.get(jid))||{}))throw new Error('Нужны отношения с Арбитрес +3.');
  const cur=(map.garrisons||{})[jid];if(cur&&cur.region!==regionId&&map.turn-cur.since<RE.GARRISON_COOLDOWN)throw new Error(`Сменить регион гарнизона можно через ${RE.GARRISON_COOLDOWN-(map.turn-cur.since)} ход.`);
  map.garrisons={...(map.garrisons||{}),[jid]:{region:regionId,since:map.turn}};await saveMap(scene,map);
  await report(`${jidName(jid)}: гарнизон Арбитрес`,[`Гарнизон Арбитрес размещён в «${r.name}»: чужие герои здесь получают −20 к тестам, в битвах в регионе на вашей стороне +5 свежих отрядов Арбитрес.`],whisperTo(jid));
}};
/** Задержание героя Арбитрес (ведущий): −1 — раз за цикл на 1 ход, −2 и ниже — дважды за цикл до 2 ходов. */
handlers.detainHero={gm:true,async run({sceneId,jid,heroId}){
  const {scene,map}=needMap(sceneId),j=game.journal.get(jid),data=clone(factionData(j)),rule=RE.detainRule(data);
  if(!rule)throw new Error('Арбитрес не задерживают героев этой фракции (нужны отношения −1 и ниже).');
  const cycle=cycleIndex(map),used=data.relations?.arbites?.detain?.cycle===cycle?Number(data.relations.arbites.detain.count)||0:0;
  if(used>=rule.times)throw new Error(`В этом цикле уже задержано ${used}/${rule.times}.`);
  const f=forceOf(jid,sceneId),h=f.heroes.find(x=>x.id===heroId);if(!h)throw new Error('Герой не найден.');
  h.woundedUntil=Math.max(Number(h.woundedUntil)||0,map.turn+rule.turns);
  data.relations={...data.relations,arbites:{...(data.relations?.arbites||{}),detain:{cycle,count:used+1}}};await j.setFlag(MOD,'data',data);
  await saveForce(jid,sceneId,{heroes:f.heroes});
  await report(`${jidName(jid)}: Арбитрес`,[`${h.name} задержан Арбитрес для допроса и пропустит ${rule.turns} ход(а).`],whisperTo(jid));
}};
/** Обычная стройка в своём регионе: 2 хода (+1 за каждый следующий уровень укрепления), цена из настроек карты. */
handlers.construct={member:true,async run({sceneId,jid,regionId,building,cancel}){
  const {scene,map}=needMap(sceneId),r=map.regions.find(x=>x.id===regionId);if(!r)throw new Error('Регион не найден.');
  if(r.owner!==jid)throw new Error('Строить можно только в своём регионе.');
  if(cancel){if(!r.construction)throw new Error('Стройки нет.');delete r.construction;await saveMap(scene,map);await report(`${jidName(jid)}: стройка отменена`,[`«${r.name}»: стройка отменена, затраты не возвращаются.`],whisperTo(jid));return;}
  if(r.construction)throw new Error('В регионе уже идёт стройка.');
  if(!BUILD_CHOICES[building])throw new Error('Выберите постройку.');
  if(building!=='fort'&&secondBuilding(r))throw new Error(`Второй слот уже занят: ${BUILDINGS[secondBuilding(r)]}. Укрепление можно повышать.`);
  if(building==='fort'&&fortLevelOf(r)>=GA.MAX_FORT)throw new Error(`Укрепление уже ${GA.MAX_FORT} уровня — это максимум.`);
  if(building==='retraining'&&!RE.canRetrain(factionData(game.journal.get(jid))||{}))throw new Error('«Переподготовка» — только при отношениях с Военными +3.');
  const j=game.journal.get(jid),data=clone(factionData(j)),{buildPlan}=await import('./relation-effects.mjs');
  const plan=buildPlan(data,building,{fortLevel:fortLevelOf(r),costs:map.buildCosts,fortMult:G.dynastySlotFor(game.journal.get(jid))==='rt1'?2:1});
  const have=Number(data.resources?.supplyPoints)||0;if(plan.cost>have)throw new Error(`Нужно ${plan.cost} снабжения, у фракции ${have}.`);
  if(plan.cost){data.resources={...data.resources,supplyPoints:Math.round((have-plan.cost)*100)/100};await j.setFlag(MOD,'data',data);}
  r.construction={building,jid,readyTurn:map.turn+plan.turns,startTurn:map.turn};await saveMap(scene,map);
  await report(`${jidName(jid)}: стройка`,[`«${r.name}»: ${BUILD_CHOICES[building]}${building==='fort'?` (уровень ${fortLevelOf(r)+1})`:''} — готово к ходу ${r.construction.readyTurn} (${plan.turns} ход.)${plan.cost?`, −${plan.cost} снабжения`:''}.${plan.lines.length?' '+plan.lines.join('; ')+'.':''}`],whisperTo(jid));
}};
// ---------- гарнизоны укреплений (Военные) ----------
const militaryPct=jid=>RE.militaryPercent(factionData(game.journal.get(jid))||{});
function ownFortRegion(map,jid,regionId){const r=map.regions.find(x=>x.id===regionId);if(!r)throw new Error('Регион не найден.');
  if(r.owner!==jid)throw new Error('Гарнизон — только в своём регионе.');return r;}
/** Поставить свой проект казармы в слот гарнизона (бесплатно). */
// Стартовая база (своё правило): игрок выбирает регион у края карты до 1-го хода (или после отмены ведущим);
// регион — база с укреплением 5 и бесплатным гарнизоном из самых дешёвых шаблонов фракции.
export function startGarrisonKit(jid){
  const data=clone(factionData(game.journal.get(jid))||{});
  return {templates:G.templateChoices(data,{isGM:true}),priceOf:t=>G.basePriceOf(data,t),pct:militaryPct(jid),prefer:ST.START_GARRISON[data.factionType||'rogue-trader']||{},
    makeUnit:t=>G.unitFromDesign(data,{id:'start-'+t.id,templateId:t.id,name:t.name,improvements:[],features:[],gear:[]})};
}
handlers.startClaim={member:true,async run({sceneId,jid,regionId},user){
  const {scene,map}=needMap(sceneId);
  if(!user?.isGM&&(Number(map.turn)||0)>1&&!map.startOpen?.[jid])throw new Error('Стартовую базу выбирают до 1-го хода. Переиграть может только ведущий (отменить старт).');
  const {region:r,filled}=ST.claimStart(map,jid,regionId,startGarrisonKit(jid));
  if(map.startOpen?.[jid]){const o={...map.startOpen};delete o[jid];map.startOpen=o;}
  await saveMap(scene,map);
  await report(`${jidName(jid)}: стартовая база`,[`База — «${r.name}», укрепление ${GA.MAX_FORT} ур.; гарнизон: ${Object.entries(filled).map(([k,n])=>`${GA.SLOT_TYPES[k].label.toLowerCase()} ${n}`).join(', ')||'нет подходящих шаблонов'}.`]);
}};
handlers.startCancel={gm:true,async run({sceneId,jid}){
  const {scene,map}=needMap(sceneId),r=ST.cancelStart(map,jid);map.startOpen={...(map.startOpen||{}),[jid]:true};
  await saveMap(scene,map);await report(`${jidName(jid)}: старт отменён`,[`Ведущий отменил стартовую базу в «${r.name}». Выберите старт заново.`]);
}};
handlers.garrisonAdd={member:true,async run({sceneId,jid,regionId,slot,designId}){
  const {scene,map}=needMap(sceneId),r=ownFortRegion(map,jid,regionId),data=clone(factionData(game.journal.get(jid))),d=G.barracksOf(data).designs.find(x=>x.id===designId);
  if(!d)throw new Error('Проект не найден.');const u=G.unitFromDesign(data,d);if(u.air)throw new Error('Авиация в гарнизон не ставится.');
  GA.addToGarrison(r,slot,u,militaryPct(jid));await saveMap(scene,map);
}};
handlers.garrisonRemove={member:true,async run({sceneId,jid,regionId,unitId}){
  const {scene,map}=needMap(sceneId),r=ownFortRegion(map,jid,regionId);GA.removeFromGarrison(r,unitId);await saveMap(scene,map);}};
/** Лечение гарнизона за снабжение: раз за ход, один регион; 10% недостающих хитов за 10% цены полного лечения. */
export function garrisonPriceFn(jid){const data=factionData(game.journal.get(jid))||{};return u=>G.unitPriceOf(data,u);}
handlers.garrisonHeal={member:true,async run({sceneId,jid,regionId}){
  const {scene,map}=needMap(sceneId),r=ownFortRegion(map,jid,regionId);
  if(Number(map.garrisonHealTurn?.[jid])===map.turn)throw new Error('Лечение гарнизона за снабжение — раз за ход (уже было в этом ходу).');
  const plan=GA.supplyHealPlan(r,garrisonPriceFn(jid));if(!plan.wounded)throw new Error('Раненых в гарнизоне нет.');
  const j=game.journal.get(jid),data=clone(factionData(j)),have=Number(data.resources?.supplyPoints)||0;
  if(plan.cost>have)throw new Error(`Нужно ${plan.cost} снабжения, у фракции ${have}.`);
  GA.applyHealPlan(r,plan);map.garrisonHealTurn={...(map.garrisonHealTurn||{}),[jid]:map.turn};
  data.resources={...data.resources,supplyPoints:Math.round((have-plan.cost)*100)/100};await j.setFlag(MOD,'data',data);await saveMap(scene,map);
  await report(`${jidName(jid)}: лечение гарнизона`,[`«${r.name}»: раненых ${plan.wounded}, недостаёт ${plan.missing} хит. Восстановлено 10% недостающего за ${plan.cost} снабжения (полное лечение стоило бы ${plan.fullCost}).`],whisperTo(jid));
}};
/** Мятеж (Военные −3, ведущий): раз за цикл регион теряет постройку или становится ничейным. */
handlers.mutiny={gm:true,async run({sceneId,regionId,mode='building'}){
  const {scene,map}=needMap(sceneId),r=map.regions.find(x=>x.id===regionId);if(!r?.owner)throw new Error('Мятеж — только в регионе династии.');
  const jid=r.owner,j=game.journal.get(jid),data=clone(factionData(j));
  if(!RE.mutinyAllowed(data))throw new Error('Мятеж возможен при отношениях с Военными −3.');
  const cycle=cycleIndex(map);if(data.relations?.military?.mutinyCycle===cycle)throw new Error('В этом цикле мятеж уже был.');
  const lines=[];
  if(mode==='neutral'){r.owner='';GA.onOwnerChange(r);delete r.construction;lines.push(`«${r.name}» восстал и стал ничейным. Укрепление — не выше 1 уровня, гарнизон рассеян.`);}
  else{if(!r.building)throw new Error('В регионе нет постройки.');lines.push(`Мятеж в «${r.name}»: постройка «${BUILDINGS[r.building]}» потеряна.`);r.building='';delete r.fortLevel;delete r.garrison;}
  data.relations={...data.relations,military:{...(data.relations?.military||{}),mutinyCycle:cycle}};await j.setFlag(MOD,'data',data);
  await saveMap(scene,map);await refreshIntel(scene.id);await report(`${jidName(jid)}: мятеж`,lines,[...whisperTo(jid),...game.users.filter(u=>u.isGM).map(u=>u.id)]);
}};
// ---------- Космодесант ----------
/** «Удар с орбиты» (+3 без связей с Хаосом): раз за цикл отряды ордена из армии или резерва высаживаются новой армией в видимый гекс. */
handlers.orbitalStrike={member:true,async run({sceneId,jid,armyId='',hex}){
  const {map}=needMap(sceneId),f=forceOf(jid,sceneId),j=game.journal.get(jid),data=clone(factionData(j));
  if(!astartesAllied(data))throw new Error('«Удар с орбиты» — при отношениях с Космодесантом +3 без связей с Хаосом.');
  const cycle=cycleIndex(map);if(f.orbitalCycle===cycle)throw new Error('Удар с орбиты в этом цикле уже был.');
  hex=Number(hex);if(!(hex>=0&&hex<hexCount(map.grid)))throw new Error('Выберите гекс на карте.');
  const seen=visibleHexes(map,jid,f.armies,{heroes:f.heroes,scouted:f.scouted.filter(x=>x.until>=map.turn).map(x=>x.hex),mod:visionMod(map)});
  if(!seen.has(hex))throw new Error('Высадка — только в гекс, который видит ваша фракция.');
  if(enterCost(map,hex,'foot')==null)throw new Error('Сюда не высадиться: непроходимый гекс.');
  let units=[];
  if(armyId){const a=f.armies.find(x=>x.id===armyId);if(!a)throw new Error('Армия не найдена.');if(a.engaged)throw new Error('Армия в бою.');
    units=a.units.filter(isAstartesUnit);a.units=a.units.filter(u=>!isAstartesUnit(u));}
  else{const b=G.barracksOf(data);units=b.reserve.filter(isAstartesUnit);b.reserve=b.reserve.filter(u=>!isAstartesUnit(u));}
  if(!units.length)throw new Error('Нет отрядов ордена для высадки.');
  f.armies=f.armies.filter(a=>a.id!==armyId||a.units.length);f.armies.push(army({name:'Удар с орбиты',hex,units}));
  if(!armyId)await saveFaction(jid,data);
  await saveForce(jid,sceneId,{armies:f.armies,orbitalCycle:cycle});await refreshIntel(sceneId);
  await report(`${jidName(jid)}: Удар с орбиты`,[`Отряды ордена (${units.length}) высадились десантными капсулами.`],whisperTo(jid));
}};
/** Карательные экспедиции (−3, раз за игру): Космодесант и Механикус. Корабль приходит к системе —
 * династия перехватывает его в космическом бою (ведущий отмечает итог) или не мешает высадке. */
export const PUNITIVE={
  astartes:{label:'Карательная экспедиция ордена',army:'Карательная экспедиция',faction:'Космодесант',ship:'Боевая баржа ордена',
    units:[['astartes-tactical',4],['astartes-assault',2],['astartes-devastator',2]]},
  mechanicus:{label:'Карательная экспедиция скитариев',army:'Скитарии Марса',faction:'Механикус',ship:'Крейсер Механикус «Эксплоратор»',
    units:[['mech-rangers',4],['mech-vanguard',4],['mech-onager',2],['mech-kastelan',2]]},
};
handlers.punitiveDeclare={gm:true,async run({sceneId,jid,regionId,turns=5,by='astartes'}){
  const P=PUNITIVE[by];if(!P)throw new Error('Неизвестная экспедиция.');
  const {scene,map}=needMap(sceneId),r=map.regions.find(x=>x.id===regionId);if(!r||r.owner!==jid)throw new Error('Цель — владение этой династии на карте.');
  const j=game.journal.get(jid),data=clone(factionData(j));
  if((data.relations?.[by]?.level??0)>-3)throw new Error(`${P.label} — при отношениях с фракцией «${P.faction}» −3.`);
  if(data.relations?.[by]?.punitiveUsed)throw new Error(`${P.label} уже была — раз за игру.`);
  const n=Math.max(5,Math.min(10,Math.trunc(Number(turns)||5)));
  map.punitive=[...(map.punitive||[]),{id:foundry.utils.randomID(),by,jid,region:r.id,declared:map.turn,arrive:map.turn+n,status:'pending'}];
  data.relations={...data.relations,[by]:{...data.relations?.[by],punitiveUsed:true}};
  await saveFaction(jid,data);await saveMap(scene,map);
  await report(`${jidName(jid)}: ${P.label.toLowerCase()}`,[`${P.faction}: экспедиция против «${r.name}». Корабль придёт к системе через ${n} ход. (к ходу ${map.turn+n}).`],[...whisperTo(jid),...game.users.filter(u=>u.isGM).map(u=>u.id)]);
}};
/** Выбор династии, когда корабль экспедиции у системы: перехватить или не мешать высадке. */
handlers.punitiveChoice={member:true,async run({sceneId,jid,id,choice}){
  const {scene,map}=needMap(sceneId),p=(map.punitive||[]).find(x=>x.id===id&&x.jid===jid);
  if(!p||p.status!=='orbit')throw new Error('Корабль экспедиции сейчас не у системы.');
  const P=PUNITIVE[p.by||'astartes'];
  if(choice==='allow'){const lines=await landPunitive(scene,map,p);await saveMap(scene,map);await refreshIntel(sceneId);
    await report(`${jidName(jid)}: ${P.label.toLowerCase()}`,['Династия не мешает высадке.',...lines],[...whisperTo(jid),...game.users.filter(u=>u.isGM).map(u=>u.id)]);return;}
  if(choice!=='intercept')throw new Error('Неизвестный выбор.');
  p.status='intercept';await saveMap(scene,map);
  await report(`${jidName(jid)}: перехват`,[`Династия перехватывает корабль «${P.ship}». Ведущий проводит космическую битву (профиль «${P.ship}» — NPC-корабли) и отмечает итог в карточке региона: победа — экспедиция сорвана, поражение — высадка.`],[...whisperTo(jid),...game.users.filter(u=>u.isGM).map(u=>u.id)]);
}};
/** Ведущий: итог перехвата (или высадка без ответа династии). */
handlers.punitiveResult={gm:true,async run({sceneId,id,won=false}){
  const {scene,map}=needMap(sceneId),p=(map.punitive||[]).find(x=>x.id===id);
  if(!p||!['orbit','intercept'].includes(p.status))throw new Error('Экспедиция не ждёт итога.');
  const P=PUNITIVE[p.by||'astartes'];let lines;
  if(won){p.status='repelled';lines=[`Корабль «${P.ship}» отбит — высадки не будет.`];}
  else lines=[p.status==='intercept'?'Перехват не удался.':'Династия не ответила.',...await landPunitive(scene,map,p)];
  await saveMap(scene,map);await refreshIntel(sceneId);
  await report(`${jidName(p.jid)}: ${P.label.toLowerCase()}`,lines,[...whisperTo(p.jid),...game.users.filter(u=>u.isGM).map(u=>u.id)]);
}};
/** Высадка: NPC-фракция (ищется или создаётся), армия у столицы цели — из резерва фракции или стандартный состав. */
async function landPunitive(scene,map,p){
  const P=PUNITIVE[p.by||'astartes'],r=map.regions.find(x=>x.id===p.region);p.status='landed';
  const nf=await npcFaction(p.by||'astartes',P.faction);
  if(!nf||!r)return [`${P.faction}: высадка (армию выставляет ведущий).`];
  const near=[r.capital,...neighbors(map.grid,r.capital)].find(h=>h>=0&&enterCost(map,h,'foot')!=null)??r.capital;
  let units=G.barracksOf(clone(factionData(nf))).reserve.slice(0,20);
  if(!units.length){const {templateToUnit,ALL_ROSTER_BY_ID}=await import('../battle/scripts/roster.mjs');
    units=P.units.flatMap(([id,n])=>{const t=ALL_ROSTER_BY_ID[id];return t?Array.from({length:n},()=>({...templateToUnit(t,p.by),id:foundry.utils.randomID(),name:t.name,img:t.img||'',status:'active'})):[];});}
  const fa=forceOf(nf.id,scene.id);fa.armies.push(army({name:P.army,hex:near,units}));await saveForce(nf.id,scene.id,{armies:fa.armies});
  return [`${P.faction}: «${P.army}» (${units.length} отр.) высадилась у «${r.name}». Армией управляет ведущий.`];
}
/** NPC-фракция (ведущий): ищется или создаётся. */
async function npcFaction(type,name){
  let j=dynasties().find(x=>(factionData(x).factionType)===type);if(j||!globalThis.JournalEntry?.create)return j||null;
  const {freshDynasty}=await import('../factions/scripts/model.mjs');
  return JournalEntry.create({name,folder:await (await import('../core/folders.mjs')).folderId('JournalEntry',(await import('../core/folders.mjs')).PATHS.factionJournals()),ownership:{default:0},flags:{[MOD]:{kind:'dynasty',data:freshDynasty(name,type)}}});
}
// ---------- знамения Безумцев ----------
/** «Знамя безумцев» (+3): раз за цикл армия без действующего знамения получает его по положительной таблице. */
handlers.omenBanner={member:true,async run({sceneId,jid,armyId}){
  const {map}=needMap(sceneId),{f,a}=findArmy(jid,sceneId,armyId),data=factionData(game.journal.get(jid))||{};
  if(RE.madmenLevel(data)<3)throw new Error('«Знамя безумцев» — при отношениях с Безумцами +3.');
  if(OM.omenActive(a,map.turn))throw new Error('Над армией уже есть знамение.');
  const cycle=cycleIndex(map);if(f.bannerCycle===cycle)throw new Error('Знамя в этом цикле уже поднимали.');
  const res=OM.rollOnTable(3);a.omen=OM.omenRecord(res,{turn:map.turn,until:cycleEnd(map,jid),source:'banner',reroll:true});
  await saveForce(jid,sceneId,{armies:f.armies,bannerCycle:cycle});
  await report(`${jidName(jid)}: Знамя безумцев`,[`«${a.name}»: ${OM.omenLine(a.omen)} Можно один раз перебросить.`],whisperTo(jid));
}};
handlers.omenReroll={member:true,async run({sceneId,jid,armyId}){
  const {map}=needMap(sceneId),{f,a}=findArmy(jid,sceneId,armyId);
  if(!a.omen?.reroll)throw new Error('Переброс недоступен.');
  const res=OM.rollOnTable(3);a.omen=OM.omenRecord(res,{turn:map.turn,until:a.omen.until,source:'banner'});
  await saveForce(jid,sceneId,{armies:f.armies});
  await report(`${jidName(jid)}: Знамя безумцев — переброс`,[`«${a.name}»: ${OM.omenLine(a.omen)}`],whisperTo(jid));
}};
/** Ведущий: снять знамение с армии. */
handlers.omenClear={gm:true,async run({sceneId,jid,armyId}){const {f,a}=findArmy(jid,sceneId,armyId);delete a.omen;await saveForce(jid,sceneId,{armies:f.armies});}};
export function finishConstruction(map){
  const done=[];
  for(const r of map.regions||[]){const c=r.construction;if(!c)continue;
    if(r.owner!==c.jid){delete r.construction;done.push({jid:c.jid,text:`«${r.name}»: стройка сорвана — регион потерян.`});continue;}
    if(map.turn<c.readyTurn)continue;
    if(c.building==='fort')r.fortLevel=fortLevelOf(r)+1;else r.building=c.building;
    delete r.construction;done.push({jid:c.jid,text:`«${r.name}»: построено — ${BUILD_CHOICES[c.building]}${c.building==='fort'?` (уровень ${r.fortLevel})`:''}.`});}
  return done;
}
handlers.heroAction={member:true,async run({sceneId,jid,heroId,action,target={},testTarget},user){
  const {scene,map}=needMap(sceneId),{f,h}=findHero(jid,sceneId,heroId),def=ACTIONS[action];if(!def)throw new Error('Неизвестное действие.');
  {const hr=regionOfHex(map,h.hex),opts={slot:G.dynastySlotFor(game.journal.get(jid)),auspex:hr?.building==='auspex'&&hr.owner===jid};
    const why=canAct(h,action,map.turn,cycleIndex(map),opts);if(why)throw new Error(action==='signal'&&!opts.auspex&&!signalByRole(h)?'«Пеленг сигнала» без навыка роли — только в регионе со своим пеленгатором.':why);}
  if(def.relation||def.ownRelation){
    const {relationOf,FACTION_BY_KEY}=await import('../factions/scripts/relations.mjs');
    if(def.relation){const tj=game.journal.get(target.jid),lvl=relationOf(tj?.getFlag(MOD,'data')||{},def.relation.key).level;
      if(!tj||lvl>def.relation.max)throw new Error(`«${def.label}» действует только против династии с отношением ${FACTION_BY_KEY[def.relation.key].name} ${def.relation.max} и ниже (сейчас ${lvl}).`);}
    if(def.ownRelation){const lvl=relationOf(factionData(game.journal.get(jid))||{},def.ownRelation.key).level;
      if(lvl<def.ownRelation.min)throw new Error(`Нужны отношения фракции с ${FACTION_BY_KEY[def.ownRelation.key].name} не ниже +${def.ownRelation.min}.`);}
  }
  const g=map.grid,lines=[],enemy=target.jid&&target.jid!==jid?forceOf(target.jid,sceneId):null;
  const ownArmy=f.armies.find(a=>a.hex===h.hex&&(!target.armyId||a.id===target.armyId)&&a.units.length);
  const foeArmy=enemy?.armies.find(a=>a.id===target.armyId);
  // Проверка цели до броска.
  if(def.target==='ownArmy'&&!ownArmy)throw new Error('Нужна своя армия в гексе героя.');
  const nearArmy=def.target==='ownArmyNear'?f.armies.find(a=>a.id===target.armyId&&a.units.length):null;
  if(def.target==='ownArmyNear'&&(!nearArmy||distance(g,h.hex,nearArmy.hex)>def.range))throw new Error(`Нужна своя армия не дальше ${def.range} гекс.`);
  if(def.target==='enemyArmy'&&(!foeArmy||distance(g,h.hex,foeArmy.hex)>def.range))throw new Error(`Нужна вражеская армия не дальше ${def.range} гекс.`);
  const foeHero=enemy?.heroes.find(x=>x.id===target.heroId);
  if(def.target==='enemyHero'&&(!foeHero||distance(g,h.hex,foeHero.hex)>def.range))throw new Error(`Нужен чужой герой не дальше ${def.range} гекс.`);
  if(def.target==='hex'&&(!(target.hex>=0)||distance(g,h.hex,target.hex)>def.range||map.terrain[target.hex]==='x'))throw new Error(`Выберите гекс не дальше ${def.range}.`);
  const region=regionOfHex(map,h.hex);
  if(action==='build'&&(!region||region.owner!==jid||region.construction||(target.building!=='fort'&&secondBuilding(region))||!BUILD_CHOICES[target.building]))throw new Error('Строить можно в своём регионе без постройки: выберите постройку.');
  if(action==='build'&&target.building==='retraining'&&!RE.canRetrain(factionData(game.journal.get(jid))||{}))throw new Error('«Переподготовка» — только при отношениях с Военными +3.');
  if(action==='build'&&target.building==='fort'&&fortLevelOf(region)>=GA.MAX_FORT)throw new Error(`Укрепление уже ${GA.MAX_FORT} уровня.`);
  if(action==='agitate'&&!region)throw new Error('Герой не в регионе.');
  if(action==='explore'&&!(map.pois||[]).some(p=>p.hex===h.hex))throw new Error('В гексе героя нет точки интереса.');
  if(action==='signal'&&secretOf(map).tomb<0)throw new Error('Ведущий ещё не задал место склепа.');
  if(action==='surveyRegion'&&!region)throw new Error('Герой не в регионе.');
  let purgeChaos=null;
  if(action==='purge'){const d=factionData(game.journal.get(jid))||{};if(CH.faithOf(d)<3)throw new Error(`«Очищение» стоит 3 веры, есть ${CH.faithOf(d)}.`);
    const chaos=participants(map,sceneId).filter(x=>x!==jid&&factionData(game.journal.get(x))?.factionType==='chaos');
    purgeChaos=chaos.find(cj=>region?.owner===cj||forceOf(cj,sceneId).armies.some(a=>armySize(a)&&distance(g,a.hex,h.hex)<=2))||(game.journal.contents||[]).find(j=>j.getFlag?.(MOD,'kind')==='dynasty'&&factionData(j).factionType==='chaos'&&region?.owner===j.id)?.id;
    if(!purgeChaos)throw new Error('«Очищение» — только рядом (2 гекса) с армией Хаоса или на земле Хаоса.');}
  let consecrateUnit=null;
  if(action==='consecrate'){const MC=await import('../battle/scripts/mechanicus.mjs'),cyc=cycleIndex(map);
    consecrateUnit=ownArmy?.units.find(u=>u.id===target.unitId);if(!consecrateUnit)throw new Error('Выберите отряд своей армии в гексе Техножреца.');
    const why=MC.mechAvailability(consecrateUnit,target.upgrade);if(why)throw new Error(why);
    const used=h.consecrated?.cycle===cyc?h.consecrated.count:0;if(used>=MC.MECH_CYCLE_LIMIT)throw new Error(`В этом цикле Техножрец уже освятил ${used} отр. (лимит ${MC.MECH_CYCLE_LIMIT}).`);
    const have=Number(factionData(game.journal.get(jid))?.resources?.supplyPoints)||0;if(have<MC.MECH_UPGRADE_COST)throw new Error(`Освящение стоит ${MC.MECH_UPGRADE_COST} снабжения, у фракции ${have}.`);}
  let rescueConvoy=null;
  if(action==='rescue'){const CV=await import('./convoy.mjs');rescueConvoy=CV.convoyNear(map,jid,h.hex);if(!rescueConvoy)throw new Error('Рядом (1 гекс) нет колонны пленных Хаоса.');}
  if(action==='surveyRegion'&&(region.surveyed||[]).includes(jid))throw new Error(`«${region.name}» уже изучен.`);
  if(action==='signal'&&RE.signalBlocked(factionData(game.journal.get(jid))||{}))throw new Error('Астропатическое предательство: «Пеленг сигнала» недоступен династии.');
  if(def.commanderOnly&&!(ownArmy&&h.attached===ownArmy.id&&ownArmy.commanderActorId===h.actorId))throw new Error(`«${def.label}» — только командир армии: присоедините героя и назначьте его командиром.`);
  if(action==='caravan'&&!(region&&region.owner===jid&&secondBuilding(region)))throw new Error('«Торговый караван» — в своём регионе со второй постройкой.');
  if(action==='repair'&&!ownArmy.units.some(u=>u.hp>0&&['vehicles','artillery'].includes(branchOf(u))))throw new Error('В армии нет техники.');
  if(action==='stealSignal'&&!(region&&region.owner&&region.owner!==jid&&(region.building==='base'||region.building==='auspex')))throw new Error('«Кража данных» — только в регионе врага с главной базой или пеленгатором.');
  if(action==='excavate'&&(map.terrain[h.hex]==='x'||(f.ops.dug||[]).includes(h.hex)))throw new Error('Здесь уже копали.');
  if(action==='interrogate'&&!((Number(f.ops.victoryTurn)||-99)>=map.turn-1))throw new Error('«Допрос пленных» — сразу после победы (в этом или прошлом ходу).');
  // Видимость чужого героя: для дуэли, ареста и выстрела — он должен быть виден фракции.
  if(['duel','arrest','marksman'].includes(action)&&!((f.intel?.heroes||[]).some(x=>x.id===foeHero.id)||distance(g,h.hex,foeHero.hex)<=1))throw new Error('Цель не видна фракции.');
  if(['duel','arrest'].includes(action)&&(isOut(foeHero,map.turn)||foeHero.spy))throw new Error('Цель сейчас недоступна.');
  // Шпион и штурм: цель по гексу.
  let spyTarget=null,stormFort=null;
  if(action==='spyNet'){for(const j of participants(map,sceneId).filter(x=>x!==jid)){const a=forceOf(j,sceneId).armies.find(x=>x.hex===target.hex&&x.units.length);if(a){spyTarget={jid:j,armyId:a.id,name:a.name};break;}}
    if(!spyTarget){const r=map.regions.find(x=>x.capital===target.hex&&x.owner&&x.owner!==jid);if(r)spyTarget={jid:r.owner,regionId:r.id,name:r.name};}
    if(!spyTarget)throw new Error('Выберите гекс с вражеской армией или вражеским городом рядом.');}
  if(action==='storm'){if(target.hex===h.hex&&ownArmy)stormFort=null;else{stormFort=map.regions.find(x=>x.capital===target.hex&&x.owner&&x.owner!==jid);if(!stormFort)throw new Error('«Штурм» — своя армия в гексе героя или вражеская крепость рядом.');}
    if(!stormFort&&!ownArmy)throw new Error('Нужна своя армия в гексе героя.');}
  if(action==='mines'&&!['infantry','tank'].includes(target.mineType))throw new Error('Выберите тип мин: противопехотные или противотанковые.');
  // Тест.
  const base=def.noTest?{target:0,label:''}:user.isGM&&Number.isFinite(Number(testTarget))&&testTarget!==''?{target:Number(testTarget),label:'цель ведущего'}:def.stat?await heroStat(h,def.stat):await heroTarget(h,def.skills);
  let relMod=0;const relNotes=[];
  {const own=factionData(game.journal.get(jid))||{},typeOf=x=>factionData(game.journal.get(x))?.factionType||'rogue-trader';
   const astral=RE.astralHeroBonus(own,action);if(astral){relMod+=astral;relNotes.push(`астропатический хор +${astral}`);}
   {const ps=RE.ASTRAL_ACTIONS.includes(action)?connection(own,'psykers'):0;if(ps){relMod+=ps;relNotes.push(`Псайкеры ${ps>0?'+':''}${ps}`);}
    const uw=['sabotage','assassinate'].includes(action)?connection(own,'underworld'):0;if(uw){relMod+=uw;relNotes.push(`Преступный мир ${uw>0?'+':''}${uw}`);}}
   const hereRegion=regionOfHex(map,h.hex),sab=RE.outlawSabotagePenalty(own,action,RE.imperialRegion(hereRegion,typeOf));if(sab){relMod+=sab;relNotes.push(`розыск Арбитрес ${sab}`);}
   if(action==='assassinate'&&target.jid){const bonus=RE.outlawAssassinBonus(factionData(game.journal.get(target.jid))||{});if(bonus){relMod+=bonus;relNotes.push(`цель вне закона +${bonus}`);}}
   const gar=Object.entries(map.garrisons||{}).find(([gj,g])=>gj!==jid&&g.region===hereRegion?.id&&RE.canGarrison(factionData(game.journal.get(gj))||{}));
   if(gar){relMod+=RE.GARRISON_PENALTY;relNotes.push(`гарнизон Арбитрес ${RE.GARRISON_PENALTY}`);}
   if(hereRegion?.owner&&hereRegion.owner!==jid&&CH.unblessed(factionData(game.journal.get(hereRegion.owner))||{})){relMod+=10;relNotes.push('неблагословенные земли +10');}
   if(action==='terror'){const t=CH.inqTerrorBonus(own);if(t){relMod+=t;relNotes.push(`полномочия Инквизиции +${t}`);}}}
  if(action==='explore'&&base.label==='навык не изучен'){relMod-=25;relNotes.push('нет нужного навыка −25');}
  if(lightWounded(h,map.turn)){relMod+=LIGHT_WOUND;relNotes.push(`ранен ${LIGHT_WOUND}`);}
  const cyc=cycleIndex(map),counter=k=>f.ops[k]?.cycle===cyc?Number(f.ops[k].n)||0:0;
  if(action==='sabotage'&&counter('sabotage')){relMod-=15*counter('sabotage');relNotes.push(`диверсий в цикле ${counter('sabotage')}: −${15*counter('sabotage')}`);}
  if(action==='assassinate'&&counter('assassin')){relMod-=15*counter('assassin');relNotes.push(`покушений в цикле ${counter('assassin')}: −${15*counter('assassin')}`);}
  if(action==='sabotage')f.ops.sabotage={cycle:cyc,n:counter('sabotage')+1};
  if(action==='assassinate')f.ops.assassin={cycle:cyc,n:counter('assassin')+1};
  let dos=1,ok=true,heroRoll=0;
  if(!def.noTest){const goal=Math.max(1,Math.min(99,base.target+def.mod+relMod));let roll=(await new Roll('1d100').evaluate()).total;dos=degrees(roll,goal);ok=dos>0;
    if(!ok){const j=game.journal.get(jid),dd=clone(factionData(j));if(Number(dd.church?.rerolls)>0){dd.church.rerolls-=1;await saveFaction(jid,dd);const first=roll;roll=(await new Roll('1d100').evaluate()).total;dos=degrees(roll,goal);ok=dos>0;lines.push(`Акт веры: провал ${first}/${goal} переброшен.`);}}
    heroRoll=roll;lines.push(`${def.label}: ${base.label} ${base.target}${def.mod?` ${def.mod>0?'+':''}${def.mod}`:''}${relNotes.length?` (${relNotes.join(', ')})`:''} → ${roll}/${goal} — ${ok?`успех, ступеней ${dos}`:`провал, ступеней ${-dos}`}.`);}
  else lines.push(`${def.label}: без теста.`);
  if(CH.SUSPICIOUS_ACTIONS.includes(action)){const j=game.journal.get(jid),dd=clone(factionData(j)),r=CH.changeSuspicion(dd,1,def.label);if(r.lines.length){await saveFaction(jid,dd);lines.push(...r.lines);}}
  h.actedTurn=map.turn;if(def.perCycle)h.cycleUsed={...h.cycleUsed,[action]:cycleIndex(map)};
  if(def.every)h.lastUsed={...(h.lastUsed||{}),[action]:map.turn};
  if(def.perCycleCount){const c=h.cycleCount?.[action];h.cycleCount={...(h.cycleCount||{}),[action]:{cycle:cyc,n:(c?.cycle===cyc?c.n:0)+1}};}
  const wound=(n,why)=>{h.woundedUntil=map.turn+n;lines.push(`${h.name} ранен${why?` (${why})`:''} и пропустит ${n} ход(а).`);};
  let mapChanged=false,enemyChanged=false;
  if(ok){
    if(action==='scout'){h.scoutUntil=map.turn+1;const att=f.armies.find(a=>a.id===h.attached);if(att)att.scoutUntil=map.turn+1;
      const rad=2*(Number(map.vision)||3),near=new Set(within(g,h.hex,rad)),found=[];
      for(const j of participants(map,sceneId).filter(x=>x!==jid))for(const a of forceOf(j,sceneId).armies)if(a.ambush&&near.has(a.hex)){found.push(`«${a.name}» (${jidName(j)})`);f.revealed=[...(f.revealed||[]).filter(x=>x.armyId!==a.id),{armyId:a.id,until:map.turn+1}];}
      lines.push(`Зона видимости героя${att?` и «${att.name}»`:''} вдвое больше до конца следующего хода.${found.length?` Раскрыта засада: ${found.join(', ')}.`:''}`);}
    if(action==='whisper'){const sh=-(0.10+0.01*(dos-1));MM.armyMoraleShift(foeArmy,sh);const r=regionOfHex(map,foeArmy.hex);if(r){RO.addTaint(r,5);mapChanged=true;}
      lines.push(`«${foeArmy.name}»: мораль −${Math.round(-sh*100)}%${r?`; скверна «${r.name}» +5% (${RO.taintOf(r)}%)`:''}.`);enemyChanged=true;}
    if(action==='corrupt'){const u=MM.lowestMoraleUnit(foeArmy);if(!u)lines.push('В армии некого переманить.');else{
      const ur=(await new Roll('1d100').evaluate()).total+10;
      if(ur>heroRoll)lines.push(`«${u.name||'Отряд'}» устоял: ${ur} против ${heroRoll}.`);
      else{foeArmy.units=foeArmy.units.filter(x=>x!==u);const to=ownArmy||f.armies.find(a=>a.hex===h.hex);
        if(to)to.units.push({...u});else f.armies.push(army({name:`Перебежчики (${u.name||'отряд'})`,hex:h.hex,units:[{...u}]}));
        lines.push(`«${u.name||'Отряд'}» (${ur} против ${heroRoll}) переходит к вам.`);}enemyChanged=true;}}
    if(action==='uprising'){if(!region)lines.push('Герой не в регионе.');else{RO.addOrder(region,-30);RO.addTaint(region,5);mapChanged=true;lines.push(`«${region.name}»: порядок −30% (${RO.orderOf(region)}%), скверна +5% (${RO.taintOf(region)}%).`);}}
    if(action==='scrapcode'){const sh=0.05+0.01*(dos-1);for(const u of foeArmy.units)if(u.hp>0&&['vehicles','artillery'].includes(branchOf(u)))u.hp=Math.max(1,u.hp-Math.ceil((Number(u.maxHp)||1)*sh));
      const r=regionOfHex(map,foeArmy.hex);if(r){RO.addTaint(r,5);mapChanged=true;}lines.push(`«${foeArmy.name}»: техника теряет ${Math.round(sh*100)}% хитов${r?`; скверна «${r.name}» +5%`:''}.`);enemyChanged=true;}
    if(action==='signal'){const bonus=Number(f.ops.signalBonus)||0;if(bonus){lines.push(`Допрос пленных: +${bonus} ступ.`);delete f.ops.signalBonus;}
      const st=f.ops.signal||={};const r=signalProgress(map,st,dos+bonus);
      for(const m of r.measures)await deliverMeasurement(sceneId,map,jid,f,m,h.name,lines);if(!r.measures.length)lines.push(...r.lines);
      map.clocks={...(map.clocks||{}),awakening:Math.min(100,clockOf(map)+1)};mapChanged=true;}
    if(action==='purge'){const j=game.journal.get(jid),dd=clone(factionData(j));dd.church={...(dd.church||{}),faith:CH.faithOf(dd)-3};await saveFaction(jid,dd);
      const cj=game.journal.get(purgeChaos),cd=clone(factionData(cj)),b=Number(cd.chaosMechanics?.taintLevel)||0;cd.chaosMechanics={...(cd.chaosMechanics||{}),taintLevel:Math.max(0,b-50)};await saveFaction(purgeChaos,cd);
      lines.push(`Очищение: −3 веры (осталось ${CH.faithOf(dd)}); скверна Хаоса ${b} → ${cd.chaosMechanics.taintLevel}.`);}
    if(action==='stealSignal'){const vj=region.owner,vf=forceOf(vj,sceneId),vops={...(vf.ops||{})},vst={...(vops.signal||{})},n=Math.min(STEAL_SIGNAL,Math.max(0,Number(vst.dos)||0));
      if(!n)lines.push(`У «${jidName(vj)}» нет ступеней пеленга на текущем этапе — красть нечего.`);
      else{vst.dos-=n;vops.signal=vst;await saveForce(vj,sceneId,{ops:vops});const st=f.ops.signal||={};const r=signalProgress(map,st,n);
        lines.push(`Украдено ${n} ступ. пеленга у «${jidName(vj)}».`);for(const m of r.measures)await deliverMeasurement(sceneId,map,jid,f,m,h.name,lines);if(!r.measures.length)lines.push(...r.lines);
        await report('Против вас действовали',[`Кража данных: у вас пропало ${n} ступ. пеленга.`],whisperTo(vj));}}
    if(action==='explore'){const p=map.pois.find(x=>x.hex===h.hex);await applyExplore(map,jid,f,p,ownArmy,lines,sceneId);mapChanged=true;}
    if(action==='consecrate'){const MC=await import('../battle/scripts/mechanicus.mjs'),cyc=cycleIndex(map),j=game.journal.get(jid),data=clone(factionData(j));
      const have=Number(data.resources?.supplyPoints)||0;data.resources={...data.resources,supplyPoints:Math.round((have-MC.MECH_UPGRADE_COST)*100)/100};await saveFaction(jid,data);
      const i=ownArmy.units.indexOf(consecrateUnit);ownArmy.units[i]=MC.grantMechUpgrade(consecrateUnit,target.upgrade);
      h.consecrated={cycle:cyc,count:(h.consecrated?.cycle===cyc?h.consecrated.count:0)+1};
      lines.push(`«${consecrateUnit.name||'Отряд'}» освящён: ${MC.MECH_UPGRADE_BY_ID[target.upgrade].name} — ${MC.MECH_UPGRADE_BY_ID[target.upgrade].effect} Потрачено ${MC.MECH_UPGRADE_COST} снабжения; в цикле ${h.consecrated.count}/${MC.MECH_CYCLE_LIMIT}.`);}
    if(action==='surveyRegion'){const n=RE.surveyTurns(factionData(game.journal.get(jid))||{});h.survey={region:region.id,start:map.turn,ready:map.turn+n};
      lines.push(`${h.name} начинает изучать «${region.name}»: ${n} ход., готово к ходу ${h.survey.ready}. Всё это время герой стоит в регионе и ничего больше не делает.`);}
    if(action==='blessMad'){const lvl=Math.max(1,RE.madmenLevel(factionData(game.journal.get(jid))||{})),res=OM.rollOnTable(lvl);
      nearArmy.omen=OM.omenRecord(res,{turn:map.turn,until:cycleEnd(map,jid),source:'prophet'});
      if(OM.OMEN_EFFECTS[res.id]?.map?.mp)nearArmy.effects=[...(nearArmy.effects||[]),{kind:'mp',value:OM.OMEN_EFFECTS[res.id].map.mp,until:map.turn+1}];
      lines.push(`Знамение над «${nearArmy.name}»: ${OM.omenLine(nearArmy.omen)}`);}
    if(action==='curseMad'){const res=OM.rollOnTable(-1);foeArmy.omen=OM.omenRecord(res,{turn:map.turn,until:cycleEnd(map,target.jid),source:'curse'});
      lines.push(`Проклятие легло на «${foeArmy.name}» (${jidName(target.jid)}): ${OM.omenLine(foeArmy.omen)}`);enemyChanged=true;}
    if(action==='prophecy'){lines.push('Пророчество: ведущий даст правдивое, но смутное предупреждение.');
      await report(`${h.name}: Пророчество (ведущему)`,[`${jidName(jid)} просит пророчество. Дайте правдивое, но смутное предупреждение о будущем.`],game.users.filter(u=>u.isGM).map(u=>u.id));}
    if(action==='summonTribes'){const t=G.templateById('rel-savage-warriors');if(!t)lines.push('Шаблон «Дикие воины» не найден.');else{
      const {auxUnitFromTemplate}=await import('../battle/scripts/roster.mjs'),data=factionData(game.journal.get(jid))||{};
      ownArmy.units.push({...auxUnitFromTemplate(t,G.rosterKind(data)),id:foundry.utils.randomID(),name:t.name,img:t.img||'',status:'active',noAttrition:true});lines.push(`В «${ownArmy.name}» пришли «Дикие воины».`);}}
    if(action==='sabotage'||action==='psystrike'){const share=0.10+(action==='psystrike'?0.01:0.05)*(dos-1);bleed(foeArmy,share);lines.push(`«${foeArmy.name}» (${jidName(target.jid)}) теряет ${Math.round(share*100)}% хитов.`);enemyChanged=true;
      if(action==='sabotage'){const r=map.regions.find(x=>x.capital===foeArmy.hex);if(r){RO.addOrder(r,-20);mapChanged=true;lines.push(`Диверсия в городе «${r.name}»: порядок −20% (${RO.orderOf(r)}%).`);}}}
    if(action==='ambush'){ownArmy.ambush=true;ownArmy.order={type:'hold',path:[]};lines.push(`«${ownArmy.name}» в засаде: невидима чужим армиям и стоит на месте. Вошедший враг вступит в бой с засадой (она бьёт первой).`);}
    if(action==='mines'){const key=await heroKeyStat(h,def.skills);
      map.mines=[...(map.mines||[]).filter(m=>!(m.hex===target.hex&&m.jid===jid)),{hex:target.hex,jid,type:target.mineType,difficulty:key.value,strength:dos}];
      lines.push(`${target.mineType==='tank'?'Противотанковые':'Противопехотные'} мины заложены: сложность ${key.value} (${key.label}).`);mapChanged=true;}
    if(action==='build'){
      const j=game.journal.get(jid),data=clone(factionData(j)),plan=RE.buildPlan(data,target.building,{quick:true,costs:map.buildCosts,fortMult:G.dynastySlotFor(j)==='rt1'?2:1});
      const have=Number(data.resources?.supplyPoints)||0;
      if(plan.cost>have)lines.push(`Не хватает снабжения на постройку: нужно ${plan.cost}, есть ${have}.`);
      else{
        if(plan.cost){data.resources={...data.resources,supplyPoints:Math.round((have-plan.cost)*100)/100};await j.setFlag(MOD,'data',data);}
        if(plan.turns>0){region.construction={building:target.building,jid,readyTurn:map.turn+plan.turns,startTurn:map.turn};lines.push(`«${region.name}»: быстрая постройка — ${BUILD_CHOICES[target.building]} будет готова к ходу ${region.construction.readyTurn}. ${plan.lines.join('; ')}.`);}
        else{if(target.building==='fort')region.fortLevel=fortLevelOf(region)+1;else region.building=target.building;
          lines.push(`В «${region.name}» построено: ${BUILD_CHOICES[target.building]}${target.building==='fort'?` (уровень ${region.fortLevel})`:''}${plan.cost?`, −${plan.cost} снабжения`:''}.`);}
        mapChanged=true;}
    }
    if(action==='assassinate'){foeHero.woundedUntil=Math.max(foeHero.woundedUntil,map.turn+2);foeHero.attached='';lines.push(`${foeHero.name} (${jidName(target.jid)}) тяжело ранен на 2 хода.`);enemyChanged=true;}
    if(action==='inspire'){const sh=0.05+0.01*(dos-1);MM.armyMoraleShift(ownArmy,sh);lines.push(`«${ownArmy.name}»: мораль +${Math.round(sh*100)}% (в среднем ${MM.armyMorale(ownArmy)}%).`);}
    if(action==='heal'||action==='repair'){const sh=0.05+0.01*(dos-1),inf=action==='heal';
      healBy(ownArmy,u=>inf?branchOf(u)==='infantry':['vehicles','artillery'].includes(branchOf(u)),sh);lines.push(`«${ownArmy.name}»: ${inf?'пехота':'техника'} восстанавливает ${Math.round(sh*100)}% хитов.`);}
    if(action==='terror'){const sh=MM.terrorShare(dos);MM.armyMoraleShift(foeArmy,sh,{floor:MM.TERROR_FLOOR});lines.push(`«${foeArmy.name}» (${jidName(target.jid)}): мораль отрядов −${Math.round(-sh*100)}% (не ниже 50% максимума), сейчас в среднем ${MM.armyMorale(foeArmy)}%.`);enemyChanged=true;}
    if(action==='drive'){const v=armyMoveClass(ownArmy)==='heavy'||ownArmy.units.some(u=>u.hp>0&&branchOf(u)==='artillery')?1:2;ownArmy.effects=[...(ownArmy.effects||[]),{kind:'mp',value:v,until:map.turn+1}];lines.push(`«${ownArmy.name}» в следующий ход: +${v} очк. хода.`);}
    if(action==='agitate'){RO.addOrder(region,40);mapChanged=true;lines.push(`«${region.name}»: порядок +40% (${RO.orderOf(region)}%).`);
      if(!region.owner&&RO.orderOf(region)>=RO.ORDER_MAX){if(participants(map,sceneId).some(j=>j!==jid&&forceOf(j,sceneId).armies.some(a=>regionOfHex(map,a.hex)?.id===region.id&&a.units.length)))lines.push('В регионе враг — местные пока не решаются присягнуть.');else{region.owner=jid;lines.push(`Порядок 100%: «${region.name}» переходит к фракции.`);}}}
    if(action==='logistics'){const n=2+dos-1;await addSupply(jid,n);lines.push(`+${n} снабжения.`);}
    if(action==='recruit'){const data=clone(factionData(game.journal.get(jid))),b=G.barracksOf(data),opts=b.roster.map(e=>b.designs.find(d=>d.id===e.designId)).filter(Boolean);
      if(!opts.length)lines.push('Ростер армии пуст — вербовать некого.');else{const d=opts.sort((x,y)=>G.priceOf(data,G.templateById(x.templateId))-G.priceOf(data,G.templateById(y.templateId)))[0];ownArmy.units.push(G.unitFromDesign(data,d));lines.push(`В «${ownArmy.name}» пришёл отряд «${d.name}».`);}}
    if(action==='inventory'){const r=regionOfHex(map,h.hex);if(!r)lines.push('Герой не в регионе.');else{
      r.surveyed=[...new Set([...(r.surveyed||[]),jid])];if(r.notes)lines.push(`Опись «${r.name}»: ${r.notes}`);else lines.push(`Опись «${r.name}»: особых сведений нет.`);
      for(const p of (map.pois||[]).filter(x=>regionOfHex(map,x.hex)?.id===r.id&&!x.explored?.includes?.(jid))){if(!p.discovered.includes(jid))p.discovered.push(jid);await applyExplore(map,jid,f,p,ownArmy,lines,sceneId);}
      lines.push('Регион изучен — когда появятся уникальные постройки, здесь их можно будет открыть.');mapChanged=true;}}
    if(action==='requisition'){const data=clone(factionData(game.journal.get(jid))),b=G.barracksOf(data),opts=b.roster.map(e=>b.designs.find(d=>d.id===e.designId)).filter(d=>{const t=d&&G.templateById(d.templateId);return t&&!t.relation&&!t.specialist&&t.category!=='special';});
      if(!opts.length)lines.push('Нет базовых имперских проектов в ростере.');else{const d=opts.sort((x,y)=>G.priceOf(data,G.templateById(x.templateId))-G.priceOf(data,G.templateById(y.templateId)))[0];
        const all=G.allImprovements?G.allImprovements(G.templateById(d.templateId)):[];const full={...d,improvements:all.length?all:d.improvements};
        ownArmy.units.push(G.unitFromDesign(data,full));lines.push(`Имперская реквизиция: в «${ownArmy.name}» пришёл отряд «${d.name}»${all.length?' со всеми улучшениями':''}.`);}}
    if(action==='investigate'){const hexes=within(g,h.hex,2),set=new Set(hexes);f.scouted=[...f.scouted.filter(x=>!set.has(x.hex)),...hexes.map(x=>({hex:x,until:map.turn+1}))];
      const mines=(map.mines||[]).filter(m=>m.jid!==jid&&set.has(m.hex));for(const m of mines)m.revealedTo=[...new Set([...(m.revealedTo||[]),jid])];
      const others=participants(map,sceneId).filter(x=>x!==jid).flatMap(x=>forceOf(x,sceneId).heroes.filter(y=>set.has(y.hex)).map(y=>`${y.name} (${jidName(x)})`));
      const amb=[];for(const j of participants(map,sceneId).filter(x=>x!==jid))for(const a of forceOf(j,sceneId).armies)if(a.ambush&&set.has(a.hex)){amb.push(`«${a.name}»`);f.revealed=[...(f.revealed||[]).filter(x=>x.armyId!==a.id),{armyId:a.id,until:map.turn+1}];}
      lines.push(`Расследование: мин — ${mines.length}${mines.length?` (гексы ${mines.map(m=>m.hex).join(', ')})`:''}; чужие герои — ${others.length?others.join(', '):'нет'}${amb.length?`; засады — ${amb.join(', ')}`:''}.`);if(mines.length)mapChanged=true;}
    if(action==='arrest'){const r=await arrestContest(h,foeHero);lines.push(...r.lines);
      if(r.margin>0){const n=Math.min(5,2+Math.floor(r.margin/2));foeHero.arrestedUntil=map.turn+n;foeHero.attached='';lines.push(`${foeHero.name} (${jidName(target.jid)}) арестован на ${n} ход(а).`);}
      else{h.restUntil=map.turn+1;lines.push(`${foeHero.name} вырвался; ${h.name} 1 ход восстанавливается.`);}enemyChanged=true;}
    if(action==='arrest'||action==='investigate'){const caught=await catchSpies(map,sceneId,jid,h);lines.push(...caught);}
    if(action==='interrogate'){f.ops.signalBonus=1;lines.push('Пленные разговорились: следующий «Пеленг сигнала» фракции получит +1 ступень.');}
    if(action==='excavate'){h.dig={hex:h.hex,ready:map.turn+2};h.order={type:'hold',path:[]};lines.push(`Раскопки в гексе ${h.hex}: готово к ходу ${h.dig.ready}. Всё это время герой стоит на месте.`);}
    if(action==='duel'){const sc=await duelScene(map,jid,h,target.jid,foeHero);lines.push(`Дуэль: ${h.name} против ${foeHero.name} (${jidName(target.jid)}). Сцена «${sc?.name||'дуэль'}» — карту рисует ведущий, бой по правилам игры.`);enemyChanged=true;}
    if(action==='marksman'){if(dos>3){foeHero.woundedUntil=Math.max(foeHero.woundedUntil,map.turn+2);foeHero.attached='';lines.push(`${foeHero.name} (${jidName(target.jid)}) тяжело ранен (выбыл на 2 хода).`);}
      else{foeHero.lightUntil=Math.max(Number(foeHero.lightUntil)||0,map.turn+2);lines.push(`${foeHero.name} (${jidName(target.jid)}) ранен: −20 ко всем действиям на 2 хода.`);}enemyChanged=true;}
    if(action==='caravan'){const n=3+dos-1;await addSupply(jid,n);lines.push(`Караван из «${region.name}»: +${n} снабжения.`);}
    if(action==='breakthrough'){ownArmy.breakUntil=map.turn;lines.push(`«${ownArmy.name}» в следующий ход платит 1 очко за любую местность.`);}
    if(action==='litany'){ownArmy.buffs={...(ownArmy.buffs||{}),litany:true};lines.push(`«${ownArmy.name}»: в следующей битве не бежит и +10% морали.`);}
    if(action==='airDrop'){const n=3+dos-1;ownArmy.buffs={...(ownArmy.buffs||{}),airDrop:n};lines.push(`«${ownArmy.name}»: в следующей битве ${n} отр. можно высадить в любую часть карты.`);}
    if(action==='storm'){if(stormFort){const b=fortLevelOf(stormFort);stormFort.fortLevel=Math.max(1,b-1);mapChanged=true;lines.push(`Штурм «${stormFort.name}» (${jidName(stormFort.owner)}): укрепление ${b} → ${fortLevelOf(stormFort)}.`);}
      else{ownArmy.buffs={...(ownArmy.buffs||{}),storm:true};lines.push(`«${ownArmy.name}»: +10% урона в следующей битве.`);}}
    if(action==='spyNet'){h.spy={...spyTarget,since:map.turn};h.attached='';h.order={type:'hold',path:[]};h.hex=target.hex;
      lines.push(`${h.name} внедрён в ${spyTarget.armyId?'армию':'город'} «${spyTarget.name}» (${jidName(spyTarget.jid)}). Фракция видит её состав и передвижения, пока шпиона не найдут.`);}
    if(action==='rescue'){const CV=await import('./convoy.mjs');CV.freeConvoy(map,rescueConvoy.id);mapChanged=true;lines.push(`Колонна пленных Хаоса (${rescueConvoy.value} жертв) освобождена.`);rescueConvoy.freed=true;}
  }else{
    if((action==='sabotage'||action==='ambush'||action==='stealSignal')&&dos<=-3)wound(2,action==='ambush'?'засада сорвалась':action==='stealSignal'?'кража сорвалась':'диверсия сорвалась');
    if(action==='assassinate'&&dos<=-2)wound(2,'покушение сорвалось');
    if(action==='psystrike'){const n=(await new Roll('1d10').evaluate()).total,ph=phenomenonFor(n);lines.push(`Психический феномен (${n}): «${ph.label}» — ${ph.text}`);
      if(ph.id==='whisper')h.lightUntil=map.turn+2;if(ph.id==='backlash')h.woundedUntil=map.turn+1;if(ph.id==='storm')h.woundedUntil=map.turn+2;
      if(ph.id==='howl'&&ownArmy)MM.armyMoraleShift(ownArmy,-0.10);if(ph.id==='shadows'&&ownArmy)bleed(ownArmy,0.05);
      if(['rift','storm'].includes(ph.id)&&region){RO.addTaint(region,5);mapChanged=true;}}
  }
  // «Освободить пленных»: герой погибает при любом исходе и возвращается на главную базу через 5 ходов (своё правило).
  if(action==='rescue'){const base=map.regions.find(r=>r.owner===jid&&r.building==='base');h.woundedUntil=Math.max(Number(h.woundedUntil)||0,map.turn+5);h.attached='';h.order={type:'hold',path:[]};
    if(base)h.hex=base.capital;lines.push(`${h.name} погиб в схватке с конвоем и вернётся${base?` на базу «${base.name}»`:''} к ходу ${h.woundedUntil}.`);
    if(rescueConvoy.freed)await report(`${jidName(rescueConvoy.jid)}: пленные освобождены`,[`Колонну пленных (${rescueConvoy.value} жертв) освободил герой ${jidName(jid)}.`],whisperTo(rescueConvoy.jid));}
  lines.push(...holyFor(map,jid,f.heroes));if(enemy){const l=holyFor(map,target.jid,enemy.heroes);if(l.length){enemyChanged=true;lines.push(...l);}}
  await saveForce(jid,sceneId,{heroes:f.heroes,armies:f.armies,signal:f.signal,keys:f.keys,scouted:f.scouted,pendingSignal:f.pendingSignal||[],ops:f.ops,revealed:f.revealed||[]});
  if(enemyChanged&&enemy)await saveForce(target.jid,sceneId,{armies:enemy.armies,heroes:enemy.heroes});
  if(mapChanged)await saveMap(scene,map);
  await refreshIntel(sceneId);
  await report(`${h.name}: ${def.label}`,lines,whisperTo(jid));
  if(enemyChanged&&ok)await report('Против вас действовали',[`${def.label}: ${lines.at(-1)}`],whisperTo(target.jid));
}};

export {orbitFleetList,exportMap,BUILDINGS,sizeBucket,cycleIncome,armySize,runRequest as runStrategyRequest,handlers as strategyHandlers,saveForce,saveMap,needMap,whisperTo,report,factionData,cycleIndex,ROLES,ACTIONS,BUILD_CHOICES,POI_TYPES};

// ---------- орбита ----------
/** Система планеты для фракции: выбранная ведущим или текущая система её маршрута. */
const linkOf=(map,jid)=>{const o=orbitOf(map);if(o.links?.[jid])return o.links[jid];return (factionData(game.journal.get(jid)).route||[]).find(n=>n.status==='current')?.id||'';};
/** Флоты фракций, стоящие в системе планеты (не в варпе), с числом целых кораблей. */
function orbitFleetList(map,ids){
  const out=[];
  for(const jid of ids){const data=factionData(game.journal.get(jid)),node=linkOf(map,jid);if(!node)continue;
    for(const f of fleetsOf(data)){if(f.location!==node||f.transit)continue;
      const ships=shipsOf(data).filter(s=>s.fleetId===f.id&&!s.hulk&&!s.transit).length;if(ships)out.push({id:f.id,jid,name:f.name,ships});}}
  return out;
}
async function withOrbit(sceneId,fn,{intel=false}={}){
  const {scene,map}=needMap(sceneId);syncFleets(map,orbitFleetList(map,participants(map,scene.id)));
  const r=await fn(map,scene);await saveMap(scene,map);if(intel)await refreshIntel(scene.id);return r;
}
const ownFleet=(map,jid,fleetId,user)=>{const e=orbitOf(map).fleets[fleetId];if(!e)throw new Error('Флот не на орбите этой планеты.');if(!user.isGM&&e.jid!==jid)throw new Error('Это не ваш флот.');return e;};
handlers.orbitSync={gm:true,async run({sceneId}){await withOrbit(sceneId,()=>{});}};
handlers.orbitOrder={member:true,async run({sceneId,jid,fleetId,to=''},user){await withOrbit(sceneId,map=>{ownFleet(map,jid,fleetId,user);orderFleet(map,fleetId,to);});}};
handlers.orbitStance={member:true,async run({sceneId,jid,fleetId,stance},user){await withOrbit(sceneId,map=>{const e=ownFleet(map,jid,fleetId,user);if(!STANCES[stance])throw new Error('Неизвестная позиция.');e.stance=stance;});}};
handlers.orbitScan={member:true,async run({sceneId,jid,fleetId},user){
  const res=await withOrbit(sceneId,map=>{const e=ownFleet(map,jid,fleetId,user),sc=scanHexes(map,fleetId),shift=RE.scanShift(factionData(game.journal.get(e.jid))||{});return {...sc,until:Math.max(map.turn+1,sc.until+shift),shift,fjid:e.jid,name:e.name};});
  const f=forceOf(res.fjid,sceneId);await saveForce(res.fjid,sceneId,{scouted:[...f.scouted,...res.hexes.map(hex=>({hex,until:res.until}))]});
  await refreshIntel(sceneId);
  await report(`${jidName(res.fjid)}: скан с орбиты`,[`${res.name} просканировал поверхность: туман снят до конца хода ${res.until}.${res.shift>0?' Астропаты продлили скан на ход.':res.shift<0?' Искажение сигналов: скан короче на ход.':''}`],whisperTo(res.fjid));
}};
/** Разделить флот на орбите: выбранные корабли уходят в новый флот в том же секторе. */
handlers.orbitSplit={member:true,async run({sceneId,jid,fleetId,shipIds=[],name},user){
  const {map}=needMap(sceneId),e=ownFleet(map,jid,fleetId,user);if(e.engaged)throw new Error('Флот в бою.');
  const j=game.journal.get(e.jid),data=clone(factionData(j)),src=fleetsOf(data).find(f=>f.id===fleetId);if(!src)throw new Error('Флот не найден.');
  const left=shipsOf(data).filter(s=>s.fleetId===fleetId&&!shipIds.includes(s.id));if(!left.length)throw new Error('Во флоте должен остаться хотя бы один корабль.');
  const nf=createFleet(data,{name:name||`${src.name} (звено)`,location:src.location});transferShips(data,shipIds,nf.id);
  await j.setFlag(MOD,'data',data);
  const {scene,map:m2}=needMap(sceneId);syncFleets(m2,orbitFleetList(m2,participants(m2,scene.id)),{[nf.id]:e.region});await saveMap(scene,m2);
}};
/** Объединить флоты одной фракции в одном секторе. */
handlers.orbitMerge={member:true,async run({sceneId,jid,fleetId,intoId},user){
  const {map}=needMap(sceneId),a=ownFleet(map,jid,fleetId,user),b=ownFleet(map,jid,intoId,user);
  if(a.jid!==b.jid||a.region!==b.region)throw new Error('Объединять можно свои флоты в одном секторе.');if(a.engaged||b.engaged)throw new Error('Флот в бою.');
  const j=game.journal.get(a.jid),data=clone(factionData(j));transferShips(data,shipsOf(data).filter(s=>s.fleetId===fleetId).map(s=>s.id),intoId);
  await j.setFlag(MOD,'data',data);await withOrbit(sceneId,()=>{});
}};
handlers.orbitPlace={gm:true,async run({sceneId,fleetId,regionId}){await withOrbit(sceneId,map=>{const e=orbitOf(map).fleets[fleetId];if(!e)throw new Error('Флот не на орбите.');e.region=regionId||'';e.order='';});}};
handlers.orbitSector={gm:true,async run({sceneId,regionId,jid=''}){await withOrbit(sceneId,map=>{const o=orbitOf(map);if(jid)o.sectors[regionId]=jid;else delete o.sectors[regionId];});}};
handlers.orbitBattle={gm:true,async run({sceneId,battleId,winner=''}){
  const out=await withOrbit(sceneId,map=>{const r=orbitBattleResult(map,battleId,winner);orbitOf(map).battles=orbitOf(map).battles.filter(b=>b.status==='pending');return r;});
  await ChatMessage.create({content:`<div class="kor-strat-chat"><h3>Бой на орбите</h3><p>${winner?`Сектор за ${esc(jidName(winner))}.`:'Ничья — флоты остаются.'}${out.left.length?` Покинули орбиту: ${out.left.length} флот.`:''}</p></div>`});
}};
handlers.orbitSettings={gm:true,async run({sceneId,links,scanCooldown,scanDuration,chain}){await withOrbit(sceneId,map=>{const o=orbitOf(map);
  if(links)o.links={...o.links,...links};if(scanCooldown!=null)o.scanCooldown=Math.max(1,Number(scanCooldown)||1);if(scanDuration!=null)o.scanDuration=Math.max(1,Number(scanDuration)||1);if(chain!=null)o.chain=!!chain;});}};

// ---------- финал ----------
handlers.finale={gm:true,async run({sceneId,opened,give,drop,killedBy}){
  const {scene,map}=needMap(sceneId),fin=finaleOf(map),tomb=secretOf(map).tomb;
  if(killedBy){heroesKilled(map,killedBy);await saveMap(scene,map);await ChatMessage.create({content:`<div class="kor-strat-chat"><h3>Бой в склепе</h3><p>Герои в склепе погибли. Артефакт у «${esc(jidName(killedBy))}»: они выйдут, если их армия удержит точку ${2} хода.</p></div>`});return;}
  if(opened!=null){fin.opened=!!opened;if(fin.opened&&!fin.artifact&&tomb>=0)fin.artifact={hex:tomb,carrier:null};
    await ChatMessage.create({content:`<div class="kor-strat-chat"><h3>${fin.opened?'Склеп вскрыт':'Склеп запечатан'}</h3><p>${fin.opened?'Склеп пробудился и глушит эфир: высадка и взлёт с посадочных площадок в его регионе и соседних невозможны. С главной базы улететь можно всегда.':'Помехи склепа сняты.'}</p></div>`});}
  if(give){fin.artifact={...(fin.artifact||{}),carrier:{jid:give.jid,kind:give.kind==='hero'?'hero':'army',id:give.id}};}
  if(drop!=null){const forces=participants(map,scene.id).map(jid=>({jid,...forceOf(jid,scene.id)}));const h=Number(drop)>=0?Number(drop):artifactHex(map,forces);fin.artifact={hex:h,carrier:null};}
  await saveMap(scene,map);
}};
handlers.evacuate={member:true,async run({sceneId,jid}){
  const {scene,map}=needMap(sceneId),forces=participants(map,scene.id).map(j=>({jid:j,...forceOf(j,scene.id)}));
  const why=canEvacuate(map,forces,jid);if(why)throw new Error(why);
  const fin=finaleOf(map);fin.evacuated={jid,turn:map.turn};await saveMap(scene,map);
  await ChatMessage.create({content:`<div class="kor-strat-chat"><h3>Артефакт вывезен!</h3><p>${esc(jidName(jid))} подняли артефакт на орбиту на ходу ${map.turn}. Гонка окончена.</p></div>`});
}};
