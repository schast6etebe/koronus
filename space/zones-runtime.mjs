// Зоны поля боя на карте: рисунки Foundry (эллипсы) + описание в флаге битвы. Ведущий добавляет, генерирует и двигает зоны.
import {S,inScene,sceneCombat} from '../core/scene-context.mjs';
const C=()=>sceneCombat(S());
import {spaceApi,battleOf,shipState,extendedExtra,finishHooks} from './runtime.mjs';
import {ZONE_TYPES,generateField,zoneBox,zoneSummary,inZone,DENSITY,zoneOutline,zoneShape} from './zones.mjs';

const {handlers,rollF,say,tokensOfScene,tokenOf,grid,primaryGM,MOD,refreshAllZones,zonesOf}=spaceApi;
const SCENE='spaceBattle';
const cellOf=t=>({x:Math.round(t.x/grid()),y:Math.round(t.y/grid())});
async function setZones(list){await S().setFlag(MOD,SCENE,{...battleOf(),zones:list});await refreshAllZones();}
const label=z=>z.type==='nebula'?`${ZONE_TYPES.nebula.label} · дальность ≤ ${z.maxRange}`:(z.name||ZONE_TYPES[z.type]?.label||'Зона');

async function drawZone(z){
  const t=ZONE_TYPES[z.type]||ZONE_TYPES.custom,g=grid();
  const [d]=await S().createEmbeddedDocuments('Drawing',[{x:(z.cx-z.r)*g,y:(z.cy-z.r)*g,shape:polygon(z),hidden:!!z.hidden,
    strokeColor:t.color,strokeAlpha:0.8,strokeWidth:3,fillType:1,fillColor:t.color,fillAlpha:z.type==='planet'?0.55:0.18,text:label(z),fontSize:Math.max(18,Math.round(g*0.28)),textColor:'#ffffff',
    flags:{[MOD]:{zone:z.id}}}]);
  z.drawingId=d?.id||null;return z;
}
/** Многоугольник по краям клеток. */
const polygon=z=>{const g=grid(),size=(2*z.r+1)*g;return {type:'p',width:size,height:size,points:zoneOutline(z).flatMap(([x,y])=>[x*g,y*g])};};
async function makeZone({type,cx,cy,r,w,h,name,mods,hidden}){
  if(!ZONE_TYPES[type])throw new Error('Неизвестный тип зоны.');
  const box=zoneBox({cx,cy,r:w?Math.floor(w/2):r});
  const z={id:foundry.utils.randomID(),type,name:name||'',...box,hidden:hidden??!!ZONE_TYPES[type].hidden};
  if(type==='nebula')z.maxRange=(await rollF(ZONE_TYPES.nebula.rangeRoll)).total;
  if(type==='custom')z.mods=cleanMods(mods);
  return drawZone(z);
}
function cleanMods(m={}){const n=k=>Math.trunc(Number(m[k])||0);
  return {manoeuvrability:n('manoeuvrability'),detection:n('detection'),armour:n('armour'),gunnery:n('gunnery'),augur:Math.min(0,n('augur')),maxRange:Math.max(0,n('maxRange'))||null,test:!!m.test,damage:/^\s*\d*d\d+([+-]\d+)?\s*$/i.test(String(m.damage||''))?String(m.damage).trim():''};}

handlers.zoneAdd={gm:true,async run({type,cx,cy,r=3,w,h,name,mods}){
  if(!battleOf())throw new Error('Сначала настройте битву.');
  const cols=Math.floor(S().width/grid()),rows=Math.floor(S().height/grid());
  const z=await makeZone({type,cx:cx??Math.floor(cols/2),cy:cy??Math.floor(rows/2),r:Math.max(1,Math.min(15,Number(r)||3)),w,h,name,mods});
  await setZones([...zonesOf(),z]);
  await say('Зона поля боя',[`${label(z)}: ${zoneSummary(z)}`,ZONE_TYPES[z.type].manual?`Вручную: ${ZONE_TYPES[z.type].manual}`:''].filter(Boolean));
}};
handlers.zoneGenerate={gm:true,async run({density='medium',types,clear=true}){
  if(!battleOf())throw new Error('Сначала настройте битву.');
  if(clear)await clearZones();
  const cols=Math.floor(S().width/grid()),rows=Math.floor(S().height/grid());
  const plan=generateField({cols,rows,density,types});
  const made=[];for(const p of plan)made.push(await makeZone(p));
  await setZones([...zonesOf(),...made]);
  const lines=made.map(z=>`${label(z)}${z.hidden?' (скрыт, виден ведущему)':''}`);
  await say(`Поле боя: ${DENSITY[density]?.label||''} (${made.length})`,lines.length?[...lines,'Ведущий может двигать и растягивать зоны, как обычные рисунки.']:['Зон не получилось — карта слишком мала.']);
}};
async function clearZones(){for(const z of zonesOf())await S().drawings.get(z.drawingId)?.delete();await setZones([]);}
handlers.zoneClear={gm:true,async run(){await clearZones();}};
handlers.zoneReveal={gm:true,async run({id}){const list=zonesOf().map(z=>z.id===id?{...z,hidden:false}:z);const z=list.find(x=>x.id===id);await S().drawings.get(z?.drawingId)?.update({hidden:false});await setZones(list);}};

