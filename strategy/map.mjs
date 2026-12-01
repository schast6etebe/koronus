// Стратегическая карта: данные карты, регионы, импорт/экспорт, генерация границ, маршруты.
// Чистые функции без Foundry. Карта хранится во флаге сцены koronus.strategy.
import {fitGrid,hexCount,neighbors,neighborsDir,distance,edgeKey} from './hexgrid.mjs';
import {TERRAIN,enterCost,armyMP,armyMoveClass} from './terrain.mjs';

export const MAP_VERSION=1;
export const FORMAT='koronus-strategy';
export const BUILDINGS={'':'Нет',base:'Главная база',landing:'Посадочная площадка',depot:'Склад',fort:'Укрепление',auspex:'Пеленгатор',retraining:'Переподготовка',temple:'Храм'};
/** Постройки, где появляются купленные отряды. */
export const SPAWN_BUILDINGS=['base','landing'];

// ---------- кодирование принадлежности гексов регионам: 2 символа base36 на гекс, «..» — ничей ----------
export function encodeRegionMap(arr){return arr.map(v=>v<0?'..':v.toString(36).padStart(2,'0')).join('');}
export function decodeRegionMap(str,n){
  const out=new Array(n).fill(-1);
  for(let i=0;i<n;i++){const c=str?.slice(2*i,2*i+2);out[i]=!c||c==='..'?-1:parseInt(c,36);}
  return out;
}
const cache=new WeakMap();
/** Номер региона каждого гекса (кэшируется по объекту карты). */
export function regionIndex(map){
  let v=cache.get(map);
  if(!v||v.src!==map.regionMap){v={src:map.regionMap,arr:decodeRegionMap(map.regionMap,hexCount(map.grid))};cache.set(map,v);}
  return v.arr;
}
export const regionOfHex=(map,i)=>{const r=regionIndex(map)[i];return r>=0?map.regions[r]:null;};
export const hexesOfRegion=(map,regionId)=>{const k=map.regions.findIndex(r=>r.id===regionId),arr=regionIndex(map),out=[];arr.forEach((v,i)=>{if(v===k)out.push(i);});return out;};

let seq=0;
export const newId=prefix=>`${prefix}${Date.now().toString(36)}${(seq++).toString(36)}${Math.random().toString(36).slice(2,6)}`;

/** Пустая карта, вписанная в сцену width×height, cols столбцов. */
export function blankMap({name='Стратегическая карта',width,height,cols=60,terrain=null}){
  const grid=fitGrid(width,height,cols),n=hexCount(grid);
  return {version:MAP_VERSION,name,grid,terrain:terrain||'p'.repeat(n),regionMap:'..'.repeat(n),regions:[],rivers:[],
    turn:0,cycle:{length:10},income:{},colors:{},prices:{},costs:{},unitMP:{},vision:2,battles:[],participants:[]};
}
/** Особенности региона (настраивает ведущий; список будет расти). */
export const REGION_FEATURES={
  wild:{label:'Дикие земли',text:'Здесь живут дикари: засады вождя, союзные племена в боях (отношения с Дикарями).'},
  guaranteedLoss:{label:'Гарантированные потери',text:'Армии здесь всегда теряют 10% хитов за ход, что бы ни было со снабжением.'},
};
export const regionHas=(r,feature)=>Array.isArray(r?.features)&&r.features.includes(feature);
/** Укрепление есть в каждом регионе (1-я постройка): уровень 1…5. */
export const fortLevelOf=r=>Math.max(1,Math.min(5,Math.trunc(Number(r?.fortLevel)||1)));
/** 2-я постройка региона (на выбор); старое значение 'fort' — это пустой второй слот. */
export const secondBuilding=r=>r?.building&&r.building!=='fort'?r.building:'';
export function region(data={}){
  // Поля, которые ведёт игра (уровень укрепления, стройка, гарнизон, изученность), сохраняются при правке ведущим.
  const {fortLevel,construction,surveyed,garrison,church,penance,rebellion}=data;
  return {...(church?{church}:{}),...(penance?{penance:true}:{}),...(rebellion?{rebellion}:{}),
    ...(Number(data.order)?{order:Math.max(-100,Math.min(100,Math.round(Number(data.order))))}:{}),...(Number(data.taint)>0?{taint:Math.round(Number(data.taint))}:{}),...(fortLevel!=null?{fortLevel:Math.max(1,Math.min(5,Math.trunc(Number(fortLevel)||1)))}:{}),...(construction?{construction}:{}),...(surveyed?{surveyed}:{}),...(garrison?{garrison}:{}),
    features:(Array.isArray(data.features)?data.features:[]).filter(f=>REGION_FEATURES[f]),
    id:data.id||newId('r'),name:String(data.name||'Регион').slice(0,80),capital:Number.isInteger(data.capital)?data.capital:-1,
    owner:String(data.owner||''),resource:String(data.resource||'').slice(0,120),supply:Math.max(0,Number(data.supply)||0),
    building:data.building in BUILDINGS&&data.building!=='fort'?data.building:'',notes:String(data.notes||'').slice(0,2000),hidden:!!data.hidden};
}
const passable=(map,i)=>map.terrain[i]!=='x';
const walkable=(map,i)=>enterCost(map,i,'foot')!=null;

