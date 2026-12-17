// «Владения»: карточки миров с голографической картинкой, которая собирается из параметров мира.
// На игру не влияет — визуальная справка для игроков фракции. Чистые функции.
const O=(...pairs)=>Object.fromEntries(pairs);
export const WORLD_PARAMS={
  cls:{label:'Класс мира',icon:'fa-city',options:O(['civilised','Цивилизованный'],['hive','Мир-улей'],['agri','Аграрный мир'],['forge','Мир-кузница'],['mining','Шахтёрский мир'],['fortress','Мир-крепость'],['shrine','Мир-святыня'],['feudal','Феодальный мир'],['feral','Дикий мир'],['research','Исследовательская станция'],['paradise','Райский мир'],['death','Мир смерти'],['dead','Мёртвый мир'],['war','Мир войны'],['xeno','Мир ксеносов'])},
  type:{label:'Тип планеты',icon:'fa-earth-europe',options:O(['terran','Землеподобная'],['ocean','Океаническая'],['jungle','Джунгли'],['desert','Пустынная'],['ice','Ледяная'],['volcanic','Вулканическая'],['toxic','Токсичная'],['barren','Безжизненный камень'],['gas','Газовый гигант'],['tundra','Тундра'],
    ['swamp','Болотная'],['savanna','Саванна'],['archipelago','Архипелаг'],['crystal','Кристаллическая'],['ash','Пепельная'],['lava','Раскалённая (лава)'],['city','Сплошной город'],['storm','Штормовая'])},
  danger:{label:'Опасность',icon:'fa-skull-crossbones',options:O(['1','1 — спокойный'],['2','2 — неспокойный'],['3','3 — опасный'],['4','4 — смертельный'],['5','5 — проклятый'])},
  size:{label:'Размер',icon:'fa-up-right-and-down-left-from-center',options:O(['small','Малая'],['medium','Средняя'],['large','Большая'],['huge','Огромная'])},
  population:{label:'Население',icon:'fa-people-group',options:O(['none','Нет'],['sparse','Редкое'],['moderate','Умеренное'],['dense','Плотное'],['teeming','Кишащее (миллиарды)'])},
  climate:{label:'Климат',icon:'fa-temperature-half',options:O(['cold','Холодный'],['temperate','Умеренный'],['hot','Жаркий'],['extreme','Экстремальный'])},
  atmosphere:{label:'Атмосфера',icon:'fa-wind',options:O(['none','Нет'],['thin','Разреженная'],['breathable','Пригодная'],['dense','Плотная'],['toxic','Ядовитая'])},
  control:{label:'Власть',icon:'fa-flag',options:O(['dynasty','Династия'],['imperium','Империум'],['independent','Независимый'],['contested','Спорный'],['xenos','Ксеносы'],['chaos','Хаос'])},
  rings:{label:'Кольца',icon:'fa-ring',options:O(['0','Нет'],['1','1'],['2','2'],['3','3'])},
  moons:{label:'Спутники',icon:'fa-moon',options:O(['0','Нет'],['1','1'],['2','2'],['3','3'])},
  // 0.123.0: особенность мира — заметная деталь на голограмме.
  feature:{label:'Особенность 1',icon:'fa-star',options:O(['none','Нет'],['storms','Гигантские бури'],['craters','Кратеры'],['orbital','Орбитальная станция'],['fleet','Флот на орбите'],['shield','Пустотный щит'],['warp','Варп-аномалия'],['ruins','Руины ксеносов'],['scar','Шрам экстерминатуса'],['moonbase','Лунная база'])},
  feature2:{label:'Особенность 2',icon:'fa-star',options:O(['none','Нет'],['storms','Гигантские бури'],['craters','Кратеры'],['orbital','Орбитальная станция'],['fleet','Флот на орбите'],['shield','Пустотный щит'],['warp','Варп-аномалия'],['ruins','Руины ксеносов'],['scar','Шрам экстерминатуса'],['moonbase','Лунная база'])},
  feature3:{label:'Особенность 3',icon:'fa-star',options:O(['none','Нет'],['storms','Гигантские бури'],['craters','Кратеры'],['orbital','Орбитальная станция'],['fleet','Флот на орбите'],['shield','Пустотный щит'],['warp','Варп-аномалия'],['ruins','Руины ксеносов'],['scar','Шрам экстерминатуса'],['moonbase','Лунная база'])},
  // 0.122.0: степень имперской десятины мира (справка для сводки фракции; на игру не влияет).
  tithe:{label:'Десятина',icon:'fa-scale-unbalanced',options:O(['none','Не обложен'],['aptus-non','Аптус Нон (освобождён)'],['solutio-extremis','Солюцио Экстремис'],['solutio-tertius','Солюцио Терциус'],['solutio-secundus','Солюцио Секундус'],['solutio-prima','Солюцио Прима'],
    ['decuma-tertius','Декума Терциус'],['decuma-secundus','Декума Секундус'],['decuma-prima','Декума Прима'],['decuma-particular','Декума Партикулар'],['exactis-tertius','Экзактис Терциус'],['exactis-secundus','Экзактис Секундус'],['exactis-prima','Экзактис Прима'],['exactis-particular','Экзактис Партикулар'],['exactis-extremis','Экзактис Экстремис'])},
};
/** 0.123.0: готовые наборы параметров (выбор в окне мира подставляет значения, дальше можно менять). */
export const WORLD_PRESETS=Object.freeze([
  {id:'hive',label:'Мир-улей',v:{cls:'hive',type:'ash',danger:'3',size:'large',population:'teeming',climate:'hot',atmosphere:'toxic',control:'imperium',tithe:'exactis-prima',feature:'orbital'}},
  {id:'ecumenopolis',label:'Город-планета',v:{cls:'civilised',type:'city',danger:'2',size:'medium',population:'teeming',climate:'temperate',atmosphere:'dense',control:'imperium',tithe:'exactis-secundus',feature:'fleet'}},
  {id:'agri',label:'Аграрный мир',v:{cls:'agri',type:'savanna',danger:'1',size:'large',population:'sparse',climate:'temperate',atmosphere:'breathable',control:'dynasty',tithe:'decuma-prima',feature:'none',moons:'2'}},
  {id:'forge',label:'Мир-кузница',v:{cls:'forge',type:'volcanic',danger:'3',size:'large',population:'dense',climate:'extreme',atmosphere:'toxic',control:'imperium',tithe:'exactis-particular',feature:'orbital',rings:'1'}},
  {id:'lava-forge',label:'Огненная кузница',v:{cls:'forge',type:'lava',danger:'4',size:'medium',population:'moderate',climate:'extreme',atmosphere:'thin',control:'imperium',tithe:'exactis-tertius',feature:'shield'}},
  {id:'death',label:'Мир смерти',v:{cls:'death',type:'jungle',danger:'5',size:'medium',population:'sparse',climate:'hot',atmosphere:'dense',control:'independent',tithe:'solutio-extremis',feature:'storms'}},
  {id:'swamp',label:'Гнилые болота',v:{cls:'feral',type:'swamp',danger:'4',size:'medium',population:'sparse',climate:'hot',atmosphere:'dense',control:'independent',tithe:'none',feature:'none'}},
  {id:'ice',label:'Ледяная пустошь',v:{cls:'mining',type:'ice',danger:'3',size:'small',population:'sparse',climate:'cold',atmosphere:'thin',control:'dynasty',tithe:'decuma-tertius',feature:'craters',moons:'0'}},
  {id:'desert',label:'Пустынный мир',v:{cls:'feudal',type:'desert',danger:'3',size:'large',population:'moderate',climate:'hot',atmosphere:'thin',control:'independent',tithe:'solutio-tertius',feature:'storms',moons:'2'}},
  {id:'ocean',label:'Океан и острова',v:{cls:'civilised',type:'archipelago',danger:'2',size:'large',population:'moderate',climate:'temperate',atmosphere:'breathable',control:'dynasty',tithe:'decuma-secundus',feature:'none',moons:'1'}},
  {id:'shrine',label:'Мир-святыня',v:{cls:'shrine',type:'terran',danger:'1',size:'medium',population:'dense',climate:'temperate',atmosphere:'breathable',control:'imperium',tithe:'aptus-non',feature:'orbital'}},
  {id:'fortress',label:'Мир-крепость',v:{cls:'fortress',type:'tundra',danger:'3',size:'medium',population:'moderate',climate:'cold',atmosphere:'breathable',control:'imperium',tithe:'aptus-non',feature:'shield',moons:'2'}},
  {id:'feral',label:'Дикий мир',v:{cls:'feral',type:'jungle',danger:'3',size:'large',population:'sparse',climate:'hot',atmosphere:'breathable',control:'independent',tithe:'none',feature:'none'}},
  {id:'gas-mine',label:'Газовый гигант-рудник',v:{cls:'mining',type:'gas',danger:'2',size:'huge',population:'sparse',climate:'cold',atmosphere:'dense',control:'dynasty',tithe:'decuma-tertius',feature:'moonbase',rings:'2',moons:'3'}},
  {id:'crystal',label:'Кристальный мир',v:{cls:'research',type:'crystal',danger:'3',size:'small',population:'none',climate:'cold',atmosphere:'none',control:'contested',tithe:'none',feature:'ruins',moons:'1'}},
  {id:'xeno',label:'Мир ксеносов',v:{cls:'xeno',type:'toxic',danger:'4',size:'medium',population:'moderate',climate:'hot',atmosphere:'toxic',control:'xenos',tithe:'none',feature:'ruins'}},
  {id:'dead',label:'Мёртвый мир',v:{cls:'dead',type:'barren',danger:'2',size:'small',population:'none',climate:'extreme',atmosphere:'none',control:'contested',tithe:'none',feature:'scar',moons:'0'}},
  {id:'chaos',label:'Мир под пятой Хаоса',v:{cls:'war',type:'storm',danger:'5',size:'medium',population:'dense',climate:'extreme',atmosphere:'toxic',control:'chaos',tithe:'none',feature:'warp'}},
  {id:'warzone',label:'Мир войны',v:{cls:'war',type:'ash',danger:'5',size:'medium',population:'moderate',climate:'extreme',atmosphere:'dense',control:'contested',tithe:'none',feature:'fleet'}},
  {id:'paradise',label:'Райский мир',v:{cls:'paradise',type:'archipelago',danger:'1',size:'medium',population:'sparse',climate:'temperate',atmosphere:'breathable',control:'dynasty',tithe:'solutio-prima',feature:'none',rings:'1',moons:'2'}},
]);
export const WORLD_DEFAULTS={cls:'civilised',type:'terran',danger:'2',size:'medium',population:'moderate',climate:'temperate',atmosphere:'breathable',control:'dynasty',rings:'0',moons:'1',tithe:'none',feature:'none',feature2:'none',feature3:'none'};
const uid=()=>globalThis.crypto?.randomUUID?.()||`w${Date.now().toString(36)}${Math.random().toString(36).slice(2,7)}`;

