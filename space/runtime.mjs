// Космическая битва: подготовка, корабли на карте, инициатива, манёвры, стрельба, итоги.
// Все изменения выполняет основной ведущий; игроки отправляют запросы через сокет системы.
import {shipyardOf,HULL_BY_ID} from '../factions/scripts/ships.mjs';
import {ZONE_TYPES,HAZARD_STEP,hazardsOnPath,hazardFailure,zoneEffects} from './zones.mjs';
import {crewRating,fleetsOf,shipsOf,applyBattleState} from '../factions/scripts/fleets.mjs';
import {pcInvalid,pcLimits} from './rules.mjs';
import {battleShip,escapeTurns,liveStats,arcTo,weaponArcs,plotMove,maneuverPlan,MANEUVERS,firingTarget,hitsFor,volleyDamage,armourFacing,applyHullDamage,applyCrit,
  cellDistance,componentStates,RAM_DIE,degrees,passed,loseCrewMorale,boardingTarget,hitRunTarget,hitRunDefence,EXTENDED,extendedOutcome,CRITS,headingVector,commandBonus,hasHolofield} from './rules.mjs';

import {S,inScene,sceneCombat} from '../core/scene-context.mjs';
import {battleOwnership} from '../ui/dock-model.mjs';
import {connection} from '../factions/scripts/relations.mjs';
const MOD='koronus',FLAG='spaceShip',SCENE='spaceBattle';
/** Бой сцены движка (у параллельных битв — свой у каждой сцены). */
const C=()=>sceneCombat(S());
const esc=s=>foundry.utils.escapeHTML(String(s??''));
const primaryGM=()=>game.users.activeGM||game.users.filter(u=>u.active&&u.isGM).sort((a,b)=>a.id.localeCompare(b.id))[0];
const dynasties=()=>(game.journal?.contents||[]).filter(j=>j.getFlag(MOD,'kind')==='dynasty');
export const battleOf=(scene=S())=>scene?.getFlag(MOD,SCENE)||null;
export const shipState=actor=>actor?.getFlag(MOD,FLAG)||null;
export const isSpaceShip=actor=>!!shipState(actor);
const grid=()=>S().grid.size;
const cellOf=t=>({x:Math.round(t.x/grid()),y:Math.round(t.y/grid())});
const tokensOfScene=()=>Array.from(S()?.tokens||[]).filter(t=>isSpaceShip(t.actor));
const rollF=async f=>new Roll(f).evaluate();
const say=async(title,lines,{speaker}={})=>ChatMessage.create({speaker,content:`<div class="kor-space-chat"><h3>${esc(title)}</h3>${lines.map(l=>`<p>${esc(l)}</p>`).join('')}</div>`});

// ---------- запросы игроков ----------
const handlers={};
export async function spaceRequest(op,payload={}){
  const sceneId=canvas?.scene?.id;
  if(game.user.id===primaryGM()?.id)return runRequest(op,payload,game.user,sceneId);
  if(!primaryGM())throw new Error('Для космической битвы нужен подключённый ведущий.');
  game.socket.emit('system.koronus',{type:'spaceRequest',op,payload,userId:game.user.id,sceneId});
}
/** Запросы выполняются по очереди и на сцене, откуда пришли: ведущему не нужно смотреть на эту битву. */
function runRequest(op,payload,user,sceneId){
  if(!user)return;
  const scene=game.scenes?.get?.(sceneId)||canvas?.scene;
  const run=inScene(scene,async()=>{
    const h=handlers[op];if(!h)throw new Error('Неизвестное действие космической битвы.');
    if(h.gm&&!user.isGM)throw new Error('Только ведущий.');
    if(h.owner){const actor=game.actors.get(payload.actorId);if(!actor?.testUserPermission(user,'OWNER'))throw new Error('Это не ваш корабль.');}
    return h.run(payload,user);
  });
  return run.catch(err=>{console.error('Koronus space',op,err);
    if(user.id===game.user.id)ui.notifications.error(err.message);else game.socket.emit('system.koronus',{type:'spaceError',userId:user.id,message:err.message});});
}
Hooks.once('ready',()=>{
  game.socket.on('system.koronus',p=>{
    if(p?.type==='spaceRequest'&&game.user.id===primaryGM()?.id)runRequest(p.op,p.payload,game.users.get(p.userId),p.sceneId);
    if(p?.type==='spaceError'&&p.userId===game.user.id)ui.notifications.error(p.message);
  });
});

// ---------- подготовка ----------
const factionData=id=>game.journal.get(id)?.getFlag(MOD,'data');
export function battleChoices(){
  return dynasties().map(j=>{const d=j.getFlag(MOD,'data')||{};return {id:j.id,name:j.name,fleets:fleetsOf(d).map(f=>({id:f.id,name:f.name,count:shipsOf(d).filter(s=>s.fleetId===f.id&&!s.transit&&!s.hulk).length}))};})
    .filter(f=>f.fleets.some(x=>x.count));
}
handlers.setup={gm:true,async run({sides}){
  if(battleOf()?.state==='active')throw new Error('Сначала завершите текущую битву.');
  if(S().grid.type!==CONST.GRID_TYPES.SQUARE)throw new Error('Для космической битвы нужна сцена с квадратной сеткой: 1 клетка = 1 пустотная единица.');
  for(const k of ['a','b'])if(!sides[k]?.journalId||!sides[k]?.fleetIds?.length)throw new Error('Для каждой стороны выберите фракцию и хотя бы одну армию.');
  if(sides.a.journalId===sides.b.journalId)throw new Error('Стороны должны быть разными фракциями.');
  await S().setFlag(MOD,SCENE,{state:'setup',sides,surprise:{a:false,b:false},losses:[],createdAt:Date.now()});
  // Владельцы обеих династий видят сцену и переходят на неё из окна «Коронус».
  const players=game.users.filter(u=>!u.isGM&&['a','b'].some(k=>game.journal.get(sides[k].journalId)?.testUserPermission(u,'OWNER'))).map(u=>u.id);
  if(players.length)await S().update({navigation:true,ownership:battleOwnership(S().ownership,players)});
  await say('Космическая битва: подготовка',[`${game.journal.get(sides.a.journalId)?.name} против ${game.journal.get(sides.b.journalId)?.name}. Ведущий выводит корабли на карту.`]);
}};
/** Вывести корабли выбранных армий на карту: сторона А слева носом вправо, Б справа носом влево. */
handlers.spawn={gm:true,async run(){
  const battle=battleOf();if(!battle||battle.state!=='setup')throw new Error('Сначала настройте стороны.');
  const cols=Math.floor(S().width/grid()),rows=Math.floor(S().height/grid());
  for(const side of ['a','b']){
    const cfg=battle.sides[side],journal=game.journal.get(cfg.journalId),data=journal.getFlag(MOD,'data'),y=shipyardOf(data);
    const ships=shipsOf(data).filter(s=>cfg.fleetIds.includes(s.fleetId)&&!s.transit&&!s.hulk);
    const owners=Object.fromEntries((data.userIds||[]).filter(id=>!game.users.get(id)?.isGM).map(id=>[id,3]));
    let i=0;
    for(const ship of ships){
      const design=y.designs.find(d=>d.id===ship.designId);if(!design)continue;
      // Линейный флот: −2 и ниже — −5 к стрельбе и манёврам; +3 — навыки экипажа +10. На корабли, взятые у флота, не действует.
      const navy=design.navyLoan?0:(data.relations?.navy?.level||0);
      const state=battleShip(design,y,ship,{crewRating:crewRating(data,ship)+(navy>=3?10:0),side,journalId:journal.id});
      if(navy<=-2){state.navyFire=-5;state.base.manoeuvrability-=5;}
      // Связи: Навигаторы — манёвренность, Пустотники — экипаж, Пираты — стрельба.
      {const nav=connection(data,'navigators'),vb=connection(data,'voidborn'),pir=connection(data,'pirates');
       if(nav)state.base.manoeuvrability+=nav;if(vb)state.crewRating=Math.max(0,(Number(state.crewRating)||0)+vb);if(pir)state.connFire=pir;}
      const live=liveStats(state);
      const {folderId,PATHS}=await import('../core/folders.mjs');
      const actor=await Actor.create({name:ship.name,folder:await folderId('Actor',PATHS.spaceBattle(S().name)),type:'voidship',img:design.img||HULL_BY_ID[design.hullId]?.img||'icons/svg/target.svg',ownership:{default:0,...owners},
        system:{hull:state.hull,armor:state.base.armour,shields:live.shields,crew:state.crew,morale:state.morale,rating:state.crewRating,detection:live.detection,handling:live.manoeuvrability,speed:live.speed},
        flags:{[MOD]:{[FLAG]:state}}});
      const col=side==='a'?1+Math.floor(i/rows)*2:cols-2-Math.floor(i/rows)*2,row=(i%rows);
      await S().createEmbeddedDocuments('Token',[{actorId:actor.id,name:tokenName(state),x:col*grid(),y:row*grid(),rotation:side==='a'?90:270,lockRotation:false,
        texture:{src:design.img||HULL_BY_ID[design.hullId]?.img||'icons/svg/target.svg'},disposition:side==='a'?1:-1,actorLink:true,displayName:CONST.TOKEN_DISPLAY_MODES.HOVER}]);
      i++;
    }
  }
  await S().setFlag(MOD,SCENE,{...battleOf(),state:'deploy'});
  await say('Космическая битва: расстановка',['Корабли выведены. Игроки расставляют и разворачивают свои корабли, затем ведущий бросает инициативу.']);
}};
const tokenName=s=>`${s.name} [${Math.max(0,s.hull)}/${s.base.maxHull}]${s.hulk?' · остов':s.crippled?' · полуразрушен':''}`;

