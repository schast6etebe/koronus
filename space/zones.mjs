// Зоны поля боя: небесные явления базовой книги (глава VIII, «Небесные явления» и «Звёздные феномены в бою»),
// планеты как укрытие, а также свои зоны ведущего (домашнее правило). Чистые функции без Foundry.

/**
 * augur — штраф ко всем тестам с авгурами (длительные действия обнаружения) для корабля в зоне.
 * hazard — явление, при пролёте через которое манёвр на ступень сложнее, а провал имеет последствия.
 * manual — что остаётся на ведущем.
 */
export const ZONE_TYPES={
  asteroids:{label:'Астероидное поле',color:'#9a8358',augur:-10,hazard:true,
    rule:'Манёвр через поле на ступень сложнее (обычный ход — рутинный тест +10). Провал: 1к5+1 урона прочности за каждую ступень провала, щиты не спасают. Авгуры −10.',
    manual:'Укрытие и внезапность в первом раунде — решает ведущий.'},
  nebula:{label:'Туманность',color:'#7b5bb5',augur:-30,hazard:true,rangeRoll:'3d10',
    rule:'Манёвр на ступень сложнее. Дальность стрельбы корабля в туманности и по нему — не больше 3к10 ПЕ (бросается при создании). Авгуры −30.',
    manual:'Тихий ход: +30 к манёврам; укрытие и внезапность — вручную.'},
  iceRing:{label:'Ледяное кольцо',color:'#86c2de',augur:-20,hazard:true,
    rule:'Манёвр на ступень сложнее. Провал на 2+ ступени: 3к10 урона прочности, щиты не спасают. Авгуры −20.',manual:''},
  gravTide:{label:'Гравитационный прилив',color:'#c8673a',augur:0,hazard:true,hidden:true,
    rule:'Скрыт: обнаруживается «Активными ауспициями» с 2+ ступенями (сложный −20 тест). Манёвр на ступень сложнее. Провал: 1к5 урона без брони и щитов, корабль пойман — каждый ход сложный (−20) тест Пилотирования, при провале ещё 1к5 и корабль стоит.',
    manual:''},
  planet:{label:'Планета или луна',color:'#4f8a52',augur:0,hazard:false,
    rule:'Небесное тело на карте.',manual:'Укрытие от обнаружения и внезапность — решает ведущий. Огонь не перекрывает.'},
  custom:{label:'Своя зона (домашнее правило)',color:'#8c8c8c',augur:0,hazard:false,
    rule:'Модификаторы задаёт ведущий.',manual:''},
};
export const HAZARD_STEP=-10;

/**
 * Зона — «круг из клеток» квадратной сетки: центр (cx, cy) и радиус r в клетках.
 * Клетка в зоне, если её центр не дальше r + ½ от центра зоны. Так граница всегда идёт по краям клеток:
 * корабль либо целиком в зоне, либо целиком вне её.
 */
