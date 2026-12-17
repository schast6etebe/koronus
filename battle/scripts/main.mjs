import {partOn} from '../../core/parts.mjs';
import {gmMode,gmManual} from '../../gm/permissions.mjs';
import {fireStyle,sparks,moveTrail,clearTrails} from './combat-fx.mjs';
import {tacticalTokenClass} from './drag.mjs';
import {assigned,modifier,openTalents} from '../../core/talents.mjs';
import {
  EQUIPMENT, TECHNOLOGY, MOVEMENT, FACTIONS, UNIT_TYPES, clamp,
  makeUnit, lossTier, scaledDamage, finalDamage, cellsBetween, moveLimit,
  getTurnState, canMerge, activeUpgradesAfterOrkMerge, armorShrugs, gaussBreaks, isWalker, walkerArmorMod,
  initiativeResult, sideForFaction, zoneTotals,
  maxMorale, currentMorale, moraleRetreat, reactionReady, suppressionPenalty, unitBaseArmor
} from './rules.mjs';
import {cubeDistance,roundCube} from './hex.mjs';
import {sameCube,rectanglesOverlap} from './occupancy.mjs';
import {cargoOf,freeSeats,embarkError,capacityOf,BAIL_OUT_DIE} from './transport.mjs';
import {HEX_DIRECTIONS,findHexPath,lineObstructed,coverArmor,COVER_STRENGTHS,COVER_ARCS} from './terrain.mjs';
import * as OMEN from './omens.mjs';
import {abilityOf,attacksPerTurn,auraFor} from './unique-abilities.mjs';
import {S,viewing,sceneGrid,sceneDims,inScene,inSceneSync} from '../../core/scene-context.mjs';
import {RT_ROSTER, ALL_ROSTER, ALL_ROSTER_BY_ID, ORK_ROSTER_CLASSES, ROSTER_CLASSES, templatesForFaction, hpFromPersonnel, templateToUnit,
  parseBatchCount, squadBatchName} from './roster.mjs';
import {ringForFaction} from './token-rings.mjs';
import {drawShot} from './visual-effects.mjs';
import {restoreTokenSelection, selectTacticalToken} from './selection.mjs';
import {isMeleeWeapon} from './visual-effects.mjs';
import {CHAOS_GODS,getChaosFactionState,canRecruit,validateBlessing,blessingEffect,grantBlessing,absorbDamage,blessingName} from './chaos.mjs';
import {mechEffects} from './mechanicus.mjs';
import {gasCheck,TELEPORT_RANGE,gearLabel,gearProfile,stealthMoveLimit,markBonus,mergeOrkGear,SCOUT_RANGE,placedMarkLevel,markLevel,healAmount,isInfantryKind,apMax,BANNER_RANGE,BANNER_MORALE,BANNER_COOLDOWN} from './army-gear.mjs';
import * as BF from './battlefield.mjs';
import {secondaryUnit,secondaryWeapon} from './vehicle-weapons.mjs';
import {weaponProfile,weaponPen,rollWeapon,strikeMods,hitEffects,blastCells,fragSplash,findWeapon,WEAPONS,FEATURES} from './army-weapons.mjs';
const MARK_TEXT={1:'+1 урон отрядам с дальностью 5+',2:'+1 урон отрядам с дальностью 4+',3:'+2 урона отрядам с дальностью 4+',4:'+2 урона отрядам с дальностью 3+'};
import {ORK_UPGRADES,ORK_CATEGORIES,ORK_UPGRADE_BY_ID,getOrkFactionState,orkEffects,orkUpgradeLabel,usedOrkSlots,upgradeAvailability,grantOrkUpgrade} from './ork.mjs';

const MOD = 'koronus';
const { ApplicationV2, HandlebarsApplicationMixin, DialogV2 } = foundry.applications.api;
let panel = null;
const html = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fail = message => ui.notifications.warn(`Galactic Warfare: ${message}`);
const notice = message => ui.notifications.info(`Galactic Warfare: ${message}`);
// Значки (единый стиль): сторон — webp для династий и нейтральных, у орков и Хаоса пока старые svg.
const FACTION_WEBP=new Set(['rt1','rt2','rt3','neutral','orks','chaos']);
const factionIcon=f=>{const k=f||'neutral';return `systems/koronus/battle/assets/factions/${k}.${FACTION_WEBP.has(k)?'webp':'svg'}`;};
const SQUAD_ICONS=new Set(['systems/koronus/battle/assets/squad.svg','systems/koronus/battle/assets/squad.webp']);
const isTactical = actor => Boolean(actor?.getFlag?.(MOD, 'unit'));
const displayIcon = actor => {
  if(!actor) return `systems/koronus/battle/assets/squad.webp`;
  if(actor.img && !SQUAD_ICONS.has(actor.img)) return actor.img;
  const kind=getUnit(actor)?.kind || 'infantry';
  const icon=['infantry','lightInfantry','heavyInfantry'].includes(kind)?'infantry':kind==='artillery'?'artillery':'vehicle';
  return `systems/koronus/battle/assets/units/${icon}.webp`;
};
const getUnit = actor => actor?.getFlag?.(MOD, 'unit') || null;
const chaosState = () => getChaosFactionState(game);
const orkState = () => {const st=getOrkFactionState(game);OMEN.setWaaaghLevel(st?.level||0);return st;};
// Earned upgrades persist even when the WAAAGH! unlock level later decreases.
const orkBonus = u => {const o=orkEffects(u,3),m=mechEffects(u);return {...o,damage:o.damage+m.damage,armor:o.armor+m.armor,movement:o.movement+m.movement,range:o.range+m.range,penetration:o.penetration+m.penetration};};
// Оружие отряда: особенности каталога + качество, модификации, боеприпасы (кэш по составу).
const WP_CACHE=new Map();
const wpOf=u=>{const k=JSON.stringify([u?.weapon?.name,u?.weapon?.range,u?.weapon?.features,u?.kind,u?.baseGear,u?.gear,u?.improvements]);
  let h=WP_CACHE.get(k);if(!h){h=weaponProfile(u);if(WP_CACHE.size>300)WP_CACHE.clear();WP_CACHE.set(k,h);}return h;};
const baseRange = u => Math.max(0,(Number(u?.weapon?.range)||0)+(isMeleeWeapon(u?.weapon)?0:Number(abAura(u).range)||0)+orkBonus(u).range+(isMeleeWeapon(u?.weapon)?0:modifier(u?.talents,'range')+wpOf(u).rangeBonus+gearProfile(u).range+(u?.secondaryIndex==null?gearProfile(u).mainRange:0)));
// Погода поля боя: пыльная буря −2, ветер −1 при дальности 6+ (не ниже 1; ближний бой не меняется).
const actualRange = u => gearProfile(u).voidDrill?baseRange(u):BF.weatherRange(baseRange(u), fieldWeather(), isMeleeWeapon(u?.weapon)); // «Пустотная выучка»: погода не мешает
const actualPenetration = u => weaponPen((Number(u?.weapon?.penetration)||0)+orkBonus(u).penetration+gearProfile(u).pen+(u?.secondaryIndex==null?gearProfile(u).mainPen:0),wpOf(u));
function effectiveAbsorption(unit,damage){
  if(unit?.faction!=='orks')return absorbDamage(unit,damage);
  const value=Math.max(0,Math.floor(Number(damage)||0));
  const ward=Math.max(0,Math.min(orkBonus(unit).wardMax,Number(unit.orkWardHp)||0));
  const wardSpent=Math.min(value,ward);
  const hpLost=Math.min(Math.max(0,Number(unit.hp)||0),value-wardSpent);
  return {wardSpent,hpLost,wardAfter:ward-wardSpent,hpAfter:Math.max(0,Number(unit.hp||0)-hpLost)};
}
const canRecruitTemplate=t => t?.tier ? canRecruit(t,chaosState()) : true;
const actualMovement=u => Math.max(0,(Number(u?.movement)||0)+blessingEffect(u).movement+orkBonus(u).movement+modifier(u?.talents,'move')+OMEN.omenMove(u,getRound())+gearProfile(u).move-(u?.fx?.slowNow?1:0)+(u&&!isInfantryKind(u.kind)&&!hasOrkUp(u,'angry-engine')&&!gearProfile(u).roughTerrain?(BF.WEATHER[fieldWeather()].vehicleMove||0):0));
// «Уязвимость»: −1 к броне за степень, до конца следующего хода отряда (самопочинка техники).
const vulnerability=u=>u?.vulnerable&&Number(u.vulnerable.untilRound)>=getRound()?Number(u.vulnerable.level)||0:0;
// Броня пехоты = значение брони-предмета (как в книге); без предмета — старое значение шаблона. Техника — своя броня.
const abAura=u=>u?.fx?.abilityAura||{};
/** Потолок лечения в бою: не выше хитов на начало боя (битая пехота не встаёт до полного за бой). */
const healCap=u=>u?.startHp?.b&&u.startHp.b===battleId()?Math.min(Number(u.maxHp)||0,Number(u.startHp.hp)||0):Number(u?.maxHp)||0;
const baseArmor=u=>{const v=gearProfile(u).armorValue;return v!=null&&isInfantryKind(u?.kind)?v:(Number(u?.armor)||0);};
const actualArmor=u => Math.max(0,baseArmor(u)+(abilityOf(u)?.armor||0)+(Number(abAura(u).armor)||0)+walkerArmorMod(u)+blessingEffect(u).armor+orkBonus(u).armor+modifier(u?.talents,'armor')+gearProfile(u).armor+(Number(u?.fx?.bannerArmor)||0)-vulnerability(u));
const actualDamageBonus=u => (Number(u?.weapon?.bonus)||0)+(Number(abAura(u).damage)||0)+wpOf(u).damageBonus+orkBonus(u).damage+modifier(u?.talents,isMeleeWeapon(u?.weapon)?'melee':'ranged');
const actualWard=u => u?.faction==='orks'?
  Math.max(0,Math.min(orkBonus(u).wardMax,Number(u?.orkWardHp)||0)):
  Math.max(0,Math.min(blessingEffect(u).wardMax,Number(u?.chaosWardHp)||0));

// --- Снаряжение армии: невидимость, обнаружение, метки (battle/scripts/army-gear.mjs) ---
const stealthFlag = t => (t?.document||t)?.getFlag?.(MOD,'stealth') || null;
const isStealthed = t => Boolean(stealthFlag(t)?.on);
/** Невидимый вражеский отряд не виден этому пользователю (ведущему и владельцу — виден полупрозрачным). */
const hiddenForMe = t => isStealthed(t) && !game.user.isGM && !(t?.isOwner ?? t?.document?.isOwner);
const hexGrid = () => sceneGrid()?.isHexagonal ? sceneGrid() : null;
const gridSize = () => sceneGrid()?.size || S()?.grid?.size || 100;
const pixelCentre = (doc) => ({x:doc.x+(doc.width||1)*(sceneGrid()?.sizeX||gridSize())/2, y:doc.y+(doc.height||1)*(sceneGrid()?.sizeY||gridSize())/2});
const hexAt = (point) => roundCube(hexGrid().pointToCube(point));
const hexPosition = (cube) => {const grid=hexGrid(),offset=grid.cubeToOffset(cube);return grid.getTopLeftPoint(offset);};
function tokenCellDistance(a,b){
  const aa=a?.document||a,bb=b?.document||b;
  if(hexGrid())return cubeDistance(hexAt(pixelCentre(aa)),hexAt(pixelCentre(bb)));
  const pa=pixelCentre(aa),pb=pixelCentre(bb);
  return cellsBetween(pa.x,pa.y,pb.x,pb.y,gridSize());
}

/** No allied or hostile tactical token may share an occupied hex during a battle.
 * The conservative bounding test also handles 2x2+ vehicles.
 */
function occupiedAt(doc,position,{ignoreSelf=true}={}){
  const scene=S();if(!scene)return false;
  const movingCenter=pixelCentre({width:doc.width,height:doc.height,...position});
  const movingCube=hexGrid()?hexAt(movingCenter):null;
  const sx=sceneGrid()?.sizeX||gridSize(),sy=sceneGrid()?.sizeY||gridSize();
  const movingRect={x:position.x,y:position.y,w:(doc.width||1)*sx,h:(doc.height||1)*sy};
  for(const other of scene.tokens||[]){
    if(ignoreSelf && other.id===doc.id)continue;
    if(!other.actorId)continue;
    if(hexGrid() && Number(doc.width||1)<=1 && Number(doc.height||1)<=1 && Number(other.width||1)<=1 && Number(other.height||1)<=1){
      if(sameCube(movingCube,hexAt(pixelCentre(other))))return true;
      continue;
    }
    const otherRect={x:other.x,y:other.y,w:(other.width||1)*sx,h:(other.height||1)*sy};
    if(rectanglesOverlap(movingRect,otherRect,hexGrid()?Math.min(sx,sy)*.10:1))return true;
  }
  return false;
}
// Foundry v14/system token names can sometimes be non-primitive objects.
// The tactical actor has a stable human-readable name; never stringify a data object.
const tokenLabel = token => {
  const actorName=token?.actor?.name;
  if(typeof actorName==='string' && actorName.trim() && actorName!=='[object Object]') return actorName;
  const docName=token?.document?.name;
  if(typeof docName==='string' && docName.trim() && docName!=='[object Object]') return docName;
  return 'Отряд';
};
const isSceneActive = () => Boolean(S()?.getFlag(MOD, 'battleActive'));
const getRound = () => Number(S()?.getFlag(MOD, 'round') || 1);
const getSetup = () => S()?.getFlag?.(MOD, 'battleSetup') || null;
const sideOf = faction => sideForFaction(getSetup(), faction);
const factionAllowed = faction => !getSetup() || Boolean(sideOf(faction));
const battleRoster = () => S()?.getFlag?.(MOD,'battleRoster') || {a:[],b:[]};
const assignedSide = actor => actor ? (['a','b'].find(side=>battleRoster()[side]?.includes(actor.id))||null) : null;
const currentSide = () => getSetup()?.activeSide || null;
const userSide = (user=game.user) => ['a','b'].find(side=>getSetup()?.sides?.[side]?.userId===user?.id) || null;
const canManageSide = side => Boolean(game.user.isGM || (side && userSide()===side));
const isSideReady = side => Boolean(getSetup()?.ready?.[side]);
const canPrepareSide = side => canManageSide(side) && !isSceneActive() && !isSideReady(side);
const canCommand = token => Boolean(game.user.isGM || (getUnit(token?.actor)?.status==='active' && userSide() && userSide()===assignedSide(token?.actor)));
const isHumanAssigned = side => Boolean(getSetup()?.sides?.[side]?.userId);
const GM_COMMANDS = new Set(['gearAction','attack','focused','merge','create','deploy','ready','pass','autoDeploy','deleteUnit','chaosBless','orkUpgrade','renameSide','quality']);
let commandQueue = Promise.resolve();
async function requestGM(action,payload={}) {
  if(!GM_COMMANDS.has(action))return fail('Неизвестная команда.');
  if(!S())return fail('Нет активной сцены.');
  if(!game.socket)return fail('Для команд игроков требуется соединение Foundry.');
  const assigned=userSide();
  if(!assigned)return fail('Ведущий пока не назначил тебе сторону.');
  if(![...game.users].some(u=>u.active&&u.isGM))return fail('Для расчётов и создания отрядов ведущий должен находиться в мире.');
  await ChatMessage.create({content:'Тактический приказ: '+html(action),whisper:[primaryActiveGM()],flags:{koronus:{order:{action,side:assigned,sceneId:S().id,payload}}}});
  notice('Приказ отправлен ведущему.');
}
/** Вопрос игроку, владеющему отрядом (через сокет); если игрока нет в сети — спрашивает ведущего. Ждёт до 60 с. */
const pendingAsks=new Map();
async function askOwner(token,title,content){
  const uid=getSetup()?.sides?.[assignedSide(token?.actor)]?.userId,user=game.users.get(uid);
  const local=()=>DialogV2.confirm({window:{title},content,yes:{label:'Тест'},no:{label:'Нет'}}).catch(()=>false);
  if(!user||!user.active||user.isGM||user.id===game.user.id||!game.socket)return local();
  const reqId=foundry.utils.randomID();
  notice(`Ждём решения игрока ${user.name}: ${title}.`);
  return new Promise(res=>{const t=setTimeout(()=>{pendingAsks.delete(reqId);res(false);},60000);
    pendingAsks.set(reqId,v=>{clearTimeout(t);pendingAsks.delete(reqId);res(Boolean(v));});
    game.socket.emit('system.koronus',{action:'askOwner',reqId,userId:user.id,title,content});});
}
function actOrRequest(action,payload,gmCallback){
  if(game.user.isGM)return gmCallback();
  return requestGM(action,payload);
}

const sideName = side => getSetup()?.sides?.[side]?.name || (side === 'a' ? 'Армия А' : 'Армия Б');
const safeNumber = (n, lo=0, hi=100) => clamp(Number(n)||0,lo,hi);
// ---------- Поле боя: высоты, зоны, погода (battle/scripts/battlefield.mjs) ----------
function fieldData(){return S()?.getFlag?.(MOD,'field')||null;}
function fieldWeather(){const w=fieldData()?.weather;return BF.WEATHER[w]?w:'clear';}
const fieldCellAtCube=c=>fieldData()?.cells?.[BF.cellKey(c)]||null;
const heightAtCube=c=>Number(fieldCellAtCube(c)?.h)||0;
const heightAtPoint=p=>hexGrid()&&fieldData()?heightAtCube(hexAt(p)):0;
const tokenHeight=t=>heightAtPoint(t?.center||pixelCentre(t?.document||t));
/** Дальность от стрелка до цели: оружие, погода и +1 при стрельбе сверху. */
const rangeTo=(token,target,unit=null)=>actualRange(unit||getUnit(token?.actor))+(fieldData()?BF.heightRangeBonus(tokenHeight(token),tokenHeight(target)):0);
/** Есть ли у отряда орочье улучшение (ключи ork:<id>:<ранг>). */
const hasOrkUp=(u,id)=>(u?.upgrades||[]).some(k=>String(k).startsWith(`ork:${id}:`));
/** Слоты второстепенного оружия: выбранные в проекте + турели и ракеты из снаряжения. */
const secList=u=>[...(u?.secondary||[]),...gearProfile(u).extraSecondary];
/** Техника: основное оружие стоит 2 ОД, второстепенное — 1 ОД (своё правило). Пехота — 1 ОД. */
/** Дальность ответа: техника против пехоты может ответить второстепенным оружием. */
const reachTo=(token,target,attackers=[target])=>{const u=getUnit(token?.actor);let r=rangeTo(token,target);
  if(!isInfantryKind(u?.kind)&&secList(u).length&&attackers.some(t=>isInfantryKind(getUnit(t.actor)?.kind)))for(let i=0;i<secList(u).length;i++){const x=secondaryUnit(u,i,secList(u));if(x&&!x.weapon.once)r=Math.max(r,rangeTo(token,target,x));}
  return r;};
