// Стратегическая карта: местность, классы движения и скорость армий.
// Числа — стартовые, баланс настраивается позже (ведущий может переопределить их в данных карты).

/**
 * Местность гекса. cost — цена входа для класса движения: foot (пехота), vehicle (лёгкая и средняя техника),
 * heavy (тяжёлая техника и артиллерия), air (авиация). null — непроходимо.
 */
export const TERRAIN={
  p:{label:'Равнина',color:0xb9ab8a,cost:{foot:1,vehicle:1,heavy:1,air:1}},
  d:{label:'Дорога',color:0xd8c9a0,cost:{foot:1,vehicle:1,heavy:1,air:1}},
  h:{label:'Скалы и холмы',color:0x7d6b5a,cost:{foot:2,vehicle:2,heavy:3,air:1}},
  m:{label:'Горный хребет',color:0x4a3f38,cost:{foot:3,vehicle:null,heavy:null,air:1}},
  k:{label:'Перевал, ущелье',color:0x9a7a55,cost:{foot:2,vehicle:2,heavy:2,air:1}},
  f:{label:'Джунгли, мутировавшая флора',color:0x4f7a35,cost:{foot:2,vehicle:4,heavy:4,air:1}},
  s:{label:'Трясина, болото',color:0x5d6b3c,cost:{foot:2,vehicle:4,heavy:null,air:1}},
  g:{label:'Гейзеры, ядовитые низины',color:0xb8b04a,cost:{foot:2,vehicle:2,heavy:3,air:1}},
  u:{label:'Руины, обломки',color:0x8a7f74,cost:{foot:2,vehicle:3,heavy:3,air:1}},
  r:{label:'Аномальная зона',color:0xa33a2a,cost:{foot:2,vehicle:2,heavy:2,air:1}},
  a:{label:'Кислотное озеро',color:0xd8d23a,cost:{foot:null,vehicle:null,heavy:null,air:1}},
  l:{label:'Лава',color:0xe0541c,cost:{foot:null,vehicle:null,heavy:null,air:1}},
  o:{label:'Вода, море',color:0x3a6a9a,cost:{foot:null,vehicle:null,heavy:null,air:1}},
  x:{label:'Вне карты',color:0x111111,cost:{foot:null,vehicle:null,heavy:null,air:null}},
};
export const TERRAIN_KEYS=Object.keys(TERRAIN);
/** Местность, где обычный командир может устроить засаду (своё правило): холмы, горы, перевал, джунгли, болото, руины. */
export const AMBUSH_TERRAIN=Object.freeze(new Set(['h','m','k','f','s','u']));
export const terrainOf=(map,i)=>TERRAIN[map.terrain?.[i]]?TERRAIN[map.terrain[i]]:TERRAIN.p;
/** Цена входа с учётом переопределений ведущего (map.costs[key][class]). */
export function enterCost(map,i,moveClass){
  const key=TERRAIN[map.terrain?.[i]]?map.terrain[i]:'p';
  const over=map.costs?.[key];
  const v=over&&moveClass in over?over[moveClass]:TERRAIN[key].cost[moveClass];
  return v==null?null:Number(v);
}

// ---------- отряды и скорость ----------
/** Класс движения по типу отряда. Авиация — по категории шаблона ростера. */
export const MOVE_CLASS={lightInfantry:'foot',infantry:'foot',heavyInfantry:'foot',other:'foot',lightVehicle:'vehicle',mediumTank:'vehicle',heavyTank:'heavy',artillery:'heavy',air:'air'};
/** Очки хода на стратегической карте по типу отряда. Разница скоростей сознательно небольшая. */
export const UNIT_MP={lightInfantry:3,infantry:3,heavyInfantry:2,other:3,lightVehicle:4,mediumTank:3,heavyTank:2,artillery:2,air:5};
const CLASS_RANK={air:0,foot:1,vehicle:2,heavy:3};
export const unitKind=u=>u?.air?'air':(u?.kind in UNIT_MP?u.kind:'other');
/** Класс движения армии — самый тяжёлый из её отрядов. Армия из одной авиации летит. */
export function armyMoveClass(army){
  const units=(army.units||[]).filter(u=>u.status!=='destroyed');
  if(!units.length)return 'foot';
  return units.map(u=>MOVE_CLASS[unitKind(u)]).reduce((a,b)=>CLASS_RANK[b]>CLASS_RANK[a]?b:a,'air');
}
/** Очки хода армии — по самому медленному отряду, плюс форсированный марш. */
export function armyMP(army,map={}){
  const units=(army.units||[]).filter(u=>u.status!=='destroyed');
  if(!units.length)return 0;
  const table={...UNIT_MP,...(map.unitMP||{})};
  const base=Math.min(...units.map(u=>Number(table[unitKind(u)])||1));
  // Бонусы героев и эффекты (марш-бросок, устрашение) — army.mods; меньше 1 очко хода не бывает.
  return Math.max(1,base+(army.order?.forced?1:0)+(Number(army.mods?.mp)||0));
}

// ---------- распознавание местности по цвету картинки ----------
/** RGB (0–255) в HSV: h 0–360, s и v 0–1. */
export function hsv(r,g,b){
  r/=255;g/=255;b/=255;const mx=Math.max(r,g,b),mn=Math.min(r,g,b),d=mx-mn;
  let h=0;if(d){if(mx===r)h=60*(((g-b)/d)%6);else if(mx===g)h=60*((b-r)/d+2);else h=60*((r-g)/d+4);}
  return {h:(h+360)%360,s:mx?d/mx:0,v:mx};
}
/**
 * Грубая местность по среднему цвету гекса и доле «тёмных» пикселей. Это черновик для ведущего:
 * художественная карта не несёт точной местности, поэтому результат правится кистью.
 * sample: {r,g,b, dark (0–1 доля тёмных пикселей), yellow, green, red, orange (доли пикселей своего цвета)}.
 */
export function classifyColor(sample){
  const {yellow=0,green=0,red=0,orange=0,dark=0}=sample;
  if(orange>0.25)return 'l';
  if(yellow>0.35)return 'a';
  if(red>0.3)return 'r';
  if(green>0.35)return 'f';
  if(yellow>0.15)return 'g';
  // Тёмные скалы на художественной карте не отличить от тени равнины: только почти чёрное — холмы, хребты рисует ведущий.
  if(dark>0.6)return 'h';
  return 'p';
}
/** Цветовая категория одного пикселя для подсчёта долей. */
export function pixelKind(r,g,b){
  const {h,s,v}=hsv(r,g,b);
  if(v<0.12)return 'dark';
  if(s>0.45&&v>0.45&&h>=10&&h<35)return 'orange';
  if(s>0.45&&v>0.25&&(h<10||h>=345))return 'red';
  if(s>0.45&&v>0.55&&h>=45&&h<70)return 'yellow';
  if(s>0.3&&v>=0.1&&v<=0.55&&h>=38&&h<160)return 'green';
  return 'other';
}