handlers.rotate={owner:true,async run({actorId,tokenId,delta}){
  const battle=battleOf();if(!['deploy','active'].includes(battle?.state))throw new Error('Разворот доступен при расстановке.');
  if(battle.state==='active')throw new Error('В бою корабль поворачивает только манёвром.');
  const t=S().tokens.get(tokenId);if(t?.actor?.id!==actorId)throw new Error('Токен не найден.');
  await t.update({rotation:((t.rotation+Number(delta))%360+360)%360},{koronusSpace:true});
}};
handlers.surprise={gm:true,async run({side,on}){const b=battleOf();await S().setFlag(MOD,SCENE,{...b,surprise:{...b.surprise,[side]:!!on}});}};
/** Инициатива: 1к10 + бонус обнаружения каждого корабля, бросает ведущий за всех. */
handlers.start={gm:true,async run(){
  const battle=battleOf();if(battle?.state!=='deploy')throw new Error('Сначала выведите корабли на карту.');
  for(const t of tokensOfScene()){const s=shipState(t.actor),live=liveStats(s);await t.actor.update({'system.detection':live.detection});}
  if(C()?.scene?.id===S().id)await C().delete();
  const combat=await Combat.create({scene:S().id,active:true});
  await combat.createEmbeddedDocuments('Combatant',tokensOfScene().map(t=>({tokenId:t.id,sceneId:S().id,actorId:t.actorId})));
  await combat.rollAll();await combat.startCombat();
  await S().setFlag(MOD,SCENE,{...battleOf(),state:'active',combatId:combat.id});
  await refreshAllZones();
  await say('Космическая битва началась',['Инициатива: 1к10 + бонус обнаружения. Порядок — в трекере боя.',
    ...['a','b'].filter(k=>battleOf().surprise?.[k]).map(k=>`Сторона ${k.toUpperCase()} застигнута внезапностью: атаки по ней +20 в первом раунде.`)]);
}};

// ---------- ход корабля ----------
const ownTurn=actor=>{const c=C();return c?.started&&c.combatant?.actor?.id===actor.id;};
async function saveState(actor,s,{token}={}){
  await actor.update({[`flags.${MOD}.${FLAG}`]:s,'system.hull':s.hull,'system.crew':s.crew,'system.morale':s.morale,'system.detection':liveStats(s).detection});
  for(const t of S().tokens.filter(x=>x.actorId===actor.id))await t.update({name:tokenName(s)},{koronusSpace:true});
}
const roundKey=()=>`${C()?.id}:${C()?.round}`;
// ---------- зоны поля боя ----------
export const zonesOf=()=>battleOf()?.zones||[];
/** Пересчитать влияние зон на корабль в его клетке. */
export function refreshZones(s,cell){const e=zoneEffects(zonesOf(),cell);s.zoneMods={augur:e.augur,manoeuvrability:e.manoeuvrability,detection:e.detection,armour:e.armour,gunnery:e.gunnery,maxRange:e.maxRange};s.zoneNotes=e.notes;s.zoneIds=e.ids;return s;}
export async function refreshAllZones(){for(const t of tokensOfScene()){const s=shipState(t.actor);if(!s)continue;refreshZones(s,cellOf(t));await t.actor.update({[`flags.${MOD}.${FLAG}`]:s});}}
/** Предел дальности стрельбы из-за зон (туманность, свои зоны): действует, если стрелок или цель в зоне. */
const zoneRange=(s,t)=>{const a=s?.zoneMods?.maxRange,b=t?.zoneMods?.maxRange;return a==null?b??null:b==null?a:Math.min(a,b);};
function turnOf(s){if(s.turn?.key!==roundKey())s.turn={key:roundKey(),fired:[]};return s.turn;}
function shipCheck(s,base,label){return async()=>{const d=await rollF('1d100');return {roll:d.total,target:base,success:passed(base,d.total),degrees:Math.max(0,degrees(base,d.total)),label,die:d};};}

