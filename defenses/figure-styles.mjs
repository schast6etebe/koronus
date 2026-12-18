// Стили фигурки персонажа. Каждый рисует одну и ту же модель (figure-model.mjs) в рамке 200×280:
// раны и броня по зонам, состояния, силовое поле. Выбор стиля хранится в настройке клиента.
import {PATHS,CENTERS,ZONE_ORDER,mirrorPath} from './figure-shapes.mjs';

let seq=0;
const newIds=()=>{const n=++seq;return key=>`kf${n}-${key}`;};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const TONE={ok:'#5f9f78',warn:'#c9964e',bad:'#b65252',dead:'#5d5d5d'};
const SEV=['','#e8c85a','#e8913c','#d9453f'];
/** Куда ставить значок раны в каждой зоне (рядом с числом брони, но не поверх него). */
const WOUND_AT={head:[114,18],body:[113,82],leftArm:[52,90],rightArm:[148,90],leftLeg:[84,188],rightLeg:[116,188]};
const shade=(hex,k)=>'#'+[1,3,5].map(i=>Math.max(0,Math.min(255,Math.round(parseInt(hex.slice(i,i+2),16)*k))).toString(16).padStart(2,'0')).join('');

const label=m=>`Защита персонажа: броня по шести зонам, бонус Выносливости ${m.toughnessBonus}, силовое поле ${m.field.label}${m.health.percent==null?'':`, раны ${m.health.percent}%`}`;
const zoneTitle=(m,z)=>{const r=m.zones[z];return `${r.name}: БВ ${r.toughness} + броня ${r.rating} = ${r.total}${r.hit.loss?` · потеряно ран: ${r.hit.loss}`:''}`;};
const root=(style,m,defs,body)=>`<svg xmlns="http://www.w3.org/2000/svg" class="gwcs-protection-figure kor-fig kor-fig-${style}" viewBox="0 0 200 280" role="img" aria-label="${esc(label(m))}"><defs>${defs}</defs>${body}</svg>`;
const clipDefs=id=>ZONE_ORDER.map(z=>`<clipPath id="${id('clip-'+z)}"><path d="${PATHS[z]}"/></clipPath>`).join('');
const text=(x,y,s,o={})=>`<text x="${x}" y="${y}" text-anchor="${o.anchor||'middle'}" font-size="${o.size||9}" font-family="${o.font||'Arial,sans-serif'}"${o.weight?` font-weight="${o.weight}"`:''} fill="${o.fill||'#d8c59f'}"${o.spacing?` letter-spacing="${o.spacing}"`:''}${o.stroke?` stroke="${o.stroke}" stroke-width="${o.strokeWidth||2.4}" paint-order="stroke" stroke-linejoin="round"`:''}>${esc(s)}</text>`;
const healthText=m=>m.health.max>0&&m.health.value!=null?`РАНЫ ${m.health.value}/${m.health.max}`:m.health.percent!=null?`РАНЫ ${m.health.percent}%`:'';

