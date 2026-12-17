// Подсказки на карте (как в Rogue Trader: Dark Heresy-подобных компьютерных играх): куда корабль может уйти манёвром
// и какие клетки накрывает каждое орудие. Чистые функции без Foundry — рисует overlay.mjs.
import {MANEUVERS,maneuverPlan,plotMove,turnStepOf,describeManeuver,liveStats,arcTo,weaponArcs,cellDistance,headingVector,pcLimits} from './rules.mjs';
import {hazardsOnPath,HAZARD_STEP} from './zones.mjs';

/** Сложность манёвра → цвет и подпись. */
export function difficulty(mod){
  if(mod==null)return {key:'free',label:'без теста',color:0x6fdc8c};
  if(mod>=10)return {key:'easy',label:`тест +${mod}`,color:0x9fe07a};
  if(mod>=0)return {key:'normal',label:'тест +0',color:0xf0d25a};
  if(mod>=-10)return {key:'hard',label:`тест ${mod}`,color:0xf09a4a};
  return {key:'veryHard',label:`тест ${mod}`,color:0xe0534a};
}
/**
 * Все варианты манёвра из клетки. Перебираются: прямо, один поворот (базовый, двойной, тройной угол) в каждой клетке пути,
 * два базовых поворота, смена скорости на 1 ПЕ с ними. Сложность определяет classifyManeuver.
 * Варианты с одной и той же конечной клеткой и курсом схлопываются — остаётся самый лёгкий.
 * Положения при смене скорости показаны при успехе без лишних ступеней.
 */
export function maneuverOptions(s,start,rotation,{zones=[],cols=Infinity,rows=Infinity}={}){
  const live=liveStats(s),step=turnStepOf(s),out=new Map();
  const angles=[...new Set([1,2,3].map(k=>Math.min(180,k*step)))];
  const add=input=>{
    const plan=maneuverPlan(s,input,null);
    if(plan.kind==='invalid')return;
    const def=MANEUVERS[plan.kind]||MANEUVERS.standard;
    // Для подсказки путь показывается при успехе без лишних ступеней.
    const shown=def.test==null?plan:maneuverPlan(s,input,{success:true,degrees:0});
    const move=plotMove(start,rotation,{dist:shown.dist,turns:shown.turns});
    const end={x:Math.max(0,Math.min(cols-1,move.position.x)),y:Math.max(0,Math.min(rows-1,move.position.y))};
    const hazards=hazardsOnPath(zones,move.path);
    const mod=def.test!=null?def.test+(hazards.length?HAZARD_STEP:0):hazards.length?10:null;
    const opt={input,label:describeManeuver(shown,{full:input.full}),kind:plan.kind,dist:shown.dist,turns:shown.turns,path:move.path,end,rotation:move.rotation,mod,hazards:hazards.map(z=>z.id),
      difficulty:difficulty(mod),notes:shown.notes,firePenalty:shown.firePenalty,fallback:def.test==null?null:fallbackLabel(s,input)};
    const key=`${end.x}:${end.y}:${move.rotation}`,prev=out.get(key);
    const rank=o=>(o.mod??100)*100-o.turns.length*10-(o.input.speedDelta?5:0)-o.dist*0.01;
    if(!prev||rank(opt)>rank(prev))out.set(key,opt);
  };
  const speeds=s.base?.noSpeedChange?[0]:[0,-1,1];
  for(const full of [false,true])for(const speedDelta of speeds){
    let base=full?live.speed:Math.floor(live.speed/2);if(s.effects?.flank)base+=s.effects.flank;
    const d=Math.max(0,Math.min(live.speed*2,base+speedDelta));
    add({full,turns:[],speedDelta});
    if(!live.canTurn)continue;
    for(const dir of [-1,1]){
      for(const a of angles)for(let at=1;at<=Math.max(1,d);at++)add({full,turns:[{at:Math.min(at,d),delta:dir*a}],speedDelta});
      for(const dir2 of [-1,1])for(let a1=1;a1<d;a1++)for(let a2=a1+1;a2<=d;a2++)add({full,turns:[{at:a1,delta:dir*step},{at:a2,delta:dir2*step}],speedDelta});
    }
  }
  return [...out.values()].sort((a,b)=>(b.mod??100)-(a.mod??100)||a.dist-b.dist);
}
/** Что будет при провале теста — подпись для панели. */
export function fallbackLabel(s,input){
  const plan=maneuverPlan(s,input,{success:false});
  return plan.turns.length?`базовый поворот ${plan.turns[0].delta<0?'влево':'вправо'} на ${Math.abs(plan.turns[0].delta)}° ${plan.turns[0].at>=plan.dist?'в конце':`после ${plan.turns[0].at} ПЕ`}, ${plan.dist} ПЕ`:`прямо ${plan.dist} ПЕ`;
}

