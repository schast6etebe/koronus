// Зоны стрельбы на сцене: кольца дальности вокруг токена стрелка (в упор, близко, обычная, далеко, предельная).
// Рисуются, пока открыто окно атаки или пока включена кнопка «Зоны стрельбы»; только у того, кто смотрит.
import {effectiveWeapon} from './upgrades.mjs';
export const RING_STYLE=[['point','В упор',0x8fdc7a],['short','Близко',0xc8e26a],['normal','Обычная',0xe8c860],['long','Далеко',0xe08a4a],['extreme','Предельная',0xc84a3a]];
/** Радиусы полос в метрах (по правилам distanceBand). */
export function bandRadii(w){
  const r=Math.max(1,Number(effectiveWeapon(w)?.range)||0);
  return {point:r/2<3?1:2,short:r/2,normal:2*r,long:3*r,extreme:null};
}
let layer=null;
export function clearRangeRings(){try{layer?.destroy({children:true});}catch{}layer=null;}
/** Нарисовать кольца вокруг токена (TokenDocument или Token). */
export function showRangeRings(token,w){
  clearRangeRings();
  const t=token?.object||token,cv=globalThis.canvas;if(!t||!cv?.ready||!globalThis.PIXI)return false;
  const sc=cv.scene,px=(sc.grid?.size||100)/(sc.grid?.distance||1),c=t.center||{x:t.x+t.w/2,y:t.y+t.h/2},rad=bandRadii(w);
  layer=new PIXI.Container();layer.eventMode='none';
  const g=new PIXI.Graphics();layer.addChild(g);
  const order=[['long',rad.long],['normal',rad.normal],['short',rad.short],['point',rad.point]];
  const color=Object.fromEntries(RING_STYLE.map(([k,,c])=>[k,c]));
  // Предельная дальность — затемнённый фон за кольцом «далеко».
  g.beginFill(color.extreme,0.06).drawCircle(c.x,c.y,rad.long*px*1.6).endFill();
  for(const [k,m] of order){g.lineStyle(3,color[k],0.9).beginFill(color[k],0.07).drawCircle(c.x,c.y,m*px).endFill();}
  const label=(text,m,col)=>{const s=new PIXI.Text(text,{fontFamily:'Signika',fontSize:Math.max(14,px*0.35),fill:col,stroke:0x000000,strokeThickness:4});s.anchor.set(0.5,1);s.position.set(c.x,c.y-m*px-4);layer.addChild(s);};
  for(const [k,m] of order){const st=RING_STYLE.find(x=>x[0]===k);label(`${st[1]} · до ${Math.round(m*10)/10} м`,m,st[2]);}
  (cv.interface||cv.controls||cv.stage).addChild(layer);
  return true;
}
