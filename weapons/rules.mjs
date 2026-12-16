import {requireRulings,stacksOf,twinFlame} from './registry.mjs';
import {test,location,burst} from '../core/rules.mjs';
import {compileDamageFormula,weaponModifier} from '../character/scripts/combat.mjs';
import {effectiveWeapon,upgradeHasScope,upgradeIgnoresDarkness} from './upgrades.mjs';
export const cap=(n,a,b)=>Math.min(b,Math.max(a,Number(n)||0));
export function properties(w,c={}){
 return requireRulings({...w,trained:c.trained??w.trained});
}
export function attackProfile(w,c={}){const p=properties(w,c),hybrid=p.has('flame')&&p.has('blast');return {hybrid,cone:p.has('flame')&&!hybrid,projectile:!p.has('flame')||hybrid,damageType:hybrid?'Энергетический':w.damageType};}
export function distanceBand(w,d){
 w=effectiveWeapon(w);
 const r=w.range;
 return d<=(r/2<3?1:2)?'point':d<r/2?'short':d>3*r?'extreme':d>2*r?'long':'normal';
}
export function effectiveBand(w,c={}){if((c.scope||upgradeHasScope(w))&&c.aim>=20&&['long','extreme'].includes(distanceBand(w,c.distance)))return 'normal';const band=distanceBand(w,c.distance);if(w.gyroStabilized&&band==='extreme')return 'long';const bands=['point','short','normal','long','extreme'];return bands[Math.min(4,bands.indexOf(distanceBand(w,c.distance))+(c.rangeShift||0))];}
export function attackModifier(w,c={}){
 w=effectiveWeapon(w);
 const p=properties(w,c);let n=weaponModifier(w)+(Number(c.modifier)||0);
 if(w.kind==='ranged'){
  n+=w.mode==='auto'?20:w.mode==='semi'?10:0;
  if(!p.has('inaccurate'))n+=Number(c.aim)||0;
  if(p.has('accurate')&&!p.has('inaccurate')&&c.aim>0)n+=10*Math.max(1,stacksOf(w,'accurate'));
  if(p.has('twinLinked'))n+=Math.min(60,20*Math.max(1,stacksOf(w,'twinLinked')));
  const band=effectiveBand(w,c);n+=c.ignoreLongRange&&['long','extreme'].includes(band)?0:({point:30,short:10,long:-10,extreme:-30}[band]||0);
  if(w.weaponClass==='Тяжёлое'&&!c.braced&&!w.braced)n-=w.gyroStabilized?20:30;
  if(w.oneHandedBasic&&['Основное','Basic'].includes(w.weaponClass)&&!(w.upgrades||[]).includes('blackPistolGrip'))n-=20; // 0.116.0: лёгкое оружие одной рукой
  if(c.smoke&&!c.ignoreSmoke)n-=20;
 }else{
  n+=Number(c.aim)||0;
  n+=({poor:-10,good:5,best:10}[w.quality]||0);
  if(p.has('defensive'))n-=10;
 }
 if(c.trained===false)n-=20;
 if(c.calledZone)n+=Number.isFinite(Number(c.calledShotPenalty))?Number(c.calledShotPenalty):-20;
 if(c.targetRunning&&!(w.kind==='ranged'&&c.ignoreRunningTarget))n+=w.kind==='ranged'?-20:20;
 if(c.targetRunning&&c.targetHard&&w.kind==='ranged'&&!c.ignoreRunningTarget)n-=20;
 if(c.darkness===true&&!c.ignoreDarkness&&!upgradeIgnoresDarkness(w))n-=w.kind==='ranged'?30:c.blindFighting?10:20;
 if(c.fatigue)n-=10;if(c.targetStunned)n+=20;
 return cap(n,-100,100);
}
export function ammoCost(w,c={}){
 if(w.natural||w.selfRecharging)return 0;
 if(w.id==='talent-luminen-blast')return 0;
 const p=properties(w,c),rate=w.mode==='auto'?w.shots.auto:w.mode==='semi'?w.shots.semi:1;
 return w.kind==='melee'?0:rate*(p.has('twinLinked')?1+Math.max(1,stacksOf(w,'twinLinked')):1)*(p.has('storm')?2**Math.max(1,stacksOf(w,'storm')):1);
}
/** Reload units are half actions. This field was labelled only 'actions' in 0.2.0. */
export function reloadCost(w){const p=properties(w);return Math.max(1,Math.ceil(w.reload*(p.has('twinLinked')?1+Math.max(1,stacksOf(w,'twinLinked')):1)/(p.has('customised')?2:1)));}
export function readiness(w,c={}){
 w=effectiveWeapon(w);
 const p=properties(w,c);
 if(p.has('tearing')&&!/\d+d\d+/i.test(w.damage))throw new Error('Разрывающее требует кубиков в формуле урона.');
 if(!w.carried||(!w.equipped&&w.weaponClass!=='Метательное'))throw new Error('Оружие должно быть при персонаже; неметательное оружие нужно взять в руки.');
 if(w.destroyed)throw new Error('Оружие уничтожено.');
 if(w.jammed)throw new Error('Оружие заклинило: устраните осечку, затем перезарядите.');
 if(w.cooldown>0)throw new Error(`Оружие ${w.cooldownKind==='overheat'?'перегрето':'заряжается'}: ${w.cooldown} раунд(а).`);
 if(w.reloadRemaining>0)throw new Error('Завершите перезарядку.');
 if(w.needsDamageType)throw new Error('Тип урона не указан в переводе. Выберите его с ГМ и сохраните карточку оружия.');
 if(w.kind==='ranged'){
  if(w.minRange&&c.distance!=null&&Number(c.distance)<w.minRange)throw new Error(`Минимальная дальность оружия: ${w.minRange} м.`);
  if(w.needsAmmoProfile)throw new Error('Укажите профиль боеприпаса или особого эффекта в карточке оружия.');
  if(!w.modes[w.mode])throw new Error('Этот режим огня недоступен.');
  if(w.weaponClass==='Тяжёлое'&&!c.braced&&!w.braced&&w.mode!=='single'&&!properties(w,c).has('flame'))throw new Error('Для очереди тяжёлое оружие нужно установить на опору.');
  if(w.ammo<ammoCost(w,c))throw new Error(`Недостаточно боеприпасов: нужно ${ammoCost(w,c)}, осталось ${w.ammo}.`);
  if(Number(c.distance)>w.range*(attackProfile(w,c).cone?1:4))throw new Error('Цель вне дальности оружия.');
 }
}
export function failure(w,rolled,success,reliableDie=10,c={}){
 // «Дурной глаз» навигатора: всё оружие проклятого — «Ненадёжное».
 const cursed=!!c.cursed;
 if(w.natural)return {potential:false,jam:false,overheat:false};
 const p=properties(w,c);
 if(w.kind!=='ranged'||w.quality==='best')return {jam:false,overheat:false,potential:false};
 const threshold=p.has('overheat')||p.has('unreliable')||cursed?91:w.mode==='single'?96:94;
 const potential=rolled>=threshold||(w.quality==='poor'&&w.traits.includes('unreliable')&&!success);
 const overheat=potential&&p.has('overheat');
 return {potential,overheat,jam:potential&&!overheat&&(!p.has('reliable')||reliableDie===10)};
}
export function hitCount(w,result,c={}){
 if(!result.success)return 0;
 const p=properties(w,c),rate=w.mode==='auto'?w.shots.auto:w.mode==='semi'?w.shots.semi:1;
 let hits=burst(result,w.kind==='ranged'?w.mode:'single',rate);
 if(p.has('scatter')&&effectiveBand(w,c)==='point')hits+=Math.floor(result.degrees/2);
 if(p.has('storm')){const s=Math.max(1,stacksOf(w,'storm')),m=2**s;hits=w.mode==='single'?hits*m:Math.min(rate*2**(s-1),hits*m);}
 // Campaign ruling: Twin-linked adds one actual hit AFTER Storm's doubling
 // and its burst limit. The extra hit is not an additional degree of success.
 if(p.has('twinLinked')&&result.degrees>=2)hits+=Math.max(1,stacksOf(w,'twinLinked'));
 return hits;
}
export function damageFormula(w,c={}){
 w=effectiveWeapon(w);
 const p=properties(w,c);let formula=compileDamageFormula(w.damage,c.strengthBonus||0);
 // Tearing adds ONE die to the weapon pool, not to Accurate's separate bonus dice.
 if(p.has('tearing')){const t=Math.max(1,stacksOf(w,'tearing'));formula=formula.replace(/(\d+)d(\d+)/i,(_,n,s)=>`${Number(n)+t}d${s}kh${n}`);}
 if(p.has('accurate')&&!p.has('inaccurate')&&w.kind==='ranged'&&['Основное','Basic'].includes(w.weaponClass)&&w.mode==='single'&&c.aim>0){
  const extra=Math.min(1+Math.max(1,stacksOf(w,'accurate')),Math.floor((c.degrees||0)/2));if(extra)formula+=`+${extra}d10`;
 }
 if(w.kind==='melee'&&w.quality==='best')formula+='+1';
 if(p.has('flame')&&twinFlame(w).damage)formula+=`+${twinFlame(w).damage}`;
 if(w.overchargeOn&&p.has('overcharge'))formula+=`+${Number(w.propertyParameters?.overcharge)||0}`;
 if(c.talentDamage)formula+=`${c.talentDamage>=0?'+':''}${Number(c.talentDamage)}`;
 return formula;
}
export function damageAfterRoll(w,raw,unstableDie=5){
 if(!properties(w).has('unstable'))return Math.max(0,raw);
 return Math.max(0,Math.ceil(raw*(unstableDie===1?0.5:unstableDie===10?2:1)));
}
export function armorAgainst(w,armor,primitiveArmor,c={}){
 w=effectiveWeapon(w);
 const p=properties(w,c);let value=armor;
 if(p.has('primitive')&&!primitiveArmor)value*=2;
 if(primitiveArmor&&!p.has('primitive'))value=Math.ceil(value/2);
 if(p.has('scatter')&&['long','extreme'].includes(effectiveBand(w,c)))value*=2;
 return Math.max(0,value-w.penetration);
}
export function parryModifier(w,attacker,c={}){
 const p=properties(w,c);
 if(attacker&&properties(attacker).has('flexible'))throw new Error('Гибкое оружие нельзя парировать.');
 if(w.kind!=='melee'||p.has('unwieldy'))throw new Error('Этим оружием нельзя парировать.');
 return cap(weaponModifier(w)+(Number(w.parryBonus)||0)+(p.has('balanced')?10:0)-(p.has('unbalanced')?10:0)+(p.has('defensive')?15:0)+(w.quality==='poor'?-10:0)-(c.trained===false?20:0)+(Number(c.modifier)||0)-(c.fatigue?10:0),-60,60);
}
export function destroysWeapon(defender,attacker,die){return properties(defender).has('power')&&!properties(attacker).has('power')&&!attacker.natural&&!attacker.warp&&attacker.bookFamily!=='force'&&!attacker.forceActive&&die<=75;}
export function hitZone(first,index){
 const table={head:['head','head','rightArm','body','leftArm','body'],rightArm:['rightArm','rightArm','body','head','body','rightArm'],leftArm:['leftArm','leftArm','body','head','body','leftArm'],body:['body','body','rightArm','head','leftArm','body'],rightLeg:['rightLeg','rightLeg','body','rightArm','head','body'],leftLeg:['leftLeg','leftLeg','body','leftArm','head','body']};
 return table[first]?.[index%6]||first;
}
export function inArea(point,origin,aim,range,cone=false,angle=30){
 const d=Math.hypot(point.x-origin.x,point.y-origin.y);if(d>range)return false;
 if(!cone)return true;
 const delta=Math.atan2(point.y-origin.y,point.x-origin.x)-Math.atan2(aim.y-origin.y,aim.x-origin.x);
 return Math.abs(Math.atan2(Math.sin(delta),Math.cos(delta)))<=Number(angle)*Math.PI/360;
}
export {test,location};
/** Select ordinary protection after weapon interactions, then add permitted layers; deduct Pen once. */
export function incomingArmor(w,breakdown,c={}){const unpenetrated={...w,penetration:0},ordinary=breakdown.ordinary.map(a=>({...a,effective:armorAgainst(unpenetrated,a.value,!!a.primitive,c)})).reduce((a,b)=>b.effective>a.effective?b:a),adds=breakdown.adds.map(a=>({...a,effective:armorAgainst(unpenetrated,a.value,!!a.primitive,c)}));return {ordinary,adds,protection:Math.max(0,ordinary.effective+adds.reduce((n,a)=>n+a.effective,0)-(Number(w.penetration)||0))};}