const attackCost=(u,secondary=null)=>!isInfantryKind(u?.kind)&&u?.kind!=='other'&&secondary==null?2:1;
function zoneEffects(tokenDoc, at={x:tokenDoc?.x,y:tokenDoc?.y}){
  const list=[];
  if(!tokenDoc)return list;
  const centre=pixelCentre({width:tokenDoc.width,height:tokenDoc.height,x:at.x,y:at.y});
  for(const region of S()?.regions||[]){
    const effect=region.getFlag?.(MOD,'zone');
    if(!effect)continue;
    try{
      // Foundry v14 RegionDocument.testPoint is the supported geometry API.
      if(region.testPoint?.({...centre,elevation:tokenDoc.elevation||0}))list.push({...effect,id:region.id,name:region.name});
    }catch(error){console.warn('GW Tactical: unable to test terrain containment',error);}
  }
  if(hexGrid()){const cube=hexAt(centre),key=BF.cellKey(cube);
    if(fieldData()){const cell=fieldCellAtCube(cube),z=BF.FIELD_ZONES[cell?.z];
      if(z)list.push({kind:cell.z,name:z.label,id:'field:'+key,coverBonus:z.coverBonus||0,movePenalty:z.movePenalty||0,enterDamage:z.enterDamage||0});}
    // Дым гранат и снарядов: укрытие +1 (урон зон огня/газа/мин — отдельно, при входе и в начале хода).
    for(const t of tempZones()){const def=BF.TEMP_ZONES[t.type];if(def?.coverBonus&&t.cells?.includes(key))list.push({kind:t.type,name:def.label,id:'temp:'+t.id,coverBonus:def.coverBonus});}}
  return list;
}
/** Regions are explicit GM-designated obstacles; unrelated Foundry regions do not block shots. */
function zoneAtPoint(point, flag){
  for(const r of S()?.regions||[]){
    const z=r.getFlag?.(MOD,'zone');
    if(!z?.[flag])continue;
    try{if(r.testPoint?.({...point,elevation:0}))return true;}
    catch(error){console.warn('GW Tactical region point test',error);}
  }
  return false;
}
function sightBlocked(source,target){
  const start=source.center||pixelCentre(source.document),end=target.center||pixelCentre(target.document);
  if(source.document.object?viewing()&&source.document.object.checkCollision?.(end,{origin:start,type:'sight',mode:'any'}):wallBlocks(start,end))return true;
  if(!hexGrid()){
    const count=Math.ceil(Math.hypot(end.x-start.x,end.y-start.y)/(gridSize()/2));
    for(let i=1;i<count;i++)if(zoneAtPoint({x:start.x+(end.x-start.x)*i/count,y:start.y+(end.y-start.y)*i/count},'blocksSight'))return true;
    return false;
  }
  const a=hexAt(source.center||pixelCentre(source.document)),b=hexAt(target.center||pixelCentre(target.document));
  const huge=(S()?.tokens||[]).filter(doc=>doc.id!==source.id && doc.id!==target.id &&
    (getUnit(doc.actor)?.blocksSight || getUnit(game.actors?.get?.(doc.actorId))?.blocksSight));
  const hA=heightAtCube(a),hB=heightAtCube(b),useField=Boolean(fieldData());
  const smoke=new Set(tempZones().filter(z=>BF.TEMP_ZONES[z.type]?.blocksSight).flatMap(z=>z.cells||[]));
  return lineObstructed(a,b,cube=>{
    const cellPoint=pixelCentre({...hexPosition(cube),width:1,height:1});
    return (smoke.size&&smoke.has(BF.cellKey(cube))) || (useField&&BF.heightBlocksSight(heightAtCube(cube),hA,hB)) || zoneAtPoint(cellPoint,'blocksSight') || huge.some(doc=>{
      const sx=sceneGrid()?.sizeX||gridSize(),sy=sceneGrid()?.sizeY||gridSize();
      return (cellPoint.x>=doc.x && cellPoint.x<doc.x+doc.width*sx && cellPoint.y>=doc.y && cellPoint.y<doc.y+doc.height*sy);
    });
  });
}
/** Стены сцены без холста (бой, на который ведущий не смотрит): пересечение отрезка выстрела со стенами, закрывающими обзор. */
function wallBlocks(a,b){
  const cross=(p,q,r)=>(q.x-p.x)*(r.y-p.y)-(q.y-p.y)*(r.x-p.x);
  for(const w of S()?.walls||[]){if(!Number(w.sight??1))continue;const c=w.c||[];if(c.length<4)continue;
    const p={x:c[0],y:c[1]},q={x:c[2],y:c[3]};
    const d1=cross(p,q,a),d2=cross(p,q,b),d3=cross(a,b,p),d4=cross(a,b,q);
    if(((d1>0&&d2<0)||(d1<0&&d2>0))&&((d3>0&&d4<0)||(d3<0&&d4>0)))return true;}
  return false;
}
// ---------- Щиты, силовые поля, связанность боем ----------
const shieldState=t=>(t?.document||t)?.getFlag?.(MOD,'shields')||null;
/** Поднятые щиты: укрытие от атак спереди (в пределах 90° от направления на выбранного врага). */
function shieldCover(target,source){
  const st=shieldState(target),gp=gearProfile(getUnit(target?.actor));
  if(!st?.on||!gp.shield||!source)return 0;
  const a=target.center||pixelCentre(target.document),b=source.center||pixelCentre(source.document);
  let d=Math.abs(Math.atan2(b.y-a.y,b.x-a.x)-Number(st.angle||0));if(d>Math.PI)d=2*Math.PI-d;
  return d<=Math.PI/2+1e-6?gp.shield:0;
}
/** Укрытие отряда без учёта стороны атаки — для значка над токеном. */
function visibleCover(token){
  const u=getUnit(token?.actor);if(!u)return 0;
  return (Number(u.cover)||0)+zoneEffects(token.document).reduce((s,z)=>s+(Number(z.coverBonus)||0),0);
}
/** Силовое поле (по книге): d100 ≤ номинала — атака блокирована; ≤ 10 — перегрузка до конца боя. */
async function fieldCheck(targetToken){
  const u=getUnit(targetToken?.actor),gp=gearProfile(u);
  if(!gp.field||u?.fieldOverloaded)return null;
  const roll=await (new Roll('1d100')).evaluate();
  return {roll:roll.total,blocked:roll.total<=gp.field,overload:roll.total<=10,rating:gp.field,displace:gp.displace};
}
async function applyFieldAftermath(targetToken,fc){
  if(!fc)return;
  if(fc.overload)await targetToken.actor.setFlag(MOD,'unit',{...getUnit(targetToken.actor),fieldOverloaded:true});
  if(fc.blocked&&fc.displace&&hexGrid()){
    const free=hexGrid().getAdjacentOffsets?.(hexGrid().getOffset(targetToken.center))||[];
    const cells=free.map(o=>hexGrid().getTopLeftPoint(o)).filter(p=>!occupiedAt(targetToken.document,p));
    const p=cells[Math.floor(Math.random()*cells.length)];
    if(p)await targetToken.document.update({x:Math.round(p.x),y:Math.round(p.y)},{gwIgnoreMove:true});
  }
}
const fieldLine=fc=>fc?`Силовое поле (${fc.rating}): d100 = ${fc.roll} — ${fc.blocked?'<b>атака заблокирована</b>':'пробито'}${fc.overload?', <b>перегрузка</b>: поле погасло до конца боя':''}${fc.blocked&&fc.displace?', отряд перенесён на соседнюю клетку':''}.`:'';
/** Стрелок связан боем: на соседней клетке вражеский отряд ближнего боя. */
const engagedBy=token=>enemiesOf(token).find(e=>getDistance(e,token)<=1&&isMeleeWeapon(getUnit(e.actor)?.weapon))||null;
const isRanged=u=>!isMeleeWeapon(u?.weapon);
function shotCover(target,source){
  const zones=zoneEffects(target.document);
  const t=hexGrid()?hexAt(target.center||pixelCentre(target.document)):null;
  const a=hexGrid()?hexAt(source.center||pixelCentre(source.document)):null;
  const tu=getUnit(target.actor);
  return zones.reduce((sum,z)=>sum+OMEN.wallCover(t&&a?coverArmor(z,t,a):Math.min(3,Math.max(0,Number(z.coverBonus)||0)),z,tu),0);
}
const squareDirections=[[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[-1,1],[1,-1],[1,1]].map(([q,r])=>({q,r,s:0}));
function tacticalRoute(doc,request){
  const unit=getUnit(doc.actor),state=getTurnState(doc.getFlag(MOD,'turn'),getRound(),apMax(unit));
  const origin={x:doc.x,y:doc.y};
  const side=assignedSide(doc.actor);
  if(!unit||unit.hp<=0||unit.status!=='active'||state.ap<1||state.moves>=2||
    (getSetup()&&(!side||side!==currentSide())))return [origin];
  const budget=moveLimit(actualMovement(unit),state.moves);
  const hex=hexGrid(),size=gridSize();
  const cellAt=p=>hex?hexAt(pixelCentre({width:1,height:1,...p})):{q:Math.round(p.x/size),r:Math.round(p.y/size),s:0};
  const pos=c=>hex?hexPosition(c):{x:c.q*size,y:c.r*size};
  const centre=p=>pixelCentre({width:doc.width,height:doc.height,...p});
  const rect=sceneDims()?.sceneRect;
  const from=cellAt(origin),to=cellAt(request),cache=new Map();
  const info=c=>{
    const key=c.q+'/'+c.r;
    if(!cache.has(key)){
      const p=pos(c),center=centre(p);
      const outside=rect&&(center.x<rect.x||center.y<rect.y||center.x>=rect.x+rect.width||center.y>=rect.y+rect.height);
      const terrain=zoneEffects(doc,p);
      cache.set(key,{blocked:outside||occupiedAt(doc,p)||terrain.some(z=>z.blocksMovement),cost:Math.max(0,zoneTotals(terrain).movePenalty)});
    }
    return cache.get(key);
  };
  const gp=gearProfile(unit),useField=Boolean(hex&&fieldData()),climbs=new Set();
  const blocked=(next,previous)=>{
    if(info(next).blocked)return true;
    if(useField){const st=BF.stepAllowed(heightAtCube(previous),heightAtCube(next),gp);if(st==='blocked')return true;if(st==='climb')climbs.add(BF.cellKey(previous)+'>'+BF.cellKey(next));}
    if(!hex&&previous.q!==next.q&&previous.r!==next.r&&
        (info({...previous,q:next.q}).blocked||info({...previous,r:next.r}).blocked))return true;
    return Boolean(doc.object?.checkCollision?.(centre(pos(next)),{origin:centre(pos(previous)),type:'move',mode:'any'}));
  };
  const search=findHexPath(from,to,blocked,{maxNodes:2400,goalBlocked:info(to).blocked,penalty:c=>info(c).cost,...(hex?{}:{directions:squareDirections})});
  let spent=0,prev=from;
  const points=[origin];
  for(const cell of search.path.slice(1)){
    // Кошка: перепад больше 1 — только первым шагом и съедает всё движение.
    if(useField&&climbs.has(BF.cellKey(prev)+'>'+BF.cellKey(cell))){if(spent===0){const p=pos(cell);points.push({x:Math.round(p.x),y:Math.round(p.y)});}break;}
    spent+=1+info(cell).cost;
    if(spent>budget)break;
    const p=pos(cell);points.push({x:Math.round(p.x),y:Math.round(p.y)});prev=cell;
  }
  return points;
}
let dragPreview=null;
function showRoute(token,points){
  dragPreview={token,points};
  rangeOverlayKey=null;
  paintRangeIndicator();
}
function endRoute(){dragPreview=null;rangeOverlayKey=null;paintRangeIndicator();}
Hooks.once('init',()=>{
  if(!CONFIG.Token?.objectClass)return;
  CONFIG.Token.objectClass=tacticalTokenClass(CONFIG.Token.objectClass,{
    enabled:token=>!gmMode()&&isSceneActive()&&!canvas.grid?.isGridless&&isTactical(token.actor)&&canCommand(token),
    plan:tacticalRoute,preview:showRoute,clear:endRoute
  });
});

/** Side activation counters are scene-scoped and survive page reloads. */
const battleId = () => getSetup()?.battleId || 'legacy';
const activationOf = side => Number(getSetup()?.sideActivations?.[side] ?? 0);
const reactionState = token => token?.document?.getFlag(MOD,'reaction') || null;
/** Какую реакцию тратить: основную, а у «второй реакции» (Гематитовый клинок) — запасную. */
function reactionKey(token){
  const side=assignedSide(token?.actor);if(!side)return null;
  if(reactionReady(reactionState(token),battleId(),activationOf(side)))return 'reaction';
  if(abilityOf(getUnit(token?.actor))?.extraReaction&&reactionReady(token?.document?.getFlag(MOD,'reaction2'),battleId(),activationOf(side)))return 'reaction2';
  return null;
}
function hasReaction(token){
  return Boolean(getUnit(token?.actor)?.status==='active' && getUnit(token?.actor)?.hp>0 && reactionKey(token));
}
function moraleView(unit){
  if(!unit)return {current:0,maximum:0,threshold:0,penalty:0};
  return OMEN.moraleState(unit);
}
const moraleText=n=>Number(n).toFixed(1).replace(/\.0$/, '');
const getTokenState = token => getTurnState(token?.document?.getFlag(MOD, 'turn'), getRound(), apMax(getUnit(token?.actor)));
const battleEvents = () => S()?.getFlag?.(MOD, 'battleEvents') || [];
const squadStatus = token => {
  const unit = getUnit(token?.actor);
  const state = getTokenState(token);
  if (unit?.status==='routed') return {ap:0,code:'routed',label:'БЕЖИТ',attacked:true,moves:0};
  if (!unit || unit.hp <= 0 || unit.status !== 'active') return {ap:0,code:'destroyed',label:'Выведен из строя',attacked:false,moves:0};
  const maxAp = apMax(unit);
  const code = state.ap === 0 ? 'spent' : state.ap === maxAp && !state.attacked && !state.moves ? 'ready' : 'partial';
  return {ap:state.ap,maxAp,code,label:code==='spent'?'Без действий':code==='ready'?'Готов':'Действовал',attacked:state.attacked,moves:state.moves,jumped:Boolean(state.jumped)};
};
const quotes = Object.freeze({
  orks: {attack:['Вон те! Палите!', 'Ща мы им покажем!', 'Давай, парни, жми!'],destroy:['Ещё побьёмся!', 'Не дождётесь!']},
  chaos: {attack:['Во имя наших владык!', 'Пусть их строй рухнет!', 'Сила за нами!'],destroy:['За нас отомстят.', 'Отступаем в тень.']},
  rt1:{attack:['Цель подтверждена. Огонь!', 'Выполняем приказ капитана!'],destroy:['Сохраняйте строй!']},
  rt2:{attack:['Открыть огонь по цели!', 'Приказ получен, стреляем!'],destroy:['Нужна эвакуация!']},
  rt3:{attack:['Держите цель на прицеле!', 'Залп по команде!'],destroy:['Прорыв обороны!']}
});
function squadQuote(unit, kind) {
  if (!game.settings?.get?.(MOD,'chatter')) return '';
  // These are original, optional flavor lines and do not change combat rolls.
  if (Math.random() > 0.45) return '';
  const choices=quotes[unit?.faction]?.[kind] || (kind==='attack'?['Цель захвачена. Огонь!']:['Связь с отрядом потеряна.']);
  return choices[Math.floor(Math.random()*choices.length)];
}
function visibleTokens(){
  return (canvas?.tokens?.placeables || []).filter(t=>isTactical(t.actor)&&t.isVisible!==false&&!hiddenForMe(t) && (game.user.isGM || t.actor?.testUserPermission?.(game.user,'OBSERVER')));
}

/** Roster portraits are tall, but tokens need a square face-forward crop. */
function tokenPortrait(src){
  const prefix=`systems/koronus/battle/assets/roster/`;
  if(typeof src==='string' && src.startsWith(prefix) && /^[-a-z0-9_]+\.webp$/i.test(src.slice(prefix.length)))
    return `systems/koronus/battle/assets/tokens/${src.slice(prefix.length)}`;
  return src;
}
const selectedTokens = () => (canvas?.tokens?.controlled || []).filter(t => isTactical(t.actor) && canCommand(t));
const selectedTarget = () => [...(game.user.targets || [])].filter(t => Boolean(t && (isTactical(t.actor) || !game.user.isGM))); // GM validates actual Tactical target
const checkGM = () => { if (!game.user.isGM) { fail('Пока расчёты и изменения отрядов проводит ведущий.'); return false; } return true; };
const getDistance = (a,b) => tokenCellDistance(a,b);

const mayAct = (token, attack = false) => {
  if (!isSceneActive()) { fail('Сначала нажми «Начать бой».'); return false; }
  const u = getUnit(token?.actor);
  if (!u || u.status !== 'active' || u.hp <= 0) { fail('Отряд не способен действовать.'); return false; }
  const state = getTokenState(token);
  if (getSetup()) {
    const side=assignedSide(token.actor);
    if (!side) { fail('Отряд не включён в ростер одной из армий.'); return false; }
    if (currentSide() !== side) { fail(`Сейчас ходит ${sideName(currentSide())}.`); return false; }
  }
  if (state.ap < 1) { fail('У отряда закончились очки действий.'); return false; }
  if (attack && state.attacked && (Number(state.attacks)||1)>=attacksPerTurn(u)) { fail('Этот отряд уже атаковал в текущем раунде.'); return false; }
  return true;
};
const updateState = async (token, patch) => {
  const next = { ...getTokenState(token), ...patch };
  await token.document.setFlag(MOD, 'turn', next);
};
const chatLog = async (title, body) => ChatMessage.create({
  content: `<article class="gw-chat"><h3>${html(title)}</h3>${body}</article>`,
  speaker: ChatMessage.getSpeaker({ alias: 'Galactic Warfare' })
});
/** Scene-scoped log for the GM center feed; combat details also go to Foundry chat. */
async function recordBattleEvent(kind, title, summary, body) {
  if (!game.user.isGM || !S()) return;
  const scene=S();
  const event={id:foundry.utils?.randomID?.() || `${Date.now()}-${Math.random()}`,kind,title:String(title).slice(0,100),summary:String(summary).slice(0,400),round:getRound()};
  const list=[...battleEvents(),event].slice(-35);
  await scene.setFlag(MOD,'battleEvents',list);
  await chatLog(title,body||`<p>${html(summary)}</p>`);
  refresh();
}
// Foundry can fire many updateActor/updateToken/updateScene hooks for one
// action. Batch those *automatic* updates; direct user selection remains instant.
// NEVER migrate Actors from a UI refresh: saving an Actor emits updateActor.
let refreshQueued = false;
function drawTacticalUI(){return inSceneSync(canvas?.scene,drawTacticalUIViewed);}
function drawTacticalUIViewed() {
  rangeOverlayKey=null;
  try {
    if (panel?.rendered) panel.render({ force: true });
    updateQuickUI();
    paintTokenBadges();
    paintRangeIndicator();
    paintTempZones();
  } catch (error) {
    console.error('GW Tactical | UI refresh failed', error);
  }
}
const refresh = () => { refreshQueued=false; if(!partOn('ground'))return; drawTacticalUI(); };
function queueRefresh() {
  if(refreshQueued)return;
  refreshQueued=true;
  // Coalesce Foundry's token/actor/scene update bursts to avoid repeated DOM rebuilds.
  setTimeout(()=>{
    if(!refreshQueued)return;
    refreshQueued=false;
    drawTacticalUI();
  },90);
}

/** Small persistent overlay, independent from the large Tactical window. */
let quickUI=null;
function ensureQuickUI(){
  if(quickUI?.isConnected) return quickUI;
  quickUI=document.createElement('section');
  quickUI.id='gw-quick-ui';
  quickUI.setAttribute('aria-label','Galactic Warfare — тактические действия и состояние армий');
  document.body.append(quickUI);
  quickUI.addEventListener('click',async event=>{
    const button=event.target?.closest?.('button[data-gw-action]');
    if(!button) return;
    const action=button.dataset.gwAction;
    if(action==='selectTool') {
      try{if(!(await restoreTokenSelection()))fail('Невозможно переключить инструмент выбора: проверь левую панель Foundry.');}
      catch(error){console.warn('GW Tactical: select tool activation failed',error);fail('Не удалось включить выбор токенов.');}
      return;
    }
    if(action==='attack') return void performAttack(false).catch(console.error);
    if(/^attack2-\d$/.test(action)) return void performAttack(false,Number(action.slice(8))).catch(console.error);
    if(action==='focused') return void performAttack(true).catch(console.error);
    if(action==='merge') return void requestMerge().catch(console.error);
    if(action.startsWith('gear-')) return void requestGearAction(action.slice(5)).catch(console.error);
    if(action==='pass') return void requestOrPass().catch(console.error);
    if(action==='quality') return void quickQualityTest().catch(console.error);
    if(action==='ready') return void toggleReadyForUser().catch(console.error);
    if(action==='open') return void game.koronus.battle?.api?.open();
    if(action==='toggleTracker') {quickUI.classList.toggle('gw-tracker-collapsed'); return;}
    if(action==='select') {
      const token=canvas?.tokens?.placeables?.find(t=>t.id===button.dataset.tokenId);
      if(!token || !token.isOwner || !canCommand(token)) return fail('Нет прав на управление этим отрядом.');
      try{await selectTacticalToken(token);updateQuickUI();}
      catch(error){console.warn('GW Tactical: quick-select failed',error);fail('Не удалось переключиться на отряд.');}
    }
  });
  return quickUI;
}
function updateQuickUI(){
  if(!partOn('ground'))return;
  if(!game?.ready) return;
  const el=ensureQuickUI();
  if(!canvas?.ready || !isSceneActive()) {el.hidden=true;return;}
  el.hidden=false;
  el.classList.toggle('gw-ui-behind-panel',Boolean(panel?.rendered && !panel?.minimized));
  const controlled=selectedTokens();
  const chosen=controlled.length===1?controlled[0]:null;
  const targets=selectedTarget();
  const target=targets.length===1?targets[0]:null;
  const chosenState=chosen?squadStatus(chosen):null;
  const sides=['a','b'].map(side=>{
    const setup=getSetup()?.sides?.[side],roster=battleRoster()[side]||[];
    if(!setup) return '';
    const tokens=visibleTokens().filter(t=>roster.includes(t.actor?.id));
    return `<div class="gw-quick-army"><h4>${html(setup.name)} ${currentSide()===side?'◀ ХОДИТ':''}</h4>${tokens.map(t=>{
      const st=squadStatus(t);
      const sel=t.controlled?' gw-quick-selected':'';
      const enabled=t.isOwner&&canCommand(t)?'':'disabled';
      const unit=getUnit(t.actor);
      const morale=moraleView(unit);
      const hp=unit ? `${unit.hp}/${unit.maxHp}` : '—';
      const currentMoraleText=moraleText(morale.current);
      const reaction=hasReaction(t);
      return `<button data-gw-action="select" data-token-id="${html(t.id)}" class="gw-quick-unit gw-quick-${st.code}${sel}" title="${html(tokenLabel(t))} · HP ${hp} · мораль ${currentMoraleText}/${moraleText(morale.maximum)} · Ходьба ${st.moves<2?moveLimit(actualMovement(unit),st.moves):0} кл. · ${html(st.label)}, ${st.ap} ОД" ${enabled}><span class="gw-quick-pip">${st.code==='routed'?'🏳️':`${st.ap}/2`}</span><span class="gw-quick-unit-name">${html(tokenLabel(t))}</span><span class="gw-quick-unit-hp" title="HP">♥ ${hp}</span><span class="gw-quick-unit-morale" title="Мораль">⚑ ${currentMoraleText}</span><span class="gw-quick-unit-move" title="Дальность следующего перемещения: ${st.moves<2?moveLimit(actualMovement(unit),st.moves):0} гексов; использовано перемещений ${st.moves}/2">⇢ ${st.moves<2?moveLimit(actualMovement(unit),st.moves):0} кл.</span><i class="gw-quick-unit-reaction" title="Реакция">${st.code==='routed'?'🏳️':reaction?'↩':'·'}</i></button>`;
    }).join('')||'<small>Нет размещённых отрядов</small>'}</div>`;
  }).join('');
  const canAttack=Boolean(canCommand(chosen) && chosen && target && chosenState?.ap>0 && (!chosenState.attacked||(Number(chosenState.attacks)||1)<attacksPerTurn(getUnit(chosen.actor))) && chosen.actor?.id!==target.actor?.id);
  const canFocused=Boolean(controlled.length===2 && target && controlled.every(t=>canCommand(t)&&getUnit(t.actor)?.faction===getUnit(controlled[0].actor)?.faction&&getTokenState(t).ap>0&&!getTokenState(t).attacked) && controlled.some(t=>(getUnit(t.actor)?.hp||0)/(getUnit(t.actor)?.maxHp||1)<=0.5));
  const canMerge=Boolean(controlled.length===2 && controlled.every(t=>canCommand(t)&&getUnit(t.actor)?.faction==='orks') && controlled[0]?.actor?.id!==controlled[1]?.actor?.id);
  const chosenGear=chosen&&canCommand(chosen)?gearProfile(getUnit(chosen.actor)):null,gu=chosen?getUnit(chosen.actor):null;
  const gearButtons=chosenGear?[
    chosenGear.stealthLevel?`<button type="button" data-gw-action="gear-stealth" ${isStealthed(chosen)||!(chosenState?.ap>0)?'disabled':''} title="Невидимость, уровень ${chosenGear.stealthLevel}: 1 ОД">👁 ${isStealthed(chosen)?'Невидим':'Скрыться'}</button>`:'',
    chosenGear.mark?`<button type="button" data-gw-action="gear-mark" ${target&&chosenState?.ap>0?'':'disabled'} title="Магнокль: отметить цель (T), 1 ОД. Отряды с дальностью 5+ наносят +1 урон до первого попадания.">◎ Отметка</button>`:'',
    chosenGear.scout?`<button type="button" data-gw-action="gear-scout" ${chosenState?.ap>0&&!(chosenGear.scout==='skull'&&gu?.skullLost)?'':'disabled'} title="${chosenGear.scout==='hawk'?'Ловчий ястреб':'Сервочереп'}: 1 ОД, точка до 4 клеток, просвечивает 7 клеток">${chosenGear.scout==='hawk'?'🦅':'💀'} Разведка</button>`:'',
    (chosenGear.heal||chosenGear.repair)?`<button type="button" data-gw-action="gear-heal" ${chosenState?.ap>0&&!gu?.medUsed?'':'disabled'} title="${chosenGear.repair?'Комбиинструмент: технике на соседней клетке (цель T) или себе (технике — все 3 ОД и «Уязвимость ×2»)':'Медицинская сумка: себе или союзнику на соседней клетке (цель T)'}, 1 ОД, раз за бой: +${healAmount(chosenGear.heal||chosenGear.repair,chosenGear)} HP">${chosenGear.repair?'🔧 Ремонт':'✚ Перевязка'}</button>`:'',
    chosenGear.banner?`<button type="button" data-gw-action="gear-banner" ${target&&chosenState?.ap>0&&!(gu?.bannerRound&&getRound()-gu.bannerRound<BANNER_COOLDOWN)?'':'disabled'} title="Полковое знамя: союзник (T) в ${BANNER_RANGE} клетках +${BANNER_MORALE} морали, 1 ОД, раз в ${BANNER_COOLDOWN} раунда">🚩 Вдохновить</button>`:'',
    chosenGear.shield?`<button type="button" data-gw-action="gear-shields" title="${shieldState(chosen)?.on?'Опустить щиты':`Поднять щиты в сторону цели (T): укрытие +${chosenGear.shield} спереди`}">${shieldState(chosen)?.on?'Опустить щиты':'Поднять щиты'}</button>`:'',
    chosenGear.jump?`<button type="button" data-gw-action="gear-jump" ${chosenState&&!chosenState.jumped?'':'disabled'} title="Прыжковый ранец: до ${chosenGear.jump} клеток через высоты и отряды, без ОД, раз за ход">🚀 Прыжок</button>`:'',
    chosenGear.detox?`<button type="button" data-gw-action="gear-detox" ${chosenState?.ap>0&&!gu?.detoxUsed?'':'disabled'} title="Детокс: 1 ОД, раз за бой. Снимает эффекты, иммунитет к газу 2 хода, оглушение до конца хода.">💉 Детокс</button>`:'',
    chosenGear.grenades.length?`<button type="button" data-gw-action="gear-grenade" ${chosenState?.ap>0&&chosenGear.grenades.some(g=>!gu?.used?.grenades?.[g.id])?'':'disabled'} title="Граната: 1 ОД, до ${chosenGear.grenadeRange} клеток, каждый вид — раз за бой. Есть: ${html(chosenGear.grenades.map(g=>g.name).join(', '))}">💣 Граната</button>`:'',
    chosenGear.mines.length?`<button type="button" data-gw-action="gear-mine" ${chosenState?.ap>0&&chosenGear.mines.some(m=>(Number(gu?.used?.mines?.[m.id])||0)<m.charges)?'':'disabled'} title="Мины и заряды: соседняя клетка, 1 ОД (подрывной заряд — 2). Есть: ${html(chosenGear.mines.map(m=>m.name).join(', '))}">⛏ Заряд</button>`:'',
    chosenGear.drugs.length?`<button type="button" data-gw-action="gear-drug" ${chosenGear.drugs.some(d=>!gu?.used?.drugs?.[d])?'':'disabled'} title="Препарат, раз за бой: ${html(chosenGear.drugs.map(d=>DRUG_NAMES[d]).join(', '))}">💊 Препарат</button>`:'',
    chosenGear.litany?`<button type="button" data-gw-action="gear-litany" ${chosenState?.ap>0&&!gu?.used?.litany?'':'disabled'} title="Свиток литаний: 1 ОД, раз за бой — снять всю накопленную потерю морали">📜 Литании</button>`:'',
    gu&&isInfantryKind(gu.kind)&&chosen&&[...(S()?.tokens||[])].some(d=>{const h=tokenObj(d.id);return h&&h.id!==chosen.id&&isTactical(h.actor)&&assignedSide(h.actor)===assignedSide(chosen.actor)&&capacityOf(getUnit(h.actor))&&getDistance(chosen,h)<=1;})?`<button type="button" data-gw-action="gear-embark" ${chosenState?.ap>0?'':'disabled'} title="Посадка в соседнюю свою машину: 1 ОД, отряд уходит с поля">🚚 В машину</button>`:'',
    gu&&capacityOf(gu)?`<button type="button" data-gw-action="gear-disembark" ${cargoOf(gu).length?'':'disabled'} title="Высадка на соседнюю клетку; у отряда в этот ход 1 ОД. Мест: ${capacityOf(gu)}">⬇ Высадка (${cargoOf(gu).length}/${capacityOf(gu)})</button>`:'',
    gu&&!isInfantryKind(gu.kind)?`<button type="button" data-gw-action="gear-ram" ${chosenState?.ap>0&&!chosenState?.rammed&&(Number(chosenState?.cells)||0)>=2?'':'disabled'} title="Таран: машина прошла 2+ клетки и стоит вплотную к цели (T); 1 ОД; d10 + ½ мощи; машине 3 урона">💥 Таран</button>`:'',
    chosenGear.smokeLaunch?`<button type="button" data-gw-action="gear-smoke" ${chosenState?.ap>0&&!gu?.used?.smoke?'':'disabled'} title="Дымовые пусковые: раз за бой, 1 ОД — дым вокруг машины на 1 раунд">🌫 Дым</button>`:'',
    chosenGear.crewRepair?`<button type="button" data-gw-action="gear-crewRepair" ${chosenState?.ap>0&&!gu?.used?.crewRepair?'':'disabled'} title="Техножрец на борту: раз за бой, 1 ОД, +${chosenGear.crewRepair} HP">⚙ Ремонт</button>`:'',
    hasOrkUp(gu,'self-repair')?`<button type="button" data-gw-action="gear-selfRepair" ${chosenState?.ap>0&&!gu?.used?.selfRepair?'':'disabled'} title="Самопочинка: раз за бой, 1 ОД, +5 HP">🔧 Самопочинка</button>`:'',
    hasOrkUp(gu,'floor-it')?`<button type="button" data-gw-action="gear-floorIt" ${!gu?.used?.floorIt?'':'disabled'} title="Жми газульку!: раз за бой +3 клетки движения без ОД">🏁 Газульку!</button>`:'',
    chosenGear.teleport?`<button type="button" data-gw-action="gear-teleport" ${chosenState?.ap>=2&&!gu?.used?.teleport?'':'disabled'} title="Портативный телепортер: 2 ОД, раз за бой, до ${TELEPORT_RANGE} клеток">✧ Телепорт</button>`:''
  ].join(''):'';
  const side=userSide(), ready=side ? isSideReady(side) : false;
  const activeMine=Boolean(side && currentSide()===side);
  const canPassHere=Boolean(game.user.isGM || activeMine);
  const chosenU=chosen?getUnit(chosen.actor):null;
  const secondaryButtons=chosenU&&(!isInfantryKind(chosenU.kind)||abilityOf(chosenU)?.secondWeapon)?secList(chosenU).map((n,i)=>{const w=secondaryWeapon(n);if(!w)return '';
    const off=!(canCommand(chosen)&&target&&chosenState?.ap>0&&chosen.actor?.id!==target.actor?.id)||chosenState?.fired?.[i]||(w.once&&chosenU.used?.once?.[w.name]);
    return `<button type="button" data-gw-action="attack2-${i}" ${off?'disabled':''} title="Второстепенное оружие: ${html(w.name)} · 1 ОД · дальность ${w.range}, пробивание ${w.penetration}, урон d10 + треть мощи + ${w.bonus}${w.once?' · один выстрел за бой':''}">🔸 ${html(w.name)}</button>`;}).join(''):'';
  el.innerHTML=`<div class="gw-quick-actions"><span class="gw-quick-label"><b>ОТРЯД:</b> ${chosen?html(tokenLabel(chosen)):'не выбран'} ${chosenState?`<em>${chosenState.code==='routed'?'🏳️ БЕЖИТ':`${chosenState.ap}/${chosenState.maxAp||2} ОД`}</em>`:''}${chosen?` <small class="gw-quick-morale">HP ${getUnit(chosen.actor)?.hp}/${getUnit(chosen.actor)?.maxHp} · М ${moraleText(moraleView(getUnit(chosen.actor)).current)} · Р ${hasReaction(chosen)?'1':'0'} · ⇢ ${chosenState.moves<2?moveLimit(actualMovement(getUnit(chosen.actor)),chosenState.moves):0} кл.</small>`:''}</span><span class="gw-quick-label"><b>ЦЕЛЬ:</b> ${target?html(tokenLabel(target)):'нет (T)'}</span><button type="button" data-gw-action="attack" ${canAttack?'':'disabled'} title="Выдели один свой отряд, отметь цель клавишей T, затем нажми 1"><strong>1</strong> ⚔ Атаковать${chosenU&&!isInfantryKind(chosenU.kind)?' · 2 ОД':''}</button>${secondaryButtons}<button type="button" data-gw-action="focused" ${canFocused?'':'disabled'} title="Два союзных отряда, один из них потерял 50% HP, цель отмечена T">✦ Общий огонь</button><button type="button" data-gw-action="merge" ${canMerge?'':'disabled'} title="Объединить два выбранных орочьих отряда во время боя">⇄ Объединить</button>${gearButtons}<button type="button" data-gw-action="quality" class="gw-quick-dice" ${chosen&&canCommand(chosen)?'':'disabled'} title="Проверка навыка выбранного отряда (d100, модификатор ведущего)" aria-label="Проверка навыка d100"><i class="fa-solid fa-dice-d20" aria-hidden="true"></i></button><button type="button" data-gw-action="open" title="Открыть полную панель">Битва</button>${canPassHere?`<button data-gw-action="pass" class="gw-pass-turn">⇥ Передать ход</button>`:side?`<button data-gw-action="pass" disabled title="Сейчас ходит другая сторона">Ожидание хода</button>`:''}<button type="button" data-gw-action="toggleTracker" title="Свернуть/развернуть список армий">☷</button></div><div class="gw-quick-tracker">${sides}</div>`;
}
/** Cross-version Graphics helpers: Foundry v14 uses PixiJS 7 Graphics APIs. */
function gwRoundedBadge(g, width, fillColor, borderColor, borderWidth){
  g.clear();
  if(typeof g.drawRoundedRect==='function' && typeof g.beginFill==='function'){
    g.lineStyle(borderWidth,borderColor,1);
    g.beginFill(fillColor,.94);
    g.drawRoundedRect(0,0,width,21,5);
    g.endFill();
  } else if(typeof g.roundRect==='function'){
    g.roundRect(0,0,width,21,5).fill({color:fillColor,alpha:.94});
    g.roundRect(0,0,width,21,5).stroke({color:borderColor,width:borderWidth});
  }
}
function gwSquareRange(g,x,y,size){
  g.clear();
  if(typeof g.drawRect==='function' && typeof g.beginFill==='function'){
    g.lineStyle(3,0x4df9d3,.98);
    g.beginFill(0x4bdcaa,.105);
    g.drawRect(x,y,size,size);
    g.endFill();
  }else if(typeof g.rect==='function'){
    g.rect(x,y,size,size).fill({color:0x4bdcaa,alpha:.105});
    g.rect(x,y,size,size).stroke({color:0x4df9d3,width:3,alpha:.98});
  }
}
/** Colored AP badges physically attached to tokens. */
function paintTokenBadges(){
  if(!partOn('ground'))return;
  if(!canvas?.ready || typeof PIXI==='undefined') return;
  for(const token of canvas.tokens?.placeables||[]){
    if(!isTactical(token.actor) || token.isVisible===false || hiddenForMe(token)){
      if(token._gwApBadge) token._gwApBadge.visible=false;
      if(token._gwCoverBadge) token._gwCoverBadge.visible=false;
      continue;
    }
    try {
      let badge=token._gwApBadge;
      if(!badge || badge.destroyed || badge.parent!==token){
        badge=new PIXI.Container(); badge.eventMode='none';badge.interactive=false;badge.interactiveChildren=false;
        badge.background=new PIXI.Graphics();badge.addChild(badge.background);
        const isLegacy=typeof badge.background.drawRoundedRect==='function';
        const style={fontFamily:'Arial',fontSize:15,fontWeight:'bold',fill:0xffffff,stroke:isLegacy?0x000000:{color:0x000000,width:2},strokeThickness:2};
        badge._gwText=isLegacy?new PIXI.Text('',style):new PIXI.Text({text:'',style});
        badge.addChild(badge._gwText);token.addChild(badge);token._gwApBadge=badge;
      }
      badge.visible=isSceneActive();
      if(!badge.visible) continue;
      const state=squadStatus(token);
      const color=state.code==='routed'?0x59626a:state.code==='ready'?0x207859:state.code==='partial'?0x9a7134:0x782f35;
      const width=token.w||token.document.width*(canvas.grid?.size||100);
      badge.position.set(0,-22);
      gwRoundedBadge(badge.background,Math.min(98,Math.max(65,width)),color,token.controlled?0xfbe09c:0xb5b8a2,token.controlled?3:1);
      badge._gwText.text=state.code==='routed'?'🏳️ БЕЖИТ':state.code==='destroyed'?'⛔ 0/2':`${state.ap}/${apMax(getUnit(token.actor))} ОД · Р${hasReaction(token)?'1':'0'}`;
      badge._gwText.position.set(6,2);
      // Значок укрытия под токеном: видно, что отряд прикрыт (своё укрытие, зоны, поднятые щиты, силовое поле).
      const cov=visibleCover(token),u0=getUnit(token.actor),g0=gearProfile(u0),sh=shieldState(token)?.on?g0.shield:0;
      const fieldOn=g0.field&&!u0?.fieldOverloaded;
      let cb=token._gwCoverBadge;
      if(!cb||cb.destroyed||cb.parent!==token){
        cb=new PIXI.Container();cb.eventMode='none';cb.interactiveChildren=false;cb.background=new PIXI.Graphics();cb.addChild(cb.background);
        const legacy=typeof cb.background.drawRoundedRect==='function';
        const st={fontFamily:'Arial',fontSize:13,fontWeight:'bold',fill:0xe8f1ff,stroke:legacy?0x000000:{color:0x000000,width:2},strokeThickness:2};
        cb._gwText=legacy?new PIXI.Text('',st):new PIXI.Text({text:'',style:st});cb.addChild(cb._gwText);token.addChild(cb);token._gwCoverBadge=cb;
      }
      const fx0=u0?.fx||{};
      const parts=[cov>0?`Укрытие +${cov}`:'',sh?`Щиты +${sh}`:'',fieldOn?`Поле ${g0.field}`:'',fx0.poison>0?'Яд':'',fx0.stun?'Оглушён':'',fx0.net?'Сеть':'',fx0.flash?'Ослеплён':'',fx0.frenzy>0?'Френзон':'',fx0.painkiller?'Обезбол.':'',fx0.slowNow?'Отходняк':''].filter(Boolean);
      cb.visible=parts.length>0;
      if(cb.visible){cb._gwText.text=parts.join(' · ');const w=Math.max(70,cb._gwText.width+12);
        gwRoundedBadge(cb.background,w,0x2a4f78,0x9cc3ee,1);cb._gwText.position.set(6,2);
        cb.position.set(Math.max(0,((token.w||width)-w)/2),(token.h||width)+2);}
    }catch(error){
      if(!token._gwBadgeErrorReported){console.warn('GW Tactical: token badge render failed',error);token._gwBadgeErrorReported=true;}
    }
  }
}

/**
 * Tactical fire range on the world canvas, NOT a token child, avoiding token masks.
 * cellsBetween uses Chebyshev grid distance: a square of grid cells is exact.
 */
let rangeOverlay=null;
let rangeOverlayHost=null;
let rangeOverlayKey=null;
function clearRangeOverlay(){
  if(rangeOverlay){try{rangeOverlay.destroy();}catch(error){console.warn('GW Tactical: range overlay cleanup',error);}}
  rangeOverlay=null;rangeOverlayHost=null;rangeOverlayKey=null;
}
function paintRangeIndicator(){
  if(!canvas?.ready || typeof PIXI==='undefined'){clearRangeOverlay();return;}
  const controlled=selectedTokens();
  const token=dragPreview?.token||(controlled.length===1?controlled[0]:null);
  const reach=token?actualRange(getUnit(token.actor)):0;
  if(!token || !reach || token.isVisible===false){clearRangeOverlay();return;}
  const host=typeof canvas?.interface?.addChild==='function'?canvas.interface:canvas?.controls;
  if(!host){clearRangeOverlay();return;}
  try{
    if(!rangeOverlay || rangeOverlay.destroyed || rangeOverlayHost!==host){
      clearRangeOverlay();rangeOverlay=new PIXI.Graphics();rangeOverlay.eventMode='none';host.addChild(rangeOverlay);rangeOverlayHost=host;
    }
    const points=dragPreview?.points||[];
    const pos=points.at(-1)||token.document,center=pixelCentre({width:token.document.width,height:token.document.height,x:pos.x,y:pos.y});
    const key=`${S()?.id}|${token.id}|${Math.round(pos.x)}|${Math.round(pos.y)}|${reach}|${hexGrid()?'hex':'square'}`;
    if(rangeOverlayKey===key)return;
    rangeOverlayKey=key;
    const g=rangeOverlay;g.clear();
    if(hexGrid()&&reach>32){
      const start=hexAt(center);
      const tips=Array.from({length:7},(_,i)=>{const d=HEX_DIRECTIONS[i%6];return pixelCentre({...hexPosition({q:start.q+d.q*reach,r:start.r+d.r*reach,s:start.s+d.s*reach}),width:1,height:1});});
      for(let i=1;i<tips.length;i++)drawShot(g,tips[i-1],tips[i],{color:0xff6a79,width:2,radius:0});
    }else if(hexGrid()){
      const grid=hexGrid(),start=hexAt(center);
      // Each ring is expressed as actual hexes, not Euclidean pixel distance.
      for(let dq=-reach;dq<=reach;dq++) for(let dr=Math.max(-reach,-dq-reach);dr<=Math.min(reach,-dq+reach);dr++){
        const hex={q:start.q+dq,r:start.r+dr,s:start.s-dq-dr};
        const verts=grid.getVertices(grid.cubeToOffset(hex));
        if(!verts?.length)continue;
        const points=verts.flatMap(v=>[v.x,v.y]);
        if(typeof g.poly==='function' && typeof g.fill==='function' && typeof g.stroke==='function')g.poly(points,true).fill({color:0xff3747,alpha:0.08}).stroke({color:0xff6a79,alpha:0.42,width:1.1});
        else g.lineStyle(1.1,0xff6a79,.42).beginFill(0xff3747,.08).drawPolygon(points).endFill();
      }
    }else{
      const grid=gridSize(),cx=center.x,cy=center.y;
      const half=(reach+.5)*grid;gwSquareRange(g,cx-half,cy-half,2*half);
    }
    if(dragPreview){
      const at=p=>pixelCentre({...p,width:token.document.width,height:token.document.height});
      for(let i=1;i<points.length;i++)drawShot(g,at(points[i-1]),at(points[i]),{color:0x58e1ff,width:4,radius:3});
      const source={id:token.id,center,document:token.document};
      for(const enemy of canvas.tokens.placeables||[]){
        const u=getUnit(enemy.actor);
        if(!enemy.isVisible||!u||!['active','routed'].includes(u.status)||u.hp<=0||u.faction===getUnit(token.actor).faction)continue;
        const distance=hexGrid()?cubeDistance(hexAt(center),hexAt(enemy.center)):cellsBetween(center.x,center.y,enemy.center.x,enemy.center.y,gridSize());
        if(distance>reach)continue;
        const blocked=sightBlocked(source,enemy),c=enemy.center,r=gridSize()*.40;
        const color=blocked?0xee635c:0x54f297;
        const verts=Array.from({length:7},(_,i)=>({x:c.x+r*Math.cos(i*Math.PI/3),y:c.y+r*Math.sin(i*Math.PI/3)}));
        for(let i=1;i<verts.length;i++)drawShot(g,verts[i-1],verts[i],{color,width:4,radius:1});
      }
    }
  }catch(error){clearRangeOverlay();console.warn('GW Tactical: range indicator unavailable',error);}
}

function actorType() { return 'unit'; }

function chooseOptions(options, selected) {
  return Object.entries(options).map(([v, label]) => `<option value="${html(v)}" ${v===selected?'selected':''}>${html(label)}</option>`).join('');
}

/** Player-side roster picker: no arbitrary stats, only templates approved for that side. */
async function playerCreateUnit(requestedSide=null){
  if(game.user.isGM)return unitEditor(null,{side:requestedSide||'a'});
  const side=userSide();
  if(requestedSide && requestedSide!==side)return fail('Нельзя создавать отряды для чужой стороны.');
  if(!side || !canPrepareSide(side))return fail('Нет доступной стороны или подготовка уже закрыта.');
  const faction=getSetup().sides[side].faction;
  const taint=chaosState();
  const templates=templatesForFaction(faction).filter(canRecruitTemplate);
  if(faction==='chaos' && !taint)return fail('Не найден доступный лист Хаоса. Включи мод «Фракции» и назначь участника.');
  if(faction==='chaos' && !templates.length)return fail('Пока не открыт ни один тир. В листе Хаоса требуется минимум 1000 скверны.');
  const available=templates;
  if(!available.length)return fail('Для этой фракции пока нет готовых подразделений.');
  const cards=available.map((t,i)=>`<button type="button" class="gw-roster-card ${i===0?'gw-roster-card-active':''}" data-gw-player-template="${html(t.id)}" data-gw-tier="${t.tier||0}" aria-pressed="${i===0?'true':'false'}"><img src="${html(t.img)}" alt=""><span>${html(t.name)}</span><small>${t.personnel} бойцов · ${hpFromPersonnel(t.personnel,t.hpPerTen)} HP</small></button>`).join('');
  const d=await DialogV2.input({window:{title:'Битва — создать отряд'},position:{width:600},content:`<div class="gw-roster-dialog gw-player-roster-dialog">
    <p>Сторона: <strong>${html(sideName(side))}</strong></p>

    <p class="gw-roster-hint">Выбери подразделение из разрешённого ростера своей фракции.${faction==='chaos'?` Скверна: ${taint.taint}/10000 · открыты тиры I–${taint.tier}.`:''}</p>
    ${faction==='orks'?`<label class="gw-roster-tier-choice">Категория <select name="orkClass">${Object.entries(ORK_ROSTER_CLASSES).map(([key,name])=>`<option value="${html(key)}">${html(name)}</option>`).join('')}</select></label>`:''}
    ${faction==='chaos'?`<label class="gw-roster-tier-choice">Тир отряда <select name="chaosTier">${Array.from({length:10},(_,i)=>`<option value="${i+1}" ${i+1>taint.tier?'disabled':''}>${i+1} тир ${i+1>taint.tier?'🔒':''}</option>`).join('')}</select></label>`:''}
    <div class="gw-roster-grid">${cards}</div>
    <input type="hidden" name="templateId" value="${html(available[0].id)}">
    <div class="gw-roster-batch-fields"><label class="gw-roster-name">Название подразделения<input name="name" maxlength="100" value="${html(available[0].name)}" required></label>
    <label class="gw-roster-quantity">Количество отрядов<input name="quantity" type="number" min="1" max="40" step="1" value="1" required></label></div>
    <p class="gw-roster-batch-note">Будут созданы независимые отряды. У каждого останутся стандартная численность и HP своего шаблона. Максимум 40 за один раз.</p>
    <p class="gw-roster-disclaimer">Базовые характеристики применяются автоматически. Менять их может только ведущий.</p>
    </div>`,ok:{label:'Создать в своей армии'},render:(event,dialog)=>{
      const root=dialog.element?.querySelector?.('.gw-player-roster-dialog');if(!root)return;
      const orkSelect=root.querySelector('[name="orkClass"]');
      orkSelect?.addEventListener('change',()=>{
        root.querySelectorAll('[data-gw-player-template]').forEach(btn=>{
          const t=available.find(v=>v.id===btn.dataset.gwPlayerTemplate);
          btn.hidden=orkSelect.value!=='all' && t?.category!==orkSelect.value;
        });
        root.querySelector('[data-gw-player-template]:not([hidden])')?.click();
      });
      const tierSelect=root.querySelector('[name="chaosTier"]');
      const showTier=()=>{if(!tierSelect)return;const rank=Number(tierSelect.value);
        root.querySelectorAll('[data-gw-player-template]').forEach(btn=>btn.hidden=Number(btn.dataset.gwTier)!==rank);
        const current=root.querySelector('[data-gw-player-template]:not([hidden])');if(current)current.click();};
      tierSelect?.addEventListener('change',showTier);
      root.addEventListener('click',e=>{
        const btn=e.target.closest('[data-gw-player-template]');if(!btn)return;
        const id=btn.dataset.gwPlayerTemplate,t=available.find(x=>x.id===id);if(!t)return;
        root.querySelector('input[name="templateId"]').value=id;
        root.querySelector('input[name="name"]').value=t.name;
        root.querySelectorAll('[data-gw-player-template]').forEach(b=>{
          b.classList.toggle('gw-roster-card-active',b===btn);
          b.setAttribute('aria-pressed',String(b===btn));
        });
      });
      if(tierSelect)showTier();
    }});
  if(!d)return;
  const f=k=>d?.get?.(k)??d?.[k];
  const quantity=parseBatchCount(f('quantity'));
  if(quantity===null)return fail('Количество отрядов должно быть целым числом от 1 до 40.');
  requestGM('create',{templateId:String(f('templateId')),name:String(f('name')||'').slice(0,100),quantity});
}

/** Apply one approved god blessing. Server-side validation occurs for player requests. */
async function applyChaosBlessing(actor, god, level, {byGM=false}={}) {
  if(!game.user.isGM)return fail('Изменять боевые свойства может только ведущий.');
  const unit=getUnit(actor),state=chaosState();
  if(!unit || unit.faction!=='chaos')return fail('Выбери отряд Хаоса.');
  if(!validateBlessing(god,level,state))return fail('Для этого дара недостаточно благосклонности бога в листе фракции.');
  if(unit.chaosBlessing && !byGM)return fail('Отряд уже имеет один дар. Сменить его может только GM.');
  if(unit.chaosBlessing && byGM){
    const okay=await DialogV2.confirm({window:{title:'Заменить дар Хаоса?'},content:'<p>У отряда уже есть благословение. Заменить его новым? Одновременно действует только один дар.</p>',yes:{label:'Заменить'},no:{label:'Отмена'}});
    if(!okay)return;
  }
  await actor.setFlag(MOD,'unit',grantBlessing(unit,god,level));
  await recordBattleEvent('blessing','Дар Хаоса',`${actor.name} получил благословение ${CHAOS_GODS.find(g=>g.id===god)?.label} (${level} ур.).`);
  notice(`Благословение применено к ${actor.name}.`);refresh();
}
/** Chaos blessing picker: GM controls state; players request it on their own squads. */
async function chooseChaosBlessing(actor){
  const unit=getUnit(actor);if(!unit || unit.faction!=='chaos')return fail('Выбери отряд Хаоса.');
  if(!game.user.isGM && (!userSide() || assignedSide(actor)!==userSide()))return fail('Это не твой отряд.');
  if(!game.user.isGM && unit.chaosBlessing)return fail('У отряда уже есть дар Хаоса.');
  const state=chaosState();if(!state)return fail('Лист Хаоса недоступен. Проверь мод «Фракции».');
  const options=CHAOS_GODS.flatMap(g=>Array.from({length:3},(_,i)=>({god:g,level:i+1})))
    .filter(x=>validateBlessing(x.god.id,x.level,state));
  if(!options.length)return fail('Ни один бог пока не открыл благословения. Ведущий устанавливает благосклонность в моде «Фракции».');
  const rows=options.map(x=>`<option value="${x.god.id}:${x.level}">${html(x.god.label)} · ${x.level} ур. — ${html(x.god.effect)} ${x.god.id==='nurgle'?x.level*5:x.level}</option>`).join('');
  const response=await DialogV2.input({window:{title:`Дар Хаоса: ${actor.name}`},content:`<p>Выбери <b>одно</b> благословение. Доступны лишь открытые уровни.</p><label>Дар <select name="blessing">${rows}</select></label><p>Нургл: дополнительные HP отдельно от основных; пока они есть, основная мораль и штрафы потерь не изменяются.</p>`,ok:{label:'Применить дар'}});
  if(!response)return;
  const value=String(response.get?.('blessing')??response.blessing??'');
  const [god,rank]=value.split(':'),level=Number(rank);
  if(!validateBlessing(god,level,state))return fail('Дар недоступен по текущей благосклонности.');
  if(game.user.isGM)return applyChaosBlessing(actor,god,level,{byGM:true});
  requestGM('chaosBless',{actorId:actor.id,god,level});
}

/** Upgrades can be selected by a faction owner, but the GM validates and saves. */
async function applyOrkUpgrade(actor,id){
  if(!game.user.isGM)return fail('Запись улучшений выполняет ведущий.');
  const unit=getUnit(actor),state=orkState();
  if(!unit||unit.faction!=='orks')return fail('Выбери орочий отряд.');
  if(!state)return fail('Нет листа фракции Орков. Проверь мод «Фракции».');
  const reason=upgradeAvailability(unit,id,state.slots);if(reason)return fail(reason);
  const info=ORK_UPGRADE_BY_ID[id];
  await actor.setFlag(MOD,'unit',grantOrkUpgrade(unit,id,state.slots));
  await recordBattleEvent('upgrade','Орочье улучшение',`${actor.name}: ${info.name} (слоты ${usedOrkSlots(getUnit(actor))}/${state.slots})`);
  notice(`Отряду «${actor.name}» выдано: ${info.name}. Металл пока не списывается.`);
  refresh();
}
async function chooseOrkUpgrade(actor){
  const unit=getUnit(actor);if(!unit||unit.faction!=='orks')return fail('Выбери орочий отряд.');
  if(!game.user.isGM&&(!userSide()||assignedSide(actor)!==userSide()))return fail('Это не твой отряд.');
  const state=orkState();if(!state)return fail('Лист Орков недоступен. Включи мод «Фракции» и назначь участника.');
  const count=usedOrkSlots(unit);
  const groups=ORK_CATEGORIES.map(cat=>{
    const options=ORK_UPGRADES.filter(u=>u.category===cat.id).map(u=>{
      const reason=upgradeAvailability(unit,u.id,state.slots);
      const rank=(unit.upgrades||[]).filter(x=>x.startsWith(`ork:${u.id}:`)).length;
      const price=u.metal+(u.repeatable?rank*5:0);
      return `<option value="${html(u.id)}" ${reason?'disabled':''}>${html(u.name)} — ${html(u.effect)} · ${price} металла${u.slots>1?` · ${u.slots} слота`:''}${reason?` (недоступно: ${html(reason)})`:''}</option>`;
    }).join('');
    return `<optgroup label="${html(cat.name)}">${options}</optgroup>`;
  }).join('');
  const hasChoice=ORK_UPGRADES.some(u=>!upgradeAvailability(unit,u.id,state.slots));
  if(!hasChoice)return fail(`Нет доступных улучшений. Слотов использовано ${count}/${state.slots}.`);
  const result=await DialogV2.input({window:{title:`Улучшения орков — ${actor.name}`},
    position:{width:690},content:`<div style="display:grid;gap:10px"><p>ВАААГХ! ${state.level} · занято <b>${count}/${state.slots}</b> слотов. Простые улучшения можно взять трижды, другие — один раз.</p><label>Улучшение<select name="orkUpgrade" style="width:100%">${groups}</select></label><p>Цены показаны для будущей экономики. <b>Металл и зубы пока не списываются.</b> Боевые/тактические эффекты, кроме числовых, фиксируются как описание для ГМ.</p></div>`,
    ok:{label:'Выдать улучшение'}});
  if(!result)return;
  const id=String(result.get?.('orkUpgrade')??result.orkUpgrade??'');
  const err=upgradeAvailability(unit,id,state.slots);if(err)return fail(err);
  if(game.user.isGM)return applyOrkUpgrade(actor,id);
  requestGM('orkUpgrade',{actorId:actor.id,id});
}

/** Compact faction-specific squad editor. Advanced overrides are GM-only and collapsed by default. */
async function unitEditor(actor = null, {side=null} = {}) {
  if (!checkGM()) return;
  // The side sets the faction. A participant must never have to reselect it.
  const fixedSide=actor?assignedSide(actor):(side||'a');
  const fixedFaction=actor?getUnit(actor)?.faction:getSetup()?.sides?.[fixedSide]?.faction;
  if(!fixedFaction)return fail('Сначала задай фракцию в настройках армий.');
  const recruitable=templatesForFaction(fixedFaction).filter(canRecruitTemplate);
  if(!actor && !recruitable.length)return fail('Для выбранной фракции пока нет доступных подразделений. Проверь ростер и уровень скверны.');
  const initialTemplate=recruitable[0]||RT_ROSTER[0];
  const old=getUnit(actor);
  const initial=old || templateToUnit(initialTemplate,fixedFaction) || {...templateToUnit(RT_ROSTER[0],'rt1'),faction:fixedFaction,templateId:'test-infantry'};
  const d=makeUnit(initial);
  const initialId=old?.templateId || initialTemplate.id;
  const template=ALL_ROSTER_BY_ID[initialId];
  const displayName=actor?.name || template?.name || 'Гвардейцы';
  const portrait=actor?.img || template?.img || `systems/koronus/battle/assets/squad.webp`;
  const fclasses={all:'Все',line:'Линейная пехота',special:'Специалисты',armor:'Бронетехника',artillery:'Артиллерия',air:'Авиация'};
  const categories=Object.entries({...fclasses,...ORK_ROSTER_CLASSES,...Object.fromEntries(Array.from({length:10},(_,i)=>[`tier${i+1}`,`${i+1} тир`]))}).map(([k,v])=>`<option value="${k}" ${k===(template?.category||'all')?'selected':''}>${html(v)}</option>`).join('');
  const lockedFactionLabel=FACTIONS[fixedFaction] || fixedFaction;
  const fallbackTemplate={...RT_ROSTER[0],id:'test-infantry',name:'Тестовая пехота (временная)',img:`systems/koronus/battle/assets/units/infantry.webp`};
  const templateButtons=ALL_ROSTER.map(t=>`<button type="button" class="gw-roster-card" data-gw-template="${html(t.id)}" data-gw-category="${html(t.category)}" aria-pressed="false" title="${html(t.name)}"><img src="${html(t.img)}" alt=""><span>${html(t.name)}</span><small>${t.personnel} бойцов · ${hpFromPersonnel(t.personnel,t.hpPerTen)} HP</small></button>`).join('');
  const response=await DialogV2.input({
    window:{title:actor?`Изменить отряд: ${displayName}`:'Создать боевой отряд'},
    position:{width:690},
    content:`<div class="gw-roster-dialog">
      <div class="gw-roster-fields">
        <label>Фракция (назначена ведущим)<div class="gw-locked-faction">${html(lockedFactionLabel)}</div><input type="hidden" name="faction" value="${html(fixedFaction)}"></label>
        <label>Класс<select name="rosterClass">${categories}</select></label>
      </div>
      <p class="gw-roster-hint">Выбери готовый отряд своей фракции. Хаос использует тиры по скверне. Орочьи характеристики пока тестовые и уточняются ведущим.</p>
      <p class="gw-chaos-tier-label" aria-live="polite"></p>
      <div class="gw-roster-grid">${templateButtons}</div>
      <p class="gw-roster-empty" hidden>Готового ростера для этой фракции пока нет.${actor?' Существующий отряд можно изменить в расширенных параметрах.':' Создание нового отряда без шаблона отключено.'}</p>
      <div class="gw-roster-picked">
        <img class="gw-roster-preview-img" src="${html(portrait)}" alt="Портрет подразделения">
        <div class="gw-roster-preview-info"><strong class="gw-roster-preview-title">${html(displayName)}</strong>
          <span class="gw-roster-preview-count">${d.personnel} бойцов · ${d.hp}/${d.maxHp} HP</span>
          <span class="gw-roster-preview-stats">Движение ${d.movement} кл. · броня ${d.armor} · мощь ${d.power}</span></div>
      </div>
      <div class="gw-roster-batch-fields"><label class="gw-roster-name">Название подразделения<input name="name" value="${html(displayName)}" maxlength="120" required></label>
      ${actor?'':`<label class="gw-roster-quantity">Количество отрядов<input name="quantity" type="number" min="1" max="40" step="1" value="1" required></label>`}</div>
      ${actor?'':`<p class="gw-roster-batch-note">Каждый экземпляр — отдельное подразделение со своими HP и улучшениями. Максимум 40 за одно создание; названия будут пронумерованы.</p>`}
      <input name="templateId" type="hidden" value="${html(initialId)}">
      <details class="gw-roster-advanced"><summary><i class="fa-solid fa-sliders"></i> Расширенные параметры — только для ведущего</summary>
        <p class="gw-roster-advanced-note">Изменения здесь переопределяют значения ростера только у этого отряда. Для специализированного оружия используются временные базовые параметры до утверждения правил.</p>
        <div class="gw-unit-form">
          <label class="gw-span2">Портрет (путь к изображению)<input name="portrait" value="${html(portrait)}" placeholder="modules/.../portrait.webp"></label>
          <label>Численность<input name="personnel" type="number" min="1" value="${d.personnel}"></label>
          <label>HP за 10 бойцов<input name="hpPerTen" type="number" min="1" value="${d.hpPerTen||1}" readonly title="Коэффициент определяется шаблоном"></label>
          <label>Максимальное HP<input name="maxHp" type="number" min="1" value="${d.maxHp}"></label>
          <label>Текущее HP<input name="hp" type="number" min="0" value="${d.hp}"></label>
          <label>Качество (d100)<input name="quality" type="number" min="1" max="100" value="${d.quality}"></label>
          <label>Базовая мощь<input name="basePower" type="number" min="0" value="${d.basePower}"></label>
          <label>Тип юнита<select name="kind">${chooseOptions(UNIT_TYPES,d.kind)}</select></label>
          <label>Оснащённость<select name="equipment">${chooseOptions({'light':'Лёгкая −2','medium':'Средняя +0','heavy':'Тяжёлая +2'},d.equipment)}</select></label>
          <label>Технологии<select name="technology">${chooseOptions({'feral':'Дикие −1','feudal':'Феодальные +0','industrial':'Индустриальные +1','technological':'Технологические +2','imperial':'Имперские +3'},d.technology)}</select></label>
          <label>Движение, клеток<input name="movement" type="number" min="0" value="${d.movement}"></label>
          <label>Укрытие: доп. броня<input name="cover" type="number" min="0" value="${d.cover}"></label>
          <label class="gw-span2"><input type="checkbox" name="blocksSight" ${d.blocksSight?'checked':''}> Огромный титан: перекрывает линию огня</label>
          <label>Основное оружие<input name="weaponName" list="gw-weapon-catalog" value="${html(d.weapon.name)}" title="Название из каталога даёт особенности оружия; выбор из списка подставит его числа"></label>
          <datalist id="gw-weapon-catalog">${WEAPONS.map(w=>`<option value="${html(w.name)}">`).join('')}</datalist>
          <p class="gw-span2 gw-dialog-info gw-weapon-features">${html(weaponFeatureLine(d.weapon.name))}</p>
          <label>Дальность, клеток<input name="range" type="number" min="0" value="${d.weapon.range}"></label>
          <label>Бронепробивание<input name="penetration" type="number" min="0" value="${d.weapon.penetration}"></label>
          <label>Бонус к урону<input name="bonus" type="number" value="${d.weapon.bonus}"></label>
          <label class="gw-span2">Снаряжение (по строке; названия каталога армии)<textarea name="gearLines" rows="2">${html((d.gear||[]).join('\n'))}</textarea></label>
          <label class="gw-span2">Улучшения снаряжения (Ночной покров, Герметичный корпус, модули тау…)<textarea name="improvementLines" rows="2">${html((d.improvements||[]).join('\n'))}</textarea></label>
          <label class="gw-span2">Улучшения (по одному на строку)<textarea name="upgrades" rows="2" ${fixedFaction==='orks'?'readonly title="Орочьи улучшения выдаются через кнопку в тактике"':''}>${html(d.upgrades.map(orkUpgradeLabel).join('\n'))}</textarea></label>
        </div>
      </details>
      <p class="gw-roster-disclaimer">Для Орков и Хаоса численность, HP и боевые характеристики являются временными, пока не утверждены ведущим. Ростеры разделены по фракциям.</p>
    </div>`,
    ok:{label:actor?'Сохранить отряд':'Создать отряд'},
    render:(event,dialog)=>{
      const root=dialog.element?.querySelector?.('.gw-roster-dialog');
      if(!root) return;
      const get=name=>root.querySelector(`[name="${name}"]`);
      let selected=initialId;
      const set=(name,value)=>{const e=get(name);if(e)e.value=String(value??'');};
      const preview=()=>{
        const num=Number(get('personnel')?.value)||0;
        const hp=Number(get('hp')?.value)||0;
        const max=Number(get('maxHp')?.value)||0;
        const bp=Number(get('basePower')?.value)||0;
        const eq=EQUIPMENT[get('equipment')?.value]||0;
        const tech=TECHNOLOGY[get('technology')?.value]||0;
        root.querySelector('.gw-roster-preview-title').textContent=get('name')?.value||'Подразделение';
        root.querySelector('.gw-roster-preview-count').textContent=`${num} бойцов · ${hp}/${max} HP`;
        root.querySelector('.gw-roster-preview-stats').textContent=`Движение ${get('movement')?.value} кл. · броня ${bp} · мощь ${bp+eq+tech}`;
        root.querySelector('.gw-roster-preview-img').src=get('portrait')?.value||`systems/koronus/battle/assets/squad.webp`;
      };
      get('weaponName')?.addEventListener('change',()=>{const w=findWeapon(get('weaponName').value);
        if(w&&w.name===get('weaponName').value){set('range',w.range);set('penetration',w.pen);set('bonus',w.bonus);}
        const info=root.querySelector('.gw-weapon-features');if(info)info.textContent=weaponFeatureLine(get('weaponName').value);});
      const chooseTemplate=(id,initialLoad=false)=>{
        const t=ALL_ROSTER_BY_ID[id] || (id==='test-infantry'?fallbackTemplate:null);
        const valid=templatesForFaction(get('faction').value);
        if(!t || !(valid.includes(t) || (t===fallbackTemplate&&get('faction').value==='orks')) || !canRecruitTemplate(t))return;
        selected=t.id;
        const data=templateToUnit(t,get('faction').value) || {...templateToUnit(RT_ROSTER[0],'rt1'),templateId:'test-infantry',faction:get('faction').value};
        set('templateId',t.id);
        if(!initialLoad){
          set('name',t.name);set('portrait',t.img);
          for(const key of ['personnel','hpPerTen','maxHp','hp','quality','basePower','kind','equipment','technology','movement','cover'])set(key,data[key]);
          set('weaponName',data.weapon.name);set('range',data.weapon.range);set('penetration',data.weapon.penetration);set('bonus',data.weapon.bonus);
          set('upgrades','');
        }
        redraw();preview();
      };
      const setClasses=()=>{
        const faction=get('faction')?.value,select=get('rosterClass');if(!select)return;
        const current=select.value;
        const available=faction==='chaos'?Object.fromEntries(Array.from({length:10},(_,i)=>[`tier${i+1}`,`${i+1} тир`])):faction==='orks'?ORK_ROSTER_CLASSES:fclasses;
        select.innerHTML=Object.entries(available).map(([k,v])=>`<option value="${k}" ${faction==='chaos' && Number(k.slice(4))>(chaosState()?.tier||0)?'disabled':''}>${html(v)}</option>`).join('');
        select.value=Object.hasOwn(available,current)?current:(faction==='chaos'?'tier1':'all');
        const label=root.querySelector('.gw-chaos-tier-label');
        if(label)label.textContent=faction==='chaos'?(chaosState()?`Скверна ${chaosState().taint} · открыт тир ${chaosState().tier}/10`:'Нет доступного листа Хаоса в моде Фракции') : '';
      };
      const redraw=()=>{
        const faction=get('faction')?.value,category=get('rosterClass')?.value;
        const available=templatesForFaction(faction,category).filter(canRecruitTemplate);
        // Legacy test squads can still be edited, but cannot be recruited again.
        root.querySelectorAll('[data-gw-template]').forEach(button=>{
          const t=ALL_ROSTER_BY_ID[button.dataset.gwTemplate] || (button.dataset.gwTemplate==='test-infantry'?fallbackTemplate:null);
          button.hidden=!available.includes(t);
          const active=selected===t?.id;
          button.classList.toggle('gw-roster-card-active',active);
          button.setAttribute('aria-pressed',String(active));
        });
        root.querySelector('.gw-roster-empty').hidden=Boolean(available.length);
        if(!available.length) set('templateId','');
      };
      root.addEventListener('click',e=>{
        const button=e.target.closest('[data-gw-template]');
        if(button)chooseTemplate(button.dataset.gwTemplate);
      });
      root.addEventListener('change',e=>{
        if(e.target?.name==='faction'||e.target?.name==='rosterClass'){
          const faction=get('faction')?.value;
          if(e.target?.name==='faction')setClasses();
          const available=templatesForFaction(faction,get('rosterClass')?.value).filter(canRecruitTemplate);
          // Legacy test squads can still be edited, but cannot be recruited again.
          if(available.length && (!(ALL_ROSTER_BY_ID[selected]|| (selected==='test-infantry'?fallbackTemplate:null)) || !available.includes(ALL_ROSTER_BY_ID[selected]||fallbackTemplate))) chooseTemplate(available[0].id);
          else {if(!available.length){selected='';set('templateId','');}redraw();preview();}
        }
      });
      root.addEventListener('input',e=>{
        if(e.target?.name==='personnel'){
          const hpPerTen=Number(get('hpPerTen')?.value)||1;
          const computed=hpFromPersonnel(Number(e.target.value)||0,hpPerTen);
          set('maxHp',computed);set('hp',computed);
        }
        preview();
      });
      setClasses();
      if(!actor){chooseTemplate(initialId||initialTemplate.id);}else{redraw();preview();}
    }
  });
  if(!response)return;
  const f=k=>response?.get?.(k) ?? response[k];
  const faction=fixedFaction;
  if(String(f('faction')||'')!==fixedFaction)return fail('Фракция этого отряда закреплена за выбранной армией.');
  const templateId=String(f('templateId')||'');
  const chosen=ALL_ROSTER_BY_ID[templateId] || (actor&&templateId==='test-infantry'&&faction==='orks'?{id:'test-infantry',name:'Тестовая пехота'}:null);
  if(!actor && (!chosen || !templatesForFaction(faction).includes(chosen))) {
    return fail('Можно создавать только отряды из ростера назначенной фракции.');
  }
  if(!actor && faction==='chaos' && !canRecruitTemplate(chosen))return fail('Недостаточно скверны для найма этого тира. Проверь лист фракции Хаоса.');
  if(actor && assignedSide(actor) && faction!==d.faction)return fail('Отряды закреплены за армией. Для смены фракции удали отряд и создай новый.');
  const upgrades=faction==='orks' ? [...(d.upgrades||[])] : String(f('upgrades')||'').split(/\r?\n|,/).map(s=>s.trim()).filter(Boolean).slice(0,30);
  const maxHp=Math.max(1,Math.floor(Number(f('maxHp'))||1));
  const hp=clamp(Math.floor(Number(f('hp'))||0),0,maxHp);
  const unit=makeUnit({...d,
    faction,templateId:chosen?.id && (templatesForFaction(faction).includes(chosen)||(actor&&templateId==='test-infantry')) ? chosen.id : (actor&&faction===d.faction?d.templateId:''),
    hpPerTen:Number(f('hpPerTen'))||d.hpPerTen||1,
    kind:f('kind'),personnel:Number(f('personnel')),maxHp,hp,
    quality:Number(f('quality')),basePower:Number(f('basePower')),
    equipment:f('equipment'),technology:f('technology'),movement:Number(f('movement')),
    cover:Number(f('cover')),blocksSight:Boolean(f('blocksSight')),upgrades,
    activeUpgrades:d.recoveryPending?d.activeUpgrades.filter(x=>upgrades.includes(x)):upgrades,
    weapon:{name:f('weaponName'),range:Number(f('range')),penetration:Number(f('penetration')),bonus:Number(f('bonus'))},
    gear:String(f('gearLines')??(d.gear||[]).join('\n')).split(/\r?\n/).map(s=>s.trim()).filter(Boolean).slice(0,40),
    improvements:String(f('improvementLines')??(d.improvements||[]).join('\n')).split(/\r?\n/).map(s=>s.trim()).filter(Boolean).slice(0,40)
  });
  const nextPortrait=String(f('portrait')||portrait).slice(0,512);
  const nextName=String(f('name')||chosen?.name||displayName).trim().slice(0,120);
  const quantity=actor?1:parseBatchCount(f('quantity'));
  if(quantity===null)return fail('Количество отрядов должно быть целым числом от 1 до 40.');
  const selectedSide=fixedSide;
  if(!actor && selectedSide!==fixedSide)return fail('Отряд нельзя добавить в чужую армию.');
  if(!actor && (isSceneActive() || isSideReady(selectedSide)))return fail('Создавать отряды можно только до подтверждения расстановки и начала боя.');
  if(!actor && !selectedSide)return fail('Сначала настрой две армии. Новые отряды сразу зачисляются в свою армию.');
  if(actor){
    const oldPortrait=actor.img;
    await actor.update({name:nextName,img:nextPortrait,'prototypeToken.texture.src':tokenPortrait(nextPortrait),'prototypeToken.texture.fit':'contain','prototypeToken.texture.scaleX':1,'prototypeToken.texture.scaleY':1,'prototypeToken.name':nextName,'prototypeToken.ring':ringForFaction(faction,tokenPortrait(nextPortrait)),[`flags.${MOD}.unit`]:unit});
    // Updating an existing squad also updates its in-scene ring color (faction) and art.
    const tokens=(S()?.tokens||[]).filter(t=>t.actorId===actor.id);
    if(tokens.length){
      const updates=tokens.map(t=>({_id:t.id,ring:ringForFaction(faction,tokenPortrait(nextPortrait)),'texture.fit':'contain','texture.scaleX':1,'texture.scaleY':1,'texture.src':tokenPortrait(nextPortrait)}));
      await S().updateEmbeddedDocuments('Token',updates);
    }
  }else{
    let lastCreated=null;
    let createdCount=0,createdIds=[];
    for(let i=0;i<quantity;i++){
      const name=squadBatchName(nextName,i,quantity);
      // Each new Actor gets an independent copy of the base stats; later damage is per-squad.
      const {folderId,PATHS}=await import('../../core/folders.mjs');
      const created=await Actor.create({name,folder:await folderId('Actor',PATHS.groundBattle(S()?.name)),type:actorType(),img:nextPortrait,
        flags:{[MOD]:{unit:(foundry.utils?.deepClone?.(unit) ?? structuredClone(unit))}},prototypeToken:{name,actorLink:true,width:1,height:1,displayName:20,texture:{src:tokenPortrait(nextPortrait),fit:'contain',scaleX:1,scaleY:1},ring:ringForFaction(faction,tokenPortrait(nextPortrait))}});
      lastCreated=created;createdIds.push(created.id);
      createdCount++;
    }
    if(createdIds.length){const old=battleRoster();await S().setFlag(MOD,'battleRoster',{...old,[selectedSide]:[...(old[selectedSide]||[]),...createdIds]});await giveSideOwnership(selectedSide);}
    if(panel && lastCreated)panel.selectedActorId=lastCreated.id;
    notice(`Создано отрядов: ${createdCount}. Они уже включены в свою армию — используй «Авторасстановка».`);
  }
  refresh();
}

/** GM-only deployment: auto-place in the left/right staging area, never on other tokens. */
// ---------- Зоны расстановки (кисть ведущего): клетки field.cells[k].d = 'a'|'b', amb — засада ----------
/** Все клетки сцены (центр внутри поля). */
function sceneCells(){
  const grid=hexGrid();if(!grid)return [];
  const rect=sceneDims()?.sceneRect||sceneDims()?.rect||{x:0,y:0,width:2000,height:2000},size=gridSize(),seen=new Map();
  for(let y=rect.y+size*.3;y<rect.y+rect.height;y+=size*.4)for(let x=rect.x+size*.3;x<rect.x+rect.width;x+=size*.4){
    const c=hexAt({x,y}),k=BF.cellKey(c);if(seen.has(k))continue;const tl=hexPosition(c),ctr=pixelCentre({x:tl.x,y:tl.y,width:1,height:1});
    if(ctr.x<rect.x+size*.5||ctr.y<rect.y+size*.5||ctr.x>rect.x+rect.width-size*.5||ctr.y>rect.y+rect.height-size*.5)continue;
    seen.set(k,{...c,cx:ctr.x,cy:ctr.y});}
  return [...seen.values()];
}
/** План расстановки от глобальной карты (своё правило): siege — защитник в центре, штурмующие по краям;
 *  ambush — жертва колонной посередине, засада — везде, кроме колонны (клетки засады). Рисунок кистью всегда важнее плана. */
function planCellsOf(side){
  const plan=S()?.getFlag?.(MOD,'deployPlan');if(!plan||!hexGrid())return [];
  const rect=sceneDims()?.sceneRect||sceneDims()?.rect,cells=sceneCells();if(!rect||!cells.length)return [];
  const mid={x:rect.x+rect.width/2,y:rect.y+rect.height/2},centre=hexAt(mid),size=gridSize();
  if(plan.mode==='siege'){const R=Math.max(3,Math.round(Math.min(rect.width,rect.height)/size*0.18));
    return plan.defender===side?cells.filter(c=>cubeDistance(c,centre)<=R):cells.filter(c=>cubeDistance(c,centre)>=R+5);}
  if(plan.mode==='ambush'){
    // Жертва — колонна посередине (порядок в колонне выбирает она); засада — где угодно, кроме колонны жертвы.
    const column=c=>Math.abs(c.cy-mid.y)<=size*1.3&&Math.abs(c.cx-mid.x)<=rect.width*.35;
    if(plan.ambusher===side)return cells.filter(c=>!column(c)).map(c=>({...c,amb:true}));
    return cells.filter(column);}
  return [];
}
const deployCellsOf=side=>{if(!hexGrid())return [];const f=fieldData(),marked=Object.entries(f?.cells||{}).filter(([,c])=>c?.d);
  if(!marked.length)return planCellsOf(side);
  return marked.filter(([,c])=>c.d===side).map(([k,c])=>{const [q,r]=k.split(',').map(Number);return {q,r,s:-q-r,amb:Boolean(c.amb)};});};
/** Можно ли поставить отряд стороны side в позицию pos (верхний левый угол). Без размеченных клеток — где угодно. */
function deployAllowed(side,doc,pos){
  const cells=deployCellsOf(side);if(!cells.length)return true;
  const cube=hexAt(pixelCentre({x:pos.x,y:pos.y,width:doc?.width||1,height:doc?.height||1}));
  return cells.some(c=>c.q===cube.q&&c.r===cube.r);
}
function nextDeploymentPosition(side){
  {const cells=deployCellsOf(side);if(cells.length){
    for(const c of cells){const p=hexPosition(c);if(!occupiedAt({id:'',width:1,height:1},p))return p;}
    return null;}}
  const area=sceneDims()?.sceneRect||sceneDims()?.rect||{x:0,y:0,width:2000,height:2000};
  const size=gridSize(),occupied=[...(S()?.tokens||[])];
  const grid=sceneGrid(),seen=new Set();
  const startX=side==='b'?0.66:0.06,endX=side==='b'?0.94:0.34;
  // Sample whole-hex positions and deduplicate irregular/offset hex grid cells.
  for(let y=area.y+size*.8;y<area.y+area.height-size*.8;y+=size*.65){
    for(let frac=startX;frac<endX;frac+=Math.max(size*.75/area.width,.009)){
      const center={x:area.x+frac*area.width,y};
      let point=center,key;
      if(hexGrid()){
        const cell=hexAt(center);key=`${cell.q}:${cell.r}:${cell.s}`;
        if(seen.has(key))continue;
        point=hexPosition(cell);
      }else{
        point={x:area.x+Math.floor((center.x-area.x)/size)*size,y:area.y+Math.floor((y-area.y)/size)*size};
        key=`${point.x}:${point.y}`;
        if(seen.has(key))continue;
      }
      seen.add(key);
      if(point.x<area.x || point.y<area.y || point.x+size>area.x+area.width || point.y+size>area.y+area.height)continue;
      const blocked=occupied.some(t=>hexGrid() ? cubeDistance(hexAt(pixelCentre(t)),hexAt(pixelCentre({...point,width:1,height:1})))===0 :
        (point.x<t.x+(t.width||1)*size&&point.x+size>t.x&&point.y<t.y+(t.height||1)*size&&point.y+size>t.y));
      if(!blocked)return point;
    }
  }
  return null;
}
async function placeActorToken(actor,point){
  const doc=await actor.getTokenDocument({name:String(actor.name),x:point.x,y:point.y,actorLink:true,width:1,height:1,
    texture:{src:tokenPortrait(actor.img||`systems/koronus/battle/assets/squad.webp`),fit:'contain',scaleX:1,scaleY:1},ring:ringForFaction(getUnit(actor)?.faction,tokenPortrait(actor.img))});
  const data=doc.toObject();data.name=String(actor.name||'Отряд');
  const created=await S().createEmbeddedDocuments('Token',[data]);
  return created?.[0]||null;
}
/** Высадить пассажира из машины на клетку dest (верхний левый угол); в этот ход у него остаётся ap ОД. */
async function unloadPassenger(host,actor,dest,{ap=1}={}){
  const hu=getUnit(host.actor);await host.actor.setFlag(MOD,'unit',{...hu,cargo:cargoOf(hu).filter(x=>x!==actor.id)});
  await actor.setFlag(MOD,'unit',{...getUnit(actor),embarkedIn:null});
  const doc=await placeActorToken(actor,{x:Math.round(dest.x),y:Math.round(dest.y)});if(!doc)return null;
  await doc.setFlag(MOD,'turn',{round:getRound(),ap,moves:0,attacked:false});
  return tokenObj(doc.id);
}
/** Машина уничтожена: пассажиры выскакивают на соседние клетки (d10 урона без брони); нет места — отряд гибнет. */
async function bailOut(token,host){
  const out=[],centre=hexGrid()?hexAt(token.center):null;
  const cells=centre?HEX_DIRECTIONS.map(d=>({q:centre.q+d.q,r:centre.r+d.r,s:centre.s+d.s})):[];
  for(const pid of cargoOf(host)){
    const pa=game.actors.get(pid);if(!pa)continue;
    const cell=cells.find(c=>!occupiedAt({id:'',width:1,height:1},hexPosition(c)));
    if(!cell){await pa.setFlag(MOD,'unit',{...getUnit(pa),embarkedIn:null,hp:0,status:'destroyed'});out.push(`«${pa.name}» гибнет в машине`);continue;}
    const nt=await unloadPassenger(token,pa,hexPosition(cell),{ap:0});
    const die=(await (new Roll(`1d${BAIL_OUT_DIE}`)).evaluate()).total;
    const r=nt?await applyDamageToActor(nt,die):null;out.push(`«${pa.name}» выскакивает: −${r?.damage??die} HP`);
  }
  await token.actor.setFlag(MOD,'unit',{...getUnit(token.actor),cargo:[]});
  if(out.length)await recordBattleEvent('attack','Транспорт уничтожен',`${tokenLabel(token)}: ${out.join('; ')}.`);
}
async function deployUnit(actor,{silent=false}={}){
  if(!checkGM())return false;
  if(!actor || !isTactical(actor))return fail('Выбери отряд для размещения.');
  if(getUnit(actor)?.status!=='active')return fail('Неактивный отряд нельзя разместить.');
  const side=assignedSide(actor);
  if(getSetup()&&!side)return fail('Отряд должен быть включён в состав армии.');
  if(S()?.tokens?.some?.(t=>t.actorId===actor.id))return false;
  if(!S())return fail('Открой тактическую сцену.');
  {const eu=getUnit(actor);if(eu?.embarkedIn){ // сидит в машине на этой сцене — не выставлять; осталось с прошлого боя — высадить
    const host=[...(S().tokens||[])].find(t=>t.actorId===eu.embarkedIn);
    if(host&&cargoOf(getUnit(host.actor)).includes(actor.id))return false;
    await actor.setFlag(MOD,'unit',{...eu,embarkedIn:null});}}
  const point=nextDeploymentPosition(side||'a');
  if(!point){if(!silent)fail('Недостаточно свободных клеток в зоне расстановки.');return false;}
  try{
    const created=await placeActorToken(actor,point);
    if(!created)return false;
    if(!silent)notice(`Размещён отряд «${actor.name}».`);
    refresh();return true;
  }catch(error){console.error('GW Tactical: deployment',error);if(!silent)fail('Ошибка расстановки — смотри F12.');return false;}
}
async function autoDeploy(side=null){
  if(!checkGM()||!S()||!getSetup())return;
  if(isSceneActive())return fail('Расстановка доступна только до начала боя.');
  const valid=side?[side]:['a','b'];
  let placed=0,missing=0,aboard=0;
  const inside=actor=>{const e=getUnit(actor)?.embarkedIn;if(!e)return false;const host=[...(S().tokens||[])].find(t=>t.actorId===e);return Boolean(host&&cargoOf(getUnit(host.actor)).includes(actor.id));};
  for(const sideKey of valid){
    for(const id of battleRoster()[sideKey]||[]){
      const actor=game.actors.get(id);
      if(!isTactical(actor)||getUnit(actor)?.status!=='active'||S().tokens.some(t=>t.actorId===id))continue;
      if(inside(actor)){aboard++;continue;} // сидит в машине на поле — не ошибка расстановки
      if(await deployUnit(actor,{silent:true}))placed++;else missing++;
    }
  }
  notice(`Авторасстановка: размещено ${placed}; не удалось разместить ${missing}${aboard?`; в машинах ${aboard}`:''}.`);
  refresh();
}

// ---------- Снаряжение армии: активные особенности ----------
const enemiesOf = token => (canvas?.tokens?.placeables||[]).filter(t=>isTactical(t.actor)&&assignedSide(t.actor)&&assignedSide(t.actor)!==assignedSide(token.actor)&&getUnit(t.actor)?.hp>0&&getUnit(t.actor)?.status!=='merged');
const pointCellDistance = (token,point) => hexGrid()?cubeDistance(hexAt(pixelCentre(token.document)),hexAt(point)):Math.round(Math.hypot(pixelCentre(token.document).x-point.x,pixelCentre(token.document).y-point.y)/gridSize());
async function revealToken(token,reason){
  if(!isStealthed(token))return;
  await token.document.setFlag(MOD,'stealth',{on:false,revealedRound:getRound(),reason});
  await recordBattleEvent('stealth','Невидимка обнаружен',`${tokenLabel(token)} раскрыт: ${reason}.`);
}
/** Ведущий: невидимок в радиусе обнаружения вражеских отрядов раскрывают. */
let sweeping=false;
async function detectionSweep(){
  if(!game.user.isGM||game.user.id!==primaryActiveGM()||!isSceneActive()||sweeping)return;
  sweeping=true;
  try{
    for(const t of (canvas?.tokens?.placeables||[]).filter(x=>isTactical(x.actor)&&isStealthed(x))){
      const dp=BF.WEATHER[fieldWeather()].detectPenalty||0;
      const spotter=enemiesOf(t).find(e=>{const r=Math.max(0,gearProfile(getUnit(e.actor)).detectRadius-dp);return r>0&&getDistance(e,t)<=r;});
      if(spotter)await revealToken(t,`обнаружен отрядом «${tokenLabel(spotter)}»`);
    }
  }finally{sweeping=false;}
}
/** Войти в невидимость (1 ОД). Делает владелец отряда: флаги своего токена ему доступны. */
async function enterStealth(token){
  if(!token||!mayAct(token))return;
  const u=getUnit(token.actor),lvl=gearProfile(u).stealthLevel,state=getTokenState(token);
  if(!lvl)return fail('У отряда нет снаряжения для невидимости.');
  if(isStealthed(token))return fail('Отряд уже невидим.');
  if((Number(u.fx?.frenzy)||0)>0)return fail('Под френзоном скрываться нельзя.');
  if(lvl<4&&(state.moves>0||state.attacked))return fail('Чтобы скрыться, отряд не должен двигаться и атаковать в этом раунде (с 4-го уровня — без условий).');
  if(lvl<6&&enemiesOf(token).some(e=>getDistance(e,token)<=1))return fail('Враг на соседней клетке: скрыться можно только с 6-м уровнем невидимости.');
  await updateState(token,{ap:state.ap-1});
  await token.document.setFlag(MOD,'stealth',{on:true,round:getRound(),level:lvl});
  await recordBattleEvent('stealth','Отряд скрылся',`${tokenLabel(token)} уходит в невидимость (уровень ${lvl}).`);
  notice(`${tokenLabel(token)}: невидимость, уровень ${lvl}.`);
  refresh();
}
/** Щелчок по сцене для выбора точки (разведка сервочерепом/ястребом). */
function pickScenePoint(message='Щёлкните по клетке, куда отправить разведку (Esc — отмена).'){
  return new Promise(resolve=>{
    notice(message);
    const stage=canvas.stage;
    const done=p=>{stage.off('pointerdown',onDown);document.removeEventListener('keydown',onKey);resolve(p);};
    const onDown=e=>{const p=e.data?.getLocalPosition?.(stage)||e.getLocalPosition?.(stage);done(p?{x:p.x,y:p.y}:null);};
    const onKey=e=>{if(e.key==='Escape')done(null);};
    stage.on('pointerdown',onDown);document.addEventListener('keydown',onKey);
  });
}
/** Ведущий: действия снаряжения, затрагивающие чужие отряды (отметка, разведка) и Детокс. */
async function gearAction(kind,token,{target=null,point=null}={}){
  if(!checkGM()||!token||!mayAct(token))return;
  const u=getUnit(token.actor),p=gearProfile(u),state=getTokenState(token);
  if(kind==='mark'){
    if(!p.mark)return fail('Нет магнокля.');
    if(!target||assignedSide(target.actor)===assignedSide(token.actor))return fail('Отметьте вражескую цель клавишей T.');
    if(isStealthed(target))return fail('Невидимую цель отметить нельзя.');
    if(sightBlocked(token,target))return fail('Цель вне прямой видимости.');
    await updateState(token,{ap:state.ap-1});
    const lvl=Math.max(placedMarkLevel('mark',p),markLevel(getUnit(target.actor)?.mark));
    await target.actor.setFlag(MOD,'unit',{...getUnit(target.actor),mark:{type:'mark',level:lvl,by:token.actor.id,round:getRound()}});
    await recordBattleEvent('mark','Метка',`${tokenLabel(token)} ставит на «${tokenLabel(target)}» метку ${lvl}-го уровня (${MARK_TEXT[lvl]}) до первого попадания.`);
  }else if(kind==='scout'){
    if(!p.scout)return fail('Нет сервочерепа или ястреба.');
    if(BF.WEATHER[fieldWeather()].noFly)return fail('Сильный ветер: сервочерепа и ястребы не летают.');
    if(p.scout==='skull'&&u.skullLost)return fail('Сервочереп уже разбит в этом бою.');
    if(p.scout==='hawk'&&state.hawk)return fail('Ястреб уже летал в этот ход отряда.');
    if(!point)return;
    if(pointCellDistance(token,point)>SCOUT_RANGE)return fail(`Разведку можно отправить не дальше ${SCOUT_RANGE} клеток.`);
    const found=enemiesOf(token).filter(e=>hexGrid()?cubeDistance(hexAt(pixelCentre(e.document)),hexAt(point))<=1:pointCellDistance(e,point)<=1);
    await updateState(token,{ap:state.ap-1,...(p.scout==='hawk'?{hawk:true}:{})});
    for(const e of found)await revealToken(e,p.scout==='hawk'?'ловчий ястреб':'сервочереп');
    const markType=p.scout==='hawk'?'improved':'mark',lvl=placedMarkLevel(markType,p);
    for(const e of found)await e.actor.setFlag(MOD,'unit',{...getUnit(e.actor),mark:{type:markType,level:Math.max(lvl,markLevel(getUnit(e.actor)?.mark)),by:token.actor.id,round:getRound()}});
    if(found.length&&p.scout==='skull')await token.actor.setFlag(MOD,'unit',{...getUnit(token.actor),skullLost:true});
    const who=p.scout==='hawk'?'Ловчий ястреб':'Сервочереп';
    await recordBattleEvent('scout','Разведка',found.length?`${who} отряда «${tokenLabel(token)}» нашёл: ${found.map(tokenLabel).join(', ')} — метка ${lvl}-го уровня (${MARK_TEXT[lvl]})${p.scout==='skull'?'; череп разбит':''}.`:`${who} отряда «${tokenLabel(token)}» никого не нашёл и вернулся.`);
  }else if(kind==='heal'){
    if(!p.heal&&!p.repair)return fail('Нет медицинской сумки или комбиинструмента.');
    if(u.medUsed)return fail(p.repair?'Комбиинструмент уже использован в этом бою.':'Медицинская сумка уже использована в этом бою.');
    const patient=target||token,self=patient.id===token.id,pu=getUnit(patient.actor);
    if(!pu)return fail('Героев лечат по правилам книги (раны листа персонажа) — это делает ведущий.');
    if(assignedSide(patient.actor)!==assignedSide(token.actor))return fail('Лечить и чинить можно только своих.');
    if(!self&&getDistance(token,patient)>1)return fail('Цель должна стоять на соседней клетке.');
    if(!self&&isStealthed(patient))return fail('Невидимого союзника лечить нельзя.');
    if(pu.hp<=0)return fail('Отряд уничтожен.');
    const infantry=isInfantryKind(pu.kind);
    if(p.heal&&!infantry)return fail('Медицинская сумка лечит пехоту; технику чинит комбиинструмент.');
    if(p.repair&&infantry)return fail('Комбиинструмент чинит технику; пехоту лечит медицинская сумка.');
    const selfRepair=p.repair&&self;
    if(selfRepair&&state.ap<3)return fail('Самопочинка техники занимает все 3 ОД хода.');
    const amount=healAmount(p.heal||p.repair,p),hp=Math.max(pu.hp,Math.min(healCap(pu),pu.hp+amount)),got=hp-pu.hp;
    await patient.actor.setFlag(MOD,'unit',{...pu,hp,...(selfRepair?{vulnerable:{level:2,untilRound:getRound()+1}}:{})});
    await token.actor.setFlag(MOD,'unit',{...getUnit(token.actor),medUsed:true});
    await updateState(token,{ap:selfRepair?0:state.ap-1});
    if(isStealthed(token))await revealToken(token,p.repair?'ремонт':'лечение');
    await recordBattleEvent('gear',p.repair?'Полевой ремонт':'Перевязка',`${tokenLabel(token)} ${p.repair?'чинит':'лечит'} ${self?'себя':`«${tokenLabel(patient)}»`}: +${got} HP (${pu.hp} → ${hp}/${pu.maxHp})${p.healMult>1?', с диагностором':''}${selfRepair?'. Самопочинка: «Уязвимость ×2» (−2 к броне) до конца следующего хода':''}.`);
  }else if(kind==='banner'){
    if(!p.banner)return fail('Нет полкового знамени.');
    if(u.bannerRound&&getRound()-u.bannerRound<BANNER_COOLDOWN)return fail(`Знамя снова можно поднять в ${u.bannerRound+BANNER_COOLDOWN}-м раунде.`);
    if(!target||target.id===token.id)return fail('Выберите клавишей T союзный отряд в 2 клетках (не сам знаменосец).');
    const tu=getUnit(target.actor);
    if(!tu||assignedSide(target.actor)!==assignedSide(token.actor))return fail('Вдохновить можно только союзника.');
    if(getDistance(token,target)>BANNER_RANGE)return fail(`Союзник дальше ${BANNER_RANGE} клеток.`);
    if(isStealthed(target))return fail('Невидимого союзника вдохновить нельзя.');
    const m=OMEN.moraleState(tu),add=Math.max(0,Math.min(BANNER_MORALE,m.maximum-m.current));
    await target.actor.setFlag(MOD,'unit',{...tu,moraleBoost:(Number(tu.moraleBoost)||0)+add});
    await token.actor.setFlag(MOD,'unit',{...getUnit(token.actor),bannerRound:getRound()});
    await updateState(token,{ap:state.ap-1});
    await recordBattleEvent('gear','Вдохновение',`${tokenLabel(token)} поднимает знамя: «${tokenLabel(target)}» +${Math.round(add*10)/10} морали (${Math.round(m.current*10)/10} → ${Math.round((m.current+add)*10)/10} из ${Math.round(m.maximum*10)/10}).`);
  }else if(kind==='detox'){
    if(!p.detox)return fail('Нет Детокса.');
    if(u.detoxUsed)return fail('Детокс уже использован в этом бою.');
    await token.actor.setFlag(MOD,'unit',{...u,detoxUsed:true,gasImmuneUntil:getRound()+2,gasEffects:[]});
    await updateState(token,{ap:0});
    await recordBattleEvent('gear','Детокс',`${tokenLabel(token)}: эффекты сняты, иммунитет к газу на 2 хода; отряд оглушён до конца хода.`);
  }
  refresh();
}
/** Прыжковый ранец: прыжок до 3 клеток без ОД, раз за ход отряда; перелетает высоты и отряды. */
async function jumpAction(token){
  if(!token||!mayAct(token))return;
  const u=getUnit(token.actor),p=gearProfile(u),state=getTokenState(token);
  if(!p.jump)return fail('Нет прыжкового ранца.');
  if(BF.WEATHER[fieldWeather()].noFly)return fail('Сильный ветер: прыжковые ранцы не работают.');
  if(state.jumped)return fail('Прыжок уже был в этот ход.');
  const point=await pickScenePoint(`Щёлкните по клетке для прыжка (до ${p.jump} клеток, Esc — отмена).`);if(!point)return;
  if(pointCellDistance(token,point)>p.jump)return fail(`Прыжок — не дальше ${p.jump} клеток.`);
  const size=gridSize(),dest=hexGrid()?hexPosition(hexAt(point)):{x:Math.floor(point.x/size)*size,y:Math.floor(point.y/size)*size};
  const rect=sceneDims()?.sceneRect,c=pixelCentre({width:token.document.width,height:token.document.height,...dest});
  if(rect&&(c.x<rect.x||c.y<rect.y||c.x>=rect.x+rect.width||c.y>=rect.y+rect.height))return fail('Прыгать можно только в пределах поля.');
  if(occupiedAt(token.document,dest))return fail('Клетка занята.');
  await updateState(token,{jumped:true});
  await token.document.update({x:Math.round(dest.x),y:Math.round(dest.y)},{gwIgnoreMove:true});
  if(!isStealthed(token))await recordBattleEvent('move','Прыжок',`${tokenLabel(token)} прыгает на прыжковых ранцах (без ОД).`);
  refresh();
}
/** «Поднять щиты»: переключатель без ОД. Направление — на выбранного врага (T). */
async function toggleShields(token){
  if(!token||!mayAct(token))return;
  const gp=gearProfile(getUnit(token.actor));if(!gp.shield)return fail('У отряда нет щитов.');
  if(shieldState(token)?.on){await token.document.setFlag(MOD,'shields',{on:false});notice('Щиты опущены.');return refresh();}
  const target=selectedTarget()[0];if(!target)return fail('Выберите клавишей T врага: щиты поднимаются в его сторону.');
  const a=token.center,b=target.center;
  await token.document.setFlag(MOD,'shields',{on:true,angle:Math.atan2(b.y-a.y,b.x-a.x)});
  await recordBattleEvent('gear','Щиты подняты',`${tokenLabel(token)} поднимает щиты в сторону «${tokenLabel(target)}»: укрытие +${gp.shield} спереди${gp.shieldMove?`, движение ${gp.shieldMove}`:''}.`);
  refresh();
}
// ---------- Оружие: бросок урона с особенностями ----------
const isPsyker=u=>/псайк|библиар|колдун|провидец|чудил|weirdboy|пси-/i.test([u?.name,u?.weapon?.name,...(u?.features||[]),...(u?.improvements||[])].join(' '));
/** «Охотничьи зарубки (орки)», «Месть династии (орки)»: бонус против фракции из скобок. */
function notchHit(u,tu,re=/зарубк/i){
  if(re.source==='зарубк'&&gearProfile(u).personal!=='notches')return false;
  const line=[...(u?.gear||[]),...(u?.baseGear||[]),...(u?.improvements||[])].find(l=>re.test(l));
  const want=String(line||'').match(/[(:]\s*([^)]+?)\s*\)?\s*$/)?.[1]?.toLowerCase().replace(/ё/g,'е');
  if(!want)return false;
  const label=String(FACTIONS[tu?.faction]||tu?.faction||'').toLowerCase().replace(/ё/g,'е');
  return Boolean(label)&&(label.includes(want)||want.includes(label)||want===String(tu?.faction).toLowerCase());
}
/** Бросок урона атакующего: куб качества, перебросы, шквал, магазин, счастливое оружие и модификаторы особенностей. */
async function weaponStrike(token,u,target,tu,{reaction=false}={}){
  const wp=wpOf(u),gp=gearProfile(u),st=getTokenState(token);
  const storm=wp.mag&&!u.used?.mag,lucky=gp.personal==='lucky'&&!u.used?.lucky;
  const roll=await rollWeapon(wp,async n=>(await (new Roll(`1d${n}`)).evaluate()).total,{storm,lucky});
  const tInf=isInfantryKind(tu?.kind),dist=getDistance(token,target);
  const mods=strikeMods(wp,{die:roll.die,distance:dist,range:actualRange(u),moved:!reaction&&st.moves>0&&isInfantryKind(u.kind),cells:reaction?0:Number(st.cells)||0,
    targetInfantry:tInf,targetVehicle:!tInf,targetPowerField:wpOf(tu).features.has('powerField'),psyker:isPsyker(u),
    notches:notchHit(u,tu),holyOil:gp.holyOil,chaosTarget:tu?.faction==='chaos'});
  const frenzy=(Number(u.fx?.frenzy)||0)>0&&wp.melee?2:0;
  // Доктрины: меткие стрелки (дальность 4+), штыковой удар (рукопашная после движения), месть династии.
  const doctrine=(abilityOf(u)?.vsInfantry&&isInfantryKind(tu?.kind)?abilityOf(u).vsInfantry:0)+(gp.longShot&&!wp.melee&&dist>=4?gp.longShot:0)+(gp.chargeMelee&&wp.melee&&!reaction&&st.moves>0?gp.chargeMelee:0)+(gp.vengeance&&notchHit(u,tu,/месть династии/i)?gp.vengeance:0);
  const raw=Math.max(0,scaledDamage(roll.die,u.power,isInfantryKind(u.kind)?u.hp:u.maxHp,u.maxHp,actualDamageBonus(u))+blessingEffect(u).damage+gp.damage+mods.damage+frenzy+doctrine+(Number(u.fx?.commandDamage)||0)+(u.secondaryIndex==null?gp.mainDamage:0)+(wp.melee?gp.meleeBonus+(isWalker(u)?2:0):0));
  const used={...(u.used||{})};if(storm)used.mag=true;if(roll.luckyUsed)used.lucky=true;
  const notes=[...(storm?['Удлинённый магазин: Шквал']:[]),...(roll.luckyUsed?['Счастливое оружие: переброс']:[]),...(frenzy?['Френзон +2']:[]),...(doctrine?[`Доктрина +${doctrine}`]:[]),...(wp.quality!=='common'?[`${({poor:'Плохое',good:'Хорошее',best:'Лучшее'})[wp.quality]} качество`]:[])];
  return {wp,roll,mods,raw,used,notes};
}
const setFx=async(t,patch)=>{const u=getUnit(t.actor);if(u)await t.actor.setFlag(MOD,'unit',{...u,fx:{...(u.fx||{}),...patch}});};
const sameHex=(a,b)=>a&&b&&a.q===b.q&&a.r===b.r;
/** Живые отряды, чей центр в клетке. */
const tokensAtCube=c=>[...(S()?.tokens||[])].map(d=>tokenObj(d.id)).filter(t=>t&&isTactical(t.actor)&&getUnit(t.actor)?.hp>0&&['active','routed'].includes(getUnit(t.actor)?.status)&&sameHex(hexAt(t.center),c));
const areaCubes=c=>[c,...HEX_DIRECTIONS.map(d=>({q:c.q+d.q,r:c.r+d.r,s:c.s+d.s}))];
const areaKeys=c=>areaCubes(c).map(BF.cellKey);
/** Урон по соседу (осколки, ракеты «Площади»): своя броня и укрытие, силовое поле, без подавления. */
async function splashHit(t,raw,pen,what){
  const u=getUnit(t.actor);
  let dmg=finalDamage(raw,actualArmor(u),pen,(Number(u.cover)||0)+zoneEffects(t.document).reduce((s,z)=>s+(Number(z.coverBonus)||0),0));
  const fc=await fieldCheck(t);if(fc?.blocked)dmg=0;await applyFieldAftermath(t,fc);
  const out=await applyDamageToActor(t,dmg);
  if(out.routed)await reportRout(t,out.after);
  return `${what}: «${tokenLabel(t)}» −${out.damage} HP${fc?.blocked?' (поле)':''}`;
}

