// Поиск артефакта, точки интереса и события планеты. Чистые функции.
// Тайны ведущего (map.secret): склеп; точки интереса (map.pois) видны фракции, когда попали в её обзор.
// Замеры сигнала хранятся у каждой фракции отдельно; зона поиска — гексы, согласные со всеми её замерами.
import {hexCount,distance,colRow,within} from './hexgrid.mjs';
import {regionOfHex,newId} from './map.mjs';
import {TERRAIN} from './terrain.mjs';

export const POI_TYPES={
  settlement:{label:'Поселение',icon:'⌂',color:0xd9c07a,text:'Местные жители: +30 снабжения первому исследователю.'},
  promethium:{label:'Прометиевые поля',icon:'◍',color:0xe08a2a,text:'+50 снабжения первому исследователю.'},
  wreck:{label:'Обломки корабля',icon:'⚙',color:0xa0a8b8,text:'+20 снабжения и находка археотеха — награду назначает ведущий.'},
  ruins:{label:'Руины с надписями',icon:'☗',color:0xc8b8a0,text:'Улика о месте склепа.'},
  shrine:{label:'Святилище',icon:'✚',color:0xf0e0a0,text:'Армия в гексе восстанавливает 20% хитов.'},
  lair:{label:'Логово чудовища',icon:'☠',color:0xc05050,text:'Бой с чудовищем решает ведущий; трофей и слава — по его решению.'},
  echo:{label:'Эхо-место',icon:'◈',color:0x9a7ae0,text:'Малый реликварий: улика, а если здесь лежит ключ склепа — ключ.'},
};
export function poi(data={}){
  return {id:data.id||newId('p'),hex:Number(data.hex)|0,type:POI_TYPES[data.type]?data.type:'ruins',name:String(data.name||POI_TYPES[data.type]?.label||'Точка').slice(0,80),
    key:!!data.key,notes:String(data.notes||'').slice(0,1000),discovered:[...(data.discovered||[])],explored:[...(data.explored||[])],taken:!!data.taken};
}
export const secretOf=map=>({tomb:-1,keys:3,...(map.secret||{})});
export const clockOf=map=>Math.max(0,Math.min(100,Number(map.clocks?.awakening)||0));

/** Генератор случайных чисел по умолчанию: Math.random; тесты подставляют свой. */
const rnd=r=>r||Math.random;
/**
 * Замер расстояния до склепа из гекса from: кольцо [min,max], в которое склеп точно попадает.
 * Ширина кольца сужается с пробуждением склепа и ступенями успеха.
 */