/** Раны по зонам: красное свечение внутри силуэта, трещины и бирка «−N». */
function woundLayer(m,id,o={}){
  const {glow='#ff3b30',crack='#4a0608',badge='#7a1216',badgeText='#ffe8e0'}=o;
  return ZONE_ORDER.map(z=>{
    const h=m.zones[z].hit;if(!h.loss)return '';
    const [x,y]=WOUND_AT[z],r=[0,11,16,22][h.severity],n=Math.min(3,h.count||1);
    const cracks=Array.from({length:n},(_,k)=>{const dx=(k-(n-1)/2)*9;return `<path d="M${x+dx-4} ${y-9} l4 6 -3 3 5 7 -2 4" fill="none" stroke="${crack}" stroke-width="1.4" stroke-linejoin="round"/>`;}).join('');
    return `<g class="kor-wound sev-${h.severity}" clip-path="url(#${id('clip-'+z)})"><circle cx="${x}" cy="${y}" r="${r}" fill="${glow}" opacity="${[0,.38,.52,.7][h.severity]}"/>${cracks}</g>`
      +`<g class="kor-wound-badge"><rect x="${x-10}" y="${y-5.5}" width="20" height="11" rx="3" fill="${badge}" stroke="${SEV[h.severity]}" stroke-width="1"/>${text(x,y+3,`−${h.loss}`,{size:8,weight:700,fill:badgeText})}</g>`;
  }).join('');
}
/** Числа брони (БВ + броня) в центре каждой зоны. */
function armorNumbers(m,o={}){
  const {fill='#fff',stroke='#0a1014',size=12,font='Arial,sans-serif',dim='#9aa6a8'}=o;
  return ZONE_ORDER.map(z=>{const [x,y]=CENTERS[z],r=m.zones[z];return text(x,y+4,r.total,{size,weight:700,fill:r.total>0?fill:dim,font,stroke});}).join('');
}
const flame=(x,y,s=1)=>`<path transform="translate(${x} ${y}) scale(${s})" d="M0 0 C-5 -4 -3 -9 0 -14 C1 -9 6 -7 5 -2 C4 2 -3 3 0 0Z" fill="#ff8a2a" stroke="#ffd36b" stroke-width=".8"/>`;
const drop=(x,y)=>`<path transform="translate(${x} ${y})" d="M0 -6 C3 -2 4.5 0 4.5 2.5 A4.5 4.5 0 0 1 -4.5 2.5 C-4.5 0 -3 -2 0 -6Z" fill="#d12a32" stroke="#ff7a7a" stroke-width=".7"/>`;
const spark=(x,y,c='#ffe36b')=>`<path transform="translate(${x} ${y})" d="M0 -5 L1.5 -1.5 L5 0 L1.5 1.5 L0 5 L-1.5 1.5 L-5 0 L-1.5 -1.5Z" fill="${c}"/>`;
/** Состояния прямо на фигурке: огонь, кровь, обморок, оглушение, слепота, смерть, путы. */
function effectsLayer(m,outline){
  const f=m.flags,out=[];
  if(f.burning)out.push(`<g class="kor-fx kor-fx-fire" fill="none" stroke="#ff8a2a" stroke-width="2.2" stroke-dasharray="3 3" opacity=".9">${outline}</g>${flame(66,64,1.1)}${flame(134,70,1.2)}${flame(100,158,1)}${flame(122,22,.9)}`);
  if(f.bleeding)out.push(`<g class="kor-fx kor-fx-blood">${drop(94,171)}${drop(107,180)}${drop(99,194)}</g>`);
  if(f.bound)out.push(`<path class="kor-fx kor-fx-bound" d="M44 96 H156 M46 126 H154" stroke="#c9b48a" stroke-width="2.4" stroke-dasharray="5 3" opacity=".85"/>`);
  if(f.blind)out.push(`<rect class="kor-fx kor-fx-blind" x="85" y="28" width="30" height="6" rx="2" fill="#050505" opacity=".9"/>`);
  if(f.stunned)out.push(`<g class="kor-fx kor-fx-stun">${spark(72,16)}${spark(128,10)}${spark(100,6,'#fff0a0')}</g>`);
  if(f.unconscious&&!f.dead)out.push(`<g class="kor-fx kor-fx-sleep">${text(126,20,'Z',{size:12,weight:700,fill:'#b9d0ff',stroke:'#0a1020'})}${text(136,10,'z',{size:9,weight:700,fill:'#b9d0ff',stroke:'#0a1020'})}</g>`);
  if(f.dead)out.push(`<g class="kor-fx kor-fx-dead"><rect width="200" height="280" fill="#000" opacity=".42"/><path d="M52 40 L148 240 M148 40 L52 240" stroke="#e8e0d0" stroke-width="6" stroke-linecap="round" opacity=".85"/></g>`);
  return out.join('');
}
const bodyOutline=attrs=>ZONE_ORDER.map(z=>`<path d="${PATHS[z]}" ${attrs||''}/>`).join('');
/** Силовое поле: сплошное при работе, пунктир при перегрузке. */
function fieldHalo(m,color='#80d9f4'){
  if(m.field.state==='on')return `<g class="kor-field on"><ellipse cx="100" cy="135" rx="84" ry="125" fill="${color}" fill-opacity=".07" stroke="${color}" stroke-width="3"/><ellipse cx="100" cy="135" rx="89" ry="130" fill="none" stroke="${color}" stroke-width="1" stroke-dasharray="4 7" opacity=".75"/></g>`;
  if(m.field.state==='overload')return `<ellipse class="kor-field overload" cx="100" cy="135" rx="84" ry="125" fill="none" stroke="#e8913c" stroke-width="2" stroke-dasharray="2 6" opacity=".8"/>`;
  return '';
}
const corners=(c='#9c8158')=>`<path d="M15 25 V8 H38 M162 8 H185 V25 M15 255 V272 H38 M162 272 H185 V255" fill="none" stroke="${c}" stroke-width="2"/>`;
const zoneGroup=(m,z,inner)=>`<g class="kor-zone" data-fig-zone="${z}"><title>${esc(zoneTitle(m,z))}</title>${inner}</g>`;

