// Армии (флоты) династии: отдельные корабли со своим состоянием, переброска, варп-переходы,
// ремонт и глобальный ход. Чистые функции над данными фракции.
import {shipyardOf,computeDesign,HULL_BY_ID,navyRepairDelta,COMPONENT_BY_ID,qualityOptions,copyDesign} from './ships.mjs';
import {relationOf,writeOffCount,mechRepairMult} from './relations.mjs';
import {shipName} from './ship-names.mjs';

export const SHIP_STATES={ok:'Исправен',damaged:'Повреждён',destroyed:'Уничтожен',unpowered:'Обесточен',depressurised:'Разгерметизирован',fire:'Пожар'};
export const RESERVE_HEAL=0.01;
export const DEFAULT_FLEET_SETTINGS={crewRating:30,warpTurns:1,repairOutside:75,repairStep:10,repairCostPercent:1};
const uid=()=>(globalThis.crypto?.randomUUID?.()||`fl-${Date.now()}-${Math.random().toString(36).slice(2)}`);
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));

export function fleetSettings(data){return {...DEFAULT_FLEET_SETTINGS,...(data?.shipyard?.fleetSettings||{})};}
/** Рейтинг экипажа корабля: личный (ведущий) или базовый рейтинг фракции. */
export function crewRating(data,ship){
  if(Number.isFinite(Number(ship?.crewRating))&&ship?.crewRating!==null&&ship?.crewRating!=='')return Number(ship.crewRating);
  // Профили противников несут свою искусность экипажа из книги.
  const design=data?.shipyard?.designs?.find(d=>d.id===ship?.designId),hull=HULL_BY_ID[design?.hullId];
  return hull?.crewRating??fleetSettings(data).crewRating;
}

const yard=data=>{data.shipyard={...shipyardOf(data),...(data.shipyard||{})};data.shipyard.ships??=[];data.shipyard.fleets??=[];return data.shipyard;};
export const shipsOf=data=>data?.shipyard?.ships||[];
export const fleetsOf=data=>data?.shipyard?.fleets||[];

/** Максимальная прочность конкретного корабля по его проекту. */
export function shipMax(data,ship){
  const y=shipyardOf(data),design=y.designs.find(d=>d.id===ship.designId);
  return design?computeDesign(design,y).stats?.hull||1:1;
}
export function newShip(data,design,index,taken=null){
  const calc=computeDesign(design,shipyardOf(data));
  const names=taken||new Set(shipsOf(data).map(s=>s.name)),name=shipName(names);names.add(name);
  return {id:uid(),designId:design.id,name,fleetId:null,hull:calc.stats?.hull||1,crew:100,morale:calc.stats?.morale??100,
    components:{},crippled:false,hulk:false,repairing:false,transit:null,crewRating:null};
}
/** Привести число кораблей к количеству ростера: недостающие встают в резерв, лишние снимаются из резерва. */
export function syncInstances(data){
  const y=yard(data);
  for(const entry of y.roster){
    const design=y.designs.find(d=>d.id===entry.designId);if(!design)continue;
    let mine=y.ships.filter(s=>s.designId===design.id);
    let next=mine.reduce((n,s)=>Math.max(n,Number(String(s.name).match(/-(\d+)$/)?.[1])||0),0);const taken=new Set(y.ships.map(s=>s.name));
    while(mine.length<entry.count){const s=newShip(data,design,++next,taken);y.ships.push(s);mine.push(s);}
    if(mine.length>entry.count){
      const surplus=mine.length-entry.count;
      const order=[...mine].sort((a,b)=>(a.fleetId?1:0)-(b.fleetId?1:0)||(a.hull-b.hull)).slice(0,surplus).map(s=>s.id);
      y.ships=y.ships.filter(s=>!order.includes(s.id));
    }
  }
  const valid=new Set(y.roster.map(r=>r.designId));
  y.ships=y.ships.filter(s=>valid.has(s.designId));
  return y.ships;
}