// ---------- Временные зоны: дым, газ, огонь, мины, крикуны (флаг сцены tempZones) ----------
function tempZones(){return S()?.getFlag?.(MOD,'tempZones')||[];}
async function addTempZone(type,cells,{rounds=2,side=null}={}){
  const def=BF.TEMP_ZONES[type];if(!def||!cells?.length)return;
  const z={id:foundry.utils?.randomID?.()||String(Date.now()),type,cells:[...new Set(cells)],until:getRound()+rounds,side,hidden:Boolean(def.hidden)};
  await S().setFlag(MOD,'tempZones',[...tempZones(),z]);
}
async function expireTempZones(){
  const now=getRound(),list=tempZones(),keep=list.filter(z=>Number(z.until)>=now);
  if(keep.length!==list.length)await S().setFlag(MOD,'tempZones',keep);
}
/** Газ: защита по правилам газа (затычки, респиратор, герметичность, Детокс); техника не дышит. */
async function gasHit(t,attacked=false){
  const u=getUnit(t.actor),gp=gearProfile(u);if(!u||!isInfantryKind(u.kind))return null;
  const r=gasCheck(gp,u.gasState||{},{round:getRound(),attacked,sealed:gp.sealed||(Number(u.gasImmuneUntil)||0)>=getRound()});
  await t.actor.setFlag(MOD,'unit',{...u,gasState:r.state});
  if(r.protected)return `«${tokenLabel(t)}» защищён от газа`;
  const out=await applyDamageToActor(t,3,{suppression:2});
  if(out.routed)await reportRout(t,out.after);
  return `«${tokenLabel(t)}»: газ −${out.damage} HP, +2 к потере морали`;
}
/** Отряд закончил движение: огонь, газ, мины, крикуны в его клетке. */
async function tempZoneEnter(token){
  if(!hexGrid())return;
  const key=BF.cellKey(hexAt(token.center||pixelCentre(token.document))),u=getUnit(token.actor),side=assignedSide(token.actor);
  const hits=tempZones().filter(z=>z.cells?.includes(key));if(!hits.length||!u)return;
  const log=[],spent=new Set();
  for(const z of hits){const def=BF.TEMP_ZONES[z.type];if(!def||getUnit(token.actor)?.hp<=0)continue;
    if(def.hidden&&z.side===side)continue; // свои мины и крикуны не срабатывают
    if(def.reveal){if(isStealthed(token)){await revealToken(token,'крикун');log.push(`крикун раскрыл «${tokenLabel(token)}»`);}continue;}
    if(def.vehiclesOnly&&isInfantryKind(u.kind))continue;
    if(gearProfile(u).minePlough&&/^mine/.test(String(z.type))){spent.add(z.id);log.push(`«${tokenLabel(token)}»: минный трал снимает ${def.label}`);continue;}
    if(def.gas){const l=await gasHit(token);if(l)log.push(l);continue;}
    if(def.enterDamage){const out=await applyDamageToActor(token,gearProfile(u).trackGuards?Math.ceil(def.enterDamage/2):def.enterDamage,{suppression:def.enterMorale||0}); // гусеничные щитки — половина
      log.push(`«${tokenLabel(token)}»: ${def.label} −${out.damage} HP${def.enterMorale?`, +${def.enterMorale} к потере морали`:''}`);
      if(out.routed)await reportRout(token,out.after);if(def.once)spent.add(z.id);}
  }
  if(spent.size)await S().setFlag(MOD,'tempZones',tempZones().filter(z=>!spent.has(z.id)));
  if(log.length)await recordBattleEvent('terrain','Зона',log.join('; ')+'.');
}
/** Начало хода стороны: оглушение, вспышка, сеть, яд, газ, стимм, френзон, аура святой иконы. */
async function sideStartEffects(side){
  const docs=(S()?.tokens||[]).filter(d=>isTactical(d.actor)&&getUnit(d.actor));
  const cubeOf=d=>hexGrid()?hexAt(pixelCentre(d)):null;
  const icons=docs.filter(d=>gearProfile(getUnit(d.actor)).icon&&getUnit(d.actor).hp>0);
  for(const d of docs){const u=getUnit(d.actor),a=cubeOf(d);
    const aura=icons.some(i=>assignedSide(i.actor)===assignedSide(d.actor)&&(i.id===d.id||(a&&cubeDistance(cubeOf(i),a)<=1)))?5:0;
    if((Number(u.fx?.iconAura)||0)!==aura)await d.actor.setFlag(MOD,'unit',{...u,fx:{...(u.fx||{}),iconAura:aura}});}
  // «Под знаменем»: +1 броня, пока рядом союзник с полковым знаменем (пересчёт в начале каждого хода).
  const banners=docs.filter(d=>gearProfile(getUnit(d.actor)).banner&&getUnit(d.actor).hp>0);
  for(const d of docs){const u=getUnit(d.actor),gp=gearProfile(u);if(!gp.underBanner&&!u.fx?.bannerArmor)continue;const a=cubeOf(d);
    const val=gp.underBanner&&banners.some(b=>b.id!==d.id&&assignedSide(b.actor)===assignedSide(d.actor)&&a&&cubeDistance(cubeOf(b),a)<=1)?gp.underBanner:0;
    if((Number(u.fx?.bannerArmor)||0)!==val)await d.actor.setFlag(MOD,'unit',{...getUnit(d.actor),fx:{...(getUnit(d.actor).fx||{}),bannerArmor:val}});}
  // Ауры именных отрядов («Расчёт и Баллистика», «Честь и Слава»): пересчёт в начале каждого хода, ауры одного вида не складываются.
  const auraSrc=docs.filter(d=>abilityOf(getUnit(d.actor))?.aura&&getUnit(d.actor).hp>0&&getUnit(d.actor).status==='active');
  for(const d of docs){const u0=getUnit(d.actor);if(u0&&u0.startHp?.b!==battleId())await d.actor.setFlag(MOD,'unit',{...u0,startHp:{b:battleId(),hp:Number(u0.hp)||0}});}
  for(const d of docs){const u=getUnit(d.actor);if(!auraSrc.length&&!u.fx?.abilityAura)continue;const a=cubeOf(d);
    const val=auraFor(auraSrc.filter(c=>assignedSide(c.actor)===assignedSide(d.actor)&&a).map(c=>({unit:getUnit(c.actor),distance:cubeDistance(cubeOf(c),a),self:c.id===d.id})));
    if(JSON.stringify(u.fx?.abilityAura||{damage:0,range:0,armor:0})!==JSON.stringify(val))await d.actor.setFlag(MOD,'unit',{...getUnit(d.actor),fx:{...(getUnit(d.actor).fx||{}),abilityAura:val}});}
  // «Улучшенная связь»: +1 урон соседним своим отрядам командной машины.
  const commanders=docs.filter(d=>gearProfile(getUnit(d.actor)).commandAura&&getUnit(d.actor).hp>0);
  for(const d of docs){const u=getUnit(d.actor);if(!commanders.length&&!u.fx?.commandDamage)continue;const a=cubeOf(d);
    const val=Math.max(0,...commanders.filter(c=>c.id!==d.id&&assignedSide(c.actor)===assignedSide(d.actor)&&a&&cubeDistance(cubeOf(c),a)<=1).map(c=>gearProfile(getUnit(c.actor)).commandAura));
    if((Number(u.fx?.commandDamage)||0)!==val)await d.actor.setFlag(MOD,'unit',{...getUnit(d.actor),fx:{...(getUnit(d.actor).fx||{}),commandDamage:val}});}
  const notes=[],gas=new Set(tempZones().filter(z=>BF.TEMP_ZONES[z.type]?.gas).flatMap(z=>z.cells||[]));
  for(const d of docs.filter(d=>assignedSide(d.actor)===side)){
    const u=getUnit(d.actor);if(u.hp<=0||!['active','routed'].includes(u.status))continue;
    const fx={...(u.fx||{})},t=docToken(d),before=JSON.stringify(fx);
    let ap=apMax(u),moves=0,attacked=false,turn=false;
    if(fx.stun){ap=0;moves=2;attacked=true;turn=true;delete fx.stun;notes.push(`«${d.name}» оглушён: ход пропущен`);}
    if(fx.flash){ap=Math.max(0,ap-Number(fx.flash));turn=true;delete fx.flash;notes.push(`«${d.name}» ослеплён: −1 ОД`);}
    if(fx.net&&hasOrkUp(u,'angry-engine')){delete fx.net;notes.push(`«${d.name}»: злющий двигун рвёт сеть`);}
    if(fx.net){moves=2;turn=true;delete fx.net;notes.push(`«${d.name}» в сети: не двигается`);}
    delete fx.slowNow;if(fx.slow){fx.slowNow=true;delete fx.slow;notes.push(`«${d.name}»: отходняк от стимма, −1 движение`);}
    if(fx.frenzy>0)fx.frenzy-=1;
    const poison=Number(fx.poison)||0;if(poison>0)fx.poison=poison-1;
    if(JSON.stringify(fx)!==before)await d.actor.setFlag(MOD,'unit',{...getUnit(d.actor),fx});
    if(turn)await d.setFlag(MOD,'turn',{round:getRound(),ap,moves,attacked});
    if(poison>0){const out=await applyDamageToActor(t,2);notes.push(`«${d.name}»: яд −${out.damage} HP`);if(out.routed)await reportRout(t,out.after);}
    if(gas.size&&gas.has(BF.cellKey(cubeOf(d)||{q:NaN,r:NaN}))){const l=await gasHit(t);if(l)notes.push(l);}
    // «Полевые медики»: +HP в начале своего хода, если отряд не связан ближним боем.
    {const now=getUnit(d.actor),heal=gearProfile(now).selfHeal;
      if(heal&&now.hp>0&&now.hp<healCap(now)&&!engagedBy(t)){const hp=Math.min(healCap(now),now.hp+heal);await d.actor.setFlag(MOD,'unit',{...now,hp});notes.push(`«${d.name}»: полевые медики +${hp-now.hp} HP`);}}
  }
  if(notes.length)await recordBattleEvent('terrain','Начало хода',notes.join('; ')+'.');
}
/** Зоны на поле: свои скрытые мины видит только поставившая сторона (и ведущий). */
let zoneOverlay=null,zoneOverlayKey=null;
function paintTempZones(){
  if(!canvas?.ready||typeof PIXI==='undefined')return;
  const host=canvas.interface;if(!host?.addChild)return;
  const side=userSide(),list=hexGrid()?tempZones().filter(z=>!z.hidden||game.user.isGM||z.side===side):[];
  // Зоны расстановки видны только до начала боя: ведущему — обе, игроку — своя.
  const deploy=hexGrid()&&!isSceneActive()?['a','b'].filter(s=>game.user.isGM||s===side).flatMap(s=>deployCellsOf(s).map(c=>({...c,side:s}))):[];
  const key=`${S()?.id}|${JSON.stringify(list)}|${JSON.stringify(deploy)}`;
  if(zoneOverlay&&!zoneOverlay.destroyed&&zoneOverlay.parent===host&&zoneOverlayKey===key)return;
  if(!zoneOverlay||zoneOverlay.destroyed||zoneOverlay.parent!==host){if(zoneOverlay&&!zoneOverlay.destroyed)zoneOverlay.destroy();
    zoneOverlay=new PIXI.Graphics();zoneOverlay.eventMode='none';host.addChild(zoneOverlay);}
  zoneOverlayKey=key;const g=zoneOverlay;g.clear();
  for(const z of list){const def=BF.TEMP_ZONES[z.type];if(!def)continue;const color=parseInt(def.color.slice(1),16),alpha=z.hidden?0.18:0.32;
    for(const k of z.cells||[]){const [q,r]=k.split(',').map(Number),verts=hexGrid().getVertices(hexGrid().cubeToOffset({q,r,s:-q-r}));
      if(!verts?.length)continue;const pts=verts.flatMap(v=>[v.x,v.y]);
      if(typeof g.poly==='function')g.poly(pts,true).fill({color,alpha}).stroke({color,alpha:.8,width:z.hidden?1:2});
      else{g.lineStyle(z.hidden?1:2,color,.8);g.beginFill(color,alpha);g.drawPolygon(pts);g.endFill();}}}
  for(const c of deploy){const color=c.side==='a'?0x4f8fd8:0xd8574f,alpha=c.amb?0.12:0.2,verts=hexGrid().getVertices(hexGrid().cubeToOffset(c));if(!verts?.length)continue;const pts=verts.flatMap(v=>[v.x,v.y]);
    if(typeof g.poly==='function')g.poly(pts,true).fill({color,alpha}).stroke({color,alpha:c.amb?.95:.6,width:c.amb?3:1});
    else{g.lineStyle(c.amb?3:1,color,c.amb?.95:.6);g.beginFill(color,alpha);g.drawPolygon(pts);g.endFill();}}
}