// ───────── Пластины (основной): стальные пластины на живом «ядре» ─────────
const MIRROR=d=>mirrorPath(d);
const PLATE_LINES={
  head:['M89 30 Q100 37 111 30','M91 22 Q100 18 109 22'],
  body:['M76 76 Q100 90 124 76','M100 84 V152','M82 122 Q100 130 118 122','M84 96 L90 112','M116 96 L110 112'],
  leftArm:['M50 119 Q57 124 65 116','M44 142 Q50 146 56 140'],
  leftLeg:['M80 206 Q88 211 96 206','M79 238 H95','M84 176 L90 190'],
};
PLATE_LINES.rightArm=PLATE_LINES.leftArm.map(MIRROR);PLATE_LINES.rightLeg=PLATE_LINES.leftLeg.map(MIRROR);
function plates(m){
  const id=newIds(),core=TONE[m.health.tone];
  const defs=`<linearGradient id="${id('plate')}" x1="0" x2="1" y1="0" y2="1"><stop stop-color="#9db0b4"/><stop offset=".47" stop-color="#566978"/><stop offset="1" stop-color="#26353e"/></linearGradient>
<linearGradient id="${id('core')}" x1="0" x2="1" y1="0" y2="1"><stop stop-color="${shade(core,1.1)}"/><stop offset="1" stop-color="${shade(core,.45)}"/></linearGradient>${clipDefs(id)}`;
  const zones=ZONE_ORDER.map(z=>{const r=m.zones[z],d=PATHS[z],lv=r.level;
    return zoneGroup(m,z,`<path d="${d}" fill="url(#${id('core')})" stroke="#85ab86" stroke-width="${m.toughnessBonus>0?2.5:1}"/><path d="${d}" fill="url(#${id('plate')})" opacity="${lv?Math.min(.82,.28+lv*.18):.07}" stroke="${lv?'#d5c190':'#66807a'}" stroke-width="${lv?1.5:1}"/><path d="${PLATE_LINES[z].join(' ')}" fill="none" stroke="#e8dbb4" stroke-width="1.1" opacity=".5" stroke-linecap="round"/>`);}).join('');
  const body=`${corners()}${fieldHalo(m)}${zones}${woundLayer(m,id)}${armorNumbers(m)}${effectsLayer(m,bodyOutline())}${text(15,17,healthText(m),{anchor:'start',size:7,fill:'#c8d8c8',spacing:.6})}${text(100,271,`ПОЛЕ: ${m.field.label}`,{size:9,fill:m.field.ready?'#a6e8f3':'#d8c59f',spacing:1})}`;
  return root('plates',m,defs,body);
}

