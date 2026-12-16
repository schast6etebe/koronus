// Автоматика психосил «Руководства по силам Варпа»: урон, состояния, бонусы союзникам, зоны на сцене.
// Вызывается из finishPower (psychic/runtime.mjs) после успешного сотворения; работает у ведущего.
import {NAVIS_POWER_IDS} from './navis-powers.mjs';
import {effectiveStat,tokenDocument,worldTime} from '../features/model.mjs';
import {featureCheck} from '../features/runtime.mjs';
import {condition,hasCondition} from '../weapons/states.mjs';
import {center,scale,sightBlocked} from '../play/geometry.mjs';
import {activeCombat} from '../play/mode.mjs';
import {isUntouchable,mindtrapPunish} from '../talents/alt-ranks.mjs';
const MOD='koronus';

// ---------- формулы ----------
const MATH={floor:Math.floor,ceil:Math.ceil,min:Math.min,max:Math.max};
function arith(s){
  if(!/^[\d+\-*/().,\s]*(?:(?:floor|ceil|min|max)[\d+\-*/().,\s]*)*$/.test(s))throw Error(`Неверная формула: ${s}`);
  return Function('floor','ceil','min','max',`return (${s||0});`)(MATH.floor,MATH.ceil,MATH.min,MATH.max);
}
/** Значение формулы: переменные (PR, DOS…), функции floor/ceil/min/max и кости NdM. */
export async function amount(expr,env={},log=null){
  if(expr==null||expr==='')return 0;
  let s=String(expr);
  for(const [k,v] of Object.entries(env))s=s.replace(new RegExp(`(?<![A-Za-z])${k}(?=d\\d|[^A-Za-z]|$)`,'g'),String(Number(v)||0));
  s=s.replace(/(floor|ceil)\(([^()]*)\)d(\d+)/g,(m,f,inner,die)=>`${MATH[f](arith(inner))}d${die}`);
  const dice=[...s.matchAll(/(\d*)d(\d+)/g)];
  for(const m of dice){const n=Number(m[1]===''?1:m[1]);let v=0;
    if(n>0){const r=log?await log.roll(`${n}d${m[2]}`):{total:n*Math.ceil(Number(m[2])/2)};v=Number(r.total)||0;}
    s=s.replace(m[0],String(v));}
  return Math.trunc(arith(s));
}
const isMachineOrDaemon=actor=>Array.from(actor?.items||[]).some(i=>/^(демон|машина|неживой|неприкасаем)/i.test(String(i.name||'')))||/демон/i.test(String(actor?.system?.bio?.race||''));
export const isDaemonActor=actor=>Array.from(actor?.items||[]).some(i=>/^демон/i.test(String(i.name||'')))||/демон/i.test(String(actor?.system?.bio?.race||''));
const asToken=d=>d?(d.documentName==='Token'||(d.actor&&'x' in d&&d.parent)?d:d.token||tokenDocument(d)||null):null;
const meters=(a,b,scene)=>Math.hypot(a.x-b.x,a.y-b.y)/scale(scene);

// ---------- зоны ----------
/** Цели зоны у ведущего: точка (c.zonePoint), цель (c.target) или сам псайкер. */
export async function zoneTargets(a,p,pr,c={}){
  const z=p.zone,src=tokenDocument(a),scene=src?.parent;if(!z||!scene)return [];
  const env={PR:pr,DOS:0},radius=await amount(z.radius,env);
  let origin=center(src);
  if(z.center==='point'){if(!c.zonePoint)throw Error('Выберите точку на сцене.');origin=c.zonePoint;
    if(z.range){const max=await amount(z.range,env),d=meters(center(src),origin,scene);if(d>max+0.01)throw Error(`Точка дальше ${max} м (${d.toFixed(1)} м).`);}}
  if(z.center==='target'){const t=c.target?await fromUuid(c.target):null,tok=asToken(t);if(!tok)throw Error('Отметьте цель (T) — центр взрыва.');origin=center(tok);}
  return Array.from(scene.tokens||[]).filter(t=>t.actor&&!t.hidden&&(!z.excludeSelf||t.id!==src.id)
    &&meters(origin,center(t),scene)<=radius+0.01&&(z.center==='self'||!sightBlocked(src,t))
    &&(!z.living||!isMachineOrDaemon(t.actor))&&(!z.nonDaemon||!isDaemonActor(t.actor))
    &&(!z.allies||t.disposition===src.disposition)).map(t=>t.uuid);
}
async function drawZone(a,p,pr,dos,c,event){
  const z=p.zone,src=tokenDocument(a),scene=src?.parent;if(!z||!scene?.createEmbeddedDocuments)return;
  let origin=center(src);if(z.center==='point'&&c.zonePoint)origin=c.zonePoint;
  if(z.center==='target'&&c.target){const t=await fromUuid(c.target).catch(()=>null),tok=asToken(t);if(tok)origin=center(tok);}
  const radius=await amount(z.radius,{PR:pr,DOS:dos});
  await scene.createEmbeddedDocuments('MeasuredTemplate',[{t:'circle',x:origin.x,y:origin.y,distance:radius,fillColor:z.allies?'#d8b44a':'#5aa0d8',borderColor:z.allies?'#d8b44a':'#5aa0d8',
    flags:{[MOD]:{psychicArea:{event,combatId:activeCombat()?.id||null,round:activeCombat()?.round??null,turn:activeCombat()?.turn??null,sustained:!!p.sustain,castEvent:event}}}}]);
}