/** Детерминированный генератор случайных чисел (для повторяемой генерации). */
function rng(seed){let s=seed>>>0||1;return ()=>{s^=s<<13;s^=s>>>17;s^=s<<5;return ((s>>>0)%1e9)/1e9;};}

/** Центры будущих регионов: равномерно разнесённые проходимые гексы (дальняя точка). */
export function pickSeeds(map,count,seed=7){
  const n=hexCount(map.grid),cand=[];for(let i=0;i<n;i++)if(walkable(map,i))cand.push(i);
  if(!cand.length)return [];
  const r=rng(seed),seeds=[cand[Math.floor(r()*cand.length)]],best=new Array(n).fill(Infinity);
  while(seeds.length<Math.min(count,cand.length)){
    const last=seeds.at(-1);let far=-1,fd=-1;
    for(const i of cand){const d=distance(map.grid,i,last);if(d<best[i])best[i]=d;if(best[i]>fd){fd=best[i];far=i;}}
    if(fd<=0)break;seeds.push(far);
  }
  return seeds;
}
/**
 * Раздел карты на регионы от центров: каждый гекс достаётся ближайшему центру по «цене» местности,
 * поэтому хребты и озёра сами становятся границами. Существующие названия и свойства сохраняются по порядку.
 */
export function growRegions(map,seeds,names=[]){
  const n=hexCount(map.grid),owner=new Array(n).fill(-1),dist=new Array(n).fill(Infinity),g=map.grid;
  const stepCost=i=>{const c=enterCost(map,i,'foot');return c==null?4:c;};
  // Простая очередь с приоритетом на массиве корзин (цены небольшие целые).
  const buckets=[];const push=(d,i)=>{(buckets[d]??=[]).push(i);};
  seeds.forEach((s,k)=>{if(s>=0&&s<n&&passable(map,s)){owner[s]=k;dist[s]=0;push(0,s);}});
  for(let d=0;d<buckets.length;d++){const b=buckets[d];if(!b)continue;
    for(const i of b){if(dist[i]!==d)continue;
      for(const nb of neighbors(g,i)){if(!passable(map,nb))continue;const nd=d+stepCost(nb);
        if(nd<dist[nb]){dist[nb]=nd;owner[nb]=owner[i];push(nd,nb);}}}}
  const old=map.regions||[];
  const regions=seeds.map((s,k)=>region({...(old[k]||{}),id:old[k]?.id,name:names[k]||old[k]?.name||`Регион ${k+1}`,capital:s}));
  const out={...map,regions,regionMap:encodeRegionMap(owner)};
  return fixCapitals(out);
}
/** Столица региона должна быть проходимой пешком: иначе её нельзя занять. Сдвигаем к ближайшему проходимому гексу региона. */
export function fixCapitals(map){
  const arr=regionIndex(map),g=map.grid;
  map.regions=map.regions.map((r,k)=>{
    if(r.capital>=0&&arr[r.capital]===k&&walkable(map,r.capital))return r;
    const own=[];arr.forEach((v,i)=>{if(v===k&&walkable(map,i))own.push(i);});
    if(!own.length)return {...r,capital:r.capital>=0?r.capital:-1};
    const from=r.capital>=0?r.capital:own[0];
    own.sort((a,b)=>distance(g,a,from)-distance(g,b,from));
    return {...r,capital:own[0]};
  });
  return map;
}
/** Соседство регионов: пары, у которых есть общая сторона гексов. */
export function regionNeighbors(map){
  const arr=regionIndex(map),g=map.grid,out=new Map();
  map.regions.forEach(r=>out.set(r.id,new Set()));
  arr.forEach((v,i)=>{if(v<0)return;for(const nb of neighbors(g,i)){const w=arr[nb];if(w>=0&&w!==v){out.get(map.regions[v].id).add(map.regions[w].id);}}});
  return out;
}

