import {gameplayMode} from "../play/mode.mjs";
/** Dependency-free Pixi signatures; no asset pack or third-party module required. */
import {PROPERTY_BY_ID} from './registry.mjs';
const seen=new Set();let active=0;
const palette={'shot':0xffd27a,'shotMiss':0x9aa4b0,'swing':0xe6eeff,'swingMiss':0x9aa4b0,'psy:cast':0xb677ff,'psy:damage':0xa45dff,'psy:aura':0x7be9ff,'psy:stun':0xd789ff,'gear:fieldBlock':0x55baff,'gear:fieldPass':0x99d0ff,'gear:cyber':0x69d9db,'gear:mech':0xe0b463,'gear:hellEye':0xff5544,'gear:visor':0xff7755,'gear:scanner':0x55eacb,'gear:lowOxygen':0xff4433,'gear:environment':0x66cdaa,'gear:gravity':0x77caff,'gear:injection':0xe285ff,'gear:medical':0x55ff99,'gear:technical':0xffcc77,blast:0xe8b95c,flexible:0x80dfff,unwieldy:0xff692d,smoking:0xa1aeaf,reliable:0x86e8ab,recharge:0x5ca7f0,unreliable:0xf44e3f,unstable:0xca79fc,unbalanced:0xc4a078,inaccurate:0xb1a589,defensive:0x7eaaff,flame:0xff681e,snare:0xcac1ff,toxic:0x81cd3d,overheat:0xff3c22,customised:0xf7ce75,primitive:0xaba38b,scatter:0xffe3a8,tearing:0xec4456,balanced:0xf5de8b,power:0x69cbff,twinLinked:0xffc76e,accurate:0xff5959,storm:0xf9b92f,shocking:0x85a8ff};
const line=(g,points)=>{g.moveTo(...points[0]);for(const point of points.slice(1))g.lineTo(...point);};
function signature(g,id,x,y,r,t,source,intensity){
 const circle=(dx,dy,size)=>g.drawCircle(x+dx,y+dy,size),a=source?.center||{x:x-r*2,y};
 const fan=(count,spread)=>{for(let i=0;i<count;i++)line(g,[[a.x,a.y],[x+(i-(count-1)/2)*spread,y+(i-(count-1)/2)*spread*.4]]);};
 const arc=(cx,cy,rad,start,end)=>line(g,Array.from({length:17},(_,i)=>[cx+Math.cos(start+(end-start)*i/16)*rad,cy+Math.sin(start+(end-start)*i/16)*rad]));
 switch(id){
  // Базовые выстрел и удар: есть у любого оружия, даже без свойств. Промах уходит мимо цели.
  case 'shot':case 'shotMiss':{const n=Math.max(1,Math.min(6,intensity||1)),miss=id==='shotMiss';
   for(let i=0;i<n;i++){const k=(i+1)/(n+1),head=Math.min(1,t*1.6+k*.3),off=miss?r*1.4*(i%2?1:-1):(i-(n-1)/2)*r*.12,tx=x+off,ty=y+(miss?-r*.6:0),hx=a.x+(tx-a.x)*head,hy=a.y+(ty-a.y)*head,tail=Math.max(0,head-.25);
    line(g,[[a.x+(tx-a.x)*tail,a.y+(ty-a.y)*tail],[hx,hy]]);}
   circle(a.x-x,a.y-y,r*.25*(1-t));if(!miss&&t>.5)circle(0,0,r*.35*(t-.5)*2);break;}
  case 'swing':case 'swingMiss':arc(x,y,r*.8,-Math.PI*.8+t*Math.PI*.4,-Math.PI*.1+t*Math.PI*.6);if(id==='swing'&&t>.4){line(g,[[x-r*.4,y-r*.4],[x+r*.4,y+r*.4]]);}break;
  case 'gear:fieldBlock':{const dx=source.center.x-x,dy=source.center.y-y,len=Math.hypot(dx,dy)||1;line(g,[[source.center.x,source.center.y],[x+dx/len*r,y+dy/len*r]]);circle(dx/len*r,dy/len*r,r*.15);}circle(0,0,r);circle(0,0,r*.9);line(g,[[x-r*.5,y-r*.5],[x+r*.5,y+r*.5],[x-r*.5,y+r*.5],[x+r*.5,y-r*.5]]);break;
  case 'gear:fieldPass':circle(0,0,r);line(g,[[x-r,y],[x+r,y]]);break;
  case 'psy:aura':case 'psy:cast':case 'gear:cyber':circle(0,0,r*.5);circle(0,0,r);break;
  case 'gear:mech':line(g,[[x-r,y+r],[x-r*.5,y-r],[x+r*.5,y-r],[x+r,y]]);break;
  case 'psy:damage':case 'gear:hellEye':line(g,[[source.center.x,source.center.y],[x,y]]);circle(0,0,r*.3);break;
  case 'gear:visor':line(g,[[x-r,y-r*.5],[x+r,y-r*.5],[x+r,y+r*.5],[x-r,y+r*.5],[x-r,y-r*.5]]);line(g,[[x-r,y-r*.5+t*r],[x+r,y-r*.5+t*r]]);break;
  case 'gear:scanner':for(let i=0;i<3;i++)circle(0,0,r*(.4+i*.3));line(g,[[x,y],[x+Math.cos(t*6)*r,y+Math.sin(t*6)*r]]);break;
  case 'gear:lowOxygen':circle(0,0,r);line(g,[[x,y-r*.5],[x,y+r*.2]]);circle(0,r*.5,r*.05);break;
  case 'gear:environment':circle(0,0,r);arc(x,y,r*.7,0,t*Math.PI*2);break;
  case 'gear:gravity':arc(x,y,r,0,Math.PI*2);line(g,[[x,y-r],[x,y+r],[x-r*.3,y+r*.6],[x,y+r],[x+r*.3,y+r*.6]]);break;
  case 'gear:injection':line(g,[[x-r,y-r],[x+r,y+r]]);circle(0,0,r*.3);circle(0,0,r*.6);break;
  case 'gear:medical':line(g,[[x-r,y],[x-r*.4,y],[x-r*.2,y-r*.5],[x+r*.1,y+r*.5],[x+r*.3,y],[x+r,y]]);break;
  case 'gear:technical':for(let i=0;i<3;i++)line(g,[[x-r,y+(i-1)*r*.4],[x+r*(.4+i*.2),y+(i-1)*r*.4]]);break;
  case 'blast':circle(0,0,r);circle(0,0,r*.62);for(let i=0;i<8;i++){const a=i*Math.PI/4;line(g,[[x+Math.cos(a)*r*.8,y+Math.sin(a)*r*.8],[x+Math.cos(a)*r*1.3,y+Math.sin(a)*r*1.3]]);}break;
  case 'smoking':for(let i=0;i<7;i++)circle(Math.sin(i*2)*r*.6,Math.cos(i*2)*r*.5-t*r*.2,r*(.25+i*.025));break;
  case 'unstable':for(let i=0;i<3;i++)circle(Math.sin(t*30+i)*r*.2,Math.cos(t*23+i)*r*.2,r*(.4+i*.2)*(intensity===1?.6:intensity===10?1.4:1));break;
  case 'scatter':fan(7,r*.22);break;
  case 'twinLinked':fan(2,r*.3);circle(-r*.2,0,r*.12);circle(r*.2,0,r*.12);break;
  case 'storm':fan(6,r*.12);for(let i=0;i<6;i++)circle((i-3)*r*.12,0,r*.07);break;
  case 'accurate':line(g,[[a.x,a.y],[x,y]]);circle(0,0,r*.55);line(g,[[x-r,y],[x+r,y]]);line(g,[[x,y-r],[x,y+r]]);break;
  case 'inaccurate':for(let i=0;i<3;i++){const d=Math.sin(t*15+i)*r*.5;line(g,[[a.x,a.y],[x+d,y+r*.7*(i-1)]]);circle(d,r*.7*(i-1),r*.15);}break;
  case 'flexible':line(g,Array.from({length:25},(_,i)=>[a.x+(x-a.x)*i/24,a.y+(y-a.y)*i/24+Math.sin(i*.7-t*15)*r*.25]));break;
  case 'unwieldy':arc(x,y,r,Math.PI*(1-t),Math.PI*(2-t));line(g,[[x-r,y-r],[x+r*.5,y+r*.5]]);break;
  case 'balanced':line(g,[[x-r,y+r],[x+r,y-r]]);line(g,[[x-r,y-r],[x+r,y+r]]);circle(0,0,r*.22);break;
  case 'unbalanced':line(g,[[x-r,y+r*.6],[x+r*.3,y-r]]);arc(x,y,r*.7,0,Math.PI*.7);break;
  case 'defensive':line(g,[[x-r*.7,y-r],[x+r*.7,y-r],[x+r*.6,y+r*.2],[x,y+r],[x-r*.6,y+r*.2],[x-r*.7,y-r]]);break;
  case 'power':line(g,[[x-r,y+r],[x+r,y-r]]);circle(0,0,r*.7);circle(0,0,r*.85);break;
  case 'tearing':for(let i=-1;i<=1;i++)line(g,[[x-r+i*r*.25,y-r],[x+r*.4+i*r*.25,y+r*.5]]);break;
  case 'primitive':arc(x,y,r*.6,Math.PI*.5,Math.PI*1.5);line(g,[[x-r*(1-t),y-r*.6],[x-r*.1,y],[x-r*(1-t),y+r*.6]]);break;
  case 'flame':fan(5,r*.16);for(let i=0;i<5;i++)circle((i-2)*r*.24,-Math.sin(t*10+i)*r*.25,r*.2);break;
  case 'snare':case 'restrained':for(let i=-2;i<=2;i++){line(g,[[x-r,y+i*r*.3],[x+r,y+i*r*.3]]);line(g,[[x+i*r*.3,y-r],[x+i*r*.3,y+r]]);}circle(0,0,r);break;
  case 'toxic':circle(0,0,r*.75);for(let i=0;i<5;i++)circle(Math.sin(i*3)*r*.55,-t*r+Math.cos(i*3)*r*.5,r*.1);break;
  case 'shocking':for(let k=0;k<3;k++)line(g,Array.from({length:9},(_,i)=>[x-r+i*r/4,y+Math.sin(i*7+k+t*25)*r*.4+(k-1)*r*.35]));break;
  case 'reliable':circle(0,0,r*.75);line(g,[[x-r*.5,y],[x-r*.1,y+r*.4],[x+r*.5,y-r*.5]]);break;
  case 'recharge':arc(x,y,r,-Math.PI/2,-Math.PI/2+t*Math.PI*2);circle(0,0,r*.2*(1+t));break;
  case 'customised':arc(x,y,r,0,t*Math.PI*2);line(g,[[x+r,y-r*.4],[x+r,y],[x+r*.6,y]]);circle(0,0,r*.3);break;
  case 'unreliable':case 'jam':line(g,[[x-r,y-r],[x+r,y+r]]);line(g,[[x-r,y+r],[x+r,y-r]]);circle(0,0,r*.3);break;
  case 'overheat':for(let k=-1;k<=1;k++)line(g,Array.from({length:10},(_,i)=>[x+k*r*.5+Math.sin(i+t*15)*r*.12,y+r/2-i*r*.2]));circle(0,0,r*.4);break;
  case 'burning':for(let k=-1;k<=1;k++)line(g,[[x+k*r*.4-r*.2,y+r*.5],[x+k*r*.4+Math.sin(t*15+k)*r*.2,y-r],[x+k*r*.4+r*.2,y+r*.5]]);break;
  case 'psy:stun':case 'stunned':for(let i=0;i<3;i++)circle(Math.cos(t*8+i*2)*r,Math.sin(t*8+i*2)*r*.3-r*.6,r*.1);break;
  case 'destroyed':line(g,[[x-r,y+r],[x-r*.15,y+r*.15]]);line(g,[[x+r*.2+t*r*.5,y-r*.2],[x+r+t*r*.5,y-r]]);break;
  default:arc(x,y,r,0,t*Math.PI*2);circle(0,0,r*.4);
 }
}
export function showEffect(packet){
 if(gameplayMode()==='narrative'||packet.mode==='narrative')return;
 if(!game.settings.get('koronus',packet.property?.startsWith('gear:')?'equipmentAnimations':'weaponAnimations')||!globalThis.canvas?.ready||packet.scene!==canvas.scene?.id||seen.has(packet.id)||active>=64)return;
 if(!PROPERTY_BY_ID[packet.property]&&!(packet.property in palette)&&!['reload','destroyed','jam','burning','stunned','restrained'].includes(packet.property))return;
 seen.add(packet.id);if(seen.size>500)seen.delete(seen.values().next().value);
 const target=canvas.tokens.get(packet.target)||(packet.point&&Number.isFinite(packet.point.x)&&Number.isFinite(packet.point.y)?{center:packet.point}:null),source=canvas.tokens.get(packet.source)||target;if(!target)return;
 let reduced=false;try{reduced=Boolean(game.settings.get('koronus','reducedEffects'));}catch{}
 const color=palette[packet.property]||0xffcc66,g=new PIXI.Graphics(),start=performance.now(),duration=reduced?350:650;
 g.eventMode='none';canvas.interface.addChild(g);active++;
 const finish=()=>{g.destroy();active--;};
 const draw=()=>{
  try{
   const t=Math.min(1,(performance.now()-start)/duration),r=canvas.grid.size*(.22+t*.65);
   g.clear();g.alpha=1-t;g.lineStyle(3,color,1);
   if(reduced)g.drawCircle(target.center.x,target.center.y,r*.6);else signature(g,packet.property,target.center.x,target.center.y,r,t,source,packet.intensity);
   if(t<1)requestAnimationFrame(draw);else finish();
  }catch{finish();}
 };requestAnimationFrame(draw);
}
export function animate(property,source,target,event,details={}){
 if(gameplayMode()==='narrative')return;
 try{const packet={type:'weaponFX',id:`${event}:${property}:${target?.id}`,property,scene:target?.parent?.id,source:source?.id,target:target?.id,point:target?._weaponPoint,intensity:details.intensity};showEffect(packet);game.socket.emit('system.koronus',packet);}catch(error){console.warn('Коронус | визуальный эффект недоступен',error);}
}
export function registerEffects(){game.socket.on('system.koronus',p=>{if(p?.type==='weaponFX')try{showEffect(p);}catch{ /* Rendering cannot affect damage. */ }});}
