// Стратегическая карта: армии и разрешение хода. Чистые функции без Foundry.
// forces — [{jid, armies:[army]}]: армии каждой фракции (династии или кризиса).
import {within,neighbors,distance} from './hexgrid.mjs';
import {enterCost,armyMoveClass,armyMP} from './terrain.mjs';
import {stepsThisTurn,regionIndex,regionOfHex,regionNeighbors,newId} from './map.mjs';
import {canLand} from './orbit.mjs';
import {garrisonAlive,onOwnerChange} from './garrison.mjs';
import {roleImage} from './heroes.mjs';

/** Стартовые числа; баланс — позже (ведущий меняет в данных карты). */
// Истощение династий вне снабжения — 3% максимума за ход (было 10%). Логистика орков и Хаоса — см. logisticsAt.
export const RULES={forcedLoss:0.05,attrition:0.03,vision:2,logisticsBase:4,logisticsStep:0.05};
const alive=u=>u.status!=='destroyed'&&(Number(u.hp)||0)>0;

export function army(data={}){
  return {id:data.id||newId('a'),name:String(data.name||'Армия').slice(0,80),hex:Number(data.hex)|0,
    units:(data.units||[]).map(u=>({...u,id:u.id||newId('u')})),commanderActorId:String(data.commanderActorId||''),
    order:data.order||{type:'hold',path:[]},engaged:data.engaged||'',unsupplied:!!data.unsupplied,
    img:String(data.img||'').slice(0,500),color:data.color==null||data.color===''?null:Number(data.color),effects:(data.effects||[]).filter(e=>e&&e.until!=null),
    ...(data.omen?{omen:data.omen}:{}),...(data.church&&Object.keys(data.church).length?{church:{...data.church}}:{}),
    ...(data.penance?{penance:true}:{}),...(data.penanceCycle!=null?{penanceCycle:Number(data.penanceCycle)}:{}),
    ...Object.fromEntries(ARMY_EXTRA.filter(k=>data[k]!=null&&data[k]!==''&&data[k]!==false).map(k=>[k,data[k]]))};
}
/** Необязательные поля армии от навыков героев: засада, «Разведка», бафы на следующую битву, прорыв, засаженный шпион. */
const ARMY_EXTRA=['ambush','scoutUntil','buffs','breakUntil','marchCrossing','logistics','brawlTurn'];
/** Отряд из шаблона ростера. Авиация отмечается флагом air. */
export function unitFromTemplate(template,unit,name){
  return {...unit,id:newId('u'),name:String(name||template.name).slice(0,80),air:template.category==='air',status:'active'};
}
export const armySize=a=>(a.units||[]).filter(alive).length;
/** Приблизительная численность для разведки: игроки видят не состав, а порядок величины. */
export function sizeBucket(n){if(n<=0)return '0';if(n<=3)return 'мало (1–3)';if(n<=8)return 'средне (4–8)';if(n<=15)return 'много (9–15)';return 'орда (16+)';}

// ---------- одновременное движение ----------
/** Интервалы нахождения армии в гексах в течение хода: [{hex,start,end}], последний — до конца хода включительно. */
function track(map,a,steps){
  const out=[{hex:a.hex,start:0,end:steps[0]?.t??1}];
  steps.forEach((s,k)=>out.push({hex:s.hex,start:s.t,end:steps[k+1]?.t??1}));
  return out;
}
/**
 * Разрешение движения всех армий одновременно.
 * hostile(jidA,jidB) — враждебны ли фракции (по умолчанию все разные). Возвращает {moves, battles}:
 * moves — Map(armyId → {hex, used, engaged}), used — сколько шагов маршрута пройдено; battles — [{hex, armies:[{jid,id}]}].
 */