// ---------- импорт и экспорт ----------
/** Строка импорта: JSON карты без игрового состояния (владельцев, армий, ходов). */
export function exportMap(map,{image='',includeState=false}={}){
  const regions=map.regions.map(r=>{const o={name:r.name,capital:r.capital};for(const k of ['resource','building','notes'])if(r[k])o[k]=r[k];if(r.supply)o.supply=r.supply;if(includeState&&r.owner)o.owner=r.owner;return o;});
  return JSON.stringify({format:FORMAT,version:MAP_VERSION,name:map.name,image,width:map.grid.width,height:map.grid.height,
    grid:{cols:map.grid.cols},terrain:map.terrain,regionMap:map.regionMap,regions,rivers:map.rivers||[],
    pois:(map.pois||[]).map(p=>({hex:p.hex,type:p.type,name:p.name,...(p.notes?{notes:p.notes}:{}),...(p.key?{key:true}:{})}))});
}
/** Разбор строки импорта. Ошибки — на русском, с указанием, что не так. */
export function importMap(text,{keep=null}={}){
  let o;try{o=typeof text==='string'?JSON.parse(text.trim()):text;}catch(e){throw new Error('Строка импорта не читается: это должен быть JSON карты.');}
  if(o?.format!==FORMAT)throw new Error('Это не карта Коронуса (нет format: "koronus-strategy").');
  const width=Number(o.width),height=Number(o.height);
  if(!(width>0&&height>0))throw new Error('В карте нет размеров сцены (width, height).');
  const map=blankMap({name:o.name||'Стратегическая карта',width,height,cols:o.grid?.cols});
  const n=hexCount(map.grid);
  if(typeof o.terrain!=='string'||o.terrain.length!==n)throw new Error(`Местность не совпадает с сеткой: нужно ${n} символов, пришло ${o.terrain?.length??0}.`);
  const bad=[...new Set([...o.terrain].filter(c=>!TERRAIN[c]))];
  if(bad.length)throw new Error(`Неизвестные виды местности: ${bad.join(', ')}.`);
  map.terrain=o.terrain;
  if(o.regionMap!=null){if(typeof o.regionMap!=='string'||o.regionMap.length!==2*n)throw new Error(`Регионы не совпадают с сеткой: нужно ${2*n} символов.`);map.regionMap=o.regionMap;}
  const regs=Array.isArray(o.regions)?o.regions:[];
  map.regions=regs.map((r,k)=>region({...r,id:keep?.regions?.[k]?.id,owner:keep?.regions?.[k]?.owner||r.owner||''}));
  const max=Math.max(-1,...regionIndex(map));
  if(max>=map.regions.length)throw new Error(`Карта ссылается на регион №${max+1}, а регионов ${map.regions.length}.`);
  map.rivers=(o.rivers||[]).map(e=>Array.isArray(e)?edgeKey(e[0],e[1]):String(e)).filter(k=>/^\d+-\d+$/.test(k));
  // Точки интереса из файла карты (0.111.0): без отметок «открыто/исследовано».
  if(Array.isArray(o.pois))map.pois=o.pois.filter(p=>Number.isInteger(Number(p?.hex))&&Number(p.hex)>=0&&Number(p.hex)<n).map(p=>({id:newId('p'),hex:Number(p.hex),type:String(p.type||'ruins'),name:String(p.name||'Точка').slice(0,80),key:!!p.key,notes:String(p.notes||'').slice(0,1000),discovered:[],explored:[],taken:false}));
  if(keep)for(const k of ['turn','cycle','income','colors','prices','costs','unitMP','vision','battles','participants'])if(keep[k]!=null)map[k]=keep[k];
  return fixCapitals(map);
}