// ---------- применение ----------
async function addFatigue(t,n){if(n>0)await t.update({'system.fatigue.value':(Number(t.system.fatigue?.value)||0)+n});}
async function addPath(t,path,n){if(!n)return;const cur=Number(path.split('.').reduce((v,k)=>v?.[k],t))||0;await t.update({[path]:cur+n});}
async function addCorruption(t,n,log){if(!(n>0))return;const before=Number(t.system.corruption)||0;await t.update({'system.corruption':before+n});
  const {observeCorruption}=await import('../corruption/runtime.mjs');await observeCorruption(t,before,before+n);log.lines.push(`${t.name}: +${n} порчи.`);}
async function evalEffects(list,env,log){
  const out=[];for(const e of list||[]){const x={...e};if(x.value!=null&&typeof x.value==='string')x.value=x.value==='WP'?env.WP:await amount(x.value,env,log);out.push(x);}return out;
}
async function dealDamage(ctx,t,pair,spec,env){
  const {a,log,event,harm}=ctx;
  let formula=String(await amount(spec.f,env,log));
  if(spec.wpForTB){const wpb=effectiveStat(t,'wp').bonus;formula=String(Math.max(0,Number(formula)-wpb));log.lines.push(`${t.name}: урон уменьшен на бонус СВ ${wpb}.`);}
  const opts={pair,damageType:spec.type||'Энергетический',penetration:await amount(spec.pen||0,env,log),ignoreArmor:!!spec.noArmor||!!spec.wpForTB,ignoreToughness:!!spec.noTB||!!spec.wpForTB,traits:spec.traits||[],hitZone:spec.zone||undefined,dodgeModifier:await amount(spec.dodgeMod||0,env,log)};
  if(spec.dodgeMod&&opts.dodgeModifier)log.lines.push(`${t.name}: ${opts.dodgeModifier} к уклонению.`);
  const before=Number(t.system.wounds?.value)||0;
  const dodge=spec.dodge&&!ctx.c.noDodge;
  if(dodge){try{await harm(a,t,formula,log,`${event}:${t.uuid}:${ctx.hit++}`,{...opts,defense:'dodge'});}
    catch(e){log.lines.push(`${t.name}: уклониться нельзя (${e.message}).`);await harm(a,t,formula,log,`${event}:${t.uuid}:${ctx.hit++}`,{...opts,defense:'none'});}}
  else await harm(a,t,formula,log,`${event}:${t.uuid}:${ctx.hit++}`,{...opts,defense:'none'});
  return Math.max(0,before-(Number(t.system.wounds?.value)||0));
}
async function applySpec(ctx,t,pair,spec,env){
  const {a,log,cast,addPsychicSession}=ctx;if(!spec)return;
  let lost=0;
  if(spec.dmg)lost=await dealDamage(ctx,t,pair,spec.dmg,env);
  if(spec.insanityFromDamage&&lost>0){const n=Math.max(0,lost-effectiveStat(t,'wp').bonus);if(n){await addPath(t,'system.insanity',n);log.lines.push(`${t.name}: +${n} безумия.`);}
    if((Number(t.system.wounds?.value)||0)<0){const r=await featureCheck(t,{stat:'wp',purpose:'psychicSave'},log,{label:`${t.name}: тест СВ — иначе голова взрывается`});if(!r.success){await condition(t,'dead');log.lines.push(`${t.name}: голова взрывается.`);}}}
  if(spec.onHit&&lost>0)await saveOrFail(ctx,t,pair,spec.onHit,env);
  if(spec.fatigue){const n=await amount(spec.fatigue,env,log);await addFatigue(t,n);if(n)log.lines.push(`${t.name}: +${n} усталости.`);}
  if(spec.removeFatigue){const cur=Number(t.system.fatigue?.value)||0,n=Math.min(cur,await amount(spec.removeFatigue,env,log));if(n){await t.update({'system.fatigue.value':cur-n});log.lines.push(`${t.name}: снято ${n} ур. усталости.`);}}
  if(spec.stun){const n=await amount(spec.stun,env,log);await condition(t,'stunned',n);log.lines.push(`${t.name}: оглушён на ${n} раунд.`);}
  const sess=[];
  if(spec.cond){if(ctx.p.sustain&&spec.cond!=='prone'){sess.push({type:'condition',status:spec.cond});log.lines.push(`${t.name}: «${spec.cond}», пока поддерживается приём.`);}
    else{await condition(t,spec.cond);log.lines.push(`${t.name}: состояние «${spec.cond}».`);}}
  if(spec.insanity){const n=await amount(spec.insanity,env,log);await addPath(t,'system.insanity',n);log.lines.push(`${t.name}: +${n} безумия.`);}
  if(spec.corruption)await addCorruption(t,await amount(spec.corruption,env,log),log);
  if(spec.frenzy){const n=await amount(spec.frenzy,env,log);await addPsychicSession(t,{...cast,id:cast.id+':frenzy'},[{type:'frenzy'}],{end:worldTime()+n*6,name:'Неистовство'});log.lines.push(`${t.name} впадает в неистовство на ${n} раунд.`);}
  if(spec.heal){const n=await amount(spec.heal,env,log),max=Number(t.system.wounds?.max)||0,cur=Number(t.system.wounds?.value)||0,healed=Math.max(0,Math.min(n,max-cur));
    if(healed){await t.update({'system.wounds.value':cur+healed});log.lines.push(`${t.name}: вылечено ${healed}.`);}
    if(spec.healCorruption&&healed)await addCorruption(t,healed,log);}
  if(spec.mods?.length){let eff=await evalEffects(spec.mods,env,log);
    // Страх перед псайкером: тест страха сразу, отметка до конца сцены.
    for(const f of eff.filter(e=>e.type==='psychicFear')){const {fearTest}=await import('../combat/fear.mjs');await fearTest(t,{level:Number(f.value)||1,sourceKey:'psy:'+ctx.event,sourceToken:tokenDocument(a)?.uuid||null},log);
      log.lines.push(`${t.name}: до конца сцены ${a.name} для него — Страх (${f.value}).`);}
    // «Не ниже СВ псайкера»: прибавка до значения СВ псайкера в нужных тестах.
    eff=eff.filter(e=>e.type!=='psychicFear').map(e=>{if(e.type!=='attributeFloor')return e;const have=effectiveStat(t,e.stat).value,up=Math.max(0,(Number(e.value)||0)-have);
      return up?{type:'modifier',stat:e.stat,value:up,conditions:e.conditions,stackableWithOthers:true}:null;}).filter(Boolean);
    if(eff.length)log.lines.push(`${t.name}: ${eff.map(describe).join(', ')}.`);sess.push(...eff);}
  if(sess.length){if(t.uuid===a.uuid)ctx.ownExtra.push(...sess);else await addPsychicSession(t,cast,sess,spec.sessionScene?{end:worldTime()+3600}:{});}
  if(spec.selfFatigue){await addFatigue(a,await amount(spec.selfFatigue,env,log));log.lines.push(`${a.name}: +1 усталость (${t.name} устоял).`);}
  if(spec.vanishTarget){const n=await amount(spec.vanishTarget,env,log);await vanish(t,n,spec.returnSave);log.lines.push(`${t.name} вырван из времени на ${n} раунд.`);}
  if(spec.note)log.lines.push(`${t.name}: ${spec.note}.`);
}
async function saveOrFail(ctx,t,pair,spec,env){
  const {log}=ctx;const mod=await amount(spec.save?.mod||0,env,log);
  const st=spec.save?.stat||'t',r=await featureCheck(t,{stat:st,purpose:st==='wp'?'psychicOpposed':'psychicSave',targetUuid:ctx.a.uuid},log,{modifier:mod,label:`${t.name}: тест ${({t:'Выносливости',wp:'Силы воли',ag:'Ловкости'})[spec.save?.stat||'t']}${mod?` ${mod>0?'+':''}${mod}`:''}`});
  if(!r.success)await applySpec(ctx,t,pair,spec.fail,env);
  return r;
}
const STAT_RU={ws:'Ближний бой',bs:'Дальний бой',s:'Сила',t:'Выносливость',ag:'Ловкость',int:'Интеллект',per:'Восприятие',wp:'Сила воли',fel:'Товарищество'};
function describe(e){
  if(e.type==='modifier')return `${e.value>0?'+':''}${e.value} к ${e.stat?STAT_RU[e.stat]:e.skill==='*'?'всем тестам':e.skill}`;
  if(e.type==='opposedPenalty')return `${e.value} к атакам по цели`;
  if(e.type==='armorAdd')return `+${e.value} к броне`;
  if(e.type==='psychicFear')return `страх (${e.value}) перед псайкером`;
  if(e.type==='protection')return `защита от ${e.hazards.join(', ')}`;
  return e.type;
}
async function vanish(t,rounds,save){
  const tok=tokenDocument(t);if(tok)await tok.update({hidden:true});
  await t.setFlag(MOD,'psyVanish',{tokenUuid:tok?.uuid||null,combatId:activeCombat()?.id||null,returnRound:(activeCombat()?.round||0)+rounds,save:save||null});
}
async function makeWeapon(ctx,spec,env){
  const {a,cast,event,p}=ctx,{record}=await import('../weapons/runtime.mjs'),{newWeapon}=await import('../character/scripts/combat.mjs');
  const data=record(a),w=newWeapon('psy-'+event,spec.kind||'melee');
  Object.assign(w,{id:'psy-'+event,name:spec.name,damage:String(spec.damage).replace(/\bPR\b/g,String(env.PR)),
    penetration:await amount(spec.penetration||0,env),damageType:spec.damageType||'Энергетический',traits:spec.traits||[],warp:true,carried:true,equipped:true,hands:1,psychicCast:event,psychicWeapon:true,trained:true,
    ignoreArmor:!!spec.ignoreArmor,ignoreToughness:!!spec.ignoreToughness,notes:spec.notes||`Создано приёмом «${p.name}».`});
  data.weapons=data.weapons.filter(x=>x.id!==w.id);data.weapons.push(w);await a.setFlag(MOD,'combatData',data);cast.weaponId=w.id;
  ctx.log.lines.push(`«${spec.name}» добавлено во вкладку «Снаряжение» (урон ${w.damage}, ББ ${w.penetration}); атака — обычной кнопкой.`);
}