/** 0.125.0: движение кораблей — «Как в ПК-игре» (без тестов, по умолчанию) или «По книге». */
Hooks.once('init',()=>{game.settings.register('koronus','shipMovement',{name:'Космос: движение кораблей',hint:'Как в ПК-игре: от половины до полной скорости, поворот на 45° после прохода «инерции» клеток, без тестов Пилотирования. По книге: манёвры главы VIII с тестами.',scope:'world',config:true,type:String,choices:{pc:'Как в ПК-игре (без тестов)',book:'По книге (тесты Пилотирования)'},default:'pc'});});
export const pcMovement=()=>{try{return !!game.settings.settings?.has?.('koronus.shipMovement')&&game.settings.get('koronus','shipMovement')!=='book';}catch{return false;}};
/** ПК-манёвр: без тестов. Явления на пути срабатывают сами; пойманный приливом корабль стоит этот ход и освобождается. */
async function pcManeuver(actor,s,token,input){
  const turn=turnOf(s),lines=[],rolls=[],L=pcLimits(s);
  if(s.effects.trapped){delete s.effects.trapped;turn.maneuvered=true;turn.maneuverMod=0;await saveState(actor,s);
    return ChatMessage.create({speaker:ChatMessage.getSpeaker({token}),content:`<div class="kor-space-chat"><h3>${esc(s.name)}: манёвр</h3><p>Гравитационный прилив держит корабль: в этот ход он стоит на месте и вырывается к следующему.</p></div>`});}
  const dist=input.dist??(input.full===false?L.min:L.max),turns=(input.turns||[]).map(t=>({at:Math.round(t.at),delta:Math.sign(t.delta)*45}));
  const bad=pcInvalid(s,{dist,turns});if(bad)throw new Error(bad);
  const start=cellOf(token),move=plotMove(start,token.rotation,{dist,turns});
  for(const z of hazardsOnPath(zonesOf(),move.path)){const out=await hazardFailure(z,1,async f=>{const r=await rollF(f);rolls.push(r);return r.total;});lines.push(...out.lines);
    if(out.damage){const hh=applyHullDamage(s,out.damage);if(hh.crit)lines.push(`Урон по полуразрушенному кораблю: ведущий применяет критическое попадание ${hh.crit}.`);}
    if(out.trapped)s.effects.trapped=z.id;}
  let d2=dist;if(s.base.straightBonus&&!turns.length){const b=await rollF(s.base.straightBonus);rolls.push(b);d2+=b.total;lines.push(`Орочий напор: +${b.total} ПЕ без поворота.`);}
  const mv=d2===dist?move:plotMove(start,token.rotation,{dist:d2,turns});
  const cols=Math.floor(S().width/grid())-1,rowsMax=Math.floor(S().height/grid())-1;
  const end={x:Math.max(0,Math.min(cols,mv.position.x)),y:Math.max(0,Math.min(rowsMax,mv.position.y))};
  if(end.x!==mv.position.x||end.y!==mv.position.y)lines.push('Корабль упёрся в край карты.');
  await token.update({x:end.x*grid(),y:end.y*grid(),rotation:mv.rotation},{koronusSpace:true});
  turn.maneuvered=true;turn.firePenalty=0;turn.maneuverMod=0;
  refreshZones(s,end);
  if(input.special==='evasive'){s.effects.evasive=-10;lines.push('Уклонение: −10 к стрельбе по кораблю и его собственной стрельбе до следующего хода.');}
  lines.unshift(`Движение: ${d2} ПЕ${turns.length?`, повороты: ${turns.map(t=>`${t.delta>0?'вправо':'влево'} на 45° после ${t.at} ПЕ`).join(', ')}`:', прямо'}.`);
  await saveState(actor,s);
  await ChatMessage.create({speaker:ChatMessage.getSpeaker({token}),rolls,content:`<div class="kor-space-chat"><h3>${esc(s.name)}: манёвр</h3>${lines.map(l=>`<p>${esc(l)}</p>`).join('')}</div>`});
}
handlers.maneuver={owner:true,async run({actorId,input}){
  const actor=game.actors.get(actorId),s=shipState(actor);
  if(!ownTurn(actor))throw new Error('Сейчас не ход этого корабля.');
  const turn=turnOf(s);if(turn.maneuvered)throw new Error('Манёвр уже выполнен в этот ход.');
  if(s.hulk)throw new Error('Остов не маневрирует.');
  if(s.boarding)throw new Error('Корабль сцеплен абордажем: сначала расцепитесь.');
  const token=S().tokens.find(t=>t.actorId===actorId),live=liveStats(s),lines=[],rolls=[];
  if(input?.pc||(pcMovement()&&input?.special!=='disengage'))return pcManeuver(actor,s,token,input||{});
  const probePlan=maneuverPlan(s,input,null);
  if(probePlan.kind==='invalid')throw new Error(probePlan.invalid);
  let test=null;const kind=probePlan.kind,def=MANEUVERS[kind];
  // Пойманный гравитационным приливом корабль сперва вырывается: сложный (−20) тест, при провале 1к5 урона и стоит.
  if(s.effects.trapped){
    const t0=await shipCheck(s,s.crewRating+live.manoeuvrability-20,'Вырваться из прилива')();rolls.push(t0.die);
    lines.push(`Гравитационный прилив: ${t0.roll}/${t0.target} — ${t0.success?'корабль вырвался':'не вырвался'}.`);
    if(!t0.success){const d=await rollF('1d5');rolls.push(d);const hh=applyHullDamage(s,d.total);lines.push(`${d.total} урона (броня и щиты не спасают). Корабль остаётся на месте.`);
      turn.maneuvered=true;turn.maneuverMod=0;if(hh.crit)lines.push(`Урон по полуразрушенному кораблю: ведущий применяет критическое попадание ${hh.crit}.`);
      await saveState(actor,s);return ChatMessage.create({speaker:ChatMessage.getSpeaker({token}),rolls,content:`<div class="kor-space-chat"><h3>${esc(s.name)}: манёвр</h3>${lines.map(l=>`<p>${esc(l)}</p>`).join('')}</div>`});}
    delete s.effects.trapped;
  }
  // Явления на пути: манёвр на ступень сложнее; обычный ход требует рутинного (+10) теста (стр. «Звёздные феномены в бою»).
  const probe=plotMove(cellOf(token),token.rotation,probePlan);
  const hazards=hazardsOnPath(zonesOf(),probe.path);
  if(hazards.length)lines.push(`На пути: ${hazards.map(z=>z.name||ZONE_TYPES[z.type]?.label).join(', ')} — манёвр на ступень сложнее.`);
  if(kind==='disengage'){
    const foes=tokensOfScene().filter(t=>shipState(t.actor).side!==s.side&&!shipState(t.actor).hulk);
    if(foes.some(t=>cellDistance(cellOf(t),cellOf(token))<=8))throw new Error('Отступление невозможно: враг ближе 8 ПЕ.');
  }
  let testMod=def?.test!=null?def.test+(hazards.length?HAZARD_STEP:0):hazards.length?10:null;
  if(testMod!=null&&s.effects.navDeck){testMod+=s.effects.navDeck.value;lines.push(`«Перебор колоды» (${s.effects.navDeck.by}): +${s.effects.navDeck.value} к манёвру.`);delete s.effects.navDeck;}
  if(testMod!=null){
    const label=def?.test!=null?def.label:'Обычный манёвр через явление (рутинный)';
    test=await shipCheck(s,s.crewRating+live.manoeuvrability+testMod,label)();rolls.push(test.die);
    lines.push(`${label}: Пилотирование экипажа ${s.crewRating} + манёвренность ${live.manoeuvrability} ${testMod?`${testMod>0?'+':''}${testMod} `:''}= ${test.target}; бросок ${test.roll} — ${test.success?`успех (${test.degrees} ст.)`:'провал'}.`);
    if(!test.success&&hazards.length){const fail=Math.max(0,degrees(test.roll,test.target));
      for(const z of hazards){const out=await hazardFailure(z,fail,async f=>{const r=await rollF(f);rolls.push(r);return r.total;});lines.push(...out.lines);
        if(out.damage){const hh=applyHullDamage(s,out.damage);if(hh.crit)lines.push(`Урон по полуразрушенному кораблю: ведущий применяет критическое попадание ${hh.crit}.`);}
        if(out.trapped)s.effects.trapped=z.id;}
      if(def?.test==null)test=null;   // обычный ход всё равно выполняется
    }
    if(def?.test==null&&test?.success)test=null;
  }
  if(kind==='disengage'&&test?.success){
    const near=tokensOfScene().filter(t=>shipState(t.actor).side!==s.side&&cellDistance(cellOf(t),cellOf(token))<=20);
    let escaped=true;
    for(const f of near){const fs=shipState(f.actor),fl=liveStats(fs),r=await shipCheck(fs,fs.crewRating+fl.detection,'Проницательность')();rolls.push(r.die);
      lines.push(`${fs.name}: проницательность ${r.roll}/${r.target} — ${r.success?`${r.degrees} ст.`:'провал'}.`);if(r.success&&r.degrees>=test.degrees)escaped=false;}
    if(escaped){turn.maneuvered=true;turn.disengaged=true;s.disengaged=true;await saveState(actor,s);lines.push(`${s.name} выходит из боя и не может вернуться.`);
      await C().combatants.find(c=>c.actorId===actorId)?.update({defeated:true});await token.update({hidden:true},{koronusSpace:true});
      await ChatMessage.create({rolls,content:`<div class="kor-space-chat"><h3>${esc(s.name)}: отступление</h3>${lines.map(l=>`<p>${esc(l)}</p>`).join('')}</div>`});return;}
    lines.push('Отступление не удалось: корабль выполняет обычный манёвр и не стреляет в этот ход.');test={success:false};turn.noFire=true;
  }
  if(kind==='disengage'&&!test?.success)turn.noFire=true;
  const plan=maneuverPlan(s,input,test);
  if(s.base.straightBonus&&!plan.turns.length){const b=await rollF(s.base.straightBonus);rolls.push(b);plan.dist+=b.total;plan.notes.push(`Орочий напор: +${b.total} ПЕ без поворота.`);}
  const start=cellOf(token),move=plotMove(start,token.rotation,{dist:plan.dist,turns:plan.turns});
  const cols=Math.floor(S().width/grid())-1,rowsMax=Math.floor(S().height/grid())-1;
  const end={x:Math.max(0,Math.min(cols,move.position.x)),y:Math.max(0,Math.min(rowsMax,move.position.y))};
  if(end.x!==move.position.x||end.y!==move.position.y)lines.push('Корабль упёрся в край карты.');
  await token.update({x:end.x*grid(),y:end.y*grid(),rotation:move.rotation},{koronusSpace:true});
  turn.maneuvered=true;turn.firePenalty=plan.firePenalty;turn.maneuverMod=test?.success===false?0:(def?.test??0);
  refreshZones(s,end);
  if(plan.evasive)s.effects.evasive=plan.evasive;
  lines.push(`Движение: ${plan.dist} ПЕ${plan.turns.length?`, поворот ${plan.turns.map(t=>`${t.delta>0?'вправо':'влево'} на ${Math.abs(t.delta)}° ${t.at>=plan.dist||t.at===0?'в конце':`после ${t.at} ПЕ`}`).join(', ')}`:''}.`,...plan.notes);
  await saveState(actor,s);
  await ChatMessage.create({speaker:ChatMessage.getSpeaker({token}),rolls,content:`<div class="kor-space-chat"><h3>${esc(s.name)}: манёвр</h3>${lines.map(l=>`<p>${esc(l)}</p>`).join('')}</div>`});
}};

/** Цель строго по курсу (носовой «Бич пустоты»). */
function straightAhead(from,rotation,to){const [hx,hy]=headingVector(rotation),dx=to.x-from.x,dy=to.y-from.y;
  if(!dx&&!dy)return false;const k=Math.max(Math.abs(dx),Math.abs(dy));return dx===hx*k&&dy===hy*k;}
