import {blastRadius,twinFlame,flameReach,flameAngle} from './registry.mjs';
import {actorWeaponProfile} from './actor-profile.mjs';
import {ironcladWorn,ironcladPowered} from '../defenses/armor-catalog.mjs';
import {takeAliveAdjust,killersEye,takeAliveAgainst,vigilAttack} from '../talents/alt-ranks.mjs';
const safeBonus=(a,s)=>{try{return effectiveStat(a,s).bonus;}catch{return 0;}};
import {ammoChoices,equipAmmunition,specialRoundChoices,AMMUNITION} from './ammunition.mjs';
import {ROUND_EFFECTS,roundsSummary,roundsAttackBonus as roundsAttackModifier} from './round-effects.mjs';
import {autoDamageOn,tacticalChecksOn} from '../gm/automation.mjs';
import {stockKey,reserveCount,takeStock,stockLabel,addStock,profileKey,roundsKey} from './stock.mjs';
import {originEffects} from '../origins/catalog.mjs';
import {computeHit,HIT_PROPS,hitLine} from '../combat/zone-hit.mjs';
import {navigatorMutations} from '../mutations/model.mjs';
import {fearLimit,fearStates,fearRestriction} from '../combat/fear-state.mjs';
import {wardedAt} from '../defenses/armor-catalog.mjs';
import {tidesTurn,navigatorDefense,seekPathActive,ebbHeld,curseActive,roundActive} from '../navigator/view.mjs';
import {grappleState} from '../combat/grapple-state.mjs';
import {outOfLeash} from '../character/companions.mjs';
import {markerBonus,unityDestructionActive,priorityFireReady} from '../talents/tau.mjs';
import {markRiskyDodge,riskyDodgeBonus,unityAllies,montkaDamage,coverBonus,veteranReflexes,glowyBubbleCover,dedSneakyFear} from '../talents/expansion.mjs';
import {hasTalent as hasRuleTalent,trainedWith,damageTalentBonus,calledShotPenalty,unarmedProfile,furiousFusillade} from '../talents/model.mjs';
import {turnState, reactionSlot} from '../combat/state.mjs';
import {reactionBonuses, reloadUnits} from '../combat/traits.mjs';
import {criticalText} from './critical-tables.mjs';
import {gmCommand,gmManual} from '../gm/permissions.mjs';
import { ledgerEntry, markAction } from "../play/ledger.mjs";
import {
  resolvePair,
  areaParticipants,
  requireSpatial,
  actorDocument,
  contextLog,
} from "../play/context.mjs";
import {
  actionContext,
  withActionContext,
  MissingContext,
} from "../play/scope.mjs";
import {
  preflightRequest,
  approvalFor,
  actionScopeFor,
} from "../play/preflight.mjs";
import {activeCombat, gameplayMode} from "../play/mode.mjs";
import {archMilitantWeaponBonus} from '../origins/career-gear.mjs';
import {requestReaction} from '../combat/reaction-prompt.mjs';
import {requestTalentChoice} from '../combat/talent-choice.mjs';
import {resolveManeuver} from '../combat/maneuvers.mjs';
import {assaultPlan,afterAssault,consumeFurious,allOutBlocks,brutalChargeBonus} from '../combat/assault.mjs';
import {center as tokenCenter,scale as sceneScale,sightBlocked} from '../play/geometry.mjs';
import { zoneToughnessBonus, implants, useIssues } from "../cyber/model.mjs";
import { resolveField } from "../defenses/fields.mjs";
import {
  actionEconomy,
  actionPointCost,
  registerActionEconomy,
} from "../features/action-economy.mjs";
import {
  statAdjustment,
  effectiveStat,
  effectiveArmor,
  armorBreakdown,
  modifiersFor,
  requireResolved,
  protectionFor,
  attackGearContext,
  environment,
  featureEffects,
  detectionAllowed,
} from "../features/model.mjs";
import { escapePoint } from "./areas.mjs";
import { readCombat, upsertById, newWeapon } from "../character/scripts/combat.mjs";
import {effectiveWeapon} from './upgrades.mjs';
import {
  properties,
  attackProfile,
  readiness,
  attackModifier,
  effectiveBand,
  ammoCost,
  failure,
  hitCount,
  damageFormula,
  damageAfterRoll,
  armorAgainst,
  incomingArmor,
  parryModifier,
  destroysWeapon,
  hitZone,
  inArea,
  test,
  location,
  cap,
} from "./rules.mjs";
import {
  compatibleTarget,
  characteristic,
  condition,
  removeCondition,
  hasCondition,
  canAct,
  blockMovement,
  CONDITIONS,
  immune,
} from "./states.mjs";
import { animate, registerEffects } from "./effects.mjs";
import {resolveStun,resistBonus,stunPlan,takedownPlan} from "../combat/stun.mjs";
import {wardAttackPenalty,faithWard,wrathReady,maxOfFormula} from "../talents/faith.mjs";
import {payFate} from "../combat/fate.mjs";
import {markForceHit,forceUnbreakable} from "./force.mjs";
import {armCounter,consumeCounter} from "../combat/counter.mjs";
import {sceneOutnumber,manualOutnumber,outnumberBonus} from "../combat/outnumber.mjs";
import "../core/talents.mjs";
import { zones ,outcome} from "../core/rules.mjs";
import {
  statSources,
  calculateSkillTarget,
  STAT_OPTIONS,
} from "../character/scripts/progression.mjs";
const esc = (s) => foundry.utils.escapeHTML(String(s));
export const LUMINEN_WEAPON_ID = 'talent-luminen-blast';
export const LUMINEN_SHOCK_ID = 'talent-luminen-shock';
export const isLuminen=w=>w?.id===LUMINEN_WEAPON_ID||w?.id===LUMINEN_SHOCK_ID;
export const NAV_IMMOLATE_ID='navigator-immolate';
/** «Сожжение души» (сила навигатора, «Сквозь шторм»): встроенное оружие-конус по уровню владения. */
function immolateRow(a){
  const known=a.getFlag?.('koronus','navigatorPowers')?.immolate;if(!known)return null;
  const r=Math.max(1,Math.min(3,Number(known.rank)||1)),range=r===1?10:r===2?20:30;
  return {...newWeapon(NAV_IMMOLATE_ID),name:'Сожжение души (сила навигатора)',kind:'ranged',weaponClass:'Основное',range,rate:'1/-/-',mode:'single',
    damage:r===3?'2d10+4':'1d10+4',damageType:'Энергетический',penetration:r===3?4:2,traits:['flame'],ammo:9999,ammoMax:9999,
    equipped:true,carried:true,natural:true,weight:0,quality:'common',trained:true,warp:true,navigatorRank:r,noIgnite:r===1,corruptionBonus:r===1?0:r===2?2:4,
    notes:r===1?'Сила навигатора: конус 30° на 10 м, без теста; цели избегают Ловкостью. Затем рутинный (+20) тест Выносливости или 1 усталость.'
      :`Сила навигатора: как ${r===2?'огнемёт':'тяжёлый огнемёт'} (${range} м, огненное); +${r===2?2:4} урона за каждые 10 очков порчи цели; без усталости.`};
}
export const record = (a) => {
  const data=readCombat(a.getFlag("koronus", "combatData"));
  data.weapons=data.weapons.filter(w=>!isLuminen(w)&&!w.id?.startsWith('mutation-')&&w.id!==NAV_IMMOLATE_ID);
  {const row=immolateRow(a);if(row)data.weapons.push(row);}
  const mutations=originEffects(a).mutations,nav=navigatorMutations(a);
  if(mutations.includes('Когти и клыки')||nav.some(n=>['Пальцы как когти','Зубы, острые как иглы'].includes(n)))data.weapons.push({...newWeapon('mutation-natural','melee'),name:'Природное оружие · когти / клыки',weaponClass:'Холодное',damage:'1d10+СИЛ',damageType:'Режущий',traits:['primitive','unwieldy'],natural:true,equipped:true,carried:true,weight:0,trained:true});
  if(mutations.includes('Едкая желчь'))data.weapons.push({...newWeapon('mutation-bile'),name:'Едкая желчь',kind:'ranged',weaponClass:'Пистолет',damage:'1d10+2',damageType:'Режущий',range:2,traits:['tearing'],ammo:9999,ammoMax:9999,natural:true,equipped:true,carried:true,weight:0,trained:true});
  if(hasRuleTalent(a,'Светоносный взрыв'))data.weapons.push({
    ...newWeapon(LUMINEN_WEAPON_ID),name:'Светоносный взрыв',kind:'ranged',
    weaponClass:'Лёгкое',damage:`1d10+${effectiveStat(a,'wp').bonus}`,
    damageType:'Энергетический',range:10,penetration:0,ammo:9999,ammoMax:9999,
    equipped:true,carried:true,heldHand:'rightArm',weight:0,quality:'best',
    trained:true,notes:'Встроенное оружие таланта. Частичное действие; после применения тест Выносливости или +1 усталость.'
  });
  if(hasRuleTalent(a,'Светоносный удар'))data.weapons.push({
    ...newWeapon(LUMINEN_SHOCK_ID,'melee'),name:'Светоносный удар',kind:'melee',
    weaponClass:'Холодное',damage:'1d10+3',damageType:'Энергетический',penetration:0,traits:['shocking'],
    equipped:true,carried:true,heldHand:'rightArm',weight:0,trained:true,natural:true,
    notes:'Встроенное оружие таланта: разряд при успешном Ближнем бою или захвате. После применения тест Выносливости или +1 усталость.'
  });
  return data;
};
export const saveWeapon = async (a, w) => {
  if(isLuminen(w)||w.id?.startsWith('mutation-')||w.id===NAV_IMMOLATE_ID)return;
  const data = record(a);
  if(w.actorProfile){const stored=data.weapons.find(x=>x.id===w.id);if(stored){const state=Object.fromEntries(['ammo','jammed','cooldown','cooldownKind','mode','reloadRemaining','destroyed','carried','equipped','sacredOil'].map(key=>[key,w[key]]));w={...stored,...state};}}
  data.weapons = upsertById(data.weapons, w);
  await a.update({ "flags.koronus.combatData": data });
};
const mainGM = () =>
  game.users.activeGM ||
  game.users
    .filter((u) => u.active && u.isGM)
    .sort((a, b) => a.id.localeCompare(b.id))[0];
let queue = Promise.resolve();
export const serial = (fn) => {
  const task = queue.then(fn);
  queue = task.catch((e) => console.error("Коронус | оружие", e));
  return task;
};
const actorFrom = async (uuid) => {
  if (!uuid) return null;
  try {
    const doc = await fromUuid(uuid);
    return doc?.documentName === "Actor" ? doc : doc?.actor;
  } catch {
    return null;
  }
};
const combatStamp = () =>
  `${activeCombat()?.id || "free"}:${activeCombat()?.round || 0}`;
const tokenFor = (a) =>
  gameplayMode() === "narrative"
    ? null
    : a.token || a.getActiveTokens?.()[0]?.document || a.getActiveTokens?.()[0];
const center = (t) => ({
  x: t.x + (t.width * (t.parent?.grid?.size || 100)) / 2,
  y: t.y + (t.height * (t.parent?.grid?.size || 100)) / 2,
});
const meters = (scene) => {
  const u = String(scene.grid.units || "").toLowerCase();
  if (
    !["м", "м.", "m", "meter", "meters", "метр", "метры", "метров"].includes(u)
  )
    throw new Error(
      "Для оружия нужна сцена с единицами расстояния «м» (метры).",
    );
  return scene.grid.size / scene.grid.distance;
};
/** У НПС только Раны: ниже 0 не уходят, на 0 — гибель. Критический урон — только у персонажей игроков. */
export const onlyWounds = a => a?.type === "npc";
export const CRITICAL_DEATH = 10;
async function loseWounds(a, loss) {
  if (!autoDamageOn()) return; // 0.117.0: авто-урон выключен — раны снимает ведущий
  if(loss>0)for(const id of ['riteFear','riteAwe']){const rite=a.getFlag('koronus',id);if(rite?.startedAt!=null&&!rite.active)await a.setFlag('koronus',id,null);}
  if (loss <= 0) return;
  const next = (Number(a.system.wounds.value) || 0) - loss;
  await a.update({ "system.wounds.value": onlyWounds(a) ? Math.max(0, next) : next });
  if (onlyWounds(a) && next <= 0) await markDead(a);
  else if (!onlyWounds(a) && -next > CRITICAL_DEATH) await markDead(a);
}
async function check(a, key, mod, log, label) {
  const statId = {
    toughness: "t",
    agility: "ag",
    strength: "s",
    willpower: "wp",
    ballisticSkill: "bs",
  }[key];
  const featureMod = requireResolved(
    modifiersFor(a, {
      stat: statId,
      purpose: label.includes("яду") ? "poisonResistance" : "weaponSave",
    }),
  );
  const d = await log.roll("1d100"),
    r = test(
      d.total,
      characteristic(a, key) +
        featureMod.value +
        mod -
        (a.system.fatigue.value > 0 && !protectionFor(a, "fatigue") ? 10 : 0),
    );
  log.lines.push(
    `${label}: ${d.total}/${r.target}, ${outcome(r)}.`,
  );
  return r;
}
export const flags = (a) => ({
  characteristicSources: a.getFlag("koronus", "characteristicSources") || {},
  featureStats: Object.fromEntries(
    STAT_OPTIONS.map((s) => [s.id, statAdjustment(a, s.id)]),
  ),
});
export function dodgeTarget(a) {
  const skill = a.system.skills?.dodge;
  return skill
    ? calculateSkillTarget(
        skill,
        STAT_OPTIONS.map((s) => ({
          id: s.id,
          value: statSources(a.system, flags(a), s.id)?.total || 0,
        })),
        {
          isBasic: true,
          formula: a.getFlag("koronus", "skillFormulas")?.dodge,
          other: a.getFlag("koronus", "skillOther")?.dodge,
        },
      ).target
    : Math.floor(characteristic(a, "agility") / 2);
}
/** «Рефлексы ветерана»: цель теста Пилотирования (личное / прыжковый ранец) или null. */
export function veteranPilotTarget(a) {
  const skill = a.system.skills?.pilot, sp = skill?.specialities?.personal;
  if (!skill || !(sp?.taken || Number(sp?.advance) > 0)) return null;
  return calculateSkillTarget(
    { ...skill, advance: Number(sp.advance) || 0 },
    STAT_OPTIONS.map((s) => ({ id: s.id, value: statSources(a.system, flags(a), s.id)?.total || 0 })),
    { isBasic: false },
  ).target;
}
export async function spendAction(
  a,
  cost,
  reaction = false,
  attack = false,
  dryRun = false,
  label = '',
) {
  if(gmCommand())return;
  const clearAim = async () => {
    if (a.getFlag("koronus", "weaponAim"))
      await a.setFlag("koronus", "weaponAim", null);
  };
  if(!dryRun&&(cost>0||reaction)&&(!activeCombat()?.started||!activeCombat().combatants.some(c=>c.actor?.uuid===a.uuid)))for(const id of ['riteFear','riteAwe']){const rite=a.getFlag('koronus',id);if(rite?.startedAt!=null&&!rite.active)await a.setFlag('koronus',id,null);}
  if (!activeCombat()?.started || !tacticalChecksOn()) {
    // 0.117.4: при выключенных тактических проверках ход и ОД не отслеживаются.
    if (!dryRun) await clearAim();
    return;
  }
  if (!activeCombat().combatants.some((c) => c.actor?.uuid === a.uuid)) {
    if (!dryRun) await clearAim();
    return;
  }
  const data = turnState(a, activeCombat(), actionPointCost);
  if (reaction) {
    if (ebbHeld(a)) throw new Error('«Приливы и отливы»: время для вас замедлено — реакции недоступны.');
    if (outOfLeash(a)) throw new Error('Дрон дальше 50 м от оператора: реакции недоступны.');
    if (reaction !== 'furious' && activeCombat().combatant?.actor?.uuid === a.uuid)
      throw new Error('Реакция доступна только вне своего хода.');
    if (['dodge','parry'].includes(reaction) && allOutBlocks(a, data))
      throw new Error('После безоглядной атаки нельзя уклоняться и парировать до начала своего следующего хода.');
    const slot = reaction === 'furious' ? (data.reaction ? null : 'reaction') : reactionSlot(data, reaction, reactionBonuses(a));
    if (!slot) throw new Error('Реакция этого раунда уже израсходована; дополнительных реакций этого типа нет.');
    data[slot] = true;
    if (slot === 'extraVigil' && !dryRun) {
      // «Надзор сквозь Варп»: дополнительное уклонение тратит частичное действие следующего хода навигатора.
      const v = a.getFlag('koronus','navigatorVigil'), debtor = v?.debtor ? await fromUuid(v.debtor).catch(() => null) : a, nav = debtor?.actor || debtor || a;
      const combat = activeCombat(), members = Array.from(combat.turns || combat.combatants || []), index = members.findIndex(m => m.actor?.uuid === nav.uuid);
      if (index >= 0) { const round = (Number(combat.round) || 0) + (index <= (Number(combat.turn) || 0) ? 1 : 0); await nav.setFlag('koronus','vigilDebtTurn',`${combat.id}:${round}:${members[index].id || nav.uuid}`); }
    }
  } else if (attack && priorityFireReady(a)) {
    if (!dryRun) await a.setFlag('koronus','priorityFire',{...a.getFlag('koronus','priorityFire'),used:true});
    return data;
  } else {
    if (attack && data.attacked) throw new Error('Атака этого хода уже выполнена.');
    if (activeCombat().combatant?.actor?.uuid !== a.uuid) throw new Error('Дождитесь хода персонажа.');
    const ap = actionPointCost(cost);
    if(cost>1&&fearStates(a).some(s=>!s.recovered&&s.mode==='panic'))throw Error('Паника: доступны только частичные действия.');
    if (hasCondition(a,'pinned') && data.spent + ap > actionPointCost(1)) throw new Error('Подавлен огнём: доступно лишь одно частичное действие за ход.');
    if (outOfLeash(a) && data.spent + ap > actionPointCost(1)) throw new Error('Дрон дальше 50 м от оператора: лишь одно частичное действие за ход.');
    if (data.spent + ap > Math.min(actionEconomy().budget,actionPointCost(fearLimit(a,data.turn)))+actionPointCost(tidesTurn(a,data.turn).extra)) throw new Error('В этом ходу уже потрачены доступные действия.');
    if (ap > 0) data.history.push({cost: ap, units: cost, attack, attackedBefore: data.attacked, label: label || (attack ? 'Атака' : 'Действие')});
    data.spent += ap;
    if (attack) data.attacked = true;
  }
  if (dryRun) return data;
  if(cost>0||reaction)for(const id of ['riteFear','riteAwe']){const rite=a.getFlag('koronus',id);if(rite?.startedAt!=null&&!rite.active)await a.setFlag('koronus',id,null);}
  await a.setFlag("koronus", "weaponActions", data);
  if(!reaction&&cost>0&&a.getFlag('koronus','freeMoveAllowance'))await a.setFlag('koronus','freeMoveAllowance',null);
  await clearAim();
}
export const assertActionAvailable = (actor, cost) =>
  spendAction(actor, cost, false, false, true);