// ---------- движение ----------
const isRiver=(map,a,b)=>map.rivers?.length&&map.rivers.includes(edgeKey(a,b));
/** Цена шага армии в гекс to из from: null — нельзя. river — переход реки забирает остаток хода. */
/** Сложная местность — гекс, вход в который пехоте стоит больше 1 (лес, горы, болото и т. п.). */
export const isDifficult=(map,i)=>{const t=TERRAIN[map.terrain?.[i]];return !!t&&Number(t.cost.foot??Infinity)>1;};
export function stepCost(map,from,to,moveClass,army=null){
  // «Переправщик» (пассив командира): горы и ущелья проходимы любой армии; такой шаг, как и переход реки, занимает весь ход и не ускоряется.
  const cross=moveClass!=='air'&&!!army?.mods?.ignoreRivers&&['m','k'].includes(map.terrain?.[to]);
  let c=enterCost(map,to,moveClass);if(c==null&&!cross)return null;
  if(cross)return {cost:1,river:true};
  const td=Number(army?.mods?.terrainDelta)||0;if(td&&moveClass!=='air'&&isDifficult(map,to))c=Math.max(1,c+td);
  // «Прорыв сквозь местность»: в этот ход любая местность стоит 1 очко.
  if(moveClass!=='air'&&army?.breakUntil!=null&&Number(army.breakUntil)>=(Number(map.turn)||0))c=1;
  return {cost:c,river:moveClass!=='air'&&isRiver(map,from,to)};
}
/**
 * Маршрут армии на несколько ходов: самый быстрый по числу ходов, затем по остатку очков.
 * Правила: хотя бы один гекс за ход проходится всегда (если он проходим); переход реки заканчивает ход.
 * blocked — множество гексов, куда входить нельзя (например, занятые врагом при планировании). Возвращает [{hex,turn}] или null.
 */
export function planRoute(map,army,from,to,{blocked=null,maxTurns=40}={}){
  const g=map.grid,mp=armyMP(army,map),cls=armyMoveClass(army);
  if(from===to)return [];
  if(!mp||enterCost(map,to,cls)==null)return null;
  // Состояние: гекс + остаток очков (0..mp) + «уже ходил в этом ходу». Цена: (ход, -остаток).
  const key=(h,left,moved)=>`${h}|${left}|${moved?1:0}`;
  const best=new Map(),prev=new Map(),heap=[];
  const less=(a,b)=>a.turn!==b.turn?a.turn<b.turn:a.left>b.left;
  const push=s=>{heap.push(s);let i=heap.length-1;while(i>0){const p=(i-1)>>1;if(less(heap[p],heap[i]))break;[heap[p],heap[i]]=[heap[i],heap[p]];i=p;}};
  const pop=()=>{const top=heap[0],last=heap.pop();if(heap.length){heap[0]=last;let i=0;for(;;){const l=2*i+1,r=l+1;let m=i;if(l<heap.length&&less(heap[l],heap[m]))m=l;if(r<heap.length&&less(heap[r],heap[m]))m=r;if(m===i)break;[heap[m],heap[i]]=[heap[i],heap[m]];i=m;}}return top;};
  const start={h:from,left:mp,moved:false,turn:0};best.set(key(from,mp,false),start);push(start);
  while(heap.length){
    const s=pop(),k=key(s.h,s.left,s.moved);if(best.get(k)!==s)continue;
    if(s.h===to)return unwind(prev,k,best);
    if(s.turn>maxTurns)break;
    for(const nb of neighbors(g,s.h)){
      if(blocked?.has(nb)&&nb!==to)continue;
      const st=stepCost(map,s.h,nb,cls,army);if(!st)continue;
      let next;
      if(s.left>=st.cost)next={h:nb,left:st.river?0:s.left-st.cost,moved:true,turn:s.turn};
      else if(!s.moved)next={h:nb,left:0,moved:true,turn:s.turn};
      else{const left=mp>=st.cost?mp-st.cost:0;next={h:nb,left:st.river?0:left,moved:true,turn:s.turn+1};}
      const nk=key(next.h,next.left,next.moved),cur=best.get(nk);
      if(!cur||less(next,cur)){best.set(nk,next);prev.set(nk,k);push(next);}
    }
  }
  return null;
}
function unwind(prev,k,best){const out=[];while(prev.has(k)){const s=best.get(k);out.push({hex:s.h,turn:s.turn});k=prev.get(k);}return out.reverse();}

