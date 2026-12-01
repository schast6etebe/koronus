// Орбита планеты: над каждым регионом свой сектор космоса. Флоты фракций ходят по соседним секторам,
// закрашивают их (сектор остаётся за фракцией и после ухода флота), спорят за них в боях, сканируют поверхность.
// Своя орбита над посадочной площадкой даёт высадку и снабжение. Вскрытый склеп глушит свой и соседние регионы.
// Чистые функции над картой: map.orbit = {sectors, fleets, battles, links, scanCooldown, scanDuration, chain}.
import {regionNeighbors,regionIndex,regionOfHex,newId} from './map.mjs';

export const ORBIT_DEFAULTS={scanCooldown:4,scanDuration:2,chain:true};
export const STANCES={defend:'Защищать',retreat:'Отступить без боя'};

export function orbitOf(map){
  const o=map.orbit||={};
  o.sectors??={};o.fleets??={};o.battles??=[];o.links??={};
  for(const [k,v] of Object.entries(ORBIT_DEFAULTS))o[k]??=v;
  return o;
}
export const finaleOf=map=>{const f=map.finale||={};f.opened??=false;f.artifact??=null;f.evacuated??=null;return f;};
export const neighborRegions=(map,id)=>[...(regionNeighbors(map).get(id)||[])];
export const mainBase=(map,jid)=>map.regions.find(r=>r.owner===jid&&r.building==='base'&&r.capital>=0)||null;

/** Регионы, заглушённые вскрытым склепом: регион склепа и соседние. */
export function jammedRegions(map){
  const f=finaleOf(map),tomb=map.secret?.tomb??-1;if(!f.opened||tomb<0)return new Set();
  const r=regionOfHex(map,tomb);if(!r)return new Set();
  return new Set([r.id,...neighborRegions(map,r.id)]);
}
export const contested=(map,regionId)=>orbitOf(map).battles.some(b=>b.status==='pending'&&b.region===regionId);
/** Превосходство фракции над регионом: сектор её, за него не идёт бой, помех нет. */
export function holdsOrbit(map,jid,regionId){
  const o=orbitOf(map);
  return o.sectors[regionId]===jid&&!contested(map,regionId)&&!jammedRegions(map).has(regionId);
}
/** Можно ли высаживать отряды, собирать армии и улетать: главная база — всегда, посадочная площадка — под своей орбитой. */
export function canLand(map,jid,r){
  if(!r||r.owner!==jid)return false;
  if(r.building==='base')return true;
  return r.building==='landing'&&holdsOrbit(map,jid,r.id);
}
export const landingRegions=(map,jid)=>map.regions.filter(r=>r.capital>=0&&canLand(map,jid,r));

/**
 * Свести флоты фракций с орбитой. list — [{id,jid,name,ships}] — флоты, которые сейчас в системе планеты.
 * Новые флоты появляются над главной базой (или над флотом, от которого отделились: hint[id]=regionId),
 * ушедшие и уничтоженные снимаются с орбиты. Возвращает изменился ли состав.
 */
export function syncFleets(map,list,hint={}){
  const o=orbitOf(map),seen=new Set();let changed=false;
  for(const f of list){seen.add(f.id);let e=o.fleets[f.id];
    if(!e){const at=hint[f.id]||mainBase(map,f.jid)?.id||Object.entries(o.sectors).find(([,j])=>j===f.jid)?.[0]||'';
      e=o.fleets[f.id]={jid:f.jid,region:at,order:'',stance:'defend',scanTurn:-99,engaged:''};changed=true;
      if(at&&!o.sectors[at]&&!Object.values(o.fleets).some(x=>x!==e&&x.region===at&&x.jid!==f.jid))o.sectors[at]=f.jid;}
    e.name=f.name;e.ships=f.ships;e.jid=f.jid;}
  for(const id of Object.keys(o.fleets))if(!seen.has(id)){delete o.fleets[id];changed=true;}
  return changed;
}
/** Приказ флоту: соседний сектор (или '' — стоять). */
export function orderFleet(map,fleetId,to){
  const o=orbitOf(map),e=o.fleets[fleetId];if(!e)throw new Error('Флот не на орбите.');
  if(e.engaged)throw new Error('Флот в бою: приказы после итога.');
  if(to&&!e.region)throw new Error('Флот ещё не выведен в сектор.');
  if(to&&!neighborRegions(map,e.region).includes(to))throw new Error('За ход флот проходит только в соседний сектор.');
  e.order=to||'';return e;
}

