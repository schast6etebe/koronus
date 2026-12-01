// Торпедные залпы, авиакрылья, нова-орудия, мины и одноразовые узлы в космической битве («Линейный флот Коронуса», глава I).
// Залпы и авиакрылья — отдельные жетоны на карте (временные актёры с флагом koronus.ordnance), состояние — во флаге сцены.
import {S,inScene,sceneCombat} from '../core/scene-context.mjs';
const C=()=>sceneCombat(S());
import {spaceApi,battleOf,shipState,extendedExtra,turnStartHooks,finishHooks} from './runtime.mjs';
import {liveStats,arcTo,cellDistance,headingVector,firingTarget,applyHullDamage,applyCrit,loseCrewMorale,degrees,passed,hasHolofield} from './rules.mjs';
import {WARHEADS,GUIDANCE,torpedoSalvo,torpedoTarget,torpedoHits,torpedoDamage,turretTarget,turretHits,CRAFT,ROLE_LABEL,SORTIE_TURNS,effectiveness,dogfightBonus,craftTarget,
  fighterKills,dogfightOutcome,bomberStrike,bomberArmour,boatsLanded,squadronLoss,novaAllowed,novaScatter,novaFury,MINEFIELD_RADIUS,mineTarget} from './ordnance.mjs';

const {handlers,rollF,say,esc,saveState,turnOf,ownTurn,finishShip,tokensOfScene,tokenOf,roundKey,opposed,raid,flickerFails,grid,primaryGM,MOD}=spaceApi;
const SCENE='spaceBattle',ORD='ordnance';
const cellOf=t=>({x:Math.round(t.x/grid()),y:Math.round(t.y/grid())});
const pick=list=>list[Math.floor(Math.random()*list.length)];
const testOf=async(target,label)=>{const d=await rollF('1d100');const success=passed(target,d.total);return {roll:d.total,target,success,degrees:success?Math.max(0,degrees(target,d.total)):0,fail:success?0:Math.max(0,degrees(d.total,target)),die:d,label};};
const modsText=mods=>mods.map(([n,v])=>` ${v>0?'+':''}${v} (${n})`).join('');
const chat=(title,lines,rolls=[],speaker)=>ChatMessage.create({speaker,rolls,content:`<div class="kor-space-chat"><h3>${esc(title)}</h3>${lines.map(l=>`<p>${esc(l)}</p>`).join('')}</div>`});

// ---------- хранение групп ----------
export const groupsOf=(scene=S())=>battleOf(scene)?.ordnance||[];
async function setGroups(list){await S().setFlag(MOD,SCENE,{...battleOf(),ordnance:list});}
async function updateGroup(g){const list=groupsOf().map(x=>x.id===g.id?g:x);await setGroups(list);}
export const groupOfToken=token=>{const id=token?.actor?.getFlag(MOD,ORD);return id?groupsOf().find(g=>g.id===id)||null:null;};
const groupToken=g=>S().tokens.get(g.tokenId);
async function removeGroup(g){
  const t=groupToken(g),actor=game.actors.get(g.actorId);
  if(t)await t.delete();if(actor)await actor.delete();
  await setGroups(groupsOf().filter(x=>x.id!==g.id));
}
const ORD_IMG='systems/koronus/space/assets/ordnance/';
const ICON={torpedo:ORD_IMG+'torpedo.webp',fighter:ORD_IMG+'fury.webp',bomber:ORD_IMG+'starhawk.webp',assault:ORD_IMG+'shark.webp'};
// Жетон звена: своя картинка для «Фурии», «Звёздного ястреба», «Акулы»; у прочих машин — по роли.
const CRAFT_ICON=new Set(['fury','starhawk','shark']);
const groupIcon=g=>g.kind==='torpedo'?ICON.torpedo:CRAFT_ICON.has(g.craft)?`${ORD_IMG}${g.craft}.webp`:ICON[g.role]||ICON.fighter;
function groupName(g){
  if(g.kind==='torpedo')return `Торпеды ×${g.count} (${WARHEADS[g.warhead].label.toLowerCase()})`;
  return `${ROLE_LABEL[g.role]} ×${g.squadrons}${g.escorts?` + сопровождение ×${g.escorts}`:''}${g.mission==='patrol'?' · патруль':''}`;
}
async function spawnGroup(g,cell,rotation,ownerActor){
  const owners=Object.fromEntries(Object.entries(ownerActor.ownership||{}).filter(([id,l])=>id!=='default'&&l>=3));
  const {folderId,PATHS}=await import('../core/folders.mjs');
  const actor=await Actor.create({name:groupName(g),folder:await folderId('Actor',PATHS.spaceBattle(S().name)),type:'voidship',img:groupIcon(g),ownership:{default:0,...owners},flags:{[MOD]:{[ORD]:g.id}}});
  const [tok]=await S().createEmbeddedDocuments('Token',[{actorId:actor.id,name:groupName(g),x:cell.x*grid(),y:cell.y*grid(),rotation,width:1,height:1,
    texture:{src:groupIcon(g),scaleX:0.8,scaleY:0.8},disposition:g.side==='a'?1:-1,actorLink:true,displayName:CONST.TOKEN_DISPLAY_MODES.HOVER}]);
  g.actorId=actor.id;g.tokenId=tok.id;
  await setGroups([...groupsOf(),g]);
  return tok;
}
async function refreshGroupToken(g,cell){
  const t=groupToken(g);if(!t)return;
  const upd={name:groupName(g)};if(cell){upd.x=cell.x*grid();upd.y=cell.y*grid();}
  await t.update(upd,{koronusSpace:true});
  await game.actors.get(g.actorId)?.update({name:groupName(g)});
}
const shipsNear=(cell,reach,exclude=[])=>tokensOfScene().filter(t=>!exclude.includes(t.actorId)&&!shipState(t.actor)?.hulk&&!shipState(t.actor)?.lost&&cellDistance(cellOf(t),cell)<=reach)
  .sort((a,b)=>cellDistance(cellOf(a),cell)-cellDistance(cellOf(b),cell));

