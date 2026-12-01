// Переход на единый стиль жетонов: спутники, созданные до 0.80, получают новую картинку,
// если у них стоял значок-заглушка Foundry (icons/svg/...). Свои картинки ведущего не трогаем.
import {COMPANIONS,companionInfo} from '../character/companions.mjs';
export function companionArtPatch(actor){
  const key=companionInfo(actor)?.key,img=COMPANIONS[key]?.img;
  if(!img||!String(actor.img||'').startsWith('icons/svg/'))return null;
  return {img,'prototypeToken.texture.src':img};
}
export async function upgradeArt(){
  if(!globalThis.game?.user?.isGM)return 0;let n=0;
  for(const a of game.actors?.contents||[]){const patch=companionArtPatch(a);if(!patch)continue;
    try{await a.update(patch);for(const t of a.getActiveTokens?.(false,true)||[])if(String(t.texture?.src||'').startsWith('icons/svg/'))await t.update({'texture.src':patch.img});n++;}catch{}}
  return n;
}
