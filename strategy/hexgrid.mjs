// Стратегическая карта: геометрия гексов. Чистые функции, без Foundry.
// Гексы «остриём вверх», смещение нечётных строк вправо (odd-r). Номер гекса = row*cols+col.
const SQ3=Math.sqrt(3);

/** Сетка, вписанная в прямоугольник width×height: cols столбцов, строки — сколько поместится. */
export function fitGrid(width,height,cols){
  cols=Math.max(4,Math.round(Number(cols)||40));
  const w=width/(cols+0.5),size=w/SQ3;
  const rows=Math.max(2,Math.floor((height-2*size)/(1.5*size))+1);
  return {cols,rows,size,width,height};
}
export const hexCount=g=>g.cols*g.rows;
export const toIndex=(g,col,row)=>(col<0||row<0||col>=g.cols||row>=g.rows)?-1:row*g.cols+col;
export const colRow=(g,i)=>({col:i%g.cols,row:Math.floor(i/g.cols)});
/** Центр гекса в пикселях сцены. */
export function center(g,i){
  const {col,row}=colRow(g,i),w=g.size*SQ3;
  return {x:w*(col+0.5*(row&1))+w/2,y:g.size*1.5*row+g.size};
}
/** Вершины гекса: угол i·60°−30°. */
export function corners(g,i){
  const c=center(g,i);
  return Array.from({length:6},(_,k)=>{const a=Math.PI/180*(60*k-30);return {x:c.x+g.size*Math.cos(a),y:c.y+g.size*Math.sin(a)};});
}
// Соседи по направлениям: В, СВ, СЗ, З, ЮЗ, ЮВ. Пары вершин общей стороны — EDGE_CORNERS.
const NB_EVEN=[[1,0],[0,-1],[-1,-1],[-1,0],[-1,1],[0,1]];
const NB_ODD=[[1,0],[1,-1],[0,-1],[-1,0],[0,1],[1,1]];
export const EDGE_CORNERS=[[0,1],[5,0],[4,5],[3,4],[2,3],[1,2]];
/** Соседи по 6 направлениям; -1 за краем карты. */
export function neighborsDir(g,i){
  const {col,row}=colRow(g,i),nb=row&1?NB_ODD:NB_EVEN;
  return nb.map(([dc,dr])=>toIndex(g,col+dc,row+dr));
}
export const neighbors=(g,i)=>neighborsDir(g,i).filter(n=>n>=0);
export function toCube(g,i){const {col,row}=colRow(g,i);const q=col-(row-(row&1))/2;return {q,r:row,s:-q-row};}
export function distance(g,a,b){const A=toCube(g,a),B=toCube(g,b);return Math.max(Math.abs(A.q-B.q),Math.abs(A.r-B.r),Math.abs(A.s-B.s));}
/** Гекс под точкой сцены или -1. */
export function hexAt(g,x,y){
  const w=g.size*SQ3,px=x-w/2,py=y-g.size;
  const q=(SQ3/3*px-py/3)/g.size,r=(2/3*py)/g.size;
  let rq=Math.round(q),rr=Math.round(r),rs=Math.round(-q-r);
  const dq=Math.abs(rq-q),dr=Math.abs(rr-r),ds=Math.abs(rs+q+r);
  if(dq>dr&&dq>ds)rq=-rr-rs;else if(dr>ds)rr=-rq-rs;
  const col=rq+(rr-(rr&1))/2;
  return toIndex(g,col,rr);
}
/** Все гексы в радиусе radius от i. */
export function within(g,i,radius){
  const out=[i],seen=new Set([i]);let front=[i];
  for(let k=0;k<radius;k++){const next=[];for(const h of front)for(const n of neighbors(g,h))if(!seen.has(n)){seen.add(n);next.push(n);out.push(n);}front=next;}
  return out;
}
/** Ключ стороны между соседями (для рек). */
export const edgeKey=(a,b)=>a<b?`${a}-${b}`:`${b}-${a}`;