// ---------- турели и патрули ----------
/** Огонь турелей корабля по налетающей группе. Возвращает число сбитых (торпед / эскадрилий). */
async function turretFire(ship,shipActor,{escorts=0,label},lines,rolls){
  const tt=turretTarget(ship,{escorts});if(!tt)return 0;
  const r=await testOf(tt.target,'Турели');rolls.push(r.die);
  const n=r.success?turretHits(r.degrees):0;
  lines.push(`Турели ${ship.name}: искусность ${ship.crewRating}${modsText(tt.mods)} = ${tt.target}; бросок ${r.roll} — ${r.success?`сбито ${n} (${label})`:'мимо'}.`);
  return n;
}
/** Вражеский патруль в 5 ПЕ от охраняемого корабля бросает половину эскадрилий на группу. */
async function patrolIntercept(g,cell,lines,rolls){
  let total=0;
  for(const p of groupsOf().filter(x=>x.kind==='wing'&&x.mission==='patrol'&&x.side!==g.side&&x.squadrons>0)){
    const guard=tokenOf(p.guard);if(!guard||cellDistance(cellOf(guard),cell)>5)continue;
    const key=`${roundKey()}:${g.id}`;if((p.engaged||[]).includes(key))continue;p.engaged=[...(p.engaged||[]).slice(-20),key];
    const n=Math.ceil(p.squadrons/2),carrier=game.actors.get(p.ownerActorId),cs=shipState(carrier);
    const res=await dogfight({...p,squadrons:n},g,lines,rolls,{label:`Патруль ${cs?.name||''} (${n} эскадр.)`,carrierState:cs});
    total+=res.kills;await applyWingLosses(p,res.lossesA??0,lines);await updateGroup(p);
  }
  return total;
}

// ---------- авиакрыло носителя ----------
const bays=s=>s.components.filter(c=>c.weapon?.kind==='bay');
const workingBays=s=>bays(s).filter(c=>c.state==='ok');
function readyFor(s,role){return workingBays(s).filter(b=>CRAFT[b.craft]?.roles?.[role]!=null).reduce((n,b)=>n+(b.ready||0),0);}
/** Снять count готовых эскадрилий роли с палуб. Возвращает {uid:n}. */
function takeReady(s,role,count){
  const from={};let left=count;
  for(const b of workingBays(s).filter(b=>CRAFT[b.craft]?.roles?.[role]!=null)){
    const n=Math.min(left,b.ready||0);if(!n)continue;b.ready-=n;b.out=(b.out||0)+n;from[b.uid]=n;left-=n;if(!left)break;
  }
  return from;
}
/** Вернуть эскадрильи на палубы носителя. */
function returnToBays(s,from){for(const [uid,n] of Object.entries(from||{})){const b=s.components.find(c=>c.uid===uid);if(b)b.out=Math.max(0,(b.out||0)-n);}}
/** Уничтоженная эскадрилья: детальный метод потерь (стр. 14) — машины пропадают сразу, остаток вернётся после боя. */
async function loseSquadron(s,from,lines){
  const uid=Object.keys(from).find(k=>from[k]>0);if(!uid)return;
  from[uid]--;const b=s.components.find(c=>c.uid===uid);if(!b)return;
  b.out=Math.max(0,(b.out||0)-1);b.down=(b.down||0)+1;
  const roll=(await rollF('1d10')).total,res=squadronLoss(roll,s.crewRating,b.craft);
  if(res.destroyed){b.squadrons=Math.max(0,b.squadrons-1);b.down--;lines.push(`${s.name}: эскадрилья «${CRAFT[b.craft]?.label}» потеряна безвозвратно (${res.lost} машин).`);}
  else lines.push(`${s.name}: эскадрилья выведена из боя — потеряно ${res.lost} машин${res.incomplete?', теперь она неполная':''}.`);
  if(res.incomplete)b.half=(b.half||0)+1;
}
async function applyWingLosses(g,n,lines){
  if(!n)return;
  const carrier=game.actors.get(g.ownerActorId),s=shipState(carrier);
  for(let i=0;i<n;i++){
    if(g.escorts>0){g.escorts--;if(s)await loseSquadron(s,g.escortBays,lines);}
    else if(g.squadrons>0){g.squadrons--;if(s)await loseSquadron(s,g.fromBays,lines);}
  }
  if(s)await saveState(carrier,s);
  if(g.squadrons<=0){lines.push('Авиакрыло уничтожено.');if(s){returnToBays(s,g.escortBays);await saveState(carrier,s);}await removeGroup(g);}
  else{await updateGroup(g);await refreshGroupToken(g);}
}
/** Собачья схватка: истребители группы A против группы B (торпеды не стреляют в ответ). Возвращает число потерь A. */
async function dogfight(A,B,lines,rolls,{label='Перехват',carrierState,skill}={}){
  const cs=carrierState||shipState(game.actors.get(A.ownerActorId));
  const effA=effectiveness(A.craft,'fighter',cs?.base?.craftBonus||0);
  const bonusA=dogfightBonus({fighters:A.squadrons,halfFighters:A.half||0,craftId:A.craft});
  const ta=craftTarget(skill??A.skill??cs?.crewRating??30,effA,bonusA,[['командование корабля',cs?(cs.base.command||0):0]]);
  const ra=await testOf(ta.target,label);rolls.push(ra.die);
  if(B.kind==='torpedo'){
    const kills=Math.min(B.count,fighterKills(ra));B.count-=kills;
    lines.push(`${label}: ${ra.roll}/${ta.target}${modsText(ta.mods)} — ${ra.success?`сбито торпед: ${kills}`:'промах'}.`);
    return {lossesA:0,kills};
  }
  const bs=shipState(game.actors.get(B.ownerActorId)),defRole=B.escorts>0?'fighter':B.role,defCraft=B.escorts>0?B.escortCraft:B.craft;
  const effB=effectiveness(defCraft,defRole==='fighter'?'fighter':defRole,bs?.base?.craftBonus||0);
  const bonusB=dogfightBonus({fighters:B.escorts>0?B.escorts:(B.role==='fighter'?B.squadrons:0),others:B.role==='fighter'?0:B.squadrons,craftId:defCraft});
  const tb=craftTarget(B.skill??bs?.crewRating??30,effB,bonusB);
  const rb=await testOf(tb.target,'Оборона авиакрыла');rolls.push(rb.die);
  const out=dogfightOutcome(ra,rb);
  const killsB=out.bSafe?0:out.killsByA,killsA=out.aSafe?0:out.killsByB;
  lines.push(`${label}: ${ra.roll}/${ta.target}${modsText(ta.mods)} — ${ra.success?`${ra.degrees} ст.`:'провал'}; противник ${rb.roll}/${tb.target}${modsText(tb.mods)} — ${rb.success?`${rb.degrees} ст.`:'провал'}. Сбито: ${killsB} у противника, ${killsA} своих.${out.aSafe?' Атакующие прошли без потерь.':''}${out.bSafe?' Обороняющиеся прошли без потерь.':''}`);
  await applyWingLosses(B,killsB,lines);
  return {lossesA:killsA,kills:killsB};
}

