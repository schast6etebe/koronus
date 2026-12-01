/** Shared Chaos rules. Faction Sheets owns the resource values; Battle owns the unit flags. */
export const CHAOS_GODS = Object.freeze([
  {id:'khorne',label:'Кхорн',effect:'Урон'},
  {id:'slaanesh',label:'Слаанеш',effect:'Движение'},
  {id:'nurgle',label:'Нургл',effect:'Доп. HP'},
  {id:'tzeentch',label:'Тзинч',effect:'Броня'}
]);
export const FAVOR_MAX=3;
export function taintTier(taint){
  return Math.max(0,Math.min(10,Math.floor(Math.max(0,Number(taint)||0)/1000)));
}
export function clampFavor(value){
  return Math.max(0,Math.min(3,Math.floor(Number(value)||0)));
}
/** Reads the existing faction Journal; never creates a duplicate source of truth. */
export function getChaosFactionState(gameRef){
  const scope='koronus';
  const journal=(gameRef?.journal?.contents||[]).find(j=>{
    if(j.getFlag?.(scope,'kind')!=='dynasty')return false;
    const d=j.getFlag?.(scope,'data');
    return d?.factionType==='chaos' || (j.name==='Хаос'&&!d?.factionType);
  });
  if(!journal)return null;
  // A player who cannot see the faction document cannot read its secret statistics.
  if(!gameRef?.user?.isGM && !journal.testUserPermission?.(gameRef?.user,'OBSERVER'))return null;
  const data=journal.getFlag?.(scope,'data')||{};
  const taint=Math.max(0,Math.min(10000,Number(data.chaosMechanics?.taintLevel)||0));
  return {journalId:journal.id,taint,tier:taintTier(taint),
    favors:Object.fromEntries(CHAOS_GODS.map(g=>[g.id,clampFavor(data.chaosMechanics?.godFavors?.[g.id])]))};
}
export function canRecruit(template,state){
  return Boolean(template?.tier>=1 && template.tier<=(state?.tier||0));
}
export function validateBlessing(god,level,state){
  const i=CHAOS_GODS.findIndex(x=>x.id===god),n=Number(level);
  return i>=0 && Number.isInteger(n) && n>=1 && n<=FAVOR_MAX && clampFavor(state?.favors?.[god])>=n;
}
export function blessingEffect(unit){
  const b=unit?.chaosBlessing;
  if(unit?.faction!=='chaos' || !b || !CHAOS_GODS.some(g=>g.id===b.god) || !Number.isInteger(b.level)||b.level<1||b.level>3)
    return {damage:0,movement:0,armor:0,wardMax:0};
  return {
    damage:b.god==='khorne'?b.level:0,
    movement:b.god==='slaanesh'?b.level:0,
    armor:b.god==='tzeentch'?b.level:0,
    wardMax:b.god==='nurgle'?b.level*5:0
  };
}
export function grantBlessing(unit,god,level){
  if(unit?.faction!=='chaos')throw new Error('Только отряды Хаоса могут получать дары богов.');
  if(!CHAOS_GODS.some(g=>g.id===god)||!Number.isInteger(level)||level<1||level>3)throw new Error('Неверный дар Хаоса.');
  // Only one independent blessing on a unit. Granting a different one replaces it when GM authorizes.
  return {...unit,chaosBlessing:{god,level},chaosWardHp:god==='nurgle'?level*5:0};
}
/** Attacks deplete extra HP first; remaining injury affects regular HP/morale/damage. */
export function absorbDamage(unit,amount){
  const value=Math.max(0,Math.floor(Number(amount)||0));
  const ward=Math.max(0,Math.min(blessingEffect(unit).wardMax,Number(unit?.chaosWardHp)||0));
  const wardSpent=Math.min(value,ward);
  const hpLost=Math.min(Math.max(0,Number(unit?.hp)||0),Math.max(0,value-wardSpent));
  return {wardSpent,hpLost,wardAfter:ward-wardSpent,hpAfter:Math.max(0,(Number(unit?.hp)||0)-hpLost)};
}
export function blessingName(unit){
  const god=CHAOS_GODS.find(g=>g.id===unit?.chaosBlessing?.god);
  if(!god)return 'Нет';
  return `${god.label} · ${unit.chaosBlessing.level} ур.`;
}
