// Сборка строки импорта стратегической карты по картинке и описанию (spec).
// node tools/build-strategy-map.mjs spec.json pixels.rgb > map.json
// pixels.rgb — сырые RGB-пиксели картинки (width×height×3), например из PIL: Image.tobytes().
// spec: {name, image, sceneWidth, sceneHeight, cols, source:{w,h}, mask:[фигуры], features:[{terrain, ...фигура}], regions:[{name,x,y,notes}]}
// Фигуры задаются в пикселях исходной картинки: rect {x0,y0,x1,y1}, ellipse {cx,cy,rx,ry}, ring {cx,cy,rx,ry,irx,iry}, poly {points:[[x,y],...]}, line {points, width}.
import {readFileSync} from 'node:fs';
import {fitGrid,hexCount,center,hexAt} from '../strategy/hexgrid.mjs';
import {terrainFromPixels} from '../strategy/imagemap.mjs';
import {blankMap,growRegions,exportMap,regionIndex} from '../strategy/map.mjs';

const [specPath,rgbPath]=process.argv.slice(2);
const spec=JSON.parse(readFileSync(specPath,'utf8')),pixels=readFileSync(rgbPath);
const {w,h}=spec.source;
const grid=fitGrid(spec.sceneWidth,spec.sceneHeight,spec.cols),n=hexCount(grid);
const sx=w/spec.sceneWidth,sy=h/spec.sceneHeight;
const img=i=>{const c=center(grid,i);return {x:c.x*sx,y:c.y*sy};};

function inside(s,p){
  if(s.shape==='rect')return p.x>=s.x0&&p.x<=s.x1&&p.y>=s.y0&&p.y<=s.y1;
  if(s.shape==='ellipse'){const dx=(p.x-s.cx)/s.rx,dy=(p.y-s.cy)/s.ry;return dx*dx+dy*dy<=1;}
  if(s.shape==='ring'){const dx=(p.x-s.cx)/s.rx,dy=(p.y-s.cy)/s.ry,ix=(p.x-s.cx)/s.irx,iy=(p.y-s.cy)/s.iry;return dx*dx+dy*dy<=1&&ix*ix+iy*iy>1;}
  if(s.shape==='poly'){let c=false;const pts=s.points;for(let i=0,j=pts.length-1;i<pts.length;j=i++){const [xi,yi]=pts[i],[xj,yj]=pts[j];
    if((yi>p.y)!==(yj>p.y)&&p.x<(xj-xi)*(p.y-yi)/(yj-yi)+xi)c=!c;}return c;}
  if(s.shape==='line'){const pts=s.points;for(let k=1;k<pts.length;k++){const [x1,y1]=pts[k-1],[x2,y2]=pts[k],L=(x2-x1)**2+(y2-y1)**2;
    const t=Math.max(0,Math.min(1,((p.x-x1)*(x2-x1)+(p.y-y1)*(y2-y1))/(L||1))),qx=x1+t*(x2-x1),qy=y1+t*(y2-y1);if(Math.hypot(p.x-qx,p.y-qy)<=s.width/2)return true;}return false;}
  return false;
}
const t=[...terrainFromPixels(grid,pixels,w,h,3).terrain];
if(spec.classify===false)t.fill('p');
for(const f of spec.features||[])for(let i=0;i<n;i++)if(inside(f,img(i))&&(!f.only||f.only.includes(t[i])))t[i]=f.terrain;
for(const m of spec.mask||[])for(let i=0;i<n;i++)if(inside(m,img(i)))t[i]='x';
let map=blankMap({name:spec.name,width:spec.sceneWidth,height:spec.sceneHeight,cols:spec.cols,terrain:t.join('')});
const seeds=spec.regions.map(r=>hexAt(grid,r.x/sx,r.y/sy));
map=growRegions(map,seeds,spec.regions.map(r=>r.name));
// Столица в заданной точке (например, на перевале), если эта точка входит в регион.
const owners=regionIndex(map);
spec.regions.forEach((r,k)=>{if(!r.capitalAt)return;const hx=hexAt(grid,r.capitalAt[0]/sx,r.capitalAt[1]/sy);if(hx>=0&&owners[hx]===k)map.regions[k].capital=hx;else console.error(`Столица «${r.name}» вне своего региона`);});
map.regions=map.regions.map((r,k)=>({...r,notes:spec.regions[k].notes||'',resource:spec.regions[k].resource||'',building:spec.regions[k].building||''}));
process.stdout.write(exportMap(map,{image:spec.image}));