// ───────── Когитатор: зелёный люминофор, штриховка вместо пластин ─────────
function cogitator(m){
  const id=newIds(),G='#5dff8f',tone={ok:G,warn:'#ffd24a',bad:'#ff5a4f',dead:'#8a8a8a'}[m.health.tone];
  const hatch=(k,w,sw,op)=>`<pattern id="${id('h'+k)}" width="${w}" height="${w}" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="${w}" stroke="${G}" stroke-width="${sw}" opacity="${op}"/></pattern>`;
  const defs=`${hatch(1,6,.8,.5)}${hatch(2,4,1,.6)}${hatch(3,2.6,1.3,.75)}<pattern id="${id('scan')}" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="4" height="1" fill="#000" opacity=".35"/></pattern>${clipDefs(id)}`;
  const zones=ZONE_ORDER.map(z=>{const r=m.zones[z],d=PATHS[z];
    return zoneGroup(m,z,`<path d="${d}" fill="${G}" fill-opacity="${r.level?.06:.03}" stroke="${r.hit.loss?SEV[r.hit.severity]:G}" stroke-width="${m.toughnessBonus>0?1.8:1.1}"/>${r.level?`<path d="${d}" fill="url(#${id('h'+r.level)})"/>`:''}`);}).join('');
  const mono="'Courier New',monospace",segs=m.health.percent==null?0:Math.round(m.health.percent/10);
  const bar=Array.from({length:10},(_,i)=>`<rect x="${15+i*5.6}" y="22" width="4.4" height="5" fill="${i<segs?tone:'none'}" stroke="${tone}" stroke-width=".6"/>`).join('');
  const body=`<rect width="200" height="280" fill="#050f09"/>${fieldHalo(m,'#66fff0')}${zones}${woundLayer(m,id,{glow:'#ff3b30',crack:'#ffd0cc',badge:'#2a0707',badgeText:'#ff9a90'})}${armorNumbers(m,{fill:G,stroke:'#03140a',font:mono,size:12,dim:'#2f7a4a'})}${effectsLayer(m,bodyOutline())}<rect width="200" height="280" fill="url(#${id('scan')})" pointer-events="none"/>${corners('#2f9a56')}${text(15,17,'СТАТУС ТЕЛА',{anchor:'start',size:6.5,font:mono,fill:G,spacing:1})}${bar}${text(15,38,healthText(m),{anchor:'start',size:6.5,font:mono,fill:tone})}${text(100,272,`> ПОЛЕ: ${m.field.label}`,{size:8,font:mono,fill:m.field.ready?'#66fff0':G})}`;
  return root('cogitator',m,defs,body);
}

// ───────── Медсканер: синий скан, красное свечение ран, кардиограмма ─────────
function scan(m){
  const id=newIds(),C='#4fd1e8',tone={ok:'#5ff0a0',warn:'#ffc24a',bad:'#ff5a5a',dead:'#9aa4a8'}[m.health.tone];
  const defs=`<linearGradient id="${id('bg')}" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#07283a"/><stop offset="1" stop-color="#02101a"/></linearGradient>
<linearGradient id="${id('body')}" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#2aa3c0" stop-opacity=".55"/><stop offset="1" stop-color="#0b4a63" stop-opacity=".35"/></linearGradient>
<pattern id="${id('grid')}" width="10" height="10" patternUnits="userSpaceOnUse"><path d="M10 0H0V10" fill="none" stroke="${C}" stroke-width=".4" opacity=".16"/></pattern>${clipDefs(id)}`;
  const zones=ZONE_ORDER.map(z=>{const r=m.zones[z],d=PATHS[z];
    return zoneGroup(m,z,`<path d="${d}" fill="url(#${id('body')})" stroke="${C}" stroke-width="${m.toughnessBonus>0?1.9:1.1}"/>${r.level?`<path d="${d}" fill="none" stroke="#bfefff" stroke-width="${.8+r.level*.7}" stroke-dasharray="${['','1 5','4 3','1 0'][r.level]}" opacity=".9" transform="translate(0 0)"/>`:''}`);}).join('');
  const beat='M24 268 H52 L55 265 58 271 61 262 64 274 67 268 H98 L101 265 104 271 107 262 110 274 113 268 H144 L147 265 150 271 153 262 156 274 159 268 H176';
  const ecg=m.health.dead?`<path d="M24 268 H176" stroke="${tone}" stroke-width="1.4" fill="none"/>`:`<path d="${beat}" stroke="${tone}" stroke-width="1.3" fill="none" stroke-linejoin="round"/>`;
  const body=`<rect width="200" height="280" fill="url(#${id('bg')})"/><rect width="200" height="280" fill="url(#${id('grid')})"/><path d="M0 138 H200" stroke="${C}" stroke-width=".7" stroke-dasharray="2 4" opacity=".5"/>${fieldHalo(m,'#7fe8ff')}${zones}${woundLayer(m,id,{glow:'#ff2e2e',crack:'#ffd6d0',badge:'#34080c',badgeText:'#ffb0a6'})}${armorNumbers(m,{fill:'#eafaff',stroke:'#02202c'})}${effectsLayer(m,bodyOutline())}${ecg}${text(15,16,healthText(m),{anchor:'start',size:7,fill:tone,spacing:.6})}${text(185,16,m.health.percent==null?'':`${m.health.percent}%`,{anchor:'end',size:9,weight:700,fill:tone})}${text(100,278.5,`ПОЛЕ: ${m.field.label}`,{size:6,fill:m.field.ready?'#a6f0ff':'#7fb5c4',spacing:.8})}`;
  return root('scan',m,defs,body);
}