// ---------- торпеды ----------
handlers.torpedo={owner:true,async run({actorId,uid,count,warhead,guidance,spread,skill}){
  const actor=game.actors.get(actorId),s=shipState(actor);
  if(!ownTurn(actor))throw new Error('Сейчас не ход этого корабля.');
  const turn=turnOf(s);
  if(!turn.maneuvered)throw new Error('Сначала манёвр: запуск торпед — часть действия стрельбы.');
  if(turn.noFire||turn.rammed||turn.boarded||s.boarding)throw new Error('В этот ход корабль не может стрелять.');
  const tube=s.components.find(c=>c.uid===uid&&c.weapon?.kind==='torpedo');if(!tube)throw new Error('Торпедный аппарат не найден.');
  if(tube.state!=='ok')throw new Error(`«${tube.name}» не работает.`);
  if(turn.fired.includes(uid))throw new Error('Этот аппарат уже стрелял в этот ход.');
  if(tube.weapon.link&&s.components.some(c=>c.weapon?.link===tube.weapon.link&&turn.fired.includes(c.uid)))throw new Error('Устройство уже стреляло другим профилем.');
  if(!tube.loaded)throw new Error('Аппараты пусты: нужна перезарядка (ход или длительное действие).');
  let n=Math.max(1,Math.min(Number(count)||tube.loaded,tube.loaded));
  let strengthNote='';if(tube.weapon.strengthRoll){const r=await rollF(tube.weapon.strengthRoll);n=Math.min(n,r.total);strengthNote=` Сила залпа ${tube.weapon.strengthRoll}: ${r.total}.`;}
  const g={id:foundry.utils.randomID(),...torpedoSalvo(tube.weapon,{count:n,warhead,guidance:tube.weapon.guidance||guidance,spread}),side:s.side,ownerActorId:actorId,
    skill:Number.isFinite(Number(skill))&&skill!==''&&skill!=null?Number(skill):s.crewRating,launchedRound:C().round};
  tube.loaded-=n;tube.lastLaunch=C().round;turn.fired.push(uid);
  await saveState(actor,s);
  const me=tokenOf(actorId),start=cellOf(me);
  g.rotation=me.rotation;
  const tok=await spawnGroup(g,start,me.rotation,actor);
  const lines=[`${strengthNote.trim()}`,`${tube.name}: запущено ${n} торпед (${WARHEADS[g.warhead].label.toLowerCase()}, ${GUIDANCE[g.guidance].label.toLowerCase()}${g.spread?', веером':''}). Скорость ${g.speed}${g.launchBonus?` +${g.launchBonus} в ход запуска`:''}, дальность ${g.range} ПЕ.`],rolls=[];
  await moveSalvo(g,g.speed+g.launchBonus,lines,rolls,{exclude:[actorId]});
  await chat(`${s.name}: торпедный залп`,lines,rolls,ChatMessage.getSpeaker({actor}));
}};
/** Полёт залпа по прямой: на каждом шаге — корабли в 1 ПЕ (веер — 2 ПЕ), патрули, турели, атака. */
async function moveSalvo(g,steps,lines,rolls,{exclude=[]}={}){
  let pos=cellOf(groupToken(g));const attacked=new Set(exclude);
  const cols=Math.floor(S().width/grid())-1,rows=Math.floor(S().height/grid())-1;
  for(let i=0;i<steps;i++){
    if(g.travelled>=g.range){lines.push('Топливо торпед исчерпано: залп гаснет.');return removeGroup(g);}
    const [dx,dy]=headingVector(g.rotation);pos={x:pos.x+dx,y:pos.y+dy};g.travelled++;
    if(pos.x<0||pos.y<0||pos.x>cols||pos.y>rows){lines.push('Залп ушёл за край карты.');return removeGroup(g);}
    await patrolIntercept(g,pos,lines,rolls);
    if(g.count<=0){lines.push('Все торпеды сбиты патрулём.');return removeGroup(g);}
    const near=shipsNear(pos,g.reach,[...attacked]);
    for(const target of near){
      attacked.add(target.actorId);
      await torpedoAttack(g,target,pos,lines,rolls);
      if(g.count<=0){lines.push('Залп израсходован.');return removeGroup(g);}
    }
  }
  await updateGroup(g);await refreshGroupToken(g,pos);
}
async function torpedoAttack(g,target,pos,lines,rolls){
  const tActor=target.actor,t=shipState(tActor);
  lines.push(`Торпеды в ${cellDistance(pos,cellOf(target))} ПЕ от «${t.name}».`);
  const shot=g.noTurrets?0:await turretFire(t,tActor,{label:'торпед'},lines,rolls);g.count=Math.max(0,g.count-shot);
  if(g.noTurrets)lines.push('Защитные голополя: турели не видят торпед.');
  if(!g.count)return;
  const tt=torpedoTarget(g,g.skill,{countermeasures:!!t.effects.countermeasures});if(hasHolofield(t)){tt.mods.push(['голополе цели',-40]);tt.target-=40;}
  const r=await testOf(tt.target,'Торпеды');rolls.push(r.die);
  const hits=r.success?torpedoHits(g,r.degrees):0;
  lines.push(`Наведение: Дальний бой ${g.skill}${modsText(tt.mods)} = ${tt.target}; бросок ${r.roll} — ${r.success?`попаданий ${hits}`:'промах'}.`);
  if(!hits)return;
  g.count-=hits;
  const launcher=game.actors.get(g.ownerActorId),ls=shipState(launcher);
  const armour=t.base.armour,w=WARHEADS[g.warhead];
  const die=async()=>{const d=await rollF('1d10');rolls.push(d);return d.total;};
  for(let i=0;i<hits;i++){
    const res=await torpedoDamage(g.warhead,armour,die,g.damageOverride);
    const head=`Торпеда ${i+1}: ${res.dice.join('+')}+${(g.damageOverride||w.damage)[2]} = ${res.total}`;
    if(w.boarding){
      if(res.total>armour&&ls){lines.push(`${head} — абордажная команда прорвалась внутрь.`);await raid(ls,target,lines,rolls,{label:'Абордажная торпеда'});}
      else lines.push(`${head} — броня ${armour} выдержала.`);
      continue;
    }
    if(w.virus){
      if(res.total>armour){const cr=(await rollF('3d10')).total,mo=(await rollF('2d10')).total;loseCrewMorale(t,cr,mo);t.effects.virus=true;
        lines.push(`${head} — вирусная бомба: экипаж −${cr}, дух −${mo}. Пока не пройден трудный (−10) тест Командования, потери повторяются каждый ход.`);}
      else lines.push(`${head} — броня ${armour} выдержала.`);
      continue;
    }
    let dmg=res.damage;
    if(res.crit&&!dmg){dmg=1;}
    const hh=applyHullDamage(t,dmg);
    lines.push(`${head}${w.ignoreArmour?' (броня не спасает)':` − броня ${armour}`} → урон ${dmg}${res.crit?', критическое попадание':''}.`);
    if(w.morale&&dmg>=0){const mo=(await rollF(w.morale)).total;loseCrewMorale(t,0,mo);lines.push(`Вихрь: боевой дух −${mo}.`);}
    const crits=[];if(res.crit)crits.push((await rollF('1d5')).total);if(w.fire&&dmg>0)crits.push(5);if(hh.crit)crits.push(hh.crit);
    for(const v of crits){const c=await applyCrit(t,v,{roll:rollF,pick});lines.push(`Крит ${c.value} «${c.name}».`,...c.lines);if(c.destroyed){await finishShip(target,t,c.destroyed,lines);return;}}
    if(t.crew<=0){t.hulk=true;await finishShip(target,t,'hulk',lines);return;}
  }
  lines.push(`${t.name}: прочность ${t.hull}/${t.base.maxHull}, экипаж ${t.crew}%, дух ${t.morale}.`);
  if(S().tokens.get(target.id))await saveState(tActor,t);
}