/** Точка входа из finishPower. Возвращает эффекты на псайкера и флаг сохранения приёма. */
export async function applyNavis(ctx){
  const {a,p,pr,r,log,c,event}=ctx,spec=p.auto;if(!spec)return {own:[]};
  ctx.hit=0;ctx.ownExtra=[];
  const env0={PR:pr,DOS:r.degrees||0,WPB:effectiveStat(a,'wp').bonus,PERB:effectiveStat(a,'per').bonus,WP:effectiveStat(a,'wp').value};
  if(spec.roll)env0.ROLL=await amount(spec.roll,env0,log);
  if(p.zone)await drawZone(a,p,pr,env0.DOS,c,event);
  let pairs=[...(ctx.accepted||[])];
  // Зона вокруг псайкера: союзники/все в радиусе — у ведущего.
  if(p.zone?.center==='self'&&tokenDocument(a)?.parent){const src=tokenDocument(a);const ids=await zoneTargets(a,{...p,zone:{...p.zone,radius:String(await amount(p.zone.radius,env0))}},pr,c);
    pairs=[];for(const id of ids){const tok=await fromUuid(id);if(tok?.actor)pairs.push({source:{actor:a,token:src},target:{actor:tok.actor,token:tok},spatial:{}});}
    if(!p.zone.excludeSelf&&src&&!pairs.some(x=>x.target.actor.uuid===a.uuid))pairs.unshift({source:{actor:a,token:src},target:{actor:a,token:src},spatial:{}});}
  pairs=pairs.filter(x=>{const u=x.target.actor!==a&&isUntouchable(x.target.actor);if(u&&!ctx.accepted?.includes?.(x))log.lines.push(`${x.target.actor.name}: неприкасаемый — сила не действует на него.`);return !u;});
  if(spec.allies&&!spec.includeSelf)pairs=pairs.filter(x=>x.target.actor.uuid!==a.uuid);
  if(spec.living)pairs=pairs.filter(x=>{const bad=isMachineOrDaemon(x.target.actor);if(bad)log.lines.push(`${x.target.actor.name}: приём не действует на машины, демонов и неживых.`);return !bad;});
  if(spec.minInt)pairs=pairs.filter(x=>{const ok=effectiveStat(x.target.actor,'int').value>=spec.minInt;if(!ok)log.lines.push(`${x.target.actor.name}: Интеллект ниже ${spec.minInt} — приём не действует.`);return ok;});
  if(spec.maxTargets){const n=await amount(spec.maxTargets,env0,log);if(pairs.length>n){log.lines.push(`Целей больше допустимого (${n}): лишние пропущены.`);pairs=pairs.slice(0,n);}}
  const own=[...(await evalEffects(spec.selfMods,env0,log))].map(e=>{if(!e.againstTarget)return e;const {againstTarget,...rest}=e;if(pairs[0])log.lines.push(`Бонус рассчитан на тесты против ${pairs[0].target.actor.name}: ведущий снимает приём после такого теста.`);return rest;});
  if(spec.selfRounds&&own.length)ctx.cast.end=worldTime()+6*spec.selfRounds;
  if(spec.info)log.lines.push(INFO[spec.info]?.(env0,r)||'Сведения сообщает ведущий.');
  if(spec.weapon)await makeWeapon(ctx,spec.weapon,env0);
  if(spec.selfInsanity){const n=await amount(spec.selfInsanity,env0,log);await addPath(a,'system.insanity',n);log.lines.push(`${a.name}: +${n} безумия.`);}
  if(spec.selfCorruption)await addCorruption(a,await amount(spec.selfCorruption,env0,log),log);
  if(spec.vanish){await vanish(a,1,null);log.lines.push(`${a.name} исчезает из реальности до начала своего следующего хода.`);}
  if(spec.bolts){const n=Math.min(await amount(spec.bolts.count,env0,log),await amount(spec.bolts.max,env0,log));
    log.lines.push(`Разрядов: ${n}.`);if(!pairs.length)log.lines.push('Целей нет.');
    for(let i=0;i<n&&pairs.length;i++){const pair=pairs[i%pairs.length],t=pair.target.actor,env={...env0,FAT:Number(t.system.fatigue?.value)||0};
      const lost=await dealDamage(ctx,t,pair,spec.dmg,env);if(spec.onHit&&lost>0)await saveOrFail(ctx,t,pair,spec.onHit,env);}
  }else for(const pair of pairs){
    const t=pair.target.actor,env={...env0,FAT:Number(t.system.fatigue?.value)||0};
    if(spec.opposed){const res=await featureCheck(t,{stat:spec.opposed,purpose:'psychicOpposed',targetUuid:a.uuid},log,{modifier:await amount(spec.targetMod||0,env,log),label:`${t.name}: сопротивление (СВ)`});
      const win=r.success&&(!res.success||r.degrees>res.degrees);env.MARGIN=win?Math.max(0,r.degrees-(res.success?res.degrees:0)):0;env.TDF=res.success?0:res.degrees;
      log.lines.push(`${t.name}: ${win?'психосила преодолела сопротивление':'устоял'}.`);if(!win)await mindtrapPunish(t,a,log);await applySpec(ctx,t,pair,win?spec.win:spec.lose,env);continue;}
    if(spec.willingChoice){await applySpec(ctx,t,pair,c.willing===false?null:spec.willing,env);if(c.willing===false)await saveOrFail(ctx,t,pair,spec.unwilling,env);continue;}
    if(spec.save){await saveOrFail(ctx,t,pair,{save:spec.save,fail:spec.fail},env);continue;}
    await applySpec(ctx,t,pair,{dmg:spec.dmg,onHit:spec.onHit,fatigue:spec.fatigue,stun:spec.stun,cond:spec.cond,mods:spec.mods,removeFatigue:spec.removeFatigue,heal:spec.heal,healCorruption:spec.healCorruption,
      frenzy:spec.frenzy,insanity:spec.insanity,corruption:spec.corruption,vanishTarget:spec.vanishTarget,returnSave:spec.returnSave,insanityFromDamage:spec.insanityFromDamage,sessionScene:spec.sessionScene},env);
    if(spec.vanishTarget)await t.setFlag(MOD,'psyVanish',{...t.getFlag(MOD,'psyVanish'),save:spec.returnSave||null});
  }
  if(spec.note)log.lines.push(spec.note);
  if(spec.note3&&env0.DOS>=3)log.lines.push(spec.note3);
  if(spec.breakFree)log.lines.push(`В начале своего хода цель может освободиться тестом ${spec.breakFree==='wp'?'Силы воли':''} (кнопка «Освободиться» — ведущий снимает приём при успехе).`);
  if(spec.perRound)ctx.cast.perRound=spec.perRound;
  own.push(...ctx.ownExtra);
  return {own,persist:!!(p.sustain||spec.weapon||own.length&&spec.selfRounds)};
}
const INFO={
  questWarmth:(e,r)=>`Поиск разумов в ${2*e.PR} ПЕ: ${r.degrees>=3?'направление, расстояние, число и раса':r.degrees>=1?'направление, расстояние и примерное число':'направление и расстояние'} — сообщает ведущий.`,
  warpLens:e=>`Видение места в ${e.PR} км. Ведущий тайно бросает 1к10+${e.PR}: через столько минут видение может исказиться.`,
  trail:(e,r)=>`Выслеживание корабля по следу не старше ${e.PERB+r.degrees} мес.`,
  voidWatch:e=>`Все объекты в ${10*e.PR} ПЕ обнаружены; скрыться — трудный (−30) тест Обмана.`,
};
export const isNavisPower=id=>NAVIS_POWER_IDS.has(id);