// --- армии ---
export function createFleet(data,{name,location=''}){
  const y=yard(data);const fleet={id:uid(),name:String(name||'').trim().slice(0,80)||`Флотилия ${y.fleets.length+1}`,location,transit:null,notes:''};
  y.fleets.push(fleet);return fleet;
}
export function renameFleet(data,fleetId,name){const f=fleetOf(data,fleetId);f.name=String(name||'').trim().slice(0,80)||f.name;}
export function fleetOf(data,id){const f=yard(data).fleets.find(x=>x.id===id);if(!f)throw new Error('Армия не найдена.');return f;}
export function deleteFleet(data,fleetId){
  const y=yard(data);fleetOf(data,fleetId);
  for(const s of y.ships)if(s.fleetId===fleetId){s.fleetId=null;s.transit=null;}
  y.fleets=y.fleets.filter(f=>f.id!==fleetId);
}
const locationOf=(data,fleetId)=>fleetId?fleetsOf(data).find(f=>f.id===fleetId)?.location||'':'';
/** Перевод кораблей. Между разными системами корабли уходят в варп на N глобальных ходов. */
export function transferShips(data,shipIds,toFleetId,{turns}={}){
  const y=yard(data);if(toFleetId)fleetOf(data,toFleetId);
  const moving=y.ships.filter(s=>shipIds.includes(s.id));
  if(!moving.length)throw new Error('Не выбраны корабли.');
  const target=fleetsOf(data).find(f=>f.id===toFleetId);
  if(target?.transit)throw new Error('Армия в варп-переходе: дождитесь прибытия.');
  const out={instant:0,warp:0};
  for(const s of moving){
    if(s.hulk)throw new Error(`${s.name} — остов и не может перемещаться.`);
    if(s.transit)throw new Error(`${s.name} уже в варп-переходе.`);
    const from=locationOf(data,s.fleetId),to=locationOf(data,toFleetId);
    if(toFleetId&&!s.fleetId&&s.resting)throw new Error(`${s.name} отдыхает в резерве до следующего глобального хода.`);
    if(!toFleetId){if(s.fleetId)s.resting=true;s.fleetId=null;out.instant++;}
    else if(!s.fleetId||from===to||!from||!to){s.fleetId=toFleetId;out.instant++;}
    // В другую систему — через резерв: корабль уходит в варп и прибывает к нужному флоту через глобальный ход.
    else{s.transit={toFleetId,turnsLeft:Math.max(1,Math.trunc(Number(turns??1)||1))};s.fleetId=null;out.warp++;}
  }
  return out;
}
/** Перебросить N кораблей проекта: сначала самые целые. */
export function pickShips(data,{fromFleetId=null,designId,count}){
  const pool=shipsOf(data).filter(s=>(s.fleetId||null)===(fromFleetId||null)&&!s.transit&&!s.hulk&&(!designId||s.designId===designId)).sort((a,b)=>b.hull-a.hull);
  const n=Math.trunc(Number(count)||0);if(n<1)throw new Error('Укажите число кораблей.');
  if(n>pool.length)throw new Error(`Доступно только ${pool.length}.`);
  return pool.slice(0,n).map(s=>s.id);
}
/** Варп-переход армии в другую систему пути. */
export function moveFleet(data,fleetId,location,{turns}={}){
  const f=fleetOf(data,fleetId);
  if(f.transit)throw new Error('Армия уже в варп-переходе.');
  if(!location||location===f.location)throw new Error('Выберите другую систему.');
  f.transit={to:location,turnsLeft:Math.max(1,Math.trunc(Number(turns??fleetSettings(data).warpTurns)||1))};
}