// ---------- Расходники: гранаты, мины и заряды, препараты, литании, телепорт ----------
async function consumableAction(kind,token,{point=null,target=null,item=null}={}){
  if(!checkGM()||!token||!mayAct(token))return;
  const u=getUnit(token.actor),gp=gearProfile(u),state=getTokenState(token),used=u.used||{};
  const mySide=assignedSide(token.actor),log=[];
  const spend=async(ap,patch)=>{await updateState(token,{ap:state.ap-ap});await token.actor.setFlag(MOD,'unit',{...getUnit(token.actor),used:{...(getUnit(token.actor).used||{}),...patch}});};
  if(kind==='grenade'){
    const g=gp.grenades.find(x=>x.id===item)||gp.grenades.find(x=>!used.grenades?.[x.id]);
    if(!g)return fail('У отряда нет гранат.');
    if(used.grenades?.[g.id])return fail(`«${g.name}» уже брошена в этом бою.`);
    if(!hexGrid()||!point)return fail('Гранаты бросаются на гексовом поле: укажите клетку.');
    const range=gp.grenadeRange>3?gp.grenadeRange:(g.range||gp.grenadeRange),centre=hexAt(point),dist=cubeDistance(hexAt(token.center),centre);
    if(dist<1||dist>range)return fail(`Граната летит на 1–${range} клеток.`);
    await spend(1,{grenades:{...(used.grenades||{}),[g.id]:true}});
    if(isStealthed(token))await revealToken(token,'бросок гранаты');
    const cubes=areaCubes(centre),others=c=>tokensAtCube(c).filter(t=>t.id!==token.id);
    if(g.zone){await addTempZone(g.zone,cubes.map(BF.cellKey),{rounds:g.rounds,side:mySide});log.push(`зона «${BF.TEMP_ZONES[g.zone].label}» на ${g.rounds} раунда`);
      if(g.zone==='gas')for(const c of cubes)for(const t of others(c)){const l=await gasHit(t,true);if(l)log.push(l);}}
    if(g.flash)for(const c of cubes)for(const t of others(c)){if(gearProfile(getUnit(t.actor)).flashImmune){log.push(`«${tokenLabel(t)}» защищён фильтром`);continue;}await setFx(t,{flash:1});log.push(`«${tokenLabel(t)}» −1 ОД в свой ход`);}
    if(g.morale)for(const c of cubes)for(const t of others(c)){const tu=getUnit(t.actor),tg=gearProfile(tu);
      if(g.gasProtect&&(tg.gas||tg.sealed||(Number(tu.gasImmuneUntil)||0)>=getRound())){log.push(`«${tokenLabel(t)}» защищён от газа`);continue;}
      await t.actor.setFlag(MOD,'unit',{...tu,moralePenalty:(Number(tu.moralePenalty)||0)+g.morale});log.push(`«${tokenLabel(t)}» +${g.morale} к потере морали`);}
    if(g.snare){const t=others(centre)[0];if(t){await setFx(t,{net:true});log.push(`«${tokenLabel(t)}» опутан сетью`);}else log.push('мимо');}
    if('dmg' in g){
      const die=(await (new Roll('1d10')).evaluate()).total;
      if(g.unreliable&&die===1)log.push('осечка: граната не взорвалась');
      else{const base=scaledDamage(die,u.power,isInfantryKind(u.kind)?u.hp:u.maxHp,u.maxHp,g.dmg);
        for(const t of others(centre)){const extra=isInfantryKind(getUnit(t.actor).kind)?0:(g.vehicle||0);log.push(await splashHit(t,base+extra,g.pen,'взрыв'));}
        if(g.frag)for(const c of cubes.slice(1))for(const t of others(c))log.push(await splashHit(t,fragSplash(base),g.pen,'осколки'));
        if(!log.some(l=>/взрыв|осколки/.test(l)))log.push('в зоне взрыва никого нет');
        log.unshift(`d10 = ${die}`);}
    }
    await recordBattleEvent('attack','Граната',`${tokenLabel(token)}: ${g.name} — ${log.join('; ')||'без эффекта'}.`);
  }else if(kind==='mine'){
    const m=gp.mines.find(x=>x.id===item)||gp.mines.find(x=>(Number(used.mines?.[x.id])||0)<x.charges+gp.sappers);
    if(!m)return fail('У отряда нет мин и зарядов.');
    const n=Number(used.mines?.[m.id])||0,cap=m.charges+gp.sappers;if(n>=cap)return fail(`«${m.name}»: заряды на этот бой кончились.`);
    if(!hexGrid()||!point)return fail('Укажите соседнюю клетку.');
    const cell=hexAt(point);if(cubeDistance(hexAt(token.center),cell)!==1)return fail('Только соседняя клетка.');
    const ap=m.strike==='demo'?2:1;if(state.ap<ap)return fail(`Нужно ${ap} ОД.`);
    const victim=tokensAtCube(cell)[0]||null;
    if(m.zone){if(victim)return fail('Мину ставят в свободную клетку.');
      await spend(ap,{mines:{...(used.mines||{}),[m.id]:n+1}});await addTempZone(m.zone,[BF.cellKey(cell)],{rounds:999,side:mySide});
      log.push(`установлено: ${m.name} (осталось ${cap-n-1})`);}
    else if(m.strike==='melta'){if(!victim||isInfantryKind(getUnit(victim.actor).kind))return fail('Мельта-бомба — только по соседней технике.');
      await spend(ap,{mines:{...(used.mines||{}),[m.id]:n+1}});const die=(await (new Roll('1d10')).evaluate()).total;
      log.push(await splashHit(victim,scaledDamage(die,u.power,isInfantryKind(u.kind)?u.hp:u.maxHp,u.maxHp,5),9,`мельта-бомба (d10 = ${die})`));}
    else if(m.strike==='demo'){
      if(victim){await spend(ap,{mines:{...(used.mines||{}),[m.id]:n+1}});const die=(await (new Roll('1d10')).evaluate()).total;
        log.push(await splashHit(victim,scaledDamage(die,u.power,isInfantryKind(u.kind)?u.hp:u.maxHp,u.maxHp,6),8,`подрывной заряд (d10 = ${die})`));}
      else{const field=fieldData(),k=BF.cellKey(cell),c=field?.cells?.[k];
        if(!['ruins','rocks','thicket','forest','minefield'].includes(c?.z))return fail('В клетке нет руин, валунов, зарослей, леса или минного поля, которые можно взорвать.');
        await spend(ap,{mines:{...(used.mines||{}),[m.id]:n+1}});const cells={...field.cells},cur={...c};delete cur.z;if(cur.h)cells[k]=cur;else delete cells[k];
        await saveField({...field,cells});log.push(`зона «${BF.FIELD_ZONES[c.z]?.label||c.z}» уничтожена`);}}
    if(isStealthed(token)&&m.strike)await revealToken(token,'подрыв');
    await recordBattleEvent(m.zone?'gear':'attack',m.zone?'Минирование':'Подрыв',`${tokenLabel(token)}: ${log.join('; ')}.`,m.zone?`<p>${html(tokenLabel(token))} ставит скрытый заряд.</p>`:undefined);
  }else if(kind==='drug'){
    const d=item&&gp.drugs.includes(item)?item:gp.drugs.find(x=>!used.drugs?.[x]);
    if(!d)return fail('Нет препаратов.');if(used.drugs?.[d])return fail('Этот препарат уже использован в бою.');
    const drugs={drugs:{...(used.drugs||{}),[d]:true}};
    if(d==='stimm'){const cost=gp.injector?0:1;if(state.ap<cost)return fail('Нужен 1 ОД.');
      await token.actor.setFlag(MOD,'unit',{...getUnit(token.actor),used:{...used,...drugs}});
      await updateState(token,{ap:state.ap-cost+1,bonusAp:(Number(state.bonusAp)||0)+1});await setFx(token,{slow:true});
      log.push(`Стимм${gp.injector?' (инъектор, без ОД)':''}: +1 ОД сейчас, в следующий ход −1 движение`);}
    else if(d==='frenzon'){await token.actor.setFlag(MOD,'unit',{...getUnit(token.actor),used:{...used,...drugs}});await setFx(token,{frenzy:2});
      if(isStealthed(token))await revealToken(token,'френзон');log.push('Френзон: 2 раунда +2 урона в ближнем бою и не бежит; скрываться нельзя');}
    else if(d==='painkiller'){await token.actor.setFlag(MOD,'unit',{...getUnit(token.actor),used:{...used,...drugs}});await setFx(token,{painkiller:true});
      log.push('Обезболивающее: следующая атака по отряду не снижает мораль подавлением');}
    await recordBattleEvent('gear','Препарат',`${tokenLabel(token)}: ${log.join('; ')}.`);
  }else if(kind==='litany'){
    if(!gp.litany)return fail('Нет свитка литаний.');if(used.litany)return fail('Литании уже прочитаны в этом бою.');
    const before=Number(u.moralePenalty)||0;await spend(1,{litany:true});
    await token.actor.setFlag(MOD,'unit',{...getUnit(token.actor),moralePenalty:0});
    await recordBattleEvent('gear','Литании',`${tokenLabel(token)} читает литании: снята накопленная потеря морали (${Math.round(before*10)/10}).`);
  }else if(kind==='teleport'){
    if(!gp.teleport)return fail('Нет портативного телепортера.');if(used.teleport)return fail('Телепортер уже использован в этом бою.');
    if(state.ap<2)return fail('Телепорт стоит 2 ОД.');if(!point)return;
    if(pointCellDistance(token,point)>TELEPORT_RANGE)return fail(`Телепорт — не дальше ${TELEPORT_RANGE} клеток.`);
    const size=gridSize(),dest=hexGrid()?hexPosition(hexAt(point)):{x:Math.floor(point.x/size)*size,y:Math.floor(point.y/size)*size};
    if(occupiedAt(token.document,dest))return fail('Клетка занята.');
    await spend(2,{teleport:true});await token.document.update({x:Math.round(dest.x),y:Math.round(dest.y)},{gwIgnoreMove:true});
    await recordBattleEvent('move','Телепорт',`${tokenLabel(token)} телепортируется.`);
  }else if(kind==='embark'){
    if(!hexGrid())return fail('Транспорт работает на гексовом поле.');
    if(state.ap<1)return fail('Посадка стоит 1 ОД.');
    if(engagedBy(token))return fail('Отряд связан ближним боем — сесть в машину нельзя.');
    const near=[...(S()?.tokens||[])].map(d=>tokenObj(d.id)).filter(t=>t&&t.id!==token.id&&isTactical(t.actor)&&assignedSide(t.actor)===mySide&&capacityOf(getUnit(t.actor))&&getDistance(token,t)<=1);
    const host=(target&&near.find(t=>t.id===target.id&&!embarkError(u,getUnit(t.actor))))||near.find(t=>!embarkError(u,getUnit(t.actor)));
    if(!host)return fail(near.length?embarkError(u,getUnit(near[0].actor)):'Рядом нет своей машины-транспорта.');
    const hu=getUnit(host.actor);
    await host.actor.setFlag(MOD,'unit',{...hu,cargo:[...cargoOf(hu),token.actor.id]});
    await token.actor.setFlag(MOD,'unit',{...getUnit(token.actor),embarkedIn:host.actor.id});
    await recordBattleEvent('move','Посадка',`${tokenLabel(token)} садится в «${tokenLabel(host)}» (мест осталось: ${freeSeats(getUnit(host.actor))}).`);
    await token.document.delete();
    refresh();return;
  }else if(kind==='disembark'){
    const cargo=cargoOf(u);if(!cargo.length)return fail('В машине никого нет.');
    const pid=item&&cargo.includes(String(item))?String(item):cargo[0],pa=game.actors.get(pid);
    if(!pa){await token.actor.setFlag(MOD,'unit',{...u,cargo:cargo.filter(x=>x!==pid)});return fail('Отряд не найден — вычеркнут из машины.');}
    if(!hexGrid()||!point)return fail('Укажите соседнюю с машиной клетку.');
    const cell=hexAt(point);if(cubeDistance(hexAt(token.center),cell)!==1)return fail('Высадка — только на соседнюю с машиной клетку.');
    const dest=hexPosition(cell);if(occupiedAt({id:'',width:1,height:1},dest))return fail('Клетка занята.');
    await unloadPassenger(token,pa,dest,{ap:1});
    await recordBattleEvent('move','Высадка',`«${pa.name}» высаживается из «${tokenLabel(token)}» (1 ОД в этот ход).`);
  }else if(kind==='ram'){
    // Таран (своё правило): машина прошла 2+ клетки и стоит вплотную к врагу; 1 ОД; d10 + ½ мощи; сама получает 3 урона.
    if(isInfantryKind(u.kind))return fail('Таранить может только техника.');
    if(state.rammed)return fail('Машина уже таранила в этот ход.');
    if((Number(state.cells)||0)<2)return fail('Для тарана нужно сначала пройти в этот ход 2+ клетки.');
    if(!target||!getUnit(target.actor)||assignedSide(target.actor)===mySide)return fail('Отметьте вражескую цель (T).');
    if(getDistance(token,target)>1)return fail('Цель должна стоять вплотную.');
    await updateState(token,{ap:state.ap-1,rammed:true});
    const tu=getUnit(target.actor),inf=isInfantryKind(tu.kind),die=(await (new Roll('1d10')).evaluate()).total;
    const bonus=gp.ramBonus+(hasOrkUp(u,'spiked-ram')?3:0)+(inf&&hasOrkUp(u,'toothed-tracks')?2:0)+(inf?gp.ramInfantry:0);
    const raw=die+Math.floor((Number(u.power)||0)/2)+bonus;
    log.push(await splashHit(target,raw,0,`таран (d10 = ${die}${bonus?`, +${bonus}`:''})`));
    const self=await applyDamageToActor(token,3);log.push(`машина −${self.damage} HP от удара`);
    await recordBattleEvent('attack','Таран',`${tokenLabel(token)} → ${tokenLabel(target)}: ${log.join('; ')}.`);
  }else if(kind==='smoke'){
    if(!gp.smokeLaunch)return fail('Нет дымовых пусковых.');if(used.smoke)return fail('Дымовые пусковые уже использованы в этом бою.');
    if(!hexGrid())return fail('Дым ставится на гексовом поле.');
    await spend(1,{smoke:true});await addTempZone('smoke',areaKeys(hexAt(token.center)),{rounds:1,side:mySide});
    await recordBattleEvent('gear','Дымовые пусковые',`${tokenLabel(token)} ставит дымовую завесу вокруг себя на 1 раунд.`);
  }else if(kind==='crewRepair'||kind==='selfRepair'){
    const amt=kind==='crewRepair'?gp.crewRepair:(hasOrkUp(u,'self-repair')?5:0);
    if(!amt)return fail(kind==='crewRepair'?'На борту нет техножреца.':'Нет «Самопочинки».');
    if(used[kind])return fail('Уже использовано в этом бою.');
    const now=getUnit(token.actor);if(now.hp>=now.maxHp)return fail('Машина цела.');
    await spend(1,{[kind]:true});const hp=Math.max(now.hp,Math.min(healCap(now),now.hp+amt));await token.actor.setFlag(MOD,'unit',{...getUnit(token.actor),hp});
    await recordBattleEvent('gear',kind==='crewRepair'?'Техножрец':'Самопочинка',`${tokenLabel(token)}: +${hp-now.hp} HP.`);
  }else if(kind==='floorIt'){
    if(!hasOrkUp(u,'floor-it'))return fail('Нет «Жми газульку!».');if(used.floorIt)return fail('Уже использовано в этом бою.');
    await token.actor.setFlag(MOD,'unit',{...getUnit(token.actor),used:{...used,floorIt:true}});
    await updateState(token,{freeStep:3});
    await recordBattleEvent('move','Жми газульку!',`${tokenLabel(token)}: +3 клетки движения без ОД.`);
  }
  refresh();
}
/** Выбор предмета из нескольких (гранаты, мины, препараты). */
async function chooseItem(title,list){
  if(list.length<=1)return list[0]?.id??null;
  return DialogV2.wait({window:{title},content:'<p>Что использовать?</p>',buttons:list.map((x,i)=>({action:x.id,label:x.name,default:i===0})),rejectClose:false}).catch(()=>null);
}
const DRUG_NAMES={stimm:'Стимм',frenzon:'Френзон',painkiller:'Обезболивающее'};
/** Строка особенностей оружия для редактора отряда. */
function weaponFeatureLine(name){const w=findWeapon(name);
  return w?`Каталог: ${w.name} — ${w.features.length?w.features.map(f=>FEATURES[f]).join(', '):'без особенностей'} (по таблице: дальность ${w.range}, пробивание ${w.pen}, бонус +${w.bonus}).`:'Оружия нет в каталоге: особенностей нет, работают только числа ниже.';}