/** Клетки, которые накрывает орудие: normal — до дальности, long — до двойной (−10). */
export function weaponCoverage(weapon,slot,hullClass,cell,rotation,{cols=200,rows=200}={}){
  const out=[];
  if(!weapon)return out;
  if(weapon.kind==='torpedo'){
    const [dx,dy]=headingVector(rotation),n=10+(weapon.launchBonus||0);
    for(let i=1;i<=n;i++){const c={x:cell.x+dx*i,y:cell.y+dy*i};if(c.x<0||c.y<0||c.x>=cols||c.y>=rows)break;out.push({...c,band:'path'});}
    return out;
  }
  if(weapon.kind==='bay')return out;
  const arcs=weapon.kind==='nova'?['prow']:weaponArcs(slot,hullClass);
  const range=weapon.range,max=weapon.kind==='nova'?range:range*2,straight=weapon.heavy&&slot==='prow';
  const [hx,hy]=headingVector(rotation);
  for(let y=Math.max(0,cell.y-max);y<=Math.min(rows-1,cell.y+max);y++)for(let x=Math.max(0,cell.x-max);x<=Math.min(cols-1,cell.x+max);x++){
    const c={x,y},d=cellDistance(cell,c);if(!d||d>max)continue;
    if(!arcs.includes(arcTo(cell,rotation,c)))continue;
    if(straight){const k=Math.max(Math.abs(x-cell.x),Math.abs(y-cell.y));if(x-cell.x!==hx*k||y-cell.y!==hy*k)continue;}
    if(weapon.kind==='nova'&&d<=weapon.minRange)continue;
    out.push({x,y,band:weapon.kind==='nova'||d<=range?'normal':'long'});
  }
  return out;
}
export const SLOT_COLOR={prow:0xf0c64a,dorsal:0x7fd1ff,port:0xff6b6b,starboard:0x5fe08a,keel:0xc792ea};
/**
 * 0.124.0: варианты по конечным клеткам — одна метка на клетку. best — самый лёгкий курс (без теста, потом с лучшим модификатором,
 * потом с меньшим числом поворотов); list — индексы всех курсов этой клетки.
 */
export function groupByCell(options){
  const easy=o=>(o.mod==null?1000:o.mod)*10-o.turns.length;
  const cells=new Map();
  options.forEach((o,i)=>{const k=`${o.end.x}:${o.end.y}`;let c=cells.get(k);if(!c){c={key:k,x:o.end.x,y:o.end.y,best:i,list:[]};cells.set(k,c);}
    c.list.push(i);if(easy(o)>easy(options[c.best]))c.best=i;});
  return [...cells.values()];
}
/**
 * 0.125.0: варианты ПК-манёвра — все клетки, куда корабль может прийти за ход (от половины до полной скорости),
 * с поворотами на 45° после «инерции». Тестов нет: цвет зелёный, оранжевый — путь через явление (его последствия наступят сами).
 */
export function pcManeuverOptions(s,start,rotation,{zones=[],cols=Infinity,rows=Infinity}={}){
  const L=pcLimits(s),out=new Map();
  const free={key:'free',label:'без теста',color:0x6fdc8c},warn={key:'hazard',label:'через явление',color:0xf09a4a};
  const walk=(pos,rot,i,since,turns,path)=>{
    if(i>=L.min){
      const end={x:Math.max(0,Math.min(cols-1,pos.x)),y:Math.max(0,Math.min(rows-1,pos.y))},hazards=hazardsOnPath(zones,path);
      const opt={input:{pc:true,dist:i,turns:turns.map(t=>({...t}))},label:`${i} ПЕ${turns.length?`, повороты: ${turns.map(t=>`${t.delta<0?'влево':'вправо'} после ${t.at}`).join(', ')}`:', прямо'}`,
        kind:'standard',dist:i,turns,path:[...path],end,rotation:rot,mod:hazards.length?0:null,hazards:hazards.map(z=>z.id),difficulty:hazards.length?warn:free,notes:[],firePenalty:0,fallback:null};
      const key=`${end.x}:${end.y}:${rot}`,prev=out.get(key);
      const rank=o=>(o.mod==null?1:0)*1000-o.turns.length*10-o.dist*0.01;
      if(!prev||rank(opt)>rank(prev))out.set(key,opt);
    }
    if(i>=L.max)return;
    const [dx,dy]=headingVector(rot),np={x:pos.x+dx,y:pos.y+dy};
    if(np.x<0||np.y<0||np.x>=cols||np.y>=rows)return;
    const ni=i+1,ns=since+1,npath=[...path,np];
    walk(np,rot,ni,ns,turns,npath);
    if(L.canTurn&&ns>=L.inertia)for(const d of [-45,45])walk(np,(rot+d+360)%360,ni,0,[...turns,{at:ni,delta:d}],npath);
  };
  walk({...start},((Math.round(rotation/45)*45)%360+360)%360,0,0,[],[{...start}]);
  return [...out.values()].sort((a,b)=>(b.mod??100)-(a.mod??100)||a.dist-b.dist);
}
