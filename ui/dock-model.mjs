// Чистая логика окна «Коронус» (нижний левый угол): какие битвы показать пользователю.
const MOD='koronus';
const flag=(scene,key)=>scene?.flags?.[MOD]?.[key]??scene?.getFlag?.(MOD,key)??null;
const OBSERVER=2;

/** Вид битвы на сцене: 'strategy' | 'tactical' | 'space' | null. */
export function battleKind(scene){
  if(flag(scene,'strategy'))return 'strategy';
  if(flag(scene,'spaceBattle'))return 'space';
  if(flag(scene,'battleSetup')||flag(scene,'battleActive'))return 'tactical';
  return null;
}
export const KIND_LABEL={strategy:'Глобальная карта',tactical:'Наземный бой',space:'Космический бой'};
export const KIND_ICON={strategy:'fa-solid fa-map-location-dot',tactical:'fa-solid fa-chess-rook',space:'fa-solid fa-shuttle-space'};

/** Состояние битвы словами. */
export function battleStatus(scene){
  const kind=battleKind(scene);
  if(kind==='strategy'){const m=flag(scene,'strategy');return m?.turn?`ход ${m.turn}`:'карта';}
  if(kind==='space'){const st=flag(scene,'spaceBattle')?.state;return {setup:'подготовка',deploy:'расстановка',active:'идёт бой',finished:'завершён'}[st]||st||'';}
  if(kind==='tactical'){if(flag(scene,'battleFinished'))return 'завершён';return flag(scene,'battleActive')?'идёт бой':'подготовка';}
  return '';
}
const ownerLevel=(doc,user)=>{const o=doc?.ownership||{};return Math.max(Number(o[user.id])||0,Number(o.default)||0);};
const ownsJournal=(id,user,journals)=>{const j=journals?.get?.(id);if(!j)return false;
  return j.testUserPermission?j.testUserPermission(user,'OWNER'):ownerLevel(j,user)>=3;};

/** Касается ли битва пользователя: ведущий видит всё, игрок — сцены своих фракций. */
export function concernsUser(scene,user,{journals}={}){
  if(user?.isGM)return true;
  if(!user)return false;
  if(ownerLevel(scene,user)>=OBSERVER)return true;
  const kind=battleKind(scene);
  if(kind==='tactical'){const sides=flag(scene,'battleSetup')?.sides||{};if(Object.values(sides).some(s=>s?.userId===user.id))return true;}
  if(kind==='space'){const sides=flag(scene,'spaceBattle')?.sides||{};if(Object.values(sides).some(s=>ownsJournal(s?.journalId,user,journals)))return true;}
  const tokens=scene?.tokens?.contents||Array.from(scene?.tokens||[]);
  return tokens.some(t=>{const a=t.actor;if(!a)return false;return a.testUserPermission?a.testUserPermission(user,'OWNER'):ownerLevel(a,user)>=3;});
}

/** Строки списка «Идущие битвы»: карты, затем идущие бои, затем подготовка. */
export function battleRows(scenes,user,{journals,viewedId}={}){
  const order={strategy:0,space:1,tactical:1};
  return (scenes||[]).map(scene=>{const kind=battleKind(scene);if(!kind||!concernsUser(scene,user,{journals}))return null;
    const status=battleStatus(scene);if(status==='завершён'&&!user?.isGM)return null;
    return {id:scene.id,name:scene.name,kind,label:KIND_LABEL[kind],icon:KIND_ICON[kind],status,live:status==='идёт бой',viewed:scene.id===viewedId,active:!!scene.active};})
    .filter(Boolean)
    .sort((a,b)=>(order[a.kind]-order[b.kind])||(Number(b.live)-Number(a.live))||String(a.name).localeCompare(String(b.name),'ru'));
}

/** Права на сцену битвы для игроков сторон: наблюдатель, чтобы можно было перейти из окна. */
export function battleOwnership(current,userIds){
  const out={...(current||{})};
  for(const id of userIds||[])if(id&&(Number(out[id])||0)<OBSERVER)out[id]=OBSERVER;
  return out;
}

/** Состояние окна: свёрнуто, позиция, свёрнутые разделы. */
export function dockState(raw){
  let s={};try{s=typeof raw==='string'?JSON.parse(raw):(raw||{});}catch{s={};}
  const num=(v,d)=>Number.isFinite(Number(v))?Number(v):d;
  return {collapsed:!!s.collapsed,left:Math.max(0,num(s.left,8)),bottom:Math.max(0,num(s.bottom,8)),closed:Array.isArray(s.closed)?s.closed.filter(x=>typeof x==='string'):[]};
}