// ───────── Атлас: пергамент и чернила ─────────
function atlas(m){
  const id=newIds(),INK='#3a2a18',RED='#9b1c1c';
  const hatch=(k,w,sw)=>`<pattern id="${id('h'+k)}" width="${w}" height="${w}" patternUnits="userSpaceOnUse" patternTransform="rotate(40)"><line x1="0" y1="0" x2="0" y2="${w}" stroke="${INK}" stroke-width="${sw}" opacity=".6"/></pattern>`;
  const defs=`<radialGradient id="${id('paper')}" cx=".5" cy=".45" r=".75"><stop stop-color="#e6d8b4"/><stop offset="1" stop-color="#c4ad7c"/></radialGradient>${hatch(1,7,.7)}${hatch(2,4.5,.9)}${hatch(3,3,1.2)}${clipDefs(id)}`;
  const serif="Georgia,'Times New Roman',serif";
  const zones=ZONE_ORDER.map(z=>{const r=m.zones[z],d=PATHS[z];
    return zoneGroup(m,z,`<path d="${d}" fill="#efe3c3" stroke="${INK}" stroke-width="${m.toughnessBonus>0?2.1:1.3}" stroke-linejoin="round"/>${r.level?`<path d="${d}" fill="url(#${id('h'+r.level)})"/>`:''}`);}).join('');
  const marks=ZONE_ORDER.map(z=>{const h=m.zones[z].hit;if(!h.loss)return '';const [x,y]=WOUND_AT[z],s=[0,4,6,8][h.severity];
    return `<g class="kor-wound sev-${h.severity}" clip-path="url(#${id('clip-'+z)})"><circle cx="${x}" cy="${y}" r="${s+5}" fill="${RED}" opacity=".28"/><path d="M${x-s} ${y-s} L${x+s} ${y+s} M${x+s} ${y-s} L${x-s} ${y+s}" stroke="${RED}" stroke-width="2" stroke-linecap="round"/></g><g class="kor-wound-badge">${text(x+11,y+3,`−${h.loss}`,{anchor:'start',size:9,weight:700,fill:RED,font:serif,stroke:'#e6d8b4',strokeWidth:2.5})}</g>`;}).join('');
  const body=`<rect width="200" height="280" fill="url(#${id('paper')})"/><rect x="4" y="4" width="192" height="272" fill="none" stroke="${INK}" stroke-width="1.4"/><rect x="8" y="8" width="184" height="264" fill="none" stroke="${INK}" stroke-width=".6"/>${fieldHalo(m,'#2f6f8a')}${zones}${marks}${armorNumbers(m,{fill:INK,stroke:'#efe3c3',font:serif,size:13,dim:'#8a7656'})}${effectsLayer(m,bodyOutline())}${text(16,22,healthText(m),{anchor:'start',size:7.5,fill:INK,font:serif,spacing:.5})}${text(100,270,`Поле: ${m.field.label.toLowerCase()}`,{size:8,fill:INK,font:serif,stroke:'#e6d8b4',strokeWidth:2.5})}`;
  return root('atlas',m,defs,body);
}