// ---------- нова-орудия ----------
handlers.nova={owner:true,async run({actorId,uid,targetTokenId}){
  const actor=game.actors.get(actorId),s=shipState(actor);
  if(!ownTurn(actor))throw new Error('Сейчас не ход этого корабля.');
  const turn=turnOf(s);
  if(!turn.maneuvered)throw new Error('Сначала манёвр.');
  if(turn.noFire||turn.rammed||turn.boarded||s.boarding)throw new Error('В этот ход корабль не может стрелять.');
  const gun=s.components.find(c=>c.uid===uid&&c.weapon?.kind==='nova');if(!gun||gun.state!=='ok')throw new Error('Нова-орудие не работает.');
  if(turn.fired.includes(uid))throw new Error('Нова-орудие уже стреляло.');
  if(gun.lastShot!=null&&C().round-gun.lastShot<2)throw new Error('Нова-орудие перезаряжается: стреляет через ход.');
  if(!gun.stock)throw new Error('Снаряды нова-орудия закончились.');
  const block=novaAllowed(s,turn.maneuverMod);if(block)throw new Error(block);
  const target=S().tokens.get(targetTokenId);if(!target)throw new Error('Выберите точку прицеливания: токен корабля или группы (T).');
  const me=tokenOf(actorId),from=cellOf(me),point=cellOf(target),dist=cellDistance(from,point),w=gun.weapon;
  if(arcTo(from,me.rotation,point)!=='prow')throw new Error('Нова-орудие стреляет только в носовой сектор.');
  if(dist<=w.minRange||dist>w.range)throw new Error(`Точка должна быть дальше ${w.minRange} ПЕ и не дальше ${w.range} ПЕ (сейчас ${dist}).`);
  const zr=spaceApi.zoneRange(s,shipState(target.actor));if(zr!=null&&dist>zr)throw new Error(`Туманность: дальность стрельбы не больше ${zr} ПЕ.`);
  const ft=firingTarget(s,null,{...w,range:w.range},dist,{extra:[['наведение нова-орудия',-20]]});
  const lines=[],rolls=[],r=await testOf(ft.target,'Нова');rolls.push(r.die);
  gun.stock--;gun.lastShot=C().round;turn.fired.push(uid);
  lines.push(`${gun.name}: точка в ${dist} ПЕ; экипаж ${s.crewRating}${modsText(ft.mods)} = ${ft.target}; бросок ${r.roll} — ${r.success?`точно (${r.degrees} ст.)`:`мимо на ${r.fail} ст.`}. Снарядов осталось ${gun.stock}.`);
  const blast=r.success?point:novaScatter(from,point,r.fail);
  if(!r.success)lines.push(`Детонация смещена ${r.fail%2===0?'дальше от':'ближе к'} кораблю: клетка (${blast.x}, ${blast.y}).`);
  if(w.overheat&&r.fail>=5){const n=Math.floor(r.fail/5);for(let i=0;i<n;i++){gun.state='damaged';lines.push(`Перегрев систем: критическое попадание по «${gun.name}» — узел повреждён.`);}}
  const victims=shipsNear(blast,1);
  for(const v of victims){
    const t=shipState(v.actor);if(!t)continue;
    const precise=r.success&&r.degrees>=2&&v.id===target.id;
    const n=(await rollF(precise?'1d5+2':'1d5')).total;
    const key=`${roundKey()}:${actorId}`;if(t.shieldState?.key!==key)t.shieldState={key,left:liveStats(t).shields};
    let blocked=0,through=0;const absorbing=Math.min(n,t.shieldState.left);t.shieldState.left-=absorbing;
    const fails=await flickerFails(t,absorbing,lines,rolls);blocked=absorbing-fails;through=n-blocked;
    let dmg=0;const crits=[];
    for(let i=0;i<through;i++){const d=await rollF(w.damage);rolls.push(d);dmg+=d.total;if(novaFury(d.dice?.[0]?.results?.map(x=>x.result)||[]))crits.push(i);}
    const hh=applyHullDamage(t,dmg);
    lines.push(`${t.name}: ${n} попаданий${precise?' (точный выстрел)':''}, щиты поглотили ${blocked}; урон ${dmg} (броня не спасает). Прочность ${t.hull}/${t.base.maxHull}.`);
    if(w.vortex&&through){let mo=0;for(let i=0;i<through;i++)mo+=(await rollF('1d5')).total;loseCrewMorale(t,0,mo);lines.push(`Вихревые боеголовки: боевой дух −${mo}.`);}
    const all=[...crits.map(()=>null),...(hh.crit?[hh.crit]:[])];
    for(const v0 of all){const c=await applyCrit(t,v0??(await rollF('1d5')).total,{roll:rollF,pick});lines.push(`Крит ${c.value} «${c.name}».`,...c.lines);if(c.destroyed){await finishShip(v,t,c.destroyed,lines);break;}}
    if(S().tokens.get(v.id))await saveState(v.actor,t);
  }
  if(!victims.length)lines.push('В 1 ПЕ от точки детонации кораблей нет.');
  await saveState(actor,s);
  await chat(`${s.name}: выстрел нова-орудия`,lines,rolls,ChatMessage.getSpeaker({actor}));
}};

