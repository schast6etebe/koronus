/** Hexagon geometry independent from Foundry; all distances are in hex cells. */
export function cubeDistance(a,b){
  return Math.max(Math.abs(a.q-b.q),Math.abs(a.r-b.r),Math.abs(a.s-b.s));
}
export function roundCube(c){
  let q=Math.round(c.q),r=Math.round(c.r),s=Math.round(c.s);
  const dq=Math.abs(q-c.q),dr=Math.abs(r-c.r),ds=Math.abs(s-c.s);
  if(dq>dr&&dq>ds) q=-r-s;
  else if(dr>ds)r=-q-s;
  else s=-q-r;
  return {q,r,s};
}
export function partialHexPath(a,b,maxSteps){
  const distance=cubeDistance(a,b);
  if(distance<=0)return {...a};
  const step=Math.max(0,Math.min(distance,Math.floor(maxSteps)));
  if(step===0)return {...a};
  const f=step/distance;
  return roundCube({q:a.q+(b.q-a.q)*f,r:a.r+(b.r-a.r)*f,s:a.s+(b.s-a.s)*f});
}