export function resolveMovement(map,forces,{hostile=(a,b)=>a!==b}={}){
  const all=[];
  for(const f of forces)for(const a of f.armies)if(armySize(a))all.push({jid:f.jid,a,steps:a.engaged?[]:stepsThisTurn(map,a),engaged:!!a.engaged});
  for(;;){
    let hit=null;
    for(const x of all)x.tr=track(map,x.a,x.steps);
    for(let i=0;i<all.length;i++)for(let j=i+1;j<all.length;j++){
      const A=all[i],B=all[j];if(!hostile(A.jid,B.jid))continue;
      for(let ia=0;ia<A.tr.length;ia++)for(let ib=0;ib<B.tr.length;ib++){
        const p=A.tr[ia],q=B.tr[ib];
        if(p.hex===q.hex){
          const s=Math.max(p.start,q.start),e=Math.min(p.end,q.end);
          const changes=ia<A.tr.length-1||ib<B.tr.length-1;
          if(changes&&(s<e||(s===e&&p.end===1&&q.end===1&&ia===A.tr.length-1&&ib===B.tr.length-1))){
            if(!hit||s<hit.t)hit={t:s,A,B,ia,ib,hex:p.hex};}
        }
        // Встречное движение по одной стороне в один момент: встреча в гексе, куда шла первая армия.
        if(ia>0&&ib>0&&p.start===q.start&&A.tr[ia-1].hex===q.hex&&B.tr[ib-1].hex===p.hex){
          if(!hit||p.start<hit.t)hit={t:p.start,A,B,ia,ib:ib-1,hex:p.hex,swap:true};}
      }
    }
    if(!hit)break;
    // Обе армии останавливаются в гексе встречи (интервал idx: 0 — исходный гекс, k — после шага k).
    for(const [X,idx] of [[hit.A,hit.ia],[hit.B,hit.ib]]){X.steps=X.steps.slice(0,idx);X.engaged=true;}
  }
  const moves=new Map();
  for(const x of all)moves.set(x.a.id,{hex:x.steps.at(-1)?.hex??x.a.hex,used:x.steps.length,engaged:x.engaged,jid:x.jid,path:x.steps.map(s=>s.hex)});
  // Битвы: все враждебные армии в одном гексе после движения.
  const byHex=new Map();
  for(const x of all){const m=moves.get(x.a.id);(byHex.get(m.hex)||byHex.set(m.hex,[]).get(m.hex)).push({jid:x.jid,id:x.a.id});}
  const battles=[];
  for(const [hex,list] of byHex){const jids=[...new Set(list.map(l=>l.jid))];
    if(jids.some((a,i)=>jids.slice(i+1).some(b=>hostile(a,b)))){battles.push({hex,armies:list});for(const l of list)moves.get(l.id).engaged=true;}}
  return {moves,battles};
}

// ---------- снабжение и захват ----------
/** Регионы, откуда идёт снабжение фракции: свои регионы с главной базой или посадочной площадкой, и связанные с ними свои регионы. */
export function suppliedRegions(map,jid){
  const own=new Set(map.regions.filter(r=>r.owner===jid).map(r=>r.id));
  const start=map.regions.filter(r=>canLand(map,jid,r)).map(r=>r.id);
  const nb=regionNeighbors(map),seen=new Set(start),queue=[...start];
  while(queue.length){const id=queue.shift();for(const n of nb.get(id)||[])if(own.has(n)&&!seen.has(n)){seen.add(n);queue.push(n);}}
  return seen;
}
/** Армия снабжена, если стоит в снабжаемом своём регионе или рядом с ним (соседний гекс). */
export function isSupplied(map,jid,a,supplied=suppliedRegions(map,jid)){
  const r=regionOfHex(map,a.hex);if(r&&supplied.has(r.id))return true;
  return neighbors(map.grid,a.hex).some(h=>{const q=regionOfHex(map,h);return q&&supplied.has(q.id);});
}
/** Логистика орков и Хаоса (своё правило): 4 минус число гексов от своих земель (свои регионы и соседние с ними гексы).
 *  Плюс — армия лечится 5% за ход, ноль — ничего, минус — теряет 5% за каждое очко. Нет своих регионов — 0. */