async function requestGearAction(kind){
  const tokens=selectedTokens();if(tokens.length!==1)return fail('Выделите один свой отряд.');
  const token=tokens[0];
  if(kind==='stealth')return enterStealth(token);
  if(kind==='jump')return jumpAction(token);
  if(kind==='shields')return toggleShields(token);
  if(kind==='embark'||kind==='disembark'){
    let item=null,point=null;
    if(kind==='disembark'){const list=cargoOf(getUnit(token.actor)).map(id=>({id,name:game.actors.get(id)?.name||id}));
      if(!list.length)return fail('В машине никого нет.');item=list.length>1?await chooseItem('Кого высадить',list):list[0].id;if(!item)return;
      point=await pickScenePoint('Щёлкните по соседней с машиной клетке (Esc — отмена).');if(!point)return;}
    const target=selectedTarget()[0]||null;
    if(game.user.isGM)return consumableAction(kind,token,{point,item,target});
    return requestGM('gearAction',{kind,tokenId:token.id,point,item,...(target?{targetId:target.id}:{})});
  }
  if(['ram','smoke','crewRepair','selfRepair','floorIt'].includes(kind)){
    const target=kind==='ram'?selectedTarget()[0]||null:null;
    if(kind==='ram'&&!target)return fail('Отметьте цель тарана клавишей T.');
    if(game.user.isGM)return consumableAction(kind,token,{target});
    return requestGM('gearAction',{kind,tokenId:token.id,...(target?{targetId:target.id}:{})});
  }
  if(['grenade','mine','drug','litany','teleport'].includes(kind)){
    const gp=gearProfile(getUnit(token.actor)),used=getUnit(token.actor)?.used||{},fac=getUnit(token.actor)?.faction,lbl=x=>({...x,name:gearLabel(x,fac)});let item=null,point=null;
    if(kind==='grenade'){item=await chooseItem('Граната',gp.grenades.filter(g=>!used.grenades?.[g.id]).map(lbl));if(!item)return;point=await pickScenePoint(`Щёлкните по клетке для броска (до ${gp.grenadeRange} клеток, Esc — отмена).`);}
    if(kind==='mine'){item=await chooseItem('Мины и заряды',gp.mines.filter(m=>(Number(used.mines?.[m.id])||0)<m.charges).map(lbl));if(!item)return;point=await pickScenePoint('Щёлкните по соседней клетке (Esc — отмена).');}
    if(kind==='drug'){item=await chooseItem('Препарат',gp.drugs.filter(d=>!used.drugs?.[d]).map(d=>({id:d,name:DRUG_NAMES[d]})));if(!item)return;}
    if(kind==='teleport')point=await pickScenePoint(`Куда телепортироваться (до ${TELEPORT_RANGE} клеток, Esc — отмена)?`);
    if(['grenade','mine','teleport'].includes(kind)&&!point)return;
    if(game.user.isGM)return consumableAction(kind,token,{point,item});
    return requestGM('gearAction',{kind,tokenId:token.id,point,item});
  }
  const target=selectedTarget()[0]||null;let point=null;
  if(kind==='scout'){point=await pickScenePoint();if(!point)return;}
  if(game.user.isGM)return gearAction(kind,token,{target,point});
  return requestGM('gearAction',{kind,tokenId:token.id,targetId:target?.id||null,point});
}
async function performAttack(focused=false,secondary=null){
  const tokens=selectedTokens();const targets=selectedTarget();
  if(game.user.isGM)return attack(tokens,focused,null,false,secondary);
  const need=focused?2:1;
  if(tokens.length!==need||targets.length!==1)return fail(`Выдели ${need} своих отряда и одну цель клавишей T.`);
  if(tokens.some(t=>!canCommand(t)))return fail('Отряд не принадлежит твоей стороне.');
  return requestGM(focused?'focused':'attack',{tokenIds:tokens.map(t=>t.id),targetId:targets[0].id,...(secondary!=null?{secondary}:{})});
}

/** Same permissions and GM-authoritative merge action as the full panel. */
async function requestMerge(){
  const tokens=selectedTokens();
  if(tokens.length!==2)return fail('Выдели два своих орочьих отряда.');
  if(game.user.isGM)return mergeOrks(tokens);
  requestGM('merge',{tokenIds:tokens.map(t=>t.id)});
}

/** Visible, cosmetic burst of shots; automatically falls back to the legacy Graphics API. */
function lowEffects(){try{return Boolean(game.settings?.get?.(MOD,'reducedEffects'));}catch{return false;}}
function playGunfire(fromId,toId,emit=false,mode='attack'){
  // Игрокам эффект рассылается сразу: ведущий может и не смотреть на эту битву.
  if(emit&&game.user?.isGM){game.socket?.emit?.(`system.koronus`,{action:'tracerFx',sceneId:S().id,fromId,toId,mode});emit=false;}
  if(!viewing()||!canvas?.ready || typeof PIXI==='undefined')return false;
  const from=canvas.tokens?.get?.(fromId)||canvas.tokens?.placeables?.find?.(t=>t.id===fromId);
  const to=canvas.tokens?.get?.(toId)||canvas.tokens?.placeables?.find?.(t=>t.id===toId);
  if(!from||!to||from.isVisible===false||to.isVisible===false)return false;
  const host=typeof canvas?.interface?.addChild==='function'?canvas.interface:canvas?.controls;
  if(!host?.addChild)return false;
  const start=from.center||pixelCentre(from.document),end=to.center||pixelCentre(to.document);
  if(!Number.isFinite(start.x+start.y+end.x+end.y))return false;
  const tracer=new PIXI.Graphics();tracer.eventMode='none';host.addChild(tracer);
  const dx=end.x-start.x,dy=end.y-start.y;
  const style=fireStyle(getUnit(from.actor)?.weapon?.name);
  const count=lowEffects()?1:mode==='reaction'?Math.min(2,style.count):style.count;
  const color=mode==='reaction'?0x84ceff:style.color;
  const width=style.width;
  const duration=600;
  const begun=typeof performance!=='undefined'&&typeof performance.now==='function'?performance.now():Date.now();
  const shots=Array.from({length:count},(_,i)=>({delay:0.085*i,
    offset:(i-(count-1)/2)*6.5, tail:style.tail}));
  let ticker=null,rafId=null,finished=false;
  const cleanup=()=>{
    if(finished)return;
    finished=true;
    try{ticker?.remove?.(tick);}catch(_error){}
    if(rafId!==null && typeof cancelAnimationFrame==='function')cancelAnimationFrame(rafId);
    try{tracer.destroy();}catch(_error){}
  };
  const tick=()=>{
    if(finished||tracer.destroyed){cleanup();return;}
    try {
      const now=typeof performance!=='undefined'&&typeof performance.now==='function'?performance.now():Date.now();
      const t=Math.min(1,(now-begun)/duration);
      tracer.clear();
      let rendered=false;
      // Perpendicular spread keeps the volley visible instead of drawing all bullets atop each other.
      const distance=Math.max(1,Math.hypot(dx,dy));
      const perp={x:-dy/distance,y:dx/distance};
      for(const shot of shots){
        const phase=(t-shot.delay)/(1-shot.delay);
        if(phase<=0)continue;
        const progress=Math.min(1,phase*1.32);
        const tailProgress=Math.max(0,progress-shot.tail);
        const shift={x:perp.x*shot.offset,y:perp.y*shot.offset};
        const tail={x:start.x+dx*tailProgress+shift.x,y:start.y+dy*tailProgress+shift.y};
        const head={x:start.x+dx*progress+shift.x,y:start.y+dy*progress+shift.y};
        rendered=drawShot(tracer,tail,head,{color,width,alpha:.95,radius:6.2})||rendered;
      }
      if(t<.25)sparks(tracer,start,t*4,gridSize()*.19,color,lowEffects()?3:6);
      if(t>.76)sparks(tracer,end,(t-.76)/.24,gridSize()*(style.count===1?.5:.27),color,lowEffects()?3:8);
      if(!rendered && t>.2){
        console.warn('GW Tactical | Graphics API cannot render projectile tracers.');
        cleanup();return;
      }
      if(t>=1){cleanup();return;}
      if(!ticker&&typeof requestAnimationFrame==='function')rafId=requestAnimationFrame(tick);
    } catch(error){console.error('GW Tactical | Projectile animation failed',error);cleanup();}
  };
  ticker=canvas?.app?.ticker?.started!==false ? (canvas?.app?.ticker||null) : null;
  if(!ticker && PIXI.Ticker?.shared?.started!==false)ticker=PIXI.Ticker?.shared||null;
  if(ticker?.add){ticker.add(tick);}else if(typeof requestAnimationFrame==='function')rafId=requestAnimationFrame(tick);
  else{cleanup();return false;}
  if(emit&&game.user?.isGM)game.socket?.emit?.(`system.koronus`,{action:'tracerFx',sceneId:S().id,fromId,toId,mode});
  return true;
}
/** Animated melee sweep and impact arc. Visible locally and on all remote clients. */
function playMelee(fromId,toId,emit=false,mode='attack'){
  if(emit&&game.user?.isGM){game.socket?.emit?.(`system.koronus`,{action:'tracerFx',effect:'melee',sceneId:S().id,fromId,toId,mode});emit=false;}
  if(!viewing()||!canvas?.ready || typeof PIXI==='undefined')return false;
  const from=canvas.tokens?.get?.(fromId)||canvas.tokens?.placeables?.find?.(t=>t.id===fromId);
  const to=canvas.tokens?.get?.(toId)||canvas.tokens?.placeables?.find?.(t=>t.id===toId);
  if(!from || !to || from.isVisible===false || to.isVisible===false)return false;
  const host=typeof canvas?.interface?.addChild==='function'?canvas.interface:canvas?.controls;
  if(!host?.addChild)return false;
  const origin=from.center||pixelCentre(from.document),dest=to.center||pixelCentre(to.document);
  const gfx=new PIXI.Graphics();gfx.eventMode='none';host.addChild(gfx);
  const now=()=>typeof performance!=='undefined'&&typeof performance.now==='function'?performance.now():Date.now();
  const begin=now(),duration=580;
  const size=Math.max(24,Number(canvas.grid?.size)||100);
  const radius=Math.max(22,size*.43),reaction=mode==='reaction';
  const color=reaction?0x85d2fb:0xffd386;
  let ticker=null,rafId=null,ended=false;
  const tick=()=>{
    if(ended||gfx.destroyed){end();return;}
    try{
      const t=Math.min(1,(now()-begin)/duration);
      gfx.clear();
      // Telegraph: a short wind-up at the attacking token.
      if(t<.32){
        const t1=t/.32;
        drawShot(gfx,{x:origin.x-size*.10,y:origin.y-size*.18},{x:origin.x+size*.14*t1,y:origin.y-size*.28*t1},{color,width:5,alpha:.65,radius:3});
      }
      // A thick sweeping slash curves across the defender, followed by an impact cross.
      if(t>=.24){
        const a=Math.max(0,Math.min(1,(t-.24)/.48));
        const bearing=Math.atan2(dest.y-origin.y,dest.x-origin.x);
        const theta=bearing+Math.PI-1.4+a*2.8;
        if(a<1){const advance=Math.sin(a*Math.PI);drawShot(gfx,origin,{x:origin.x+(dest.x-origin.x)*advance*.72,y:origin.y+(dest.y-origin.y)*advance*.72},{color,width:6,alpha:advance*.8,radius:2});}
        const tailTheta=theta-.80;
        const point=(ang,r)=>({x:dest.x+Math.cos(ang)*r,y:dest.y+Math.sin(ang)*r});
        drawShot(gfx,point(tailTheta,radius),point(theta,radius),{color,width:8,alpha:.98,radius:7});
        drawShot(gfx,point(theta-.35,radius*.75),point(theta+.22,radius*.75),{color:0xffffff,width:3,alpha:.72,radius:3});
        if(t>.52){
          const c=(t-.52)/.48,rr=radius*.70*c;
          sparks(gfx,dest,c,size*.38,color,lowEffects()?3:7);
          drawShot(gfx,{x:dest.x-rr,y:dest.y-rr},{x:dest.x+rr,y:dest.y+rr},{color,width:4,alpha:Math.max(0,1-c),radius:3});
          drawShot(gfx,{x:dest.x-rr,y:dest.y+rr},{x:dest.x+rr,y:dest.y-rr},{color,width:4,alpha:Math.max(0,1-c),radius:3});
        }
      }
      if(t>=1)end();
      else if(!ticker&&typeof requestAnimationFrame==='function')rafId=requestAnimationFrame(tick);
    }catch(error){console.error('GW Tactical | Melee animation failed',error);end();}
  };
  function end(){if(ended)return;ended=true;try{ticker?.remove?.(tick);}catch{};if(rafId!==null&&typeof cancelAnimationFrame==='function')cancelAnimationFrame(rafId);try{gfx.destroy();}catch{}}
  ticker=canvas?.app?.ticker?.started!==false?canvas?.app?.ticker||null:null;
  if(!ticker&&PIXI.Ticker?.shared?.started!==false)ticker=PIXI.Ticker?.shared||null;
  if(ticker?.add)ticker.add(tick);
  else if(typeof requestAnimationFrame==='function')rafId=requestAnimationFrame(tick);
  else{end();return false;}
  if(emit&&game.user?.isGM)game.socket?.emit?.(`system.koronus`,{action:'tracerFx',effect:'melee',sceneId:S().id,fromId,toId,mode});
  return true;
}
function playAttackEffect(fromId,toId,emit=false,mode='attack'){
  const token=S()?.tokens?.get?.(fromId);
  return isMeleeWeapon(getUnit(token?.actor)?.weapon)
    ? playMelee(fromId,toId,emit,mode)
    : playGunfire(fromId,toId,emit,mode);
}

/** Visual diagnostic for the GM; never uses AP or causes damage. */
function testShotFx(){
  if(!checkGM())return;
  const source=selectedTokens()[0];
  const target=selectedTarget()[0];
  if(!source || !target)return fail('Для теста: выдели свой отряд ЛКМ и отметь другую цель клавишей T.');
  const played=playAttackEffect(source.id,target.id,true,'attack');
  if(!played)fail('Эффект не запустился: проверь видимость обоих токенов и ошибки в консоли F12.');
  else notice('Тестовый залп запущен без затрат ОД и урона.');
}
/** GM-owned damage write: all effects on the target share one consistent unit flag. */
async function applyDamageToActor(token, amount, {suppression=0}={}){
  const current=getUnit(token.actor);
  const before=current?{...current}:null;
  if(!before || before.hp<=0)return {before,after:before,damage:0,routed:false};
  const absorbed=effectiveAbsorption(before,amount);
  const nextHp=absorbed.hpAfter;
  const penalty=(Number(before.moralePenalty)||0)+Math.max(0,suppression);
  const routed=nextHp>0 && OMEN.shouldRout({...before,moralePenalty:penalty},nextHp);
  const after={...before,hp:nextHp,chaosWardHp:absorbed.wardAfter,moralePenalty:penalty,
    orkWardHp:before.faction==='orks'?absorbed.wardAfter:(before.orkWardHp||0),status:nextHp<=0?'destroyed':routed?'routed':before.status};
  await token.actor.setFlag(MOD,'unit',after);
  if(nextHp<=0)await leaveBattlefieldWreck(token,before);
  if(nextHp<=0&&cargoOf(before).length)await bailOut(token,before);
  return {before,after,damage:before.hp-nextHp,wardSpent:absorbed.wardSpent,routed:routed&&before.status!=='routed'};
}
/** First eligible hostile attack triggers one return shot at no AP cost.
 * It never triggers another return shot and uses the defender's current post-hit HP.
 */
async function tryAutomaticReaction(defender, attackers, {free=false}={}){
  let u=getUnit(defender?.actor);
  if(!u || u.status!=='active' || u.hp<=0 || (!free&&!hasReaction(defender)))return null;
  // Техника отвечает пехоте второстепенным оружием (что достаёт), технике — основным.
  if(!isInfantryKind(u.kind)&&secList(u).length&&attackers.some(t=>isInfantryKind(getUnit(t.actor)?.kind))){
    const alt=secList(u).map((_,i)=>secondaryUnit(u,i,secList(u))).filter(Boolean).filter(x=>!x.weapon.once)
      .find(x=>attackers.some(t=>getDistance(defender,t)<=rangeTo(defender,t,x)));
    if(alt)u=alt;
  }
  const wp=wpOf(u);
  if(!free&&wp.noReaction)return null; // «Натиск»: без ответного удара
  const tied=isRanged(u)&&!isWalker(u)&&!abilityOf(u)?.shootEngaged&&engagedBy(defender);
  if(tied&&!wp.bayonet&&!gearProfile(u).boarding)return null; // связан ближним боем: ответный огонь невозможен (штык — отбиться можно)
  const attacker=attackers.find(t=>getUnit(t?.actor)?.status==='active' && getUnit(t.actor).hp>0 &&
    (tied?getDistance(defender,t)<=1:getDistance(defender,t)<=rangeTo(defender,t,u)) && !sightBlocked(defender,t));
  if(!attacker)return null; // Out of range: retain reaction for a subsequent valid attacker.
  const side=assignedSide(defender.actor);
  await defender.document.setFlag(MOD,free?'balanced':(reactionKey(defender)||'reaction'),{
    battleId:battleId(),usedOnActivation:activationOf(side),used:true
  });
  const targetUnit={...getUnit(attacker.actor)};
  const strike=await weaponStrike(defender,u,attacker,targetUnit,{reaction:true});
  const scaled=strike.roll.misfire?0:strike.raw;
  const cover=tied||strike.mods.ignoreCover?0:Math.max(0,targetUnit.cover+shotCover(attacker,defender)+shieldCover(attacker,defender)+strike.mods.coverMod);
  const omenMod=await OMEN.omenDamage([u],targetUnit,async f=>(await (new Roll(f)).evaluate()).total);
  let damage=OMEN.applyDelta(finalDamage(scaled,strike.mods.ignoreArmor?0:actualArmor(targetUnit)+strike.mods.armorAdd,actualPenetration(u),cover),omenMod.delta,omenMod.pct);
  if(armorShrugs({features:strike.wp.features,targetInfantry:isInfantryKind(targetUnit.kind),targetKind:targetUnit.kind,vehicleMain:!isInfantryKind(u.kind)&&u.secondaryIndex==null})&&!gaussBreaks(strike.wp.features,strike.roll.die))
    damage=!strike.roll.misfire&&strike.roll.die>=(strike.wp.die||10)?1:0;
  if(gearProfile(targetUnit).ceramite&&strike.wp.features.has('melta'))damage=Math.max(0,damage-gearProfile(targetUnit).ceramite);
  if(JSON.stringify(strike.used)!==JSON.stringify(u.used||{}))await defender.actor.setFlag(MOD,'unit',{...getUnit(defender.actor),used:strike.used});
  if(strike.roll.overheat)await applyDamageToActor(defender,3);
  const fc=await fieldCheck(attacker);if(fc?.blocked)damage=0;await applyFieldAftermath(attacker,fc);
  if(omenMod.firstUsed.length)await defender.actor.setFlag(MOD,'unit',{...getUnit(defender.actor),firstAttackUsed:true});
  playAttackEffect(defender.id,attacker.id,true,'reaction');
  const outcome=await applyDamageToActor(attacker,damage,{suppression:0});
  await recordBattleEvent('reaction',free?'Ответный удар (Сбалансированное)':tied?'Отбился штыком':'Ответный огонь',
    `${fc?fieldLine(fc).replace(/<\/?b>/g,'')+' ':''}${tokenLabel(defender)} ↩ ${tokenLabel(attacker)}: −${outcome.damage} HP, доп. HP: −${outcome.wardSpent} (${targetUnit.hp} → ${outcome.after.hp})`,
    `<p><b>${html(tokenLabel(defender))}</b> отвечает на атаку <b>${html(tokenLabel(attacker))}</b> без расхода ОД${u.weapon?.name?` — ${html(u.weapon.name)}`:''}.</p>
    <p>d${strike.wp.die}: ${strike.roll.rolls.join('→')}${strike.roll.misfire?' (осечка)':''}${strike.roll.overheat?' (перегрев −3 HP)':''}; итоговый урон: <b>${outcome.damage}</b>; HP атакующего: ${outcome.after.hp}/${outcome.after.maxHp}.</p>`);
  if(outcome.routed)await reportRout(attacker,outcome.after);
  return {attacker,damage:outcome.damage};
}
async function reportRout(token,unit){
  const m=moraleView(unit);
  await recordBattleEvent('rout','🏳️ Отряд обращён в бегство',
    `${tokenLabel(token)}: мораль ${moraleText(m.current)}/${moraleText(m.maximum)} (порог ${moraleText(m.threshold)}). Управление заблокировано.`,
    `<p><b>${html(tokenLabel(token))}</b> обращён в бегство. Мораль ${moraleText(m.current)} / ${moraleText(m.maximum)}.</p>
    <p>Отряд больше не выполняет команды игроков. Ведущий вручную выводит его к краю карты.</p>`);
  if(game.user.isGM) ui.notifications?.warn?.(`🏳️ ${tokenLabel(token)} бежит! Выведи отряд к краю карты.`);
}
async function attack(tokens, focused = false, targetOverride=null, skipConfirm=false, secondary=null) {
  if (!checkGM()) return;
  if (!isSceneActive()) return fail('Сначала начни бой.');
  const need = focused ? 2 : 1;
  if (tokens.length !== need) return fail(`Выдели ${need} ${focused?'союзных отряда':'атакующий отряд'} на поле.`);
  const targetArray = targetOverride?[targetOverride]:selectedTarget();
  if (targetArray.length !== 1) return fail('Нужно отметить ровно одну цель клавишей T.');
  const target = targetArray[0];
  if (tokens.includes(target)) return fail('Цель не должна совпадать с атакующим отрядом.');
  if (secondary!=null&&focused) return fail('Совместный огонь — только основным оружием.');
  // Отряд в этой атаке: основное оружие или второстепенный слот техники.
  const UN=t=>{const u=getUnit(t.actor);return secondary==null?u:secondaryUnit(u,secondary,secList(u));};
  if (!tokens.every(t=>mayAct(t,secondary==null))) return;
  for(const t of tokens){const u=getUnit(t.actor),st=getTokenState(t);
    if(secondary!=null){if(!UN(t))return fail(`${tokenLabel(t)}: нет второстепенного оружия в этом слоте.`);
      if(st.fired?.[secondary])return fail(`${tokenLabel(t)}: «${UN(t).weapon.name}» уже стрелял в этом ходу.`);
      if(UN(t).weapon.once&&u.used?.once?.[UN(t).weapon.name])return fail(`«${UN(t).weapon.name}» — один выстрел за бой, он уже сделан.`);}
    if(st.ap<attackCost(u,secondary))return fail(`${tokenLabel(t)}: ${secondary==null&&attackCost(u)>1?'основное оружие техники стоит 2 ОД':'нужно больше ОД'}.`);}
  if (!getUnit(target.actor) || !['active','routed'].includes(getUnit(target.actor).status) || getUnit(target.actor).hp<=0) return fail('Цель уже выведена из строя.');
  if (tokens.some(t=>getUnit(t.actor)?.faction===getUnit(target.actor)?.faction)) return fail('Это союзный отряд! Выбери вражескую цель.');
  {const tied=tokens.find(t=>isRanged(UN(t))&&!isWalker(UN(t))&&!abilityOf(UN(t))?.shootEngaged&&engagedBy(t));if(tied)return fail(`${tokenLabel(tied)} связан ближним боем с «${tokenLabel(engagedBy(tied))}»: стрелять нельзя. Отступление — удар в спину.`);}
  if (isStealthed(target)) return fail('Цель невидима: сначала обнаружьте её (ауспик, очки, сервочереп, ястреб).');
  if (focused) {
    const [ua,ub] = tokens.map(t=>getUnit(t.actor));
    if (ua.faction!==ub.faction) return fail('Сосредоточенный огонь доступен только союзникам одной фракции.');
    if (ua.hp/ua.maxHp>0.5 && ub.hp/ub.maxHp>0.5) return fail('Хотя бы один отряд должен потерять не менее 50% HP.');
    if (actualPenetration(ua)!==actualPenetration(ub)) return fail('В альфе совместная атака допускается только с одинаковым бронепробиванием (правило разных боеприпасов ещё не определено).');
  }
  for (const token of tokens) {
    const u = UN(token);
    if (getDistance(token,target) > rangeTo(token,target,u)) return fail(`${tokenLabel(token)}: цель вне дальности оружия.`);
    if (sightBlocked(token,target)) return fail(`${tokenLabel(token)}: линия огня перекрыта горой, зданием или огромным титаном.`);
  }
  const tu = {...getUnit(target.actor)};
  // Дымовые снаряды артиллерии: вместо урона — зона «Дым» вокруг цели.
  if(!focused&&secondary==null&&wpOf(getUnit(tokens[0].actor)).shellSmoke&&hexGrid()){
    const yes=skipConfirm?true:await DialogV2.confirm({window:{title:'Дымовые снаряды'},content:`<p><b>${html(tokenLabel(tokens[0]))}</b>: дымовой залп по «${html(tokenLabel(target))}» — зона «Дым» на 7 клеток, 2 раунда, без урона.</p>`,yes:{label:'Огонь'},no:{label:'Отмена'}});
    if(!yes)return;
    await updateState(tokens[0],{ap:getTokenState(tokens[0]).ap-attackCost(getUnit(tokens[0].actor)),attacked:true});
    await addTempZone('smoke',areaKeys(hexAt(target.center)),{rounds:2,side:assignedSide(tokens[0].actor)});
    await recordBattleEvent('attack','Дымовой залп',`${tokenLabel(tokens[0])} ставит дым на «${tokenLabel(target)}»: обзор перекрыт, укрытие +1 на 2 раунда.`);
    return refresh();
  }
  const rolls = [];
  for (const token of tokens) {
    const u = UN(token);
    const strike=await weaponStrike(token,u,target,tu);
    const markExtra=markBonus(tu.mark,actualRange(u)),heightMod=fieldData()?BF.heightDamage(tokenHeight(token),tokenHeight(target)):0;
    const volley=focused&&gearProfile(u).volley?1:0; // «Залповый огонь»
    const shrug=armorShrugs({features:strike.wp.features,targetInfantry:isInfantryKind(tu.kind),targetKind:tu.kind,vehicleMain:!isInfantryKind(u.kind)&&u.secondaryIndex==null})&&!gaussBreaks(strike.wp.features,strike.roll.die);
    const lucky=shrug&&!strike.roll.misfire&&strike.roll.die>=(strike.wp.die||10)?1:0;
    const value = strike.roll.misfire||shrug?0:Math.max(0,strike.raw+markExtra+heightMod+volley);
    rolls.push({ token, unit:u, die:strike.roll.die, scaled:value, markExtra, strike, shrug, lucky });
  }
  const scaled = rolls.reduce((sum,r)=>sum+r.scaled,0);
  const penetration = actualPenetration(rolls[0].unit);
  const sm=rolls.map(r=>r.strike.mods),featureNotes=[...new Set(rolls.flatMap(r=>[...r.strike.notes,...r.strike.mods.notes]))];
  // Снаряжение: засада из невидимости (2+ ур. — без укрытия цели, 5+ — +5 к потере морали), очки, датчик захвата.
  const ambushLevel=Math.max(0,...tokens.filter(isStealthed).map(t=>gearProfile(getUnit(t.actor)).stealthLevel));
  const ambush=tokens.some(isStealthed);
  const ignoreCover=(ambush&&ambushLevel>=2)||rolls.some(r=>gearProfile(r.unit).ignoreCover)||sm.some(m=>m.ignoreCover);
  const pierce=Math.max(0,...rolls.map(r=>gearProfile(r.unit).armorPierce));
  const directionalCover=ignoreCover?0:shotCover(target,tokens[0])+shieldCover(target,tokens[0]);
  const omenMod = await OMEN.omenDamage(rolls.map(r=>r.unit),tu,async f=>(await (new Roll(f)).evaluate()).total);
  const coverMod=Math.min(0,...sm.map(m=>m.coverMod));
  const dug=gearProfile(tu).dugIn&&!(getTokenState(target).moves>0)?gearProfile(tu).dugIn:0; // «Окопаться»
  const ownCover=ignoreCover?0:(Number(tu.cover)||0)+dug,armorNow=sm.some(m=>m.ignoreArmor)?0:Math.max(0,actualArmor(tu)-pierce+Math.max(0,...sm.map(m=>m.armorAdd)));
  let damage = OMEN.applyDelta(finalDamage(scaled,armorNow,penetration,Math.max(0,ownCover + directionalCover + coverMod)),omenMod.delta,omenMod.pct);
  // Тяжёлая броня: пехота без противотанкового оружия — только 1 урон на максимуме кубика.
  const shrugged=rolls.filter(r=>r.shrug),luckyHits=shrugged.reduce((s,r)=>s+r.lucky,0);
  {const cer=gearProfile(tu).ceramite;if(cer&&rolls.some(r=>r.strike.wp.features.has('melta'))&&damage>0){damage=Math.max(0,damage-cer);featureNotes.push(`керамит: −${cer} урона от плавящего`);}}
  if(shrugged.length){damage+=luckyHits;featureNotes.push(luckyHits?`броня техники: ${luckyHits} удачн. попад. (10) — по 1 урону`:'броня техники не пробита (нужно оружие «Против техники»)');}
  // Талисман: скрытый шанс 5% — критический удар (урон ×2).
  let crit=false;if(damage>0&&rolls.some(r=>gearProfile(r.unit).talisman)){const c=await (new Roll('1d100')).evaluate();if(c.total<=5){damage*=2;crit=true;}}
  // «Площадь»: 3 ракеты в случайные клетки зоны 7 клеток; по цели — столько попаданий, сколько упало в её клетку.
  const blast=!focused&&hexGrid()&&rolls[0].strike.wp.features.has('blast')?blastCells():null;
  const centreHits=blast?blast.filter(i=>i===0).length:1;damage*=centreHits;
  const tgp=gearProfile(tu),firstReduce=tgp.firstHitReduce&&!tu.firstHitTaken?Math.min(damage,tgp.firstHitReduce):0;damage-=firstReduce;
  const fc=await fieldCheck(target);if(fc?.blocked)damage=0;
  // «Мы — несущие смерть»: игрок решает, тратить ли реакцию на тест мастерства (d100 ≤ мастерства): урон −3, раз за ход.
  {const ab=abilityOf(tu),wr=ab?.ward,key=wr&&damage>0?reactionKey(target):null,ws=target.document.getFlag(MOD,'ward');
    if(key&&!(ws?.round===getRound()&&ws?.battleId===battleId())){
      const q=Math.min(100,OMEN.qualityOf(tu)),use=await askOwner(target,ab.name,`<p><b>${html(tokenLabel(target))}</b> под атакой: ${damage} урона. Потратить реакцию на тест мастерства (d100 ≤ ${q}), чтобы снизить урон на ${wr.reduce}?</p>`);
      if(use){const r=(await (new Roll('1d100')).evaluate()).total,side=assignedSide(target.actor);
        await target.document.setFlag(MOD,key,{battleId:battleId(),usedOnActivation:activationOf(side),used:true});
        await target.document.setFlag(MOD,'ward',{round:getRound(),battleId:battleId()});
        if(r<=q){damage=Math.max(0,damage-wr.reduce);featureNotes.push(`${ab.name}: тест ${r} ≤ ${q}, урон −${wr.reduce}`);}else featureNotes.push(`${ab.name}: тест ${r} > ${q}, урон не снижен`);}}}
  const projected=effectiveAbsorption(tu,damage);
  const nextHp = projected.hpAfter;
  const yes = skipConfirm ? true : await DialogV2.confirm({
    window: { title: 'Подтверждение атаки' },
    content: `<p><b>${html(tokens.map(tokenLabel).join(' + '))}</b> → <b>${html(tokenLabel(target))}</b></p>
      <p>Урон после потерь: ${rolls.map(r=>r.scaled).join(' + ')} = <b>${scaled}</b></p>
      <p>${ambush?`<b>Атака из засады</b>${ambushLevel>=2?' (укрытие цели не действует)':''}${ambushLevel>=5?', +5 к потере морали':''}. `:''}${ignoreCover&&!ambush?'Укрытие цели игнорируется. ':''}${pierce?`Датчик захвата: −${pierce} брони цели. `:''}${rolls.some(r=>r.markExtra)?`Метка: +${Math.max(...rolls.map(r=>r.markExtra))} урон. `:''}Броня: ${armorNow} + собственное укрытие ${ownCover} + местность ${directionalCover}; пробивание ${penetration}.${omenMod.notes.length?` Знамения: ${html(omenMod.notes.join('; '))}.`:''} Итог: <b>${damage} HP</b>.</p>
      ${fc?`<p>${fieldLine(fc)}</p>`:''}${firstReduce?`<p>Призрачная броня: первая атака −${firstReduce}.</p>`:''}
      <p>Оружие: ${rolls.map(r=>`${html(r.unit.weapon?.name||'')} d${r.strike.wp.die} = ${r.strike.roll.rolls.join('→')}`).join('; ')}${rolls.some(r=>r.strike.roll.misfire)?' — <b>осечка («Ненадёжное»)</b>':''}${rolls.some(r=>r.strike.roll.overheat)?' — <b>перегрев: стрелок −3 HP</b>':''}.${featureNotes.length?` ${html(featureNotes.join('; '))}.`:''}${blast?` Площадь: ракеты в клетки ${blast.map(i=>i?`сосед ${i}`:'цель').join(', ')}.`:''}</p>
      <p>Доп. HP: ${actualWard(tu)} → ${projected.wardAfter}; основные HP: ${tu.hp} → ${nextHp}</p>`,
    yes: {label:'Применить'}, no:{label:'Отмена'}
  });
  if (!yes) return;
  // The GM authoritatively writes both combat consumption and damage to persistent documents.
  for (const token of tokens){const u0=getUnit(token.actor),st=getTokenState(token);
    if(secondary!=null){await updateState(token,{ap:st.ap-1,fired:{...(st.fired||{}),[secondary]:true}});
      const sw=UN(token).weapon;if(sw.once)await token.actor.setFlag(MOD,'unit',{...getUnit(token.actor),used:{...(getUnit(token.actor).used||{}),once:{...(getUnit(token.actor).used?.once||{}),[sw.name]:true}}});}
    else await updateState(token,{ ap:st.ap-attackCost(u0), attacked:true, attacks:(Number(st.attacks)||(st.attacked?1:0))+1, ...(gearProfile(u0).fireMove?{freeStep:true}:{}) }); } // «Огонь и манёвр»
  for (const i of omenMod.firstUsed){const t=rolls[i].token,cur=getUnit(t.actor);if(cur)await t.actor.setFlag(MOD,'unit',{...cur,firstAttackUsed:true});}
  for (const token of tokens) playAttackEffect(token.id,target.id,true,'attack');
  // Check ability to answer before applying the strike. A reply is resolved AFTER
  // the incoming attack is logged, so the combat feed remains chronological.
  const adjacentAttack=tokens.some(t=>getDistance(t,target)<=1);
  const canAnswer=nextHp>0 && tu.status==='active' && hasReaction(target) && !wpOf(tu).noReaction && !(isRanged(tu)&&engagedBy(target)&&!abilityOf(tu)?.shootEngaged&&!((wpOf(tu).bayonet||gearProfile(tu).boarding)&&adjacentAttack)) &&
    tokens.some(t=>getUnit(t.actor)?.status==='active' && getDistance(target,t)<=reachTo(target,t,tokens) && !sightBlocked(target,t));
  let suppression=suppressionPenalty(tokens.length,canAnswer,projected.hpLost>0)+(ambush&&ambushLevel>=5?5:0)+(damage>0?Math.max(0,...sm.map(m=>m.morale))+Math.max(0,...rolls.map(r=>gearProfile(r.unit).terror)):0);
  if(tgp.unstoppable||tgp.discipline)suppression=Math.ceil(suppression/2); // терминаторы и «Железная дисциплина»: подавление вдвое слабее
  const painkiller=Boolean(tu.fx?.painkiller)&&damage>0;if(painkiller)suppression=0;
  await applyFieldAftermath(target,fc);if(firstReduce)await target.actor.setFlag(MOD,'unit',{...getUnit(target.actor),firstHitTaken:true});
  const outcome=await applyDamageToActor(target,damage,{suppression});
  if(painkiller){const now=getUnit(target.actor),fx={...(now.fx||{})};delete fx.painkiller;await target.actor.setFlag(MOD,'unit',{...now,fx});}
  // Расход «раз за бой» (магазин, счастливое оружие) и перегрев стрелка.
  for(const r of rolls){if(JSON.stringify(r.strike.used)!==JSON.stringify(r.unit.used||{}))await r.token.actor.setFlag(MOD,'unit',{...getUnit(r.token.actor),used:r.strike.used});
    if(r.strike.roll.overheat)await applyDamageToActor(r.token,3);}
  // Эффекты попадания: яд, шок, сеть.
  const effectNotes=[];
  if(projected.hpLost+projected.wardSpent>0&&outcome.after.hp>0){
    for(const r of rolls){const shock=r.strike.wp.features.has('shock')?(await (new Roll('1d10')).evaluate()).total:10;
      const fx=hitEffects(r.strike.wp,{targetVehicle:!isInfantryKind(tu.kind),shockRoll:shock});
      if(fx.poison){await setFx(target,{poison:2});effectNotes.push('отравлен (−2 HP два хода)');}
      if(fx.stun){await setFx(target,{stun:true});effectNotes.push(`оглушён (шок d10 = ${shock})`);}
      if(fx.snare){await setFx(target,{net:true});effectNotes.push('опутан сетью');}}
  }
  // Преобразующее поле при блоке — вспышка: атакующие без защиты глаз теряют 1 ОД в следующий ход.
  if(fc?.blocked&&tgp.items.some(g=>g.id==='conversionField'))for(const t of tokens)if(!gearProfile(getUnit(t.actor)).flashImmune){await setFx(t,{flash:1});effectNotes.push(`вспышка ослепила «${tokenLabel(t)}»`);}
  // «Осколки» и «Площадь» по соседям цели.
  const splashLog=[];
  if(!focused&&hexGrid()){
    const wp=rolls[0].strike.wp,centre=hexAt(target.center);
    if(blast){for(const i of blast.filter(i=>i>0)){const d=HEX_DIRECTIONS[i-1],c={q:centre.q+d.q,r:centre.r+d.r,s:centre.s+d.s};
        for(const t of tokensAtCube(c).filter(t=>!tokens.includes(t)))splashLog.push(await splashHit(t,scaled,penetration,'ракета'));}}
    else if(wp.features.has('frag')){for(const d of HEX_DIRECTIONS){const c={q:centre.q+d.q,r:centre.r+d.r,s:centre.s+d.s};
        for(const t of tokensAtCube(c).filter(t=>!tokens.includes(t)))splashLog.push(await splashHit(t,fragSplash(scaled),penetration,'осколки'));}}
    if(wpOf(rolls[0].unit).shellFire)await addTempZone('fire',[BF.cellKey(centre)],{rounds:2,side:assignedSide(tokens[0].actor)});
  }
  const willRespond=canAnswer && outcome.after.status==='active';
  // If morale broke on impact, the unit could not actually return fire.
  // It therefore takes another −3 morale for the unreturned shot.
  if(canAnswer && !willRespond && projected.hpLost>0 && nextHp>0){
    const now=getUnit(target.actor);
    const moralePenalty=(Number(now.moralePenalty)||0)+3;
    await target.actor.setFlag(MOD,'unit',{...now,moralePenalty,status:'routed'});
  }
  // Атака раскрывает невидимок; отметка снимается первым попаданием.
  for(const t of tokens)if(isStealthed(t))await t.document.setFlag(MOD,'stealth',{on:false,revealedRound:getRound(),reason:'атака'});
  {const now=getUnit(target.actor);if(now?.mark&&projected.hpLost+projected.wardSpent>0){const {mark,...rest}=now;await target.actor.setFlag(MOD,'unit',{...rest,mark:null});}}
  const currentTarget=getUnit(target.actor);
  const attackerName=tokens.map(tokenLabel).join(' + ');
  const phrase=squadQuote(rolls[0].unit,'attack');
  const resultTitle=focused?'Сосредоточенный огонь':'Атака отряда';
  const death=nextHp<=0?' · УНИЧТОЖЕН':currentTarget.status==='routed'?' · 🏳️ БЕЖИТ':'', summary=`${attackerName} → ${tokenLabel(target)}: −${projected.hpLost} основных HP (${tu.hp} → ${nextHp}/${tu.maxHp}; доп. HP: ${actualWard(tu)} → ${projected.wardAfter}), мораль ${moraleText(moraleView(currentTarget).current)}/${moraleText(moraleView(currentTarget).maximum)}${suppression?` (подавление −${suppression})`:''}${willRespond?' · ↩ ответный огонь':''}${crit?' · КРИТ ×2':''}${effectNotes.length?` · ${effectNotes.join(', ')}`:''}${death}`;
  await recordBattleEvent('attack',resultTitle,summary,
    `<p><b>${html(attackerName)}</b> → <b>${html(tokenLabel(target))}</b></p>
    <p>Кости: ${rolls.map(r=>r.die).join(', ')}; сумма после потерь: ${scaled}; броня с учётом пробивания: ${Math.max(0,actualArmor(tu)+tu.cover+directionalCover-penetration)}.</p>
    <p><b>Урон: ${damage}; поглощено доп. HP: ${projected.wardSpent}; основные HP: −${projected.hpLost}. У цели: ${nextHp}/${tu.maxHp} HP.</b></p>
    <p>Мораль: ${moraleText(moraleView(currentTarget).current)}/${moraleText(moraleView(currentTarget).maximum)}, дополнительное подавление: −${suppression}. Реакция: ${willRespond?'ответит':canAnswer?'не смог ответить':'не была доступна'}.</p>
    ${featureNotes.length||crit||effectNotes.length||splashLog.length?`<p>${html([...featureNotes,crit?'Талисман: критический удар ×2':'',...effectNotes,...splashLog].filter(Boolean).join('; '))}.</p>`:''}
    ${phrase?`<p class="gw-unit-quote">«${html(phrase)}» — ${html(tokens[0].name)}</p>`:''}`);
  if(currentTarget.status==='routed' && tu.status!=='routed')await reportRout(target,currentTarget);
  if(willRespond)await tryAutomaticReaction(target,tokens);
  // «Сбалансированное»: дополнительный ответный удар в ближнем бою, сверх обычной реакции (раз за ход противника).
  else if(adjacentAttack&&wpOf(tu).melee&&wpOf(tu).features.has('balanced')&&getUnit(target.actor)?.status==='active'&&getUnit(target.actor)?.hp>0&&
    reactionReady(target.document.getFlag(MOD,'balanced'),battleId(),activationOf(assignedSide(target.actor))))await tryAutomaticReaction(target,tokens.filter(t=>getDistance(t,target)<=1),{free:true});
  refresh();
}