export const zoneShape=z=>z.cx!=null?{cx:z.cx,cy:z.cy,r:z.r}:{cx:z.x+Math.floor(z.w/2),cy:z.y+Math.floor(z.h/2),r:Math.max(0,Math.floor(Math.min(z.w,z.h)/2))};
export function inZone(zone,cell){
  const {cx,cy,r}=zoneShape(zone),dx=cell.x-cx,dy=cell.y-cy;
  return dx*dx+dy*dy<=(r+0.5)**2;
}
/** Строки клеток зоны: для каждой строки — от и до (включительно). */
export function zoneRows(zone){
  const {cx,cy,r}=zoneShape(zone),rows=[];
  for(let dy=-r;dy<=r;dy++){const half=Math.floor(Math.sqrt(Math.max(0,(r+0.5)**2-dy*dy)));rows.push({y:cy+dy,x0:cx-half,x1:cx+half});}
  return rows;
}
export const zoneCells=zone=>zoneRows(zone).flatMap(r=>Array.from({length:r.x1-r.x0+1},(_,i)=>({x:r.x0+i,y:r.y})));
/** Контур зоны по краям клеток (в клетках, относительно левого верхнего угла габаритов). */
export function zoneOutline(zone){
  const {cx,cy,r}=zoneShape(zone),rows=zoneRows(zone),ox=cx-r,oy=cy-r,pts=[];
  for(const row of rows)pts.push([row.x1+1-ox,row.y-oy],[row.x1+1-ox,row.y+1-oy]);
  for(const row of [...rows].reverse())pts.push([row.x0-ox,row.y+1-oy],[row.x0-ox,row.y-oy]);
  // Убираем точки на прямых, чтобы контур был чище.
  const clean=pts.filter((p,i)=>{const a=pts[(i-1+pts.length)%pts.length],b=pts[(i+1)%pts.length];return !((a[0]===p[0]&&p[0]===b[0])||(a[1]===p[1]&&p[1]===b[1]));});
  return clean;
}
export const zonesAt=(zones,cell)=>(zones||[]).filter(z=>inZone(z,cell));
/** Явления на пути манёвра (включая стартовую клетку). */
export function hazardsOnPath(zones,path){
  const out=[];for(const z of zones||[]){const t=ZONE_TYPES[z.type];if(!(t?.hazard||z.mods?.test))continue;if(path.some(c=>inZone(z,c)))out.push(z);}
  return out;
}
/** Сводка влияния зон на корабль в клетке. */
export function zoneEffects(zones,cell){
  const here=zonesAt(zones,cell),e={augur:0,manoeuvrability:0,detection:0,armour:0,gunnery:0,maxRange:null,notes:[],ids:here.map(z=>z.id)};
  for(const z of here){
    const t=ZONE_TYPES[z.type]||ZONE_TYPES.custom;
    e.augur=Math.min(e.augur,t.augur||0,z.mods?.augur||0);
    if(z.type==='nebula'&&z.maxRange!=null)e.maxRange=e.maxRange==null?z.maxRange:Math.min(e.maxRange,z.maxRange);
    if(z.type==='custom'){const m=z.mods||{};e.manoeuvrability+=Number(m.manoeuvrability)||0;e.detection+=Number(m.detection)||0;e.armour+=Number(m.armour)||0;e.gunnery+=Number(m.gunnery)||0;
      if(Number(m.maxRange))e.maxRange=e.maxRange==null?Number(m.maxRange):Math.min(e.maxRange,Number(m.maxRange));}
    e.notes.push(`${z.name||t.label}: ${zoneSummary(z)}`);
  }
  return e;
}
export function zoneSummary(z){
  const t=ZONE_TYPES[z.type]||ZONE_TYPES.custom;
  if(z.type==='nebula')return `дальность стрельбы ≤ ${z.maxRange} ПЕ, авгуры −30, манёвр на ступень сложнее`;
  if(z.type==='custom'){const m=z.mods||{},b=[];for(const [k,l] of [['manoeuvrability','манёвренность'],['detection','обнаружение'],['armour','броня'],['gunnery','стрельба'],['augur','авгуры']])if(Number(m[k]))b.push(`${l} ${m[k]>0?'+':''}${m[k]}`);
    if(Number(m.maxRange))b.push(`дальность ≤ ${m.maxRange}`);if(m.test)b.push('манёвр на ступень сложнее');if(m.damage)b.push(`провал манёвра: ${m.damage} урона`);return `${b.join(', ')||'без эффектов'} (домашнее правило)`;}
  return t.rule;
}
/** Последствия провала манёвра в явлении. roll(f) → Promise<number>. Возвращает {damage,ignoreArmour,trapped,lines}. */
export async function hazardFailure(zone,failDegrees,roll){
  const lines=[];let damage=0,trapped=false;
  if(zone.type==='asteroids'){for(let i=0;i<Math.max(1,failDegrees);i++)damage+=await roll('1d5+1');lines.push(`Астероиды: ${damage} урона прочности (щиты не спасают).`);}
  if(zone.type==='iceRing'){if(failDegrees>=2){damage=await roll('3d10');lines.push(`Ледяная глыба: ${damage} урона прочности (щиты не спасают).`);}else lines.push('Ледяное кольцо: обошлось без столкновения.');}
  if(zone.type==='gravTide'){damage=await roll('1d5');trapped=true;lines.push(`Гравитационный прилив: ${damage} урона (броня и щиты не спасают), корабль пойман.`);}
  if(zone.type==='nebula')lines.push('Туманность: курс сбит — обычный манёвр.');
  if(zone.type==='custom'&&zone.mods?.damage){damage=await roll(zone.mods.damage);lines.push(`${zone.name||'Зона'}: ${damage} урона прочности.`);}
  return {damage,trapped,lines};
}

/** Случайное поле боя. Зоны кладутся в средней трети карты, чтобы не мешать расстановке. */
export const DENSITY={low:{label:'Редкое',count:3},medium:{label:'Обычное',count:5},high:{label:'Плотное',count:8}};
const SIZE={asteroids:[2,5],nebula:[3,6],iceRing:[2,4],gravTide:[1,2],planet:[1,3],custom:[2,4]};
export function generateField({cols,rows,density='medium',types=['asteroids','nebula','iceRing','gravTide','planet'],rng=Math.random}){
  const n=DENSITY[density]?.count||5,pool=types.filter(t=>ZONE_TYPES[t]&&t!=='custom');if(!pool.length)return [];
  const x0=Math.floor(cols/3),x1=Math.max(x0+1,Math.ceil(2*cols/3)),out=[];
  const ri=(a,b)=>a+Math.floor(rng()*(b-a+1));
  for(let i=0;i<n;i++){
    for(let attempt=0;attempt<30;attempt++){
      const type=pool[Math.floor(rng()*pool.length)],[a,b]=SIZE[type],r=ri(a,b);
      const cx=ri(x0,x1-1),cy=ri(Math.min(r,rows-1),Math.max(r,rows-1-r));
      if(out.some(z=>Math.hypot(z.cx-cx,z.cy-cy)<z.r+r-1))continue;
      out.push({type,cx,cy,r});break;
    }
  }
  return out;
}
/** Зона по центру и радиусу в клетках → габариты (в клетках). */
export const zoneBox=({cx,cy,r})=>({cx,cy,r,x:cx-r,y:cy-r,w:2*r+1,h:2*r+1});