export function logisticsAt(map,jid,hex){
  const arr=regionIndex(map),own=new Set(map.regions.map((r,k)=>r.owner===jid?k:-1).filter(k=>k>=0));if(!own.size)return 0;
  let best=Infinity;for(let i=0;i<arr.length;i++)if(own.has(arr[i])){const d=distance(map.grid,hex,i);if(d<best)best=d;if(!best)break;}
  return RULES.logisticsBase-Math.max(0,best-1);
}
/** Потери отрядов в долях (форсированный марш, истощение). Отряд не погибает от истощения: минимум 1 хит. */
export function bleed(a,share,{current=false,attrition=false}={}){
  for(const u of a.units||[]){if(!alive(u))continue;if(attrition&&u.noAttrition)continue;
    const loss=Math.ceil((current?Number(u.hp)||1:Number(u.maxHp)||Number(u.hp)||1)*share);u.hp=Math.max(1,(Number(u.hp)||0)-loss);}
}
/** Восстановление армии: share от максимума каждому отряду. */
export function regen(a,share){
  let n=0;for(const u of a.units||[]){if(!alive(u))continue;const sh=typeof share==='function'?Number(share(u))||0:share;if(!(sh>0))continue;const max=Number(u.maxHp)||0,hp=Number(u.hp)||0;if(hp>=max)continue;const add=Math.min(max-hp,Math.ceil(max*sh));u.hp=hp+add;n+=add;}
  return n;
}
/** share — доля или функция отряда → доля (техника Механикуса восстанавливается иначе). */
/** Армии, вошедшие в столицу региона с живым гарнизоном враждебного владельца: битва с гарнизоном. */
/** Места с гарнизоном: регионы + пост у взламываемого склепа (0.113.0). */
export const garrisonSites=map=>[...(map.regions||[]),...(map.finale?.breach?.post?.owner?[map.finale.breach.post]:[])];
export function garrisonBattles(map,forces,moves,battles,{hostile=(a,b)=>a!==b}={}){
  const out=[];
  for(const r of garrisonSites(map)){if(r.capital<0||!r.owner||!garrisonAlive(r).length)continue;
    const foes=[];for(const f of forces){if(!hostile(f.jid,r.owner))continue;for(const a of f.armies){const m=moves.get(a.id);const hex=m?m.hex:a.hex;if(hex===r.capital&&armySize(a))foes.push({jid:f.jid,id:a.id});}}
    if(!foes.length)continue;
    let b=battles.find(x=>x.hex===r.capital);
    if(!b){b={hex:r.capital,armies:[...foes]};battles.push(b);}
    b.garrison=r.id;for(const x of foes){const m=moves.get(x.id);if(m)m.engaged=true;}
    out.push(b);}
  return out;
}
/** Захват: армия, стоящая в столице региона без врагов и вне боя, забирает регион. */
export function captureRegions(map,forces,moves){
  const changes=[];
  for(const r of map.regions){if(r.capital<0)continue;
    const here=[];for(const f of forces)for(const a of f.armies){const m=moves?.get(a.id);const hex=m?m.hex:a.hex;if(hex===r.capital&&armySize(a))here.push({jid:f.jid,engaged:m?.engaged||!!a.engaged});}
    const jids=[...new Set(here.map(h=>h.jid))];
    if(jids.length===1&&!here.some(h=>h.engaged)&&r.owner!==jids[0]&&!garrisonAlive(r).length){changes.push({region:r.id,from:r.owner,to:jids[0]});r.owner=jids[0];onOwnerChange(r);}
  }
  return changes;
}
/** Что видит фракция: окрестности своих армий и героев, разведанные гексы, свои регионы с соседней полосой. */
export function visibleHexes(map,jid,armies,{heroes=[],scouted=[],mod=0,heroVision=0}={}){
  const g=map.grid,vision=Number(map.vision??RULES.vision),out=new Set(),arr=regionIndex(map);
  // «Разведка»: зона видимости героя и его армии вдвое больше на ход (scoutUntil).
  const boost=x=>x.scoutUntil!=null&&Number(x.scoutUntil)>=(Number(map.turn)||0)?2:1;
  for(const a of armies)if(armySize(a))for(const h of within(g,a.hex,Math.max(0,(vision+mod+(Number(a.mods?.vision)||0))*boost(a))))out.add(h);
  for(const h of heroes)if(!h.spy)for(const x of within(g,h.hex,Math.max(0,(vision+mod+(Number(heroVision)||0))*boost(h))))out.add(x);
  for(const h of scouted)out.add(h);
  const own=new Set(map.regions.map((r,k)=>r.owner===jid?k:-1).filter(k=>k>=0));
  arr.forEach((v,i)=>{if(own.has(v)){out.add(i);for(const n of neighbors(g,i))out.add(n);}});
  return out;
}
/** Разведка фракции: видимые гексы, чужие армии и герои в них (без состава). extra[jid] — {heroes, scouted}. */
export function intelFor(map,jid,forces,names={},{extra={},mod=0}={}){
  const mine=forces.find(f=>f.jid===jid)?.armies||[];
  const seen=visibleHexes(map,jid,mine,{heroes:extra[jid]?.heroes||[],scouted:extra[jid]?.scouted||[],mod,heroVision:extra[jid]?.heroVision||0}),armies=[],heroes=[];
  const revealed=new Set(extra[jid]?.revealed||[]),spied=new Map((extra[jid]?.spyOn||[]).map(x=>[x.armyId,x]));
  // Засаду (любую) видно только после броска на обнаружение или разведки героя — revealed (strategy/ambush.mjs).
  for(const f of forces){if(f.jid===jid)continue;for(const a of f.armies)if(armySize(a)&&(spied.has(a.id)||(seen.has(a.hex)&&(!a.ambush||revealed.has(a.id)))))armies.push({...(spied.has(a.id)?{spied:true,units:a.units.filter(u=>u.status!=='destroyed').map(u=>({name:u.name,hp:u.hp,maxHp:u.maxHp})),order:a.order?.path?.slice(0,6)||[]}:{}),...(a.ambush&&revealed.has(a.id)?{ambush:true}:{}),id:a.id,jid:f.jid,owner:names[f.jid]||'Чужая армия',hex:a.hex,size:sizeBucket(armySize(a)),...(extra[f.jid]?.exposed?{count:armySize(a)}:{}),img:a.img||'',color:a.color??null,omen:!!(a.omen&&a.omen.until>=map.turn)});
    for(const h of extra[f.jid]?.heroes||[])if(seen.has(h.hex)&&!h.spy)heroes.push({id:h.id,jid:f.jid,owner:names[f.jid]||'',name:h.name,hex:h.hex,img:h.img||roleImage(h.role)});}
  return {turn:map.turn,hexes:[...seen].sort((a,b)=>a-b),armies,heroes};
}
/** Поставка вольникам за цикл (своё правило 0.100.0). Регионы снабжения не дают — только особые постройки. */
export const CYCLE_INCOME=200;
/** Доход за цикл: поставка из дома (нет, если цепочка снабжения оборвана). income — доходы по фракциям (у кого нет — 0). */
export function cycleIncome(map,jid,{broken=false,income=map.income}={}){
  return broken?0:Math.max(0,Number(income?.[jid])||0);
}
/** Поставка фракции за цикл: только вольным торговцам (по умолчанию 200); орки, Хаос и прочие — 0 (им даёт ведущий). */
export const factionIncome=(map,jid,factionType,base=CYCLE_INCOME)=>(factionType||'rogue-trader')==='rogue-trader'?Math.max(0,Number(map.income?.[jid]??base)||0):0;
/** Окно закупки: первый ход и ходы прихода поставки (кратные циклу). */
export const supplyWindow=(turn,len)=>{const t=Number(turn)||1,l=Math.max(1,Number(len)||10);return t<=1||t%l===0;};
/** Следующий ход окна закупки. */
export const nextSupplyTurn=(turn,len)=>{const l=Math.max(1,Number(len)||10);return (Math.floor((Number(turn)||1)/l)+1)*l;};

