// «Владения»: карточки миров с голографической картинкой, которая собирается из параметров мира.
// На игру не влияет — визуальная справка для игроков фракции. Чистые функции.
const O=(...pairs)=>Object.fromEntries(pairs);
export const WORLD_PARAMS={
  cls:{label:'Класс мира',icon:'fa-city',options:O(['civilised','Цивилизованный'],['hive','Мир-улей'],['agri','Аграрный мир'],['forge','Мир-кузница'],['mining','Шахтёрский мир'],['fortress','Мир-крепость'],['shrine','Мир-святыня'],['feudal','Феодальный мир'],['feral','Дикий мир'],['research','Исследовательская станция'],['paradise','Райский мир'],['death','Мир смерти'],['dead','Мёртвый мир'],['war','Мир войны'],['xeno','Мир ксеносов'])},
  type:{label:'Тип планеты',icon:'fa-earth-europe',options:O(['terran','Землеподобная'],['ocean','Океаническая'],['jungle','Джунгли'],['desert','Пустынная'],['ice','Ледяная'],['volcanic','Вулканическая'],['toxic','Токсичная'],['barren','Безжизненный камень'],['gas','Газовый гигант'],['tundra','Тундра'])},
  danger:{label:'Опасность',icon:'fa-skull-crossbones',options:O(['1','1 — спокойный'],['2','2 — неспокойный'],['3','3 — опасный'],['4','4 — смертельный'],['5','5 — проклятый'])},
  size:{label:'Размер',icon:'fa-up-right-and-down-left-from-center',options:O(['small','Малая'],['medium','Средняя'],['large','Большая'],['huge','Огромная'])},
  population:{label:'Население',icon:'fa-people-group',options:O(['none','Нет'],['sparse','Редкое'],['moderate','Умеренное'],['dense','Плотное'],['teeming','Кишащее (миллиарды)'])},
  climate:{label:'Климат',icon:'fa-temperature-half',options:O(['cold','Холодный'],['temperate','Умеренный'],['hot','Жаркий'],['extreme','Экстремальный'])},
  atmosphere:{label:'Атмосфера',icon:'fa-wind',options:O(['none','Нет'],['thin','Разреженная'],['breathable','Пригодная'],['dense','Плотная'],['toxic','Ядовитая'])},
  control:{label:'Власть',icon:'fa-flag',options:O(['dynasty','Династия'],['imperium','Империум'],['independent','Независимый'],['contested','Спорный'],['xenos','Ксеносы'],['chaos','Хаос'])},
  rings:{label:'Кольца',icon:'fa-ring',options:O(['0','Нет'],['1','1'],['2','2'],['3','3'])},
  moons:{label:'Спутники',icon:'fa-moon',options:O(['0','Нет'],['1','1'],['2','2'],['3','3'])},
  // 0.122.0: степень имперской десятины мира (справка для сводки фракции; на игру не влияет).
  tithe:{label:'Десятина',icon:'fa-scale-unbalanced',options:O(['none','Не обложен'],['aptus-non','Аптус Нон (освобождён)'],['solutio-extremis','Солюцио Экстремис'],['solutio-tertius','Солюцио Терциус'],['solutio-secundus','Солюцио Секундус'],['solutio-prima','Солюцио Прима'],
    ['decuma-tertius','Декума Терциус'],['decuma-secundus','Декума Секундус'],['decuma-prima','Декума Прима'],['decuma-particular','Декума Партикулар'],['exactis-tertius','Экзактис Терциус'],['exactis-secundus','Экзактис Секундус'],['exactis-prima','Экзактис Прима'],['exactis-particular','Экзактис Партикулар'],['exactis-extremis','Экзактис Экстремис'])},
};
export const WORLD_DEFAULTS={cls:'civilised',type:'terran',danger:'2',size:'medium',population:'moderate',climate:'temperate',atmosphere:'breathable',control:'dynasty',rings:'0',moons:'1',tithe:'none'};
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