/** Сколько поглощений мерцающих щитов провалится (1–3 на 1к10). */
async function flickerFails(t,n,lines,rolls){
  if(!n||!t.components.some(c=>c.flicker&&c.state==='ok'))return 0;
  let fails=0;for(let i=0;i<n;i++){const d=await rollF('1d10');rolls.push(d);if(d.total<=3)fails++;}
  if(fails)lines.push(`Мерцающие щиты перегрузились: ${fails} попад. прошли.`);return fails;
}
/** Попадание по цели с учётом щитов этого стрелка, брони, крита. */
async function strike(attackerActor,s,weaponComp,targetToken,lines,rolls){
  const tActor=targetToken.actor,t=shipState(tActor),aToken=S().tokens.find(x=>x.actorId===attackerActor.id);
  const from=cellOf(aToken),to=cellOf(targetToken),dist=cellDistance(from,to),w=weaponComp.weapon;
  if(!['macro','lance'].includes(w.kind))throw new Error(`«${weaponComp.name}»: это не батарея — используйте свою кнопку.`);
  const arc=arcTo(from,aToken.rotation,to);
  if(!weaponArcs(weaponComp.slot,s.hullClass).includes(arc))throw new Error(`«${weaponComp.name}» (${weaponComp.slot}) не стреляет в сектор «${{prow:'нос',port:'левый борт',starboard:'правый борт',aft:'корма'}[arc]}».`);
  if(w.heavy&&weaponComp.slot==='prow'&&!straightAhead(from,aToken.rotation,to))throw new Error(`«${weaponComp.name}»: носовой «Бич пустоты» стреляет только прямо по курсу.`);
  const battle=battleOf(),surprise=C()?.round===1&&battle.surprise?.[t.side];
  let gun=w;
  if(w.extended&&dist>w.range*2&&dist<=(w.range+w.extended.range)*2){gun={...w,range:w.range+w.extended.range,damage:w.extended.damage};lines.push(`${weaponComp.name}: самодвижущиеся боеголовки — дальность ${gun.range}, урон ${gun.damage}.`);}
  const extra=[['захват цели',s.effects.lock?.uid===weaponComp.uid?s.effects.lock.value:0],['«До седьмого пота!»',s.effects.sweat?.uid===weaponComp.uid?s.effects.sweat.value:0]];
  if(s.effects.navDeck){extra.push([`«Перебор колоды» (${s.effects.navDeck.by})`,s.effects.navDeck.value]);delete s.effects.navDeck;}
  const zr=zoneRange(s,t);if(zr!=null&&dist>zr)throw new Error(`Туманность: дальность стрельбы не больше ${zr} ПЕ (цель в ${dist} ПЕ).`);
  const ft=firingTarget(s,t,gun,dist,{surprise,extra});if(!ft)throw new Error(`Цель дальше двойной дальности (${dist} ПЕ, предел ${gun.range*2}).`);
  const d=await rollF('1d100');rolls.push(d);const ok=passed(ft.target,d.total),dos=ok?Math.max(0,degrees(ft.target,d.total)):0;
  lines.push(`${weaponComp.name} → ${t.name}: дистанция ${dist} ПЕ; экипаж ${s.crewRating}${ft.mods.map(([n,v])=>` ${v>0?'+':''}${v} (${n})`).join('')} = ${ft.target}; бросок ${d.total} — ${ok?`попадание, ${dos} ст.`:'промах'}.`);
  if(!ok)return;
  const tl=liveStats(t),key=`${roundKey()}:${attackerActor.id}`;
  if(t.shieldState?.key!==key)t.shieldState={key,left:tl.shields};
  if(t.effects?.psyShield){t.shieldState.left+=t.effects.psyShield.count;lines.push(`«Психический щит» (${t.effects.psyShield.by}): +${t.effects.psyShield.count} щита против залпа.`);delete t.effects.psyShield;}
  if(gun.strengthRoll){const r=await rollF(gun.strengthRoll);rolls.push(r);gun={...gun,strength:r.total};lines.push(`Сила залпа ${gun.strengthRoll}: ${r.total}.`);}
  let hits=hitsFor(gun,dos,liveStats(s).crippled);
  if(gun.pulsar){let extra=0;while(hits+extra<3){const p=await rollF('1d100');rolls.push(p);if(!passed(ft.target,p.total))break;extra++;}if(extra)lines.push(`Пульсар: ещё ${extra} попад. (${hits+extra}).`);hits+=extra;}
  const dmgRolls=[];for(let i=0;i<hits;i++){const r=await rollF(gun.damage);rolls.push(r);dmgRolls.push(r.total);}
  if(w.dispersion&&dist>w.dispersion){for(let i=0;i<dmgRolls.length;i++){const r=await rollF('1d10');rolls.push(r);dmgRolls[i]=Math.max(0,dmgRolls[i]-r.total);}lines.push(`Рассеивание луча (дальше ${w.dispersion} ПЕ): урон каждого попадания −1к10.`);}
  const armour=armourFacing(t,to,targetToken.rotation,from);
  const absorbing=Math.min(hits,t.shieldState.left),fails=await flickerFails(t,absorbing,lines,rolls);
  const out=volleyDamage(gun,hits,dmgRolls,{armour,shield:t.shieldState,flickerFails:fails});
  if(gun.ion){
    lines.push(`Попаданий ${hits}${out.blocked?`, щиты поглотили ${out.blocked}`:''}; ионный взрыв ${out.ionDamage} — урона прочности нет.`);
    const off=[];for(let i=0;i<out.unpower;i++){const pool=t.components.filter(c=>c.state==='ok');if(!pool.length)break;const c=pool[Math.floor(Math.random()*pool.length)];c.state='unpowered';off.push(c.name);}
    if(off.length)lines.push(`Перебой подачи энергии: обесточены ${off.join(', ')}.`);
    return saveState(tActor,t);
  }
  lines.push(`Попаданий ${hits}${out.blocked?`, щиты поглотили ${out.blocked}`:''}; урон ${dmgRolls.slice(0,out.hits).join('+')||0}${w.kind==='lance'?' (лэнс игнорирует броню)':` − броня ${out.armour??armour}${w.pierce?` (пробивающие −${w.pierce})`:''}`} = ${out.damage}.`);
  let damage=out.damage;
  const crit=w.crit!=null&&dos>=w.crit&&out.hits>0;
  if(crit&&!damage){damage=1;lines.push('Критическое попадание без урона: 1 очко прочности.');}
  const hullHit=applyHullDamage(t,damage);
  if(damage)lines.push(`${t.name}: прочность ${t.hull}/${t.base.maxHull}, экипаж ${t.crew}%, дух ${t.morale}.${hullHit.crippledNow?' Корабль полуразрушен!':''}`);
  const crits=[];if(crit)crits.push({value:w.inferno?5:(await rollF('1d5')).total+(w.destructive?1:0),source:w.inferno?'«Инферно»: пожар':w.destructive?'критический уровень орудия, «Разрушительное» +1':'критический уровень орудия'});
  if(hullHit.crit)crits.push({value:hullHit.crit,source:'урон по полуразрушенному кораблю'});
  for(const c of crits){
    const res=await applyCrit(t,c.value,{roll:rollF,pick:list=>list[Math.floor(Math.random()*list.length)],damageRoll:Math.max(...dmgRolls,0),double:!!w.vaporise});
    lines.push(`Критическое попадание ${res.value} «${res.name}» (${c.source}).`,...res.lines);
    if(res.destroyed)return finishShip(targetToken,t,res.destroyed,lines);
  }
  if(t.crew<=0){lines.push(`${t.name}: экипаж погиб — корабль превращается в остов.`);t.hulk=true;return finishShip(targetToken,t,'hulk',lines);}
  await saveState(tActor,t);
}
/** Остов остаётся на карте (космический скиталец), взорвавшийся корабль исчезает. */
async function finishShip(token,s,how,lines){
  const actor=token.actor;
  if(how==='hulk'){s.hulk=true;await saveState(actor,s);await token.update({alpha:0.45},{koronusSpace:true});}
  else{s.lost=how;await saveState(actor,s);const b=battleOf();await S().setFlag(MOD,SCENE,{...b,losses:[...(b.losses||[]),{actorId:actor.id,how}]});await token.delete();}
  const cb=C()?.combatants.find(c=>c.actorId===actor.id);if(cb)await cb.update({defeated:true});
  lines.push(how==='hulk'?`${s.name} выведен из боя: дрейфующий остов.`:`${s.name} уничтожен взрывом.`);
}
handlers.fire={owner:true,async run({actorId,weapons,targetTokenId}){
  const actor=game.actors.get(actorId),s=shipState(actor);
  if(!ownTurn(actor))throw new Error('Сейчас не ход этого корабля.');
  const turn=turnOf(s);
  if(!turn.maneuvered)throw new Error('Сначала манёвр: по правилам корабль маневрирует, затем стреляет.');
  if(turn.noFire||turn.rammed||turn.boarded||s.boarding)throw new Error('В этот ход корабль не может стрелять.');
  const target=S().tokens.get(targetTokenId);if(!target||!isSpaceShip(target.actor))throw new Error('Выберите целью вражеский корабль (T).');
  if(shipState(target.actor).hulk)throw new Error('Цель — уже остов.');
  if(shipState(target.actor).effects?.warpJump||target.hidden)throw new Error('Цель ушла в Варп — её нет в реальном пространстве.');
  const lines=[],rolls=[];
  for(const uid of weapons){
    const comp=s.components.find(c=>c.uid===uid);
    if(!comp?.weapon)continue;
    if(comp.state!=='ok'){lines.push(`${comp.name}: узел ${comp.state==='destroyed'?'уничтожен':'не работает'}.`);continue;}
    if(turn.fired.includes(uid)){lines.push(`${comp.name}: уже стрелял в этот ход.`);continue;}
    if(comp.weapon.link&&s.components.some(c=>c.weapon?.link===comp.weapon.link&&turn.fired.includes(c.uid))){lines.push(`${comp.name}: устройство уже стреляло другим профилем.`);continue;}
    if(comp.weapon.every&&s.lastFired?.[uid]!=null&&C().round-s.lastFired[uid]<comp.weapon.every){lines.push(`${comp.name}: «Тяжкий труд» — перезарядка, стреляет через ход.`);continue;}
    try{await strike(actor,s,comp,target,lines,rolls);turn.fired.push(uid);s.lastFired={...(s.lastFired||{}),[uid]:C().round};}catch(err){lines.push(err.message);}
    if(!S().tokens.get(targetTokenId)||shipState(target.actor)?.hulk)break;
  }
  await saveState(actor,s);
  await ChatMessage.create({speaker:ChatMessage.getSpeaker({actor}),rolls,content:`<div class="kor-space-chat"><h3>${esc(s.name)}: залп</h3>${lines.map(l=>`<p>${esc(l)}</p>`).join('')}</div>`});
}};
handlers.ram={owner:true,async run({actorId,targetTokenId}){
  const actor=game.actors.get(actorId),s=shipState(actor),turn=turnOf(s);
  if(!ownTurn(actor))throw new Error('Сейчас не ход этого корабля.');
  if(!turn.maneuvered||turn.fired.length||turn.rammed)throw new Error('Таран заменяет стрельбу после манёвра.');
  const me=S().tokens.find(t=>t.actorId===actorId),target=S().tokens.get(targetTokenId),t=shipState(target?.actor);
  if(!t)throw new Error('Выберите цель тарана (T).');
  if(cellDistance(cellOf(me),cellOf(target))>1||arcTo(cellOf(me),me.rotation,cellOf(target))!=='prow')throw new Error('Для тарана цель должна быть в 1 ПЕ прямо по курсу.');
  const live=liveStats(s),ramMod=(s.base.ramTest||0)-(hasHolofield(t)?40:0),test=await shipCheck(s,s.crewRating+live.manoeuvrability-20+ramMod,'Таран')(),lines=[`Таран: ${test.roll}/${test.target}${ramMod?` (${ramMod>0?'+':''}${ramMod})`:''} — ${test.success?'успех':'провал'}.`],rolls=[test.die];
  turn.rammed=true;
  if(test.success){
    const hit=await rollF(s.base.ramDie||RAM_DIE[s.hullClass]),back=await rollF('1d5');rolls.push(hit,back);
    let bonus=0;for(const c of s.components.filter(c=>c.state==='ok'&&(c.ramBonus||c.id==='armouredProw'))){const r=await rollF(c.ramBonus||'1d10');rolls.push(r);bonus+=r.total;lines.push(`${c.name}: +${r.total} к урону тарана.`);}
    const dmg=hit.total+s.base.prowArmour+bonus,self=back.total+t.base.armour;
    const r1=applyHullDamage(t,dmg);const r2=applyHullDamage(s,self);
    lines.push(`${t.name} получает ${dmg} урона (щиты не спасают), ${s.name} — ${self} в лоб.`);
    for(const [ship,res,tok] of [[t,r1,target],[s,r2,me]])if(res.crit){const c=await applyCrit(ship,res.crit,{roll:rollF,pick:l=>l[Math.floor(Math.random()*l.length)]});lines.push(`${ship.name}: крит ${c.value} «${c.name}».`,...c.lines);if(c.destroyed)await finishShip(tok,ship,c.destroyed,lines);}
    if(S().tokens.get(target.id))await saveState(target.actor,t);
  }
  if(S().tokens.get(me.id))await saveState(actor,s);
  await ChatMessage.create({speaker:ChatMessage.getSpeaker({actor}),rolls,content:`<div class="kor-space-chat"><h3>${esc(s.name)}: таран</h3>${lines.map(l=>`<p>${esc(l)}</p>`).join('')}</div>`});
}};
/** Длительное действие: пожарные команды (Командование −10 экипажа). */
handlers.extinguish={owner:true,async run({actorId}){
  const actor=game.actors.get(actorId),s=shipState(actor),turn=turnOf(s);
  if(!ownTurn(actor))throw new Error('Сейчас не ход этого корабля.');
  if(turn.extinguish)throw new Error('Пожарные команды уже работали в этот ход.');
  const burning=s.components.filter(c=>c.state==='fire');if(!burning.length)throw new Error('Пожаров нет.');
  const live=liveStats(s),test=await shipCheck(s,s.crewRating-10+live.threshold.command,'Тушение')();turn.extinguish=true;
  if(test.success)for(const c of burning)c.state='ok';
  await saveState(actor,s);
  await ChatMessage.create({speaker:ChatMessage.getSpeaker({actor}),rolls:[test.die],content:`<div class="kor-space-chat"><h3>${esc(s.name)}: тушение пожара</h3><p>Командование экипажа ${test.roll}/${test.target} — ${test.success?'пожар потушен':'огонь не сдаётся'}.</p></div>`});
}};
handlers.endTurn={owner:true,async run({actorId}){
  const actor=game.actors.get(actorId),s=shipState(actor);
  if(!ownTurn(actor))throw new Error('Сейчас не ход этого корабля.');
  if(!turnOf(s).maneuvered&&!s.hulk&&!s.boarding){await handlers.maneuver.run({actorId,input:{full:true,maneuver:'standard',turn:0}});}
  await C().nextTurn();
}};