/**
 * Полный ход карты. Меняет forces и map на месте, возвращает отчёт.
 * Порядок: движение → встречи → форсированный марш → снабжение и истощение → захват → номер хода → пополнение по циклу.
 */
export function runTurn(map,forces,{hostile,names={},broken=new Set(),cycleLen={},attrition=null,regenShare=null,logistics=null,income=map.income}={}){
  const report={turn:map.turn+1,moved:[],battles:[],captures:[],attrition:[],income:[],regen:[],paths:{}};
  const {moves,battles}=resolveMovement(map,forces,{hostile});
  garrisonBattles(map,forces,moves,battles,{hostile});
  for(const [id,m] of moves)report.paths[id]=m.path;
  for(const f of forces)for(const a of f.armies){const m=moves.get(a.id);if(!m)continue;
    if(m.hex!==a.hex)report.moved.push({jid:f.jid,id:a.id,from:a.hex,to:m.hex});
    a.hex=m.hex;
    const path=(a.order?.path||[]).slice(m.used);
    if(a.order?.forced&&m.used&&!a.mods?.noForcedLoss)bleed(a,RULES.forcedLoss);
    a.order=m.engaged?{type:'hold',path:[]}:{...(a.order||{}),path,type:path.length?'move':a.order?.type==='explore'?'explore':'hold',forced:path.length?!!a.order?.forced:false};
  }
  for(const b of battles){const id=newId('b'),r=regionOfHex(map,b.hex);
    const rec={id,hex:b.hex,region:r?.id||'',turn:report.turn,status:'pending',sides:[...new Set(b.armies.map(x=>x.jid))].map(jid=>({jid,armies:b.armies.filter(x=>x.jid===jid).map(x=>x.id)}))};
    if(b.garrison){const g=garrisonSites(map).find(x=>x.id===b.garrison);rec.garrison=b.garrison;if(g&&!rec.sides.some(x=>x.jid===g.owner))rec.sides.push({jid:g.owner,armies:[]});}
    for(const x of b.armies){const a=forces.find(f=>f.jid===x.jid).armies.find(a=>a.id===x.id);a.engaged=id;}
    report.battles.push(rec);}
  // Небоевые потери складываются: вне снабжения (10% максимума), особенности региона и отношения (attrition → [{share,current,why}]).
  for(const f of forces){const sup=suppliedRegions(map,f.jid);
    const logi=logistics?.(f.jid);
    for(const a of f.armies){if(!armySize(a))continue;let lost=false;
      if(logi){const L=logisticsAt(map,f.jid,a.hex);a.logistics=L;a.unsupplied=false;
        if(L<0){const share=RULES.logisticsStep*-L*(a.mods?.attritionHalf?0.5:1);bleed(a,share,{attrition:true});lost=true;report.attrition.push({jid:f.jid,id:a.id,share,why:`логистика ${L}`});}}
      else{delete a.logistics;const ok=isSupplied(map,f.jid,a,sup);a.unsupplied=!ok;
        if(!ok){const share=RULES.attrition*(a.mods?.attritionHalf?0.5:1);bleed(a,share,{attrition:true});lost=true;report.attrition.push({jid:f.jid,id:a.id,share,why:'вне снабжения'});}}
      for(const x of attrition?.(f.jid,a)||[]){if(!x?.share)continue;bleed(a,x.share,{current:!!x.current,attrition:true});lost=true;report.attrition.push({jid:f.jid,id:a.id,share:x.share,why:x.why||'',current:!!x.current});}
      const share=regenShare?.(f.jid,a,{lost,engaged:!!(moves.get(a.id)?.engaged||a.engaged)})||0;
      if(share){const n=regen(a,share);if(n)report.regen.push({jid:f.jid,id:a.id,share,hp:n});}}}
  report.captures=captureRegions(map,forces,null);
  map.turn=report.turn;
  map.battles=[...(map.battles||[]).filter(b=>b.status==='pending'),...report.battles];
  const len=Math.max(1,Number(map.cycle?.length)||10);
  for(const f of forces){if(map.turn%(Number(cycleLen[f.jid])||len)!==0)continue;const add=cycleIncome(map,f.jid,{broken:broken.has(f.jid),income});if(add)report.income.push({jid:f.jid,amount:add});}
  return report;
}