/** Мир с проверенными значениями (старые записи {id,name,description} получают значения по умолчанию). */
export function normalizeWorld(w={}){
  const out={id:w.id||uid(),name:String(w.name||'Безымянный мир').trim().slice(0,120),description:String(w.description||'').slice(0,2000),locked:!!w.locked};
  for(const [k,p] of Object.entries(WORLD_PARAMS)){const v=String(w[k]??WORLD_DEFAULTS[k]);out[k]=v in p.options?v:WORLD_DEFAULTS[k];}
  return out;
}
/** Может ли пользователь менять мир: ведущий — всегда, игрок — если мир не закрыт замком. */
export const canEditWorld=(w,isGM)=>isGM||!w?.locked;
export function upsertWorld(data,patch,{isGM=false}={}){
  data.worlds??=[];const i=data.worlds.findIndex(w=>w.id===patch.id);
  if(i>=0&&!canEditWorld(data.worlds[i],isGM))throw new Error('Мир закрыт ведущим.');
  const w=normalizeWorld({...(i>=0?data.worlds[i]:{}),...patch,locked:i>=0?data.worlds[i].locked:false});
  if(i>=0)data.worlds[i]=w;else data.worlds.push(w);return w;
}
export function deleteWorld(data,id,{isGM=false}={}){
  const w=(data.worlds||[]).find(x=>x.id===id);if(!w)throw new Error('Мир не найден.');
  if(!canEditWorld(w,isGM))throw new Error('Мир закрыт ведущим.');data.worlds=data.worlds.filter(x=>x.id!==id);
}
export function toggleWorldLock(data,id,{isGM=false}={}){
  if(!isGM)throw new Error('Замок ставит только ведущий.');const w=(data.worlds||[]).find(x=>x.id===id);if(!w)throw new Error('Мир не найден.');w.locked=!w.locked;return w.locked;
}

// ---------- голограмма (0.123.0: текстура рельефа, климат, особенности, новые постройки) ----------
const CONTROL={dynasty:'#e6c46e',imperium:'#f2f2f2',independent:'#7fd6ff',contested:'#ffb347',xenos:'#7fff9e',chaos:'#ff4d6d'};
const DANGER=['#4fd1c5','#7fd6ff','#ffd166','#ff8c42','#ff4d6d'];
const R={small:40,medium:54,large:66,huge:78};
/** Псевдослучайность по id мира: картинка одна и та же при каждом показе. */
function rng(seed){let h=2166136261;for(const c of String(seed))h=Math.imul(h^c.charCodeAt(0),16777619);return ()=>((h=Math.imul(h^(h>>>15),2246822507)^Math.imul(h^(h>>>13),3266489909))>>>0)/4294967296;}
const f1=n=>Math.round(n*10)/10;

/** Палитры поверхности: море/основа, суша, глубь суши, вершины. */
const BIOME={terran:['#2b7bc0','#4f9f52','#2f7a3b','#c9b07a'],ocean:['#1f6fb8','#3fa76a','#2c8a55','#e8d9a0'],jungle:['#1d6b6b','#2f9a3e','#167030','#7bd36b'],
  desert:['#d9a85b','#c48a3e','#9a6630','#f2d184'],ice:['#9fd0f0','#f4fbff','#cfe8fa','#ffffff'],volcanic:['#2b1a17','#4a2a22','#ff6a2b','#ffd166'],
  toxic:['#4f6b1a','#7da02a','#5d7f15','#c6ff4d'],barren:['#8a8378','#6f695f','#5a554c','#b8b0a0'],gas:['#c98c4b','#e3b27a','#a86a33','#f0d3a2'],tundra:['#4a7d8c','#9fbfb3','#7fa596','#eef5f1'],
  swamp:['#2e3b24','#4d5e2c','#3a4a22','#8a9a4a'],savanna:['#c9a352','#a8a548','#8a7a35','#e8d37a'],archipelago:['#1678c4','#3fb07a','#2c8a55','#f2e2a4'],
  crystal:['#3a2f5c','#8f7ae0','#5f4bb0','#e6dcff'],ash:['#4a4643','#6b6560','#38332f','#a39b92'],lava:['#ff5a1f','#2a1a14','#160d0a','#ffcc4d'],
  city:['#20262b','#4c5660','#353d45','#b9c6cf'],storm:['#3a2f4f','#5a4a7a','#2a2040','#c8a8ff']};