// Начало хода корабля: уклонение заканчивается, необузданный пожар повреждает узел и распространяется.
Hooks.on('updateCombat',(combat,changes)=>{
  if(game.user.id!==primaryGM()?.id||!('turn' in changes||'round' in changes))return;
  return inScene(combat.scene||game.scenes?.get?.(combat.sceneId),()=>spaceTurnStart(combat)).catch(err=>console.error('Koronus space turn',err));
});
async function spaceTurnStart(combat){
  const actor=combat.combatant?.actor,s=shipState(actor);if(!s||s.hulk)return;
  const lines=[];delete s.effects.evasive;
  for(const k of ['aid','lock','sweat','flank'])delete s.effects[k];
  // «Экстренный прыжок»: возвращение из Варпа в начале своего хода.
  if(s.effects.warpJump&&combat.round>=s.effects.warpJump.returnRound){const j=s.effects.warpJump,me=tokenOf(actor.id);delete s.effects.warpJump;
    if(j.failed){s.escaped=true;await saveState(actor,s);if(me)await me.delete();const cb=C()?.combatants.find(c=>c.actorId===actor.id);if(cb)await cb.update({defeated:true});
      await say(`${s.name}: неточное возвращение`,[`Корабль вышел из Варпа далеко от боя: ${j.where} (бросок ${j.roll}).${j.incursion?' Ведущий бросает таблицу 2-8 «Вторжения из Варпа».':''}`]);return;}
    if(me){const gs=grid(),here={x:Math.round(j.x/gs),y:Math.round(j.y/gs)},clash=tokensOfScene().find(t=>t.id!==me.id&&!t.hidden&&cellDistance(cellOf(t),here)===0);
      await me.update({x:j.x,y:j.y,hidden:false},{koronusSpace:true});
      if(clash){const cs=shipState(clash.actor),out=[];await finishShip(clash,cs,'warp',out);await finishShip(me,s,'warp',out);await say('Экстренный прыжок',[`${s.name} вернулся из Варпа прямо в «${cs.name}» — оба корабля уничтожены взрывом взаимопроникновения.`,...out]);return;}
      lines.push('Корабль вернулся из Варпа на прежнее место.');}}
  for(const [k,msg] of [['psyShield','«Психический щит» рассеялся.'],['psyMask','«Пустотные миражи» развеялись.'],['psyTenebro','«Тёмный лабиринт» рассеялся.'],['psyControlled','Подчинённое орудие снова слушается своих.']])if(s.effects[k]&&combat.round>s.effects[k].untilRound){delete s.effects[k];lines.push(msg);}
  for(const k of ['navBoost','navDisrupt','navInterfere','navAugur'])if(s.effects[k]&&combat.round>s.effects[k].untilRound){delete s.effects[k];lines.push({navBoost:'«Перебор колоды» закончился.',navDisrupt:'Возмущения в Эмпиреях улеглись.',navInterfere:'Вмешательство Варпа рассеялось.',navAugur:'Ауспик снова в прежнем состоянии.'}[k]);}
  s.lastLoss=s.lossLog||{crew:0,morale:0};s.lossLog={crew:0,morale:0};
  for(const job of (s.repairs||[]).filter(j=>j.round<=combat.round)){const c=s.components.find(x=>x.uid===job.uid);if(c&&c.state!=='destroyed'){c.state='ok';lines.push(`Срочный ремонт завершён: «${c.name}».`);}if(c?.category==='augur')s.effects.sensors=false;}
  s.repairs=(s.repairs||[]).filter(j=>j.round>combat.round);
  for(const c of s.components.filter(c=>c.state==='fire')){
    if(c.fireKey===roundKey())continue;
    if(c.fireKey){c.state='damaged';const next=s.components.filter(x=>x.state==='ok'&&!['bridge'].includes(x.category));const n=next[Math.floor(Math.random()*next.length)];
      const cr=(await rollF('1d5')).total,mo=(await rollF('1d10')).total;loseCrewMorale(s,cr,mo);
      lines.push(`Пожар повредил «${c.name}»${n?` и перекинулся на «${n.name}»`:''}: экипаж −${cr}, дух −${mo}.`);if(n){n.state='fire';n.fireKey=roundKey();}}
    else c.fireKey=roundKey();
  }
  for(const h of turnStartHooks){try{await h({combat,actor,s,lines});}catch(err){console.error('Koronus space turn hook',err);}}
  await saveState(actor,s);
  if(lines.length)await say(`${s.name}: начало хода`,lines);
}