// ---------- битвы: ручной итог ----------
/** Свободный соседний гекс для отступления: проходимый, без врагов; предпочтительно свой регион. */
export function retreatHex(map,a,jid,enemyHexes){
  const cls=armyMoveClass(a),opts=neighbors(map.grid,a.hex).filter(h=>enterCost(map,h,cls)!=null&&!enemyHexes.has(h));
  opts.sort((x,y)=>(regionOfHex(map,y)?.owner===jid)-(regionOfHex(map,x)?.owner===jid));
  return opts[0]??-1;
}
/**
 * Итог битвы, введённый ведущим: losses — {jid: доля потерь 0–1}; winner — победившая фракция (или '' — ничья).
 * Проигравшие отступают в соседний свободный гекс; если некуда — сдаются (армия уничтожена).
 */
export function applyBattleResult(map,forces,battle,{winner='',losses={}}={}){
  const out={retreated:[],destroyed:[]};
  for(const side of battle.sides){const f=forces.find(x=>x.jid===side.jid);if(!f)continue;
    for(const id of side.armies){const a=f.armies.find(x=>x.id===id);if(!a)continue;
      const share=Math.max(0,Math.min(1,Number(losses[side.jid])||0));
      for(const u of a.units){if(!alive(u))continue;u.hp=Math.max(0,Math.round((Number(u.hp)||0)*(1-share)));if(u.hp<=0)u.status='destroyed';}
      a.units=a.units.filter(alive);a.engaged='';delete a.omen;
    }}
  if(battle.garrison){const r=garrisonSites(map).find(x=>x.id===battle.garrison),share=Math.max(0,Math.min(1,Number(losses[r?.owner])||0));
    if(r?.garrison&&share){for(const u of r.garrison.units||[]){if(!alive(u))continue;u.hp=Math.max(0,Math.round((Number(u.hp)||0)*(1-share)));if(u.hp<=0)u.status='destroyed';}
      r.garrison.units=r.garrison.units.filter(alive);}}
  if(winner){const enemy=new Set();
    for(const side of battle.sides)if(side.jid===winner)for(const id of side.armies){const a=forces.find(f=>f.jid===winner)?.armies.find(x=>x.id===id);if(a)enemy.add(a.hex);}
    for(const side of battle.sides){if(side.jid===winner)continue;const f=forces.find(x=>x.jid===side.jid);
      for(const id of side.armies){const a=f?.armies.find(x=>x.id===id);if(!a||!armySize(a))continue;
        const to=retreatHex(map,a,side.jid,enemy);
        if(to<0){a.units=[];out.destroyed.push({jid:side.jid,id});}else{out.retreated.push({jid:side.jid,id,from:a.hex,to});a.hex=to;a.order={type:'hold',path:[]};}}}}
  for(const f of forces)f.armies=f.armies.filter(a=>armySize(a)||!battle.sides.some(s=>s.armies.includes(a.id)));
  battle.status='resolved';battle.winner=winner;
  return out;
}
export {armyMP,armyMoveClass,distance};