/** Частота рельефа (шум) и доля суши по типу. */
const TERRAIN={terran:[.045,5,.3],ocean:[.05,7,.16],jungle:[.06,5,.34],desert:[.03,6,.38],ice:[.04,5,.32],volcanic:[.07,6,.34],toxic:[.05,5,.3],barren:[.08,6,.36],
  tundra:[.05,5,.32],swamp:[.09,6,.3],savanna:[.035,5,.36],archipelago:[.06,12,.1],crystal:[.11,7,.26],ash:[.07,6,.38],lava:[.05,7,.3],city:[.2,5,.42],storm:[.03,4,.3],gas:[.02,0,0]};
/** Плавная «клякса» материка: многоугольник с шумом, сглаженный кривыми. */
function blob(cx,cy,rad,rand,k=1){
  const n=13,pts=[];for(let i=0;i<n;i++){const a=i/n*Math.PI*2,rr=rad*k*(0.62+rand()*0.62);pts.push([cx+Math.cos(a)*rr,cy+Math.sin(a)*rr*0.8]);}
  let d=`M ${f1((pts[0][0]+pts[n-1][0])/2)} ${f1((pts[0][1]+pts[n-1][1])/2)}`;
  for(let i=0;i<n;i++){const p=pts[i],q=pts[(i+1)%n];d+=` Q ${f1(p[0])} ${f1(p[1])} ${f1((p[0]+q[0])/2)} ${f1((p[1]+q[1])/2)}`;}
  return d+' Z';
}
const BUILD_COUNT={none:0,sparse:2,moderate:4,dense:6,teeming:9};
const CLIMATE_TINT={cold:['#9fd8ff',.16],temperate:null,hot:['#ffb060',.14],extreme:['#ff5a3c',.12]};

