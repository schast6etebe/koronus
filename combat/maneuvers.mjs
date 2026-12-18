import {center,scale,sightBlocked} from '../play/geometry.mjs';
import {movement} from '../features/model.mjs';
import {hasTalent} from '../talents/model.mjs';
import {turnState} from './state.mjs';
import {chargeBonus,chargeLabel} from './assault.mjs';

const talentFor={charge:'Яростный натиск',hip:'Стрельба от бедра'};
const routeQueue=new Map();
const meters=(a,b,scene)=>Math.hypot(a.x-b.x,a.y-b.y)/scale(scene);
const xy=token=>({x:token.x,y:token.y});
export function maneuverSource(actor,sceneId){
  const tokens=Array.from(game.scenes||[]).flatMap(scene=>Array.from(scene.tokens||[])).filter(token=>token.actor?.uuid===actor.uuid&&(!sceneId||token.parent?.id===sceneId));
  if(actor.token?.parent&&(!sceneId||actor.token.parent.id===sceneId))return actor.token;
  if(tokens.length<=1)return tokens[0]||null;
  // Несколько токенов персонажа на сцене: выделенный, иначе токен текущего хода, иначе первый — выделять вручную не нужно.
  const controlled=Array.from(globalThis.canvas?.tokens?.controlled||[]).map(t=>t.document||t);
  const current=globalThis.game?.combat?.combatant;
  return tokens.find(t=>controlled.some(c=>c.uuid===t.uuid))||tokens.find(t=>t.id===current?.tokenId)||tokens[0];
}
export async function armManeuver(actor,kind,weapon,sourceUuid){
  const combat=game.combat;
  if(!combat?.started||!['charge','hip'].includes(kind)||kind==='hip'&&!hasTalent(actor,talentFor[kind]))throw Error('Нужный талант или начатый бой отсутствует.');
  if(combat.combatant?.actor?.uuid!==actor.uuid)throw Error('Дождитесь своего хода.');
  if(!weapon?.equipped||!weapon.carried||weapon.destroyed||weapon.kind!==(kind==='charge'?'melee':'ranged'))throw Error('Возьмите подходящее исправное оружие в руки.');
  const source=sourceUuid?await fromUuid(sourceUuid):maneuverSource(actor);
  if(!source||source.actor?.uuid!==actor.uuid)throw Error('На сцене нет токена этого персонажа.');
  const speed=movement(actor),maximum=kind==='charge'?speed.charge:speed.full;
  if(!Number.isFinite(maximum)||maximum<=0)throw Error('Скорость этого передвижения не определена.');
  const state=turnState(actor,combat);
  if(state.spent>0||state.attacked)throw Error('Для этого полного действия нужны оба ЧД текущего хода.');
  const position=xy(source),armed={kind,combatId:combat.id,turn:state.turn,weaponId:weapon.id,tokenUuid:source.uuid,
    sceneId:source.parent.id,start:position,last:position,points:[position],travelled:0,maximum};
  await actor.setFlag('koronus','armedManeuver',armed);
  await actor.setFlag('koronus','weaponAim',null);
  return armed;
}
export function pathAfterMove(armed,token){
  const last=armed.last||armed.start,now=xy(token),distance=meters(last,now,token.parent);
  if(distance<0.001)return armed;
  return {...armed,last:now,points:[...(armed.points||[armed.start]),now].slice(-100),travelled:(armed.travelled||0)+distance};
}
function straightApproach(points,target,scene){
  if(points.length<2)return false;
  const end=points.at(-1),radius=4*scale(scene);
  let index=0;
  for(let i=0;i<points.length-1;i++)if(Math.hypot(points[i].x-target.x,points[i].y-target.y)>=radius)index=i;
  const start=points[index],heading={x:end.x-start.x,y:end.y-start.y},length=Math.hypot(heading.x,heading.y);
  if(length<1)return false;
  for(let i=index+1;i<points.length;i++){
    const step={x:points[i].x-points[i-1].x,y:points[i].y-points[i-1].y},stepLength=Math.hypot(step.x,step.y);
    if(stepLength>1&&(step.x*heading.x+step.y*heading.y)/(stepLength*length)<0.98)return false;
  }
  return true;
}
export async function resolveManeuver(actor,weapon,source,target,context={}){
  await routeQueue.get(actor.uuid);
  const armed=actor.getFlag('koronus','armedManeuver');
  if(!armed)return null;
  const combat=game.combat;
  if(!combat?.started||armed.combatId!==combat.id||armed.turn!==turnState(actor,combat).turn)return null;
  if(armed.weaponId!==weapon.id)throw Error('Подготовленный манёвр требует выбранного при подготовке оружия.');
  if(!source||source.uuid!==armed.tokenUuid||!target||target.parent?.id!==armed.sceneId)throw Error('Манёвр требует своего токена и цели на той же сцене.');
  if(armed.kind==='hip'&&!hasTalent(actor,talentFor[armed.kind]))throw Error('Талант манёвра больше не доступен.');
  if(context.calledZone||context.useAim)throw Error('Манёвр нельзя совмещать с точечной атакой или прицеливанием.');
  const route=pathAfterMove(armed,source),steps=route.points||[],limit=armed.maximum;
  if(route.travelled<0.01||route.travelled>limit+0.01)throw Error(`Для манёвра передвиньте токен не дальше ${limit} м. Сейчас: ${route.travelled.toFixed(1)} м.`);
  if(armed.kind==='hip'){
    if(weapon.kind!=='ranged'||weapon.mode!=='single')throw Error('Стрельба от бедра допускает только один одиночный выстрел.');
    return {kind:'hip',cost:2,bonus:0,description:`Стрельба от бедра: движение ${route.travelled.toFixed(1)} из ${limit} м, одиночный выстрел.`};
  }
  if(weapon.kind!=='melee')throw Error('Натиск требует холодного оружия.');
  const startCenter={x:armed.start.x+(source.width||1)*source.parent.grid.size/2,y:armed.start.y+(source.height||1)*source.parent.grid.size/2};
  if(meters(startCenter,center(target),source.parent)<4)throw Error('Для натиска цель должна находиться не ближе 4 м от исходного положения.');
  if(meters(center(source),center(target),source.parent)>Math.max(2,source.parent.grid.distance||2))throw Error('Натиск нужно закончить в ближнем бою с целью.');
  const centers=steps.map(point=>({x:point.x+(source.width||1)*source.parent.grid.size/2,y:point.y+(source.height||1)*source.parent.grid.size/2}));
  if(sightBlocked(source,target)||!straightApproach(centers,center(target),source.parent))throw Error('Последние 4 м натиска должны идти по прямой без препятствий.');
  return {kind:'charge',cost:2,bonus:chargeBonus(actor),description:`${chargeLabel(actor)}: движение ${route.travelled.toFixed(1)} из ${limit} м; +${chargeBonus(actor)} к Ближнему бою.`};
}