// --- ремонт ---
export const isStation=(data,location)=>{const node=(data.route||[]).find(n=>n.id===location);return !!node&&['supply','start'].includes(node.status);};
export function repairPlan(data,ship){
  const s=fleetSettings(data),max=shipMax(data,ship),station=isStation(data,locationOf(data,ship.fleetId));
  const cap=station?max:Math.floor(max*s.repairOutside/100);
  const y=shipyardOf(data),design=y.designs.find(d=>d.id===ship.designId);
  const pct=s.repairCostPercent+navyRepairDelta(relationOf(data,'navy').level);
  const cost=Math.ceil((design?computeDesign(design,y).supplyCost:0)*pct/100*mechRepairMult(data)-1e-9);
  const step=Math.max(1,Math.ceil(max*s.repairStep/100));
  const damaged=Object.values(ship.components||{}).some(v=>['damaged','unpowered','depressurised','fire'].includes(v));
  const destroyed=Object.values(ship.components||{}).some(v=>v==='destroyed');
  const needs=ship.hull<cap||damaged||(station&&destroyed)||(station&&(ship.crew<100||ship.morale<100));
  return {max,cap,station,cost,pct,step,needs,turns:Math.max(0,Math.ceil((cap-ship.hull)/step)),damaged,destroyed};
}
export function setRepairing(data,shipIds,on){
  const y=yard(data);
  for(const s of y.ships.filter(x=>shipIds.includes(x.id))){
    if(s.hulk)throw new Error(`${s.name} — остов; его восстановление решает ведущий.`);
    if(on&&!repairPlan(data,s).needs)continue;
    s.repairing=!!on;
  }
}
/** Один глобальный ход ремонта корабля. Возвращает строку отчёта или null. */
function repairTick(data,ship){
  const plan=repairPlan(data,ship);
  if(!plan.needs){ship.repairing=false;return null;}
  const have=Number(data.resources?.supplyPoints)||0;
  if(plan.cost>have)return `${ship.name}: ремонт остановлен — нужно ${plan.cost} снабжения, есть ${have}.`;
  data.resources={...(data.resources||{}),supplyPoints:Math.round((have-plan.cost)*100)/100};
  const before=ship.hull;ship.hull=Math.min(plan.cap,Math.max(ship.hull,ship.hull+plan.step));
  if(ship.hull>0)ship.crippled=false;
  for(const [k,v] of Object.entries(ship.components||{})){if(['damaged','unpowered','depressurised','fire'].includes(v))ship.components[k]='ok';if(v==='destroyed'&&plan.station)ship.components[k]='ok';}
  if(plan.station){ship.crew=clamp(ship.crew+10,0,100);ship.morale=clamp(ship.morale+10,0,100);}
  if(!repairPlan(data,ship).needs)ship.repairing=false;
  return `${ship.name}: прочность ${before} → ${ship.hull}${plan.station?' (станция снабжения)':` (вне станции, предел ${plan.cap})`}, −${plan.cost} снабжения.`;
}
/** Глобальный ход фракции: варп-переходы, ремонт, восстановление главного корабля (Линейный флот +3). */
export function processGlobalTurn(data,{turn=null}={}){
  const y=yard(data),lines=[];
  if(turn!=null){const r=mainShipRestore(data,turn);if(r)lines.push(r);}
  for(const f of y.fleets){
    if(!f.transit)continue;
    f.transit.turnsLeft--;
    if(f.transit.turnsLeft<=0){f.location=f.transit.to;f.transit=null;const node=(data.route||[]).find(n=>n.id===f.location);lines.push(`${f.name} вышла из варпа: ${node?.name||'система'}.`);}
    else lines.push(`${f.name} в варпе: осталось ходов ${f.transit.turnsLeft}.`);
  }
  for(const s of y.ships){
    if(!s.transit)continue;
    s.transit.turnsLeft--;
    if(s.transit.turnsLeft<=0){const target=y.fleets.find(f=>f.id===s.transit.toFleetId);s.fleetId=target?.id||null;s.transit=null;lines.push(`${s.name} прибыл${target?` в «${target.name}»`:' в резерв'}.`);}
  }
  for(const s of y.ships){if(s.repairing&&!s.transit){const line=repairTick(data,s);if(line)lines.push(line);}}
  // Резерв: бесплатно +1% прочности, +1 экипажа и духа; отдых заканчивается.
  let healed=0,rested=0;
  for(const s of y.ships){if(s.fleetId||s.transit||s.hulk)continue;
    if(s.resting){delete s.resting;rested++;}
    const max=shipMax(data,s);let ch=false;
    if(s.hull<max){s.hull=Math.min(max,s.hull+Math.max(1,Math.ceil(max*RESERVE_HEAL)));if(s.hull>0)s.crippled=false;ch=true;}
    if(s.crew<100){s.crew=Math.min(100,s.crew+1);ch=true;}if(s.morale<100){s.morale=Math.min(100,s.morale+1);ch=true;}
    if(ch)healed++;}
  if(healed)lines.push(`Резерв флота: восстанавливаются ${healed} кор. (+1%).`);if(rested)lines.push(`Резерв флота: ${rested} кор. отдохнули и готовы.`);
  return lines;
}