// ───────── Схема зон: прямоугольные блоки с числом брони и полоской ран ─────────
const BLOCK={head:{c:[100,32],r:19},body:{x:74,y:60,w:52,h:94},rightArm:{x:132,y:62,w:20,h:92},leftArm:{x:48,y:62,w:20,h:92},rightLeg:{x:102,y:160,w:25,h:102},leftLeg:{x:73,y:160,w:25,h:102}};
const BLOCK_FILL=['#26363c','#3b5a63','#56869a','#82b2c2'];
const blockShape=(z,attrs)=>{const b=BLOCK[z];return b.c?`<circle cx="${b.c[0]}" cy="${b.c[1]}" r="${b.r}" ${attrs}/>`:`<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" rx="8" ${attrs}/>`;};
function blocks(m){
  const id=newIds(),tone=TONE[m.health.tone];
  const zones=ZONE_ORDER.map(z=>{
    const r=m.zones[z],b=BLOCK[z],cx=b.c?b.c[0]:b.x+b.w/2,top=b.c?b.c[1]-b.r:b.y,h=b.c?b.r*2:b.h,w=b.c?b.r*2:b.w;
    const bar=r.hit.loss?`<rect x="${cx-w/2+4}" y="${top+h-12}" width="${w-8}" height="5" rx="2" fill="#12090a"/><rect x="${cx-w/2+4}" y="${top+h-12}" width="${Math.max(3,(w-8)*Math.min(1,r.hit.loss/Math.max(1,m.health.max||r.hit.loss)*2))}" height="5" rx="2" fill="${SEV[r.hit.severity]}"/>`:'';
    const pips=[1,2,3].map(i=>`<rect x="${cx-7+(i-1)*5.4}" y="${top+4}" width="4" height="4" fill="${i<=r.level?'#e8dbb4':'none'}" stroke="#e8dbb4" stroke-width=".6"/>`).join('');
    return zoneGroup(m,z,`${blockShape(z,`fill="${BLOCK_FILL[r.level]}" stroke="${r.hit.loss?SEV[r.hit.severity]:tone}" stroke-width="${r.hit.loss?2.4:m.toughnessBonus>0?1.8:1}"`)}${pips}${text(cx,top+h/2+4,r.total,{size:15,weight:700,fill:'#fff',stroke:'#0a1014'})}${r.hit.loss?text(cx,top+h-15,`−${r.hit.loss}`,{size:8,weight:700,fill:SEV[r.hit.severity],stroke:'#0a1014'}):''}${bar}`);}).join('');
  const link='<path d="M100 51 V60 M74 70 H68 M126 70 H132 M88 154 V160 M112 154 V160" stroke="#566978" stroke-width="3"/>';
  const outline=ZONE_ORDER.map(z=>blockShape(z,'')).join('');
  const body=`${corners()}${fieldHalo(m)}${link}${zones}${effectsLayer(m,outline)}${text(15,17,healthText(m),{anchor:'start',size:7,fill:'#c8d8c8',spacing:.6})}${text(100,271,`ПОЛЕ: ${m.field.label}`,{size:9,fill:m.field.ready?'#a6e8f3':'#d8c59f',spacing:1})}`;
  return root('blocks',m,'',`${body}`);
}

