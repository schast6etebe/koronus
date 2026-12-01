// Стратегическая карта: рисование поверх сцены. Только отображение и щелчки — без изменения данных.
// Карта видна, даже когда панель закрыта или свёрнута.
import {hexCount,corners,center,neighborsDir,EDGE_CORNERS,hexAt} from './hexgrid.mjs';
import {TERRAIN} from './terrain.mjs';
import {regionIndex} from './map.mjs';
import {POI_TYPES} from './signal.mjs';
import {heroImage} from './heroes.mjs';

let root=null;
const legacy=()=>typeof PIXI!=='undefined'&&typeof PIXI.Graphics.prototype.drawRoundedRect==='function';
function poly(g,pts,fill,alpha,line){
  const flat=pts.flatMap(p=>[p.x,p.y]);
  if(!legacy()){g.poly(flat);if(fill!=null)g.fill({color:fill,alpha});if(line)g.stroke({color:line.color,width:line.width,alpha:line.alpha??1});return;}
  if(line)g.lineStyle(line.width,line.color,line.alpha??1);else g.lineStyle(0);
  if(fill!=null)g.beginFill(fill,alpha);g.drawPolygon(flat);if(fill!=null)g.endFill();
}
/** Много отрезков одним штрихом: тысячи сторон гексов рисуются за один вызов. */
function segs(g,list,color,width,alpha=1){
  if(!list.length)return;
  if(!legacy()){for(const [a,b] of list)g.moveTo(a.x,a.y).lineTo(b.x,b.y);g.stroke({color,width,alpha,cap:'round'});return;}
  g.lineStyle(width,color,alpha);for(const [a,b] of list){g.moveTo(a.x,a.y);g.lineTo(b.x,b.y);}
}
function dashed(g,a,b,color,width,alpha,dash){
  const len=Math.hypot(b.x-a.x,b.y-a.y),n=Math.max(1,Math.floor(len/(dash*2))),list=[];
  for(let i=0;i<n;i++){const t0=i*2*dash/len,t1=Math.min(1,(i*2+1)*dash/len);list.push([{x:a.x+(b.x-a.x)*t0,y:a.y+(b.y-a.y)*t0},{x:a.x+(b.x-a.x)*t1,y:a.y+(b.y-a.y)*t1}]);}
  segs(g,list,color,width,alpha);
}
function disc(g,x,y,r,fill,alpha,line){
  if(!legacy()){g.circle(x,y,r).fill({color:fill,alpha});if(line)g.circle(x,y,r).stroke({color:line.color,width:line.width,alpha:line.alpha??1});return;}
  if(line)g.lineStyle(line.width,line.color,line.alpha??1);else g.lineStyle(0);g.beginFill(fill,alpha);g.drawCircle(x,y,r);g.endFill();
}
function diamond(g,x,y,r,fill,alpha,line){poly(g,[{x,y:y-r},{x:x+r,y},{x,y:y+r},{x:x-r,y}],fill,alpha,line);}
function label(str,size,{fill=0xffffff,bold=true}={}){
  const style={fontFamily:'Signika, Arial',fontSize:size,fontWeight:bold?'bold':'normal',fill,align:'center',
    stroke:legacy()?0x000000:{color:0x000000,width:Math.max(2,size/6)},strokeThickness:Math.max(2,size/6)};
  const t=legacy()?new PIXI.Text(str,style):new PIXI.Text({text:str,style});
  t.anchor?.set?.(0.5,0.5);t.eventMode='none';return t;
}
// ---------- картинки значков: загружаются один раз, по готовности карта перерисовывается ----------
const textures=new Map();let onTexture=null;
export function setTextureListener(fn){onTexture=fn;}
function texture(src){
  if(!src)return null;const t=textures.get(src);if(t&&t!=='loading')return t;if(t==='loading')return null;
  const load=foundry?.canvas?.loadTexture||globalThis.loadTexture;if(!load)return null;
  textures.set(src,'loading');Promise.resolve(load(src)).then(tex=>{textures.set(src,tex||null);onTexture?.();}).catch(()=>textures.set(src,null));
  return null;
}
/** Круглый значок: картинка в круге с цветной каймой, либо цветной круг. */
function emblem(r,{img,color,alpha=1,ring=0x000000,ringWidth=2}){
  const c=new PIXI.Container(),bg=new PIXI.Graphics();disc(bg,0,0,r,color,alpha,{color:ring,width:ringWidth});c.addChild(bg);
  const tex=texture(img);
  if(tex){const sp=new PIXI.Sprite(tex);sp.anchor?.set?.(0.5,0.5);const k=Math.min((2*r*0.92)/sp.width,(2*r*0.92)/sp.height);sp.scale.set(k,k);
    const mask=new PIXI.Graphics();disc(mask,0,0,r*0.92,0xffffff,1);c.addChild(mask);sp.mask=mask;c.addChild(sp);
    const rim=new PIXI.Graphics();disc(rim,0,0,r,color,0,{color,width:Math.max(3,r*0.16)});c.addChild(rim);}
  return c;
}
export function clearStrategy(){if(root&&!root.destroyed)root.destroy({children:true});root=null;}
Hooks.on('canvasTearDown',()=>{root=null;});