// ---------- абордаж ----------
const tokenOf=actorId=>S().tokens.find(t=>t.actorId===actorId);
async function opposed(a,b,ta,tb){
  const ra=await rollF('1d100'),rb=await rollF('1d100');
  const ok=x=>passed(x.target,x.roll);
  const A={roll:ra.total,target:ta.target},B={roll:rb.total,target:tb.target};
  A.success=ok(A);B.success=ok(B);A.degrees=A.success?Math.max(0,degrees(A.target,A.roll)):0;B.degrees=B.success?Math.max(0,degrees(B.target,B.roll)):0;
  const win=A.success&&(!B.success||A.degrees>B.degrees)?'a':B.success&&(!A.success||B.degrees>A.degrees)?'b':null;
  return {A,B,win,rolls:[ra,rb]};
}
handlers.board={owner:true,async run({actorId,targetTokenId}){
  const actor=game.actors.get(actorId),s=shipState(actor),turn=turnOf(s);
  if(!ownTurn(actor))throw new Error('Сейчас не ход этого корабля.');
  if(!turn.maneuvered||turn.fired.length||turn.rammed||s.boarding)throw new Error('Абордаж заменяет стрельбу после манёвра.');
  const me=tokenOf(actorId),target=S().tokens.get(targetTokenId),t=shipState(target?.actor);
  if(!t||t.side===s.side)throw new Error('Выберите вражеский корабль (T).');
  if(cellDistance(cellOf(me),cellOf(target))>1)throw new Error('Для абордажа цель должна быть в 1 ПЕ.');
  const live=liveStats(s);if(live.threshold.noBoarding)throw new Error('Экипаж слишком мал или деморализован для абордажа.');
  const test=await shipCheck(s,s.crewRating+live.manoeuvrability-20,'Абордаж')();turn.boarded=true;
  if(test.success){s.boarding={with:target.actorId};t.boarding={with:actorId};s.boardingRole='attacker';t.boardingRole='defender';await saveState(target.actor,t);}
  await saveState(actor,s);
  await ChatMessage.create({speaker:ChatMessage.getSpeaker({actor}),rolls:[test.die],content:`<div class="kor-space-chat"><h3>${esc(s.name)}: абордаж</h3><p>Пилотирование ${test.roll}/${test.target} — ${test.success?`корабли сцеплены с ${esc(t.name)}. Схватка — в конце каждого раунда; маневрировать и стрелять сцепленные корабли не могут.`:'сцепиться не удалось'}.</p></div>`});
}};
handlers.breakFree={owner:true,async run({actorId}){
  const actor=game.actors.get(actorId),s=shipState(actor),turn=turnOf(s);
  if(!ownTurn(actor)||!s.boarding)throw new Error('Расцепиться можно в свой ход, если корабль сцеплен.');
  if(turn.breakTried)throw new Error('Попытка уже была в этом ходу.');
  turn.breakTried=true;const live=liveStats(s),test=await shipCheck(s,s.crewRating+live.manoeuvrability-20,'Расцепиться')();
  const other=game.actors.get(s.boarding.with),o=shipState(other);
  if(test.success){delete s.boarding;delete s.effects.breakPenalty;if(o){delete o.boarding;await saveState(other,o);}}else s.effects.breakPenalty=-20;
  await saveState(actor,s);
  await ChatMessage.create({speaker:ChatMessage.getSpeaker({actor}),rolls:[test.die],content:`<div class="kor-space-chat"><h3>${esc(s.name)}: расцепиться</h3><p>${test.roll}/${test.target} — ${test.success?'корабли расцепились':'не удалось: −20 к следующему тесту Командования'}.</p></div>`});
}};
handlers.boardingMode={owner:true,async run({actorId,mode}){const actor=game.actors.get(actorId),s=shipState(actor);s.boardingMode=mode==='hull'?'hull':'crew';await saveState(actor,s);}};
/** Схватка абордажа в конце раунда: состязательное Командование, потери, проверка духа проигравшего. */
async function resolveBoardings(){
  const done=new Set();
  for(const t of tokensOfScene()){
    const a=t.actor,s=shipState(a);if(!s?.boarding||done.has(a.id))continue;
    const b=game.actors.get(s.boarding.with),o=shipState(b);if(!o){delete s.boarding;await saveState(a,s);continue;}
    done.add(a.id);done.add(b.id);
    const ta=boardingTarget(s,o,{defender:s.boardingRole==='defender'}),tb=boardingTarget(o,s,{defender:o.boardingRole==='defender'});
    const r=await opposed(s,o,ta,tb),lines=[`${s.name}: Командование ${r.A.roll}/${ta.target}${ta.mods.map(([n,v])=>` ${v>0?'+':''}${v} (${n})`).join('')} — ${r.A.success?`${r.A.degrees} ст.`:'провал'}.`,
      `${o.name}: Командование ${r.B.roll}/${tb.target}${tb.mods.map(([n,v])=>` ${v>0?'+':''}${v} (${n})`).join('')} — ${r.B.success?`${r.B.degrees} ст.`:'провал'}.`];
    delete s.effects.breakPenalty;delete o.effects.breakPenalty;
    if(r.win){
      const [W,L,wr]=r.win==='a'?[s,o,r.A]:[o,s,r.B],n=Math.max(1,wr.degrees),rolls=[];
      if(W.boardingMode==='hull'){const res=applyHullDamage(L,n);lines.push(`${W.name} побеждает: подрывные заряды — ${n} урона прочности ${L.name}.`);if(res.crit)lines.push(`Урон по полуразрушенному кораблю: ведущий применяет критическое попадание ${res.crit}.`);}
      else{let cr=0,mo=0;for(let i=0;i<n;i++){cr+=(await rollF('1d5')).total;mo+=(await rollF('1d5')).total;}loseCrewMorale(L,cr,mo);lines.push(`${W.name} побеждает: ${L.name} теряет ${cr}% экипажа и ${mo} духа.`);}
      const check=await rollF('1d100');
      if(check.total>L.morale){L.captured=true;delete L.boarding;delete W.boarding;lines.push(`${L.name}: проверка духа ${check.total} > ${L.morale} — экипаж сдаётся! Корабль захвачен.`);
        const lt=tokenOf(L===s?a.id:b.id);if(lt){await lt.update({alpha:0.45},{koronusSpace:true});const cb=C()?.combatants.find(c=>c.actorId===lt.actorId);if(cb)await cb.update({defeated:true});}}
      else lines.push(`${L.name}: проверка духа ${check.total} ≤ ${L.morale} — сражаются дальше.`);
    }else lines.push('Ни одна сторона не взяла верх.');
    await saveState(a,s);await saveState(b,o);
    await ChatMessage.create({rolls:r.rolls,content:`<div class="kor-space-chat"><h3>Абордаж: ${esc(s.name)} — ${esc(o.name)}</h3>${lines.map(l=>`<p>${esc(l)}</p>`).join('')}</div>`});
  }
}
Hooks.on('updateCombat',(combat,changes)=>{
  if(game.user.id!==primaryGM()?.id||!('round' in changes))return;
  return inScene(combat.scene||game.scenes?.get?.(combat.sceneId),async()=>{if(!battleOf())return;await resolveBoardings();await resolveEscapes(combat.round);}).catch(err=>console.error('Koronus space round',err));
});
// ---------- Побег: корабль готовит прыжок N раундов (по классу корпуса) и уходит из боя ----------
handlers.escape={owner:true,async run({actorId,cancel}){
  const actor=game.actors.get(actorId),s=shipState(actor);if(!s||s.hulk)throw new Error('Корабль не может бежать.');
  if(battleOf()?.state!=='active'||!C()?.started)throw new Error('Побег объявляется в идущем бою.');
  if(cancel){delete s.escaping;await saveState(actor,s);return say('Побег отменён',[`${s.name} остаётся в бою.`]);}
  if(s.boarding)throw new Error('Корабль сцеплен абордажем — сначала расцепитесь.');
  const {warpPowerMultiplier}=await import('../strategy/relation-effects.mjs'),mul=warpPowerMultiplier(game.journal.get(s.journalId)?.getFlag(MOD,'data')||{});
  const n=Math.max(1,Math.ceil(escapeTurns(s.hullClass)/mul));s.escaping={declared:C().round,round:C().round+n,choir:mul>1};await saveState(actor,s);
  await say('Побег',[`${s.name} готовит прыжок: уйдёт из боя в начале раунда ${s.escaping.round} (${n} ход. подготовки). Пока корабль на поле, по нему можно стрелять.`]);
}};
async function resolveEscapes(round){
  const lines=[];
  for(const t of tokensOfScene()){const s=shipState(t.actor);if(!s?.escaping||s.hulk||s.lost||s.escaped)continue;
    if(s.boarding){lines.push(`${s.name}: прыжок сорван абордажем.`);delete s.escaping;await saveState(t.actor,s);continue;}
    if(round<s.escaping.round)continue;
    // «Возмущения в Эмпиреях»: варп вокруг корабля навигатора бурлит — прыжок через бурю.
    const storm=tokensOfScene().map(x=>({t:x,st:shipState(x.actor)})).find(x=>x.t.id!==t.id&&x.st?.effects?.navDisrupt&&round<=x.st.effects.navDisrupt.untilRound+1&&cellDistance(cellOf(x.t),cellOf(t))<=x.st.effects.navDisrupt.radius);
    if(storm){const d=storm.st.effects.navDisrupt,live=liveStats(s),test=await shipCheck(s,s.crewRating+live.manoeuvrability-10*d.dos,'Прыжок через возмущения Варпа')();
      if(!test.success){const dmg=d.rank===1?1:(await rollF(d.rank===2?'1d5':`1d5+${d.dos}`)).total;s.hull=Math.max(0,s.hull-dmg);s.escaping.round=round+1;await saveState(t.actor,s);
        lines.push(`${s.name}: прыжок через возмущения Варпа (${d.by}) провален (${test.roll}/${test.target}) — ${dmg} урона корпусу без брони и щитов, прыжок отложен на раунд.`);continue;}
      lines.push(`${s.name}: прорвался через возмущения Варпа (${test.roll}/${test.target}).`);}
    s.escaped=true;delete s.escaping;await saveState(t.actor,s);
    const cb=C()?.combatants.find(c=>c.actorId===t.actorId);if(cb)await cb.update({defeated:true});
    await t.delete();lines.push(`${s.name} ушёл в варп и покинул бой.`);}
  if(lines.length)await say('Побег из боя',lines);
}