// ---------- обслуживание: возвращение из «изгнания», расход за раунд, зоны ----------
const isMain=()=>{const gm=globalThis.game?.users?.activeGM;return gm?.id===globalThis.game?.user?.id;};
globalThis.Hooks?.on?.('updateCombat',(combat,changes)=>{
  if(!isMain()||!('round' in changes||'turn' in changes))return;
  void (async()=>{
    for(const scene of game.scenes||[]){const old=Array.from(scene.templates||[]).filter(t=>{const f=t.getFlag?.(MOD,'psychicArea');return f&&!f.sustained&&(f.combatId!==combat.id||f.round!==combat.round||f.turn!==combat.turn);}).map(t=>t.id);
      if(old.length)await scene.deleteEmbeddedDocuments('MeasuredTemplate',old);}
    if(!('round' in changes))return;
    const {activeCasts}=await import('./model.mjs');
    for(const actor of game.actors||[]){
      const v=actor.getFlag?.(MOD,'psyVanish');
      if(v&&combat.round>=v.returnRound){const tok=v.tokenUuid?await fromUuid(v.tokenUuid).catch(()=>null):null;if(tok)await tok.update({hidden:false});await actor.setFlag(MOD,'psyVanish',null);
        const lines=[`${actor.name} возвращается в реальность.`];
        if(v.save){const {createEventLog}=await import('../weapons/runtime.mjs'),log=createEventLog(),r=await featureCheck(actor,{stat:v.save.stat||'wp',purpose:'psychicSave'},log,{label:`${actor.name}: тест СВ`});
          if(!r.success&&v.save.fail?.insanity){const n=await amount(v.save.fail.insanity,{},log);await addPath(actor,'system.insanity',n);log.lines.push(`+${n} безумия.`);}lines.push(...log.lines);}
        await ChatMessage.create({speaker:ChatMessage.getSpeaker({actor}),content:lines.map(l=>`<p>${foundry.utils.escapeHTML(l)}</p>`).join('')});}
      for(const cast of activeCasts(actor).filter(x=>x.perRound&&isNavisPower(x.powerId))){
        if(cast.perRound.fatigue)await addFatigue(actor,cast.perRound.fatigue);
        if(cast.perRound.corruption){const before=Number(actor.system.corruption)||0;await actor.update({'system.corruption':before+cast.perRound.corruption});
          const {observeCorruption}=await import('../corruption/runtime.mjs');await observeCorruption(actor,before,before+cast.perRound.corruption);}
        await ChatMessage.create({speaker:ChatMessage.getSpeaker({actor}),content:`<p>${foundry.utils.escapeHTML(cast.name||'Приём')}: поддержание — ${cast.perRound.fatigue?`+${cast.perRound.fatigue} усталость`:''}${cast.perRound.corruption?`+${cast.perRound.corruption} порча`:''}.</p>`});}
    }
  })().catch(console.error);
});