// ---------- голограмма ----------
const PALETTE={terran:['#3f9fd8','#2f8a5a'],ocean:['#2a7fd4','#4fc3f7'],jungle:['#1f8f4a','#7bd36b'],desert:['#d8a24a','#f2d184'],ice:['#bfe6ff','#ffffff'],
  volcanic:['#5a2a22','#ff6a2b'],toxic:['#6c8f1f','#c6ff4d'],barren:['#7b7b7b','#b8b0a0'],gas:['#c98c4b','#f0d3a2'],tundra:['#8fb3a8','#e4f0ea']};
const CONTROL={dynasty:'#e6c46e',imperium:'#f2f2f2',independent:'#7fd6ff',contested:'#ffb347',xenos:'#7fff9e',chaos:'#ff4d6d'};
const DANGER=['#4fd1c5','#7fd6ff','#ffd166','#ff8c42','#ff4d6d'];
const R={small:46,medium:56,large:64,huge:72};
/** Псевдослучайность по id мира: картинка одна и та же при каждом показе. */
function rng(seed){let h=2166136261;for(const c of String(seed))h=Math.imul(h^c.charCodeAt(0),16777619);return ()=>((h=Math.imul(h^(h>>>15),2246822507)^Math.imul(h^(h>>>13),3266489909))>>>0)/4294967296;}
const f1=n=>Math.round(n*10)/10;

/** Палитры поверхности: море/основа, суша, глубь суши, вершины. */
const BIOME={terran:['#2b7bc0','#4f9f52','#2f7a3b','#c9b07a'],ocean:['#1f6fb8','#3fa76a','#2c8a55','#e8d9a0'],jungle:['#1d6b6b','#2f9a3e','#167030','#7bd36b'],
  desert:['#d9a85b','#c48a3e','#9a6630','#f2d184'],ice:['#9fd0f0','#f4fbff','#cfe8fa','#ffffff'],volcanic:['#2b1a17','#4a2a22','#ff6a2b','#ffd166'],
  toxic:['#4f6b1a','#7da02a','#5d7f15','#c6ff4d'],barren:['#8a8378','#6f695f','#5a554c','#b8b0a0'],gas:['#c98c4b','#e3b27a','#a86a33','#f0d3a2'],tundra:['#4a7d8c','#9fbfb3','#7fa596','#eef5f1']};
/** Плавная «клякса» материка: многоугольник с шумом, сглаженный кривыми. */
function blob(cx,cy,rad,rand,k=1){
  const n=13,pts=[];for(let i=0;i<n;i++){const a=i/n*Math.PI*2,rr=rad*k*(0.68+rand()*0.55);pts.push([cx+Math.cos(a)*rr,cy+Math.sin(a)*rr*0.8]);}
  let d=`M ${f1((pts[0][0]+pts[n-1][0])/2)} ${f1((pts[0][1]+pts[n-1][1])/2)}`;
  for(let i=0;i<n;i++){const p=pts[i],q=pts[(i+1)%n];d+=` Q ${f1(p[0])} ${f1(p[1])} ${f1((p[0]+q[0])/2)} ${f1((p[1]+q[1])/2)}`;}
  return d+' Z';
}
const BUILD_COUNT={none:1,sparse:2,moderate:3,dense:5,teeming:7};