/** SVG-голограмма мира (viewBox 200×200). Всё рисуется из параметров и id мира: один и тот же мир всегда выглядит одинаково. */
export function worldSvg(world){
  const w=normalizeWorld(world),rand=rng(w.id+w.name),r=R[w.size],cx=100,cy=104,[sea,land,deep,peak]=BIOME[w.type]||BIOME.terran,ctl=CONTROL[w.control],dz=Number(w.danger);
  const id=`wh${String(w.id).replace(/[^a-z0-9]/gi,'').slice(0,10)}${String(w.type).slice(0,3)}`,seed=Math.floor(rand()*900)+1,[freq,nBase,big]=TERRAIN[w.type]||TERRAIN.terran;
  const P=2*r,x0=cx-r,parts=[],F=new Set([w.feature,w.feature2,w.feature3].filter(x=>x&&x!=='none'));
  const defs=`<defs><radialGradient id="${id}sh" cx="33%" cy="30%" r="80%"><stop offset="0" stop-color="#fff" stop-opacity=".22"/><stop offset=".5" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".7"/></radialGradient>
    <radialGradient id="${id}glow" cx="50%" cy="50%" r="50%"><stop offset=".82" stop-color="${w.atmosphere==='toxic'?'#b6ff3b':w.type==='lava'||w.type==='volcanic'?'#ff8a3d':w.type==='storm'||F.has('warp')?'#c08cff':'#7fd6ff'}" stop-opacity="0"/><stop offset=".93" stop-color="${w.atmosphere==='toxic'?'#b6ff3b':w.type==='lava'||w.type==='volcanic'?'#ff8a3d':w.type==='storm'||F.has('warp')?'#c08cff':'#7fd6ff'}" stop-opacity=".55"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>
    <clipPath id="${id}c"><circle cx="${cx}" cy="${cy}" r="${r}"/></clipPath><clipPath id="${id}night"><rect x="${f1(cx+r*0.05)}" y="${cy-r}" width="${r}" height="${2*r}"/></clipPath><filter id="${id}f"><feGaussianBlur stdDeviation="2.2"/></filter><filter id="${id}g"><feGaussianBlur stdDeviation="1.1"/></filter>
    <filter id="${id}n" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="${w.type==='gas'?'0.004 0.09':w.type==='storm'?'0.015 0.05':f1(freq*100)/100}" numOctaves="4" seed="${seed}"/><feColorMatrix type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -1.6 1.15"/></filter>
    <pattern id="${id}s" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="4" height="1.3" fill="#9ff" opacity=".06"/></pattern>
    <pattern id="${id}u" width="5" height="5" patternUnits="userSpaceOnUse"><rect width="5" height="5" fill="#2b3238"/><rect x=".6" y=".6" width="1.6" height="1.6" fill="#7d8a95"/><rect x="2.9" y="2.6" width="1.6" height="1.8" fill="#5b6670"/><rect x="3" y=".7" width=".8" height=".8" fill="#ffd166" opacity=".7"/></pattern></defs>`;
  // Кольца (задняя половина).
  const rings=Number(w.rings),ringEl=(i,front)=>{const rx=r+16+i*11,ry=f1((r+16+i*11)*0.26);return `<path d="M ${cx-rx} ${cy} A ${rx} ${ry} 0 0 ${front?0:1} ${cx+rx} ${cy}" fill="none" stroke="${['#e8d9a0','#cfe8ff','#d9b7ff'][i]}" stroke-opacity="${front?.8:.35}" stroke-width="${3.6-i*0.7}" transform="rotate(-14 ${cx} ${cy})"/>`;};
  for(let i=0;i<rings;i++)parts.push(ringEl(i,false));
  // Атмосфера: ореол толщиной по плотности.
  const atm={none:0,thin:4,breathable:8,dense:13,toxic:12}[w.atmosphere];
  if(atm)parts.push(`<circle cx="${cx}" cy="${cy}" r="${f1(r+atm*0.7)}" fill="url(#${id}glow)" filter="url(#${id}g)" opacity="${f1((w.atmosphere==='toxic'?0.3:0.45)+atm/40)}"/>`);
  // Поверхность: полоса шириной P, повторённая трижды — бесшовное вращение.
  const surf=[],tile=[],centers=[];
  if(w.type==='gas'){
    const band=[land,deep,peak,sea];
    for(let i=-7;i<=7;i++)tile.push(`<rect x="${x0-P}" y="${f1(cy+i*r/7-3)}" width="${3*P}" height="${f1(4+rand()*8)}" fill="${band[(i+20)%4]}" opacity="${f1(.55+rand()*.35)}"/>`);
    const sx=x0+rand()*P,sy=cy+r*(rand()-0.5)*0.8;tile.push(`<ellipse cx="${f1(sx)}" cy="${f1(sy)}" rx="${f1(r*0.24)}" ry="${f1(r*0.12)}" fill="#b5492f" opacity=".9"/><ellipse cx="${f1(sx)}" cy="${f1(sy)}" rx="${f1(r*0.14)}" ry="${f1(r*0.06)}" fill="#e07a4f"/>`);
  }else if(w.type==='city'){
    tile.push(`<rect x="${x0}" y="${cy-r}" width="${P}" height="${2*r}" fill="url(#${id}u)"/>`);
    for(let i=0;i<9;i++){const y=cy-r+rand()*2*r;tile.push(`<line x1="${x0}" y1="${f1(y)}" x2="${x0+P}" y2="${f1(y+(rand()-.5)*20)}" stroke="#ffd166" stroke-opacity=".45" stroke-width=".8"/>`);}
    for(let i=0;i<4;i++)centers.push([x0+rand()*P,cy-r*0.6+rand()*r*1.2,r*0.3]);
  }else{
    const nC=nBase+Math.floor(rand()*4),sizeVar=0.6+rand()*0.9;
    for(let i=0;i<nC;i++){const bx=x0+rand()*P,by=cy-r*0.78+rand()*r*1.56,br=r*big*sizeVar*(0.55+rand()*0.9);centers.push([bx,by,br]);
      if(w.type!=='ice'&&w.type!=='crystal')tile.push(`<path d="${blob(bx,by,br,rand,1.14)}" fill="${peak}" opacity=".45"/>`);
      tile.push(`<path d="${blob(bx,by,br,rand,1)}" fill="${land}"/>`);
      tile.push(`<path d="${blob(bx+br*0.1,by,br,rand,0.62)}" fill="${deep}"/>`);
      if(w.type!=='ice'&&w.type!=='lava')tile.push(`<path d="${blob(bx-br*0.15,by-br*0.1,br,rand,0.26)}" fill="${peak}" opacity=".9"/>`);}
    if(w.type==='volcanic'||w.type==='lava')for(const [bx,by,br] of centers)tile.push(`<path d="M ${f1(bx-br*0.7)} ${f1(by)} L ${f1(bx-br*0.1)} ${f1(by+br*0.25)} L ${f1(bx+br*0.55)} ${f1(by-br*0.3)} M ${f1(bx)} ${f1(by+br*0.2)} L ${f1(bx+br*0.2)} ${f1(by+br*0.6)}" stroke="#ff8a3d" stroke-width="1.8" fill="none" opacity=".9"/>`);
    if(w.type==='crystal')for(const [bx,by,br] of centers)for(let k=0;k<3;k++){const x=bx+(rand()-.5)*br,y=by+(rand()-.5)*br*.6,h=4+rand()*7;tile.push(`<path d="M ${f1(x-2.2)} ${f1(y)} L ${f1(x)} ${f1(y-h)} L ${f1(x+2.2)} ${f1(y)} Z" fill="#e6dcff" opacity=".85"/>`);}
    if(w.type==='swamp')for(let i=0;i<14;i++){const x=x0+rand()*P,y=cy-r+rand()*2*r;tile.push(`<ellipse cx="${f1(x)}" cy="${f1(y)}" rx="${f1(2+rand()*5)}" ry="${f1(1+rand()*2)}" fill="#1f2a18" opacity=".7"/>`);}
    if(w.type==='barren'||w.cls==='dead'||F.has('craters'))for(let i=0;i<12;i++){const x=x0+rand()*P,y=cy-r+rand()*2*r,c=2+rand()*7;tile.push(`<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(c)}" fill="${deep}" stroke="#000" stroke-opacity=".35" stroke-width="1"/><circle cx="${f1(x-c*.25)}" cy="${f1(y-c*.25)}" r="${f1(c*.55)}" fill="#fff" opacity=".07"/>`);}
    if(w.cls==='agri')for(const [bx,by,br] of centers)for(let k=0;k<4;k++)tile.push(`<rect x="${f1(bx-br*0.55+k*br*0.28)}" y="${f1(by-br*0.1+(k%2)*br*0.2)}" width="${f1(br*0.25)}" height="${f1(br*0.18)}" fill="${['#d9e86b','#b7d35a','#e9d27a','#9fc24a'][k]}" opacity=".8"/>`);
    // Городские пятна: чем больше население, тем шире застройка.
    const urban={none:0,sparse:0,moderate:.25,dense:.45,teeming:.7}[w.population];
    if(urban)for(const [bx,by,br] of centers)if(rand()<urban+0.2)tile.push(`<path d="${blob(bx+br*0.05,by+br*0.05,br*urban*0.9,rand,1)}" fill="url(#${id}u)" opacity=".85"/>`);
  }
  // Постройки класса: голографические силуэты с подсветкой.
  if(centers.length){const n=BUILD_COUNT[w.population];
    for(let i=0;i<n;i++){const c=centers[i%centers.length];const bx=c[0]+(rand()-0.5)*c[2]*0.6,by=c[1]+(rand()-0.5)*c[2]*0.5;tile.push(building(w.cls,bx,by,(0.55+rand()*0.3)*(r/54),rand));}}
  // 0.123.2: всё, что лежит на поверхности (пожары войны, шрам, руины), крутится вместе с ней.
  if(w.cls==='war')for(let i=0;i<7;i++){const x=x0+rand()*P,y=cy-r*0.6+rand()*r*1.2;tile.push(`<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(1.6+rand()*2)}" fill="#ff5a3c" opacity=".9"/><circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(4.5+rand()*3)}" fill="none" stroke="#ffb347" stroke-opacity=".5"/>`);}
  if(F.has('scar')){const sx=x0+rand()*P*0.4,d=`M ${f1(sx)} ${f1(cy-r*0.3)} Q ${f1(sx+r*0.8)} ${f1(cy+r*0.2)} ${f1(sx+r*1.6)} ${f1(cy+r*0.35)}`;
    tile.push(`<path d="${d}" stroke="#1a0d08" stroke-width="${f1(r*0.16)}" fill="none" opacity=".85"/><path d="${d}" stroke="#ff6a2b" stroke-width="1.4" fill="none" opacity=".8"/>`);}
  if(F.has('ruins'))for(let i=0;i<6;i++){const x=x0+rand()*P,y=cy-r*0.5+rand()*r;tile.push(`<path d="M ${f1(x-3)} ${f1(y+2)} L ${f1(x)} ${f1(y-4)} L ${f1(x+3)} ${f1(y+2)} M ${f1(x-1.5)} ${f1(y-1)} h 3" stroke="#7fff9e" stroke-width="1" fill="none" opacity=".85"/>`);}
  const strip=tile.join(''),spin=(cls,content)=>`<g class="${cls}" style="--p:${f1(P)}px">${[-P,0,P].map(dx=>`<g transform="translate(${f1(dx)} 0)">${content}</g>`).join('')}</g>`;
  surf.push(`<rect x="${cx-r}" y="${cy-r}" width="${2*r}" height="${2*r}" fill="${sea}"/>`);
  surf.push(spin('gwd-holo-surface',strip));
  // Рельеф: шум по всей поверхности (у каждого мира свой узор).
  surf.push(`<rect x="${cx-r}" y="${cy-r}" width="${2*r}" height="${2*r}" fill="#000" filter="url(#${id}n)" opacity="${w.type==='gas'?.35:w.type==='city'?.25:.42}"/>`);
  // Климат: оттенок поверхности; полярные шапки у холодных.
  const tint=CLIMATE_TINT[w.climate];if(tint)surf.push(`<circle cx="${cx}" cy="${cy}" r="${r}" fill="${tint[0]}" opacity="${tint[1]}"/>`);
  if(w.type==='ice'||w.climate==='cold'||w.type==='tundra')surf.push(`<ellipse cx="${cx}" cy="${f1(cy-r+r*0.08)}" rx="${f1(r*0.8)}" ry="${f1(r*0.24)}" fill="#fff" opacity=".88"/><ellipse cx="${cx}" cy="${f1(cy+r-r*0.07)}" rx="${f1(r*0.65)}" ry="${f1(r*0.18)}" fill="#fff" opacity=".8"/>`);
  if(w.type==='lava')surf.push(`<circle cx="${cx}" cy="${cy}" r="${r}" fill="#ff6a1f" opacity=".18"/>`);
  // Огни городов: крутятся с поверхностью, видны только на ночной стороне (справа).
  const lights={none:0,sparse:6,moderate:14,dense:26,teeming:44}[w.population];
  if(lights){const lt=[],pts=[];
    for(let i=0;i<lights;i++){const x=x0+rand()*P,y=cy-r*0.88+rand()*r*1.76;pts.push([x,y]);lt.push(`<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(0.6+rand()*0.9)}" fill="#ffe9a8" opacity=".95"/>`);}
    if(w.population==='dense'||w.population==='teeming')for(let i=1;i<pts.length;i++)if(rand()<0.5&&Math.abs(pts[i][0]-pts[i-1][0])<r*0.7)lt.push(`<line x1="${f1(pts[i-1][0])}" y1="${f1(pts[i-1][1])}" x2="${f1(pts[i][0])}" y2="${f1(pts[i][1])}" stroke="#ffd98a" stroke-opacity=".35" stroke-width=".5"/>`);
    surf.push(`<g clip-path="url(#${id}night)">${spin('gwd-holo-surface',lt.join(''))}</g>`);}
  // Облака и бури: свой слой, крутится быстрее поверхности.
  const nClouds={none:0,thin:3,breathable:6,dense:11,toxic:9}[w.atmosphere]+(w.type==='storm'?6:0),cl=[];
  if(nClouds&&w.type!=='gas')for(let i=0;i<nClouds;i++){const x=x0+rand()*P,y=cy-r*0.85+rand()*r*1.7,wd=r*(0.2+rand()*0.4);
    cl.push(`<ellipse cx="${f1(x)}" cy="${f1(y)}" rx="${f1(wd)}" ry="${f1(wd*(w.type==='storm'?0.28:0.15))}" fill="${w.atmosphere==='toxic'?'#d9ff8a':w.type==='storm'?'#d8c4ff':'#ffffff'}" opacity="${f1(0.22+rand()*0.35)}" filter="url(#${id}g)"/>`);}
  if(F.has('storms')||w.type==='storm'||w.climate==='extreme'){const k=F.has('storms')||w.type==='storm'?3:1;
    for(let i=0;i<k;i++){const x=x0+rand()*P,y=cy-r*0.5+rand()*r,s2=r*(0.12+rand()*0.12);
      cl.push(`<path d="M ${f1(x)} ${f1(y)} m ${f1(-s2)} 0 a ${f1(s2)} ${f1(s2*0.7)} 0 1 1 ${f1(s2*1.6)} ${f1(s2*0.2)} a ${f1(s2*0.7)} ${f1(s2*0.5)} 0 1 1 ${f1(-s2*1.1)} ${f1(-s2*0.3)} a ${f1(s2*0.35)} ${f1(s2*0.25)} 0 1 1 ${f1(s2*0.5)} ${f1(s2*0.1)}" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="1.6"/>`);}}
  if(cl.length)surf.push(spin('gwd-holo-clouds',cl.join('')));
  if(w.type==='toxic')surf.push(`<circle cx="${cx}" cy="${cy}" r="${r}" fill="#a4ff2b" opacity=".12"/>`);
  // Свет, тень и голографическая сетка.
  surf.push(`<circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#${id}sh)"/>`);
  for(let i=-2;i<=2;i++)surf.push(`<ellipse cx="${cx}" cy="${cy}" rx="${f1(Math.abs(i)*r/2.6||0.6)}" ry="${r}" fill="none" stroke="#9ff" stroke-opacity=".1" stroke-width=".6"/>`);
  surf.push(`<rect x="${cx-r}" y="${cy-r}" width="${2*r}" height="${2*r}" fill="url(#${id}s)"/>`);
  parts.push(`<g clip-path="url(#${id}c)">${surf.join('')}</g><circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#9ff" stroke-opacity=".45" stroke-width="1.2"/>`);
  // Особенности вокруг планеты.
  if(F.has('shield'))parts.push(`<circle cx="${cx}" cy="${cy}" r="${r+5}" fill="#7fd6ff" fill-opacity=".06" stroke="#9fe6ff" stroke-width="1.4" stroke-dasharray="7 3 2 3" opacity=".8"/>`);
  if(F.has('warp'))parts.push(`<g opacity=".85"><path d="M ${f1(cx+r*0.55)} ${f1(cy-r*0.95)} q 18 -10 26 4 q -14 -4 -16 10 q -2 -12 -10 -14 Z" fill="#c08cff"/><circle cx="${f1(cx+r*0.75)}" cy="${f1(cy-r*0.9)}" r="${f1(r*0.32)}" fill="none" stroke="#c08cff" stroke-width="2" stroke-dasharray="2 4"/><circle cx="${f1(cx+r*0.75)}" cy="${f1(cy-r*0.9)}" r="3" fill="#ff4dff"/></g>`);
  if(F.has('orbital')){const a=-2.4,d=r+20,x=cx+Math.cos(a)*d,y=cy+Math.sin(a)*d*0.6;parts.push(`<g transform="translate(${f1(x)} ${f1(y)})"><rect x="-9" y="-1.4" width="18" height="2.8" fill="#dff8ff"/><rect x="-2.5" y="-6" width="5" height="12" fill="#9fb3bf"/><rect x="-14" y="-3" width="5" height="6" fill="#4f8fd0" opacity=".9"/><rect x="9" y="-3" width="5" height="6" fill="#4f8fd0" opacity=".9"/><circle r="1.4" fill="#ffd166"/></g>`);}
  if(F.has('fleet'))for(let i=0;i<5;i++){const a=-2.9+i*0.28,d=r+18+(i%2)*6,x=cx+Math.cos(a)*d,y=cy+Math.sin(a)*d*0.6;parts.push(`<path d="M ${f1(x+5)} ${f1(y)} L ${f1(x-4)} ${f1(y-2.4)} L ${f1(x-2)} ${f1(y)} L ${f1(x-4)} ${f1(y+2.4)} Z" fill="${ctl}" opacity=".9"/>`);}
  if(w.cls==='xeno')parts.push(`<circle cx="${cx}" cy="${cy}" r="${f1(r*0.35)}" fill="none" stroke="#7fff9e" stroke-width="2" stroke-dasharray="4 3" opacity=".7"/>`);
  if(w.cls==='death')parts.push(skull(cx+r*0.7,cy+r*0.62,0.7));
  parts.push(badge(w.cls));
  for(let i=0;i<rings;i++)parts.push(ringEl(i,true));
  for(let i=0;i<Number(w.moons);i++){const a=-0.6+i*1.9,d=r+26+i*6,mx=cx+Math.cos(a)*d,my=cy+Math.sin(a)*d*0.55,mr=4+i;parts.push(`<circle cx="${f1(mx)}" cy="${f1(my)}" r="${mr}" fill="#cfefff" opacity=".9"/><circle cx="${f1(mx+1.5)}" cy="${f1(my+1)}" r="${mr}" fill="#000" opacity=".25"/>`);
    if(F.has('moonbase')&&i===0)parts.push(`<rect x="${f1(mx-2)}" y="${f1(my-2)}" width="4" height="2.4" fill="#ffd166"/><line x1="${f1(mx)}" y1="${f1(my-2)}" x2="${f1(mx)}" y2="${f1(my-6)}" stroke="#ffd166" stroke-width=".8"/>`);}
  parts.push(`<circle class="gwd-holo-danger" cx="${cx}" cy="${cy}" r="${r+9}" fill="none" stroke="${DANGER[dz-1]}" stroke-width="${dz>=4?2.4:1.4}" stroke-dasharray="${dz*3} 6" opacity=".8"/>`);
  parts.push(`<rect x="8" y="8" width="16" height="11" rx="2" fill="${ctl}" opacity=".85"/><line x1="8" y1="8" x2="8" y2="30" stroke="${ctl}" stroke-width="2"/>`);
  parts.unshift(`<path d="M ${cx-40} 192 L ${f1(cx-r*0.95)} ${f1(cy+r*0.3)} L ${f1(cx+r*0.95)} ${f1(cy+r*0.3)} L ${cx+40} 192 Z" fill="#5ff" opacity=".06"/>`);
  parts.push(`<ellipse cx="${cx}" cy="192" rx="40" ry="5" fill="#5ff" opacity=".3"/>`);
  return `<svg class="gwd-holo" viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${w.name.replace(/[<>&"]/g,'')}">${defs}${parts.join('')}</svg>`;
}