/**
 * Ход орбиты (одновременно для всех): движение на соседний сектор, встречи, отступления, захват.
 * Флот, который только что пришёл (захватывает), отступить не может. Стоящий на месте выбирает заранее:
 * защищать или отступить в соседний свой сектор. Из сектора над главной базой отступать некуда.
 */
export function resolveOrbit(map){
  const o=orbitOf(map),report={moves:[],battles:[],captured:[],retreats:[]};
  const fleets=Object.entries(o.fleets).map(([id,e])=>({id,e}));
  for(const {id,e} of fleets){e.moved=false;
    if(e.engaged||!e.order||!e.region)continue;
    if(!neighborRegions(map,e.region).includes(e.order)){e.order='';continue;}
    report.moves.push({id,jid:e.jid,from:e.region,to:e.order});e.region=e.order;e.order='';e.moved=true;}
  const byRegion=new Map();for(const {id,e} of fleets)if(e.region)(byRegion.get(e.region)||byRegion.set(e.region,[]).get(e.region)).push({id,e});
  // Отступления стоящих флотов, которые не хотят боя.
  for(const [rid,list] of byRegion){
    const jids=new Set(list.map(x=>x.e.jid));if(jids.size<2||contested(map,rid))continue;
    for(const x of [...list]){if(x.e.engaged||x.e.moved||x.e.stance!=='retreat')continue;
      const base=mainBase(map,x.e.jid);if(base?.id===rid)continue;
      const to=neighborRegions(map,rid).find(n=>o.sectors[n]===x.e.jid&&!(byRegion.get(n)||[]).some(y=>y.e.jid!==x.e.jid));
      if(!to)continue;
      report.retreats.push({id:x.id,jid:x.e.jid,from:rid,to});x.e.region=to;
      list.splice(list.indexOf(x),1);(byRegion.get(to)||byRegion.set(to,[]).get(to)).push(x);}
  }
  for(const [rid,list] of byRegion){
    const jids=[...new Set(list.map(x=>x.e.jid))];
    const pending=o.battles.find(b=>b.status==='pending'&&b.region===rid);
    if(jids.length>1){
      if(pending){for(const x of list){x.e.engaged=pending.id;let s=pending.sides.find(s=>s.jid===x.e.jid);if(!s)pending.sides.push(s={jid:x.e.jid,fleets:[]});if(!s.fleets.includes(x.id))s.fleets.push(x.id);}continue;}
      const b={id:newId('ob'),region:rid,turn:map.turn,status:'pending',defender:o.sectors[rid]||'',sides:jids.map(j=>({jid:j,fleets:list.filter(x=>x.e.jid===j).map(x=>x.id)}))};
      o.battles.push(b);for(const x of list)x.e.engaged=b.id;report.battles.push(b);continue;}
    if(pending)continue;
    const j=jids[0];if(o.sectors[rid]!==j){report.captured.push({region:rid,jid:j,from:o.sectors[rid]||''});o.sectors[rid]=j;}
  }
  return report;
}
/** Итог орбитального боя (решает ведущий). Проигравшие отходят в соседний свой сектор без врагов, иначе покидают орбиту. */
export function orbitBattleResult(map,battleId,winner=''){
  const o=orbitOf(map),b=o.battles.find(x=>x.id===battleId);if(!b||b.status!=='pending')throw new Error('Бой не найден или уже решён.');
  const out={retreated:[],left:[]};
  for(const s of b.sides)for(const id of s.fleets){const e=o.fleets[id];if(!e)continue;e.engaged='';
    if(!winner||s.jid===winner)continue;
    const to=neighborRegions(map,b.region).find(n=>o.sectors[n]===s.jid&&!Object.values(o.fleets).some(x=>x.region===n&&x.jid!==s.jid));
    if(to){e.region=to;out.retreated.push({id,to});}else{e.region='';out.left.push(id);}}
  if(winner)o.sectors[b.region]=winner;
  b.status='resolved';b.winner=winner;
  return out;
}
/** Скан с орбиты: регион под флотом и соседние, раз в scanCooldown ходов, на scanDuration ходов. Возвращает гексы и срок. */
export function scanHexes(map,fleetId){
  const o=orbitOf(map),e=o.fleets[fleetId];if(!e?.region)throw new Error('Флот не в секторе.');
  if(e.engaged)throw new Error('Флот в бою.');
  const left=(Number(e.scanTurn)||-99)+o.scanCooldown-map.turn;if(left>0)throw new Error(`Скан перезаряжается: ещё ${left} ход.`);
  if(jammedRegions(map).has(e.region))throw new Error('Помехи склепа: скан невозможен.');
  const ids=new Set([e.region,...neighborRegions(map,e.region)]),arr=regionIndex(map),idx=new Set(map.regions.map((r,k)=>ids.has(r.id)?k:-1).filter(k=>k>=0));
  const hexes=[];arr.forEach((v,i)=>{if(idx.has(v))hexes.push(i);});
  e.scanTurn=map.turn;
  return {hexes,until:map.turn+o.scanDuration,regions:[...ids]};
}
export const scanReadyIn=(map,e)=>Math.max(0,(Number(e?.scanTurn)||-99)+orbitOf(map).scanCooldown-map.turn);

