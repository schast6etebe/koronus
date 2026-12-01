// Черновая местность по картинке карты. Одна функция для браузера (кнопка ведущего) и для сборки карт вне Foundry.
import {hexCount,center} from './hexgrid.mjs';
import {pixelKind,classifyColor} from './terrain.mjs';

/**
 * grid — сетка карты в координатах сцены; pixels — RGB(A) картинки размера w×h, растянутой на всю сцену.
 * channels — 3 или 4. Возвращает строку местности (по символу на гекс) и сводку долей цветов по гексам.
 */
export function terrainFromPixels(grid,pixels,w,h,channels=4){
  const n=hexCount(grid),sx=w/grid.width,sy=h/grid.height,out=new Array(n),stats=new Array(n);
  const rad=grid.size*0.8,step=Math.max(1,Math.floor(rad*Math.min(sx,sy)/6));
  for(let i=0;i<n;i++){
    const c=center(grid,i),cx=c.x*sx,cy=c.y*sy,rx=rad*sx,ry=rad*sy,count={dark:0,orange:0,red:0,yellow:0,green:0,other:0};let total=0;
    for(let y=Math.max(0,Math.floor(cy-ry));y<=Math.min(h-1,Math.ceil(cy+ry));y+=step)
      for(let x=Math.max(0,Math.floor(cx-rx));x<=Math.min(w-1,Math.ceil(cx+rx));x+=step){
        const dx=(x-cx)/rx,dy=(y-cy)/ry;if(dx*dx+dy*dy>1)continue;
        const o=(y*w+x)*channels;count[pixelKind(pixels[o],pixels[o+1],pixels[o+2])]++;total++;}
    const share=Object.fromEntries(Object.entries(count).map(([k,v])=>[k,total?v/total:0]));
    stats[i]=share;out[i]=classifyColor(share);
  }
  return {terrain:out.join(''),stats};
}
/** Пиксели фоновой картинки сцены в браузере (уменьшенные до maxSide по длинной стороне). */
export async function scenePixels(src,maxSide=1600){
  const img=new Image();img.crossOrigin='anonymous';
  await new Promise((ok,fail)=>{img.onload=ok;img.onerror=()=>fail(new Error('Не удалось загрузить фон сцены для распознавания.'));img.src=src;});
  const k=Math.min(1,maxSide/Math.max(img.naturalWidth,img.naturalHeight)),w=Math.max(1,Math.round(img.naturalWidth*k)),h=Math.max(1,Math.round(img.naturalHeight*k));
  const cv=document.createElement('canvas');cv.width=w;cv.height=h;const ctx=cv.getContext('2d');ctx.drawImage(img,0,0,w,h);
  return {pixels:ctx.getImageData(0,0,w,h).data,w,h};
}