// ---------- «Ударил-отступил»: схватка после успешной высадки (баркасы, абордажные торпеды, челноки) ----------
async function raid(s,target,lines,rolls,{crit,bonus=0,label='Схватка'}={}){
  const t=shipState(target.actor);if(!t)return;
  const ta=hitRunTarget(s,t);if(bonus){ta.mods.push(['высадившийся десант',bonus]);ta.target+=bonus;}
  const tb=hitRunDefence(t),r=await opposed(s,t,ta,tb);rolls.push(...r.rolls);
  lines.push(`${label}: ${s.name} ${r.A.roll}/${ta.target}${ta.mods.map(([n,v])=>` ${v>0?'+':''}${v} (${n})`).join('')} — ${r.A.success?`${r.A.degrees} ст.`:'провал'}; ${t.name} ${r.B.roll}/${tb.target} — ${r.B.success?`${r.B.degrees} ст.`:'провал'}.`);
  if(r.win==='a'){
    const servitors=s.components.some(c=>c.id==='murderServitors'&&c.state==='ok');
    const options=servitors?[Math.min(6,Math.max(1,Number(crit)||6))]:[(await rollF('1d5')).total,(await rollF('1d5')).total];
    const value=Math.max(...options),res=await applyCrit(t,value,{roll:rollF,pick:l=>l[Math.floor(Math.random()*l.length)]});
    const hullLoss=applyHullDamage(t,r.A.degrees);
    lines.push(`Диверсия удалась: ${servitors?'сервиторы-убийцы выбирают':'броски'} ${options.join(' и ')} → крит ${value} «${CRITS[value]||res.name}».`,...res.lines,`${t.name} теряет ${r.A.degrees} прочности.`);
    if(res.destroyed)await finishShip(target,t,res.destroyed,lines);
    if(hullLoss.crit)lines.push(`Урон по полуразрушенному кораблю: ведущий применяет критическое попадание ${hullLoss.crit}.`);
  }else lines.push('Отряду пришлось отступить.');
  if(S().tokens.get(target.id))await saveState(target.actor,t);
}
/** Расширения длительных действий и начала хода (торпеды, авиация, мины — ordnance-runtime.mjs). */
export const extendedExtra={};
export const turnStartHooks=[];
export const finishHooks=[];

