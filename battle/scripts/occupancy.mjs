/** Pure tactical occupancy and line movement helpers.
 * Foundry's wall collision is separate; this prevents squads standing in the same cell.
 */
export const sameCube=(a,b)=>Boolean(a&&b&&a.q===b.q&&a.r===b.r&&a.s===b.s);
export const cubeDist=(a,b)=>Math.max(Math.abs(a.q-b.q),Math.abs(a.r-b.r),Math.abs(a.s-b.s));
export function cubeRound(p){
  let q=Math.round(p.q),r=Math.round(p.r),s=Math.round(p.s);
  const dq=Math.abs(q-p.q),dr=Math.abs(r-p.r),ds=Math.abs(s-p.s);
  if(dq>dr&&dq>ds)q=-r-s;else if(dr>ds)r=-q-s;else s=-q-r;
  return {q,r,s};
}
export function hexLine(from,to){
  const length=cubeDist(from,to);
  if(!length)return [from];
  const result=[];
  for(let i=0;i<=length;i++){
    const t=i/length;
    const p=cubeRound({q:from.q+(to.q-from.q)*t,r:from.r+(to.r-from.r)*t,s:from.s+(to.s-from.s)*t});
    if(!sameCube(result.at(-1),p))result.push(p);
  }
  return result;
}
export function constrainedHexDestination(from,to,maximum,isBlocked){
  const path=hexLine(from,to),steps=Math.min(Math.max(0,Math.floor(maximum)),path.length-1);
  let last=from,moved=0,obstructed=false;
  for(let i=1;i<=steps;i++){
    if(isBlocked(path[i])){obstructed=true;break;}
    last=path[i];moved++;
  }
  if(!obstructed&&steps<path.length-1)obstructed=true;
  return {cell:last,moved,obstructed};
}
/** Rectangles for square grids / oversized pieces (in scene pixels). */
export function rectanglesOverlap(a,b,tolerance=0){
  const pad=Math.max(0,Number(tolerance)||0);
  return a.x+pad<b.x+b.w-pad && a.x+a.w-pad>b.x+pad && a.y+pad<b.y+b.h-pad && a.y+a.h-pad>b.y+pad;
}