async function mergeOrks(tokens) {
  if (!checkGM()) return;
  if (tokens.length !== 2) return fail('Для объединения нужно выделить два орочьих токена.');
  if (!isSceneActive()) return fail('Полевое объединение выполняется во время боя.');
  const [a,b] = tokens;
  const ua=getUnit(a.actor),ub=getUnit(b.actor);
  const issue = canMerge(ua,ub);
  if (issue) return fail(issue);
  if (getDistance(a,b)>1) return fail('Отряды должны находиться в соседних клетках или одной клетке.');
  const merged=activeUpgradesAfterOrkMerge(ua.upgrades,ub.upgrades);
  const main = ua.upgrades.length>=ub.upgrades.length ? a : b;
  const donor = main===a?b:a;
  const mainU=getUnit(main.actor), donorU=getUnit(donor.actor);
  const count=merged.activeSlots;
  let activeUpgrades=merged.permanent.slice(0,count);
  if(count>0&&merged.permanent.length>count){
    const candidates = merged.permanent.map((u,i)=>`<label><input name="upgrade" type="checkbox" value="${i}" ${i<count?'checked':''}> ${html(u)}</label>`).join('<p></p>');
    const chosen = await DialogV2.wait({
      window:{title:'Выбери активные улучшения'},
      content:`<p>Можно оставить активными ${count} из ${merged.permanent.length} улучшений.</p>${candidates}`,
      buttons:[{action:'accept',label:'Продолжить',default:true,callback:(event,button,dialog)=>[...dialog.element.querySelectorAll('input[name="upgrade"]:checked')].map(i=>Number(i.value))},{action:'cancel',label:'Отмена'}],
      rejectClose:false
    });
    if(!Array.isArray(chosen)) return;
    const indices=[...new Set(chosen)];
    if(indices.length!==count) return fail(`Нужно выбрать ровно ${count} улучшений.`);
    activeUpgrades=indices.map(i=>merged.permanent[i]).filter(Boolean);
  }
  const yes = await DialogV2.confirm({
    window:{title:'Полевое объединение орков'},
    content:`<p>Объединить <b>${html(a.name)}</b> и <b>${html(b.name)}</b>?</p>
      <p>Новый отряд: ${ua.hp+ub.hp}/${ua.maxHp} HP. Активных улучшений: ${activeUpgrades.length}; после любого завершения боя (если выжил) восстановятся ${merged.permanent.length}.</p>
      <p><b>Важно:</b> второй отряд будет архивирован, а его токен удалён. Бойцы не восстанавливаются.</p>`,
    yes:{label:'Объединить'}, no:{label:'Отмена'}
  });
  if(!yes) return;
  // Снаряжение: у меньшего (по HP) отряда теряется до двух предметов (правило слияния орков).
  const [bigU,smallU]=(Number(ua.hp)||0)>=(Number(ub.hp)||0)?[ua,ub]:[ub,ua];
  const updated={...mainU, gear:mergeOrkGear(bigU.gear||[],smallU.gear||[]), hp:ua.hp+ub.hp, personnel:mainU.personnel, maxHp:ua.maxHp,
    upgrades:merged.permanent,activeUpgrades,recoveryPending:merged.lostOne,
    moralePenalty:Math.max(Number(ua.moralePenalty)||0,Number(ub.moralePenalty)||0),
    mergedFrom:[...mainU.mergedFrom,donor.actor.id,...donorU.mergedFrom]};
  await main.actor.setFlag(MOD,'unit',updated);
  await donor.actor.setFlag(MOD,'unit',{...donorU,hp:0,status:'merged',mergedInto:main.actor.id});
  await donor.document.delete();
  await recordBattleEvent('merge','Орочья перегруппировка', `${a.name} + ${b.name} → ${main.name}: ${updated.hp}/${updated.maxHp} HP`,
    `<p>${html(a.name)} + ${html(b.name)} → <b>${html(main.name)}</b></p><p>HP: ${updated.hp}/${updated.maxHp}. Улучшения: ${activeUpgrades.length}/${merged.permanent.length} до конца боя.</p>`);
  refresh();
}

/** One manual GM checkpoint on the scene. Never deletes Actor documents or unrelated tokens. */
async function saveBattleCheckpoint(){
  if(!checkGM() || !S())return;
  const roster=battleRoster();
  const ids=[...new Set([...(roster.a||[]),...(roster.b||[])])];
  const actors=ids.map(id=>game.actors.get(id)).filter(a=>a&&isTactical(a)).map(a=>({id:a.id,unit:foundry.utils.deepClone(getUnit(a))}));
  const tokens=(S().tokens||[]).filter(d=>ids.includes(d.actorId)).map(d=>({id:d.id,actorId:d.actorId,x:d.x,y:d.y,turn:foundry.utils.deepClone(d.getFlag(MOD,'turn')||null),reaction:foundry.utils.deepClone(d.getFlag(MOD,'reaction')||null)}));
  const checkpoint={at:new Date().toISOString(),sceneId:S().id,actors,tokens,
    round:getRound(),setup:foundry.utils.deepClone(getSetup()),active:isSceneActive(),events:foundry.utils.deepClone(battleEvents())};
  await S().setFlag(MOD,'checkpoint',checkpoint);
  notice(`Контрольная точка сохранена: ${actors.length} отрядов, ${tokens.length} токенов.`);
}
async function restoreBattleCheckpoint(){
  if(!checkGM() || !S())return;
  const checkpoint=S().getFlag(MOD,'checkpoint');
  if(!checkpoint || checkpoint.sceneId!==S().id)return fail('Для этой сцены нет контрольной точки.');
  if(!await DialogV2.confirm({window:{title:'Восстановить битву?'},content:`Восстановить состояние на ${html(checkpoint.at)}? Это заменит текущие HP и ходы существующих отрядов.`}))return;
  if(!await DialogV2.confirm({window:{title:'Последнее подтверждение'},content:'Это перезапишет изменения с момента сохранения. Удалённые отряды и токены НЕ воссоздаются.'}))return;
  let actors=0,tokens=0;
  for(const entry of checkpoint.actors){const actor=game.actors.get(entry.id);if(actor&&isTactical(actor)){await actor.setFlag(MOD,'unit',entry.unit);actors++;}}
  const updates=[];
  for(const entry of checkpoint.tokens){const doc=S().tokens.get?.(entry.id)||[...S().tokens].find(t=>t.id===entry.id);
    if(doc && doc.actorId===entry.actorId){updates.push({_id:entry.id,x:entry.x,y:entry.y,[`flags.${MOD}.turn`]:entry.turn,[`flags.${MOD}.reaction`]:entry.reaction});tokens++;}}
  if(updates.length)await S().updateEmbeddedDocuments('Token',updates,{gwIgnoreMove:true});
  for(const [name,value] of [['round',checkpoint.round],['battleSetup',checkpoint.setup],['battleActive',checkpoint.active],['battleEvents',checkpoint.events]])
    await S().setFlag(MOD,name,value);
  notice(`Восстановлено: ${actors} отрядов, ${tokens} токенов. Отсутствующие документы не создавались.`);
  refresh();
}

async function finishBattle() {
  if (!checkGM() || !S()) return;
  if (!isSceneActive()) return fail('Бой ещё не начат.');
  const yes=await DialogV2.confirm({window:{title:'Завершение боя'},content:'<p>Завершить локальную битву и восстановить временно заблокированные улучшения у <b>выживших</b> объединённых орочьих отрядов?</p>',yes:{label:'Завершить'},no:{label:'Отмена'}});
  if(!yes) return;
  let restored=0;
  for(const token of S().tokens){
    const actor=token.actor,u=getUnit(actor);
    if(u?.recoveryPending&&u.hp>0&&u.status==='active'){
      await actor.setFlag(MOD,'unit',{...u,activeUpgrades:[...u.upgrades],recoveryPending:false});
      restored++;
    }
  }
  await S().setFlag(MOD,'battleActive',false);
  const setup=getSetup();if(setup) await S().setFlag(MOD,'battleSetup',{...setup,activeSide:null,initiative:null,ready:{a:false,b:false}});
  await recordBattleEvent('battle','Бой завершён',`Восстановлены улучшения у ${restored} отрядов; HP не изменены.`);
  notice(`Бой завершён. Восстановлены улучшения: ${restored} отряд(ов). HP не изменены.`);
  refresh();
}


/** GM is the single document writer for delegated commands. No player receives GM status. */
function primaryActiveGM(){
  return [...game.users].filter(u=>u.active&&u.isGM).sort((a,b)=>String(a.id).localeCompare(String(b.id)))[0]?.id;
}
/** Токен сцены движка: объект холста, если ведущий смотрит на сцену, иначе лёгкая обёртка над документом. */
function tokenObj(id){
  if(viewing()){const t=canvas?.tokens?.get?.(id);if(t)return t;}
  const doc=S()?.tokens?.get?.(id);if(!doc)return null;
  const size=gridSize();
  return {id:doc.id,document:doc,get actor(){return doc.actor;},get name(){return doc.name;},get x(){return doc.x;},get y(){return doc.y;},
    get w(){return (doc.width||1)*size;},get h(){return (doc.height||1)*size;},get center(){return pixelCentre(doc);},isVisible:true,isOwner:true,scene:doc.parent};
}
function verifyPlayerRequest(msg){
  if(!game.user.isGM || primaryActiveGM()!==game.user.id) return null;
  if(!S() || msg?.sceneId!==S().id)return null;
  if(!GM_COMMANDS.has(msg?.action))return null;
  const user=game.users.get(msg.userId);
  if(!user || user.isGM || !user.active)return null;
  const side=userSide(user);
  if(!side || msg.side!==side)return null;
  return {side,user,payload:msg.payload||{}};
}
async function processPlayerCommand(msg){
  const verified=verifyPlayerRequest(msg);if(!verified)return;
  const {side,user,payload:d}=verified,action=msg.action;
  try{
    if(action==='ready'){
      if(isSceneActive())return;
      const setup=getSetup();const ready={...(setup.ready||{}),[side]:Boolean(d.ready)};
      await S().setFlag(MOD,'battleSetup',{...setup,ready});
      await recordBattleEvent('ready','Готовность',`${sideName(side)}: ${ready[side]?'готовы':'продолжают расстановку'}`);
    }else if(action==='create'){
      if(!canPrepareSide(side))return;
      const faction=getSetup().sides[side].faction;
      let t=ALL_ROSTER_BY_ID[String(d.templateId||'')];
      if(!templatesForFaction(faction).includes(t))return;
      if(faction==='chaos' && !canRecruitTemplate(t))return; // GM checks current Faction tier, not the player's UI.
      const source=templateToUnit(t,faction);
      if(!source)return;
      const quantity=parseBatchCount(d.quantity);
      if(quantity===null)return; // Validate untrusted player request on the GM side too.
      const unit=makeUnit(source);
      const baseName=String(d.name||t.name).trim().slice(0,100)||t.name;
      const owner=Number(CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER||3);
      const createdIds=[];
      try{
        for(let i=0;i<quantity;i++){
          const name=squadBatchName(baseName,i,quantity);
          const {folderId,PATHS}=await import('../../core/folders.mjs');
          const actor=await Actor.create({name,folder:await folderId('Actor',PATHS.groundBattle(S()?.name)),type:actorType(),img:t.img,ownership:{default:0,[user.id]:owner},
            flags:{[MOD]:{unit:(foundry.utils?.deepClone?.(unit) ?? structuredClone(unit))}},prototypeToken:{name,actorLink:true,width:1,height:1,displayName:20,texture:{src:tokenPortrait(t.img),fit:'contain',scaleX:1,scaleY:1},ring:ringForFaction(faction,tokenPortrait(t.img))}});
          createdIds.push(actor.id);
        }
      }finally{
        // Retain every successfully created squad even if one creation fails midway.
        if(createdIds.length){
          const roster=battleRoster();
          const updated={a:[...(roster.a||[])],b:[...(roster.b||[])]};
          updated[side].push(...createdIds);
          await S().setFlag(MOD,'battleRoster',updated);
          refresh();
        }
      }
      notice(`Игрок ${user.name} создал отрядов: ${createdIds.length}.`);
    }else if(action==='renameSide'){
      await saveSideName(side,d.name);
    }else if(action==='quality'){
      const actor=game.actors.get(String(d.actorId||''));
      if(!actor||!isTactical(actor)||assignedSide(actor)!==side||!actor.testUserPermission(user,'OWNER'))return;
      await qualityTestForActor(actor);
    }else if(action==='orkUpgrade'){
      return; // Орки улучшаются только в разделе «Армия» листа фракции, не в бою.
      const actor=game.actors.get(String(d.actorId||'')),unit=getUnit(actor);
      if(!actor||!unit||unit.faction!=='orks'||assignedSide(actor)!==side||!actor.testUserPermission(user,'OWNER'))return;
      const state=orkState();
      if(!state || upgradeAvailability(unit,String(d.id||''),state.slots))return;
      await applyOrkUpgrade(actor,String(d.id));
    }else if(action==='chaosBless'){
      const actor=game.actors.get(d.actorId),unit=getUnit(actor);
      if(!actor || !unit || unit.faction!=='chaos' || assignedSide(actor)!==side || !actor.testUserPermission(user,'OWNER'))return;
      if(unit.chaosBlessing || !validateBlessing(d.god,Number(d.level),chaosState()))return;
      await applyChaosBlessing(actor,String(d.god),Number(d.level));
    }else if(action==='deleteUnit'||action==='dismiss'){
      if(isSceneActive()||isSideReady(side))return;
      const actor=game.actors.get(d.actorId);
      if(!actor||assignedSide(actor)!==side||!actor.testUserPermission(user,'OWNER'))return;
      await deleteSquad(actor,side);
    }else if(action==='autoDeploy'){
      if(isSceneActive()||isSideReady(side))return;
      await autoDeploy(side);
    }else if(action==='deploy'){
      if(!canPrepareSide(side))return;
      const actor=game.actors.get(d.actorId);
      if(!actor || assignedSide(actor)!==side || !actor.testUserPermission(user,'OWNER'))return;
      await deployUnit(actor);
    }else if(action==='pass'){
      if(!isSceneActive() || currentSide()!==side)return;
      await nextSideTurn();
    }else if(action==='attack'||action==='focused'){
      if(!isSceneActive() || currentSide()!==side)return;
      const ids=Array.isArray(d.tokenIds)?d.tokenIds:[];
      if(ids.length!==(action==='focused'?2:1) || new Set(ids).size!==ids.length)return;
      const tokens=ids.map(id=>tokenObj(id)),target=tokenObj(d.targetId);
      if(tokens.some(t=>!t || assignedSide(t.actor)!==side || !t.actor?.testUserPermission(user,'OWNER')))return;
      if(!target || !assignedSide(target.actor) || assignedSide(target.actor)===side)return;
      const sec=action==='attack'&&Number.isInteger(d.secondary)&&d.secondary>=0&&d.secondary<2?d.secondary:null;
      await attack(tokens,action==='focused',target,true,sec);
    }else if(action==='gearAction'){
      if(!isSceneActive() || currentSide()!==side)return;
      const token=tokenObj(String(d.tokenId||''));
      if(!token||assignedSide(token.actor)!==side||!token.actor?.testUserPermission(user,'OWNER'))return;
      const kind=['mark','scout','detox','heal','banner','grenade','mine','drug','litany','teleport','ram','smoke','crewRepair','selfRepair','floorIt','embark','disembark'].includes(d.kind)?d.kind:null;if(!kind)return;
      const target=d.targetId?tokenObj(String(d.targetId)):null;
      const point=d.point&&Number.isFinite(Number(d.point.x))&&Number.isFinite(Number(d.point.y))?{x:Number(d.point.x),y:Number(d.point.y)}:null;
      if(['grenade','mine','drug','litany','teleport','ram','smoke','crewRepair','selfRepair','floorIt','embark','disembark'].includes(kind))await consumableAction(kind,token,{point,target,item:d.item?String(d.item):null});
      else await gearAction(kind,token,{target,point});
    }else if(action==='merge'){
      if(!isSceneActive() || currentSide()!==side)return;
      const ids=Array.isArray(d.tokenIds)?d.tokenIds:[];
      if(ids.length!==2||new Set(ids).size!==2)return;
      const tokens=ids.map(id=>tokenObj(id));
      if(tokens.some(t=>!t || assignedSide(t.actor)!==side || !t.actor?.testUserPermission(user,'OWNER')))return;
      await mergeOrks(tokens);
    }
  }catch(error){console.error('GW Tactical | Delegated action error',action,error);}
}
async function giveSideOwnership(side){
  if(!game.user.isGM)return;
  const uid=getSetup()?.sides?.[side]?.userId;
  if(!uid)return;
  for(const id of battleRoster()[side]||[]){
    const actor=game.actors.get(id);if(!actor)continue;
    const owner={...actor.ownership,default:0};
    for(const other of game.users){if(!other.isGM && other.id!==uid)owner[other.id]=0;}
    owner[uid]=3;
    if(JSON.stringify(owner)===JSON.stringify(actor.ownership))continue;
    await actor.update({ownership:owner});
  }
}
async function toggleReadyForUser(){
  const side=userSide();if(!side)return fail('Сторона не назначена.');
  if(game.user.isGM)return toggleReadyGM(side);
  requestGM('ready',{ready:!isSideReady(side)});
}
async function toggleReadyGM(side){
  if(!game.user.isGM || isSceneActive() || !getSetup()?.sides?.[side])return;
  const setup=getSetup();
  await S().setFlag(MOD,'battleSetup',{...setup,ready:{...setup.ready,[side]:!isSideReady(side)}});
  refresh();
}
async function requestOrPass(){
  if(game.user.isGM)return nextSideTurn();
  const side=userSide();if(!isSceneActive() || side!==currentSide())return fail('Сейчас не твой ход.');
  requestGM('pass');
}

/** Names are editable by the assigned player or GM. Faction and ownership remain GM-only. */
async function saveSideName(side, rawName){
  const setup=getSetup();
  if(!setup?.sides?.[side])return false;
  const name=String(rawName??'').trim().slice(0,80);
  if(!name)return fail('Название армии не может быть пустым.');
  const sides={...setup.sides,[side]:{...setup.sides[side],name}};
  await S().setFlag(MOD,'battleSetup',{...setup,sides});
  refresh();
  return true;
}
async function renameArmy(side){
  if(!['a','b'].includes(side)||!getSetup()?.sides?.[side])return fail('Сначала настрой армии.');
  if(!canManageSide(side))return fail('Изменять название чужой армии нельзя.');
  const d=await DialogV2.input({window:{title:`Название армии — ${side.toUpperCase()}`},
    content:`<label>Название вашей армии<input name="armyName" maxlength="80" value="${html(sideName(side))}" required></label>`,
    ok:{label:'Сохранить название'}});
  if(!d)return;
  const name=String(d.get?.('armyName')??d.armyName??'').trim().slice(0,80);
  if(!name)return fail('Название армии не может быть пустым.');
  if(game.user.isGM)return saveSideName(side,name);
  return requestGM('renameSide',{name});
}

/** GM-only quality resolution; the threshold and modifiers are supplied by the GM, not a player request. */
async function qualityTestForActor(actor){
  if(!checkGM())return;
  const u=getUnit(actor);
  if(!u)return fail('Выбери отряд для броска d100.');
  if(OMEN.blocksSkill(u))return fail(`${actor.name}: «${u.omen?.label||'знамение'}» — нестандартные действия недоступны в этой битве.`);
  const data=await DialogV2.input({window:{title:`Проверка навыка d100 — ${actor.name}`},
    content:`<p>Качество подразделения: <b>${(orkState(),OMEN.qualityOf(u))}</b>${OMEN.qualityOf(u)!==u.quality?` (${u.quality} + вокс-связь / ВАААГХ)`:''}. Ведущий может изменить базовый навык и модификатор.</p><label>Базовый навык (0–100)<input name="skill" type="number" min="0" max="100" value="${OMEN.qualityOf(u)}"></label><label>Модификатор проверки<input name="mod" type="number" value="0" min="-100" max="100"></label><label>Описание действия<input name="detail" maxlength="200" placeholder="Например, таран или подавление"></label>`,
    ok:{label:'Бросить d100'}});
  if(!data)return;
  const f=k=>data.get?.(k)??data[k];
  const skill=clamp(Number(f('skill')??OMEN.qualityOf(u))||0,0,100);
  const mod=clamp(Number(f('mod'))||0,-100,100);
  const detail=String(f('detail')||'Нестандартное действие').slice(0,200);
  const roll=await (new Roll('1d100')).evaluate();
  const threshold=clamp(skill+mod+modifier(u.talents,'quality'),0,100);
  await recordBattleEvent('quality',`Проверка навыка: ${actor.name}`,
    `${actor.name}: ${detail} — ${roll.total<=threshold?'успех':'неудача'} (${roll.total}/${threshold})`,
    `<p>${html(detail)}</p><p>d100: <b>${roll.total}</b> против ${threshold} (${skill} ${mod>=0?'+':''}${mod}). <b>${roll.total<=threshold?'УСПЕХ':'НЕУДАЧА'}</b>.</p><p>Последствия определяет ведущий; очки действий пока не списываются автоматически.</p>`);
}
async function quickQualityTest(){
  const tokens=selectedTokens();
  const token=tokens.length===1?tokens[0]:null;
  if(!token||!canCommand(token))return fail('Выдели один свой отряд для проверки d100.');
  if(game.user.isGM)return qualityTestForActor(token.actor);
  return requestGM('quality',{actorId:token.actor.id});
}