/** Постройка класса мира (0.123.0): голографический силуэт — тёмное тело, светящийся контур, огни. Центр x,y, масштаб s. */
function building(cls,x,y,s,rand){
  const L='#dff8ff',F='#0b2a2e',W='#ffd166';
  const st=`fill="${F}" fill-opacity=".85" stroke="${L}" stroke-width=".9" stroke-linejoin="round"`;
  const g=c=>`<g transform="translate(${f1(x)} ${f1(y)}) scale(${f1(s)})"><ellipse cx="0" cy="1" rx="11" ry="2.2" fill="#000" opacity=".35"/>${c}</g>`;
  const dots=(xs,y0)=>xs.map(xx=>`<rect x="${xx-.5}" y="${y0}" width="1" height="1.2" fill="${W}"/>`).join('');
  switch(cls){
    case 'hive':return g(`<path d="M -9 0 L -9 -10 L -6 -10 L -6 -22 L -3 -22 L -3 -34 L 0 -40 L 3 -34 L 3 -22 L 6 -22 L 6 -12 L 9 -12 L 9 0 Z" ${st}/>`+dots([-7.5,-4.5,-1.5,1.5,4.5,7.5],-6)+dots([-4.5,-1.5,1.5,4.5],-16)+dots([-1.5,1.5],-28)+`<line x1="0" y1="-40" x2="0" y2="-46" stroke="${L}" stroke-width=".8"/>`);
    case 'civilised':return g(`<path d="M -10 0 L -10 -6 A 4 4 0 0 1 -2 -6 L -2 -10 A 5 5 0 0 1 8 -10 L 8 -4 L 10 -4 L 10 0 Z" ${st}/><line x1="3" y1="-15" x2="3" y2="-21" stroke="${L}" stroke-width=".8"/>`+dots([-7,-4,1,4,7],-3));
    case 'forge':return g(`<path d="M -11 0 L -11 -8 L -7 -12 L -3 -8 L 1 -12 L 5 -8 L 5 -20 L 8 -20 L 8 -8 L 11 -8 L 11 0 Z" ${st}/><circle cx="6.5" cy="-24" r="2.6" fill="#aab" opacity=".55"/><circle cx="8.5" cy="-28" r="3.2" fill="#aab" opacity=".35"/><circle cx="-6" cy="-3" r="1.3" fill="#ff8a3d"/><circle cx="-1" cy="-3" r="1.3" fill="#ff8a3d"/>`);
    case 'fortress':return g(`<path d="M -12 0 L -12 -14 L -9 -14 L -9 -11 L -6 -11 L -6 -14 L -3 -14 L -3 -11 L 3 -11 L 3 -14 L 6 -14 L 6 -11 L 9 -11 L 9 -14 L 12 -14 L 12 0 Z" ${st}/><path d="M -1.5 0 v -4 a 1.5 1.5 0 0 1 3 0 v 4" fill="${W}" opacity=".8"/><line x1="0" y1="-11" x2="0" y2="-19" stroke="${L}" stroke-width=".8"/><path d="M 0 -19 L 5 -17.5 L 0 -16 Z" fill="${W}"/>`);
    case 'shrine':return g(`<path d="M -8 0 L -8 -8 L -3 -12 L -3 -22 L 0 -30 L 3 -22 L 3 -12 L 8 -8 L 8 0 Z" ${st}/><circle cx="0" cy="-5" r="1.8" fill="${W}"/><path d="M 0 -36 v 5 M -2 -34 h 4" stroke="${W}" stroke-width=".9"/>`);
    case 'feudal':return g(`<path d="M -10 0 L -10 -8 L -7 -8 L -7 -16 L -4 -20 L -1 -16 L -1 -10 L 4 -10 L 4 -14 L 7 -17 L 10 -14 L 10 0 Z" ${st}/>`+dots([-4,2,7],-5));
    case 'feral':return g(`<path d="M -11 0 L -7 -8 L -3 0 Z M -3 0 L 1 -10 L 5 0 Z M 5 0 L 8 -6 L 11 0 Z" ${st}/><path d="M 0 -2 q 1 -4 2 0" fill="#ff8a3d"/>`);
    case 'mining':return g(`<path d="M -7 0 L 0 -20 L 7 0 M -5 -6 L 5 -6 M -3 -12 L 3 -12 M -5 -6 L 3 -12 M 5 -6 L -3 -12" stroke="${L}" stroke-width="1" fill="none"/><ellipse cx="10" cy="0" rx="5" ry="2" fill="#000" stroke="${L}" stroke-width=".6"/><rect x="-14" y="-3" width="5" height="3" fill="${W}" opacity=".7"/>`);
    case 'research':return g(`<rect x="-1" y="-11" width="2" height="11" ${st}/><path d="M -8 -15 A 8 8 0 0 0 8 -15 Z" ${st} transform="rotate(-25 0 -13)"/><circle cx="4" cy="-21" r="1.4" fill="${W}"/><rect x="-8" y="-3" width="16" height="3" rx="1.5" ${st}/>`);
    case 'agri':return g(`<path d="M -6 0 L -6 -6 L -2 -10 L 2 -6 L 2 0 Z M 4 0 L 4 -10 A 2 2 0 0 1 8 -10 L 8 0 Z" ${st}/><rect x="-1" y="-4" width="2" height="2" fill="${W}"/>`);
    case 'paradise':return g(`<path d="M 0 0 Q 1.5 -7 -1 -13" stroke="${L}" stroke-width="1.2" fill="none"/>`+[-50,-10,30,70].map(a=>`<ellipse cx="-1" cy="-13" rx="6" ry="1.6" fill="#7fd36b" opacity=".9" transform="rotate(${a} -1 -13) translate(4 0)"/>`).join(''));
    case 'war':return g(`<path d="M -8 0 L -6 -6 L -2 -3 L 0 -9 L 3 -4 L 7 -7 L 8 0 Z" ${st}/><circle cx="0" cy="-8" r="3" fill="#ff7a3c" opacity=".75"/>`);
    case 'dead':case 'death':return g(`<path d="M -7 0 L -7 -6 L -4 -4 L -2 -10 L 1 -5 L 4 -8 L 7 0 Z" ${st} opacity=".8"/>`);
    case 'xeno':return g(`<path d="M 0 -16 C 7 -11 4 -2 0 0 C -4 -2 -7 -11 0 -16 Z" fill="#0b2a1a" stroke="#7fff9e" stroke-width="1"/><circle cx="0" cy="-8" r="1.8" fill="#7fff9e"/>`);
    default:return '';
  }
}