/**
 * Движение армии в этом ходу по её маршруту (order.path — гексы по порядку).
 * Возвращает шаги [{hex,t}] — t от 0 до 1, доля хода при входе в гекс. Последний гекс армия занимает до конца хода.
 */
export function stepsThisTurn(map,army){
  const path=army.order?.path||[],mp=armyMP(army,map),cls=armyMoveClass(army),out=[];
  if(!mp)return out;
  let at=army.hex,left=mp,moved=false;
  for(const h of path){
    const st=stepCost(map,at,h,cls,army);if(!st)break;
    if(left>=st.cost){left-=st.cost;}
    else if(!moved){left=0;}
    else break;
    out.push({hex:h,t:Math.min(1,(mp-left)/mp)||1});
    moved=true;at=h;
    if(st.river){left=0;}
    if(left<=0)break;
  }
  // Время входа не может уменьшаться (минимальный шаг входит в самом конце хода).
  for(let i=1;i<out.length;i++)if(out[i].t<out[i-1].t)out[i].t=out[i-1].t;
  return out;
}
/** Гексы, куда армия дойдёт в этом ходу (для подсветки). */
export function reachableThisTurn(map,army){
  const g=map.grid,mp=armyMP(army,map),cls=armyMoveClass(army),out=new Map();
  if(!mp)return out;
  const best=new Map([[army.hex,mp]]),queue=[{h:army.hex,left:mp,moved:false}];
  while(queue.length){
    queue.sort((a,b)=>b.left-a.left);const s=queue.shift();
    for(const nb of neighbors(g,s.h)){
      const st=stepCost(map,s.h,nb,cls,army);if(!st)continue;
      let left;if(s.left>=st.cost)left=st.river?0:s.left-st.cost;else if(!s.moved)left=0;else continue;
      if(!out.has(nb)||out.get(nb)<left){out.set(nb,left);}
      if((best.get(nb)??-1)<left){best.set(nb,left);if(left>0)queue.push({h:nb,left,moved:true});}
    }
  }
  out.delete(army.hex);
  return out;
}
/** Номера ходов вдоль уже отданного маршрута (для показа): те же правила, что у движения. */
export function pathTurns(map,army){
  const mp=armyMP(army,map),cls=armyMoveClass(army),out=[];
  if(!mp)return out;
  let at=army.hex,left=mp,moved=false,turn=0;
  for(const h of army.order?.path||[]){
    const st=stepCost(map,at,h,cls,army);if(!st)break;
    if(left>=st.cost)left-=st.cost;
    else if(!moved)left=0;
    else{turn++;left=mp>=st.cost?mp-st.cost:0;}
    moved=true;out.push({hex:h,turn});at=h;
    if(st.river)left=0;
  }
  return out;
}
export {neighborsDir};