// ---------- финал: артефакт ----------
/** Артефакт у носителя или лежит в гексе. carrier: {jid,kind:'army'|'hero',id}. */
export function artifactHex(map,forces){
  const a=finaleOf(map).artifact;if(!a)return -1;
  if(a.carrier){const f=forces.find(x=>x.jid===a.carrier.jid);const c=a.carrier.kind==='hero'?f?.heroes?.find(h=>h.id===a.carrier.id):f?.armies?.find(x=>x.id===a.carrier.id);
    if(c)return c.hex;}
  return a.hex??-1;
}
/** После хода: носитель исчез — артефакт падает; лежащий артефакт подбирает единственная фракция с армией в гексе. */
export function syncArtifact(map,forces){
  const fin=finaleOf(map),a=fin.artifact;if(!a||fin.evacuated)return null;
  if(a.carrier){const f=forces.find(x=>x.jid===a.carrier.jid);
    const c=a.carrier.kind==='hero'?f?.heroes?.find(h=>h.id===a.carrier.id):f?.armies?.find(x=>x.id===a.carrier.id&&x.units?.length);
    const wounded=a.carrier.kind==='hero'&&c&&Number(c.woundedUntil)>map.turn;
    if(c&&!wounded){a.hex=c.hex;return null;}
    a.carrier=null;if(c)a.hex=c.hex;
    return {dropped:a.hex};}
  const here=[];for(const f of forces)for(const x of f.armies||[])if(x.hex===a.hex&&x.units?.length&&!x.engaged)here.push({jid:f.jid,id:x.id});
  const jids=new Set(here.map(x=>x.jid));
  if(jids.size===1){a.carrier={jid:here[0].jid,kind:'army',id:here[0].id};return {picked:a.carrier};}
  return null;
}
/** Эвакуация: носитель на своей главной базе (всегда) или на посадочной площадке под своей орбитой без помех. */
export function canEvacuate(map,forces,jid){
  const fin=finaleOf(map),a=fin.artifact;
  if(!a?.carrier||a.carrier.jid!==jid)return 'Артефакт не у вашей фракции.';
  if(fin.evacuated)return 'Артефакт уже вывезен.';
  const r=regionOfHex(map,artifactHex(map,forces));
  if(!r||r.owner!==jid)return 'Носитель должен стоять в своём регионе с главной базой или посадочной площадкой.';
  if(r.building==='base')return '';
  if(r.building!=='landing')return 'Улететь можно только с главной базы или посадочной площадки.';
  if(jammedRegions(map).has(r.id))return 'Помехи склепа: челноки не могут сесть на эту площадку.';
  if(!holdsOrbit(map,jid,r.id))return 'Над площадкой нет вашего превосходства на орбите.';
  return '';
}