// ---------- силуэты классов ----------
const HOLO='#dff8ff',WIN='#ffd166';
const rect=(x,y,wd,h,fill=HOLO,op=.92)=>`<rect x="${f1(x)}" y="${f1(y)}" width="${f1(wd)}" height="${f1(h)}" fill="${fill}" opacity="${op}"/>`;
const poly=(pts,fill=HOLO,op=.92)=>`<path d="M ${pts.map(p=>p.map(f1).join(' ')).join(' L ')} Z" fill="${fill}" opacity="${op}"/>`;
function windows(x,y,wd,h,step=4){let out='';for(let yy=y+2;yy<y+h-2;yy+=step)for(let xx=x+1.5;xx<x+wd-1.5;xx+=step)out+=`<rect x="${f1(xx)}" y="${f1(yy)}" width="1.4" height="1.6" fill="${WIN}" opacity=".9"/>`;return out;}
/** Ступенчатая башня улья: три яруса, окна, антенна. */
function hiveTower(x,base,w,h){const h1=h*0.45,h2=h*0.33,h3=h*0.22;
  return rect(x-w/2,base-h1,w,h1)+windows(x-w/2,base-h1,w,h1)+rect(x-w*0.34,base-h1-h2,w*0.68,h2)+windows(x-w*0.34,base-h1-h2,w*0.68,h2)
    +rect(x-w*0.18,base-h,w*0.36,h3)+`<line x1="${f1(x)}" y1="${f1(base-h)}" x2="${f1(x)}" y2="${f1(base-h-9)}" stroke="${HOLO}" stroke-width="1.2"/>`;}
