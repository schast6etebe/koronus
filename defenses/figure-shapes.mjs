// Фигурка персонажа: форма шести зон попадания и общие константы. Рисунок 200×280, все стили используют одни и те же зоны.
export const DEFAULT_ARMOR_LEVELS=[1,4,7];
export const ZONE_IDS=['head','body','rightArm','leftArm','rightLeg','leftLeg'];
export const ZONE_LABELS={head:'Голова',body:'Туловище',leftArm:'Левая рука',rightArm:'Правая рука',leftLeg:'Левая нога',rightLeg:'Правая нога'};
/** Короткие подписи для тесных мест. */
export const ZONE_SHORT={head:'Гол.',body:'Тул.',leftArm:'Л. рука',rightArm:'П. рука',leftLeg:'Л. нога',rightLeg:'П. нога'};

// Левая рука и нога — слева от зрителя; правые зеркальные (x → 200 − x).
const LEFT_ARM='M69 66 C61 66 55 71 53 80 L47 112 C46 118 44 124 43 130 L39 150 C38 156 41 160 46 160 C50 160 53 157 54 153 L60 131 C62 125 64 119 66 113 L71 86 C72 79 73 71 69 66Z';
const LEFT_LEG='M80 154 C86 159 93 162 100 162 L100 168 C99 184 97 196 96 208 C95 222 94 234 94 246 L95 254 C97 258 98 262 94 263 L76 263 C71 263 71 259 75 256 L79 253 C80 242 80 230 79 216 C78 204 76 190 76 176 C76 168 77 160 80 154Z';
/** Зеркало пути с абсолютными командами M L C Q H V Z: x → 200 − x. */
export function mirrorPath(d){
  const fix=n=>+(200-n).toFixed(1);
  return d.replace(/([MLCQHV])([^MLCQHVZ]*)/g,(all,cmd,rest)=>{
    const n=rest.trim().split(/[\s,]+/).filter(Boolean).map(Number);
    if(cmd==='V')return `V${n[0]} `;
    if(cmd==='H')return `H${fix(n[0])} `;
    const out=[];
    for(let i=0;i<n.length;i+=2)out.push(`${fix(n[i])} ${n[i+1]}`);
    return cmd+out.join(' ')+' ';
  }).replace(/\s+Z/g,'Z').replace(/\s+([MLCQHV])/g,' $1').trim();
}
export const PATHS={
  head:'M100 12 C111 12 117 21 117 32 C117 42 112 50 106 54 L106 59 L94 59 L94 54 C88 50 83 42 83 32 C83 21 89 12 100 12Z',
  body:'M94 59 L106 59 C114 60 123 61 128 65 C132 68 132 74 131 82 L128 112 C127 124 124 134 122 146 L120 156 C113 160 107 162 100 162 C93 162 87 160 80 156 L78 146 C76 134 73 124 72 112 L69 82 C68 74 68 68 72 65 C77 61 86 60 94 59Z',
  leftArm:LEFT_ARM,rightArm:mirrorPath(LEFT_ARM),leftLeg:LEFT_LEG,rightLeg:mirrorPath(LEFT_LEG),
};
/** Центр каждой зоны: сюда ставятся числа и отметки ран. */
export const CENTERS={head:[100,33],body:[100,104],leftArm:[55,110],rightArm:[145,110],leftLeg:[87,208],rightLeg:[113,208]};
/** Порядок для легенд и таблиц. */
export const ZONE_ORDER=['head','body','rightArm','leftArm','rightLeg','leftLeg'];

/** Уровень брони для раскраски пластин: 0..3 по порогам из настроек. */
export function armorVisual(value,levels=DEFAULT_ARMOR_LEVELS){
  const n=Math.max(0,Number(value)||0),
    cuts=levels.length===3&&levels.every((v,i)=>Number(v)>0&&(!i||v>levels[i-1]))?levels:DEFAULT_ARMOR_LEVELS;
  return {level:n>=cuts[2]?3:n>=cuts[1]?2:n>=cuts[0]?1:0,opacity:Math.min(0.9,0.15+n*0.075)};
}