/** All scene-local battle setup data live on the scene, not in actor type-specific Rogue Trader fields. */
async function configureSides() {
  if (!checkGM() || !S()) return;
  if (isSceneActive()) return fail('Заверши бой перед сменой армий.');
  const old=getSetup();
  const a=old?.sides?.a || {name:'Армия орков',faction:'orks',commanderSkill:35};
  const b=old?.sides?.b || {name:'Армия Хаоса',faction:'chaos',commanderSkill:35};
  const users={none:'Ведущий (по умолчанию)',...Object.fromEntries([...game.users].filter(u=>!u.isGM).map(u=>[u.id,u.name]))};
  const d=await DialogV2.input({window:{title:'Битва — две стороны'},content:`<div class="gw-unit-form">
    <label>Фракция стороны А<select name="factionA">${chooseOptions(FACTIONS,a.faction)}</select></label>

    <label>Навык командующего А (d100)<input name="skillA" type="number" min="0" max="100" value="${a.commanderSkill}"></label>
    <label>Управляет стороной А<select name="userA">${chooseOptions(users,a.userId||'none')}</select></label>
    <label>Фракция стороны Б<select name="factionB">${chooseOptions(FACTIONS,b.faction)}</select></label>

    <label>Навык командующего Б (d100)<input name="skillB" type="number" min="0" max="100" value="${b.commanderSkill}"></label>
    <label>Управляет стороной Б<select name="userB">${chooseOptions(users,b.userId||'none')}</select></label>
    <label class="gw-span2">Кто атакует?<select name="attacker">${chooseOptions({a:'Сторона А (+10)',b:'Сторона Б (+10)'},old?.attacker || 'a')}</select></label>
    <div class="gw-span2 gw-dialog-info">«Навык командующего» — вручную вводимый итоговый порог с учётом личных навыков героя. Автоматическая интеграция с листом персонажа появится позже. Смена фракций сбросит список выбранных отрядов.</div>
  </div>`,ok:{label:'Сохранить стороны'}});
  if(!d) return;
  const f = k=>d?.get?.(k)??d?.[k];
  const factionA=f('factionA'),factionB=f('factionB');
  if(factionA===factionB) return fail('Обе армии должны принадлежать разным фракциям.');
  const userA=f('userA')==='none'?null:String(f('userA'));const userB=f('userB')==='none'?null:String(f('userB'));
  if(userA && userA===userB)return fail('Один игрок не может управлять обеими сторонами.');
  const sides={a:{faction:factionA,name:old?.sides?.a?.faction===factionA?a.name:FACTIONS[factionA],commanderSkill:safeNumber(f('skillA')),userId:userA},
    b:{faction:factionB,name:old?.sides?.b?.faction===factionB?b.name:FACTIONS[factionB],commanderSkill:safeNumber(f('skillB')),userId:userB}};
  const priorIds=[...(battleRoster().a||[]),...(battleRoster().b||[])];
  let roster=battleRoster();
  if((old?.sides?.a?.faction!==factionA || old?.sides?.b?.faction!==factionB) && (roster.a.length||roster.b.length))
    return fail('Сначала очисти состав армий кнопкой «Очистить армии и карту» перед сменой фракций.');
  await S().setFlag(MOD,'battleRoster',roster);
  await S().setFlag(MOD,'battleSetup',{sides,attacker:f('attacker')==='b'?'b':'a',activeSide:null,initiative:null,ready:{a:false,b:false},mode:'skirmish'});
  for(const actorId of new Set([...(battleRoster().a||[]),...(battleRoster().b||[]),...priorIds])){
    const actor=game.actors.get(actorId);if(!actor)continue;
    const side=assignedSide(actor),ownerId=side ? getSetup()?.sides?.[side]?.userId : null;
    const ownership={...actor.ownership,default:0};
    for(const user of game.users){if(!user.isGM)ownership[user.id]=user.id===ownerId?3:0;}
    await actor.update({ownership});
  }
  refresh();
}
/** Removing an enlisted squad destroys the Actor record, as requested (no reserve). */
async function deleteSquad(actor,side){
  if(!checkGM()||!actor||!isTactical(actor)||!['a','b'].includes(side))return false;
  if(isSceneActive() || isSideReady(side) || !battleRoster()[side]?.includes(actor.id))return false;
  // Delete associated tactical tokens before the underlying Actor. Never touch heroes or scenery.
  for(const scene of game.scenes||[]){
    const ids=[...(scene.tokens||[])].filter(t=>t.actorId===actor.id).map(t=>t.id);
    if(ids.length)await scene.deleteEmbeddedDocuments('Token',ids);
  }
  const old=battleRoster();
  await S().setFlag(MOD,'battleRoster',{a:(old.a||[]).filter(id=>id!==actor.id),b:(old.b||[]).filter(id=>id!==actor.id)});
  await actor.delete();refresh();return true;
}
async function clearBattlePool(){
  if(!checkGM()||!S())return;
  const ids=[...new Set([...(battleRoster().a||[]),...(battleRoster().b||[])])];
  const tacticalOnMap=[...S().tokens].filter(t=>isTactical(t.actor)).map(t=>t.actorId);
  const ownedIds=[...new Set([...ids,...tacticalOnMap])].filter(id=>isTactical(game.actors.get(id)));
  const yes=await DialogV2.confirm({window:{title:'Очистить армии и поле'},
    content:`<p>Удалить <b>${ownedIds.length}</b> боевых отрядов текущей битвы <b>навсегда</b> и их токены?</p><p>Служебные зоны Tactical также будут очищены. Обычные герои, корабли и другие токены останутся нетронутыми.</p>`,yes:{label:'Продолжить'},no:{label:'Отмена'}});
  if(!yes)return;
  const data=await DialogV2.input({window:{title:'Подтверждение удаления'},content:'<p>Второе подтверждение. Введи слово <b>УДАЛИТЬ</b>. Это действие нельзя отменить.</p><input name="word" autocomplete="off">',ok:{label:'Очистить навсегда'}});
  if(!data || String((data.get?.('word')??data.word)||'').trim().toUpperCase()!=='УДАЛИТЬ')return fail('Очистка отменена: не введено слово подтверждения.');
  const actorSet=new Set(ownedIds);
  for(const scene of game.scenes||[]){
    const tokenIds=[...scene.tokens].filter(t=>actorSet.has(t.actorId)).map(t=>t.id);
    if(tokenIds.length)await scene.deleteEmbeddedDocuments('Token',tokenIds);
  }
  const regionIds=[...S().regions].filter(r=>r.getFlag?.(MOD,'zone')).map(r=>r.id);
  if(regionIds.length)await S().deleteEmbeddedDocuments('Region',regionIds);
  for(const id of ownedIds){const actor=game.actors.get(id);if(actor)await actor.delete();}
  await S().setFlag(MOD,'battleRoster',{a:[],b:[]});
  await S().setFlag(MOD,'battleActive',false);await S().setFlag(MOD,'round',1);
  await S().setFlag(MOD,'battleEvents',[]);
  const setup=getSetup();if(setup)await S().setFlag(MOD,'battleSetup',{...setup,initiative:null,activeSide:null,ready:{a:false,b:false}});
  notice(`Очищены армии и поле: ${ownedIds.length} боевых отрядов, ${regionIds.length} зон.`);refresh();
}
/** Convert only current battle squads to Foundry's native v14 circular token rings.
 * GM action is intentionally manual, not a ready/update migration, to avoid re-render storms.
 * Does not update heroes, non-Tactical actors, or tokens on other scenes.
 */
async function applyRoundSquadTokens(){
  if(!checkGM()||!S())return;
  const roster=battleRoster();
  const actorIds=new Set([...(roster.a||[]),...(roster.b||[])]);
  for(const doc of S().tokens||[]) if(isTactical(doc.actor))actorIds.add(doc.actorId);
  const actors=[...actorIds].map(id=>game.actors?.get(id)).filter(isTactical);
  const actorUpdates=[];
  for(const actor of actors){
    const wanted=ringForFaction(getUnit(actor)?.faction,tokenPortrait(actor.img));
    const current=actor.prototypeToken?.ring;
    const square=tokenPortrait(actor.img);
    if(Number(current?.enabled)===1 && current?.colors?.ring===wanted.colors.ring && current?.subject?.texture===wanted.subject.texture && actor.prototypeToken?.texture?.src===square)continue;
    actorUpdates.push({_id:actor.id,'prototypeToken.ring':wanted,'prototypeToken.texture.src':square,'prototypeToken.texture.fit':'contain','prototypeToken.texture.scaleX':1,'prototypeToken.texture.scaleY':1});
  }
  const tokenUpdates=[];
  for(const doc of S().tokens||[]){
    const actor=game.actors?.get(doc.actorId);
    if(!isTactical(actor))continue;
    const square=tokenPortrait(doc.texture?.src||actor.img);
    const wanted=ringForFaction(getUnit(actor)?.faction,square);
    const current=doc.ring;
    if(Number(current?.enabled)===1 && current?.colors?.ring===wanted.colors.ring && current?.subject?.texture===wanted.subject.texture && doc.texture?.src===square)continue;
    tokenUpdates.push({_id:doc.id,ring:wanted,'texture.src':square,'texture.fit':'contain','texture.scaleX':1,'texture.scaleY':1});
  }
  if(actorUpdates.length)await Actor.updateDocuments(actorUpdates);
  if(tokenUpdates.length)await S().updateEmbeddedDocuments('Token',tokenUpdates);
  notice(`Круглые рамки включены: ${actorUpdates.length} записей отрядов, ${tokenUpdates.length} токенов на текущей карте.`);
  refresh();
}
async function healAllSquads(){
  if(!checkGM()||!S())return;
  const ids=[...new Set([...(battleRoster().a||[]),...(battleRoster().b||[])])];
  const units=ids.map(id=>game.actors.get(id)).filter(isTactical);
  const damaged=units.filter(a=>getUnit(a).hp<getUnit(a).maxHp);
  if(!damaged.length)return notice('У всех подразделений текущей битвы полное HP.');
  const yes=await DialogV2.confirm({window:{title:'Восстановить HP — предупреждение 1/2'},
    content:`<p>Ты собираешься <b>полностью восстановить HP у ${damaged.length} отрядов</b> текущей битвы, в том числе уничтоженных.</p><p>Это изменит сохранённое состояние. Продолжить?</p>`,yes:{label:'Продолжить'},no:{label:'Отмена'}});
  if(!yes)return;
  const second=await DialogV2.confirm({window:{title:'Восстановить HP — предупреждение 2/2'},
    content:'<p><strong>Последнее предупреждение.</strong> Все потери HP указанных отрядов будут сброшены. Моральные штрафы и очки действий не изменятся. Подтверждаешь?</p>',yes:{label:'Да, восстановить всё HP'},no:{label:'Отмена'}});
  if(!second)return;
  for(const a of damaged){const u=getUnit(a);await a.setFlag(MOD,'unit',{...u,hp:u.maxHp,status:u.status==='destroyed'?'active':u.status});}
  await recordBattleEvent('hp','Восстановление всех HP',`Ведущий восстановил HP ${damaged.length} отрядов.`);
  notice(`Полное HP восстановлено у ${damaged.length} подразделений. Уничтоженные токены необходимо разместить заново.`);refresh();
}
/** Сторона засады (своё правило): план с карты или клетки «засада» кистью, на которых стоят её отряды. Засада ходит первой. */
function ambushSide(){
  const plan=S()?.getFlag?.(MOD,'deployPlan');if(plan?.mode==='ambush'&&['a','b'].includes(plan.ambusher))return plan.ambusher;
  if(!hexGrid())return null;
  const sides=['a','b'].filter(side=>{const cells=deployCellsOf(side).filter(c=>c.amb);if(!cells.length)return false;
    return [...(S()?.tokens||[])].some(d=>assignedSide(d.actor)===side&&(()=>{const c=hexAt(pixelCentre(d));return cells.some(x=>x.q===c.q&&x.r===c.r);})());});
  return sides.length===1?sides[0]:null;
}
async function rollInitiative() {
  if(!checkGM() || !S()) return;
  const setup=getSetup();
  if(!setup?.sides?.a || !setup?.sides?.b) return fail('Сначала настрой обе армии.');
  if(isSceneActive()) return fail('Бой уже начат.');
  const roster=battleRoster();
  if(!roster.a?.length || !roster.b?.length) return fail('Перед началом добавь хотя бы по одному отряду в каждый ростер.');
  {const amb=ambushSide();if(amb){
    await S().setFlag(MOD,'battleSetup',{...setup,initiative:{winner:amb,ambush:true},activeSide:amb});
    await recordBattleEvent('initiative','Инициатива армий',`Засада: первой ходит ${sideName(amb)} (без броска).`);
    notice(`Засада: первой действует ${sideName(amb)}. Можно начинать бой.`);refresh();return;}}
  const ra=await (new Roll('1d100')).evaluate();
  const rb=await (new Roll('1d100')).evaluate();
  const a=initiativeResult(ra.total,Number(setup.sides.a.commanderSkill)+(Number(setup.sides.a.initiativeBonus)||0),setup.attacker==='a');
  const b=initiativeResult(rb.total,Number(setup.sides.b.commanderSkill)+(Number(setup.sides.b.initiativeBonus)||0),setup.attacker==='b');
  const winner=a.degrees===b.degrees ? null : a.degrees>b.degrees?'a':'b';
  await S().setFlag(MOD,'battleSetup',{...setup,initiative:{a,b,winner},activeSide:winner});
  await recordBattleEvent('initiative','Инициатива армий', `${sideName('a')}: ${a.degrees} степени; ${sideName('b')}: ${b.degrees} степени. ${winner?`Первой: ${sideName(winner)}`:'Ничья'}.`,
    `<p>${html(sideName('a'))}: d100 <b>${a.roll}</b> против ${a.threshold} → <b>${a.degrees}</b> степ. успеха.</p>
    <p>${html(sideName('b'))}: d100 <b>${b.roll}</b> против ${b.threshold} → <b>${b.degrees}</b> степ. успеха.</p>
    <p><b>${winner?`Первой ходит ${html(sideName(winner))}`:'Ничья — ведущий повторяет бросок'}</b></p>`);
  if(!winner){notice('Ничья по степеням успеха: повтори бросок инициативы.');refresh();return;}
  notice(`Инициатива определена: первой действует ${sideName(winner)}. Теперь можно начать бой.`);
  refresh();
}
async function beginBattle(){
  if(!checkGM() || !S()) return;
  if(isSceneActive()) return fail('Бой уже идёт.');
  const setup=getSetup();
  if(!setup?.initiative?.winner) return fail('Сначала брось инициативу и определи первую сторону.');
  if(['a','b'].some(side=>isHumanAssigned(side)&&!isSideReady(side)))return fail('Сначала дождись готовности игроков обеих назначенных сторон.');
  const roster=battleRoster();
  if(!roster.a?.length || !roster.b?.length) return fail('Обе армии должны иметь подразделения.');
  if(!S().tokens.some(t=>roster.a.includes(t.actorId)) || !S().tokens.some(t=>roster.b.includes(t.actorId)))
    return fail('Размести на поле хотя бы по одному отряду обеих сторон перед началом боя.');
  // Temporary Ork HP replenishes once per new battle, never during a round.
  for(const id of new Set([...(roster.a||[]),...(roster.b||[])])){
    const actor=game.actors?.get?.(id),unit=getUnit(actor);
    if(unit?.faction==='orks'&&unit.hp>0){
      const full=orkBonus(unit).wardMax;
      if((Number(unit.orkWardHp)||0)!==full)await actor.setFlag(MOD,'unit',{...unit,orkWardHp:full});
    }
  }
  await S().setFlag(MOD,'round',1);
  await S().setFlag(MOD,'battleEvents',[]);
  // Засада (своё правило): сторона засады ходит первой (инициатива без броска); невидимости в начале боя нет.
  const ambushers=ambushSide();
  await S().setFlag(MOD,'battleSetup',{...setup,activeSide:setup.initiative.winner,
    battleId:foundry.utils?.randomID?.() || String(Date.now()),sideActivations:{a:0,b:0}});
  await S().setFlag(MOD,'battleActive',true);
  await S().setFlag(MOD,'tempZones',[]);
  // Расходники «раз за бой» и эффекты прошлого боя сбрасываются.
  for(const doc of S().tokens.filter(t=>isTactical(t.actor))){const u=getUnit(doc.actor);
    if(u&&(u.used||u.fx||u.gasState)){const {used,fx,gasState,...rest}=u;await doc.actor.setFlag(MOD,'unit',{...rest});}}
  await recordBattleEvent('battle','Начало сражения',`Раунд 1. Первой ходит ${sideName(setup.initiative.winner)}.`);
  if(ambushers)await recordBattleEvent('stealth','Засада',`${sideName(ambushers)} атакует из засады и ходит первой.`);
  await applyOmenStart(roster);
  notice(`Бой начат. Первой действует ${sideName(setup.initiative.winner)}.`);
  refresh();
}
/** Знамения в начале боя: пропуск первого хода, сдвиг на 1 гекс, напоминание об атаке ближайшего. */
async function applyOmenStart(roster){
  const skip=[],moved=[],nearest=[],ids=new Set([...(roster.a||[]),...(roster.b||[])]);
  for(const doc of S().tokens.filter(t=>ids.has(t.actorId))){const u=getUnit(doc.actor);if(!u?.omen||u.status!=='active')continue;
    if(u.omen.skip){await doc.setFlag(MOD,'turn',{round:1,ap:0,moves:2,attacked:true});skip.push(doc.name);}
    if(u.omen.nearest)nearest.push(doc.name);
    if(u.omen.shift&&hexGrid()){const from=hexAt(pixelCentre(doc)),d=HEX_DIRECTIONS[Math.floor(Math.random()*6)],to={q:from.q+d.q,r:from.r+d.r,s:from.s+d.s};
      const p=hexPosition(to),rect=sceneDims()?.sceneRect,c=pixelCentre({...p,width:1,height:1});
      const busy=S().tokens.some(t=>t.id!==doc.id&&hexAt(pixelCentre(t)).q===to.q&&hexAt(pixelCentre(t)).r===to.r);
      const inside=!rect||(c.x>=rect.x&&c.y>=rect.y&&c.x<=rect.x+rect.width&&c.y<=rect.y+rect.height);
      if(!busy&&inside&&!zoneAtPoint(c,'blocksMovement')){await doc.update({x:p.x,y:p.y},{animate:false});moved.push(doc.name);}else moved.push(`${doc.name} (некуда — стоит)`);}}
  if(skip.length)await recordBattleEvent('omen','Знамение: оцепенение',`Пропускают первый ход: ${skip.join(', ')}.`);
  if(moved.length)await recordBattleEvent('omen','Знамение: блуждание',`Сдвинуты на 1 гекс: ${moved.join(', ')}.`);
  if(nearest.length)await recordBattleEvent('omen','Знамение: слепая ярость',`При первой активации атакуют ближайший отряд, даже союзный: ${nearest.join(', ')}. Ведущий следит за выполнением.`);
}
async function nextSideTurn(){
  if(!checkGM() || !isSceneActive()) return;
  const setup=getSetup();
  if(!setup?.activeSide) return fail('Сначала определи инициативу.');
  const next=setup.activeSide==='a'?'b':'a';
  const first=setup.initiative?.winner;
  // The round increases only after both sides have completed a turn.
  if(next===first){await S().setFlag(MOD,'round',getRound()+1);await weatherRoundEffects();await expireTempZones();}
  // Reaction refresh is tied to the owning side's activation, never to getRound().
  const sideActivations={a:Number(setup.sideActivations?.a||0),b:Number(setup.sideActivations?.b||0)};
  sideActivations[next] += 1;
  await S().setFlag(MOD,'battleSetup',{...setup,activeSide:next,sideActivations});
  await recordBattleEvent('turn','Смена стороны',`Раунд ${getRound()}: ходит ${sideName(next)}.`);
  await sideStartEffects(next);
  notice(`Ход передан: ${sideName(next)}. Раунд ${getRound()}.`);
  refresh();
}
const ZONE_TYPES={forest:'Лес',swamp:'Болото',rough:'Пересечённая местность',smoke:'Дым',mountain:'Гора',building:'Здание',titan:'Огромный титан',custom:'Другое',wreckInfantry:'Остатки пехоты',wreckVehicle:'Обломки техники'};
function zoneFields(z={}) {
  return `<div class="gw-unit-form"><label class="gw-span2">Название<input name="name" value="${html(z.name||'Лес')}" maxlength="80"></label>
  <label>Тип местности<select name="kind">${chooseOptions(ZONE_TYPES,z.kind||'forest')}</select></label>
  <label>Прочность укрытия<select name="coverStrength">${chooseOptions({none:'Без бонуса',light:'Лёгкое +1',medium:'Среднее +2',heavy:'Серьёзное +3'},z.coverStrength||('coverBonus' in z?(['none','light','medium','heavy'][Math.min(3,Number(z.coverBonus)||0)]):'none'))}</select></label>
  <label>Сектор защиты<select name="coverArc">${chooseOptions({one:'Одно направление',two:'Два направления',three:'Три направления',all:'Все стороны'},z.coverArc||'all')}</select></label>
  <label>Направление защиты (0–5)<input name="coverFacing" type="number" min="0" max="5" value="${Number(z.coverFacing)||0}"></label>
  <label class="gw-span2"><input name="blocksSight" type="checkbox" ${z.blocksSight?'checked':''}> Перекрывает линию огня (горы, здания, огромные титаны)</label>
  <label class="gw-span2"><input name="blocksMovement" type="checkbox" ${z.blocksMovement?'checked':''}> Непроходимая зона</label>
  <label class="gw-span2"><input name="fortWall" type="checkbox" ${z.fortWall?'checked':''}> Стена укрепления (для гарнизона прочность меняют отношения с Военными, всегда вниз)</label>
  <label>Штраф движения (гексы)<input name="movePenalty" type="number" min="0" max="50" value="${Number(z.movePenalty)||0}"></label>
  <label>Ширина зоны (гексы)<input name="zoneWidth" type="number" min="1" max="40" value="${Number(z.zoneWidth)||3}"></label>
  <label>Высота зоны (гексы)<input name="zoneHeight" type="number" min="1" max="40" value="${Number(z.zoneHeight)||3}"></label>
  <label class="gw-span2">Будущая особенность (пока только метка)<input name="futureTrait" value="${html(z.futureTrait||'')}" placeholder="Например, Полное укрытие"></label>
  <p class="gw-span2 gw-dialog-info">Лёгкое +1, среднее +2, серьёзное +3. Сектор защиты считается по шести сторонам гекса. Полное укрытие отмечено как защита от натиска; сама механика натиска пока не создана.</p></div>`;
}
function parseZone(d){
  const f=k=>d?.get?.(k)??d?.[k],kind=f('kind')||'custom';
  const coverStrength=COVER_STRENGTHS[f('coverStrength')]===undefined?'none':f('coverStrength');
  return {name:String(f('name')||'Зона').slice(0,80),kind,
    coverStrength,coverBonus:COVER_STRENGTHS[coverStrength],
    coverArc:COVER_ARCS[f('coverArc')]?f('coverArc'):'all',coverFacing:safeNumber(f('coverFacing'),0,5),
    blocksSight:Boolean(f('blocksSight'))||['mountain','building','titan'].includes(kind),
    blocksMovement:Boolean(f('blocksMovement')),movePenalty:safeNumber(f('movePenalty'),0,50),fortWall:Boolean(f('fortWall')),
    futureTrait:String(f('futureTrait')||'').slice(0,100)};
}
async function addTerrainZone(){
  if(!checkGM()||!S())return;
  if(isSceneActive())return fail('Зоны настраиваются до начала боя.');
  const d=await DialogV2.input({window:{title:'Создать видимую зону местности'},content:zoneFields(),ok:{label:'Создать зону в центре карты'}});
  if(!d)return;
  const z=parseZone(d),read=k=>d?.get?.(k)??d?.[k];
  const w=clamp(Math.floor(Number(read('zoneWidth'))||3),1,40)*gridSize();
  const h=clamp(Math.floor(Number(read('zoneHeight'))||3),1,40)*gridSize();
  const area=canvas?.dimensions?.sceneRect||canvas?.dimensions?.rect||{x:0,y:0,width:2000,height:2000};
  const x=Math.max(area.x,area.x+(area.width-w)/2),y=Math.max(area.y,area.y+(area.height-h)/2);
  const colors={forest:'#347d4d',swamp:'#786b2c',rough:'#887d66',smoke:'#737d89',mountain:'#65656a',building:'#79716a',titan:'#6f5050',wreckInfantry:'#76615c',wreckVehicle:'#7d7370',custom:'#788daa'};
  try{
    const created=await S().createEmbeddedDocuments('Region',[{name:z.name,
      shapes:[{type:'rectangle',x,y,width:w,height:h}],color:colors[z.kind]||colors.custom,
      visibility:CONST.REGION_VISIBILITY?.ALWAYS??3,highlightMode:'coverage',hidden:false,displayMeasurements:false,
      restriction:{enabled:false},
      flags:{[MOD]:{zone:{...z}}}}]);
    if(created?.length)notice(`Зона «${z.name}» создана в центре карты. Для перемещения и изменения формы используй стандартный инструмент «Регионы» Foundry.`);
    refresh();
  }catch(error){console.error('GW Tactical terrain creation',error);fail('Не удалось создать зону. Проверь F12 → Console.');}
}
async function editTerrainZone(regionId) {
  if(!checkGM()||!S()) return;
  const region=S().regions.get?.(regionId) || [...S().regions].find(r=>r.id===regionId);
  if(!region) return fail('Зона не найдена.');
  const d=await DialogV2.input({window:{title:`Зона: ${region.name}`},content:zoneFields({name:region.name,...region.getFlag(MOD,'zone')}),ok:{label:'Сохранить зону'}});
  if(!d) return;
  const z=parseZone(d);
  await region.update({name:z.name,[`flags.${MOD}.zone`]:{...z}});
  refresh();
}
async function leaveBattlefieldWreck(token,oldUnit){
  const size=gridSize();
  const infantry=['infantry','lightInfantry','heavyInfantry'].includes(oldUnit.kind);
  const kind=infantry?'wreckInfantry':'wreckVehicle';
  // No invented armor or movement numbers: GM configures the terrain values in the Regions list.
  const name=`${infantry?'Погибшая пехота':'Обломки техники'}: ${tokenLabel(token)}`;
  try{
    const created=await S().createEmbeddedDocuments('Region',[{
      name, shapes:[{type:'rectangle',x:token.document.x,y:token.document.y,
        width:token.document.width*size,height:token.document.height*size}],
      color:infantry?'#736a52':'#806756',restriction:{enabled:false},
      flags:{[MOD]:{zone:{kind,coverBonus:0,movePenalty:0,futureTrait:infantry?'Пересечённая местность':'Частичное укрытие'}}}
    }]);
    if(created?.length) await token.document.delete();
  }catch(error){console.error('GW Tactical: wreck region error',error);fail('HP цели равно нулю, но не удалось создать зону останков. Проверь F12; токен оставлен для ведущего.');}
}

class TacticalPanel extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS={
    id:'gw-tactical-panel', classes:['gw-tactical-panel'],
    window:{title:'Galactic Warfare — Битва',resizable:true},
    position:{width:Math.min(1380,Math.max(700,(typeof window!=='undefined'?window.innerWidth:1450)-70)),height:Math.min(830,Math.max(470,(typeof window!=='undefined'?window.innerHeight:940)-95))},
    actions:{
      create: async function(){const side=game.user.isGM?'a':userSide();await (game.user.isGM?unitEditor(null,{side}):playerCreateUnit(side));},
      korTalents:function(){return openTalents(this.currentActor());},
      createSide: async function(event,button){
        const side=button?.dataset?.side;
        if(!['a','b'].includes(side)||!canPrepareSide(side))return fail('Эта сторона не может создавать отряды.');
        if(!getSetup()?.sides?.[side] && game.user.isGM) {
          // The GM may command either army, but faction must be set before creating squads.
          await configureSides();
        }
        if(!getSetup()?.sides?.[side])return fail('Сначала назначь фракцию этой армии.');
        await (game.user.isGM?unitEditor(null,{side}):playerCreateUnit(side));
      },
      renameSide: async function(event,button){await renameArmy(button?.dataset?.side);},
      configure: async function(){await configureSides();},
      selectTool: async function(){if(!(await restoreTokenSelection()))fail('Выбор токенов недоступен. Переключи инструмент вручную в Foundry.');},
      dismiss: async function(event,button){
        const actor=game.actors.get(button.dataset.actorId);
        if(!actor || !isTactical(actor))return;
        const confirm=await DialogV2.confirm({window:{title:'Удалить подразделение'},content:`<p>Удалить <b>${html(actor.name)}</b> навсегда из Tactical? Все токены этого отряда также исчезнут.</p>`,yes:{label:'Удалить навсегда'},no:{label:'Отмена'}});
        if(!confirm)return;
        if(game.user.isGM)return deleteSquad(actor,button.dataset.side);
        requestGM('deleteUnit',{actorId:actor.id});
      },
      zoneCreate: async function(){await addTerrainZone();},
      fieldOpen: async function(){await openFieldEditor();},
      autoDeploy: async function(event,button){const side=button?.dataset?.side||null;if(game.user.isGM)return autoDeploy(side);requestGM('autoDeploy',{});},
      clearPool: async function(){await clearBattlePool();},
      healAll: async function(){await healAllSquads();},
      snapshotSave: async function(){await saveBattleCheckpoint();},
      snapshotRestore: async function(){await restoreBattleCheckpoint();},
      roundTokens: async function(){await applyRoundSquadTokens();},
      testShotFx: async function(){testShotFx();},
      zoneEdit: async function(event,button){await editTerrainZone(button.dataset.regionId);},
      rollInitiative: async function(){await rollInitiative();},
      nextSide: async function(){await requestOrPass();},
      toggleReady: async function(event,button){const side=button?.dataset?.side || userSide();if(game.user.isGM)return toggleReadyGM(side);return toggleReadyForUser();},
      deploy: async function(event,button){const actor=game.actors.get(button?.dataset?.actorId) || this.currentActor();if(game.user.isGM)return deployUnit(actor);requestGM('deploy',{actorId:actor?.id});},
      edit: async function(){const a=this.currentActor();if(a) await unitEditor(a);},
      setHp: async function(){await this.setHitpoints();},
      setMorale: async function(){await this.setMoralePenalty();},
      chaosBless: async function(){const actor=this.currentActor();if(actor)await chooseChaosBlessing(actor);},
      orkUpgrade: async function(){const actor=this.currentActor();if(actor)await chooseOrkUpgrade(actor);},
      attack: async function(){await performAttack(false);},
      focused: async function(){await performAttack(true);},
      merge: async function(){if(game.user.isGM)return mergeOrks(selectedTokens());const tokens=selectedTokens();if(tokens.length!==2)return fail('Для объединения выдели два своих орочьих отряда.');requestGM('merge',{tokenIds:tokens.map(t=>t.id)});},
      quality: async function(){await this.qualityTest();},
      start: async function(){await beginBattle();},
      nextRound: async function(){await nextSideTurn();},
      finish: async function(){await finishBattle();},
      select: async function(event,button){this.selectedActorId=button.dataset.actorId;await this.render({force:true});},
      chooseOnMap: async function(event,button){
        const token=canvas?.tokens?.placeables?.find(t=>t.actor?.id===button.dataset.actorId);
        if(!token) return fail('Этот отряд ещё не размещён на карте.');
        if(!token.isOwner || !canCommand(token)) return fail('Нет прав на выбор этого отряда.');
        await selectTacticalToken(token);
        this.selectedActorId=null;
        refresh();
      },
      openUnit: async function(event,button){
        const actor=game.actors.get(button.dataset.actorId);
        if(!actor || !isTactical(actor) || (!game.user.isGM && assignedSide(actor)!==userSide())) return fail('Подразделение недоступно.');
        // A roster click only selects a squad. Editing is explicit via the bottom button.
        this.selectedActorId=actor.id;
        const token=canvas?.tokens?.placeables?.find(t=>t.actor?.id===actor.id);
        if(token?.isOwner && canCommand(token))await selectTacticalToken(token);
        await this.render({force:true});
      },
      help: async function(){
        return DialogV2.prompt({window:{title:'Galactic Warfare — Tactical: управление'},content:'<div style="padding:6px"><p>1. «Армии» — ведущий выбирает фракции, игроков и навыки командующих. Названия меняются кнопкой карандаша возле каждой армии.</p><p>2. Кнопка «Создать отряд» расположена рядом с названием своей армии. Фракция и разрешённые подразделения выбираются автоматически.</p><p>3. Нажми на карточку подразделения, чтобы выбрать его. Изменение выполняется отдельной кнопкой снизу. «Авторасстановка» размещает подразделения на свободных клетках.</p><p>4. «Инициатива» — бросок за обе стороны. Затем «Начать бой».</p><p>5. Выдели свой токен ЛКМ, пометь вражескую цель клавишей T, нажми <b>1</b> или «⚔ Атаковать». Атака требует подтверждения ведущего.</p><p>5а. На карте над токенами видны оставшиеся ОД, а в небольшом списке вне панели — отряды обеих армий.</p><p>6. «Следующий ход» передаёт ход другой стороне. «Закончить бой» восстанавливает временные улучшения выживших орков.</p><p>Центр панели прозрачен и показывает карту сцены Foundry. Если область неудобна, перемести или измени размер окна.</p></div>',ok:{label:'Понятно'}});
      }
    }
  };
  static PARTS={main:{template:`systems/koronus/battle/templates/panel.hbs`}};
  selectedActorId=null;
  currentActor(){const a=game.actors?.get?.(this.selectedActorId)||selectedTokens()[0]?.actor||null;return !a||game.user.isGM||assignedSide(a)===userSide()?a:null;}
  async _prepareContext(options){
    const base=await super._prepareContext(options);
    return inSceneSync(canvas?.scene,()=>this._viewedContext(base,options));
  }
  _viewedContext(base,options){
    const chaos=chaosState(),ork=orkState();
    const scene=Boolean(S()), actor=this.currentActor(), unit=getUnit(actor);
    const round=getRound();
    const actorToken=canvas?.tokens?.placeables?.find(t=>t.actor?.id===actor?.id);
    const state=actorToken?getTokenState(actorToken):{ap:apMax(unit),moves:0,attacked:false};
    const units=game.actors.contents.filter(a=>isTactical(a)&&getUnit(a).status==='active'&&a.testUserPermission(game.user,'OBSERVER')).map(a=>({id:a.id,name:a.name,hp:getUnit(a).hp,maxHp:getUnit(a).maxHp,faction:FACTIONS[getUnit(a).faction]}));
    const setup=getSetup(),roster=battleRoster();
    const sides=['a','b'].map(side=>{
      const config=setup?.sides?.[side];
      const enlisted=(roster[side]||[]).map(id=>game.actors.get(id)).filter(a=>a && isTactical(a) && ['active','routed'].includes(getUnit(a).status) && a.testUserPermission(game.user,'OBSERVER'));
      return {id:side,configured:Boolean(config),chaosSide:config?.faction==='chaos' && !!chaos && (game.user.isGM||userSide()===side),chaosTaint:chaos?.taint||0,chaosTier:chaos?.tier||0,canManage:canManageSide(side),canPrepare:canPrepareSide(side),ready:isSideReady(side),playerName:config?.userId?game.users.get(config.userId)?.name:'Ведущий',name:config?.name||'',faction:FACTIONS[config?.faction]||'',factionImg:factionIcon(config?.faction),skill:config?.commanderSkill||0,
        attacker:setup?.attacker===side,active:setup?.activeSide===side,init:setup?.initiative?.[side],
        canRename:canManageSide(side) && Boolean(config),canCreateSide:canPrepareSide(side) && (game.user.isGM || Boolean(config)),
        roster:enlisted.map(a=>{
          const t=canvas?.tokens?.placeables?.find(t=>t.actor?.id===a.id);
          const status=t?squadStatus(t):{ap:apMax(getUnit(a)),maxAp:apMax(getUnit(a)),code:'reserve',label:'Не размещён',attacked:false,moves:0};
          return {id:a.id,name:a.name,img:displayIcon(a),selected:a.id===actor?.id,hp:getUnit(a).hp,maxHp:getUnit(a).maxHp,
            moraleCurrent:moraleText(moraleView(getUnit(a)).current),
            reaction:t?hasReaction(t):false,routed:getUnit(a).status==='routed',
            deployed:Boolean(t),tokenId:t?.id||'',...status};
        }),
        reserve:[]};
    });
    const regions=[...(S()?.regions||[])].filter(r=>r.getFlag?.(MOD,'zone')).map(r=>({id:r.id,name:r.name,...r.getFlag(MOD,'zone')}));
    const selected=selectedTokens()[0];
    const target=selectedTarget()[0];
    const activeZones=selected?zoneEffects(selected.document):[];
    const bonuses=zoneTotals(activeZones);
    return {...base,features:actor?Object.values(assigned(actor)):[],canEditTalents:actor?.isOwner,scene,isOrkUnit:unit?.faction==='orks',orkUpgradeAvailable:game.user.isGM&&unit?.faction==='orks'&&Boolean(ork),orkLevel:ork?.level||0,orkSlots:ork?.slots||0,orkUsedSlots:unit?.faction==='orks'?usedOrkSlots(unit):0,isChaosUnit:unit?.faction==='chaos',selectedBlessing:blessingName(unit),extraHp:actualWard(unit),blessingAvailable:unit?.faction==='chaos'&&Boolean(chaos)&& (game.user.isGM||assignedSide(actor)===userSide()),omenLabel:unit?.omen?.label||'',omenText:unit?.omen?OMEN.omenSummary(unit).join(', '):'',visibleArmor:actualArmor(unit),visibleMove:actualMovement(unit),visibleRange:actualRange(unit),visiblePenetration:actualPenetration(unit),visibleDamage:unit?(Number(unit.power)||0)+actualDamageBonus(unit)+blessingEffect(unit).damage:0,battleActive:isSceneActive(),round,gm:game.user.isGM,playerSide:userSide(),canCreate:game.user.isGM||canPrepareSide(userSide()),canPass:game.user.isGM||Boolean(userSide()&&userSide()===currentSide()),
      setupReady:Boolean(setup),sides,activeSideName:sideName(setup?.activeSide),
      initiativeTied:Boolean(setup?.initiative&&!setup?.initiative.winner),
      initiativeReady:Boolean(setup?.initiative?.winner),initiativeWinnerName:sideName(setup?.initiative?.winner),
      canStart:Boolean(setup?.initiative?.winner) && !isSceneActive(),unitTypeLabel:UNIT_TYPES[unit?.kind]||'Подразделение',
      selectedImg:displayIcon(actor),
      activeZones,bonuses,regions,regionsCount:regions.length,
      controlledName:selected?tokenLabel(selected):'',targetName:target?tokenLabel(target):'',controlledCount:selectedTokens().length,
      battleEvents:[...battleEvents()].reverse().slice(0,12),
      units,unitCount:units.length,unit,unitMerged:unit?.status!=='active',actorName:actor?.name,factionLabel:FACTIONS[unit?.faction],
      hpPercent:unit?Math.round(100*unit.hp/unit.maxHp):0,lossPercent:unit?Math.round(100*(1-unit.hp/unit.maxHp)):0,
      damagePenalty:unit&&['infantry','lightInfantry','heavyInfantry'].includes(unit.kind)?lossTier(unit.hp,unit.maxHp)*25:0,ap:state.ap,maxAp:apMax(unit),moves:state.moves,
      morale:moraleView(unit),moraleCurrent:unit?moraleText(moraleView(unit).current):'0',
      moraleMaximum:unit?moraleText(moraleView(unit).maximum):'0',
      moraleThreshold:unit?moraleText(moraleView(unit).threshold):'0',
      reactionAvailable:selected?hasReaction(selected):false,routed:unit?.status==='routed',
      attackText:state.attacked?'Да':'Нет', activeUpgradeText:unit?.activeUpgrades?.length?unit.activeUpgrades.map(orkUpgradeLabel).join(', '):'Нет'};
  }
  async setHitpoints(){
    if(!checkGM())return;
    const actor=this.currentActor(), original=getUnit(actor),u=original?{...original}:null;
    if(!u)return fail('Выбери подразделение.');
    const data=await DialogV2.input({window:{title:`HP: ${actor.name}`},content:`<label>Текущее HP (0–${u.maxHp}) <input name="hp" type="number" min="0" max="${u.maxHp}" value="${u.hp}"></label>`,ok:{label:'Сохранить'}});
    if(!data)return;
    const raw=Number(data.get?.('hp')??data.hp);
    if(!Number.isFinite(raw))return fail('Неверное значение HP.');
    const hp=clamp(Math.floor(raw),0,u.maxHp);
    const shouldRout=hp>0&&OMEN.shouldRout(u,hp);
    const status=hp===0?'destroyed':shouldRout?'routed':u.status==='destroyed'?'active':u.status;
    await actor.setFlag(MOD,'unit',{...u,hp,status});
    if(shouldRout && u.status!=='routed'){
      const token=canvas.tokens?.placeables?.find(t=>t.actor?.id===actor.id);
      if(token)await reportRout(token,getUnit(actor));
    }
    if(hp===0){
      for(const t of canvas.tokens.placeables.filter(t=>t.actor?.id===actor.id)) await leaveBattlefieldWreck(t,u);
    }
    if(hp!==u.hp) await recordBattleEvent('hp','Изменение HP',`${actor.name}: ${u.hp} → ${hp}/${u.maxHp} HP (вручную)`);
    refresh();
  }
  async setMoralePenalty(){
    if(!checkGM())return;
    const actor=this.currentActor(),original=getUnit(actor),u=original?{...original}:null;
    if(!u)return fail('Выбери подразделение.');
    const oldMorale=moraleView(u);
    const data=await DialogV2.input({window:{title:`Мораль: ${actor.name}`},
      content:`<p>Текущая мораль: <b>${moraleText(oldMorale.current)} / ${moraleText(oldMorale.maximum)}</b>, порог бегства: ${moraleText(oldMorale.threshold)}.</p>
      <label>Дополнительный накопленный штраф морали (0–1000)
      <input name="penalty" type="number" min="0" max="1000" step="1" value="${oldMorale.penalty}"></label>
      <p>Потери HP уже включены в базовую мораль. Используй это поле только для внешних эффектов и тестов.</p>`,ok:{label:'Применить'}});
    if(!data)return;
    const raw=Number(data.get?.('penalty')??data.penalty);
    if(!Number.isFinite(raw)||raw<0||raw>1000)return fail('Штраф морали должен быть от 0 до 1000.');
    const moralePenalty=raw;
    const shouldRout=u.hp>0&&OMEN.shouldRout({...u,moralePenalty},u.hp);
    const status=shouldRout?'routed':(!isSceneActive()&&u.status==='routed'?'active':u.status);
    await actor.setFlag(MOD,'unit',{...u,moralePenalty,status});
    const token=canvas?.tokens?.placeables?.find(t=>t.actor?.id===actor.id);
    if(shouldRout&&u.status!=='routed'&&token)await reportRout(token,getUnit(actor));
    await recordBattleEvent('morale','Изменение морали',
      `${actor.name}: ${moraleText(oldMorale.current)} → ${moraleText(moraleView(getUnit(actor)).current)} (штраф ${oldMorale.penalty} → ${moralePenalty}).`);
    refresh();
  }
  async qualityTest(){
    return qualityTestForActor(this.currentActor());
  }
}
// Действия движка ведущего идут в общей очереди сцен на просматриваемой сцене: приказы игроков из параллельных битв
// не смешаются с ними. Действия с долгими окнами (создание, правка, зоны) в очередь не ставим — чтобы не задерживать чужие бои.
for(const name of ['attack','focused','merge','autoDeploy','deploy','healAll','roundTokens','rollInitiative','nextSide','toggleReady','start','nextRound','finish','clearPool','snapshotSave']){
  const fn=TacticalPanel.DEFAULT_OPTIONS.actions[name];if(!fn)continue;
  TacticalPanel.DEFAULT_OPTIONS.actions[name]=function(...args){return game.user.isGM?inScene(canvas?.scene,()=>fn.apply(this,args)):fn.apply(this,args);};
}