function landmark(cls,cx,cy,r){
  const base=cy-r*0.78,L=[];
  if(cls==='hive'){L.push(hiveTower(cx-r*0.42,base+4,16,40),hiveTower(cx+r*0.42,base+4,16,44),hiveTower(cx,base,22,62));}
  if(cls==='civilised'){for(const [dx,s] of [[-22,9],[0,13],[22,9]])L.push(`<path d="M ${f1(cx+dx-s)} ${f1(base)} A ${s} ${s} 0 0 1 ${f1(cx+dx+s)} ${f1(base)} Z" fill="${HOLO}" opacity=".9"/>`);L.push(rect(cx-1.5,base-26,3,14));}
  if(cls==='forge'){L.push(rect(cx-30,base-16,60,16)+windows(cx-30,base-16,60,16,5));for(const dx of [-20,-4,12]){L.push(rect(cx+dx,base-38,7,22,'#c9d6dc'));L.push(`<circle cx="${cx+dx+3.5}" cy="${f1(base-44)}" r="4.5" fill="#9aa6ab" opacity=".55"/><circle cx="${cx+dx+7}" cy="${f1(base-51)}" r="5.5" fill="#9aa6ab" opacity=".35"/>`);}
    L.push(`<circle cx="${cx+24}" cy="${f1(base-24)}" r="7" fill="none" stroke="#ff9f5a" stroke-width="3" stroke-dasharray="3 2.2"/>`);}
  if(cls==='fortress'){L.push(rect(cx-34,base-14,68,14));for(let i=0;i<9;i++)L.push(rect(cx-34+i*8,base-19,4,5));
    for(const dx of [-30,22])L.push(rect(cx+dx,base-30,10,30)+rect(cx+dx-1,base-34,3,4)+rect(cx+dx+4,base-34,3,4)+rect(cx+dx+8,base-34,3,4));
    L.push(`<line x1="${cx}" y1="${f1(base-14)}" x2="${cx}" y2="${f1(base-34)}" stroke="${HOLO}" stroke-width="1.4"/>`+poly([[cx,base-34],[cx+12,base-30],[cx,base-26]],'#ffd166'));}
  if(cls==='shrine'){L.push(rect(cx-24,base-16,48,16)+poly([[cx-26,base-16],[cx,base-28],[cx+26,base-16]])+rect(cx-6,base-46,12,30)+poly([[cx-7,base-46],[cx,base-62],[cx+7,base-46]]));
    L.push(`<circle cx="${cx}" cy="${f1(base-10)}" r="4" fill="${WIN}"/><path d="M ${cx} ${f1(base-72)} v 12 M ${cx-5} ${f1(base-67)} h 10" stroke="${WIN}" stroke-width="2"/>`);}
  if(cls==='feudal'){L.push(rect(cx-14,base-26,28,26)+rect(cx-22,base-18,8,18)+rect(cx+14,base-18,8,18));for(let i=0;i<4;i++)L.push(rect(cx-14+i*8,base-30,4,4));L.push(`<path d="M ${cx-3} ${f1(base)} v -9 a 3 3 0 0 1 6 0 v 9" fill="#0b2a2e"/>`);}
  if(cls==='feral'){for(const dx of [-18,0,18])L.push(poly([[cx+dx-9,base],[cx+dx,base-18],[cx+dx+9,base]]));L.push(`<path d="M ${cx-3} ${f1(base-20)} q 3 -10 6 0 q -3 -4 -6 0" fill="#ff8c42"/>`);}
  if(cls==='mining'){L.push(`<path d="M ${cx-14} ${f1(base)} L ${cx} ${f1(base-46)} L ${cx+14} ${f1(base)} M ${cx-10} ${f1(base-12)} L ${cx+10} ${f1(base-12)} M ${cx-6} ${f1(base-26)} L ${cx+6} ${f1(base-26)} M ${cx-10} ${f1(base-12)} L ${cx+6} ${f1(base-26)} M ${cx+10} ${f1(base-12)} L ${cx-6} ${f1(base-26)}" fill="none" stroke="${HOLO}" stroke-width="2"/>`+rect(cx-22,base-8,10,8,'#c9a26b')+rect(cx+14,base-6,12,6,'#c9a26b'));}
  if(cls==='research'){L.push(rect(cx-3,base-22,6,22)+`<path d="M ${cx-16} ${f1(base-34)} A 18 18 0 0 0 ${cx+16} ${f1(base-34)} Z" fill="${HOLO}" opacity=".9" transform="rotate(-25 ${cx} ${f1(base-28)})"/><line x1="${cx}" y1="${f1(base-30)}" x2="${cx+10}" y2="${f1(base-46)}" stroke="${HOLO}" stroke-width="1.4"/><circle cx="${cx+10}" cy="${f1(base-46)}" r="2" fill="${WIN}"/>`);}
  if(cls==='agri'){for(const dx of [-8,0,8])L.push(`<path d="M ${cx+dx*0.4} ${f1(base)} Q ${cx+dx} ${f1(base-18)} ${cx+dx*1.6} ${f1(base-34)}" stroke="#e9d27a" stroke-width="2" fill="none"/><ellipse cx="${f1(cx+dx*1.6)}" cy="${f1(base-36)}" rx="3" ry="6" fill="#e9d27a" transform="rotate(${dx*2} ${f1(cx+dx*1.6)} ${f1(base-36)})"/>`);}
  if(cls==='paradise'){L.push(`<path d="M ${cx} ${f1(base)} Q ${cx+3} ${f1(base-20)} ${cx-2} ${f1(base-34)}" stroke="#bfe9a8" stroke-width="2.4" fill="none"/>`);for(const a of [-60,-20,20,60,100])L.push(`<ellipse cx="${cx-2}" cy="${f1(base-34)}" rx="13" ry="3.5" fill="#7fd36b" transform="rotate(${a} ${cx-2} ${f1(base-34)}) translate(9 0)"/>`);}
  if(cls==='war'){L.push(`<path d="M ${cx-14} ${f1(base-34)} L ${cx+14} ${f1(base-6)} M ${cx+14} ${f1(base-34)} L ${cx-14} ${f1(base-6)}" stroke="#ff8a6b" stroke-width="3.2"/><path d="M ${cx-17} ${f1(base-11)} l 6 6 M ${cx+17} ${f1(base-11)} l -6 6" stroke="#ff8a6b" stroke-width="3"/>`);}
  if(cls==='death')L.push(skull(cx,base-20,1));
  if(cls==='dead')L.push(`<path d="M ${cx-r*0.6} ${f1(cy-r*0.2)} l 14 8 l 10 -6 l 16 10 l 12 -4" fill="none" stroke="#111" stroke-width="2" opacity=".7"/>`);
  if(cls==='xeno')L.push(`<path d="M ${cx} ${f1(base-40)} C ${cx+18} ${f1(base-30)} ${cx+10} ${f1(base-6)} ${cx} ${f1(base)} C ${cx-10} ${f1(base-6)} ${cx-18} ${f1(base-30)} ${cx} ${f1(base-40)} Z" fill="#7fff9e" opacity=".75"/><circle cx="${cx}" cy="${f1(base-22)}" r="5" fill="#0b2a2e"/>`);
  return `<g class="gwd-holo-mark">${L.join('')}</g>`;
}
function skull(x,y,s){return `<g transform="translate(${f1(x)} ${f1(y)}) scale(${s})"><path d="M -12 2 A 12 12 0 1 1 12 2 L 8 6 L 8 12 L -8 12 L -8 6 Z" fill="#ffd6dc" opacity=".9"/><circle cx="-5" cy="0" r="3.4" fill="#3b0b14"/><circle cx="5" cy="0" r="3.4" fill="#3b0b14"/><path d="M -4 12 v -4 M 0 12 v -4 M 4 12 v -4" stroke="#3b0b14" stroke-width="1.2"/></g>`;}
const BADGE={hive:'УЛ',civilised:'ЦВ',forge:'КЗ',fortress:'КР',shrine:'СВ',feudal:'ФД',feral:'ДК',mining:'ШХ',research:'ИС',agri:'АГ',paradise:'РЙ',war:'ВН',death:'СМ',dead:'МТ',xeno:'КС'};
/** Значок класса в правом верхнем углу: короткая подпись в круге (понятна и без иконок). */
function badge(cls){return `<g><circle cx="176" cy="24" r="16" fill="#0b2a2e" stroke="#5ff" stroke-opacity=".7" stroke-width="1.4"/><text x="176" y="29" text-anchor="middle" font-size="12" font-weight="700" fill="#bff6ff" font-family="sans-serif">${BADGE[cls]||''}</text></g>`;}