/**
 * Нарисовать карту. view:
 *  map, owners (jid→цвет), armies [{id,jid,hex,label,name,color,img,own,selected,engaged,route,routeTurns}], heroes [{id,jid,hex,name,img,color,own,wounded,selected}],
 *  pois [{hex,type,name,secret}], secrets {tomb,mines:[{hex,jid}]}, fog (Set видимых гексов или null), zone (Set гексов зоны поиска),
 *  route/routeFrom (предпросмотр маршрута), reach (Map гексов хода), editor, grid, selectedRegion, targets (Set id целей),
 *  onArmy, onHero — щелчок по значку; onHex(hex,ev) — щелчок/протяжка по карте в режиме выбора (drag — протяжка).
 */
export function drawStrategy(view){
  clearStrategy();
  if(typeof PIXI==='undefined'||!canvas?.interface||!view?.map)return;
  const {map}=view,g=map.grid,n=hexCount(g),arr=regionIndex(map);
  root=new PIXI.Container();root.eventMode='passive';root.sortableChildren=true;canvas.interface.addChild(root);
  // Карта считается от угла сцены, а холст Foundry включает поля вокруг неё (padding): сдвигаем на начало сцены.
  const dim=canvas.dimensions||{};root.position.set(dim.sceneX??dim.sceneRect?.x??0,dim.sceneY??dim.sceneRect?.y??0);
  const layer=(z)=>{const x=new PIXI.Graphics();x.eventMode='none';x.zIndex=z;root.addChild(x);return x;};
  const base=layer(1);
  for(let i=0;i<n;i++){
    const r=arr[i]>=0?map.regions[arr[i]]:null;
    if(view.editor){const t=TERRAIN[map.terrain[i]]||TERRAIN.p;poly(base,corners(g,i),t.color,map.terrain[i]==='p'?0.12:0.5);}
    else if(r?.owner&&view.owners?.[r.owner]!=null)poly(base,corners(g,i),view.owners[r.owner],0.2);
    if(view.selectedRegion&&r?.id===view.selectedRegion)poly(base,corners(g,i),0xffffff,0.18);
    if(view.zone&&!view.zone.has(i)&&map.terrain[i]!=='x')poly(base,corners(g,i),0x5a0f0f,0.35);
    if(view.grid)poly(base,corners(g,i),null,0,{color:0x000000,width:1,alpha:0.25});
  }
  if(view.fog){const fog=layer(2);for(let i=0;i<n;i++)if(!view.fog.has(i))poly(fog,corners(g,i),0x05070a,0.6);}
  // Границы регионов и реки.
  const lines=layer(3),bw=Math.max(2,g.size*0.14),border=[],river=[];
  for(let i=0;i<n;i++){const c=corners(g,i);neighborsDir(g,i).forEach((nb,d)=>{
    if(nb>i||nb<0){const [a,b]=EDGE_CORNERS[d];if(nb<0||arr[nb]!==arr[i])border.push([c[a],c[b]]);}});}
  for(const key of map.rivers||[]){const [x,y]=key.split('-').map(Number);const d=neighborsDir(g,x).indexOf(y);if(d<0)continue;const c=corners(g,x),[a,b]=EDGE_CORNERS[d];river.push([c[a],c[b]]);}
  segs(lines,border,0x15100c,bw,0.85);segs(lines,river,0x3d8fd6,bw*1.3,0.95);
  // Столицы и названия.
  const names=new PIXI.Container();names.eventMode='none';names.zIndex=4;root.addChild(names);
  const caps=new PIXI.Graphics();names.addChild(caps);
  for(const r of map.regions){if(r.capital<0)continue;const p=center(g,r.capital);
    disc(caps,p.x,p.y,g.size*0.22,r.owner&&view.owners?.[r.owner]!=null?view.owners[r.owner]:0xe8e0c8,0.95,{color:0x000000,width:2});
    const t=label(r.name,Math.max(12,g.size*0.5),{fill:0xf3ead2});t.position.set(p.x,p.y-g.size*0.75);names.addChild(t);}
  // Точки интереса, тайны ведущего, мины.
  const marks=new PIXI.Container();marks.eventMode='none';marks.zIndex=5;root.addChild(marks);
  for(const p of view.pois||[]){const c=center(g,p.hex),t=POI_TYPES[p.type],gg=new PIXI.Graphics();
    diamond(gg,c.x+g.size*0.45,c.y-g.size*0.3,g.size*0.3,0x101010,p.secret?0.45:0.85,{color:t?.color??0xffffff,width:2});marks.addChild(gg);
    const ic=label(t?.icon||'?',Math.max(10,g.size*0.34),{fill:t?.color??0xffffff});ic.position.set(c.x+g.size*0.45,c.y-g.size*0.3);marks.addChild(ic);}
  if(view.secrets?.tomb>=0){const c=center(g,view.secrets.tomb),gg=new PIXI.Graphics();disc(gg,c.x,c.y,g.size*0.55,0x700010,0.35,{color:0xff3050,width:3});marks.addChild(gg);
    const t=label('СКЛЕП',Math.max(10,g.size*0.3),{fill:0xff8090});t.position.set(c.x,c.y+g.size*0.45);marks.addChild(t);}
  for(const m of view.secrets?.mines||[]){const c=center(g,m.hex),t=label('✸',Math.max(10,g.size*0.4),{fill:view.owners?.[m.jid]??0xff5050});t.position.set(c.x-g.size*0.45,c.y+g.size*0.3);marks.addChild(t);}
  // Досягаемость этого хода и маршруты.
  if(view.reach?.size){const rg=layer(6);for(const h of view.reach.keys())poly(rg,corners(g,h),0x7fe3a0,0.16,{color:0x7fe3a0,width:2,alpha:0.6});}
  const routes=layer(6);
  const drawRoute=(from,steps,color,{bold=false,numbers=false}={})=>{
    if(!steps?.length)return;const pts=[center(g,from),...steps.map(s=>center(g,s.hex??s))];
    for(let k=1;k<pts.length;k++){if(bold)segs(routes,[[pts[k-1],pts[k]]],color,Math.max(3,g.size*0.16),0.95);else dashed(routes,pts[k-1],pts[k],color,Math.max(2,g.size*0.08),0.8,g.size*0.18);}
    const end=pts.at(-1);disc(routes,end.x,end.y,g.size*(bold?0.32:0.22),0x101010,0.85,{color,width:bold?3:2});
    const flag=label('⚑',Math.max(10,g.size*(bold?0.42:0.3)),{fill:color});flag.position.set(end.x,end.y);flag.zIndex=7;root.addChild(flag);
    if(numbers)steps.forEach((s,k)=>{const last=k===steps.length-1||steps[k+1].turn!==s.turn;if(!last||k===steps.length-1)return;
      const p=center(g,s.hex);disc(routes,p.x,p.y,g.size*0.26,0x101010,0.9,{color,width:2});const t=label(String(s.turn+1),Math.max(10,g.size*0.32));t.position.set(p.x,p.y);t.zIndex=7;root.addChild(t);});
    if(numbers){const t=label(`ход ${steps.at(-1).turn+1}`,Math.max(10,g.size*0.3),{fill:color});t.position.set(end.x,end.y+g.size*0.5);t.zIndex=7;root.addChild(t);}
  };
  for(const a of view.armies||[])if(a.own&&a.route?.length&&!a.selected)drawRoute(a.hex,a.route,a.color);
  for(const h of view.heroes||[])if(h.own&&h.route?.length&&!h.selected)drawRoute(h.hex,h.route,0xe8d27a);
  if(view.route?.length)drawRoute(view.routeFrom,view.route,view.routeColor??0xffd166,{bold:true,numbers:true});
  // Армии.
  const r0=g.size*0.6,byHex=new Map();
  for(const a of view.armies||[])(byHex.get(a.hex)||byHex.set(a.hex,[]).get(a.hex)).push(a);
  for(const [hex,list] of byHex)list.forEach((a,k)=>{
    const p=center(g,hex),off=(k-(list.length-1)/2)*r0*0.95,c=new PIXI.Container();c.zIndex=a.selected?9:8;c.position.set(p.x+off,p.y+off*0.25);
    const target=view.targets?.has(a.id);
    c.addChild(emblem(r0,{img:a.img,color:a.color,alpha:a.own?0.95:0.8,ring:a.selected?0xffffff:target?0xff4040:0x000000,ringWidth:a.selected||target?4:2}));
    const badge=new PIXI.Graphics();disc(badge,r0*0.72,r0*0.72,r0*0.38,0x101010,0.92,{color:a.color,width:2});c.addChild(badge);
    const t=label(a.label,Math.max(10,r0*0.42));t.position.set(r0*0.72,r0*0.72);c.addChild(t);
    if(a.engaged){const gg=new PIXI.Graphics();disc(gg,r0*0.72,-r0*0.72,r0*0.3,0xd03030,1,{color:0xffffff,width:1});c.addChild(gg);const x=label('⚔',Math.max(9,r0*0.32));x.position.set(r0*0.72,-r0*0.72);c.addChild(x);}
    if(a.omen){const col=a.omen==='good'?0x3fae5a:a.omen==='bad'?0x8e2cc0:a.omen==='mixed'?0xc08a2c:0x7a5aa8,gg=new PIXI.Graphics();disc(gg,-r0*0.72,-r0*0.72,r0*0.3,col,1,{color:0xffffff,width:1});c.addChild(gg);
      const x=label(a.omen==='hidden'?'?':'✦',Math.max(9,r0*0.32));x.position.set(-r0*0.72,-r0*0.72);c.addChild(x);}
    if(a.own){const nm=label(a.name,Math.max(10,r0*0.42),{bold:false});nm.position.set(0,r0*1.35);c.addChild(nm);}
    if(view.onArmy){c.eventMode='static';c.cursor='pointer';c.hitArea=new PIXI.Circle(0,0,r0);c.on('pointerdown',ev=>{if(ev.button!==0)return;ev.stopPropagation?.();view.onArmy(a,ev);});}
    root.addChild(c);});
  // Герои: ромб с портретом.
  for(const h of view.heroes||[]){const p=center(g,h.hex),c=new PIXI.Container(),rh=g.size*0.38;c.zIndex=h.selected?11:10;c.position.set(p.x-g.size*0.55,p.y-g.size*0.55);
    const target=view.targets?.has(h.id);
    c.addChild(emblem(rh,{img:heroImage(h),color:h.wounded?0x666666:h.color,alpha:0.95,ring:h.selected?0xffffff:target?0xff4040:0xe8d27a,ringWidth:h.selected||target?4:3}));
    if(h.wounded){const w=label('✚',Math.max(9,rh*0.6),{fill:0xff6060});c.addChild(w);}
    if(view.onHero){c.eventMode='static';c.cursor='pointer';c.hitArea=new PIXI.Circle(0,0,rh);c.on('pointerdown',ev=>{if(ev.button!==0)return;ev.stopPropagation?.();view.onHero(h,ev);});}
    root.addChild(c);}
  // Орбита: кольцо сектора над столицей региона (цвет владельца, красное — бой, перечёркнутое — помехи склепа), флоты-треугольники, курсы.
  if(view.orbit){const ol=new PIXI.Container();ol.zIndex=12;root.addChild(ol);const gg=new PIXI.Graphics();ol.addChild(gg);
    for(const sct of view.orbit.sectors){const p=center(g,sct.hex),rr=g.size*1.05;
      if(sct.color!=null)disc(gg,p.x,p.y,rr,sct.color,0.08,{color:sct.color,width:Math.max(3,g.size*0.12),alpha:0.9});
      if(sct.contested)disc(gg,p.x,p.y,rr*1.15,0x000000,0,{color:0xff3030,width:3});
      if(sct.jammed){segs(gg,[[{x:p.x-rr,y:p.y-rr},{x:p.x+rr,y:p.y+rr}],[{x:p.x+rr,y:p.y-rr},{x:p.x-rr,y:p.y+rr}]],0xff3050,3,0.8);}}
    for(const f of view.orbit.fleets){if(f.toHex==null)continue;dashed(gg,center(g,f.fromHex),center(g,f.toHex),f.color,Math.max(2,g.size*0.1),0.9,g.size*0.25);
      const e=center(g,f.toHex),t=label('➤',Math.max(10,g.size*0.4),{fill:f.color});t.position.set(e.x,e.y-g.size*1.25);ol.addChild(t);}
    const byHex=new Map();for(const f of view.orbit.fleets)(byHex.get(f.fromHex)||byHex.set(f.fromHex,[]).get(f.fromHex)).push(f);
    for(const [hex,list] of byHex)list.forEach((f,k)=>{const p=center(g,hex),c=new PIXI.Container(),rs=g.size*0.42;c.position.set(p.x+(k-(list.length-1)/2)*rs*2.1,p.y-g.size*1.25);c.zIndex=f.selected?14:13;
      const tri=new PIXI.Graphics();poly(tri,[{x:0,y:-rs},{x:rs*0.9,y:rs*0.7},{x:-rs*0.9,y:rs*0.7}],f.color,0.95,{color:f.selected?0xffffff:f.engaged?0xff3030:0x000000,width:f.selected||f.engaged?3:2});c.addChild(tri);
      const t=label(String(f.ships),Math.max(9,rs*0.75));t.position.set(0,rs*0.15);c.addChild(t);
      if(f.own){const nm=label(f.name,Math.max(9,rs*0.6),{bold:false});nm.position.set(0,-rs*1.5);c.addChild(nm);}
      if(view.onFleet){c.eventMode='static';c.cursor='pointer';c.hitArea=new PIXI.Circle(0,0,rs);c.on('pointerdown',ev=>{if(ev.button!==0)return;ev.stopPropagation?.();view.onFleet(f);});}
      ol.addChild(c);});}
  // Колонны пленных Хаоса: цепь на тёмно-красном круге; своим и ведущему — число жертв.
  for(const cv of view.convoys||[]){const p=center(g,cv.hex),gg=new PIXI.Graphics(),rc=g.size*0.3;gg.zIndex=14;disc(gg,p.x+g.size*0.5,p.y-g.size*0.5,rc,0x3a0a0a,0.92,{color:cv.color??0xb02020,width:2});root.addChild(gg);
    const t=label('⛓',Math.max(10,rc*1.1),{fill:0xff8080});t.zIndex=15;t.position.set(p.x+g.size*0.5,p.y-g.size*0.5);root.addChild(t);
    if(cv.label){const n=label(cv.label,Math.max(9,rc*0.8),{bold:false});n.zIndex=15;n.position.set(p.x+g.size*0.5,p.y-g.size*0.5-rc*1.6);root.addChild(n);}}
  // Артефакт виден всем.
  if(view.artifact>=0){const p=center(g,view.artifact),gg=new PIXI.Graphics();gg.zIndex=15;disc(gg,p.x+g.size*0.5,p.y+g.size*0.5,g.size*0.32,0x2a1a00,0.9,{color:0xffd24a,width:3});root.addChild(gg);
    const t=label('✦',Math.max(12,g.size*0.5),{fill:0xffd24a});t.zIndex=16;t.position.set(p.x+g.size*0.5,p.y+g.size*0.5);root.addChild(t);}
  // Режим выбора гекса: прозрачная подложка ловит щелчки и протяжку (кисть ведущего).
  if(view.onHex){
    const hit=new PIXI.Graphics();hit.zIndex=0;hit.eventMode='static';hit.cursor='crosshair';
    hit.hitArea=new PIXI.Rectangle(0,0,g.width,g.height);root.addChild(hit);let down=false,last=-1;
    const at=ev=>{const p=root.toLocal(ev.global);return hexAt(g,p.x,p.y);};
    hit.on('pointerdown',ev=>{if(ev.button!==0)return;ev.stopPropagation?.();down=true;last=at(ev);if(last>=0)view.onHex(last,{start:true});});
    hit.on('pointermove',ev=>{if(!down||!view.drag)return;const h=at(ev);if(h>=0&&h!==last){last=h;view.onHex(h,{drag:true});}});
    const up=()=>{if(down){down=false;view.onHex(-1,{end:true});}};hit.on('pointerup',up);hit.on('pointerupoutside',up);
  }
}