/** SVG-голограмма мира (viewBox 200×200): вращающаяся поверхность с материками, облаками и постройками класса мира. */
export function worldSvg(world){
  const w=normalizeWorld(world),rand=rng(w.id+w.name),r=R[w.size],cx=100,cy=104,[sea,land,deep,peak]=BIOME[w.type],ctl=CONTROL[w.control],dz=Number(w.danger),id=`wh${String(w.id).replace(/[^a-z0-9]/gi,'').slice(0,10)}`;
  const P=2*r,x0=cx-r,parts=[];
  const defs=`<defs><radialGradient id="${id}sh" cx="35%" cy="32%" r="78%"><stop offset="0" stop-color="#fff" stop-opacity=".18"/><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".62"/></radialGradient>
    <clipPath id="${id}c"><circle cx="${cx}" cy="${cy}" r="${r}"/></clipPath><filter id="${id}f"><feGaussianBlur stdDeviation="2.2"/></filter>
    <pattern id="${id}s" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="4" height="1.5" fill="#9ff" opacity=".06"/></pattern></defs>`;
  const rings=Number(w.rings),ringEl=(i,front)=>{const rx=r+16+i*11,ry=f1((r+16+i*11)*0.26);return `<path d="M ${cx-rx} ${cy} A ${rx} ${ry} 0 0 ${front?0:1} ${cx+rx} ${cy}" fill="none" stroke="${['#e8d9a0','#cfe8ff','#d9b7ff'][i]}" stroke-opacity="${front?.75:.35}" stroke-width="${3.4-i*0.7}" transform="rotate(-14 ${cx} ${cy})"/>`;};
  for(let i=0;i<rings;i++)parts.push(ringEl(i,false));
  const atm={none:0,thin:3,breathable:6,dense:10,toxic:9}[w.atmosphere],atmC=w.atmosphere==='toxic'?'#b6ff3b':w.type==='volcanic'?'#ff9a5a':'#7fd6ff';
  if(atm)parts.push(`<circle cx="${cx}" cy="${cy}" r="${r+atm/2}" fill="none" stroke="${atmC}" stroke-opacity=".35" stroke-width="${atm}" filter="url(#${id}f)"/>`);
  // Поверхность: одна «полоса» шириной P, нарисованная трижды со сдвигом — бесшовное вращение.
  const surf=[],tile=[];
  if(w.type==='gas'){
    for(let i=-6;i<=6;i++)tile.push(`<rect x="${x0-P}" y="${f1(cy+i*r/6.5-3)}" width="${3*P}" height="${f1(5+rand()*6)}" fill="${[land,deep,peak][(i+9)%3]}" opacity=".85"/>`);
    const sx=x0+rand()*P,sy=cy+r*0.25;tile.push(`<ellipse cx="${f1(sx)}" cy="${f1(sy)}" rx="${f1(r*0.22)}" ry="${f1(r*0.12)}" fill="#b5492f" opacity=".85"/><ellipse cx="${f1(sx)}" cy="${f1(sy)}" rx="${f1(r*0.13)}" ry="${f1(r*0.06)}" fill="#e07a4f"/>`);
  }else{
    const nC=w.type==='ocean'?7:w.type==='desert'||w.type==='barren'||w.type==='volcanic'?6:5,big=w.type==='ocean'?0.16:0.3;
    const centers=[];
    for(let i=0;i<nC;i++){const bx=x0+rand()*P,by=cy-r*0.75+rand()*r*1.5,br=r*(big*0.55+rand()*big);centers.push([bx,by,br]);
      tile.push(`<path d="${blob(bx,by,br,rand,1.12)}" fill="${peak}" opacity="${w.type==='ice'?0:.55}"/>`);
      tile.push(`<path d="${blob(bx,by,br,rand,1)}" fill="${land}"/>`);
      tile.push(`<path d="${blob(bx+br*0.1,by,br,rand,0.62)}" fill="${deep}"/>`);
      if(w.type!=='ice')tile.push(`<path d="${blob(bx-br*0.15,by-br*0.1,br,rand,0.28)}" fill="${peak}" opacity=".9"/>`);}
    if(w.type==='volcanic')for(const [bx,by,br] of centers)tile.push(`<path d="M ${f1(bx-br*0.6)} ${f1(by)} L ${f1(bx)} ${f1(by+br*0.2)} L ${f1(bx+br*0.5)} ${f1(by-br*0.3)}" stroke="#ff8a3d" stroke-width="1.6" fill="none"/>`);
    if(w.type==='barren'||w.cls==='dead')for(let i=0;i<10;i++){const x=x0+rand()*P,y=cy-r+rand()*2*r,c=2+rand()*6;tile.push(`<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(c)}" fill="${deep}" stroke="#2a2a2a" stroke-opacity=".5"/>`);}
    // Постройки класса мира на материках.
    const n=BUILD_COUNT[w.population];
    for(let i=0;i<n;i++){const c=centers[i%centers.length];const bx=c[0]+(rand()-0.5)*c[2]*0.6,by=c[1]+(rand()-0.5)*c[2]*0.5;tile.push(building(w.cls,bx,by,0.8+rand()*0.35,rand));}
    if(w.cls==='agri')for(const [bx,by,br] of centers)for(let k=0;k<3;k++)tile.push(rect(bx-br*0.5+k*br*0.35,by+br*0.15,br*0.3,br*0.2,['#d9e86b','#b7d35a','#e9d27a'][k],.85));
  }
  const strip=tile.join('');
  surf.push(`<rect x="${cx-r}" y="${cy-r}" width="${2*r}" height="${2*r}" fill="${sea}"/>`);
  surf.push(`<g class="gwd-holo-surface" style="--p:${f1(P)}px">${[-P,0,P].map(dx=>`<g transform="translate(${f1(dx)} 0)">${strip}</g>`).join('')}</g>`);
  // Полярные шапки и облака.
  if(w.type==='ice'||w.climate==='cold'||w.type==='tundra')surf.push(`<ellipse cx="${cx}" cy="${cy-r+4}" rx="${f1(r*0.75)}" ry="${f1(r*0.2)}" fill="#fff" opacity=".9"/><ellipse cx="${cx}" cy="${cy+r-4}" rx="${f1(r*0.6)}" ry="${f1(r*0.16)}" fill="#fff" opacity=".85"/>`);
  if(atm&&w.type!=='gas'){const cl=[];for(let i=0;i<6;i++){const x=x0+rand()*P,y=cy-r*0.8+rand()*r*1.6,wd=r*(0.25+rand()*0.35);cl.push(`<ellipse cx="${f1(x)}" cy="${f1(y)}" rx="${f1(wd)}" ry="${f1(wd*0.16)}" fill="${w.atmosphere==='toxic'?'#d9ff8a':'#ffffff'}" opacity="${f1(0.25+rand()*0.3)}"/>`);}
    const cs=cl.join('');surf.push(`<g class="gwd-holo-clouds" style="--p:${f1(P)}px">${[-P,0,P].map(dx=>`<g transform="translate(${f1(dx)} 0)">${cs}</g>`).join('')}</g>`);}
  // Огни городов на ночной стороне.
  const lights={none:0,sparse:5,moderate:12,dense:22,teeming:36}[w.population];
  for(let i=0;i<lights;i++){const a=rand()*Math.PI*2,d=Math.sqrt(rand())*r*0.9,x=cx+Math.cos(a)*d,y=cy+Math.sin(a)*d;if(x<cx+r*0.15)continue;surf.push(`<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(0.7+rand()*0.8)}" fill="#ffe9a8" opacity=".95"/>`);}
  if(w.type==='toxic')surf.push(`<circle cx="${cx}" cy="${cy}" r="${r}" fill="#a4ff2b" opacity=".12"/>`);
  if(w.cls==='war')for(let i=0;i<6;i++){const x=cx-r*0.8+rand()*r*1.6,y=cy-r*0.6+rand()*r*1.2;surf.push(`<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(2+rand()*2)}" fill="#ff5a3c" opacity=".85"/><circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(5+rand()*3)}" fill="none" stroke="#ffb347" stroke-opacity=".5"/>`);}
  // Свет, тень и голографическая сетка.
  surf.push(`<circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#${id}sh)"/>`);
  for(let i=-2;i<=2;i++)surf.push(`<ellipse cx="${cx}" cy="${cy}" rx="${f1(Math.abs(i)*r/2.6||0.6)}" ry="${r}" fill="none" stroke="#9ff" stroke-opacity=".14" stroke-width=".7"/>`);
  for(let i=-2;i<=2;i++)surf.push(`<line x1="${cx-r}" y1="${f1(cy+i*r/2.8)}" x2="${cx+r}" y2="${f1(cy+i*r/2.8)}" stroke="#9ff" stroke-opacity=".1" stroke-width=".7"/>`);
  surf.push(`<rect x="${cx-r}" y="${cy-r}" width="${2*r}" height="${2*r}" fill="url(#${id}s)"/>`);
  parts.push(`<g clip-path="url(#${id}c)">${surf.join('')}</g><circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#9ff" stroke-opacity=".45" stroke-width="1.2"/>`);
  if(w.cls==='xeno')parts.push(`<circle cx="${cx}" cy="${cy}" r="${r*0.35}" fill="none" stroke="#7fff9e" stroke-width="2" stroke-dasharray="4 3" opacity=".8"/>`);
  if(w.cls==='death')parts.push(skull(cx,cy,1.1));
  parts.push(badge(w.cls));
  for(let i=0;i<rings;i++)parts.push(ringEl(i,true));
  for(let i=0;i<Number(w.moons);i++){const a=-0.6+i*1.9,d=r+26+i*6,mx=cx+Math.cos(a)*d,my=cy+Math.sin(a)*d*0.55;parts.push(`<circle cx="${f1(mx)}" cy="${f1(my)}" r="${4+i}" fill="#cfefff" opacity=".9"/><circle cx="${f1(mx+1.5)}" cy="${f1(my+1)}" r="${4+i}" fill="#000" opacity=".25"/>`);}
  parts.push(`<circle class="gwd-holo-danger" cx="${cx}" cy="${cy}" r="${r+8}" fill="none" stroke="${DANGER[dz-1]}" stroke-width="${dz>=4?2.4:1.4}" stroke-dasharray="${dz*3} 6" opacity=".8"/>`);
  parts.push(`<rect x="8" y="8" width="16" height="11" rx="2" fill="${ctl}" opacity=".85"/><line x1="8" y1="8" x2="8" y2="30" stroke="${ctl}" stroke-width="2"/>`);
  parts.unshift(`<path d="M ${cx-40} 192 L ${f1(cx-r*0.95)} ${f1(cy+r*0.3)} L ${f1(cx+r*0.95)} ${f1(cy+r*0.3)} L ${cx+40} 192 Z" fill="#5ff" opacity=".07"/>`);
  parts.push(`<ellipse cx="${cx}" cy="192" rx="40" ry="5" fill="#5ff" opacity=".3"/>`);
  return `<svg class="gwd-holo" viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${w.name.replace(/[<>&"]/g,'')}">${defs}${parts.join('')}</svg>`;
}

