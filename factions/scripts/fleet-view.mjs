// Вкладка «Флот»: страницы «Флоты», «Переброска», «Резерв». Чистые функции над данными фракции.
import {shipyardOf,computeDesign,HULL_BY_ID,HULL_CLASSES} from './ships.mjs';
import {shipsOf,fleetsOf,shipMax,repairPlan,isStation} from './fleets.mjs';

const pct=(a,b)=>b>0?Math.round(a/b*100):0;
function stableIndex(id,n){let h=0;for(const ch of String(id))h=(h*31+ch.charCodeAt(0))>>>0;return n?h%n:0;}
const designOf=(data,s)=>shipyardOf(data).designs.find(d=>d.id===s.designId)||null;
const hullOf=(data,s)=>HULL_BY_ID[designOf(data,s)?.hullId]||null;
export const shipImg=(data,s)=>designOf(data,s)?.img||hullOf(data,s)?.img||'';

export function shipRow(data,s){
  const max=shipMax(data,s),plan=repairPlan(data,s),d=designOf(data,s);
  return {id:s.id,name:s.name,img:shipImg(data,s),designName:d?.name||'—',hull:Math.max(0,Number(s.hull)||0),max,crew:Number(s.crew)||0,morale:Number(s.morale)||0,
    hulk:!!s.hulk,repairing:!!s.repairing,canRepair:plan.needs&&!s.hulk,repairCost:plan.cost,repairCap:plan.cap,isMain:data.shipyard?.mainShipId===s.id,
    status:s.hulk?'Остов':s.crippled?'Полуразрушен':s.repairing?`Ремонт: ещё ≈${plan.turns} ход.`:'',
    weak:s.hull/max<0.5||(Number(s.crew)||0)<50||(Number(s.morale)||0)<50,resting:!!s.resting,transit:s.transit||null};
}
const routeName=(data,id)=>(data.route||[]).find(n=>n.id===id)?.name||'не указана';

/** Карточки флотов. actorInfo(id) → {name,img,canCommand}. */
export function fleetCards(data,{actorInfo=()=>null,commanders=[]}={}){
  const y=shipyardOf(data),ships=shipsOf(data);
  return fleetsOf(data).map(f=>{
    const list=ships.filter(s=>s.fleetId===f.id),live=list.filter(s=>!s.hulk);
    let hull=0,max=0,crew=0,mor=0;const classes={};
    for(const s of list){const m=shipMax(data,s);max+=m;hull+=Math.max(0,Number(s.hull)||0);crew+=Number(s.crew)||0;mor+=Math.min(100,Number(s.morale)||0);
      const c=hullOf(data,s)?.class;if(c&&!s.hulk)classes[c]=(classes[c]||0)+1;}
    const actor=f.commanderActorId?actorInfo(f.commanderActorId):null,lead=live[stableIndex(f.id,live.length)]||list[0]||null;
    const commander=actor?.canCommand?{name:actor.name,img:actor.img,hero:true}:lead?{name:lead.name,img:shipImg(data,lead),hero:false}:{name:'—',img:'',hero:false};
    return {id:f.id,name:f.name,img:f.img||(lead?shipImg(data,lead):''),transit:f.transit||null,transitName:f.transit?routeName(data,f.transit.to):'',
      locationName:routeName(data,f.location),station:isStation(data,f.location),commander,
      commanders:commanders.map(c=>({...c,selected:c.id===f.commanderActorId})),
      hullPct:pct(hull,max),crewPct:list.length?Math.round(crew/list.length):0,moralePct:list.length?Math.round(mor/list.length):0,size:live.length,
      power:list.reduce((n,s)=>{const d=designOf(data,s);return n+(d?computeDesign(d,y).combatPower:0);},0),
      classes:Object.keys(HULL_CLASSES).filter(k=>classes[k]).map(k=>({label:HULL_CLASSES[k],count:classes[k]})),
      ships:list.map(s=>shipRow(data,s))};
  });
}

/** Переброска: флоты по системам; цели — флоты здесь (сразу), новый флот, резерв, флоты в других системах (через резерв, 1 ход). */
export function fleetTransferView(data){
  const fleets=fleetsOf(data).filter(f=>!f.transit),ships=shipsOf(data),by=new Map();
  for(const f of fleets){const g=by.get(f.location)||by.set(f.location,[]).get(f.location);g.push(f);}
  return [...by.entries()].map(([location,list])=>({location,name:routeName(data,location),station:isStation(data,location),
    fleets:list.map(f=>({id:f.id,name:f.name,ships:ships.filter(s=>s.fleetId===f.id&&!s.transit&&!s.hulk).map(s=>shipRow(data,s))})),
    warpTargets:fleets.filter(f=>f.location!==location).map(f=>({id:f.id,name:f.name,locationName:routeName(data,f.location)}))}));
}

/** Резерв: свежие (готовы сразу), отдыхающие (до глобального хода) и идущие через варп в другой флот. */
export function fleetReserveView(data){
  const fleets=fleetsOf(data);
  const list=shipsOf(data).filter(s=>!s.fleetId).map(s=>{const r=shipRow(data,s);const to=s.transit?fleets.find(f=>f.id===s.transit.toFleetId):null;
    return {...r,ready:!s.transit&&!s.resting&&!s.hulk,stateLabel:s.transit?`в варпе → ${to?.name||'резерв'}, ходов: ${s.transit.turnsLeft}`:s.hulk?'остов':s.resting?'отдыхает до хода':'готов'};});
  return {reserve:list,fleetTargets:fleets.filter(f=>!f.transit).map(f=>({id:f.id,name:f.name,locationName:routeName(data,f.location)}))};
}