Hooks.once('init',()=>{
  game.settings?.register?.(MOD,'reducedEffects',{
    name:'Упрощённые эффекты боя',hint:'Показывать меньше снарядов и упрощённые эффекты для слабых компьютеров. Настраивается у каждого игрока.',
    scope:'client',config:true,type:Boolean,default:false
  });
  game.settings?.register?.(MOD,'chatter',{ 
    name:'Реплики отрядов в чате',hint:'Добавлять короткие необязательные фразы к некоторым атакам. На расчёты не влияет.',
    scope:'world',config:true,type:Boolean,default:true
  });
  game.keybindings?.register?.(MOD,'attack',{
    name:'Битва: атаковать выбранную цель',
    hint:'Выделите один отряд, отметьте врага клавишей T и нажмите 1. Действует в активном бою (пока только ведущий).',
    editable:[{key:'Digit1',modifiers:[]}],restricted:false,
    precedence: globalThis.CONST?.KEYBINDING_PRECEDENCE?.PRIORITY ?? 0,
    onDown:()=>{
      if(!isSceneActive() || (!game.user.isGM && !userSide())) return false;
      if(!selectedTokens().length) return false;
      // Avoid stealing keyboard focus while entering text into forms or the chat.
      const e=document.activeElement;
      if(e?.matches?.('input,textarea,select,[contenteditable="true"]')) return false;
      void performAttack(false).catch(error=>console.error('GW Tactical | Hotkey attack failed',error));
      return true;
    }
  });
  game.koronus.battle.api={
    open(){ if(!panel) panel=new TacticalPanel(); panel.render({force:true}); },
    deploy: async (actorId,options={}) => deployUnit(game.actors.get(actorId),options),
    openBattle(){if(!panel)panel=new TacticalPanel();panel.render({force:true});},
    rules:{lossTier,scaledDamage,finalDamage,canMerge,initiativeResult,zoneTotals,maxMorale,currentMorale,moraleRetreat,reactionReady,suppressionPenalty},
    // Для симуляций (умный ИИ лаборатории): действия, которые в игре идут с клиента ведущего без диалогов.
    sim:{stealth:t=>enterStealth(t),isStealthed:t=>isStealthed(t)}
  };
});
Hooks.on('getSceneControlButtons',controls=>{
  if(!controls.tokens?.tools) return;
  controls.tokens.tools.gwTactical={
    name:'gwTactical',title:'Galactic Warfare — Битва',icon:'fa-solid fa-chess-rook',
    order:Object.keys(controls.tokens.tools).length,button:true,visible:partOn('ground'),
    onChange:()=>{if(!panel)panel=new TacticalPanel();panel.render({force:true});}
  };
});
Hooks.on('preUpdateToken',(doc,changes,options,userId)=>inSceneSync(doc.parent,()=>preUpdateTacticalToken(doc,changes,options,userId)));
function preUpdateTacticalToken(doc,changes,options,userId){
  if(gmManual(options,userId))return;
  if(options?.gwIgnoreMove || (!('x' in changes)&&!('y' in changes)))return;
  const unit=getUnit(doc.actor);if(!unit)return;
  if(!game.user.isGM){
    const side=assignedSide(doc.actor);
    if(!side||side!==userSide()){fail('Ты можешь перемещать только свою армию.');return false;}
    if(!isSceneActive()&&isSideReady(side)){fail('Сначала отмени готовность, чтобы изменить расстановку.');return false;}
    if(!isSceneActive()&&!deployAllowed(side,doc,{x:changes.x??doc.x,y:changes.y??doc.y})){fail('Ставить отряды можно только в свою зону расстановки.');return false;}
  }
  if(!isSceneActive())return;
  if(unit.status==='routed'&&game.user.isGM)return;
  if(unit.status!=='active'||unit.hp<=0){fail('Этот отряд не может передвигаться.');return false;}
  const request={x:changes.x??doc.x,y:changes.y??doc.y};
  if(request.x===doc.x&&request.y===doc.y)return;
  if(getSetup()){
    const side=assignedSide(doc.actor);
    if(!side || side!==currentSide()){fail('Сейчас ходит другая сторона.');return false;}
  }
  const state=getTurnState(doc.getFlag(MOD,'turn'),getRound(),apMax(unit));
  const freeStep=Boolean(state.freeStep); // «Огонь и манёвр»: шаг на 1 клетку после атаки без ОД
  if(!freeStep&&(state.ap<1||state.moves>=2)){fail('Недостаточно действий для перемещения.');return false;}
  let limit=freeStep?(Number(state.freeStep)>1?Number(state.freeStep):1):moveLimit(actualMovement(unit),state.moves);
  if(doc.getFlag(MOD,'shields')?.on)limit=Math.max(0,limit+gearProfile(unit).shieldMove); // штурмовой щит поднят: −1 движение
  foundry.utils.setProperty(changes,`flags.${MOD}.moveFrom`,{x:doc.x,y:doc.y,at:Date.now()});
  const zonePenalty=gearProfile(unit).ignoreZoneMove||hasOrkUp(unit,'firm-suspension')||isWalker(unit)?0:zoneTotals(zoneEffects(doc,request)).movePenalty; // отвал, «Крепкая трясучка»
  limit=Math.max(0,limit-zonePenalty);
  let distance=0;
  if(!canvas.grid?.isGridless){
    const route=tacticalRoute(doc,request);distance=route.length-1;
    if(!distance){fail('Путь заблокирован или закончились очки движения.');return false;}
    // Подъём на горы (+4) без страховки: 50% сорваться — −20 HP и остаться ниже.
    if(hexGrid()&&fieldData()&&!gearProfile(unit).belay){
      const h=p=>heightAtPoint(pixelCentre({width:doc.width,height:doc.height,...p}));
      for(let i=1;i<route.length;i++)if(BF.needsBelay(h(route[i-1]),h(route[i]))){
        if(Math.random()<BF.FALL_CHANCE){route.length=i;foundry.utils.setProperty(changes,`flags.${MOD}.fall`,{dmg:BF.FALL_DAMAGE,at:Date.now()});notice(`Отряд сорвался со склона без страховки: −${BF.FALL_DAMAGE} HP.`);distance=Math.max(1,route.length-1);}
        break;}
    }
    Object.assign(changes,route.at(-1));
  }else{
    const wished=cellsBetween(doc.x,doc.y,request.x,request.y,gridSize());
    if(limit<=0)return false;
    const steps=Math.min(Math.ceil(wished),limit);
    let last=null;
    for(let i=1;i<=steps;i++){
      const f=i/Math.max(1,wished),pos={x:doc.x+(request.x-doc.x)*f,y:doc.y+(request.y-doc.y)*f};
      if(occupiedAt(doc,pos))break;
      last=pos;distance=i;
    }
    if(!last){fail('Клетка занята другим отрядом.');return false;}
    changes.x=last.x;changes.y=last.y;
  }
  if(distance<=0)return false;
  foundry.utils.setProperty(changes,`flags.${MOD}.turn`,freeStep?{...state,freeStep:false,cells:(Number(state.cells)||0)+distance}:{...state,ap:state.ap-1,moves:state.moves+1,cells:(Number(state.cells)||0)+distance});
  // Невидимость: второе движение за раунд или путь длиннее скорости невидимки раскрывает отряд.
  const st=doc.getFlag(MOD,'stealth');
  if(st?.on){const cap=stealthMoveLimit(limit,gearProfile(unit).stealthLevel);
    if(state.moves>=1||distance>cap){foundry.utils.setProperty(changes,`flags.${MOD}.stealth`,{on:false,revealedRound:getRound(),reason:'движение'});notice('Отряд раскрыт: слишком долгое движение в невидимости.');}}
}
Hooks.on('preCreateToken',(document, data,options,userId)=>inSceneSync(document.parent,()=>preCreateTacticalToken(document,data,options,userId)));
function preCreateTacticalToken(document, data,options,userId){
  if(gmManual(options,userId))return;
  const actor=game.actors.get(data.actorId);
  if(getUnit(actor)?.status==='merged') {fail('Этот отряд архивирован после объединения.');return false;}
  if(getSetup() && isTactical(actor) && !assignedSide(actor)) {fail('Отряд должен быть включён в ростер одной из сторон.');return false;}
  if(!game.user.isGM && isTactical(actor) && !canPrepareSide(assignedSide(actor))) {fail('Размещать можно только свои отряды до подтверждения готовности.');return false;}
  if(getSetup() && isTactical(actor) && S()?.tokens?.some?.(t=>t.actorId===actor.id)) {fail('Этот отряд уже присутствует на поле.');return false;}
  if(!game.user.isGM && isTactical(actor) && !isSceneActive() && !deployAllowed(assignedSide(actor),document,{x:data.x??document.x,y:data.y??document.y})) {fail('Ставить отряды можно только в свою зону расстановки.');return false;}
  if(isTactical(actor) && canvas?.ready && S() && (isSceneActive() || getSetup()) && occupiedAt({...document,width:data.width||document.width||1,height:data.height||document.height||1,id:document.id}, {x:data.x??document.x,y:data.y??document.y})) {fail('На этой позиции уже стоит другой токен. Выбери свободную клетку.');return false;}
}
Hooks.on('controlToken',(token,controlled)=>{
  if(controlled && isSceneActive() && !game.user.isGM && getUnit(token?.actor)?.status==='routed'){
    token.release?.();fail('Отряд обращён в бегство; его невозможно контролировать.');return;
  }
  if(controlled && panel) panel.selectedActorId=null;refresh();
});
Hooks.on('drawToken',()=>{paintTokenBadges();});
Hooks.on('closeApplicationV2',app=>{if(app===panel)updateQuickUI();});
Hooks.on('renderApplicationV2',app=>{if(app===panel)updateQuickUI();});
function repairBrokenTacticalTokenNames(){
  if(!game.user?.isGM || !S()) return;
  for(const doc of S().tokens||[]){
    const actor=game.actors?.get?.(doc.actorId);
    if(!isTactical(actor) || typeof actor.name!=='string')continue;
    const badName=typeof doc.name!=='string'||doc.name==='[object Object]';
    if(badName && typeof doc.update==='function') void doc.update({name:actor.name}).catch(error=>console.warn('GW Tactical: token label repair failed',error));
  }
}
Hooks.on('canvasReady',()=>{refresh();repairBrokenTacticalTokenNames();});
Hooks.on('moveToken',(doc,movement)=>{const u=getUnit(doc.actor);if(u&&isSceneActive()&&movement.passed?.waypoints?.length)moveTrail(doc,u,lowEffects());});
Hooks.on('canvasTearDown',()=>{clearTrails();dragPreview=null;clearRangeOverlay();const quick=document.getElementById('gw-quick-ui');if(quick)quick.hidden=true;});
Hooks.on('targetToken',refresh);
Hooks.on('updateActor',queueRefresh);
// Refresh the visible Chaos tier and unlocked blessings as soon as the Faction Sheet changes.
Hooks.on('updateJournalEntry',journal=>{
  if(journal.getFlag?.('koronus','kind')==='dynasty' &&
     journal.getFlag?.('koronus','data')?.factionType==='chaos') queueRefresh();
});
Hooks.on('updateToken',(doc,changes,options,userId)=>{
  if(gmManual(options,userId)){queueRefresh();return;}
  queueRefresh();
  if(!game.user.isGM || game.user.id!==primaryActiveGM() || !isTactical(doc.actor)) return;
  if(!('x' in changes) && !('y' in changes)) return;
  // Ход отряда записывается в журнал его сцены, даже если ведущий смотрит другую битву.
  void inScene(doc.parent,async()=>{
    if(!isSceneActive())return;
    const token=tokenObj(doc.id);if(!token)return;
    const state=getTurnState(doc.getFlag(MOD,'turn'),getRound(),apMax(getUnit(doc.actor)));
    if(isStealthed(token))return; // ход невидимки не раскрывается в журнале
    await recordBattleEvent('move','Перемещение отряда',`${tokenLabel(token)}: перемещение №${state.moves}; осталось ${state.ap}/${apMax(getUnit(doc.actor))} ОД.`);
  }).catch(console.error);
});
Hooks.on('updateScene',(scene,changes)=>{queueRefresh();
  // начало/конец боя меняет, кто видит чужую расстановку — перерисовать видимость токенов
  if(foundry.utils.hasProperty(changes,`flags.${MOD}`)&&scene?.id===canvas?.scene?.id)for(const t of canvas.tokens?.placeables||[])t.renderFlags?.set?.({refreshVisibility:true});});
// Невидимки: враги их не видят; ведущий и владелец — полупрозрачными.
Hooks.on('refreshToken',token=>{
  if(!isTactical(token?.actor))return;
  // До начала боя игрок не видит расстановку чужой стороны (ведущий видит всё).
  if(!game.user.isGM&&getSetup()&&!isSceneActive()&&assignedSide(token.actor)!==userSide()){token.visible=false;return;}
  if(!isStealthed(token)){if(token._gwStealthAlpha){token.alpha=1;token._gwStealthAlpha=false;}return;}
  if(hiddenForMe(token)){token.visible=false;return;}
  token.alpha=0.45;token._gwStealthAlpha=true;
});
Hooks.on('updateToken',(doc,changes)=>{
  if(!('x' in changes)&&!('y' in changes)&&!foundry.utils.hasProperty(changes,`flags.${MOD}.stealth`))return;
  void inScene(doc.parent,detectionSweep).catch(console.error);
});
Hooks.on('createRegion',queueRefresh);
Hooks.on('updateRegion',queueRefresh);
Hooks.on('deleteRegion',queueRefresh);
Hooks.on('createChatMessage',(message,options,userId)=>{
  const order=message.getFlag('koronus','order');
  // Приказ исполняет один ведущий: при двух подключённых ведущих он иначе выполнился бы дважды.
  if(!order||!game.user.isGM||game.user.id!==primaryActiveGM())return;
  // Приказ выполняется на сцене, откуда он пришёл, — ведущему не нужно на неё смотреть.
  const scene=game.scenes?.get?.(order.sceneId);if(!scene)return;
  inScene(scene,()=>processPlayerCommand({...order,userId})).catch(error=>console.error('Koronus order',error));
});
// Armor migration is a one-shot startup operation (never a per-render hook).
// Guard concurrent invocations as a second line of defense. Each migrated actor
// carries its own marker, so old campaign data is not altered on later starts.
let armorMigrationPromise = null;
async function migrateLegacyArmor(){
  if(!game.user?.isGM)return 0;
  if(armorMigrationPromise)return armorMigrationPromise;
  armorMigrationPromise=(async()=>{
    let count=0;
    for(const actor of game.actors?.contents||[]){
      const u=getUnit(actor);
      if(!u || typeof actor.setFlag!=='function')continue;
      const armor=unitBaseArmor(u);
      if(u.armor===armor && u.armorRuleVersion===3)continue;
      await actor.setFlag(MOD,'unit',{...u,armor,armorRuleVersion:3});
      count++;
    }
    if(count)notice(`Обновлена броня у ${count} отрядов: пехота без снаряжения — только природная броня, техника — мощь шаблона.`);
    return count;
  })();
  try{return await armorMigrationPromise;}
  finally{armorMigrationPromise=null;}
}
Hooks.once('ready',()=>{
  try{orkState();Hooks.on('updateJournalEntry',()=>{try{orkState();}catch{}});}catch(e){console.warn('Koronus: ВАААГХ',e);}
  game.socket?.on?.(`system.koronus`,msg=>{
    if(msg?.action==='askOwner'&&msg.userId===game.user.id){void DialogV2.confirm({window:{title:msg.title},content:msg.content,yes:{label:'Тест'},no:{label:'Нет'}}).catch(()=>false).then(use=>game.socket.emit('system.koronus',{action:'askAnswer',reqId:msg.reqId,use:Boolean(use)}));return;}
    if(msg?.action==='askAnswer'&&game.user.isGM){pendingAsks.get(msg.reqId)?.(msg.use);return;}
    if(msg?.action==='tracerFx'){if(!game.user.isGM&&msg.sceneId===S()?.id){if(msg.effect==='melee')playMelee(msg.fromId,msg.toId,false,msg.mode||'attack');else playGunfire(msg.fromId,msg.toId,false,msg.mode||'attack');}return;}

  });
  if(game.system.id!=='koronus') ui.notifications.warn('Galactic Warfare — Tactical создан для системы Rogue Trader 3rd Edition.');
  console.info('Galactic Warfare Tactical 0.6.8 | pathfinding, cover arcs, snapshots');
  if(game.user.isGM)void migrateLegacyArmor().catch(error=>console.error('GW armor migration',error));
  updateQuickUI();
  paintTokenBadges();
  paintRangeIndicator();
  repairBrokenTacticalTokenNames();
});

// ---------- Поле боя: эффекты после перемещения и погода раунда ----------
const docToken=doc=>doc?.object||tokenObj(doc?.id)||{actor:doc?.actor,document:doc,id:doc?.id};
Hooks.on('updateToken',(doc,changes)=>{
  if(!game.user.isGM||game.user.id!==primaryActiveGM()||!isTactical(doc.actor))return;
  const fall=foundry.utils.getProperty(changes,`flags.${MOD}.fall`),moved=('x' in changes)||('y' in changes);
  if(!fall&&!moved)return;
  void inScene(doc.parent,async()=>{
    const token=docToken(doc);
    if(fall?.dmg){await applyDamageToActor(token,fall.dmg);await doc.unsetFlag(MOD,'fall');
      await recordBattleEvent('terrain','Срыв со склона',`${tokenLabel(token)} сорвался при подъёме на горы без страховки: −${fall.dmg} HP.`);}
    if(moved&&isSceneActive()&&fieldData()&&getUnit(doc.actor)?.hp>0){ // урон зон — только в идущем бою, не при расстановке
      const z=zoneEffects(doc).find(e=>e.enterDamage);
      if(z){await applyDamageToActor(token,gearProfile(getUnit(doc.actor)).trackGuards?Math.ceil(z.enterDamage/2):z.enterDamage);await recordBattleEvent('terrain',z.name,`${tokenLabel(token)}: ${z.name} — −${z.enterDamage} HP.`);}}
    if(moved&&isSceneActive()&&getUnit(doc.actor)?.hp>0)await tempZoneEnter(token);
    refresh();
  }).catch(console.error);
});
/** Погода в начале раунда: радиация бьёт пехоту без защиты от газа, варп-шторм давит на мораль всех, кроме Хаоса. */
async function weatherRoundEffects(){
  const w=BF.WEATHER[fieldWeather()];if(!w.roundDamage&&!w.roundMorale)return;
  const hit=[];
  for(const doc of S()?.tokens||[]){const actor=doc.actor,u=getUnit(actor);if(!isTactical(actor)||!u||u.hp<=0||!['active','routed'].includes(u.status))continue;
    if(w.roundDamage&&isInfantryKind(u.kind)&&!(w.climate?gearProfile(u).climate:gearProfile(u).gas)){await applyDamageToActor(docToken(doc),w.roundDamage);hit.push(doc.name);}
    if(w.roundMorale&&u.faction!=='chaos'){const now=getUnit(actor);await actor.setFlag(MOD,'unit',{...now,moralePenalty:(Number(now.moralePenalty)||0)+w.roundMorale});if(!w.roundDamage)hit.push(doc.name);}
  }
  if(hit.length)await recordBattleEvent('terrain',w.label,`${w.label}: ${w.note}. Затронуты: ${hit.join(', ')}.`);
}

// ---------- Поле боя: генератор и редактор ведущего ----------
/** Все клетки сцены внутри поля: ключ куба и центр. */
function fieldCells(){
  const grid=hexGrid(),rect=sceneDims()?.sceneRect;if(!grid||!rect)return [];
  const a=grid.getOffset({x:rect.x,y:rect.y}),b=grid.getOffset({x:rect.x+rect.width-1,y:rect.y+rect.height-1}),out=[],seen=new Set();
  for(let i=a.i-1;i<=b.i+1;i++)for(let j=a.j-1;j<=b.j+1;j++){
    const c=grid.getCenterPoint({i,j});if(c.x<rect.x||c.y<rect.y||c.x>=rect.x+rect.width||c.y>=rect.y+rect.height)continue;
    const cube=hexAt(c),key=BF.cellKey(cube);if(seen.has(key))continue;seen.add(key);out.push({key,x:c.x,y:c.y,offset:{i,j}});}
  return out;
}
/** Нарисовать поле картинкой и сделать её фоном сцены (видят все игроки). */
async function paintFieldBackground(field){
  const grid=hexGrid(),rect=sceneDims()?.sceneRect;if(!grid||!rect)return;
  const cv=document.createElement('canvas');cv.width=Math.round(rect.width);cv.height=Math.round(rect.height);
  const g=cv.getContext('2d'),ground=field?.ground||'#b9ab8a';
  g.fillStyle=ground;g.fillRect(0,0,cv.width,cv.height);
  const font=Math.max(12,Math.round(gridSize()*0.22));
  for(const c of fieldCells()){
    const cell=field?.cells?.[c.key]||null,verts=grid.getVertices(c.offset)||[];if(!verts.length)continue;
    g.beginPath();verts.forEach((v,k)=>k?g.lineTo(v.x-rect.x,v.y-rect.y):g.moveTo(v.x-rect.x,v.y-rect.y));g.closePath();
    g.fillStyle=BF.cellColor(cell,ground);g.fill();
    g.strokeStyle=cell?.h<=-4?'rgba(0,0,0,.55)':'rgba(0,0,0,.18)';g.lineWidth=cell?.h<=-4?3:1;g.stroke();
    const h=Number(cell?.h)||0;
    if(h){g.font=`bold ${font}px sans-serif`;g.textAlign='center';g.textBaseline='middle';g.fillStyle=h>0?'rgba(255,248,225,.9)':'rgba(20,10,5,.85)';
      g.fillText(h>0?`+${h}`:`${h}`,c.x-rect.x,c.y-rect.y-gridSize()*0.22);}
    if(cell?.z){g.font=`${Math.round(font*0.8)}px sans-serif`;g.textAlign='center';g.textBaseline='middle';g.fillStyle='rgba(255,255,255,.8)';
      g.fillText(BF.FIELD_ZONES[cell.z]?.label||'',c.x-rect.x,c.y-rect.y+gridSize()*0.2);}
  }
  const blob=await new Promise(r=>cv.toBlob(r,'image/webp',0.85));
  const FP=foundry.applications?.apps?.FilePicker?.implementation||FilePicker,dir=`worlds/${game.world.id}/koronus-fields`;
  try{await FP.createDirectory('data',dir);}catch(e){}
  const name=`field-${S().id}-${Date.now()}.webp`,file=new File([blob],name,{type:'image/webp'});
  const res=await FP.upload('data',dir,file,{},{notify:false});
  const path=res?.path||`${dir}/${name}`;
  // Foundry v14: фон хранится в уровне сцены (Scene#background устарел и молча не сохраняется).
  const level=S().levels?.contents?.[0]||S().levels?.get?.(S().initialLevel);
  if(level?.update)await level.update({'background.src':path});else await S().update({'background.src':path});
}
async function saveField(field){await S().setFlag(MOD,'field',field);
  try{await paintFieldBackground(field);}catch(e){console.error(e);fail('Поле сохранено, но картинку фона загрузить не удалось (нужно право загрузки файлов).');}
  refresh();}
const TERRAIN_NAMES={p:'Равнина',d:'Дорога',h:'Скалы и холмы',m:'Горный хребет',k:'Перевал, ущелье',f:'Джунгли',s:'Болото',g:'Гейзеры',u:'Руины',r:'Аномальная зона',a:'Кислотное озеро',l:'Лава',o:'Вода'};
/** Окно ведущего: генерация, погода, кисть высот и зон. */
async function openFieldEditor(){
  if(!game.user.isGM)return fail('Поле боя настраивает ведущий.');
  if(!hexGrid())return fail('Поле боя работает на гексовой сетке.');
  for(;;){
    const field=fieldData()||{cells:{},weather:'clear'},src=S()?.getFlag(MOD,'fieldSource')||{};
    const weatherOpts=chooseOptions(Object.fromEntries(Object.entries(BF.WEATHER).map(([k,v])=>[k,v.label])),field.weather||'clear');
    const centerOpts=chooseOptions(TERRAIN_NAMES,src.center||'p');
    const zones=Object.values(BF.FIELD_ZONES).map(z=>`<li><b>${z.label}</b> — ${z.note}</li>`).join('');
    const content=`<div class="gw-unit-form">
      <label>Местность центра${src.center?' (с глобальной карты)':''}<select name="center">${centerOpts}</select></label>
      <label>Погода<select name="weather">${weatherOpts}</select></label>
      <p class="gw-span2 gw-dialog-info">${src.neighbors?.length?'Соседние гексы глобальной карты частично заходят на края поля.':'Бой создан вручную: соседей нет, поле строится по местности центра.'} Полосы расстановки слева и справа остаются ровными.</p>
      <p class="gw-span2 gw-dialog-info"><b>Погода:</b> ${BF.WEATHER[field.weather||'clear'].note}.</p>
      <details class="gw-span2"><summary>Зоны и высоты</summary><ul>${zones}</ul><p>Высоты от −4 (каньон) до +4 (горы). Перепад больше 1 — только с кошкой (всё движение); вниз с гравишютом. Сверху +1 к дальности и урону, снизу на 2+ уровня −1 к урону; клетка выше стрелка и цели закрывает обзор. На горы (+4) без страховки — 50% сорваться (−20 HP).</p></details></div>`;
    const choice=await DialogV2.wait({window:{title:'Поле боя'},content,rejectClose:false,buttons:[
      {action:'generate',label:'Сгенерировать',default:true,callback:(e,b)=>({act:'generate',center:b.form.elements.center.value,weather:b.form.elements.weather.value})},
      {action:'weather',label:'Сохранить погоду',callback:(e,b)=>({act:'weather',weather:b.form.elements.weather.value})},
      {action:'brush',label:'Кисть',callback:()=>({act:'brush'})},
      {action:'clear',label:'Очистить поле',callback:()=>({act:'clear'})},
      {action:'close',label:'Закрыть',callback:()=>({act:'close'})}]});
    if(!choice||choice.act==='close')return;
    if(choice.act==='generate'){
      const center=choice.center,neighbors=center===src.center?(src.neighbors||[]):[];
      const out=BF.generateField(fieldCells(),{size:gridSize(),center,neighbors,seed:Math.floor(Math.random()*2**31)});
      await saveField({cells:out.cells,weather:out.weather,ground:src.ground||field.ground,seed:out.seed});
      notice(`Поле сгенерировано. Погода: ${BF.WEATHER[out.weather].label}.`);
    }else if(choice.act==='weather'){await S().setFlag(MOD,'field',{...field,weather:choice.weather});notice(`Погода: ${BF.WEATHER[choice.weather].label}.`);}
    else if(choice.act==='clear'){await saveField({cells:{},weather:'clear',ground:field.ground});}
    else if(choice.act==='brush')await fieldBrush(field);
  }
}
/** Кисть: выбрать высоту и зону, щёлкать по клеткам; Esc — закончить и перерисовать поле. */
async function fieldBrush(field){
  const hOpts=chooseOptions(Object.fromEntries(Object.entries(BF.HEIGHT_LABELS).sort((a,b)=>a[0]-b[0]).map(([k,v])=>[k,`${Number(k)>0?'+':''}${k} ${v}`])),'0');
  const zOpts=chooseOptions({keep:'— не менять —',none:'Без зоны',...Object.fromEntries(Object.entries(BF.FIELD_ZONES).map(([k,v])=>[k,v.label]))},'keep');
  const d=await DialogV2.input({window:{title:'Кисть поля'},content:`<div class="gw-unit-form"><label>Высота<select name="h">${hOpts}</select></label><label class="gw-span2"><input type="checkbox" name="keepH"> Не менять высоту</label><label>Зона<select name="z">${zOpts}</select></label><label class="gw-span2">Расстановка<select name="dep">${chooseOptions({keep:'— не менять —',none:'Убрать отметку',a:'Сторона A',b:'Сторона B',ambA:'Сторона A — засада (ходит первой)',ambB:'Сторона B — засада (ходит первой)'},'keep')}</select></label></div>`,ok:{label:'Рисовать'}});
  if(!d)return;
  const cells={...(field.cells||{})},overlay=new PIXI.Graphics();canvas.interface.addChild(overlay);
  try{
    for(;;){
      const p=await pickScenePoint('Кисть: щёлкайте по клеткам (Esc — закончить).');if(!p)break;
      const cube=hexAt(p),key=BF.cellKey(cube),cur={...(cells[key]||{h:0})};
      if(!d.keepH)cur.h=BF.clampHeight(d.h);
      if(d.z==='none')delete cur.z;else if(d.z!=='keep')cur.z=d.z;
      if(d.dep==='none'){delete cur.d;delete cur.amb;}else if(d.dep&&d.dep!=='keep'){cur.d=d.dep.endsWith('A')||d.dep==='a'?'a':'b';if(d.dep.startsWith('amb'))cur.amb=true;else delete cur.amb;}
      if(!cur.h&&!cur.z&&!cur.d)delete cells[key];else cells[key]=cur;
      const verts=hexGrid().getVertices(hexGrid().cubeToOffset(cube)).flatMap(v=>[v.x,v.y]);
      if(typeof overlay.poly==='function')overlay.poly(verts,true).fill({color:0xffd060,alpha:.35});else overlay.beginFill(0xffd060,.35).drawPolygon(verts).endFill();
    }
  }finally{overlay.destroy();}
  await saveField({...field,cells});
}

// ---------- Связанные боем: отступление стрелка — удар в спину ----------
Hooks.on('updateToken',(doc,changes)=>{
  if(!game.user.isGM||game.user.id!==primaryActiveGM()||!isTactical(doc.actor))return;
  const from=foundry.utils.getProperty(changes,`flags.${MOD}.moveFrom`);
  if(!from||!isSceneActive())return;
  void inScene(doc.parent,async()=>{
    const mover=docToken(doc),mu=getUnit(doc.actor);if(!mu||mu.hp<=0||!isRanged(mu)||!hexGrid())return;
    const oldCube=hexAt(pixelCentre({width:doc.width,height:doc.height,x:from.x,y:from.y}));
    const enemy=(canvas?.tokens?.placeables||[]).find(e=>isTactical(e.actor)&&assignedSide(e.actor)&&assignedSide(e.actor)!==assignedSide(doc.actor)&&
      getUnit(e.actor)?.hp>0&&getUnit(e.actor)?.status==='active'&&isMeleeWeapon(getUnit(e.actor)?.weapon)&&hasReaction(e)&&
      cubeDistance(oldCube,hexAt(e.center))<=1&&getDistance(e,mover)>1);
    if(!enemy)return;
    const eu=getUnit(enemy.actor),side=assignedSide(enemy.actor);
    await enemy.document.setFlag(MOD,'reaction',{battleId:battleId(),usedOnActivation:activationOf(side),used:true});
    const strike=await weaponStrike(enemy,eu,mover,mu,{reaction:true});
    const scaled=strike.roll.misfire?0:strike.raw;
    let damage=finalDamage(scaled,strike.mods.ignoreArmor?0:actualArmor(mu)+strike.mods.armorAdd,actualPenetration(eu),0); // удар в спину: укрытие не действует
    if(JSON.stringify(strike.used)!==JSON.stringify(eu.used||{}))await enemy.actor.setFlag(MOD,'unit',{...getUnit(enemy.actor),used:strike.used});
    const fc=await fieldCheck(mover);if(fc?.blocked)damage=0;await applyFieldAftermath(mover,fc);
    playAttackEffect(enemy.id,mover.id??doc.id,true,'reaction');
    const out=await applyDamageToActor(mover,damage,{suppression:0});
    await recordBattleEvent('reaction','Удар в спину',`${fc?fieldLine(fc).replace(/<\/?b>/g,'')+' ':''}${tokenLabel(mover)} отступает из ближнего боя — «${tokenLabel(enemy)}» бьёт в спину реакцией: −${out.damage} HP (${mu.hp} → ${out.after.hp}).`);
    refresh();
  }).catch(console.error);
});
