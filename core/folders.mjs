// Папки для всего, что создаёт система: удобство ведущего. Всё лежит под корнем «Коронус».
//  Актёры: Коронус / Фракции / <фракция> / Герои | Отряды;  Коронус / Наземные бои / <бой>;  Коронус / Космические бои / <бой>;  Коронус / Спутники
//  Сцены: Коронус / Стратегические карты;  Коронус / Бои.   Журналы: Коронус / Фракции.
export const ROOT='Коронус';
export const PATHS={
  factionHeroes:name=>[ROOT,'Фракции',name||'Без фракции','Герои'],
  factionUnits:name=>[ROOT,'Фракции',name||'Без фракции','Отряды'],
  groundBattle:name=>[ROOT,'Наземные бои',name||'Бой'],
  spaceBattle:name=>[ROOT,'Космические бои',name||'Бой'],
  companions:()=>[ROOT,'Спутники'],
  mapScenes:()=>[ROOT,'Стратегические карты'],
  battleScenes:()=>[ROOT,'Бои'],
  factionJournals:()=>[ROOT,'Фракции'],
};
const COLORS={'Фракции':'#7a5c1e','Наземные бои':'#5b2a2a','Космические бои':'#1f3a5b','Спутники':'#3d4f2a','Стратегические карты':'#4a3a5b','Бои':'#5b2a2a'};
const parentId=f=>f?.folder?.id??f?.folder??null;

/** Найти или создать вложенную папку. Только ведущий создаёт; у игрока — найденная или null. */
export async function ensureFolder(type,path){
  const g=globalThis.game,F=globalThis.Folder;if(!g?.folders||!path?.length)return null;
  let parent=null;
  for(const raw of path){const name=String(raw).slice(0,120);
    let f=g.folders.find(x=>x.type===type&&x.name===name&&parentId(x)===(parent?.id??null));
    if(!f){if(!g.user?.isGM||!F?.create)return parent;f=await F.create({name,type,folder:parent?.id??null,sorting:'a',...(COLORS[name]?{color:COLORS[name]}:{})});}
    parent=f;}
  return parent;
}
export const folderId=async(type,path)=>(await ensureFolder(type,path))?.id??null;
/** Удалить пустую папку боя (и не трогать корневые). */
export async function removeIfEmpty(type,path){
  const g=globalThis.game;if(!g?.user?.isGM||!g.folders||path.length<3)return;
  let parent=null,f=null;
  for(const name of path){f=g.folders.find(x=>x.type===type&&x.name===name&&parentId(x)===(parent?.id??null));if(!f)return;parent=f;}
  const coll=type==='Actor'?g.actors:type==='Scene'?g.scenes:g.journal;
  const busy=(coll?.contents||coll||[]).some(d=>(d.folder?.id??d.folder)===f.id)||g.folders.some(x=>parentId(x)===f.id);
  if(!busy)await f.delete();
}
/** Название фракции по журналу. */
const jName=jid=>globalThis.game?.journal?.get?.(jid)?.name||'';

/** Куда класть актёра по его флагам (для раскладки уже созданных). null — оставить. */
export function pathForActor(a){
  const k=a?.flags?.koronus||{};
  if(k.relationHero)return PATHS.factionHeroes(jName(k.relationHero.jid));
  if(k.companion||k.companionOf)return PATHS.companions();
  return null;
}
/** Разложить по папкам всё, что уже создано системой. Возвращает число перенесённых. */
export async function sortExisting(){
  const g=globalThis.game;if(!g?.user?.isGM)return 0;let n=0;
  // Герои фракций: листы, отмеченные как герои (НПС) фракции, и экипаж-НПС.
  const heroOf=new Map();
  for(const j of g.journal?.contents||[]){const d=j.getFlag?.('koronus','data');if(!d||j.getFlag?.('koronus','kind')!=='dynasty')continue;
    for(const id of [...(d.crewActorIds||[]),...Object.keys(d.heroes||{}),...(d.heroNpcs||[])])if(id)heroOf.set(id,j.id);
    const jf=await folderId('JournalEntry',PATHS.factionJournals());if(jf&&(j.folder?.id??j.folder)!==jf){await j.update({folder:jf});n++;}}
  // Актёры на сценах боёв — в папку этого боя.
  const inBattle=new Map();
  for(const s of g.scenes?.contents||[]){const k=s.flags?.koronus||{};const space=!!k.spaceBattle,ground=!!(k.battleSetup||k.strategyLink||k.battleRoster);if(!space&&!ground)continue;
    for(const t of s.tokens?.contents||s.tokens||[])if(t.actorId)inBattle.set(t.actorId,space?PATHS.spaceBattle(s.name):PATHS.groundBattle(s.name));}
  for(const a of g.actors?.contents||[]){
    let path=pathForActor(a)||(a.type!=='acolyte'&&a.type!=='character'?inBattle.get(a.id):null);
    if(!path&&heroOf.has(a.id)&&a.type==='npc')path=PATHS.factionHeroes(jName(heroOf.get(a.id)));
    if(!path)continue;const fid=await folderId('Actor',path);if(fid&&(a.folder?.id??a.folder)!==fid){await a.update({folder:fid});n++;}}
  for(const s of g.scenes?.contents||[]){const k=s.flags?.koronus||{};
    const path=k.strategy?PATHS.mapScenes():(k.battleSetup||k.strategyLink||k.spaceBattle)?PATHS.battleScenes():null;
    if(!path)continue;const fid=await folderId('Scene',path);if(fid&&(s.folder?.id??s.folder)!==fid){await s.update({folder:fid});n++;}}
  return n;
}