/** Постройка класса мира на поверхности (масштаб s, центр x,y). Простые плоские цвета. */
function building(cls,x,y,s,rand){
  const g=c=>`<g transform="translate(${f1(x)} ${f1(y)}) scale(${f1(s)})">${c}</g>`;
  const wall='#e8e2cf',dark='#3b3b3b',roof='#b33a3a',win='#ffd166';
  switch(cls){
    case 'hive':return g(`<rect x="-9" y="-6" width="18" height="8" fill="#5d6a75"/>`+[-6,0,6].map((dx,i)=>`<rect x="${dx-2.2}" y="${-10-[12,20,14][i]}" width="4.4" height="${[12,20,14][i]+4}" fill="#cfd8de"/><rect x="${dx-0.6}" y="${-8-[12,20,14][i]}" width="1.2" height="${[10,18,12][i]}" fill="${win}"/>`).join('')+`<line x1="0" y1="-30" x2="0" y2="-36" stroke="#cfd8de" stroke-width="1"/>`);
    case 'fortress':return g(`<rect x="-10" y="-8" width="20" height="9" fill="${wall}"/>`+[-10,-6,-2,2,6].map(dx=>`<rect x="${dx}" y="-10" width="2" height="2" fill="${wall}"/>`).join('')+`<rect x="-13" y="-14" width="5" height="15" fill="#d6cfb8"/><rect x="8" y="-14" width="5" height="15" fill="#d6cfb8"/><path d="M -13.5 -14 L -10.5 -18 L -7.5 -14 Z M 7.5 -14 L 10.5 -18 L 13.5 -14 Z" fill="${roof}"/><rect x="-1.5" y="-4" width="3" height="5" fill="${dark}"/><line x1="0" y1="-8" x2="0" y2="-16" stroke="${dark}" stroke-width=".8"/><path d="M 0 -16 L 5 -14.5 L 0 -13 Z" fill="#ffd166"/>`);
    case 'feudal':return g(`<rect x="-5" y="-14" width="10" height="15" fill="${wall}"/><path d="M -6 -14 L 0 -20 L 6 -14 Z" fill="${roof}"/><rect x="-1.2" y="-10" width="2.4" height="3" fill="${dark}"/><rect x="-11" y="-6" width="5" height="7" fill="#d6cfb8"/><rect x="6" y="-6" width="5" height="7" fill="#d6cfb8"/>`);
    case 'forge':return g(`<rect x="-10" y="-7" width="20" height="8" fill="#6d6a66"/><path d="M -10 -7 L -6 -11 L -2 -7 L 2 -11 L 6 -7 L 10 -11 L 10 -7 Z" fill="#8a8580"/><rect x="5" y="-20" width="3" height="13" fill="#5a5653"/><rect x="-1" y="-17" width="3" height="10" fill="#5a5653"/><circle cx="7" cy="-23" r="3" fill="#bbb" opacity=".6"/><circle cx="9" cy="-27" r="3.6" fill="#ccc" opacity=".45"/><circle cx="-6" cy="-3" r="1.4" fill="#ff8a3d"/><circle cx="-2" cy="-3" r="1.4" fill="#ff8a3d"/>`);
    case 'shrine':return g(`<rect x="-7" y="-8" width="14" height="9" fill="${wall}"/><path d="M -8 -8 L 0 -13 L 8 -8 Z" fill="#c9a24a"/><rect x="-2" y="-22" width="4" height="10" fill="${wall}"/><path d="M -2.6 -22 L 0 -28 L 2.6 -22 Z" fill="#c9a24a"/><circle cx="0" cy="-4" r="1.8" fill="${win}"/><path d="M 0 -33 v 4 M -1.6 -31.5 h 3.2" stroke="${win}" stroke-width=".9"/>`);
    case 'mining':return g(`<path d="M -6 0 L 0 -18 L 6 0 M -4 -6 L 4 -6 M -2.5 -12 L 2.5 -12" stroke="#d6d0c4" stroke-width="1.4" fill="none"/><ellipse cx="9" cy="0" rx="5" ry="2.2" fill="#2a2522"/><rect x="-12" y="-3" width="5" height="3" fill="#c9a26b"/>`);
    case 'research':return g(`<rect x="-1" y="-10" width="2" height="10" fill="#d6dde2"/><path d="M -8 -14 A 8 8 0 0 0 8 -14 Z" fill="#d6dde2" transform="rotate(-25 0 -12)"/><circle cx="4" cy="-20" r="1.4" fill="${win}"/><rect x="-7" y="-3" width="14" height="4" rx="2" fill="#9fb3bf"/>`);
    case 'civilised':return g([[-6,5],[2,7],[9,4]].map(([dx,rr])=>`<path d="M ${dx-rr} 0 A ${rr} ${rr} 0 0 1 ${dx+rr} 0 Z" fill="#e6eef2"/>`).join('')+`<rect x="1.4" y="-14" width="1.2" height="8" fill="#e6eef2"/>`);
    case 'feral':return g([-6,2,9].map(dx=>`<path d="M ${dx-4} 0 L ${dx} -7 L ${dx+4} 0 Z" fill="#b07a4a"/>`).join('')+`<path d="M -1 -1 q 1 -5 2 0" fill="#ff8a3d"/>`);
    case 'paradise':return g(`<path d="M 0 0 Q 1.5 -7 -1 -13" stroke="#8a6a3a" stroke-width="1.4" fill="none"/>`+[-50,-10,30,70].map(a=>`<ellipse cx="-1" cy="-13" rx="6" ry="1.8" fill="#4fc35f" transform="rotate(${a} -1 -13) translate(4 0)"/>`).join(''));
    case 'agri':return g(`<rect x="-3" y="-6" width="6" height="6" fill="#c0392b"/><path d="M -4 -6 L 0 -10 L 4 -6 Z" fill="#7f2a22"/><rect x="5" y="-9" width="3" height="9" fill="#d6cfb8"/>`);
    case 'war':return g(`<path d="M -5 0 L -3 -6 L 0 -3 L 2 -8 L 5 0 Z" fill="#555"/><circle cx="0" cy="-6" r="3" fill="#ff7a3c" opacity=".8"/>`);
    case 'dead':case 'death':return g(`<path d="M -6 0 L -6 -6 L -3 -4 L -1 -9 L 2 -5 L 5 -7 L 6 0 Z" fill="#6b6b6b"/>`);
    case 'xeno':return g(`<path d="M 0 -14 C 6 -10 4 -2 0 0 C -4 -2 -6 -10 0 -14 Z" fill="#7fff9e"/><circle cx="0" cy="-7" r="1.8" fill="#0b2a2e"/>`);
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
      chips:Object.entries(WORLD_PARAMS).filter(([k])=>k!=='danger').map(([k,p])=>({key:k,label:p.label,icon:p.icon,value:p.options[w[k]]}))};});
}
/** HTML формы мира для диалога. */
export function worldForm(w,esc){
  const v=normalizeWorld(w||{name:randomWorldName()});
  const sel=(k)=>{const p=WORLD_PARAMS[k];return `<label><i class="fa-solid ${p.icon}"></i> ${p.label} <select name="${k}" data-world-param>${Object.entries(p.options).map(([o,l])=>`<option value="${o}" ${o===v[k]?'selected':''}>${esc(l)}</option>`).join('')}</select></label>`;};
  return `<div class="gwd-world-form"><div class="gwd-world-form-top"><div class="gwd-world-preview" data-world-preview data-world-id="${esc(v.id)}">${worldSvg(v)}</div>
    <div class="gwd-world-form-name"><label>Название <span class="gwd-world-name-row"><input name="name" maxlength="120" value="${esc(w?.name||v.name)}" data-world-param><button type="button" class="gwd-icon-btn" data-world-roll title="Случайное название"><i class="fa-solid fa-dice"></i></button></span></label>
    <p class="gwd-muted">Название можно сгенерировать или вписать своё. Картинка меняется сразу при выборе параметров.</p></div></div>
    <div class="gwd-form-grid">${Object.keys(WORLD_PARAMS).map(sel).join('')}</div>
    <label>Описание <textarea name="description" rows="4">${esc(v.description)}</textarea></label></div>`;
}
/** Живой предпросмотр в диалоге: перерисовка при смене параметров, кубик для имени. */
export function bindWorldForm(root){
  const box=root?.querySelector?.('[data-world-preview]');if(!box)return;
  const read=()=>{const o={id:box.dataset.worldId};for(const el of root.querySelectorAll('[data-world-param]'))o[el.name]=el.value;return o;};
  const draw=()=>{box.innerHTML=worldSvg(read());};
  for(const el of root.querySelectorAll('[data-world-param]'))el.addEventListener(el.tagName==='SELECT'?'change':'input',draw);
  root.querySelector('[data-world-roll]')?.addEventListener('click',()=>{const n=root.querySelector('input[name="name"]');if(n){n.value=randomWorldName();draw();}});
}