// ---------- одноразовые и переключаемые узлы ----------
handlers.countermeasures={owner:true,async run({actorId}){
  const actor=game.actors.get(actorId),s=shipState(actor);
  if(!ownTurn(actor))throw new Error('Сейчас не ход этого корабля.');
  const c=s.components.find(x=>x.oneShot==='countermeasures'&&x.state==='ok');if(!c)throw new Error('Защитных контрмер нет.');
  if(c.used)throw new Error('Контрмеры уже израсходованы: восстановите их в доке.');
  const n=(await rollF('1d5+1')).total;c.used=true;s.effects.countermeasures=C().round+n;
  await saveState(actor,s);await say(`${s.name}: защитные контрмеры`,[`−20 к стрельбе по кораблю, торпедам −30, на ${n} ход(ов).`]);
}};
handlers.flak={owner:true,async run({actorId,on}){
  const actor=game.actors.get(actorId),s=shipState(actor);
  if(!s.components.some(c=>c.flak&&c.state==='ok'))throw new Error('Флак-турелей нет.');
  s.effects.flak=!!on;await saveState(actor,s);
}};

// ---------- авиакрылья ----------
extendedExtra.prepareSquadrons=async({s,test,lines})=>{
  const auto=s.components.some(c=>c.id==='airMarshalBridge'&&c.state==='ok');
  if(!test.success&&!auto){lines.push('Палубные команды не успели.');return;}
  const out=[];
  for(const b of workingBays(s)){const free=Math.max(0,b.squadrons-(b.out||0)-(b.down||0));const want=Math.min(b.weapon.strength,free);if(want>(b.ready||0)){out.push(`${b.name}: ${want}`);b.ready=want;}}
  if(auto&&!test.success)lines.push('Мостик авиамаршала: подготовка удалась автоматически.');
  lines.push(out.length?`Готовы к вылету — ${out.join('; ')}.`:'Все палубы и так готовы или пусты.');
};
extendedExtra.launchSquadrons=async({actor,s,param,turn})=>{
  turn.extended??=[];if(turn.extended.includes('launchSquadrons'))throw new Error('Вылет уже был в этот ход.');
  const role=param.role,mission=param.mission||({fighter:'intercept',bomber:'strike',assault:'boarding'}[role]);
  if(!ROLE_LABEL[role])throw new Error('Выберите тип эскадрилий.');
  const n=Math.max(1,Number(param.count)||1),esc=role==='fighter'?0:Math.max(0,Number(param.escorts)||0);
  if(readyFor(s,role)<n)throw new Error(`Готово к вылету: ${readyFor(s,role)} (${ROLE_LABEL[role]}). Подготовьте эскадрильи длительным действием.`);
  if(esc&&readyFor(s,'fighter')<n*0+esc)throw new Error('Недостаточно готовых истребителей сопровождения.');
  let guard=null;
  if(mission==='patrol'){const gt=param.guardTokenId?S().tokens.get(param.guardTokenId):tokenOf(actor.id);const gs=shipState(gt?.actor);
    if(!gs||gs.side!==s.side)throw new Error('Патруль охраняет свой или союзный корабль (выделите его целью T).');guard=gt.actorId;}
  const fromBays=takeReady(s,role,n),escortBays=esc?takeReady(s,'fighter',esc):{};
  const firstBay=s.components.find(c=>c.uid===Object.keys(fromBays)[0]);
  const craft=firstBay?.craft,escortCraft=esc?s.components.find(c=>c.uid===Object.keys(escortBays)[0])?.craft:null;
  const speed=Math.min(CRAFT[craft]?.speed||8,esc?CRAFT[escortCraft]?.speed||8:99);
  const penalty=Object.keys(fromBays).some(uid=>s.components.find(c=>c.uid===uid)?.weapon?.launchPenalty)?2:0;
  const g={id:foundry.utils.randomID(),kind:'wing',role,mission,squadrons:n,half:0,craft,escorts:esc,escortCraft,fromBays,escortBays,side:s.side,ownerActorId:actor.id,
    speed,firstMove:Math.max(0,speed-penalty),turnsLeft:mission==='patrol'?null:SORTIE_TURNS[role],guard,skill:Number.isFinite(Number(param.skill))&&param.skill!==''&&param.skill!=null?Number(param.skill):null,
    launchedRound:C().round,moveBudget:Math.max(0,speed-penalty)};
  turn.extended.push('launchSquadrons');
  await saveState(actor,s);
  const me=tokenOf(actor.id),c=cellOf(me);
  const tok=await spawnGroup(g,c,me.rotation,actor);g.turnStart=c;await updateGroup(g);
  await chat(`${s.name}: вылет авиакрыла`,[`${n} эскадр. — ${ROLE_LABEL[role]} («${CRAFT[craft]?.label}»)${esc?`, сопровождение ${esc} («${CRAFT[escortCraft]?.label}»)`:''}; задача — ${({intercept:'перехват',patrol:'боевой патруль',strike:'бомбовый удар',boarding:'высадка'})[mission]}.`,
    mission==='patrol'?'Патруль следует за охраняемым кораблём и атакует вражеские торпеды и самолёты в 5 ПЕ от него.':`Скорость ${speed} ПЕ${penalty?` (в ход взлёта −${penalty})`:''}; перетащите жетон в ход носителя. Запас хода — ${g.turnsLeft} ход(ов).`],[],ChatMessage.getSpeaker({actor}));
};
/** Атаки авиакрыла: перехват (истребители), бомбовый удар, высадка. Выполняются в ход носителя. */
handlers.wing={owner:false,async run({groupId,action,targetTokenId,skill},user){
  const g=groupsOf().find(x=>x.id===groupId);if(!g)throw new Error('Авиакрыло не найдено.');
  const carrier=game.actors.get(g.ownerActorId),cs=shipState(carrier);
  if(!carrier?.testUserPermission(user,'OWNER'))throw new Error('Это не ваше авиакрыло.');
  if(!ownTurn(carrier))throw new Error('Авиакрыло действует в ход своего носителя.');
  if(action==='return'){returnToBays(cs,g.fromBays);returnToBays(cs,g.escortBays);await saveState(carrier,cs);await removeGroup(g);return say(`${cs.name}: авиакрыло вернулось`,['Эскадрильи сели на палубы.']);}
  if(g.attackedRound===C().round)throw new Error('Авиакрыло уже атаковало в этот ход.');
  const gt=groupToken(g),target=S().tokens.get(targetTokenId);if(!target)throw new Error('Выберите цель (T).');
  if(cellDistance(cellOf(gt),cellOf(target))>1)throw new Error('Цель должна быть в 1 ПЕ от авиакрыла.');
  const lines=[],rolls=[],sk=Number.isFinite(Number(skill))&&skill!==''&&skill!=null?Number(skill):g.skill??cs.crewRating;
  g.attackedRound=C().round;
  if(g.role==='fighter'){
    const foe=groupOfToken(target);if(!foe||foe.side===g.side)throw new Error('Истребители атакуют вражеские торпеды и авиакрылья.');
    const res=await dogfight(g,foe,lines,rolls,{carrierState:cs,skill:sk});
    if(foe.kind==='torpedo'){if(foe.count<=0)await removeGroup(foe);else{await updateGroup(foe);await refreshGroupToken(foe);}}
    if(groupsOf().some(x=>x.id===g.id))await applyWingLosses(g,res.lossesA,lines);
    if(groupsOf().some(x=>x.id===g.id))await updateGroup(g);
    return chat(`${cs.name}: перехват`,lines,rolls);
  }
  const t=shipState(target.actor);if(!t||t.side===g.side)throw new Error('Цель — вражеский корабль.');
  await patrolIntercept(g,cellOf(gt),lines,rolls);
  if(!groupsOf().some(x=>x.id===g.id))return chat(`${cs.name}: атака авиакрыла`,lines,rolls);
  const holoCraft=CRAFT[g.craft]?.holo;
  const shot=holoCraft?0:await turretFire(t,target.actor,{escorts:g.escorts,label:'эскадрилий'},lines,rolls);
  if(holoCraft)lines.push('Защитные голополя: турели не видят бомбардировщиков.');
  const holo=hasHolofield(t)?[['голополе цели',-40]]:[];
  const fromEsc=Math.min(shot,g.escorts),fromMain=Math.min(g.squadrons,shot-fromEsc);
  // Сбитые турелями отогнаны в этой атаке: сопровождение гибнет первым.
  const fighting=g.squadrons-fromMain;
  if(fromEsc||fromMain)lines.push(`Турели вывели из атаки: сопровождение ${fromEsc}, ${ROLE_LABEL[g.role]} ${fromMain}.`);
  if(fighting<=0){lines.push('До цели никто не долетел.');}
  else if(g.role==='bomber'){
    const eff=effectiveness(g.craft,'bomber',cs.base.craftBonus||0),bonus=5*Math.max(0,fighting-1);
    const tt=craftTarget(sk,eff,bonus,[['командование корабля',cs.base.command||0],...holo]),r=await testOf(tt.target,'Бомбовый удар');rolls.push(r.die);
    const st=bomberStrike(r,fighting);
    lines.push(`Бомбовый удар: ${r.roll}/${tt.target}${modsText(tt.mods)} — ${r.success?`${r.degrees} ст., попаданий ${st.hits}`:'промах'}.`);
    if(st.hits){let sum=0;for(let i=0;i<st.hits;i++){const d=await rollF('1d10+4');rolls.push(d);sum+=d.total;}
      const arm=bomberArmour(t),dmg=Math.max(0,sum-arm),hh=applyHullDamage(t,dmg);
      lines.push(`Урон ${sum} − броня ${arm} (слабейший участок; щиты не спасают) = ${dmg}. ${t.name}: прочность ${t.hull}/${t.base.maxHull}.`);
      const crits=[];if(st.crit)crits.push((await rollF('1d5')).total);if(hh.crit)crits.push(hh.crit);
      for(const v of crits){const c=await applyCrit(t,v,{roll:rollF,pick});lines.push(`Крит ${c.value} «${c.name}».`,...c.lines);if(c.destroyed){await finishShip(target,t,c.destroyed,lines);break;}}
      if(S().tokens.get(target.id))await saveState(target.actor,t);}
  }else if(g.role==='assault'){
    const eff=effectiveness(g.craft,'assault',cs.base.craftBonus||0),bonus=5*Math.max(0,fighting-1);
    const tt=craftTarget(sk,eff,bonus,holo),r=await testOf(tt.target,'Высадка');rolls.push(r.die);
    const landed=boatsLanded(r,fighting);
    lines.push(`Высадка: ${r.roll}/${tt.target}${modsText(tt.mods)} — ${landed?`приземлилось эскадрилий: ${landed}`:'не удалось'}.`);
    if(landed)await raid(cs,target,lines,rolls,{bonus:10*landed,label:'«Ударил-отступил» с баркасов (без теста Пилотирования)'});
  }
  returnToBays(cs,g.fromBays);returnToBays(cs,g.escortBays);await saveState(carrier,cs);await removeGroup(g);
  lines.push('Авиакрыло возвращается на носитель.');
  await chat(`${cs.name}: атака авиакрыла`,lines,rolls);
}};