// ---------- длительные действия ----------
handlers.extended={owner:true,async run({actorId,action,skill,param={}},user){
  const actor=game.actors.get(actorId),s=shipState(actor),def=EXTENDED[action];
  if(!def)throw new Error('Неизвестное длительное действие.');
  if(!ownTurn(actor))throw new Error('Сейчас не ход этого корабля.');
  const turn=turnOf(s);turn.extended??=[];
  if(turn.extended.includes(action))throw new Error(`«${def.label}» уже выполнялось в этот ход.`);
  if(def.beforeManeuver&&turn.maneuvered)throw new Error(`«${def.label}» выполняется до манёвра.`);
  if(def.needs&&!s.components.some(c=>c.state==='ok'&&(c.weapon?.kind===def.needs||c[def.needs])))throw new Error(`«${def.label}»: на корабле нет подходящего рабочего узла.`);
  if(def.auto)return extendedExtra[action]?.({actor,s,test:{success:true,degrees:0},param,lines:[],rolls:[],user,auto:true,turn});
  const live=liveStats(s),me=tokenOf(actorId),target=param.targetTokenId?S().tokens.get(param.targetTokenId):null,t=shipState(target?.actor);
  if(def.target&&!t)throw new Error('Выберите цель клавишей T.');
  const dist=t?cellDistance(cellOf(me),cellOf(target)):0;
  if(action==='focusedAugury'&&dist>20)throw new Error('Точечные ауспиции — цель в 20 ПЕ.');
  if(action==='hitRun'&&dist>5)throw new Error('«Ударил-отступил» — цель в 5 ПЕ.');
  const base=Number.isFinite(Number(skill))&&skill!==''&&skill!=null?Number(skill):s.crewRating;
  let mod=def.mod+(def.detection?live.detection:0)+(/Командование/.test(def.skill)?commandBonus(s):0);
  if(action==='prepareSquadrons'&&s.components.some(c=>c.id==='airMarshalBridge'&&c.state==='ok'))mod+=5;
  if(action==='hitRun')mod-=10*(t.base.turrets||0);
  if(t&&def.detection&&hasHolofield(t))mod-=30;
  if(def.detection&&s.zoneMods?.augur)mod+=s.zoneMods.augur;
  const test=await shipCheck(s,base+mod,def.label)(),lines=[`${def.label}: ${def.skill} ${base}${mod?` ${mod>0?'+':''}${mod}`:''} = ${test.target}; бросок ${test.roll} — ${test.success?`успех (${test.degrees} ст.)`:'провал'}.`],rolls=[test.die];
  const failDeg=test.success?0:Math.max(0,degrees(test.roll,test.target));
  turn.extended.push(action);
  lines.push(...extendedOutcome(s,action,test,param));
  let whisper=null;
  if(action==='emergencyRepair'&&test.success){const c=s.components.find(x=>x.uid===param.component&&['damaged','unpowered','depressurised'].includes(x.state));
    if(!c)lines.push('Выберите повреждённый, обесточенный или разгерметизированный узел.');else{const d=(await rollF('1d5')).total,n=Math.max(1,d-test.degrees);s.repairs=[...(s.repairs||[]),{uid:c.uid,round:C().round+n}];lines.push(`«${c.name}» будет починен через ${n} ход(а).`);}}
  if(action==='flankSpeed'&&failDeg>=2){s.effects.engines='half';lines.push('Перенапряжение: критическое попадание «Отказ двигателей» — скорость вдвое ниже.');}
  if(action==='disinformation'&&test.success){let v=0;for(let i=0;i<Math.max(1,test.degrees);i++)v+=(await rollF('1d5')).total;s.morale=Math.min(100,s.morale+v);lines.push(`Боевой дух +${v} до конца боя.`);}
  if(action==='activeAugury'&&test.success){const r=20+5*test.degrees,found=tokensOfScene().filter(x=>x.actorId!==actorId&&cellDistance(cellOf(me),cellOf(x))<=r).map(x=>`${shipState(x.actor).name} (${cellDistance(cellOf(me),cellOf(x))} ПЕ)`);
    whisper=`Ауспиции на ${r} ПЕ: ${found.join(', ')||'кораблей нет'}.`;}
  if(action==='focusedAugury'&&test.success){const tiers=t.components.filter(c=>{const essential=['drive','warp','gellar','bridge','life','quarters'].includes(c.category);
      if(test.degrees>=3)return true;if(test.degrees>=2)return essential||['augur','shields','macro','lance'].includes(c.category)||c.weapon;if(test.degrees>=1)return essential||c.weapon;return essential;});
    whisper=`${t.name}: ${tiers.map(c=>`${c.name}${c.state!=='ok'?` (${c.state})`:''}`).join('; ')}. Прочность ${t.hull}/${t.base.maxHull}.`;}
  if(action==='jam'&&test.success)lines.push(`${t.name} лишён вокс-связи с другими кораблями (дистанция действия ${10+test.degrees} ПЕ).`);
  if(action==='hail')lines.push('Переговоры ведутся социальными умениями; исход определяет ведущий.');
  if(action==='hitRun'){
    if(!test.success){lines.push(failDeg>=4?'Абордажное судно подбито! Судьбу отряда решает ведущий.':'Отряд вынужден вернуться на корабль.');}
    else await raid(s,target,lines,rolls,{crit:param.crit});
  }
  if(extendedExtra[action]){const extraWhisper=await extendedExtra[action]({actor,s,test,param,lines,rolls,user,me,target,t});if(extraWhisper)whisper=extraWhisper;}
  await saveState(actor,s);
  await ChatMessage.create({speaker:ChatMessage.getSpeaker({actor}),rolls,content:`<div class="kor-space-chat"><h3>${esc(s.name)}: ${esc(def.label)}</h3>${lines.map(l=>`<p>${esc(l)}</p>`).join('')}</div>`});
  if(whisper)await ChatMessage.create({whisper:[user.id,...game.users.filter(u=>u.isGM).map(u=>u.id)],content:`<div class="kor-space-chat"><h3>${esc(def.label)}</h3><p>${esc(whisper)}</p></div>`});
}};

// ---------- итоги ----------
/** Боезапас для записи в армию: торпеды в погребах и аппаратах, нова-снаряды, мины, авиакрыло, одноразовые узлы. */
export function munitions(s){
  const ammo={},loaded={},wing={},consumed={};
  for(const c of s.components){
    if(c.weapon?.kind==='torpedo'){ammo[c.uid]=c.stock;loaded[c.uid]=c.loaded;}
    if(c.weapon?.kind==='nova'||c.mines)ammo[c.uid]=c.stock;
    if(c.weapon?.kind==='bay')wing[c.uid]={craft:c.craft,squadrons:c.squadrons,half:c.half||0};
    if(c.oneShot&&c.used)consumed[c.uid]=true;
  }
  return {ammo,loaded,wing,consumed};
}
handlers.finish={gm:true,async run({winner=''}={}){
  const battle=battleOf();if(!battle)throw new Error('Битвы нет.');
  const actors=game.actors.filter(a=>isSpaceShip(a)&&battle.sides[shipState(a).side]?.journalId===shipState(a).journalId);
  const byJournal={};for(const a of actors)(byJournal[shipState(a).journalId]??=[]).push(a);
  const report=[];
  for(const [jid,list] of Object.entries(byJournal)){
    const journal=game.journal.get(jid);if(!journal)continue;
    const data=foundry.utils.deepClone(journal.getFlag(MOD,'data'));
    let lost=0,hulks=0,fled=0;
    for(const a of list){const s=shipState(a);
      if(s.escaped&&winner!==s.side){const ship=(data.shipyard?.ships||[]).find(x=>x.id===s.shipId);applyBattleState(data,s.shipId,{hull:s.hull,crew:s.crew,morale:s.morale,crippled:s.crippled,hulk:false,components:componentStates(s),...munitions(s)});if(ship){ship.fleetId=null;ship.transit=null;}fled++;continue;}
      if(s.lost||s.captured){applyBattleState(data,s.shipId,{lost:true,reason:s.captured?'захвачен абордажем':s.lost==='warp'?'взрыв варп-двигателя':'взрыв плазменных двигателей'});lost++;continue;}
      applyBattleState(data,s.shipId,{hull:s.hull,crew:s.crew,morale:s.morale,crippled:s.crippled,hulk:s.hulk,components:componentStates(s),...munitions(s)});if(s.hulk)hulks++;}
    data.chronicles=[{id:foundry.utils.randomID(),text:`Космическая битва: кораблей ${list.length}, уничтожено ${lost}, остовов ${hulks}${fled?`, бежали в резерв ${fled}`:''}.`,author:'Ведущий',at:new Date().toLocaleString('ru-RU')},...(data.chronicles||[])];
    await journal.setFlag(MOD,'data',data);report.push(`${journal.name}: уничтожено ${lost}, остовов ${hulks}${fled?`, бежавшие корабли (${fled}) ушли в резерв`:''}.`);
  }
  for(const h of finishHooks){try{await h({battle,report,winner});}catch(err){console.error('Koronus space finish hook',err);}}
  if(C()?.scene?.id===S().id)await C().delete();
  const ids=new Set(actors.map(a=>a.id));
  await S().deleteEmbeddedDocuments('Token',S().tokens.filter(t=>ids.has(t.actorId)).map(t=>t.id));
  await Actor.deleteDocuments([...ids]);
  {const {removeIfEmpty,PATHS}=await import('../core/folders.mjs');await removeIfEmpty('Actor',PATHS.spaceBattle(S().name));}
  await S().unsetFlag(MOD,SCENE);
  await say('Космическая битва завершена',[...report,'Состояние кораблей записано в армии фракций. Остовы остаются в армиях до решения ведущего.']);
}};

// Перемещение кораблей в бою — только манёвром.
Hooks.on('preUpdateToken',(doc,changes,options,userId)=>{
  if(options?.koronusSpace||!isSpaceShip(doc.actor))return;
  if(!('x' in changes||'y' in changes||'rotation' in changes))return;
  const b=battleOf(doc.parent);if(!b)return;
  const user=game.users.get(userId);
  if(b.state==='active'&&!user?.isGM){if(userId===game.user.id)ui.notifications.warn('В бою корабль движется только манёвром из панели космической битвы.');return false;}
  if(b.state==='deploy'&&!user?.isGM&&shipState(doc.actor)?.side){
    const cols=Math.floor(doc.parent.width/doc.parent.grid.size),x=Math.round((changes.x??doc.x)/doc.parent.grid.size);
    const third=Math.floor(cols/3),side=shipState(doc.actor).side;
    if(side==='a'&&x>third||side==='b'&&x<cols-third-1){if(userId===game.user.id)ui.notifications.warn('Расставляйте корабли в своей трети карты.');return false;}
  }
});
export {liveStats,weaponArcs,arcTo,cellDistance,cellOf,MANEUVERS,HULL_BY_ID};
/** Внутренний интерфейс для модулей торпед и авиации. */
export const spaceApi={zoneRange,refreshZones,refreshAllZones,zonesOf,handlers,rollF,say,esc,saveState,turnOf,ownTurn,shipCheck,finishShip,tokensOfScene,tokenOf,roundKey,opposed,raid,flickerFails,grid,primaryGM,MOD};