// Ведущий двигает или растягивает рисунок — зона прилипает к сетке, радиус берётся из ширины, контур перерисовывается по клеткам.
Hooks.on('updateDrawing',(doc,changes,options)=>{if(game.user.id===primaryGM()?.id&&!options?.koronusZone)return inScene(doc.parent,()=>zoneDrawingMoved(doc,changes,options)).catch(console.error);});
async function zoneDrawingMoved(doc,changes,options){
  if(game.user.id!==primaryGM()?.id||options?.koronusZone)return;
  const id=doc.getFlag?.(MOD,'zone')??doc.flags?.[MOD]?.zone;if(!id||!battleOf(doc.parent))return;
  if(!('x' in changes||'y' in changes||'shape' in changes||'hidden' in changes))return;
  const g=doc.parent.grid.size,old=zonesOf().find(z=>z.id===id);if(!old)return;
  const r=Math.max(1,Math.round((doc.shape.width/g-1)/2)),cx=Math.round(doc.x/g)+r,cy=Math.round(doc.y/g)+r;
  const z={...old,...zoneBox({cx,cy,r}),hidden:!!doc.hidden};
  await doc.update({x:(cx-r)*g,y:(cy-r)*g,shape:polygon(z)},{koronusZone:true});
  await setZones(zonesOf().map(x=>x.id===id?z:x));
}
Hooks.on('deleteDrawing',doc=>{
  if(game.user.id!==primaryGM()?.id)return;
  return inScene(doc.parent,async()=>{const id=doc.flags?.[MOD]?.zone;if(!id||!battleOf(doc.parent))return;
    if(zonesOf().some(z=>z.id===id))await setZones(zonesOf().filter(z=>z.id!==id));}).catch(console.error);
});
// Ведущий переставил корабль вручную — пересчитать зоны.
Hooks.on('updateToken',(doc,changes)=>{
  if(game.user.id!==primaryGM()?.id||!('x' in changes||'y' in changes)||!shipState(doc.actor)||!battleOf(doc.parent))return;
  return inScene(doc.parent,async()=>{const s=shipState(doc.actor);spaceApi.refreshZones(s,{x:Math.round(doc.x/doc.parent.grid.size),y:Math.round(doc.y/doc.parent.grid.size)});
    await doc.actor.update({[`flags.${MOD}.spaceShip`]:s});}).catch(console.error);
});

// «Активные ауспиции» с 2+ ступенями (сложный −20) находят гравитационные приливы в радиусе сканирования.
const prevAugury=extendedExtra.activeAugury;
extendedExtra.activeAugury=async(ctx)=>{
  await prevAugury?.(ctx);
  const {actor,test,lines}=ctx;if(!test.success||test.degrees<2)return;
  const me=cellOf(tokenOf(actor.id)),r=20+5*test.degrees;
  const found=zonesOf().filter(z=>{const c=zoneShape(z);return z.hidden&&Math.hypot(c.cx-me.x,c.cy-me.y)<=r+c.r;});
  if(!found.length)return;
  for(const z of found)await S().drawings.get(z.drawingId)?.update({hidden:false});
  await setZones(zonesOf().map(z=>found.includes(z)?{...z,hidden:false}:z));
  lines.push(`Ауспиции обнаружили гравитационный прилив: ${found.length}.`);
};
finishHooks.push(async()=>{for(const z of zonesOf())await S().drawings.get(z.drawingId)?.delete();});

export {ZONE_TYPES,DENSITY,zoneSummary,inZone};