// ---------- мины ----------
const minefields=()=>battleOf()?.minefields||[];
async function setMinefields(list){await S().setFlag(MOD,SCENE,{...battleOf(),minefields:list});}
extendedExtra.layMines=async({actor,s,test,lines})=>{
  if(!test.success){lines.push('Мины поставить не удалось.');return;}
  const layer=s.components.find(c=>c.mines&&c.state==='ok');if(!layer.stock){lines.push('Мины закончились.');return;}
  const c=cellOf(tokenOf(actor.id));
  if(minefields().some(f=>cellDistance(f,c)<=MINEFIELD_RADIUS*2))throw new Error('Минные банки не должны перекрываться.');
  layer.stock--;
  const r=MINEFIELD_RADIUS*grid();
  const [dr]=await S().createEmbeddedDocuments('Drawing',[{x:c.x*grid()+grid()/2-r,y:c.y*grid()+grid()/2-r,shape:{type:'e',width:r*2,height:r*2},hidden:true,
    strokeColor:'#c0392b',strokeAlpha:0.6,fillType:1,fillColor:'#c0392b',fillAlpha:0.08,text:'Мины',locked:true}]);
  await setMinefields([...minefields(),{id:foundry.utils.randomID(),x:c.x,y:c.y,side:s.side,owner:actor.id,drawingId:dr.id}]);
  lines.push(`Минная банка поставлена (радиус ${MINEFIELD_RADIUS} ПЕ, видна только ведущему). Осталось банок: ${layer.stock}.`);
};
async function mineAttack(t,shipActor,hits,lines,rolls){
  let sum=0;for(let i=0;i<hits;i++){const d=await rollF('1d10+2');rolls.push(d);sum+=d.total;}
  const left=liveStats(t).shields,blocked=Math.min(left,hits),dmgHits=hits-blocked;
  const kept=sum*(dmgHits/hits||0),dmg=Math.max(0,Math.round(kept)-t.base.armour);
  const hh=applyHullDamage(t,dmg);
  lines.push(`${t.name}: ${hits} мин, щиты поглотили ${blocked}; урон ${dmg} после брони. Прочность ${t.hull}/${t.base.maxHull}.`);
  if(hh.crit){const c=await applyCrit(t,hh.crit,{roll:rollF,pick});lines.push(`Крит ${c.value} «${c.name}».`,...c.lines);}
}
extendedExtra.detonateMines=async({actor,s,test,lines,rolls})=>{
  const me=cellOf(tokenOf(actor.id)),fields=minefields().filter(f=>f.owner===actor.id&&cellDistance(f,me)<=10+MINEFIELD_RADIUS);
  if(!fields.length){lines.push('Своих минных банок в 10 ПЕ нет.');return;}
  lines.push('Корабль выдал себя дистанционным подрывом.');
  if(!test.success)return;
  for(const f of fields){
    for(const tok of shipsNear(f,MINEFIELD_RADIUS+1)){const t=shipState(tok.actor),n=(await rollF('1d10')).total;await mineAttack(t,tok.actor,n,lines,rolls);if(S().tokens.get(tok.id))await saveState(tok.actor,t);}
    await S().drawings.get(f.drawingId)?.delete();
  }
  await setMinefields(minefields().filter(f=>!fields.includes(f)));
};
extendedExtra.activeAugury=async({actor,test,lines,rolls})=>{
  if(!test.success)return;
  const me=cellOf(tokenOf(actor.id)),found=minefields().filter(f=>cellDistance(f,me)<=10+MINEFIELD_RADIUS);
  if(!found.length)return;
  for(const f of found)await S().drawings.get(f.drawingId)?.update({hidden:false});
  lines.push(`Ауспиции обнаружили минные банки: ${found.length}.`);
  const inside=found.find(f=>cellDistance(f,me)<=MINEFIELD_RADIUS);
  if(inside){const s=shipState(actor),n=(await rollF('1d5')).total;lines.push('Корабль внутри банки: мины срабатывают!');await mineAttack(s,actor,n,lines,rolls);}
};