export function ringMeasure(map,from,{dos=0,rng,shift=0}={}){
  const tomb=secretOf(map).tomb;if(tomb<0)return null;
  const d=distance(map.grid,from,tomb),k=Math.max(0,4-Math.floor(clockOf(map)/25)-Math.max(0,dos)+(Number(shift)||0));
  const left=Math.floor(rnd(rng)()*(2*k+1));
  const min=Math.max(0,d-left),max=d+(2*k-left);
  return {kind:'ring',from,min,max,text:`Сигнал: ${min===max?`ровно ${min}`:`от ${min} до ${max}`} гекс. от ${hexName(map,from)}.`};
}
const hexName=(map,h)=>{const r=regionOfHex(map,h);return r?`«${r.name}»`:`гекса ${h}`;};
/** Улика из руин или эхо-места: местность склепа, близость к региону или сторона света. */
export function clue(map,{rng}={}){
  const tomb=secretOf(map).tomb;if(tomb<0)return null;
  const r=rnd(rng)(),g=map.grid;
  if(r<0.34){const t=map.terrain[tomb];return {kind:'terrain',terrain:t,text:`Улика: склеп лежит в местности «${TERRAIN[t]?.label||t}».`};}
  const regs=map.regions.filter(x=>x.capital>=0);if(!regs.length)return null;
  const ref=regs[Math.floor(rnd(rng)()*regs.length)];
  if(r<0.67){const n=distance(g,tomb,ref.capital)+Math.floor(rnd(rng)()*4);return {kind:'within',from:ref.capital,max:n,text:`Улика: склеп не дальше ${n} гекс. от «${ref.name}».`};}
  const a=colRow(g,tomb),b=colRow(g,ref.capital);
  const ns=a.row<b.row?'north':a.row>b.row?'south':null,ew=a.col<b.col?'west':a.col>b.col?'east':null;
  const side=ns&&(!ew||rnd(rng)()<0.5)?ns:ew||'north';
  const word={north:'севернее',south:'южнее',west:'западнее',east:'восточнее'}[side];
  return {kind:'side',from:ref.capital,side,text:`Улика: склеп ${word} «${ref.name}».`};
}
/** Согласен ли гекс с замером. */
export function fits(map,h,m){
  const g=map.grid;
  if(m.kind==='ring')return (d=>d>=m.min&&d<=m.max)(distance(g,h,m.from));
  if(m.kind==='terrain')return map.terrain[h]===m.terrain;
  if(m.kind==='within')return distance(g,h,m.from)<=m.max;
  if(m.kind==='side'){const a=colRow(g,h),b=colRow(g,m.from);return m.side==='north'?a.row<b.row:m.side==='south'?a.row>b.row:m.side==='west'?a.col<b.col:a.col>b.col;}
  if(m.kind==='found')return h===m.hex;
  if(m.kind==='regions'){const r=regionOfHex(map,h);return !!r&&m.ids.includes(r.id);}
  return true;
}
/** Зона поиска фракции: гексы карты, согласные со всеми её замерами. */
export function candidates(map,measures=[]){
  const out=new Set(),n=hexCount(map.grid);
  for(let h=0;h<n;h++)if(map.terrain[h]!=='x'&&measures.every(m=>fits(map,h,m)))out.add(h);
  return out;
}
export const record=(m,turn,by='')=>m&&{id:newId('m'),turn,by,...m};

/**
 * Исследование точки интереса фракцией. Возвращает {lines, supply, clue, key, heal} — что применить.
 * Каждая фракция исследует точку один раз; разовые награды (снабжение, ключ) получает только первая.
 */
export function explorePoi(map,p,jid,{rng}={}){
  if(p.explored.includes(jid))return {lines:[`«${p.name}» уже исследована вашей фракцией.`]};
  const first=!p.taken,out={lines:[`Исследовано: «${p.name}» (${POI_TYPES[p.type].label}).`],supply:0};
  p.explored.push(jid);if(!p.discovered.includes(jid))p.discovered.push(jid);
  if(p.type==='settlement'&&first){out.supply=30;p.taken=true;}
  if(p.type==='promethium'&&first){out.supply=50;p.taken=true;}
  if(p.type==='wreck'){if(first){out.supply=20;p.taken=true;}out.lines.push('Находка археотеха — награду назначает ведущий.');}
  if(p.type==='ruins'||p.type==='echo'){const c=clue(map,{rng});if(c){out.clue=c;out.lines.push(c.text);}}
  if(p.type==='echo'&&p.key&&first){out.key=true;p.taken=true;out.lines.push('Найден ключ склепа!');}
  if(p.type==='shrine'){out.heal=0.2;out.lines.push('Армия в гексе восстанавливает 20% хитов.');}
  if(p.type==='lair')out.lines.push('Логово чудовища: бой и трофей — на усмотрение ведущего.');
  if(out.supply)out.lines.push(`+${out.supply} снабжения.`);
  return out;
}

// ---------- события планеты ----------
/** Таблица событий к10. Эффекты применяет runtime; длительность — до конца следующего хода. */
// Варп-шторм убран в 0.100.0: закрывал покупки каждый пятый ход.
export const EVENTS=[
  {id:'dust',label:'Пылевая буря',text:'Обзор всех армий −1 до конца следующего хода.'},
  {id:'acid',label:'Кислотный дождь',text:'Армии на равнинах теряют 5% хитов.'},
  {id:'quake',label:'Землетрясение',text:'Одна неоткрытая точка интереса становится видна всем.'},
  {id:'stir',label:'Шевеление в глубине',text:'Пробуждение склепа +5.'},
  {id:'calm',label:'Затишье',text:'Ничего не происходит.'},
  {id:'fauna',label:'Миграция фауны',text:'Армии во флоре и джунглях теряют 5% хитов.'},
  {id:'clear',label:'Ясное небо',text:'Обзор всех армий +1 до конца следующего хода.'},
  {id:'mutation',label:'Мутации',text:'Армии в аномальных зонах теряют 10% хитов.'},
  {id:'echo',label:'Эхо сигнала',text:'Каждая фракция получает слабый замер сигнала от случайного региона.'},
];
/** Обзор с учётом событий. */
export function visionMod(map){return (map.effects||[]).filter(e=>e.until>=map.turn&&e.kind==='vision').reduce((s,e)=>s+(Number(e.value)||0),0);}
export const landingBlocked=map=>(map.effects||[]).some(e=>e.until>=map.turn&&e.kind==='noLanding');
export {within};

