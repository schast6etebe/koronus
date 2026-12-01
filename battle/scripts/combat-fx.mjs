import {drawShot} from './visual-effects.mjs';
export function fireStyle(name){
 const w=String(name||'').toLowerCase();
 if(/мельт|лаз|плазм/.test(w))return {color:0xff5442,count:2,width:4,tail:.36};
 if(/огнемёт|инферно/.test(w))return {color:0xff8a24,count:6,width:11,tail:.12};
 if(/пушк|орудие|бомб|ракет|заряд|земли/.test(w))return {color:0xffb254,count:1,width:9,tail:.09};
 return {color:0xffe28b,count:4,width:4,tail:.14};
}
export function sparks(g,point,progress,size,color,count){
 const fade=1-progress;
 for(let i=0;i<count;i++){
  const a=2*Math.PI*i/count+.4,dx=size*Math.cos(a),dy=size*Math.sin(a);
  drawShot(g,{x:point.x+dx*progress*.55,y:point.y+dy*progress*.55},
    {x:point.x+dx*progress,y:point.y+dy*progress},{color,width:2+3*fade,alpha:fade,radius:fade});
 }
}
const trails=new Map();
export function clearTrails(){for(const stop of [...trails.values()])stop();}
export function moveTrail(doc,unit,reduced){
 const token=doc.object,ticker=canvas.app?.ticker,host=canvas.interface;
 if(!token?.isVisible||!ticker?.add||!host||typeof PIXI==='undefined'||reduced)return;
 trails.get(doc.id)?.();
 const g=new PIXI.Graphics();g.eventMode='none';host.addChild(g);
 const size=canvas.grid.size,heavy=/Tank|Vehicle|artillery/.test(unit.kind);
 const air=['rt-bomber','rt-fighter','rt-lander'].includes(unit.templateId);
 let last=null,still=0,age=0,particles=[];
 function stop(){ticker.remove(tick);g.destroy();trails.delete(doc.id);}
 function tick(){
  if(!canvas.ready||token.destroyed||!token.isVisible||g.destroyed){stop();return;}
  const dt=Math.min(80,ticker.deltaMS||16);
  age+=dt;still+=dt;
  const c={x:token.position.x+token.w/2,y:token.position.y+token.h/2};
  if(last&&Math.hypot(c.x-last.x,c.y-last.y)>size*.08){
   const angle=Math.atan2(c.y-last.y,c.x-last.x);
   for(const side of (heavy?[-1,1]:[particles.length%2?1:-1])){
    const offset=size*(heavy ? .19 : .09)*side;
    particles.push({x:last.x-Math.sin(angle)*offset,y:last.y+Math.cos(angle)*offset,angle,life:1});
   }
   still=0;last=c;
  }
  last??=c;g.clear();
  particles=particles.filter(p=>(p.life-=dt/450)>0);
  for(const p of particles){
   const length=size*(air ? .22 : heavy ? .13 : .06);
   drawShot(g,p,{x:p.x-Math.cos(p.angle)*length,y:p.y-Math.sin(p.angle)*length},
    {color:air?0x90dafa:heavy?0xa8936e:0xb9b397,alpha:p.life*.55,width:heavy?4:2,radius:0});
  }
  if(still>800||age>30000)stop();
 }
 trails.set(doc.id,stop);ticker.add(tick);
}