export function createEventLog() {
  return {
    lines: [],
    rolls: [],
    async roll(f) {
      const d = await new Roll(f).evaluate();
      this.rolls.push(d);
      return d;
    },
  };
}
export async function rawDamage(w, c, log) {
  if(Number.isFinite(c.fixedDamage))return {damage:Math.max(0,Math.trunc(c.fixedDamage)),formula:'введённый результат',unstableDie:5,flameJam:!!c.flameNaturalNine&&properties(w,c).has('flame')};
  const formula = damageFormula(w, c),
    d = await log.roll(c.helpless ? `(${formula})+(${formula})` : formula),
    p = properties(w, c);
  const unarmed=w.kind==='melee'&&['Безоружное','Unarmed'].includes(w.weaponClass);
  const dieFaces=die=>die.faces||(/d5\b/i.test(formula)?5:10);
  const live=die=>die.results.filter(r=>r.active!==false&&!r.discarded);
  const furyDie=d.dice.some(die=>live(die).some(r=>r.result===(unarmed?dieFaces(die):10)));
  const reducedTens=unarmed?d.dice.filter(die=>dieFaces(die)===10).flatMap(live).filter(r=>r.result===10).length:0;
  let extra=0;
  if(c.attackTarget!=null&&furyDie){
    const confirm=c.noAttackRoll?{total:0}:await log.roll('1d100');
    const success=c.noAttackRoll||confirm.total<=5||(confirm.total<96&&confirm.total<=c.attackTarget);
    log.lines.push(`Праведный гнев: подтверждение ${confirm.total}/${c.attackTarget} — ${success?'успех':'провал'}.`);
    if(success){let more;do{more=(await log.roll('1d10')).total;extra+=more;}while(more===10);log.lines.push(`Праведный гнев: +${extra} урона.`);}
  }
  let base = d.total-5*reducedTens;
  if(c.wrathState&&!c.wrathState.used){
    c.wrathState.used=true;
    if(c.wrathState.mode==='burn'){
      const owner=await fromUuid(c.wrathState.actorUuid);
      if(owner)await payFate(owner,{burn:true,log});
      const fury=(await log.roll('1d10')).total;
      base=maxOfFormula(formula)+fury;
      log.lines.push(`Гнев праведника: очко судьбы сожжено — наибольший урон ${maxOfFormula(formula)} +1к10 (${fury}).`);
      if(fury===10&&c.attackTarget!=null){
        const confirm=c.noAttackRoll?{total:0}:await log.roll('1d100'),ok=c.noAttackRoll||confirm.total<=5||(confirm.total<96&&confirm.total<=c.attackTarget);
        log.lines.push(`Гнев праведника: 10 на втором броске, подтверждение праведного гнева ${confirm.total}/${c.attackTarget} — ${ok?'успех':'провал'}.`);
        if(ok){let more,add=0;do{more=(await log.roll('1d10')).total;add+=more;}while(more===10);extra+=add;log.lines.push(`Праведный гнев: +${add} урона.`);}
      }
    }else{const bonus=(await log.roll('1d5')).total;extra+=bonus;log.lines.push(`Гнев праведника: +${bonus} урона (1к5).`);}
  }
  // Проверенное (X): кубики урона ниже X считаются равными X.
  const proven=p.has("proven")?Number(w.propertyParameters?.proven)||2:0;
  if(proven){let add=0;for(const die of d.dice)for(const r of live(die))if(r.result<proven)add+=proven-r.result;if(add){base+=add;log.lines.push(`Проверенное (${proven}): кубики ниже ${proven} подняты, +${add} урона.`);}}
  // Потрясная шоковая пушка: три одинаковых значения на кубах урона — таблица 1-3 «Неполадки» вместо урона.
  if(w.malfunctionTable==='shockCannon'){
    const vals=d.dice.flatMap(live).map(r=>r.result);
    if(vals.length>=3&&vals.every(v=>v===vals[0])){
      const t=(await log.roll('1d10')).total;
      const res=t===1?{damage:0,text:'Бум! Пушка взрывается, мех погибает.'}:t<=5?{damage:0,text:'Сморчки разлетаются мимо цели: выстрел тратит ещё 3 сморчка.',extraAmmo:3}
        :t<=7?{damage:(await log.roll('1d5')).total,pen:0,text:'Невезучий сморчок вылетает фонтаном кровищи: 1к5 урона, ББ 0.'}:t<=9?{damage:(await log.roll('1d10')).total,blast:5,text:'Канал раскрылся слишком широко: 1к10 урона, Взрыв (5).'}
        :{damage:0,text:'Боеприпасы взбунтовались — сморчки набрасываются на меха.'};
      log.lines.push(`Неполадки шоковой пушки (1к10 = ${t}): ${res.text}`);
      return {damage:res.damage,formula,unstableDie:5,flameJam:false,malfunction:res};
    }
  }
  let u = 5;
  if (p.has("unstable")) {
    u = (await log.roll("1d10")).total;
    log.lines.push(
      `Непредсказуемое: ${u}, ${u === 1 ? "половина" : u === 10 ? "двойной" : "обычный"} урон.`,
    );
  }
  return {
    damage: damageAfterRoll(w, base+extra, u),
    formula,
    unstableDie: u,
    flameJam:
      p.has("flame") &&
      d.dice.some((die) => die.results.some((r) => r.result === 9)),
  };
}
export async function beginArmorAttack(target, event) {
  if (!activeCombat()?.started) return false;
  const stamp = combatStamp(),
    old = target.getFlag("koronus", "armorFirstAttack");
  if (old?.stamp === stamp) return old.event === event;
  await target.setFlag("koronus", "armorFirstAttack", { stamp, event });
  return true;
}
const FIELD_RESOLVED = Symbol("koronus.fieldResolved");
export async function applyWeaponHit(attacker, w, target, zone, c, log, event) {
  // Случайная бронебойность (ББ 1к10 у орочьих пушек) бросается на каждое попадание.
  if(w.penetrationFormula){const pen=(await log.roll(w.penetrationFormula)).total;w={...w,penetration:pen};log.lines.push(`${w.name}: бронебойность ${w.penetrationFormula} = ${pen}.`);}
  // Эфирное оружие: игнорирует обычную броню и бонус Выносливости.
  if(w.ignoreArmor||w.ignoreToughness){
    const inanimate=Array.from(target.items||[]).some(i=>/^(демон|машина)/i.test(String(i.name||'')))||/демон/i.test(String(target.system?.bio?.race||''));
    if(inanimate&&w.ignoreArmor&&w.ignoreToughness){log.lines.push(`${w.name}: эфирное оружие не ранит неживых — ${target.name} не получает урона.`);return {damage:0,formula:'',unstableDie:5};}
    c={...c,ignoreArmor:c.ignoreArmor||!!w.ignoreArmor,ignoreToughness:c.ignoreToughness||!!w.ignoreToughness};
  }
  // Жгучая пушка: каждое следующее попадание по той же цели +2 урона и +2 ББ (не больше +10).
  // «Сожжение души»: +2/+4 урона за каждые 10 очков порчи цели.
  if(w.corruptionBonus){const n=Math.floor((Number(target.system?.corruption)||0)/10)*w.corruptionBonus;if(n){w={...w,damage:`${w.damage}+${n}`};log.lines.push(`${w.name}: порча цели — +${n} урона.`);}}
  if(w.stackingHits){const st=attacker.getFlag?.('koronus','stackingHits')||{},same=st.weapon===w.id&&st.target===target.uuid,n=same?Math.min(5,(Number(st.n)||0)+1):0;
    if(n){w={...w,penetration:(Number(w.penetration)||0)+2*n,damage:`${w.damage}+${2*n}`};log.lines.push(`${w.name}: серия попаданий по цели — +${2*n} урона и ББ.`);}
    await attacker.setFlag?.('koronus','stackingHits',{weapon:w.id,target:target.uuid,n});}
  w=actorWeaponProfile(attacker,effectiveWeapon(w));
  const mutations=originEffects(attacker).mutations,targetMutations=originEffects(target).mutations;
  const targetPhased=targetMutations.includes('Порождение тьмы')&&target.getFlag('koronus','phased'),attackerPhased=mutations.includes('Порождение тьмы')&&attacker.getFlag('koronus','phased');
  const spiritual=w.warp||w.psychicCast||mutations.includes('Отродье Ада');
  if((targetPhased&&!spiritual&&!attackerPhased)||(attackerPhased&&!targetPhased&&!spiritual)){log.lines.push('Бестелесность: физическое попадание не причиняет урона.');return {blocked:true,damage:0,flameJam:false};}
  if (!c[FIELD_RESOLVED] && (await resolveField(target, log, event, {...c,zone,weapon:w})))
    return { blocked: true, damage: 0, flameJam: false };
  if(c.stunAttempt){
    const head=effectiveArmor(target,'head',record(target).armor.head?.rating||0,{});
    await resolveStun({attacker,target,headArmor:head,strengthBonus:effectiveStat(attacker,'s').bonus,toughnessBonus:Math.max(0,effectiveStat(target,'t').bonus),log,
      roll:f=>log.roll(f),condition,addFatigue:(a,n)=>a.update({'system.fatigue.value':(Number(a.system.fatigue?.value)||0)+n})});
    return {damage:0,flameJam:false,stun:true};
  }
  const p = properties(w, c),
    armor = {
      ...record(target).armor[zone],
      rating: effectiveArmor(target, zone, record(target).armor[zone].rating, {
        firstAttack: c.firstAttack,
        blast: p.has("blast"),
        blastCenter: c.blastCenter,
      }),
    },
    tStat = effectiveStat(target, "t"),
    felling = properties(w, c).has("felling") ? Number(w.propertyParameters?.felling) || 1 : 0,
    tBonus = felling && tStat.adjustment?.bonusMultiplier > 1
      ? Math.floor((Math.floor(tStat.value / 10) + (tStat.adjustment.bonusAdd || 0)) * Math.max(1, tStat.adjustment.bonusMultiplier - felling))
      : tStat.bonus,
    tb = Math.max(
      0,
      tBonus*(targetMutations.includes('Отродье Ада')&&!spiritual?2:1) + zoneToughnessBonus(target, zone),
    );
  const montka = montkaDamage(attacker, target, c.degrees, hasCondition(target, "surprised")),
    unity = w.kind === "melee" ? Number(c.unityAllies) || 0 : 0;
  if (montka) log.lines.push(`Приверженец монт’ка: цель застигнута врасплох — +${montka} к урону (ступени успеха).`);
  // «Око забвения» навигатора: первая атака за ход по отмеченной цели — +БВосп урона (адепт/мастер — без брони и БВ).
  let oblivion=null;
  {const o=attacker.getFlag?.('koronus','navigatorOblivion'),cb=activeCombat(),stampNow=cb?.started?`${cb.id}:${cb.round}:${cb.turn}`:'free';
   if(o&&o.target===target.uuid&&roundActive(o)&&!String(w.id||'').startsWith('nav:')&&w.id!==NAV_IMMOLATE_ID&&o.usedTurn!==stampNow&&(!c.oblivionEvent||c.oblivionEvent===event)){
     oblivion=o;await attacker.setFlag('koronus','navigatorOblivion',{...o,usedTurn:stampNow});log.lines.push(`Око забвения: +${o.bonus} урона${o.pierce?' без брони и БВ':''}.`);}}
  const dmgContext = montka || unity || (oblivion&&!oblivion.pierce) ? { ...c, talentDamage: (Number(c.talentDamage) || 0) + montka + unity + (oblivion&&!oblivion.pierce?oblivion.bonus:0) } : c;
  let dmg = await rawDamage(w, dmgContext, log);
  if (w.kind === "ranged" && unityDestructionActive(attacker, target)) {
    const second = await rawDamage(w, dmgContext, log);
    log.lines.push(`Единство и разрушение: урон брошен дважды — ${dmg.damage} и ${second.damage}, берётся ${Math.max(dmg.damage, second.damage)}.`);
    if (second.damage > dmg.damage) dmg = second;
  }
  const
    baseCover = p.has("flame") ? 0 : Math.max(0, (Number(c.cover) || 0) - (Number(c.ignoreCover) || 0)),
    lastStand = coverBonus(target, w, baseCover),
    bubble = glowyBubbleCover(target, w),
    covered = Math.max(baseCover + lastStand, bubble);
  if (bubble && bubble >= baseCover + lastStand) log.lines.push(`Светящийся пузырь: укрытие ${bubble} ОБ (пси-рейтинг).`);
  if (lastStand) log.lines.push(`Последний герой: укрытие ${target.name} +${lastStand} к очкам брони.`);
  const breakdown = armorBreakdown(
      target,
      zone,
      record(target).armor[zone].rating,
      {
        firstAttack: c.firstAttack,
        blast: p.has("blast"),
        blastCenter: c.blastCenter,
        damageType: attackProfile(w, c).damageType || w.damageType,
        weaponFamily: w.bookFamily || w.family || "",
      },
    ),
    protection =
      (c.ignoreArmor || (c.wardedOnly && !wardedAt(target, zone)) ? 0 : incomingArmor(w, breakdown, c).protection) +
      Math.max(0, covered - w.penetration),
    afterArmor = Math.max(0, (c.halfDamage ? Math.ceil(dmg.damage / 2) : dmg.damage) - protection),
    // «Двойной удар/выстрел»: БВ вычитается один раз из суммы попаданий — общий запас на серию.
    tbUsed = c.ignoreToughness ? 0 : c.tbPool ? Math.min(afterArmor, c.tbPool.left ??= tb) : tb,
    baseLoss = Math.max(0, afterArmor - tbUsed) + (oblivion?.pierce ? oblivion.bonus : 0),
    oldWounds=Number(target.system.wounds.value)||0,
    normalLoss=Math.min(baseLoss,Math.max(0,oldWounds)),
    criticalBase=baseLoss-normalLoss,
    criticalBonus=criticalBase>0&&hasRuleTalent(attacker,w.kind==='melee'?'Калечащий удар':'Калечащий выстрел')?(w.kind==='melee'?4:2):0,
    criticalLoss=hasRuleTalent(target,'Каменная кожа')?Math.ceil((criticalBase+criticalBonus)/2):criticalBase+criticalBonus,
    lossRaw=normalLoss+criticalLoss;
  const loss=await takeAliveAdjust(attacker,target,c,lossRaw,log,safeBonus(attacker,'per'));
  if(c.tbPool&&!c.ignoreToughness)c.tbPool.left-=tbUsed;
  if(c.takedown){
    if(loss<=0){log.lines.push(`Нокдаун: удар не пробил защиту ${target.name} (урон ${dmg.damage}, броня ${protection}, БВ ${tb}) — эффекта нет.`);return dmg;}
    const save=await check(target,'toughness',resistBonus(target),log,'Сопротивление нокдауну');
    log.lines.push(`Нокдаун: урон ${loss} не засчитывается. ${save.success?`${target.name} устоял на ногах.`:`${target.name} оглушён на 1 раунд.`}`);
    if(!save.success)await condition(target,'stunned',1);
    return {...dmg,damage:0};
  }
  if(!autoDamageOn()){
    // 0.117.0: авто-урон выключен ведущим — только расчёт.
    log.lines.push(`${target.name}, ${zones[zone]}: урон ${dmg.damage}, броня после ББ ${protection}, БВ ${tb} — потеря ран ${loss}. Авто-урон выключен: ведущий снимает раны и применяет критический урон сам.`);
    return {...dmg,manualDamage:loss};
  }
  await loseWounds(target, loss);
  await killersEye(attacker,target,c,log,safeBonus(target,'ag'));
  if(w.kind==='melee'&&['Безоружное','Unarmed'].includes(w.weaponClass)&&loss>0&&loss>=tb&&!c.grappleDamage){
    await target.update({'system.fatigue.value':(Number(target.system.fatigue?.value)||0)+1});
    log.lines.push(`Бой без оружия: потеря ран не меньше БВ ${tb}; ${target.name} получает 1 уровень усталости.`);
  }
  if(loss>0&&!c.forceChannel)await markForceHit(attacker,w,target);
  if(loss>0){
    const old=target.getFlag('koronus','hitHistory')||[];
    await target.setFlag('koronus','hitHistory',[...old,{zone,loss,damage:dmg.damage,type:c.damageType||w.damageType,event,time:Number(game.time?.worldTime)||0}].slice(-30));
  }
  log.lines.push(
    `${target.name}, ${zones[zone]}: урон ${dmg.damage}, броня после ББ ${protection}, БВ ${tb}, потеря ран ${loss}, остаток ${Math.max(0,Number(target.system.wounds.value)||0)}${Number(target.system.wounds.value)<0?` (критический урон ${-target.system.wounds.value})`:''}.`,
  );
  if(criticalBonus)log.lines.push(`${w.kind==='melee'?'Калечащий удар':'Калечащий выстрел'}: +${criticalBonus} только к критическому урону.`);
  if(criticalBase+criticalBonus>0&&hasRuleTalent(target,'Каменная кожа'))log.lines.push(`Каменная кожа: критический урон ${criticalBase+criticalBonus} → ${criticalLoss}.`);
  if (onlyWounds(target) && loss > 0 && Number(target.system.wounds.value) <= 0)
    log.lines.push(`${target.name} (НПС) погибает: раны исчерпаны, критического урона у НПС нет.`);
  if (target.system.wounds.value < 0 && loss) {
    const sev=-target.system.wounds.value,text=sev>CRITICAL_DEATH?`Критический урон больше ${CRITICAL_DEATH} — персонаж погибает.`:criticalText(c.damageType||w.damageType,zone,sev);
    log.lines.push(`Критический урон ${sev} / ${CRITICAL_DEATH}, ${c.damageType || w.damageType}, ${zones[zone]}: ${text}`);
    try{await target.setFlag('koronus','lastCritical',{severity:sev,zone,type:c.damageType||w.damageType,text,time:Number(game.time?.worldTime)||0});}catch{}
  }
  // Критический результат «умирает» без спасброска — цель погибает: отметка на токене и в инициативе.
  if (target.system.wounds.value < 0 && loss) {
    const ct = criticalText(c.damageType||w.damageType,zone,-target.system.wounds.value);
    if (/умира|погиба|мёртв|мертв|гибнет|умер/i.test(ct)) {
      if (/тест/i.test(ct)) log.lines.push(`${target.name}: смерть зависит от теста из таблицы критического урона — при провале отметьте «Мёртв» в инициативе.`);
      else { await markDead(target); log.lines.push(`${target.name} погибает.`); }
    }
  }
  if (target.system.wounds.value < 0 && loss && protectionFor(target, "criticalEffects"))
    log.lines.push(`${target.name}: защищён от эффектов критического урона — применяется только смерть, остальные эффекты игнорируются.`);
  if (target.system.wounds.value < 0 && criticalLoss > 0) {
    const {unityRitualCritical}=await import('../talents/session.mjs');
    await unityRitualCritical(target, log);
  }
  const sourceToken = c.sourceToken || tokenFor(attacker),
    targetToken = c.targetToken || tokenFor(target);
  for (const id of ["tearing", "primitive", "scatter", "accurate", "unstable"])
    if (p.has(id) && (id !== "accurate" || (c.aim > 0 && !p.has("inaccurate"))))
      animate(id, sourceToken, targetToken, event, {
        intensity: dmg.unstableDie,
      });
  if (p.has("flame") && !w.noIgnite) {
    const r = await check(target, "agility", (hasRuleTalent(attacker, "Зачищай и очищай!") ? -20 : 0) + twinFlame(w).ignite, log, twinFlame(w).ignite ? `Избежать горения (спаренный огнемёт ${twinFlame(w).ignite})` : "Избежать горения");
    if (!r.success && (await condition(target, "burning")))
      animate("burning", sourceToken, targetToken, event);
  }
  if (p.has("snare")) {
    const r = await check(target, "agility", takeAliveAgainst(attacker) ? -10 : 0, log, takeAliveAgainst(attacker) ? "Избежать пут (Взять живым! −10)" : "Избежать пут");
    if (!r.success && (await condition(target, "restrained")))
      animate("snare", sourceToken, targetToken, event);
  }
  if(w.id==='mutation-natural'&&mutations.includes('Яд')&&!immune(target,'toxic')){
    const save=await check(target,'toughness',0,log,'Ядовитое · сопротивление яду');
    if(!save.success){const amount=(await log.roll('1d10')).total;await applyWeaponHit(attacker,{...w,id:'mutation-poison',traits:[],damage:'1d10'},target,zone,{...c,fixedDamage:amount,ignoreArmor:true},log,event+':poison');}
  }
  if(criticalLoss>0&&targetMutations.includes('Богохульная плоть'))await target.setFlag('koronus','blasphemousFear',{combatId:activeCombat()?.id,round:activeCombat()?.round,untilTime:(Number(game.time?.worldTime)||0)+6});
  if (loss > 0 && p.has("toxic") && !immune(target, "toxic")) {
    const r = await check(
      target,
      "toughness",
      -5 * loss,
      log,
      "Сопротивление яду",
    );
    if (!r.success) {
      const poison = (await log.roll("1d10")).total;
      await loseWounds(target, poison);
      log.lines.push(`Яд: ещё ${poison} ран без брони и БВ.`);
      animate("toxic", sourceToken, targetToken, event);
    }
  }
  if (loss > 0 && p.has("shocking")) {
    const r = await check(
      target,
      "toughness",
      takeAliveAgainst(attacker) ? 0 : 10 * armor.rating,
      log,
      takeAliveAgainst(attacker) ? "Сопротивление шоку (Взять живым!: без бонуса брони)" : "Сопротивление шоку",
    );
    if (!r.success) {
      const rounds = Math.ceil(loss / 2);
      if (await condition(target, "stunned", rounds)) {
        log.lines.push(`Оглушение: ${rounds} раунд(а).`);
        animate("shocking", sourceToken, targetToken, event);
      }
    }
  }
  return dmg;
}
export async function overheat(actor, w, c, log, event, source) {
  w.jammed = false;
  w.cooldown = 2;
  w.cooldownKind = "overheat";
  log.lines.push("Перегрев: пропустить следующий раунд.");
  animate("overheat", source, source, event);
  if (c.drop) {
    w.equipped = false;
    w.carried = false;
    log.lines.push("Оружие брошено: самоповреждения нет.");
    return;
  }
  const hand = ["Пистолет", "Лёгкое"].includes(w.weaponClass)
    ? w.heldHand || "rightArm"
    : (await log.roll("1d10")).total <= 5
      ? "rightArm"
      : "leftArm";
  const dmg = await rawDamage(
      { ...w, traits: [], penetration: 0 },
      { strengthBonus: 0 },
      log,
    ),
    armor = record(actor).armor[hand].rating,
    tb = effectiveStat(actor, "t").bonus,
    loss = Math.max(0, dmg.damage - armor - tb);
  await loseWounds(actor, loss);
  log.lines.push(
    `Перегрев: ${zones[hand]}, энергетический урон, ББ 0, потеря ран ${loss}.`,
  );
}
async function parry(defender, dw, attacker, aw, c, log, event) {
  canAct(defender);
  if(dw.psychicCast&&!defender.getFlag('koronus','psychicState')?.casts?.some(x=>x.id===dw.psychicCast&&x.active!==false&&!x.disabled&&(x.end==null||x.end>(game.time.worldTime||0))))throw Error('Психическое оружие больше не активно.');
  if (featureEffects(defender).effects.some((e) => e.type === "frenzy")&&!hasRuleTalent(defender,'Боевая ярость'))
    throw new Error("В Неистовстве нельзя парировать.");
  readiness({ ...dw, jammed: false, cooldown: 0, reloadRemaining: 0 }, c);
  const mod = parryModifier(dw, aw, {
    ...c,
    fatigue: defender.system.fatigue.value > 0,
    modifier: Number(c.defenseModifier) || 0,
    trained: trainedWith(defender,dw),
  });
  await spendAction(defender, 0, 'parry');
  const source = statSources(defender.system, flags(defender), "ws"),
    vet = veteranReflexes(defender) ? veteranPilotTarget(defender) : null,
    parryBase = Math.max(source.total, vet ?? -Infinity);
  if (vet != null && vet > source.total) log.lines.push("Рефлексы ветерана: вместо Ближнего боя для парирования — Пилотирование (прыжковый ранец).");
  const d = await log.roll("1d100"),
    r = test(d.total, parryBase + mod + navigatorDefense(defender, attacker) + requireResolved(modifiersFor(defender,{stat:"ws",purpose:"parry",targetUuid:attacker?.uuid},{target:attacker})).value);
  log.lines.push(
    `${defender.name}: парирование ${d.total}/${r.target}, ${outcome(r)}.`,
  );
  for (const id of ["unbalanced"])
    if (properties(dw).has(id))
      animate(
        id,
        c.attackerToken || tokenFor(attacker),
        c.defenderToken || tokenFor(defender),
        event,
      );
  if (r.success) await armCounter(defender, dw, attacker, log);
  if (r.success) {
    for (const id of ["balanced", "defensive", "power"])
      if (properties(dw).has(id))
        animate(
          id,
          c.attackerToken || tokenFor(attacker),
          c.defenderToken || tokenFor(defender),
          event,
        );
    if (
      properties(dw).has("power") &&
      !properties(aw).has("power") &&
      !aw.natural &&
      !aw.warp &&
      !forceUnbreakable(aw)
    ) {
      const destroy = await log.roll("1d100");
      log.lines.push(`Силовое поле: ${destroy.total}/75.`);
      if (destroysWeapon(dw, aw, destroy.total)) {
        aw.destroyed = true;
        aw.equipped = false;
        await saveWeapon(attacker, aw);
        log.lines.push(`Уничтожено: ${aw.name}.`);
        animate(
          "destroyed",
          c.defenderToken || tokenFor(defender),
          c.attackerToken || tokenFor(attacker),
          event,
        );
      }
    }
  }
  return r;
}
async function defense(target, attacker, w, c, log, event) {
  if (!c.defense || c.defense === "none") return false;
  if (c.defense === "parry") {
    const dw = record(target).weapons.find((x) => x.id === c.defenderWeapon);
    if (!dw) throw new Error("Выберите оружие для парирования.");
    const ok = (await parry(target, dw, attacker, w, c, log, event)).success;
    if (ok) await markRiskyDodge(target, attacker, c, log);
    return ok;
  }
  if (c.defense === "dodge") {
    if(ironcladWorn(target)){log.lines.push(`${target.name}: в «Броненосце» Уклонение автоматически провалено.`);return 0;}
    canAct(target);
    await spendAction(target, 0, 'dodge');
    let exit;
    if (c.area && c.narrative) {
      const spatial = c.spatial || c;
      if (spatial.canExitArea === undefined)
        throw new MissingContext("Возможность выхода из области неизвестна.", [
          "canExitArea",
        ]);
      if (
        !spatial.canExitArea ||
        (spatial.distanceToAreaEdge !== undefined &&
          spatial.distanceToAreaEdge > effectiveStat(target, "ag").bonus)
      ) {
        log.lines.push(
          `${target.name}: уклонение автоматически провалено — нельзя покинуть область за бонус Ловкости.`,
        );
        return 0;
      }
      exit = { narrative: true };
    }
    if (c.area && !c.narrative) {
      const token = c.targetToken,
        scene = token.parent;
      exit = escapePoint(
        center(token),
        c.area,
        effectiveStat(target, "ag").bonus * meters(scene),
        [...(scene.walls || [])],
      );
      if (!exit) {
        log.lines.push(
          `${target.name}: уклонение автоматически провалено — нельзя покинуть область за бонус Ловкости.`,
        );
        return 0;
      }
    }
    const cleanse = (properties(w, c).has("flame") && hasRuleTalent(attacker, "Зачищай и очищай!") ? -20 : 0) + (properties(w, c).has("flame") ? twinFlame(w).dodge : 0);
    if (properties(w, c).has("flame") && hasRuleTalent(attacker, "Зачищай и очищай!")) log.lines.push("Зачищай и очищай!: −20 к уклонению от пламени.");
    if (properties(w, c).has("flame") && twinFlame(w).dodge) log.lines.push(`Спаренный огнемёт: ${twinFlame(w).dodge} к уклонению от пламени.`);
    const d = await log.roll("1d100"),
      veteran = veteranReflexes(target) ? veteranPilotTarget(target) : null,
      r = test(
        d.total,
        Math.max(dodgeTarget(target), veteran ?? -Infinity) + cleanse + (Number(c.dodgeModifier) || 0) + navigatorDefense(target, attacker) -
          (target.system.fatigue.value > 0 && !protectionFor(target, "fatigue")
            ? 10
            : 0),
      );
    if (veteran != null && veteran > dodgeTarget(target)) log.lines.push("Рефлексы ветерана: вместо Уклонения — Пилотирование (прыжковый ранец).");
    log.lines.push(
      `Уклонение ${target.name}: ${d.total}/${r.target}, ${outcome(r)}.`,
    );
    if (r.success) await markRiskyDodge(target, attacker, c, log);
    if (r.success && exit) {
      if (exit.narrative) {
        log.lines.push(
          `${target.name}: вышел из области поражения (условия ведущего).`,
        );
        return true;
      }
      await c.targetToken.update({
        x: exit.x - (c.targetToken.width * c.targetToken.parent.grid.size) / 2,
        y: exit.y - (c.targetToken.height * c.targetToken.parent.grid.size) / 2,
      });
      return true;
    }
    return r.success ? 1 + r.degrees : 0;
  }
  throw new Error("Неизвестная защита.");
}
export async function resolvePsychicHits(attacker, target, weapon, hits, context, log, event) {
  const results=[]; let dodged=0, defenseChecked=false;
  for(let i=0;i<hits;i++){
    if(await resolveField(target,log,event+':'+i,{...context,zone:'body',weapon})){results.push({blocked:true,damage:0});continue;}
    if(!defenseChecked){defenseChecked=true;dodged=await defense(target,attacker,weapon,context,log,event);}
    if(dodged>0){dodged--;results.push({dodged:true,damage:0});continue;}
    results.push(await applyWeaponHit(attacker,weapon,target,context.hitZone||'body',{...context,[FIELD_RESOLVED]:true,firstAttack:await beginArmorAttack(target,event)},log,event+':'+i));
  }
  return results;
}
async function makeArea(scene, point, w, event, log) {
  const p = properties(w),
    data = {
      t: "circle",
      x: point?.x,
      y: point?.y,
      direction: 0,
      angle: 360,
      distance: blastRadius(w),
      fillColor: "#c89e47",
      borderColor: "#ffbb55",
      user: game.user.id,
      flags: { koronus: { weaponArea: event } },
    };
  if (p.has("smoking")) {
    const diameter = (await log.roll("3d10")).total,
      rounds = (await log.roll("2d10")).total;
    data.distance = diameter / 2;
    data.fillColor = "#777777";
    data.flags.koronus.smoke = { remaining: rounds, diameter };
    log.lines.push(
      `Дым: диаметр ${diameter} м, ${rounds} раундов. Стрельба сквозь дым −20; скрытность в дыму +10.`,
    );
  }
  if (!scene) {
    log.lines.push(
      p.has("smoking")
        ? "Дым: область определяет ведущий."
        : `Область взрыва: радиус ${blastRadius(w)} м; состав подтвердил ведущий.`,
    );
    return data;
  }
  return (await scene.createEmbeddedDocuments("MeasuredTemplate", [data]))[0];
}
export function smokeOnLine(scene, a, b) {
  return scene.templates?.some((t) => {
    if (!t.getFlag("koronus", "smoke")) return false;
    const r = t.distance * meters(scene),
      dx = b.x - a.x,
      dy = b.y - a.y,
      k = cap(
        ((t.x - a.x) * dx + (t.y - a.y) * dy) / (dx * dx + dy * dy || 1),
        0,
        1,
      );
    return Math.hypot(a.x + k * dx - t.x, a.y + k * dy - t.y) <= r;
  });
}
export function smokeSkillBonus(actor, key) {
  if (key !== "concealment") return 0;
  const token = tokenFor(actor);
  if (!token)
    return gameplayMode() === "narrative" && environment(actor).smoke === true
      ? 10
      : 0;
  return smokeOnLine(token.parent, center(token), center(token)) ? 10 : 0;
}
function ableToReact(actor) {
  try {
    canAct(actor);
    return true;
  } catch {
    return false;
  }
}
function availableReactionChoices(defender, attackingWeapon) {
  const combat=activeCombat();
  if(!combat?.started || !combat.combatants?.some(c=>c.actor?.uuid===defender.uuid) || combat.combatant?.actor?.uuid===defender.uuid || !ableToReact(defender))return [];
  const state=turnState(defender,combat),bonuses=reactionBonuses(defender),choices=[];
  if(allOutBlocks(defender,state))return choices;
  if(reactionSlot(state,'dodge',bonuses)&&!ironcladWorn(defender))choices.push({kind:'dodge',label:'Уклониться'});
  if(attackingWeapon.kind==='melee'&&reactionSlot(state,'parry',bonuses))for(const weapon of record(defender).weapons){
    try{readiness({...weapon,jammed:false,cooldown:0,reloadRemaining:0});parryModifier(weapon,attackingWeapon,{trained:trainedWith(defender,weapon)});choices.push({kind:'parry',weaponId:weapon.id,label:`Парировать · ${weapon.name}`});}catch{/* This weapon cannot parry this attack. */}
  }
  return choices;
}
function helpless(actor) {
  return (
    hasCondition(actor, "restrained") ||
    hasCondition(actor, "unconscious") ||
    fearRestriction(actor)==='unconscious' ||
    hasCondition(actor, "helpless") ||
    actor.system.fatigue.value > effectiveStat(actor, "t").bonus
  );
}
function runningTarget(actor){
  const combat=activeCombat(),last=actor?.getFlag?.('koronus','lastRun');
  if(!combat?.started||last?.combat!==combat.id)return false;
  if(last.round===combat.round)return true;
  if(last.round!==combat.round-1)return false;
  const members=Array.from(combat.combatants||[]),index=members.findIndex(c=>c.actor?.uuid===actor.uuid);
  return index>=0&&Number(combat.turn)<index;
}
export async function execute(actor, w, action, c, event, internal = {}) {
  const log = createEventLog();
  if(['attack','aim','damage'].includes(action))w=actorWeaponProfile(actor,w);
  // Случайный радиус взрыва (Танкрывалка: Взрыв 1к5−3) — бросается на каждую атаку.
  if(action==='attack'&&w.propertyParameters?.radiusFormula){const m=String(w.propertyParameters.radiusFormula).match(/^(\d+d\d+)([+-]\d+)?$/);if(m){const r=(await new Roll(m[1]).evaluate()).total+(Number(m[2])||0);w={...w,propertyParameters:{...w.propertyParameters,radius:Math.max(1,r)}};log.lines.push(`${w.name}: радиус взрыва ${w.propertyParameters.radiusFormula} = ${r}${r<1?' — взрыв почти без площади (1 м)':''}.`);}}
  const unarmedOriginal=w?.kind==='melee'&&['Безоружное','Unarmed'].includes(w.weaponClass)?w:null;
  if(unarmedOriginal)w=unarmedProfile(actor,actorWeaponProfile(actor,w));
  if(w.psychicCast&&!actor.getFlag('koronus','psychicState')?.casts?.some(x=>x.id===w.psychicCast&&x.active!==false&&!x.disabled&&(x.end==null||x.end>(game.time.worldTime||0))))throw Error('Психическое оружие больше не активно.');
  c = {
    ...c,
    trained: trainedWith(actor,w),
    ignoreRunningTarget: featureEffects(actor).effects.some(e=>e.type==='ignoreRunningTarget'),
    braced: w.braced||ironcladPowered(actor)||hasRuleTalent(actor,'Бугрящиеся бицепсы')||hasRuleTalent(actor,'Автостабилизация')||hasRuleTalent(actor,'Усиленный бионический каркас'),
    ignoreLongRange:hasRuleTalent(actor,'Меткий стрелок'),
    blindFighting:hasRuleTalent(actor,'Бой вслепую'),
    calledShotPenalty:calledShotPenalty(actor,w.kind),
  };
  if (!compatibleTarget(actor))
    throw new Error("Оружие доступно персонажам и NPC.");
  if (action === "damage") {
    const last = actor.getFlag("koronus", "weaponLastResult");
    if (last?.weaponId === w.id) {
      log.lines.push(
        "Повторное применение урона заблокировано. Результат последней атаки:",
        ...last.lines,
      );
      return log;
    }
    const dmg = await rawDamage(
      w,
      { strengthBonus: effectiveStat(actor, "s").bonus },
      log,
    );
    log.lines.push(
      `Проверочный урон ${dmg.damage}. Для применения к цели используйте «Атака».`,
    );
    return log;
  }
  if (action === "round") {
    if (activeCombat()?.started)
      throw new Error("В бою используйте переход хода/раунда Foundry.");
    const scene = tokenFor(actor)?.parent;
    const actors = [
      ...new Map(
        [actor, ...(scene?.tokens || []).map((t) => t.actor)]
          .filter(compatibleTarget)
          .map((a) => [a.uuid, a]),
      ).values(),
    ];
    if (gameplayMode() === "narrative") {
      for (const p of Array.from(game.actors||[]).map(a=>({actorUuid:a.uuid}))) {
        const a = await actorDocument(p.actorUuid);
        if (compatibleTarget(a) && !actors.some((x) => x.uuid === a.uuid))
          actors.push(a);
      }
    }
    for (const a of actors) await tickActor(a, log, event);
    await tickSmoke(scene);
    if (game.time?.advance) await game.time.advance(6);
    return log;
  }
  if (action === "escape" || action === "extinguish") {
    if (
      hasCondition(actor, "stunned") ||
      actor.system.fatigue.value > effectiveStat(actor, "t").bonus ||
      (hasCondition(actor, "burning") && actor.getFlag("koronus", "firePanic"))
    )
      throw new Error(
        "Оглушение, потеря сознания или паника не позволяют действовать.",
      );
    if (
      action === "extinguish" &&
      (hasCondition(actor, "restrained") ||
        actor.getFlag("koronus", "firePanic"))
    )
      throw new Error("Сейчас персонаж не может тушить пламя.");
    const id = action === "escape" ? "restrained" : "burning";
    if (!hasCondition(actor, id)) throw new Error("Это состояние отсутствует.");
    await spendAction(actor, 2);
    const key =
        action === "escape" && c.escape === "strength" ? "strength" : "agility",
      r = await check(
        actor,
        key,
        action === "extinguish" ? -20 : 0,
        log,
        action === "escape" ? "Освобождение" : "Сбить пламя",
      );
    if (r.success) await removeCondition(actor, id);
    return log;
  }
  if (
    w.mountedTo &&
    ["attack", "aim"].includes(action) &&
    !internal.cyberSource
  )
    throw Error(
      "Подключённое оружие управляется через раздел Кибернетика. Снимите связь БМУ для обычного применения.",
    );
  if (
    w.cyberSource &&
    !internal.cyberSource &&
    ["attack", "aim"].includes(action)
  ) {
    const owner = implants(actor).find((i) => i.id === w.cyberSource);
    if (owner && ["weaponMiu", "ballistic"].includes(owner.profileId))
      throw Error(
        "Используйте кнопку выстрела в разделе Кибернетика: у этого оружия особая стоимость и ограничение раунда.",
      );
  }
  if (w.cyberSource) {
    const implant = implants(actor).find((i) => i.id === w.cyberSource);
    if (!implant) throw Error("Источник встроенного оружия отсутствует.");
    const issues = useIssues(actor, implant);
    if (issues.length) throw Error(issues.join(" "));
  }
  canAct(actor, { forced: !!internal.forced });
  if (action === "aim") {
    if (!w.equipped || !w.carried || w.destroyed)
      throw new Error("Сначала возьмите исправное оружие в руки.");
    const pair = await resolvePair(actor, c),
      target = pair.target.actor;
    if (!compatibleTarget(target))
      throw new Error("Выберите цель прицеливания.");
    const bonus = c.aim === 20 ? 20 : 10;
    await spendAction(actor, bonus / 10);
    await actor.setFlag("koronus", "weaponAim", {
      weapon: w.id,
      target: c.target,
      bonus,
    });
    log.lines.push(
      `Прицеливание +${bonus}: следующая атака этим оружием по этой цели. Другое действие, движение или реакция снимает бонус.`,
    );
    if (properties(w).has("inaccurate") || properties(w).has("accurate"))
      animate(
        properties(w).has("inaccurate") ? "inaccurate" : "accurate",
        tokenFor(actor),
        pair.target.token,
        event,
      );
    return log;
  }
  if (action === "clearJam") {
    if (!w.jammed) throw new Error("Оружие не заклинило.");
    await spendAction(actor, 2);
    const r = await check(
      actor,
      "ballisticSkill",
      w.trained ? 0 : -20,
      log,
      "Устранение осечки",
    );
    if (r.success) {
      w.jammed = false;
      w.ammo = 0;
      await saveWeapon(actor, w);
      log.lines.push(
        "Осечка устранена. Боезапас потерян: требуется перезарядка.",
      );
    }
    return log;
  }
  if (action === "reload") {
    if(w.disposable)throw new Error("Одноразовую пусковую установку нельзя перезарядить.");
    if (!w.carried || (!w.equipped && w.weaponClass !== 'Метательное') || w.destroyed || w.jammed || w.cooldown)
      throw new Error("Сначала приведите оружие в рабочее состояние.");
    const changingRounds=w.bookFamily!=='launcher'&&c.specialRounds!==undefined&&String(c.specialRounds||'')!==String(w.specialRounds||'');
    if (w.kind !== "ranged" || (w.ammo === w.ammoMax && !w.reloadRemaining && !changingRounds))
      throw new Error("Перезарядка не требуется.");
    const data=readCombat(actor.getFlag('koronus','combatData')),profileId=c.ammoProfile||w.nextAmmoProfile||w.ammoProfile;
    if(w.bookFamily==='launcher'&&profileId&&w.ammoProfile&&profileId!==w.ammoProfile&&w.ammo>0)
      throw Error('Чтобы сменить вид снаряда, сначала израсходуйте заряженные боеприпасы.');
    const profile=w.bookFamily==='launcher'&&profileId?ammoChoices(w).find(a=>a.id===profileId):null;
    if(w.bookFamily==='launcher'&&profileId&&!profile)throw Error('Этот снаряд не подходит к оружию.');
    if(w.needsAmmoProfile&&!profile)throw Error('Выберите снаряд перед перезарядкой.');
    // 0.116.0: смена типа патронов у обычного оружия — остаток магазина возвращается в запас.
    const roundsWanted=w.bookFamily!=='launcher'&&c.specialRounds!==undefined?String(c.specialRounds||''):w.bookFamily!=='launcher'&&w.nextSpecialRounds!==undefined?String(w.nextSpecialRounds||''):null;
    let roundsSwap=false;
    if(roundsWanted!==null){
      const round=roundsWanted?specialRoundChoices(w).find(a=>a.id===roundsWanted):null;
      if(roundsWanted&&!round)throw Error('Эти патроны не подходят к оружию.');
      const curKey=w.specialRounds?profileKey(w.specialRounds):roundsKey(w),wantKey=round?profileKey(round.id):roundsKey(w);
      if(curKey!==wantKey){
        if(reserveCount(data,wantKey)<1)throw Error(`Нет при себе: ${stockLabel(wantKey,data)}. Добавьте их в «Снаряжение → Боеприпасы».`);
        roundsSwap=true;
      }
    }
    const swapKey=roundsWanted===null?null:roundsWanted?profileKey(roundsWanted):roundsKey(w);
    if(roundsSwap&&w.ammo>0&&!w.reloadRemaining){
      addStock(data,w.specialRounds?profileKey(w.specialRounds):roundsKey(w),w.ammo);
      log.lines.push(`Магазин сменён: ${w.ammo} патронов возвращено в запас.`);w.ammo=0;
    }
    const finalRounds=roundsWanted!==null?roundsWanted:String(w.specialRounds||'');
    const capacity=w.bookFamily!=='launcher'&&finalRounds&&ROUND_EFFECTS[finalRounds]?.mag?ROUND_EFFECTS[finalRounds].mag:w.ammoMax;
    const key=swapKey||stockKey(w,profileId),required=Math.max(0,capacity-w.ammo);
    if(required>0&&reserveCount(data,key)<1)throw Error(`Нет подходящих боеприпасов при себе: ${stockLabel(key,data)}. Добавьте их в «Снаряжение → Боеприпасы».`);
    const needed = w.reloadRemaining || reloadUnits(actor, w);
    await spendAction(actor, needed === 0 ? 0 : 1, false, false, false, 'Перезарядка');
    w.reloadRemaining = Math.max(0, needed - 1);
    if (!w.reloadRemaining){
      const count=Math.min(required,reserveCount(data,key));takeStock(data,key,count);
      if(profile)Object.assign(w,equipAmmunition(w,profile));
      w.ammo+=count;w.nextAmmoProfile='';
      if(roundsWanted!==null){
        const round=roundsWanted?AMMUNITION.find(a=>a.id===roundsWanted):null;
        w.specialRounds=round?round.id:'';delete w.nextSpecialRounds;
        w.ammoProfileNotes=round?`Особые патроны «${round.name}». ${roundsSummary(round.id,w.weaponClass)||`${round.notes} (применяет ведущий).`}`:'';
        if(round)log.lines.push(`Заряжены особые патроны: ${round.name}.`);
      }
    }else{if(profileId)w.nextAmmoProfile=profileId;if(roundsWanted!==null)w.nextSpecialRounds=roundsWanted;}
    data.weapons=upsertById(data.weapons,w);
    await actor.update({'flags.koronus.combatData':data});
    log.lines.push(
      w.reloadRemaining
        ? `Перезарядка: осталось ${w.reloadRemaining} частичных действий.`
        : `Перезарядка завершена: в оружии ${w.ammo}/${capacity}, запас ${reserveCount(data,key)}.`,
    );
    animate(
      properties(w).has("customised") ? "customised" : "reload",
      tokenFor(actor),
      tokenFor(actor),
      event,
    );
    return log;
  }
  if (
    c.point &&
    !internal.forced &&
    !["blast", "flame", "smoking"].some((id) => properties(w, c).has(id))
  )
    throw Error("Точку можно выбрать только для оружия с областью поражения.");
  const pair = await resolvePair(actor, c);
  let target = pair.target.actor,
    td = pair.target.token;
  const
    source = pair.source.token,
    scene = pair.scene,
    px = pair.px,
    origin = pair.origin,
    aim = pair.aim;
  const maneuver=action==='attack'&&pair.mode==='tactical'&&target?await resolveManeuver(actor,w,source,td,c):null;
  if(maneuver){c.modifier=(Number(c.modifier)||0)+maneuver.bonus;c.aim=0;internal={...internal,actionUnits:maneuver.cost};log.lines.push(maneuver.description);}
  let assaultStyle=maneuver?.kind==='charge'?'charge':'';
  if(action==='attack'&&c.attackStyle==='allOut'&&!maneuver){
    if(w.kind!=='melee')throw Error('Безоглядная атака выполняется холодным оружием.');
    if(c.calledZone)throw Error('Безоглядная атака не совмещается с точечной атакой.');
    const plan=assaultPlan(actor,'allOut');c.modifier=(Number(c.modifier)||0)+plan.bonus;c.aim=0;internal={...internal,actionUnits:plan.units};log.lines.push(plan.label);assaultStyle='allOut';
  }
  if(action==='attack'&&c.attackStyle==='supportFire'){
    if(!hasRuleTalent(actor,'Огневая поддержка'))throw Error('Нужен талант «Огневая поддержка».');
    if(w.kind!=='ranged')throw Error('Огневая поддержка — выстрел из дальнобойного оружия.');
    const plan=assaultPlan(actor,'supportFire');w={...w,mode:'single'};c.modifier=(Number(c.modifier)||0)+plan.bonus;c.aim=0;
    internal={...internal,actionUnits:0,reaction:true,extraAttack:true};log.lines.push(plan.label);
  }
  if(action==='attack'&&c.attackStyle==='furious'){
    if(w.kind!=='melee')throw Error('Дополнительная атака выполняется холодным оружием.');
    const ready=await consumeFurious(actor,w);c.modifier=(Number(c.modifier)||0)+ready.bonus;c.aim=0;
    internal={...internal,actionUnits:0,reaction:'furious',extraAttack:true};log.lines.push(`${ready.talent}: дополнительная атака за реакцию, +${ready.bonus}.`);
  }
  if(action==='attack'&&['stun','takedown'].includes(c.attackStyle)){
    if(w.kind!=='melee')throw Error(`${c.attackStyle==='stun'?'Оглушение':'Нокдаун'} выполняется холодным оружием или без оружия.`);
    const plan=c.attackStyle==='stun'?stunPlan(actor):takedownPlan(actor);
    c.modifier=(Number(c.modifier)||0)+plan.bonus;c.aim=0;c.calledZone='';c[c.attackStyle==='stun'?'stunAttempt':'takedown']=true;
    internal={...internal,actionUnits:plan.units};log.lines.push(plan.label);
  }
  if(action==='attack'&&c.attackStyle==='counter'){
    if(w.kind!=='melee')throw Error('Контратака выполняется холодным оружием.');
    const ready=await consumeCounter(actor,w,target);c.modifier=(Number(c.modifier)||0)+ready.bonus;c.aim=0;c.calledZone='';
    internal={...internal,actionUnits:0,free:true,extraAttack:true};log.lines.push(ready.label);
  }
  if(action==='attack'&&target&&!internal.free&&!internal.extraAttack&&!maneuver){const v=await vigilAttack(actor,target);if(v){c.modifier=(Number(c.modifier)||0)+v.bonus;c.aim=0;internal={...internal,actionUnits:0,reaction:true,extraAttack:true};log.lines.push(v.label);}}
  if(action==='attack'&&pair.mode==='tactical'&&target&&td&&activeCombat()?.started){
    if(pair.spatial.lineOfSight===false)throw Error('Линию атаки перекрывает преграда.');
    canAct(actor,{forced:!!internal.forced});
    readiness(w,{...c,distance:pair.spatial.distance});
    const preflightProfile=attackProfile(w,c),preflightUnits=internal.actionUnits??
      (c.calledZone||preflightProfile.cone||w.mode!=='single'?2:1)+(c.aim===10&&!c.useAim?1:0);
    if(!internal.free)await spendAction(actor,preflightUnits,internal.reaction||false,!internal.extraAttack,true);
    const combat=activeCombat(),members=Array.from(combat.turns||combat.combatants||[]);
    const protectors=Array.from(scene.tokens||[]).filter(token=>{
      const protector=token.actor;
      return protector&&protector.uuid!==target.uuid&&protector.uuid!==actor.uuid&&
        token.disposition===td.disposition&&hasRuleTalent(protector,'Спаситель')&&
        protector.getFlag('koronus','guardianUsedCombat')!==combat.id&&
        members.some(member=>member.actor?.uuid===protector.uuid)&&
        !sightBlocked(token,td)&&
        Math.hypot(tokenCenter(token).x-tokenCenter(td).x,tokenCenter(token).y-tokenCenter(td).y)<=2*sceneScale(scene);
    });
    for(const guardianToken of protectors){
      const guardian=guardianToken.actor;
      const pick=await requestTalentChoice(guardian,'Спаситель',`Атака по ${target.name}. Можно поменяться местами и стать целью. Следующий ход будет потрачен целиком. Один раз за бой.`,[
        {id:'protect',label:'Защитить союзника'},{id:'pass',label:'Не вмешиваться'}]);
      if(pick!=='protect')continue;
      const member=members.find(row=>row.actor?.uuid===guardian.uuid),index=members.indexOf(member);
      const nextRound=(Number(combat.round)||0)+(index<=(Number(combat.turn)||0)?1:0);
      await guardian.setFlag('koronus','guardianUsedCombat',combat.id);
      await guardian.setFlag('koronus','guardianDebtTurn',`${combat.id}:${nextRound}:${member.id||guardian.uuid}`);
      const old={x:td.x,y:td.y},newPosition={x:guardianToken.x,y:guardianToken.y};
      if(scene.updateEmbeddedDocuments)await scene.updateEmbeddedDocuments('Token',[{_id:td.id,...newPosition},{_id:guardianToken.id,...old}]);
      else{await td.update(newPosition);await guardianToken.update(old);}
      log.lines.push(`Спаситель: ${guardian.name} поменялся местами с ${target.name}, принял атаку и потратит все действия своего следующего хода.`);
      target=guardian;td=guardianToken;pair.target={actor:guardian,token:guardianToken};
      break;
    }
  }
  requireSpatial(pair, ["distance"]);
  const distance = pair.spatial.distance,
    targetId = target?.uuid || td?.uuid;
  if (!c.point && !compatibleTarget(target))
    throw Error("Выберите персонажа или NPC целью.");
  if (action === "parry") {
    const aw = record(target).weapons.find((x) => x.id === c.attackerWeapon);
    if (!aw) throw Error("Выберите атакующее оружие противника.");
    if (aw.kind !== "melee" || !aw.equipped || aw.destroyed || distance > 2)
      throw Error(
        "Парирование требует противника с холодным оружием в ближнем бою.",
      );
    await parry(
      actor,
      w,
      target,
      aw,
      {
        ...c,
        defenseModifier: c.modifier,
        attackerToken: td,
        defenderToken: source,
      },
      log,
      event,
    );
    return log;
  }
  requireSpatial(pair, ["lineOfSight"]);
  if (pair.spatial.lineOfSight === false)
    throw Error("Линию атаки перекрывает преграда.");
  if (pair.mode === "narrative") {
    requireSpatial(pair, ["visible"]);
    if (!pair.spatial.visible)
      throw Error("Цель не видна: ведущий должен разрешить условия атаки.");
  }
  c = {
    ...c,
    ...pair.spatial,
    sourceToken: source,
    attackerToken: source,
    defenderToken: td,
    distance,
    smoke:
      pair.mode === "tactical"
        ? smokeOnLine(scene, origin, aim)
        : (pair.spatial.smoke ?? environment(actor).smoke),
    fatigue: actor.system.fatigue.value > 0,
    targetStunned: hasCondition(target, "stunned"),
    targetRunning:runningTarget(target),
    targetHard:hasRuleTalent(target,'Трудная мишень'),
    strengthBonus: effectiveStat(actor, "s").bonus,
    talentDamage: damageTalentBonus(actor,w.kind)+(archMilitantWeaponBonus(actor,w)?2:0)+brutalChargeBonus(actor),
    wrathState: action==='attack'&&wrathReady(actor)?{...wrathReady(actor),actorUuid:actor.uuid,used:false}:null,
  };
  if(c.grapple&&(!activeCombat()?.started||!unarmedOriginal||grappleState(actor)||grappleState(target)))throw Error('Захват требует безоружной атаки по свободной цели в начатом бою.');
  if(w.kind==='melee'&&grappleState(target)){c.modifier=(Number(c.modifier)||0)+20;log.lines.push('Цель в захвате: +20 к Ближнему бою.');}
  if(action==='attack'&&w.kind==='ranged'){const mk=markerBonus(actor,target);if(mk){if((Number(c.aim)||0)<20){c.aim=20;}log.lines.push(`Целеуказатель (${mk.by}): атака по помеченной цели — как после полного прицеливания.`);if(mk.precise){c.modifier=(Number(c.modifier)||0)+mk.precise.modifier;c.ignoreCover=mk.precise.ignoreCover;log.lines.push(`Точное целеуказание: +10 и −${mk.precise.ignoreCover} ОБ укрытия.`);}}}
  if(action==='attack'){const risky=riskyDodgeBonus(actor,target,source);if(risky){c.modifier=(Number(c.modifier)||0)+risky;log.lines.push(`Рискованное уклонение: +${risky} на попадание по ${target.name}.`);}}
  if(action==='attack'&&w.kind==='melee'&&td){const n=unityAllies(actor,td,source);if(n){c.modifier=(Number(c.modifier)||0)+5*n;c.unityAllies=n;log.lines.push(`Сила в единстве: ${n} союзн. с Ритуалом единения — +${5*n} к проверке и +${n} к урону.`);}}
  if(action==='attack'){const ward=wardAttackPenalty(target);if(ward){c.modifier=(Number(c.modifier)||0)+ward;log.lines.push(`${faithWard(target).source}: атаки по ${target.name} получают ${ward}.`);}}
  if(action==='attack'&&w.kind==='melee'){const crowd=outnumberBonus(actor,pair.mode==='tactical'&&source&&td?sceneOutnumber(source,td):manualOutnumber(c));if(crowd.bonus)c.modifier=(Number(c.modifier)||0)+crowd.bonus;log.lines.push(...crowd.lines);}
  if(unarmedOriginal&&record(target).weapons.some(item=>item.carried&&item.equipped&&!item.destroyed&&(item.weaponClass!=='Безоружное'||hasRuleTalent(target,'Кулачный боец')||hasRuleTalent(target,'Мастер кулачного боя')))&&
      !hasRuleTalent(actor,'Кулачный боец')&&!hasRuleTalent(actor,'Мастер кулачного боя')){
    c.modifier=(Number(c.modifier)||0)-20;
    log.lines.push('Бой без оружия против вооружённой цели: −20 к Ближнему бою. «Кулачный боец» снимает этот штраф.');
  }
  {const bandId=w.kind==='ranged'?effectiveBand(w,c):null,bandName={point:'в упор',short:'близко',normal:'обычная',long:'далеко',extreme:'предельная'}[bandId],bandMod={point:30,short:10,long:-10,extreme:-30}[bandId]||0;
  log.lines.push(
    `Дистанция ${Number(distance).toFixed(1)} м${bandId?` — ${bandName} (${c.ignoreLongRange&&['long','extreme'].includes(bandId)?'штраф снят':`${bandMod>0?'+':''}${bandMod}`})`:''} · укрытие ${c.cover || 0} ОБ · прицеливание ${c.aim || 0} · ББ ${w.penetration} · ${pair.mode === "tactical" ? "условия сцены" : "условия ведущего"}.`,
  );}
  // 0.117.4: причины штрафов видны в карточке атаки.
  {const notes=[];
   if(c.trained===false||(c.trained===undefined&&w.trained===false))notes.push('без владения оружием −20');
   if(w.kind==='ranged'&&w.oneHandedBasic&&['Основное','Basic'].includes(w.weaponClass)&&!(w.upgrades||[]).includes('blackPistolGrip'))notes.push('лёгкое оружие в одной руке −20');
   if(w.specialRounds&&roundsAttackModifier(w))notes.push(`патроны ${roundsAttackModifier(w)>0?'+':''}${roundsAttackModifier(w)}`);
   if(notes.length)log.lines.push(`Поправки: ${notes.join(', ')}.`);}
  if(hasRuleTalent(actor,'Бортовой боец')&&w.kind==='ranged'&&(c.fleetPlanetOpen||scene?.getFlag?.('koronus','environment')?.planetSurface&&!scene?.getFlag?.('koronus','environment')?.enclosed)&&distance>2*w.range){const extra=distance>3*w.range?30:10;c.modifier=(Number(c.modifier)||0)-extra;log.lines.push(`Бортовой боец: дополнительный штраф −${extra} при дальней стрельбе на открытой поверхности планеты.`);}
  const savedAim = actor.getFlag("koronus", "weaponAim");
  if (c.useAim) {
    if (
      savedAim?.weapon !== w.id ||
      ![targetId, c.target].includes(savedAim?.target)
    )
      throw new Error(
        "Нет сохранённого прицеливания этим оружием по выбранной цели.",
      );
    c.aim = savedAim.bonus;
  } else if (c.aim > 10)
    throw new Error(
      "Полное прицеливание сначала выполните отдельным действием.",
    );
  const gear = attackGearContext(actor, target, {}, { source, target: td }),
    env = environment(actor, source);
  c = {
    ...c,
    ...gear,
    darkness: env.darkness,
    fatigue: c.fatigue && !protectionFor(actor, "fatigue"),
  };
  const perceptions = featureEffects(actor).effects.filter(
    (e) => e.type === "vision",
  );
  if (target && !detectionAllowed(actor, target, "visual"))
    throw new Error("Псайкер скрыт от вашего зрения. Выберите доступную цель; атаку по предполагаемому месту разрешает ведущий вручную.");
  if (
    target &&
    env.darkness === true &&
    perceptions.length &&
    perceptions.every((e) => !detectionAllowed(actor, target, e.mode))
  )
    throw new Error("Цель скрыта от действующих режимов зрения снаряжением.");
  const rage = featureEffects(actor).effects.some((e) => e.type === "frenzy");
  if (rage && !internal.forced) {
    if (w.kind !== "melee")
      throw new Error(
        "Неистовство требует атаковать ближайшего противника в ближнем бою.",
      );
    if (pair.mode === "narrative") {
      requireSpatial(pair, ["nearestEnemy"]);
      if (pair.spatial.nearestEnemy !== true)
        throw Error("Неистовство: подтвердите ближайшего противника.");
    }
    const foes = (scene?.tokens || []).filter(
      (t) =>
        t.actor && t.disposition !== source.disposition && t.disposition !== 0,
    );
    const nearest = foes.sort(
      (a, b) =>
        Math.hypot(center(a).x - origin.x, center(a).y - origin.y) -
        Math.hypot(center(b).x - origin.x, center(b).y - origin.y),
    )[0];
    if (nearest && nearest.id !== td.id)
      throw new Error("Неистовство: выберите ближайшего противника.");
  }
  readiness(w, c);
  const p = properties(w, c),
    profile = attackProfile(w, c);
  if(w.id==='mutation-bile'){internal={...internal,actionUnits:2};c.noParry=true;}
  if(action==='attack'&&c.calledZone&&(!Object.hasOwn(zones,c.calledZone)||w.mode!=='single'||p.has('blast')||p.has('flame')))
    throw Error('Точечная атака требует один обычный выстрел или удар и конкретную зону.');
  c.damageType = profile.damageType;
  if (w.kind === "melee" && distance > Math.max(2, w.meleeReach||0, scene?.grid.distance || 2))
    throw new Error("Цель вне досягаемости ближнего оружия.");
  if (c.defense === "dodge") {
    canAct(target);
    if (activeCombat()?.started && (allOutBlocks(target) || !reactionSlot(turnState(target,activeCombat()),'dodge',reactionBonuses(target))))
      throw new Error("Реакция защитника уже потрачена.");
  }
  if (c.defense === "parry") {
    if (w.kind !== "melee" || p.has("blast") || p.has("flame"))
      throw new Error("Эту атаку нельзя парировать.");
    const dw = record(target).weapons.find((x) => x.id === c.defenderWeapon);
    if (!dw) throw new Error("Выберите оружие защитника.");
    canAct(target);
    parryModifier(dw, w);
    readiness({ ...dw, jammed: false, cooldown: 0, reloadRemaining: 0 }, c);
  }
  // Validate EVERY area target before spending ammunition or creating templates.
  let targets;
  if (pair.mode === "narrative")
    targets =
      p.has("blast") || profile.cone
        ? await areaParticipants(pair, c)
        : [pair.target];
  else {
    let tokens = profile.cone
      ? scene.tokens.filter(
          (t) =>
            t.id !== source.id &&
            inArea(center(t), origin, aim, flameReach(w) * px, true,flameAngle(w)),
        )
      : target
        ? [td]
        : [];
    if (p.has("blast"))
      tokens = scene.tokens.filter((t) =>
        inArea(center(t), aim, aim, blastRadius(w) * px),
      );
    targets = tokens.map((token) => ({
      actor: token.actor,
      token,
      spatial: {},
    }));
  }
  targets = internal.air
    ? []
    : targets.filter((t) => compatibleTarget(t.actor));
  if (action === "attack" && !internal.air) {
    const {markShotAt,breakPinningByMelee}=await import('../combat/suppression.mjs');
    for (const t of targets) await dedSneakyFear(actor, t.actor, hasCondition(t.actor, "surprised"), log);
    if (w.kind === "ranged") for (const t of targets) await markShotAt(t.actor);
    else await breakPinningByMelee([actor, ...targets.map((t) => t.actor)], log);
  }
  if (actionContext())
    actionContext().areaActorUuids = targets.map((t) => t.actor.uuid);
  if (pair.mode === "narrative" && c.areaDodge)
    for (const t of targets) {
      if (t.spatial.canExitArea === undefined && c.canExitArea === undefined)
        throw new MissingContext(
          "Для уклонения из области ведущий должен подтвердить возможность выхода.",
          ["canExitArea"],
        );
    }
  if(!internal.free)await spendAction(
    actor,
    internal.actionUnits ??
      (c.calledZone||profile.cone || w.mode !== "single" ? 2 : 1) +
        (c.aim === 10 && !c.useAim ? 1 : 0),
    internal.reaction||false,
    !internal.extraAttack,
  );
  if(maneuver){await actor.setFlag('koronus','armedManeuver',null);
    if(maneuver.kind==='charge')await actor.setFlag('koronus','lastRun',{combat:activeCombat().id,round:activeCombat().round});}
  if(action==='attack'&&w.kind==='melee'&&source&&hasRuleTalent(actor,'Удар и отскок')&&activeCombat()?.started)
    await actor.setFlag('koronus','assassinStrikeReady',{turn:turnState(actor,activeCombat()).turn,tokenUuid:source.uuid,attackEvent:event});
  if(isLuminen(w)&&hasRuleTalent(actor,'Запас энергии'))log.lines.push(`Запас энергии: ${w.name} не вызывает усталости.`);
  else if(w.id===NAV_IMMOLATE_ID&&w.navigatorRank===1){
    const endurance=await check(actor,'toughness',20,log,`${w.name}: рутинный (+20) тест Выносливости`);
    if(!endurance.success){await actor.update({'system.fatigue.value':(Number(actor.system.fatigue?.value)||0)+1});log.lines.push(`${w.name}: +1 уровень усталости.`);}
  }
  else if(isLuminen(w)){
    const endurance=await check(actor,'toughness',0,log,`${w.name}: цена применения`);
    if(!endurance.success){await actor.update({'system.fatigue.value':(Number(actor.system.fatigue?.value)||0)+1});log.lines.push(`${w.name}: +1 уровень усталости.`);}
  }
  if(w.ammoProfileNotes||w.notes)log.lines.push(w.ammoProfileNotes||w.notes);
  const armorFirst = new Map();
  if (target)
    armorFirst.set(target.uuid, await beginArmorAttack(target, event));
  let r = { success: true, degrees: 0 },
    hits = 1,
    zone = "body",
    didJam = false;
  if (profile.projectile) {
    if (p.has("inaccurate") && c.aim > 0)
      animate("inaccurate", source, td, event);
    let d = await log.roll("1d100");
    const
      stat = statSources(
        actor.system,
        flags(actor),
        w.kind === "melee" ? "ws" : "bs",
      );
    // «Поиск пути» навигатора: Восприятие вместо Ближнего/Дальнего боя.
    const seekStat=seekPathActive(actor)?statSources(actor.system,flags(actor),'per'):null;
    if(seekStat&&seekStat.total>stat.total)log.lines.push(`Поиск пути: Восприятие ${seekStat.total} вместо ${w.kind==='melee'?'Ближнего':'Дальнего'} боя ${stat.total}.`);
    const attackTarget=Math.max(stat.total,seekStat?.total||0) +
        attackModifier(w, c) +
        (archMilitantWeaponBonus(actor,w)?10:0) +
        (c.targetSizeModifier || 0) +
        requireResolved(
          modifiersFor(actor, {
            ...c,
            targetUuid: target?.uuid,
            stat: w.kind === "melee" ? "ws" : "bs",
            purpose: "attack",
            limbs:
              w.cyberSource || w.mountedTo
                ? []
                : c.oneHanded ||
                    ["Пистолет", "Лёгкое", "Холодное"].includes(w.weaponClass)
                  ? [w.heldHand || "rightArm"]
                  : ["leftArm", "rightArm"],
            usingImplants: internal.cyberSource ? [internal.cyberSource] : [],
          }, {target}),
        ).value;
    r = test(d.total,attackTarget);
    const combat=activeCombat(),bladeStamp=combat?.started?`${combat.id}:${combat.round}`:null;
    if(!r.success&&bladeStamp&&w.kind==='melee'&&w.blade&&hasRuleTalent(actor,'Мастер клинка')&&actor.getFlag('koronus','blademasterUsed')!==bladeStamp){
      const picked=await requestTalentChoice(actor,'Мастер клинка',`Атака ${d.total} против ${r.target} не удалась. Один переброс за раунд.`,[
        {id:'reroll',label:'Перебросить атаку'},{id:'keep',label:'Оставить промах'}]);
      if(picked==='reroll'){
        await actor.setFlag('koronus','blademasterUsed',bladeStamp);
        log.lines.push(`Мастер клинка: исходный бросок ${d.total} заменён перебросом.`);
        d=await log.roll('1d100');r=test(d.total,attackTarget);
      }
    }
    if(internal.completeAttack){c.attackTarget=r.target;if(d.total<=5)r.success=true;if(d.total>=96)r.success=false;}
    if (w.kind === "ranged" && d.total >= 96) r.success = false;
    if (w.kind === "melee" && helpless(target)) {
      r.success = true;
      r.degrees = 0;
      log.lines.push(
        "Беспомощная цель: автоматическое попадание в ближнем бою; два независимых броска урона складываются.",
      );
    }
    const first = failure(w, d.total, r.success, 10, {...c,cursed:curseActive(actor.getFlag?.('koronus','navigatorCurse'))});
    let reliable = 10;
    if (first.potential && !first.overheat && p.has("reliable")) {
      reliable = (await log.roll("1d10")).total;
      log.lines.push(`Надёжное: ${reliable}/10.`);
      if (reliable < 10) animate("reliable", source, source, event);
    }
    let f = failure(w, d.total, r.success, reliable, {...c,cursed:curseActive(actor.getFlag?.('koronus','navigatorCurse'))});
    if (w.sacredOil > 0 && f.jam) f = { ...f, jam: false };
    if (f.potential) r.success = false;
    w.jammed = f.jam;
    didJam = f.jam;
    if (f.overheat) await overheat(actor, w, c, log, event, source);
    if(furiousFusillade(actor,w,p.has('inaccurate')?0:c.aim,r))log.lines.push('Шквальный огонь: +1 ступень успеха к прицельной очереди.');
    hits = hitCount(w, r, c);
    zone = c.calledZone||location(d.total);
    if(r.success&&w.kind==='melee'&&!c.calledZone&&hasRuleTalent(actor,'Верный удар')&&actor.getFlag('koronus','sureStrikeEnabled')){
      const tens=Math.floor((d.total%100)/10),ones=d.total%10,reversed=ones*10+tens||100;
      const alternative=location(reversed);
      if(alternative!==zone){
        const picked=await requestTalentChoice(actor,'Верный удар',`Бросок ${d.total}: выберите одну из двух допустимых зон.`,[
          {id:'normal',label:`Оставить: ${zones[zone]}`},{id:'reverse',label:`Поменять цифры: ${zones[alternative]}`}
        ]);
        if(picked==='reverse')zone=alternative;
      }
      await actor.setFlag('koronus','sureStrikeEnabled',false);
      log.lines.push(`Верный удар: выбрана зона ${zones[zone]}.`);
    }
    if(c.calledZone)log.lines.push(`Точечная атака: ${zones[zone]}, ${c.calledShotPenalty} к проверке, полное действие.`);
    log.lines.push(
      `Атака: ${d.total}/${r.target}, ${r.success ? "успех" : "промах"}, ${r.degrees} степеней, попаданий ${hits}.`,
    );
  }
  const oilProtected = w.sacredOil > 0,
    shots = ammoCost(w, c);
  w.ammo -= shots;
  if (w.sacredOil > 0) w.sacredOil = Math.max(0, w.sacredOil - shots);
  if (p.has("recharge") && !w.cooldown) {
    w.cooldown = 2;
    w.cooldownKind = "recharge";
    animate("recharge", source, source, event);
  }
  await saveWeapon(actor, unarmedOriginal?{...unarmedOriginal,ammo:w.ammo,jammed:w.jammed}:w);
  await actor.setFlag("koronus", "weaponLastResult", {
    weaponId: w.id,
    event,
    lines: ["Атака уже обработана; не применяйте урон повторно."],
  });
  if(action==='attack'&&c.wrathState&&(c.wrathState.mode==='spend'||c.wrathState.used))await actor.setFlag('koronus','wrathReady',null);
  if (action === "attack" && assaultStyle) await afterAssault(actor, assaultStyle, w, r.success && hits > 0, log);
  if (shots) log.lines.push(`Патроны: −${shots}, осталось ${w.ammo}.`);
  if (w.jammed) {
    log.lines.push("Осечка.");
    animate(p.has("unreliable") ? "unreliable" : "jam", source, source, event);
  }
  if (!internal.air && (p.has("blast") || p.has("smoking")) && r.success) {
    if (p.has("blast") && p.has("smoking"))
      await makeArea(
        scene,
        aim,
        { ...w, traits: w.traits.filter((id) => id !== "smoking") },
        event,
        log,
      );
    await makeArea(scene, aim, w, event, log);
  }
  if (!internal.air && profile.cone && scene)
    await scene.createEmbeddedDocuments("MeasuredTemplate", [
      {
        t: "cone",
        x: origin.x,
        y: origin.y,
        distance: flameReach(w),
        angle: flameAngle(w),
        direction:
          (Math.atan2(aim.y - origin.y, aim.x - origin.x) * 180) / Math.PI,
        fillColor: "#ee762a",
        borderColor: "#ffbb55",
        user: game.user.id,
        flags: { koronus: { weaponArea: event } },
      },
    ]);
  if(w.kind==='ranged'&&hasCondition(actor,'blind')){log.lines.push('Слепота: автоматический промах стрелковой атаки.');return log;}
  if(source&&td)animate(w.kind==='melee'?(r.success?'swing':'swingMiss'):(r.success?'shot':'shotMiss'),source,td,event,{intensity:r.success?hits:1});
  if (!r.success) return log;
  for (const id of [
    "twinLinked",
    "storm",
    "flame",
    "blast",
    "smoking",
    "flexible",
    "unwieldy",
    "defensive",
  ])
    if (p.has(id)) animate(id, source, td, event);
  if (p.has("smoking") && !p.has("blast")) return log;
  for (const t of targets) {
    const victim = t.actor,
      tToken = t.token,
      tId = t.actor.uuid,
      isPrimary = target?.uuid === t.actor.uuid;
    let n = hits;
    if (!armorFirst.has(victim.uuid))
      armorFirst.set(victim.uuid, await beginArmorAttack(victim, event));
    if (profile.cone) {
      const mod =
        (c.trained ? 0 : 20) +
        (w.weaponClass === "Тяжёлое" && !w.braced ? 30 : 0) + twinFlame(w).dodge;
      const evaded = await check(
        victim,
        "agility",
        mod,
        log,
        `${victim.name}: избежать пламени${twinFlame(w).dodge ? ` (спаренный огнемёт ${twinFlame(w).dodge})` : ''}`,
      );
      if (evaded.success) continue;
      n = 1;
    }
    const hitIndices = [];
    for (let hit = 0; hit < n; hit++)
      if (
        !(await resolveField(victim, log, `${event}:${tId}:field:${hit}`, {
          sourceToken: source,
          targetToken: tToken,weapon:w,
        }))
      )
        hitIndices.push(hit);
    n = hitIndices.length;
    if (!n) continue;
    let chosenDefense={defense:c.defense||'none',defenderWeapon:c.defenderWeapon};
    if(c.autoReaction && pair.mode==='tactical'){
      const choices=availableReactionChoices(victim,w).filter(option=>!(c.noParry&&option.kind==='parry')).filter(option=>!((p.has('flame')||p.has('blast'))&&option.kind==='parry'));
      if(!choices.length){const cb=activeCombat();log.lines.push(`${victim.name}: реакция не предлагается — ${!cb?'нет боя (трекер инициативы)':!cb.started?'бой не начат (нажмите «Начать бой» в трекере)':!cb.combatants?.some(x=>x.actor?.uuid===victim.uuid)?'цели нет в инициативе':'реакция уже потрачена или цель не может защищаться'}.`);}
      if(choices.length){
        try{const m=game.messages?.get?.(event);if(m?.update&&m.getFlag?.('koronus','weaponRequest'))await m.update({content:`<p>${esc(actor.name)} · ${esc(w.name)}: попадание. Ждём реакцию цели «${esc(victim.name)}» (окно у владельца цели и у ведущего).</p>`});}catch{}
        const picked=await requestReaction(victim,{actorName:victim.name,attackerName:actor.name,weaponName:w.name,hits:n,
          zones:p.has('blast')||p.has('flame')?[]:hitIndices.map(i=>zones[hitZone(zone,i)]||hitZone(zone,i))},choices);
        chosenDefense={defense:picked.kind,defenderWeapon:picked.weaponId};
        log.lines.push(`${victim.name}: ${picked.kind==='dodge'?'заявлено уклонение':picked.kind==='parry'?'заявлено парирование':'реакция не заявлена'}.`);
      }
    }
    if ((isPrimary || c.areaDodge || c.autoReaction) && (p.has("flame") || p.has("blast"))) {
      const defenseKind = (isPrimary || c.autoReaction)
        ? chosenDefense.defense
        : c.areaDodge
          ? "dodge"
          : "none";
      const available =
        !(
          activeCombat()?.started &&
          (allOutBlocks(victim) || !reactionSlot(turnState(victim,activeCombat()),'dodge',reactionBonuses(victim)))
        ) && activeCombat()?.combatant?.actor?.uuid !== victim.uuid;
      if (defenseKind === "dodge" && available && ableToReact(victim)) {
        const blocked = await defense(
          victim,
          actor,
          w,
          {
            ...c,
            defense: "dodge",
            targetToken: tToken,
            spatial: { ...c, ...t.spatial },
            narrative: pair.mode === "narrative",
            area: {
              origin: p.has("blast") ? aim : origin,
              aim: p.has("blast") ? origin : aim,
              radius:
                (p.has("blast") ? blastRadius(w) : flameReach(w)) * px,
              cone: profile.cone,angle:flameAngle(w),
            },
          },
          log,
          event,
        );
        if (blocked === true) continue;
      }
    }
    if (isPrimary && !p.has("flame") && !p.has("blast")) {
      const blocked = await defense(victim, actor, w, {...c,...chosenDefense}, log, event);
      if (blocked === true) n = 0;
      else if (typeof blocked === "number") n = Math.max(0, n - blocked);
    }
    if(c.grapple&&n>0){
      const {beginGrapple}=await import('../combat/grapple.mjs');
      await beginGrapple(actor,victim,source,tToken,event);
      log.lines.push(`${actor.name} захватил ${victim.name}. Урон не наносится; реакции обоих участников заблокированы. Действия доступны через «Захват» в способностях.`);
      continue;
    }
    for (const i of hitIndices.slice(0, n)) {
      const z = p.has("blast")
        ? location((await log.roll("1d100")).total)
        : p.has("flame")
          ? "body"
          : hitZone(zone, i);
      const dmg = await applyWeaponHit(
        actor,
        w,
        victim,
        z,
        {
          ...c,
          [FIELD_RESOLVED]: true,
          firstAttack: armorFirst.get(victim.uuid),
          blastCenter:
            p.has("blast") &&
            (pair.mode === "narrative"
              ? !!(isPrimary ? c.blastCenter : t.spatial.blastCenter)
              : Math.hypot(center(tToken).x - aim.x, center(tToken).y - aim.y) <
                1),
          targetToken: tToken,
          helpless: w.kind === "melee" && helpless(victim),
          degrees: r.degrees,
          cover: isPrimary ? c.cover : t.spatial.cover || 0,
        },
        log,
        `${event}:${tId}:${i}`,
      );
      if (profile.cone && dmg.flameJam && w.quality !== "best") didJam = true;
    }
    if(c.twinStrike&&isPrimary&&n>0){
      const second=record(actor).weapons.find(x=>x.id===c.twinStrike.offhandId);
      if(second){
        const gun=actorWeaponProfile(actor,effectiveWeapon({...second,mode:'single'}));
        if(second.kind==='ranged')await saveWeapon(actor,{...second,ammo:Math.max(0,second.ammo-1)});
        log.lines.push(`${c.twinStrike.talent}: второе попадание — «${second.name}».`);
        await applyWeaponHit(actor,gun,victim,hitZone(zone,1),{...c,[FIELD_RESOLVED]:true,firstAttack:armorFirst.get(victim.uuid),targetToken:tToken,helpless:gun.kind==='melee'&&helpless(victim),degrees:r.degrees,cover:c.cover},log,`${event}:${tId}:twin`);
      }
    }
  }
  if (didJam && p.has("flame") && !oilProtected) {
    const reliable = p.has("reliable") ? (await log.roll("1d10")).total : 10;
    if (reliable < 10) {
      log.lines.push("Надёжное предотвращает осечку огненного оружия.");
      animate("reliable", source, source, event);
    }
    if (reliable === 10) {
      w.jammed = true;
      if (p.has("overheat")) await overheat(actor, w, c, log, event, source);
      await saveWeapon(actor, w);
      log.lines.push("Живая 9: отказ огненного оружия.");
    }
  }
  return log;
}
export async function tickSmoke(scene) {
  if (!scene) return;
  for (const t of scene.templates.filter((t) =>
    t.getFlag("koronus", "smoke"),
  )) {
    const s = t.getFlag("koronus", "smoke"),
      remaining = s.remaining - 1;
    if (remaining <= 0)
      await scene.deleteEmbeddedDocuments("MeasuredTemplate", [t.id]);
    else await t.setFlag("koronus", "smoke", { ...s, remaining });
  }
}
async function burnTurn(actor, log, event) {
  if (!hasCondition(actor, "burning")) {
    if (actor.getFlag("koronus", "firePanic"))
      await actor.setFlag("koronus", "firePanic", false);
    return;
  }
  const raw = (await log.roll("1d10")).total,
    loss = Math.max(0, raw - effectiveStat(actor, "t").bonus);
  await loseWounds(actor, loss);
  await actor.update({
    "system.fatigue.value": actor.system.fatigue.value + 1,
  });
  const r = await check(
    actor,
    "willpower",
    0,
    log,
    "Сила воли против паники от огня",
  );
  await actor.setFlag("koronus", "firePanic", !r.success);
  log.lines.push(`Горение: ${loss} ран (броня игнорируется), +1 усталость.`);
  animate("burning", tokenFor(actor), tokenFor(actor), event);
}
export async function tickActor(actor, log, event) {
  const data = record(actor);
  let changed = false;
  for (const w of data.weapons)
    if (w.cooldown) {
      w.cooldown--;
      changed = true;
      log.lines.push(
        `${w.name}: ${w.cooldown ? `ожидание ${w.cooldown} раунд` : "готово"}.`,
      );
    }
  if (changed) await actor.update({ "flags.koronus.combatData": data });
  for (const e of actor.effects.filter(
    (e) => e.getFlag("koronus", "weaponCondition") === "stunned",
  )) {
    const d = e.duration;
    if (!d.rounds) continue;
    if (!activeCombat()?.started) {
      if (d.rounds <= 1)
        await actor.deleteEmbeddedDocuments("ActiveEffect", [e.id]);
      else await e.update({ "duration.rounds": d.rounds - 1 });
    } else if (
      d.combat === activeCombat().id &&
      (activeCombat().round > d.startRound + d.rounds ||
        (activeCombat().round === d.startRound + d.rounds &&
          activeCombat().turn >= d.startTurn))
    )
      await actor.deleteEmbeddedDocuments("ActiveEffect", [e.id]);
  }
  if (!activeCombat()?.started) await burnTurn(actor, log, event);
}
const featureActions = new Map();
const featureOptions = new Map();
export function registerFeatureAction(id, handler, options = {}) {
  featureActions.set(id, handler);
  featureOptions.set(id, options);
}
const inFlight = new Set();
export async function processRequest(message) {
  if (mainGM()?.id !== game.user.id) return;
  const req = message.getFlag("koronus", "weaponRequest");
  if (
    !req ||
    ledgerEntry(message.id) ||
    (message.getFlag("koronus", "weaponRequestState") &&
      !(
        message.getFlag("koronus", "weaponRequestState") ===
          "awaitingContext" && approvalFor(message)
      )) ||
    inFlight.has(message.id)
  )
    return;
  inFlight.add(message.id);
  let actor = await actorFrom(req.actor);
  const author = message.author || game.users.get(message.user?.id || message.user);
  const options = featureOptions.get(req.action) || {};
  if (
    !author ||
    (options.gmOnly && !author.isGM) ||
    (!actor && !(options.actorless && author.isGM)) ||
    (actor && !actor.testUserPermission(author, "OWNER"))
  ) {
    inFlight.delete(message.id);
    await markAction(message.id, "rejected");
    await message.update({
      content:
        "<p>Действие отклонено: нет доступа к карточке персонажа или это действие доступно только ведущему.</p>",
    });
    return;
  }
  let started = false;
  try {
    if (
      !featureActions.has(req.action) &&
      ![
        "attack",
        "damage",
        "parry",
        "aim",
        "reload",
        "clearJam",
        "escape",
        "extinguish",
        "round",
      ].includes(req.action)
    )
      throw new Error("Неизвестное действие.");
    const c = { ...req.context, ...(approvalFor(message)?.values || {}) };
    // Лист открыт из списка актёров, а на сцене стоит несвязанный токен: считаем атаку от копии в токене
    // (её раны, патроны и состояния видны на сцене), если в ней есть то же оружие.
    if (actor && c.source && !actor.isToken) {
      const st = await fromUuid(c.source).catch(() => null), ta = st?.actor;
      if (ta && ta !== actor && ta.uuid !== actor.uuid && (st.actorId === actor.id) && (!req.weapon || record(ta).weapons.some(x => x.id === req.weapon))) actor = ta;
    }
    c.aim = [0, 10, 20].includes(Number(c.aim)) ? Number(c.aim) : 0;
    c.modifier = cap(c.modifier, -100, 100);
    if (c.cover !== undefined) c.cover = cap(c.cover, 0, 100);
    const w = actor
      ? record(actor).weapons.find((w) => w.id === req.weapon) || {}
      : {};
    if(req.action==='attack'&&c.ammoProfile&&w.ammoProfile!==c.ammoProfile)
      throw Error('Выбранный снаряд ещё не заряжен. Сначала перезарядите оружие этим видом боеприпаса.');
    if(req.action==='attack'&&actor){
      const armed=actor.getFlag('koronus','armedManeuver');
      if(armed&&armed.combatId===activeCombat()?.id&&armed.turn===turnState(actor,activeCombat()).turn&&(!c.source||!c.target||c.attackStyle&&c.attackStyle!=='single'))
        throw Error('Подготовленный манёвр завершите одиночной атакой по выбранному токену.');
    }
    if (
      ["attack", "damage", "parry", "aim", "reload", "clearJam"].includes(
        req.action,
      ) &&
      !w.id
    )
      throw new Error("Оружие не найдено.");
    if (req.action === "round" && !author.isGM)
      throw new Error("Вне боя раунд переводит ведущий.");
    const scope = await actionScopeFor(actor, c, author, approvalFor(message));
    if(req.action==='attack'&&c.attackStyle==='charge'&&c.source&&c.target)throw Error('Натиск по токенам выполняется кнопкой «Натиск» в боевом окне: нажмите её, передвиньте токен и атакуйте.');
    const sceneAttack = req.action === 'attack' && !!c.source && !!c.target && (!c.attackStyle || ['single','allOut','furious','supportFire','counter','stun','takedown'].includes(c.attackStyle));
    const sceneDual = req.action === 'attack' && !!c.source && !!c.target && c.attackStyle === 'dual';
    if (sceneAttack||sceneDual||req.action.startsWith('combat:')&&c.source&&c.target) scope.mode = 'tactical';
    const result = await withActionContext(scope, async () => {
      if (options.preflight) await options.preflight(actor, c, author);
      else if (!["attack", "damage"].includes(req.action)) await preflightRequest(actor, w, req.action, c, author);
      await markAction(message.id, "processing", {
        actor: actor?.uuid,
        author: author.id,
      });
      await message.setFlag("koronus", "weaponRequestState", "processing");
      started = true;
      const result = featureActions.has(req.action)
        ? await featureActions.get(req.action)(actor, c, message.id, author)
        : sceneDual ? await (async()=>{
            const {dualPlan,twinStrikePlan}=await import('./quick-attack.mjs');
            const offhand=record(actor).weapons.find(other=>other.id===c.offhandId);
            if(c.twinStrike){
              const twin=twinStrikePlan(actor,w,offhand,c);
              readiness(w,{});readiness(offhand,{});
              const result=await execute(actor,{...w,mode:'single'},'attack',{...c,fireMode:'single',twinStrike:{offhandId:offhand.id,talent:twin.talent},tbPool:{},defense:'none',autoReaction:true},message.id,{actionUnits:2,completeAttack:true});
              result.lines.unshift(twin.label);
              return result;
            }
            const plan=dualPlan(actor,w,offhand,c);
            for(const part of plan)readiness(part.weapon,{braced:part.weapon.braced});
            const combined=createEventLog();
            if(c.offhandTarget&&c.offhandTarget!==c.target){
              const t1=await fromUuid(c.target),t2=await fromUuid(c.offhandTarget),sc=t1?.parent;
              const apart=sc&&t2?Math.hypot((t1.x||0)-(t2.x||0),(t1.y||0)-(t2.y||0))/(Number(sc.grid?.size)||100)*(Number(sc.grid?.distance)||1):0;
              if(plan.every(p=>p.original.kind==='ranged')&&apart>10&&!hasRuleTalent(actor,'Независимое прицеливание'))throw Error(`Цели в ${Math.round(apart)} м друг от друга: стрелять по целям дальше 10 м позволяет только «Независимое прицеливание».`);
              combined.lines.push(`Второе оружие — по второй цели (${Math.round(apart)} м от первой)${apart>10?' · Независимое прицеливание':''}.`);
            }
            combined.lines.push('Множественные атаки двумя оружиями: полное действие, отдельный тест для каждого оружия.');
            for(const [index,part] of plan.entries()){
              const gun={...part.original,mode:part.mode};
              const result=await execute(actor,gun,'attack',{...c,...(index&&c.offhandTarget?{target:c.offhandTarget}:{}),modifier:(Number(c.modifier)||0)+part.penalty,defense:'none',autoReaction:true},`${message.id}:${index}`,{actionUnits:index?0:2,extraAttack:index>0,completeAttack:true});
              combined.lines.push(`${gun.name}:`,...result.lines);combined.rolls.push(...result.rolls);
            }
            return combined;
          })()
        : sceneAttack ? await execute(actor,{...w,mode:c.fireMode||w.mode},'attack',{...c,defense:'none',autoReaction:true},message.id,{completeAttack:true})
        : req.action==='attack' ? await (await import('./quick-attack.mjs')).quickAttack(actor,w,c,message.id) : req.action==='damage' ? await (await import('./quick-attack.mjs')).quickDamage(actor,w,message.id) : await execute(actor, w, req.action, c, message.id);
      if(sceneDual)await actor.setFlag('koronus','weaponPendingDamage',{weaponId:w.id,hits:0,consumed:true});
      if(sceneAttack||sceneDual){
        const pending=actor.getFlag('koronus','weaponPendingDamage');
        if(pending?.weaponId===w.id&&!pending.consumed)await actor.setFlag('koronus','weaponPendingDamage',{...pending,consumed:true});
      }
      contextLog(result, scope);
      return result;
    });
    await markAction(message.id, "done");
    await message.update({
      speaker: ChatMessage.getSpeaker({ actor }),
      rolls: result.rolls,
      content: `<section class="gwcs-chat"><h3>${esc(actor?.name || "Действие")} · ${esc(req.action === "talent:use" ? "Таланты" : req.action === "feature:cyber" ? "Кибернетика" : req.action === "feature:psychic" ? "Психосилы" : req.action === "feature:gm" ? "Режим ГМ" : req.action === "feature:check" ? "Проверка" : req.action === "navigator:power" ? "Силы навигатора" : featureActions.has(req.action) ? (req.action.startsWith("combat:") ? "Боевые действия" : "Снаряжение") : w.name || "Состояния")}</h3>${result.lines.map((l) => `<p>${esc(l)}</p>`).join("")}</section>`,
      "flags.koronus.weaponRequestState": "done",
    });
  } catch (error) {
    if (error instanceof MissingContext && !started) {
      await message.update({
        content: `<section class="gwcs-chat"><h3>Нужны условия ведущего</h3><p>${esc(error.message)}</p><p>Патроны, ОД и ресурсы не потрачены. Ведущий: «Уточнить и выполнить» в этой карточке чата.</p></section>`,
        "flags.koronus.weaponRequestState": "awaitingContext",
        "flags.koronus.contextFields": error.fields,
      });
      return;
    }
    if (started) await markAction(message.id, "error");
    await message.update({
      content: `<p>Действие остановлено: ${esc(error.message)}${message.getFlag("koronus", "weaponRequestState") === "processing" ? " Проверьте чат и ресурсы, если действие было прервано во время расчёта." : ""}</p>`,
      "flags.koronus.weaponRequestState": "error",
    });
  } finally {
    inFlight.delete(message.id);
  }
}
/** Отметить гибель: статус «Мёртв» на токене и «повержен» в текущей инициативе. Ошибки оформления не ломают расчёт. */
export async function markDead(actor) {
  try { await actor.toggleStatusEffect?.("dead", { active: true, overlay: true }); } catch {}
  try {
    const combat = activeCombat(), token = tokenFor(actor);
    const cb = combat?.combatants?.find?.(x => (token && x.tokenId === token.id) || x.actor === actor || x.actor?.uuid === actor.uuid);
    if (cb && !cb.defeated) await cb.update({ defeated: true });
  } catch {}
}
export async function request(actor, weapon, action, context = {}) {
  if (
    !(
      actor?.testUserPermission(game.user, "OWNER") ||
      (!actor && game.user.isGM && featureOptions.get(action)?.actorless)
    )
  )
    throw new Error("Нужны права владельца персонажа.");
  if (!mainGM())
    throw new Error(
      "Для синхронного расчёта урона и защиты нужен подключённый ведущий.",
    );
  return ChatMessage.create({
    ...(action==='feature:gm'?{whisper:game.users.filter(u=>u.isGM).map(u=>u.id)}:{}),
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<p>${esc(actor?.name || "Действие")}: расчёт действия…</p>`,
    flags: {
      koronus: {
        weaponRequest: {
          actor: actor?.uuid,
          weapon: weapon?.id,
          action,
          context: {
            ...context,
            source:
              context.source ||
              actor?.token?.uuid ||
              globalThis.canvas?.tokens?.controlled?.find(
                (t) => t.actor?.uuid === actor?.uuid,
              )?.document?.uuid,
          },
        },
      },
    },
  });
}
export function registerRuntime() {
  Hooks.once("init", () => {
    registerActionEconomy();
    game.settings.register("koronus", "npcReactions", {
      name: "Реакции персонажей ведущего (НПС)",
      hint: "Когда цель атаки — персонаж без игрока-владельца: спрашивать ведущего, сразу «без реакции» или автоматически уклоняться/парировать.",
      scope: "world", config: true, type: String, default: "ask",
      choices: { ask: "Спрашивать ведущего", auto: "Автоматически: уклонение, иначе парирование", none: "Без реакции" },
    });
    game.settings.register("koronus", "reactionTimeout", {
      name: "Ожидание реакции, секунд",
      hint: "Если защищающийся не ответил, атака продолжается «без реакции». 0 — ждать без ограничения.",
      scope: "world", config: true, type: Number, default: 30,
    });
    game.settings.register("koronus", "weaponAnimations", {
      name: "Анимации свойств оружия персонажей",
      scope: "client",
      config: true,
      type: Boolean,
      default: true,
    });
    for (const [id, c] of Object.entries(CONDITIONS))
      if (!CONFIG.statusEffects?.some((e) => e.id === id))
        CONFIG.statusEffects?.push({ id, name: c.name, img: c.icon });
  });
  Hooks.once("ready", () => {
    registerEffects();
    if (mainGM()?.id === game.user.id)
      for (const m of game.messages || []) {
        // Ведущий перезагрузился посреди расчёта (например, пока ждали реакцию): такое действие уже не завершится само.
        if (m.getFlag("koronus", "weaponRequest") && m.getFlag("koronus", "weaponRequestState") === "processing")
          void m.update({content:`<p>Действие прервано: ведущий перезагрузил мир во время расчёта (возможно, ждали реакцию цели). Проверьте патроны и действия и повторите атаку.</p>`,"flags.koronus.weaponRequestState":"error"}).catch(()=>{});
        else if (
          m.getFlag("koronus", "weaponRequest") &&
          !m.getFlag("koronus", "weaponRequestState")
        )
          serial(() => processRequest(m));
      }
    Hooks.on("createChatMessage", (m) => {
      if (m.getFlag("koronus", "weaponRequest"))
        serial(() => processRequest(m));
    });
    Hooks.on("preUpdateToken", blockMovement);
    // Любой путь урона (горение, яд, ручная правка): НПС не уходит ниже 0 ран и погибает на 0;
    // у персонажа игрока критический урон больше 10 — гибель.
    Hooks.on("preUpdateActor", (a, change) => {
      const v = foundry.utils.getProperty?.(change, "system.wounds.value");
      if (onlyWounds(a) && typeof v === "number" && v < 0) foundry.utils.setProperty(change, "system.wounds.value", 0);
    });
    Hooks.on("updateActor", (a, change, _o, userId) => {
      if (userId !== game.user.id) return;
      const v = foundry.utils.getProperty?.(change, "system.wounds.value");
      if (typeof v !== "number") return;
      if ((onlyWounds(a) && v <= 0 && (Number(a.system.wounds.max) || 0) > 0) || (!onlyWounds(a) && -v > CRITICAL_DEATH)) void markDead(a);
    });
    Hooks.on("updateToken", (token, change, options, userId) => {
      if(gmManual(options,userId))return;
      if (
        mainGM()?.id === game.user.id &&
        (change.x !== undefined || change.y !== undefined) &&
        token.actor?.getFlag("koronus", "weaponAim")
      )
        serial(() => token.actor.setFlag("koronus", "weaponAim", null));
    });
    Hooks.on("updateCombat", (combat, change) => {
      if (
        mainGM()?.id !== game.user.id ||
        !combat.started ||
        !("round" in change || "turn" in change)
      )
        return;
      serial(() =>
        withActionContext(
          {
            combat,
            mode:
              gameplayMode(),
          },
          async () => {
            const stamp = `${combat.round}:${combat.turn}`,
              previous = combat.getFlag("koronus", "weaponTick") || {};
            if (previous.stamp === stamp) return;
            await combat.setFlag("koronus", "weaponTick", {
              stamp,
              round: combat.round,
            });
            const log = createEventLog(),
              actors = [
                ...new Map(
                  combat.combatants
                    .filter((c) => compatibleTarget(c.actor))
                    .map((c) => [c.actor.uuid, c.actor]),
                ).values(),
              ];
            for (const actor of actors)
              for (const e of actor.effects.filter(
                (e) =>
                  e.getFlag("koronus", "weaponCondition") === "stunned" &&
                  !e.duration.combat,
              ))
                await e.update({
                  "duration.combat": combat.id,
                  "duration.startRound": combat.round,
                  "duration.startTurn": combat.turn,
                });
            if (combat.round > (previous.round || 0)) {
              for (
                let n = 0;
                n <
                Math.min(
                  20,
                  combat.round - (previous.round || combat.round - 1),
                );
                n++
              )
                for (const actor of actors) await tickActor(actor, log, stamp);
              await tickSmoke(combat.scene);
            }
            for (const actor of actors)
              for (const e of actor.effects.filter(
                (e) => e.getFlag("koronus", "weaponCondition") === "stunned",
              )) {
                const d = e.duration;
                if (
                  d.combat === combat.id &&
                  (combat.round > d.startRound + d.rounds ||
                    (combat.round === d.startRound + d.rounds &&
                      combat.turn >= d.startTurn))
                )
                  await actor.deleteEmbeddedDocuments("ActiveEffect", [e.id]);
              }
            if (compatibleTarget(combat.combatant?.actor))
              await burnTurn(combat.combatant.actor, log, stamp);
            if (log.lines.length)
              await ChatMessage.create({
                rolls: log.rolls,
                content: log.lines.map((l) => `<p>${esc(l)}</p>`).join(""),
              });
          },
        ),
      );
    });
  });
}
registerRuntime();

// ───── 0.147.0: ручной ввод попадания по зоне (клик по фигурке) ─────
/** Расчёт попадания по зоне цели без изменений в мире: броня зоны, БВ, раны и критический урон. */
export function previewZoneHit(target, zone, input = {}) {
  if (!zones[zone]) throw new Error("Неизвестная зона тела.");
  const flags = input.flags || {}, type = input.type || "Ударный";
  const breakdown = armorBreakdown(target, zone, record(target).armor[zone].rating, { damageType: type, blast: false }),
    tStat = effectiveStat(target, "t"),
    felling = flags.felling ? Math.max(1, Number(input.felling) || 1) : 0,
    baseTb = felling && tStat.adjustment?.bonusMultiplier > 1
      ? Math.floor((Math.floor(tStat.value / 10) + (tStat.adjustment.bonusAdd || 0)) * Math.max(1, tStat.adjustment.bonusMultiplier - felling))
      : tStat.bonus,
    doubled = originEffects(target).mutations.includes("Отродье Ада") && !flags.sanctified,
    toughness = Math.max(0, baseTb * (doubled ? 2 : 1) + zoneToughnessBonus(target, zone));
  const result = computeHit({
    damage: input.damage, penetration: input.penetration, armor: { ordinary: breakdown.ordinary, adds: breakdown.adds },
    toughness, wounds: Number(target.system.wounds?.value) || 0, npc: onlyWounds(target), flags,
    stoneSkin: hasRuleTalent(target, "Каменная кожа"),
  });
  return { ...result, type, zone, zoneLabel: zones[zone] };
}
/** Применить попадание: списать раны, записать историю, критический урон и смерть, написать в чат. */
export async function applyZoneHit(target, zone, input = {}) {
  if (!(game.user.isGM || target?.testUserPermission?.(game.user, "OWNER"))) throw new Error("Нужны права владельца персонажа.");
  const r = previewZoneHit(target, zone, input), flags = input.flags || {};
  const lines = [`${target.name}, ${r.zoneLabel}: ${hitLine(r)}.`];
  if (flags.primitive) lines.push("Примитивное: современная броня удвоена до вычета бронебойности.");
  if (flags.scatter) lines.push("Разброс на дальней дистанции: броня удвоена.");
  if (flags.ignoreArmor) lines.push("Броня зоны не учитывается.");
  if (flags.ignoreToughness) lines.push("Бонус Выносливости не вычитается.");
  if (r.loss > 0) {
    for (const id of ["riteFear", "riteAwe"]) { const rite = target.getFlag("koronus", id); if (rite?.startedAt != null && !rite.active) await target.setFlag("koronus", id, null); }
    await target.update({ "system.wounds.value": r.remaining });
    const old = target.getFlag("koronus", "hitHistory") || [];
    await target.setFlag("koronus", "hitHistory", [...old, { zone, loss: r.loss, damage: r.damage, type: r.type, event: "manual", time: Number(game.time?.worldTime) || 0 }].slice(-30));
  }
  lines.push(r.loss > 0 ? `Потеря ран ${r.loss}, остаток ${r.remaining}${onlyWounds(target) ? "" : r.remaining < 0 ? " (ниже нуля — критический урон)" : ""}.` : "Раны не потеряны: урон не пробил защиту.");
  if (r.criticalLoss && r.criticalLoss !== r.loss - r.normalLoss) lines.push(`Каменная кожа: критический урон уменьшен вдвое (${r.loss - r.normalLoss} → ${r.criticalLoss}).`);
  if (onlyWounds(target) && r.dead) { await markDead(target); lines.push(`${target.name} (НПС) погибает: раны исчерпаны, критического урона у НПС нет.`); }
  else if (r.severity > 0) {
    const text = r.overkill ? `Критический урон больше ${CRITICAL_DEATH} — персонаж погибает.` : criticalText(r.type, zone, r.severity);
    lines.push(`Критический урон ${r.severity} / ${CRITICAL_DEATH}, ${r.type}, ${r.zoneLabel}: ${text}`);
    try { await target.setFlag("koronus", "lastCritical", { severity: r.severity, zone, type: r.type, text, time: Number(game.time?.worldTime) || 0 }); } catch {}
    if (r.overkill || /умира|погиба|мёртв|мертв|гибнет|умер/i.test(text) && !/тест/i.test(text)) { await markDead(target); lines.push(`${target.name} погибает.`); }
    else if (/тест/i.test(text)) lines.push(`${target.name}: смерть зависит от теста из таблицы — при провале отметьте «Мёртв» в инициативе вручную (не автоматизировано).`);
    if (protectionFor(target, "criticalEffects")) lines.push(`${target.name}: защищён от эффектов критического урона — применяется только смерть, остальные эффекты игнорируются.`);
  }
  const reminders = HIT_PROPS.filter(p => !p.calc && flags[p.id] && r.loss > 0 || !p.calc && flags[p.id] && p.id === "snare").map(p => `${p.name}: ${p.hint} — не автоматизировано, бросьте проверку вручную.`);
  lines.push(...reminders);
  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor: target }),
    content: `<section class="gwcs-chat"><h3>${esc(target.name)} · попадание: ${esc(r.zoneLabel)}</h3>${lines.map(l => `<p>${esc(l)}</p>`).join("")}</section>`,
  });
  return r;
}