// ───────── Досье: таблица по зонам без силуэта ─────────
function dossier(m){
  const tone=TONE[m.health.tone],mono="'Courier New',monospace";
  const rows=ZONE_ORDER.map((z,i)=>{const r=m.zones[z],y=34+i*31,sev=r.hit.severity;
    const armor=[1,2,3].map(k=>`<rect x="${62+(k-1)*13}" y="${y-8}" width="11" height="8" fill="${k<=r.level?'#9db0b4':'none'}" stroke="#66807a" stroke-width=".8"/>`).join('');
    const pips=Array.from({length:Math.min(8,r.hit.loss)},(_,k)=>`<rect x="${150+k*5.4}" y="${y-8}" width="4" height="8" fill="${SEV[sev]}"/>`).join('');
    return zoneGroup(m,z,`<rect x="6" y="${y-17}" width="188" height="27" rx="3" fill="${i%2?'#10171a':'#162026'}"/>${text(10,y-2,r.name,{anchor:'start',size:8.5,fill:'#e8dbb4'})}${armor}${text(104,y,`= ${r.total}`,{anchor:'start',size:10,weight:700,fill:'#fff'})}${text(10,y+7,`БВ ${r.toughness} + броня ${r.rating}`,{anchor:'start',size:6,fill:'#8fa4a8'})}${r.hit.loss?pips+text(150,y+7,`−${r.hit.loss} ран`,{anchor:'start',size:6.5,fill:SEV[sev]}):text(150,y,'цела',{anchor:'start',size:7,fill:'#6e8a7c'})}`);}).join('');
  const pct=m.health.percent==null?0:m.health.percent;
  const body=`${text(10,16,'ЗОНЫ ТЕЛА',{anchor:'start',size:8,weight:700,fill:'#e6cd94',spacing:1})}${text(190,16,'БРОНЯ · РАНЫ',{anchor:'end',size:6.5,fill:'#8fa4a8'})}${rows}<rect x="10" y="226" width="180" height="12" rx="3" fill="#0b1012" stroke="#566978"/><rect x="10" y="226" width="${1.8*pct}" height="12" rx="3" fill="${tone}"/>${text(100,235.5,`${healthText(m)}${m.health.percent==null?'':` · ${m.health.percent}%`}`,{size:8,weight:700,fill:'#fff',font:mono,stroke:'#000',strokeWidth:2})}${text(100,254,`ПОЛЕ: ${m.field.label}`,{size:9,fill:m.field.ready?'#a6e8f3':'#d8c59f',spacing:1})}${m.health.dead?text(100,272,'ПЕРСОНАЖ МЁРТВ',{size:9,weight:700,fill:'#d9453f',spacing:1.5}):m.flags.burning?text(100,272,'ГОРИТ',{size:9,weight:700,fill:'#ff8a2a',spacing:1.5}):''}`;
  return root('dossier',m,'',body);
}

