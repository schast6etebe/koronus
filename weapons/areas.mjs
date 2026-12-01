/** Geometry in scene pixels. Radius/cone use the same token centres as Foundry templates. */
import {inArea} from './rules.mjs';
function crosses(a,b,c,d){
 const cross=(p,q,r)=>(q.x-p.x)*(r.y-p.y)-(q.y-p.y)*(r.x-p.x);
 return cross(a,b,c)*cross(a,b,d)<0&&cross(c,d,a)*cross(c,d,b)<0;
}
export function escapePoint(point,area,budget,walls=[]){
 const {origin,aim,radius,cone}=area,dx=point.x-origin.x,dy=point.y-origin.y,length=Math.hypot(dx,dy),epsilon=.1;
 let candidates=[];
 if(!cone){const angle=length?Math.atan2(dy,dx):Math.atan2(origin.y-aim.y,origin.x-aim.x);candidates=[{x:origin.x+Math.cos(angle)*(radius+epsilon),y:origin.y+Math.sin(angle)*(radius+epsilon)}];}
 else{
  const angle=Math.atan2(aim.y-origin.y,aim.x-origin.x);
  for(const sign of [-1,1]){
   const a=angle+sign*(area.angle||30)*Math.PI/360,ux=Math.cos(a),uy=Math.sin(a),projection=Math.max(0,Math.min(radius,dx*ux+dy*uy));
   candidates.push({x:origin.x+projection*ux-sign*uy*epsilon,y:origin.y+projection*uy+sign*ux*epsilon});
  }
  candidates.push({x:origin.x-Math.cos(angle)*epsilon,y:origin.y-Math.sin(angle)*epsilon});
  candidates.push({x:origin.x+dx/(length||1)*(radius+epsilon),y:origin.y+dy/(length||1)*(radius+epsilon)});
 }
 return candidates.filter(p=>Math.hypot(p.x-point.x,p.y-point.y)<=budget+epsilon&&!inArea(p,origin,aim,radius,cone,area.angle||30)&&!walls.some(w=>w.move>0&&w.ds!==1&&crosses(point,p,{x:w.c[0],y:w.c[1]},{x:w.c[2],y:w.c[3]}))).sort((a,b)=>Math.hypot(a.x-point.x,a.y-point.y)-Math.hypot(b.x-point.x,b.y-point.y))[0]||null;
}
