// Рисование подсказок космической битвы на карте: варианты манёвра и секторы огня. Только отображение — без бросков.
import {SLOT_COLOR,weaponCoverage} from './preview.mjs';

const layers={};
function layer(name){
  if(typeof PIXI==='undefined'||!canvas?.interface)return null;
  let c=layers[name];
  if(!c||c.destroyed){c=new PIXI.Container();c.eventMode=name==='maneuver'?'static':'none';c.sortableChildren=true;canvas.interface.addChild(c);layers[name]=c;}
  return c;
}
export function clearOverlay(name){const c=layers[name];if(c&&!c.destroyed){c.destroy({children:true});}delete layers[name];}
export const clearAll=()=>{for(const k of Object.keys(layers))clearOverlay(k);};
Hooks.on('canvasTearDown',()=>{for(const k of Object.keys(layers))delete layers[k];});

// --- совместимость PIXI v7 / v8 ---
function rect(g,x,y,w,h,color,alpha,line){
  if(typeof g.rect==='function'&&typeof g.fill==='function'){g.rect(x,y,w,h).fill({color,alpha});if(line)g.rect(x,y,w,h).stroke({color:line.color,width:line.width,alpha:line.alpha});return;}
  if(line)g.lineStyle(line.width,line.color,line.alpha);else g.lineStyle(0);
  g.beginFill(color,alpha);g.drawRect(x,y,w,h);g.endFill();
}
function circle(g,x,y,r,color,alpha,line){
  if(typeof g.circle==='function'&&typeof g.fill==='function'){g.circle(x,y,r).fill({color,alpha});if(line)g.circle(x,y,r).stroke({color:line.color,width:line.width,alpha:line.alpha});return;}
  if(line)g.lineStyle(line.width,line.color,line.alpha);else g.lineStyle(0);
  g.beginFill(color,alpha);g.drawCircle(x,y,r);g.endFill();
}
function polyline(g,pts,color,width,alpha){
  if(pts.length<2)return;
  if(typeof g.stroke==='function'){g.moveTo(pts[0].x,pts[0].y);for(const p of pts.slice(1))g.lineTo(p.x,p.y);g.stroke({color,width,alpha});return;}
  g.lineStyle(width,color,alpha);g.moveTo(pts[0].x,pts[0].y);for(const p of pts.slice(1))g.lineTo(p.x,p.y);
}
function triangle(g,pts,color,alpha){
  if(typeof g.poly==='function'&&typeof g.fill==='function'){g.poly(pts.flatMap(p=>[p.x,p.y])).fill({color,alpha});return;}
  g.lineStyle(0);g.beginFill(color,alpha);g.drawPolygon(pts.flatMap(p=>[p.x,p.y]));g.endFill();
}
const size=()=>canvas.scene.grid.size;
const center=c=>({x:(c.x+0.5)*size(),y:(c.y+0.5)*size()});
const VEC={0:[0,-1],45:[1,-1],90:[1,0],135:[1,1],180:[0,1],225:[-1,1],270:[-1,0],315:[-1,-1]};
function arrow(g,cell,rotation,color){
  const g0=size(),p=center(cell),[dx,dy]=VEC[((Math.round(rotation/45)*45)%360+360)%360],len=Math.hypot(dx,dy)||1,ux=dx/len,uy=dy/len;
  const tip={x:p.x+ux*g0*0.42,y:p.y+uy*g0*0.42},back={x:p.x-ux*g0*0.12,y:p.y-uy*g0*0.12},nx=-uy,ny=ux;
  triangle(g,[tip,{x:back.x+nx*g0*0.18,y:back.y+ny*g0*0.18},{x:back.x-nx*g0*0.18,y:back.y-ny*g0*0.18}],color,0.95);
}

/**
 * Варианты манёвра: путь выбранного варианта и метки всех конечных точек.
 * onPick(option) — по щелчку на метку. selected — индекс выбранного варианта.
 */
export function showManeuverOptions(options,{selected=-1,onPick}={}){
  clearOverlay('maneuver');const c=layer('maneuver');if(!c)return;
  const g0=size(),paths=new PIXI.Graphics();paths.eventMode='none';paths.zIndex=1;c.addChild(paths);
  const sel=options[selected];
  if(sel){polyline(paths,sel.path.map(center),sel.difficulty.color,Math.max(3,g0*0.08),0.95);for(const p of sel.path.slice(1,-1))circle(paths,center(p).x,center(p).y,g0*0.08,sel.difficulty.color,0.9);}
  options.forEach((o,i)=>{
    const m=new PIXI.Graphics();m.zIndex=i===selected?3:2;
    const x=o.end.x*g0,y=o.end.y*g0;
    rect(m,x+2,y+2,g0-4,g0-4,o.difficulty.color,i===selected?0.55:0.28,{color:o.difficulty.color,width:i===selected?4:2,alpha:0.95});
    arrow(m,o.end,o.rotation,0x101010);
    if(o.hazards.length)circle(m,x+g0*0.82,y+g0*0.18,g0*0.12,0xd05030,0.95,{color:0xffffff,width:1,alpha:0.9});
    m.eventMode='static';m.cursor='pointer';m.hitArea=new PIXI.Rectangle(x,y,g0,g0);
    m.on('pointerdown',ev=>{ev.stopPropagation?.();onPick?.(o,i);});
    c.addChild(m);
  });
}
/** Секторы огня: клетки по орудиям, цвет — позиция орудия; ближняя дальность ярче, двойная — бледнее. */
export function showCoverage(token,s,{only=null}={}){
  clearOverlay('coverage');const c=layer('coverage');if(!c||!token)return;
  const g0=size(),cell={x:Math.round(token.x/g0),y:Math.round(token.y/g0)};
  const cols=Math.floor(canvas.scene.width/g0),rows=Math.floor(canvas.scene.height/g0);
  const weapons=s.components.filter(w=>w.weapon&&w.state==='ok'&&w.weapon.kind!=='bay'&&(!only||only.includes(w.uid)));
  const g=new PIXI.Graphics();g.eventMode='none';c.addChild(g);
  const seen=new Map();
  for(const w of weapons){
    const color=w.weapon.kind==='torpedo'?0xff9d3c:w.weapon.kind==='nova'?0xffffff:SLOT_COLOR[w.slot]||0xdddddd;
    for(const t of weaponCoverage(w.weapon,w.slot,s.hullClass,cell,token.rotation,{cols,rows})){
      const key=`${t.x}:${t.y}:${color}`;if(seen.has(key)&&seen.get(key)==='normal')continue;seen.set(key,t.band);
      rect(g,t.x*g0,t.y*g0,g0,g0,color,t.band==='normal'?0.22:t.band==='path'?0.35:0.09,null);
    }
  }
}
export const COVERAGE_LEGEND=[['Нос','#f0c64a'],['Надпалубное','#7fd1ff'],['Левый борт','#ff6b6b'],['Правый борт','#5fe08a'],['Киль','#c792ea'],['Торпеды','#ff9d3c'],['Нова','#ffffff']];