// --- итоги боя ---
/** Записать состояние корабля после космической битвы. lost — корабль погиб (взрыв) и снимается с ростера. */
/** Пополнить боезапас и авиакрыло корабля (решение ведущего после тестов приобретения). */
export function rearmShip(ship){delete ship.ammo;delete ship.loaded;delete ship.wing;delete ship.consumed;return ship;}
export function applyBattleState(data,shipId,state,{by='Космическая битва'}={}){
  const y=yard(data),ship=y.ships.find(s=>s.id===shipId);if(!ship)return null;
  if(state.lost){
    if(y.mainShipId===shipId&&!y.mainRestored)y.mainLost={snapshot:structuredClone(ship)};
    y.ships=y.ships.filter(s=>s.id!==shipId);
    const entry=y.roster.find(r=>r.designId===ship.designId);
    if(entry){entry.count=Math.max(0,entry.count-1);entry.log=[{at:new Date().toISOString(),delta:-1,reason:`${ship.name}: ${state.reason||'потерян в бою'}`,by,cost:0},...(entry.log||[])].slice(0,50);}
    return {lost:true};
  }
  for(const k of ['hull','crew','morale','crippled','hulk'])if(state[k]!==undefined)ship[k]=state[k];
  if(state.components)ship.components={...state.components};
  // Боезапас: торпеды, нова-снаряды, мины, авиакрыло и использованные одноразовые узлы.
  for(const k of ['ammo','loaded','wing','consumed'])if(state[k]!==undefined)ship[k]=structuredClone(state[k]);
  return ship;
}

// --- представление ---
export function shipStatus(data,ship){
  const max=shipMax(data,ship);
  const bad=Object.entries(ship.components||{}).filter(([,v])=>v!=='ok').map(([k,v])=>({uid:k,state:v,label:SHIP_STATES[v]||v}));
  return {max,pct:Math.round(100*Math.max(0,ship.hull)/max),bad,crewRating:crewRating(data,ship)};
}
export function fleetView(data,{isGM=false}={}){
  const y=shipyardOf(data),ships=shipsOf(data),route=data.route||[];
  const designName=id=>y.designs.find(d=>d.id===id)?.name||'—';
  const shipCard=s=>{const st=shipStatus(data,s),plan=repairPlan(data,s);return {...s,designName:designName(s.designId),hullName:HULL_BY_ID[y.designs.find(d=>d.id===s.designId)?.hullId]?.name||'',...st,
    status:s.hulk?'Остов':s.crippled?'Полуразрушен':s.transit?`В варпе, ходов: ${s.transit.turnsLeft}`:s.repairing?`Ремонт: ещё ≈${plan.turns} ход.`:'',
    canRepair:plan.needs&&!s.hulk,repairCost:plan.cost,repairCap:plan.cap,isMain:data.shipyard?.mainShipId===s.id,navyLoan:!!y.designs.find(d=>d.id===s.designId)?.navyLoan};};
  const group=list=>{const by={};for(const s of list)(by[s.designId]??=[]).push(s);return Object.entries(by).map(([designId,items])=>({designId,name:designName(designId),count:items.length,
    damaged:items.filter(s=>s.hull<shipMax(data,s)).length,ships:items.map(shipCard)}));};
  const fleets=fleetsOf(data).map(f=>{const list=ships.filter(s=>s.fleetId===f.id);return {...f,locationName:route.find(n=>n.id===f.location)?.name||'не указана',
    station:isStation(data,f.location),transitName:f.transit?route.find(n=>n.id===f.transit.to)?.name:'',count:list.length,groups:group(list),
    power:list.reduce((n,s)=>{const d=y.designs.find(x=>x.id===s.designId);return n+(d?computeDesign(d,y).combatPower:0);},0)};});
  const reserve=ships.filter(s=>!s.fleetId&&!s.transit);
  const transit=ships.filter(s=>s.transit).map(shipCard);
  return {fleets,reserve:{count:reserve.length,groups:group(reserve)},transit,settings:fleetSettings(data),
    routeNodes:route.map(n=>({id:n.id,name:n.name,station:['supply','start'].includes(n.status)})),
    targets:[{id:'',name:'Резерв'},...fleetsOf(data).map(f=>({id:f.id,name:f.name}))],totalShips:ships.length,isGM,
    navy:navyView(data),writeOff:(()=>{const n=Number(data.shipyard?.writeOff?.need)||0;return n?{need:n,ships:ships.filter(s=>!s.transit).map(s=>({id:s.id,name:s.name,designName:designName(s.designId)}))}:null;})()};
}