// ───────── Бастион: крупные блоки зон из металла; цвет = уровень брони, красная полоска = раны ─────────
const MET=[['#3b4548','#1b2224'],['#c6d3d6','#43555c'],['#f3d089','#7a521b'],['#fff3bf','#a8761f']];
const RIM=['#59635f','#b4c4c6','#e0b45c','#ffe08a'];
function bastion(m){
  const id=newIds(),glow={ok:'#58e08a',warn:'#f2b84a',bad:'#ff5148',dead:'#7b7b7b'}[m.health.tone];
  const defs=`${MET.map((c,k)=>`<linearGradient id="${id('m'+k)}" x1="0" x2="1" y1="0" y2="1"><stop stop-color="${c[0]}"/><stop offset=".55" stop-color="${shade(c[1],1.5)}"/><stop offset="1" stop-color="${c[1]}"/></linearGradient>`).join('')}
<radialGradient id="${id('bg')}" cx=".5" cy=".42" r=".8"><stop stop-color="#22323a"/><stop offset=".65" stop-color="#101a1d"/><stop offset="1" stop-color="#070b0c"/></radialGradient>
<filter id="${id('blur')}" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="3"/></filter>`;
  const zones=ZONE_ORDER.map(z=>{
    const r=m.zones[z],b=BLOCK[z],lv=r.level,sev=r.hit.severity,cx=b.c?b.c[0]:b.x+b.w/2,cy=b.c?b.c[1]:b.y+b.h/2,top=b.c?b.c[1]-b.r:b.y,h=b.c?b.r*2:b.h,w=b.c?b.r*2:b.w;
    const maxLoss=Math.max(3,r.hit.loss),bar=r.hit.loss?`<rect x="${cx-w/2+4}" y="${top+h-11}" width="${w-8}" height="6" rx="3" fill="#1a0707" stroke="#000" stroke-width=".6"/><rect x="${cx-w/2+4}" y="${top+h-11}" width="${Math.max(4,(w-8)*Math.min(1,r.hit.loss/Math.max(4,m.health.max?m.health.max/3:6)))}" height="6" rx="3" fill="${SEV[sev]}"/>${text(cx,top+h-15,`−${r.hit.loss}`,{size:8.5,weight:700,fill:'#ffe0d8',stroke:'#1a0707'})}`:'';
    const pips=[1,2,3].map(i=>`<rect x="${cx-8+(i-1)*6}" y="${top+4}" width="4.4" height="4.4" fill="${i<=lv?'#fff3c0':'none'}" stroke="#fff3c0" stroke-width=".6"/>`).join('');
    const stroke=r.hit.loss?SEV[sev]:RIM[lv];
    return zoneGroup(m,z,`${blockShape(z,`fill="url(#${id('m'+lv)})" stroke="#050808" stroke-width="5" stroke-linejoin="round"`)}${blockShape(z,`fill="none" stroke="${stroke}" stroke-width="${r.hit.loss?2.6:1.6}"`)}<path d="M${cx-w/2+7} ${top+h*.3} H${cx+w/2-7}" stroke="#000" stroke-opacity=".25"/>${pips}${text(cx,cy+(b.c?7:9),r.total,{size:b.c?19:25,weight:700,fill:r.total>0?'#fff':'#9aa6a4',stroke:'#050808'})}${bar}`);}).join('');
  const link='<path d="M100 54 V62 M70 70 H66 M130 70 H134 M86 154 V160 M114 154 V160" stroke="#566978" stroke-width="3"/>';
  const aura=ZONE_ORDER.map(z=>blockShape(z,`fill="${glow}" stroke="${glow}" stroke-width="4"`)).join('');
  const outline=ZONE_ORDER.map(z=>blockShape(z,'')).join('');
  const pct=m.health.percent==null?0:m.health.percent;
  const hp=`<rect x="22" y="267" width="70" height="6" rx="3" fill="#050808" stroke="#6b7a76"/><rect x="23" y="268" width="${Math.max(0,68*Math.min(100,pct)/100)}" height="4" rx="2" fill="${glow}"/>${text(22,263,healthText(m),{anchor:'start',size:6.5,fill:'#d8e0d8',spacing:.6})}${m.field.state==='none'?'':text(178,272,`ПОЛЕ: ${m.field.label}`,{anchor:'end',size:6.5,fill:m.field.ready?'#a6e8f3':'#c9b48a',spacing:1})}`;
  const frame=`<rect x="3" y="3" width="194" height="274" rx="8" fill="none" stroke="#6d5a33" stroke-width="1.4"/><path d="M12 22 V12 H22 M178 12 H188 V22 M12 258 V268 H22 M178 268 H188 V258" fill="none" stroke="#e0b45c" stroke-width="2"/>`;
  return root('bastion',m,defs,`<rect width="200" height="280" rx="8" fill="url(#${id('bg')})"/>${fieldHalo(m)}<g filter="url(#${id('blur')})" opacity=".55">${aura}</g>${link}${zones}${effectsLayer(m,outline)}${hp}${frame}`);
}

export const FIGURE_STYLES=[
  {id:'bastion',name:'Бастион',hint:'Крупные блоки из металла: цвет — уровень брони, красная полоска — раны, контур — здоровье.',marks:true,render:bastion},
  {id:'plates',name:'Пластины',hint:'Стальные пластины на силуэте, цвет ядра показывает раны.',marks:true,render:plates},
  {id:'cogitator',name:'Когитатор',hint:'Зелёный люминофор: штриховка брони и моноширинные цифры.',marks:true,render:cogitator},
  {id:'scan',name:'Медсканер',hint:'Синий скан тела, красное свечение ран, кардиограмма.',marks:true,render:scan},
  {id:'atlas',name:'Атлас',hint:'Пергамент и чернила: раны крестами, броня штриховкой.',marks:true,render:atlas},
  {id:'blocks',name:'Схема зон',hint:'Крупные блоки с числом брони и полоской ран.',marks:true,render:blocks},
  {id:'dossier',name:'Досье',hint:'Таблица по зонам: броня, раны, состояние. Без значков снаряжения на фигуре.',marks:false,render:dossier},
];
export const DEFAULT_FIGURE_STYLE='bastion';
export const figureStyle=styleId=>FIGURE_STYLES.find(s=>s.id===styleId)||FIGURE_STYLES[0];
export const renderFigure=(styleId,model)=>figureStyle(styleId).render(model);
