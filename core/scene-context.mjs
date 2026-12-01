// Сцена, с которой работает движок боя. Обычно это сцена, на которую смотрит пользователь (canvas.scene).
// Ведущий исполняет приказы игроков из ЛЮБОЙ сцены, даже не глядя на неё: на время приказа движок
// переключается на сцену приказа. Приказы выполняются строго по очереди (одна общая очередь), поэтому
// контекст не путается между параллельными битвами.
let current=null;
let queue=Promise.resolve();

/** Сцена движка: сцена текущего приказа или та, на которую смотрит пользователь. */
export const S=()=>current||globalThis.canvas?.scene||null;
/** Смотрит ли пользователь на сцену движка (можно рисовать эффекты, есть токены-объекты). */
export const viewing=()=>!current||current.id===globalThis.canvas?.scene?.id;
/** Сетка сцены движка: у просматриваемой — сетка холста, у фоновой — сетка документа сцены. */
export const sceneGrid=()=>viewing()?(globalThis.canvas?.grid||S()?.grid||null):(S()?.grid||null);
/** Размеры сцены движка (sceneRect и т. п.). */
export const sceneDims=()=>viewing()?(globalThis.canvas?.dimensions||S()?.dimensions||null):(S()?.dimensions||null);

/** Выполнить fn в контексте сцены scene; вызовы встают в общую очередь и не перекрываются. */
export function inScene(scene,fn){
  const run=async()=>{const prev=current;current=scene||null;try{return await fn();}finally{current=prev;}};
  const p=queue.then(run,run);
  queue=p.then(()=>{},()=>{});
  return p;
}
/** Синхронный вариант (для хуков): контекст держится только на время синхронного кода. */
export function inSceneSync(scene,fn){const prev=current;current=scene||null;try{return fn();}finally{current=prev;}}
/** Бой сцены (у каждой сцены свой Combat). */
export const sceneCombat=(scene=S())=>{
  const list=globalThis.game?.combats?.contents||Array.from(globalThis.game?.combats||[]);
  const found=list.find(c=>(c.scene?.id??c.sceneId)===scene?.id);if(found)return found;
  // Бой без привязки к сцене (или единственный бой клиента) — как раньше.
  const gc=globalThis.game?.combat;const sid=gc?.scene?.id??gc?.sceneId;
  return gc&&(!sid||sid===scene?.id)?gc:null;
};
/** Только для тестов. */
export function _resetSceneContext(){current=null;queue=Promise.resolve();}