// ---------- прочие длительные действия ----------
extendedExtra.reloadTorpedoes=async({s,test,lines})=>{
  if(!test.success){lines.push('Перезарядить не успели.');return;}
  const done=[];for(const c of s.components.filter(c=>c.weapon?.kind==='torpedo'&&c.state==='ok')){const n=Math.min(c.weapon.strength-c.loaded,c.stock);if(n>0){c.loaded+=n;c.stock-=n;c.lastLaunch=null;done.push(`${c.name}: ${c.loaded}`);}}
  lines.push(done.length?`Аппараты заряжены — ${done.join('; ')}. Можно стрелять в этот ход.`:'Заряжать нечего.');
};
extendedExtra.fireSuppression=async({s,test,lines,param})=>{
  if(!s.components.some(c=>c.category==='bridge'&&c.state==='ok'))throw new Error('Система пожаротушения работает, только пока мостик цел.');
  if(!test.success){lines.push('Огонь не сдаётся.');return;}
  const c=s.components.find(x=>x.state==='fire'&&(!param.component||x.uid===param.component))||s.components.find(x=>x.state==='fire');
  if(c){c.state='ok';lines.push(`Пожар в «${c.name}» потушен.`);}else lines.push('Пожаров нет.');
};
extendedExtra.stopVirus=async({s,test,lines})=>{if(!s.effects.virus){lines.push('Вируса на борту нет.');return;}if(test.success){delete s.effects.virus;lines.push('Выжившие отделены от заражённых: вирус остановлен.');}};
extendedExtra.steerTorpedoes=async({actor,test,lines,param})=>{
  const g=groupsOf().find(x=>x.id===param.groupId&&x.ownerActorId===actor.id&&x.kind==='torpedo'&&x.guidance==='remote');
  if(!g)throw new Error('Выделите свой залп с удалённым управлением (выберите его жетон).');
  if(!test.success){lines.push('Торпеды не ответили на команды.');return;}
  g.rotation=((g.rotation+45*Math.sign(Number(param.turn)||1))%360+360)%360;await updateGroup(g);await groupToken(g)?.update({rotation:g.rotation},{koronusSpace:true});
  lines.push('Залп довернул на 45°.');
};