Hooks.on('updateToken',(token,changes)=>{
  if(!('x' in changes||'y' in changes)||game.users.activeGM?.id!==game.user?.id)return;
  const actor=token.actor,armed=actor?.getFlag('koronus','armedManeuver');
  const free=actor?.getFlag('koronus','freeMoveAllowance');
  const flag=armed?.tokenUuid===token.uuid&&armed.sceneId===token.parent?.id?'armedManeuver':
    free?.tokenUuid===token.uuid&&free.sceneId===token.parent?.id?'freeMoveAllowance':null;
  if(!flag)return;
  const now={x:'x' in changes?changes.x:token.x,y:'y' in changes?changes.y:token.y};
  const prior=routeQueue.get(actor.uuid)||Promise.resolve();
  const next=prior.then(async()=>{
    const current=actor.getFlag('koronus',flag);
    if(!current||current.tokenUuid!==token.uuid)return;
    await actor.setFlag('koronus',flag,pathAfterMove(current,{x:now.x,y:now.y,parent:token.parent}));
  });
  routeQueue.set(actor.uuid,next.catch(console.error));
});
Hooks.on('preUpdateToken',(token,changes)=>{
  if(!('x' in changes||'y' in changes))return;
  const actor=token.actor,free=actor?.getFlag('koronus','freeMoveAllowance'),combat=game.combat;
  if(!free||!combat?.started||free.turn!==turnState(actor,combat).turn||free.tokenUuid!==token.uuid)return;
  const next={x:'x' in changes?changes.x:token.x,y:'y' in changes?changes.y:token.y};
  const distance=meters(free.last,next,token.parent);
  if(free.travelled+distance>free.maximum+0.01){ui.notifications?.warn?.(`Удар и отскок: осталось не больше ${Math.max(0,free.maximum-free.travelled).toFixed(1)} м.`);return false;}
});