// --- Линейный флот и Космодесант ---
function navyView(data){
  const l=relationOf(data,'navy').level,y=data.shipyard||{};
  return {level:l,elite:l>=3,loan:l>=2,repairDelta:navyRepairDelta(l),loanCount:loanShips(data).length,loanLimit:LOAN_LIMIT,
    profiles:Object.values(HULL_BY_ID).filter(h=>h.npc&&!h.relation).map(h=>({id:h.id,name:h.name})),
    restore:y.mainShipId&&l>=3?(y.mainRestored?'Восстановление главного корабля уже использовано.':y.mainDownAt!=null?`Главный корабль будет восстановлен на глобальном ходу ${y.mainDownAt+RESTORE_TURNS}.`:'Если главный корабль погибнет, флот один раз восстановит его через цикл.'):''};
}
export const RESTORE_TURNS=10;
/** Главный корабль династии (корабль игроков). */
export function setMainShip(data,shipId){const y=yard(data);if(shipId&&!y.ships.some(s=>s.id===shipId))throw new Error('Корабль не найден.');y.mainShipId=shipId||null;return y.mainShipId;}
export const mainShipOf=data=>{const y=data?.shipyard;return y?.mainShipId?(y.ships||[]).find(s=>s.id===y.mainShipId)||null:null;};
/** «Элита Коронуса»: копия проекта с узлами высшего качества, экипаж 60. */
export function makeElite(data,shipId,{notes=''}={}){
  const y=yard(data),ship=y.ships.find(s=>s.id===shipId);if(!ship)throw new Error('Корабль не найден.');
  if(relationOf(data,'navy').level<3)throw new Error('«Элита Коронуса» — при отношениях с Линейным флотом +3.');
  const old=y.designs.find(d=>d.id===ship.designId);if(!old)throw new Error('Проект корабля не найден.');
  let design=old;
  if(!old.elite){
    design=copyDesign(data,old.id,'Линейный флот',{isGM:true});design.name=`${old.name} — Элита Коронуса`.slice(0,120);design.elite=true;
    for(const row of design.components){const c=COMPONENT_BY_ID[row.componentId];if(!c)continue;const opt=qualityOptions(c,'best');if(!opt.count)continue;
      const prefer=['damage','range','strength','power','space'].filter(k=>opt.options[k]);const pick=[...prefer,...Object.keys(opt.options)].filter((k,i,a)=>a.indexOf(k)===i).slice(0,opt.count);
      row.quality={level:'best',pick,morale:5};}
    const from=y.roster.find(r=>r.designId===old.id);
    if(from){from.count=Math.max(0,from.count-1);from.log=[{at:new Date().toISOString(),delta:-1,reason:`${ship.name}: стал «Элитой Коронуса»`,by:'Линейный флот',cost:0},...(from.log||[])].slice(0,50);}
    y.roster.push({id:(globalThis.crypto?.randomUUID?.()||`r-${Date.now()}`),designId:design.id,count:1,free:true,log:[{at:new Date().toISOString(),delta:1,reason:'Элита Коронуса',by:'Линейный флот',cost:0}]});
    ship.designId=design.id;
  }
  ship.elite=true;ship.crewRating=Math.max(60,Number(ship.crewRating)||0);if(notes)ship.eliteNotes=String(notes).slice(0,2000);
  yard(data).mainShipId=ship.id;
  return {ship,design};
}
/** Восстановление главного корабля (+3): один раз, через RESTORE_TURNS глобальных ходов после гибели, «как был», в стартовой системе. */
export function mainShipRestore(data,turn){
  const y=yard(data);if(!y.mainShipId||y.mainRestored||relationOf(data,'navy').level<3)return null;
  const alive=y.ships.find(s=>s.id===y.mainShipId),down=!alive||alive.hulk;
  if(!down){delete y.mainDownAt;return null;}
  if(y.mainDownAt==null){y.mainDownAt=turn;return `Главный корабль потерян: Линейный флот восстановит его через ${RESTORE_TURNS} глоб. ходов.`;}
  if(turn<y.mainDownAt+RESTORE_TURNS)return null;
  const start=(data.route||[]).find(n=>n.status==='start')||(data.route||[])[0];
  let fleet=y.fleets.find(f=>f.restoredMain);
  if(!fleet){fleet={id:(globalThis.crypto?.randomUUID?.()||`f-${Date.now()}`),name:'Возрождённый флагман',location:start?.id||'',transit:null,notes:'',restoredMain:true};y.fleets.push(fleet);}
  let ship=alive;
  if(!ship){ship=structuredClone(y.mainLost?.snapshot||null);if(!ship)return null;y.ships.push(ship);
    const entry=y.roster.find(r=>r.designId===ship.designId);if(entry){entry.count+=1;entry.log=[{at:new Date().toISOString(),delta:1,reason:`${ship.name}: восстановлен Линейным флотом`,by:'Линейный флот',cost:0},...(entry.log||[])].slice(0,50);}}
  ship.hull=shipMax(data,ship);ship.hulk=false;ship.crippled=false;ship.crew=100;ship.morale=Math.max(ship.morale||0,100);ship.components={};ship.transit=null;ship.repairing=false;ship.fleetId=fleet.id;
  const z=yard(data);z.mainRestored=true;delete z.mainDownAt;delete z.mainLost;
  return `${ship.name}: Линейный флот восстановил главный корабль в системе «${start?.name||'старта'}». Больше это не повторится.`;
}
/** Заём у флота (+2): готовый профиль корабля за ФП; до 2 одновременно; бонусы флота на него не действуют. */
export const LOAN_LIMIT=2;
export const loanShips=data=>{const y=data?.shipyard||{};const ids=new Set((y.designs||[]).filter(d=>d.navyLoan).map(d=>d.id));return (y.ships||[]).filter(s=>ids.has(s.designId));};
export function navyLoan(data,{hullId,name='',pf=0}){
  if(relationOf(data,'navy').level<2)throw new Error('Заём у флота — при отношениях с Линейным флотом +2.');
  const hull=HULL_BY_ID[hullId];if(!hull?.npc)throw new Error('Выберите готовый профиль корабля.');
  if(loanShips(data).length>=LOAN_LIMIT)throw new Error(`Кораблей флота на руках уже ${LOAN_LIMIT} — это лимит.`);
  const price=Math.max(0,Math.trunc(Number(pf)||0)),have=Number(data.resources?.profitFactor)||0;
  if(price>have)throw new Error(`Нужно ${price} ФП, у династии ${have}.`);
  const y=yard(data),id=(globalThis.crypto?.randomUUID?.()||`d-${Date.now()}`);
  const design={id,hullId,name:String(name||`Заём флота: ${hull.name}`).slice(0,120),img:'',notes:`Куплен у Линейного флота за ${price} ФП.`,components:[],limits:{},navyLoan:true,author:'Линейный флот',createdAt:Date.now()};
  y.designs.push(design);y.roster.push({id:`${id}-r`,designId:id,count:1,free:true,log:[{at:new Date().toISOString(),delta:1,reason:`Заём у флота за ${price} ФП`,by:'Ведущий',cost:0}]});
  data.resources={...(data.resources||{}),profitFactor:have-price};
  syncInstances(data);
  return design;
}
/** Космодесант −2: разово списать 15% кораблей (вверх); игрок выбирает, какие. Состояние — в верфи (игрок может списывать сам). */
export function startWriteOff(data){
  const y=yard(data);if(y.writeOffDone||y.writeOff)return null;
  const need=writeOffCount(shipsOf(data).length);
  if(need)y.writeOff={need};else y.writeOffDone=true;
  return need;
}
export function writeOffShips(data,shipIds){
  const y=yard(data),need=Number(y.writeOff?.need)||0;if(!need)throw new Error('Списывать нечего.');
  const ids=[...new Set(shipIds)].filter(id=>shipsOf(data).some(s=>s.id===id));if(!ids.length)throw new Error('Отметьте корабли.');
  if(ids.length>need)throw new Error(`Нужно списать ${need}, отмечено ${ids.length}.`);
  for(const id of ids)applyBattleState(data,id,{lost:true,reason:'погиб в войне Космодесанта'},{by:'Космодесант'});
  const left=need-ids.length,z=yard(data);
  if(left)z.writeOff={need:left};else{delete z.writeOff;z.writeOffDone=true;}
  return left;
}