// ---------- пеленг в 3 этапа (документ «навыки героев») ----------
/** Ступеней успеха на этап (ведущий меняет map.signalDos). */
/** Своё правило 0.108.0: на этап пеленга нужно 15 ступеней (0.109.0; было 3, в 0.108.0 — 12; ведущий меняет map.signalDos), чтобы пеленгатор (+1 за ход) не решал всё; кража — до 2 ступеней. */
export const SIGNAL_STAGE_DOS=15,STEAL_SIGNAL=2;
export const signalStageDos=map=>Math.max(1,Math.trunc(Number(map?.signalDos)||SIGNAL_STAGE_DOS));
/**
 * Пул регионов-кандидатов фракции: регионы с столицей, кроме занятых фракциями в начале поиска (там склепа нет); регион склепа — всегда.
 * Этапы 1 и 2 отсекают столько, чтобы осталось 4 региона; этап 3 — до одного (13 → 5 + 4 + 3; 19 → 8 + 7 + 3).
 */
export function initPool(map){
  const tomb=secretOf(map).tomb,tr=tomb>=0?regionOfHex(map,tomb):null;
  return map.regions.filter(r=>r.capital>=0&&(!r.owner||r.id===tr?.id)).map(r=>r.id);
}
export function stageCuts(n){const rest=Math.max(0,n-4);return [Math.ceil(rest/2),Math.floor(rest/2),3];}
/**
 * Добавить ступени к пеленгу фракции. st — состояние {dos, stage, pool, cuts}. Возвращает {lines, measures}.
 * Каждый завершённый этап отсекает регионы (кроме региона склепа) и даёт замер kind 'regions' со списком оставшихся.
 */
export function signalProgress(map,st,dos,{rng}={}){
  const lines=[],measures=[],tomb=secretOf(map).tomb,tr=tomb>=0?regionOfHex(map,tomb):null;if(!tr)return {lines,measures};
  if(!st.pool?.length){st.pool=initPool(map);st.stage=0;st.dos=0;st.cuts=stageCuts(st.pool.length);}
  st.dos=(Number(st.dos)||0)+Math.max(0,Number(dos)||0);const need=signalStageDos(map);
  while(st.stage<3&&st.dos>=need){
    st.dos-=need;const cut=st.stage===2?st.pool.length-1:Math.min(st.cuts[st.stage],Math.max(0,st.pool.length-1));
    const out=st.pool.filter(id=>id!==tr.id);for(let i=out.length-1;i>0;i--){const j=Math.floor(rnd(rng)()*(i+1));[out[i],out[j]]=[out[j],out[i]];}
    const drop=new Set(out.slice(0,cut));st.pool=st.pool.filter(id=>!drop.has(id));st.stage+=1;
    const names=st.pool.map(id=>`«${map.regions.find(r=>r.id===id)?.name||id}»`);
    const tombHex=Number(map?.secret?.tomb);
    const text=st.stage>=3?`Пеленг, этап 3: склеп — в регионе ${names[0]}, гекс ${tombHex}. Приведите армию и начните взлом (${Math.max(1,Math.trunc(Number(map?.breachTurns)||8))} ходов удержания точки).`:`Пеленг, этап ${st.stage}: склеп в одном из ${st.pool.length} регионов — ${names.join(', ')}.`;
    measures.push({kind:'regions',ids:[...st.pool],text});lines.push(text);}
  if(st.stage<3)lines.push(`Пеленг: этап ${st.stage+1} — ${st.dos}/${need} ступ.`);
  return {lines,measures};
}