// ---------- имена миров ----------
const NAME_A=['Дамар','Каллос','Векс','Орфей','Тиран','Сола','Мерид','Арк','Гелион','Нокс','Беллона','Кассий','Ферр','Зелот','Квирин','Ульт','Мизер','Остр','Вигил','Терц'];
const NAME_B=['Прайм','Секундус','Терциус','Магна','Минорис','Ульте','Новус','Сигма','Тета','Кварта','VII','IV','IX','Реликтум','Иго'];
/** Случайное имянаречение в духе Империума: «Дамар Прайм», «Векс IX». */
export function randomWorldName(rand=Math.random){const p=a=>a[Math.floor(rand()*a.length)%a.length];return `${p(NAME_A)} ${p(NAME_B)}`;}

/** Данные для карточек «Владений». */
export function worldsView(data,{isGM=false,canEdit=false}={}){
  return (data?.worlds||[]).map(raw=>{const w=normalizeWorld(raw);
    return {...w,svg:worldSvg(w),editable:canEdit&&canEditWorld(w,isGM),dangerPips:[1,2,3,4,5].map(n=>({on:n<=Number(w.danger)})),
      chips:Object.entries(WORLD_PARAMS).filter(([k])=>k!=='danger'&&!(k.startsWith('feature')&&w[k]==='none')).map(([k,p])=>({key:k,label:p.label,icon:p.icon,value:p.options[w[k]]}))};});
}
/** HTML формы мира для диалога. */
export function worldForm(w,esc){
  const v=normalizeWorld(w||{name:randomWorldName()});
  const sel=(k)=>{const p=WORLD_PARAMS[k];return `<label><i class="fa-solid ${p.icon}"></i> ${p.label} <select name="${k}" data-world-param>${Object.entries(p.options).map(([o,l])=>`<option value="${o}" ${o===v[k]?'selected':''}>${esc(l)}</option>`).join('')}</select></label>`;};
  return `<div class="gwd-world-form"><div class="gwd-world-form-top"><div class="gwd-world-preview" data-world-preview data-world-id="${esc(v.id)}">${worldSvg(v)}</div>
    <div class="gwd-world-form-name"><label>Название <span class="gwd-world-name-row"><input name="name" maxlength="120" value="${esc(w?.name||v.name)}" data-world-param><button type="button" class="gwd-icon-btn" data-world-roll title="Случайное название"><i class="fa-solid fa-dice"></i></button></span></label>
    <label>Готовый набор <select data-world-preset><option value="">— выбрать —</option>${WORLD_PRESETS.map(p=>`<option value="${p.id}">${esc(p.label)}</option>`).join('')}</select></label>
    <p class="gwd-muted">Набор подставляет параметры, дальше их можно менять. Картинка меняется сразу.</p></div></div>
    <div class="gwd-form-grid">${Object.keys(WORLD_PARAMS).map(sel).join('')}</div>
    <label>Описание <textarea name="description" rows="4">${esc(v.description)}</textarea></label></div>`;
}
/** Живой предпросмотр в диалоге: перерисовка при смене параметров, кубик для имени. */
export function bindWorldForm(root){
  const box=root?.querySelector?.('[data-world-preview]');if(!box)return;
  const read=()=>{const o={id:box.dataset.worldId};for(const el of root.querySelectorAll('[data-world-param]'))o[el.name]=el.value;return o;};
  const draw=()=>{box.innerHTML=worldSvg(read());};
  for(const el of root.querySelectorAll('[data-world-param]'))el.addEventListener(el.tagName==='SELECT'?'change':'input',draw);
  root.querySelector('[data-world-preset]')?.addEventListener('change',ev=>{const p=WORLD_PRESETS.find(x=>x.id===ev.target.value);if(!p)return;
    for(const [k,v] of Object.entries({feature2:'none',feature3:'none',...p.v})){const el=root.querySelector(`select[name="${k}"]`);if(el)el.value=v;}draw();});
  root.querySelector('[data-world-roll]')?.addEventListener('click',()=>{const n=root.querySelector('input[name="name"]');if(n){n.value=randomWorldName();draw();}});
}