// ---------- начало хода корабля ----------
turnStartHooks.push(async({combat,actor,s,lines})=>{
  const round=combat.round;
  // Перезарядка торпедных аппаратов занимает полный ход.
  for(const c of s.components.filter(c=>c.weapon?.kind==='torpedo'&&c.state==='ok')){
    if(c.loaded<c.weapon.strength&&c.stock>0&&(c.lastLaunch==null||c.lastLaunch<round-1)){const n=Math.min(c.weapon.strength-c.loaded,c.stock);c.loaded+=n;c.stock-=n;lines.push(`${c.name}: перезаряжено (${c.loaded}).`);}
  }
  if(s.effects.countermeasures&&s.effects.countermeasures<=round){delete s.effects.countermeasures;lines.push('Защитные контрмеры рассеялись.');}
  if(s.effects.virus){const cr=(await rollF('3d10')).total,mo=(await rollF('2d10')).total;loseCrewMorale(s,cr,mo);lines.push(`Вирус: экипаж −${cr}, дух −${mo}. Нужен трудный (−10) тест Командования («Остановить вирус»).`);}
  // Мины реагируют на корабль в банке.
  const me=tokenOf(actor.id);
  if(me)for(const f of minefields().filter(f=>cellDistance(f,cellOf(me))<=MINEFIELD_RADIUS)){
    const target=mineTarget(s.base.space),r=await testOf(target,'Мины');
    if(r.success){const n=(await rollF('1d5+2')).total;lines.push(`Мины (${r.roll}/${target}) атакуют: ${n} шт.`);await mineAttack(s,actor,n,lines,[]);}
    else lines.push(`Корабль в минной банке: мины не сработали (${r.roll}/${target}).`);
  }
  // Свои залпы летят, авиакрылья тратят запас хода, патрули следуют за охраняемым.
  const rolls=[];
  for(const g of groupsOf().filter(g=>g.ownerActorId===actor.id)){
    if(g.kind==='torpedo'){if(g.launchedRound===round)continue;const l=[];await moveSalvo(g,g.speed,l,rolls,{exclude:[]});if(l.length)lines.push(`Торпеды: ${l.join(' ')}`);continue;}
    if(g.mission==='patrol'){const guard=tokenOf(g.guard);if(!guard){lines.push('Охраняемого корабля нет: патруль возвращается.');returnToBays(s,g.fromBays);await removeGroup(g);continue;}
      const c=cellOf(guard);await refreshGroupToken(g,{x:c.x,y:c.y});continue;}
    if(g.launchedRound!==round&&g.turnsLeft!=null){g.turnsLeft--;
      if(g.turnsLeft<=0){lines.push(`${groupName(g)}: топливо и воздух на исходе — возврат на носитель.`);returnToBays(s,g.fromBays);returnToBays(s,g.escortBays);await removeGroup(g);continue;}}
    const t=groupToken(g);if(t){g.turnStart=cellOf(t);g.moveBudget=g.launchedRound===round?g.firstMove:g.speed;}
    await updateGroup(g);
  }
});

// ---------- итоги: жетоны групп и мины уходят с карты ----------
finishHooks.push(async({report})=>{
  const list=groupsOf(),back=new Map();
  for(const g of list.filter(g=>g.kind==='wing')){(back.get(g.ownerActorId)||back.set(g.ownerActorId,[]).get(g.ownerActorId)).push(g);}
  for(const [aid,gs] of back){const a=game.actors.get(aid),s=shipState(a);if(!s)continue;for(const g of gs){returnToBays(s,g.fromBays);returnToBays(s,g.escortBays);}await a.setFlag(MOD,'spaceShip',s);}
  for(const g of list){await groupToken(g)?.delete();await game.actors.get(g.actorId)?.delete();}
  for(const f of minefields())await S().drawings.get(f.drawingId)?.delete();
  if(list.length)report.push(`Залпов и авиакрыльев снято с карты: ${list.length}.`);
});

// ---------- перемещение авиакрыльев перетаскиванием ----------
import {inSceneSync} from '../core/scene-context.mjs';
Hooks.on('preUpdateToken',(doc,changes,options,userId)=>inSceneSync(doc.parent,()=>craftDragCheck(doc,changes,options,userId)));
function craftDragCheck(doc,changes,options,userId){
  if(options?.koronusSpace)return;
  const id=doc.actor?.getFlag(MOD,ORD);if(!id||!('x' in changes||'y' in changes||'rotation' in changes))return;
  const user=game.users.get(userId);if(user?.isGM)return;
  const g=groupsOf(doc.parent).find(x=>x.id===id);
  const warn=m=>{if(userId===game.user.id)ui.notifications.warn(m);return false;};
  if(!g||g.kind==='torpedo')return warn('Торпеды летят сами по прямой.');
  if(g.mission==='patrol')return warn('Патруль держится рядом с охраняемым кораблём.');
  const c=C();if(!c?.started||c.combatant?.actorId!==g.ownerActorId)return warn('Авиакрыло движется в ход своего носителя.');
  const size=doc.parent.grid.size,to={x:Math.round((changes.x??doc.x)/size),y:Math.round((changes.y??doc.y)/size)};
  const from=g.turnStart||{x:Math.round(doc.x/size),y:Math.round(doc.y/size)};
  if(cellDistance(from,to)>(g.moveBudget??g.speed))return warn(`Авиакрыло пролетает не больше ${g.moveBudget??g.speed} ПЕ за ход.`);
}

export {CRAFT,ROLE_LABEL,WARHEADS,GUIDANCE,readyFor};
