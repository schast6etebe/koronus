import { CATALOG, subName } from "../character/scripts/skills-catalog.mjs";
import {EXPANSION_ACTIONS,COMBAT_EXTRA_ACTIONS,expansionEffects,ancestorDamage,soldierInsightActive} from './expansion.mjs';
import {ALT_RANK_ACTIONS,altRankEffects} from './alt-ranks.mjs';
// effectiveStat подключает features/model.mjs (обратная зависимость), до того — грубая оценка по листу.
const STAT_KEYS = { ws: 'weaponSkill', bs: 'ballisticSkill', s: 'strength', t: 'toughness', ag: 'agility', int: 'intelligence', per: 'perception', wp: 'willpower', fel: 'fellowship' };
const altStat = (actor, id) => { const f = globalThis.__koronusEffectiveStat; if (f) try { return f(actor, id); } catch { return { value: 0, bonus: 0 }; } const c = actor?.system?.characteristics?.[STAT_KEYS[id]] || {}; const v = (Number(c.base) || 0) + (Number(c.advance) || 0) * 5 + (Number(c.modifier) || 0); return { value: v, bonus: Math.floor(v / 10) }; };
import {SESSION_ACTIONS,borrowedTalents} from './session.mjs';
import {GROUP_ACTIONS} from './group.mjs';
import {MECH_ACTIONS} from './mechanicus.mjs';
import {TAU_ACTIONS} from './tau.mjs';
import {originEffects} from "../origins/catalog.mjs";
import {implants} from '../cyber/model.mjs';
import {IMPLANT_BY_ID} from '../cyber/catalog.mjs';
import {faithEffects} from './faith.mjs';
export const normalize = (s) =>
  String(s || "")
    .toLowerCase()
    .replaceAll("ё", "е")
    .replace(/[«»]/g, "")
    .replace(/\s+/g, " ")
    .trim();
const aliases = {
  "могучий выстрел": "сокрушительный выстрел",
  "мастер клинка": "мастер клинков",
  "бастион железой воли": "бастион железной воли",
};
export const canonical = (s) => aliases[normalize(s)] || normalize(s);
export function talentEntries(actor) {
  const flags = actor?.getFlag?.("koronus", "talents") || {},
    items = Array.from(actor?.items || []).filter(
      (i) => i.type === "talent" || !i.type,
    );
  const map = new Map();
  const installedTalents=implants(actor).filter(i=>i.installed&&i.status==='installed'&&i.active).flatMap(i=>(IMPLANT_BY_ID[i.profileId]?.effects||[]).filter(e=>e.type==='talent').map(e=>({name:e.name,source:'cyber:'+i.id})));
  // Таланты, которые даёт действующий препарат или устройство (сессия снаряжения).
  const now=Number(globalThis.game?.time?.worldTime)||0,sessionTalents=(actor?.getFlag?.('koronus','featureState')?.sessions||[]).filter(s=>!s.disabled&&s.benefit!==false&&Number(s.start)<=now&&Number(s.end)>now).flatMap(s=>(s.effects||[]).filter(e=>e.type==='talent'&&e.name).map(e=>({name:e.name,source:s.name})));
  for (const t of [...Object.values(flags), ...items, ...originEffects(actor).talents,...installedTalents,...sessionTalents,...borrowedTalents(actor)]) {
    const full = normalize(t.name),
      match = full.match(/^(.*?)\s*\((.*)\)$/),
      base = canonical(match?.[1] || full),
      numericRank = repeatable.has(base) && /^\d+$/.test(match?.[2] || ""),
      spec = numericRank
        ? ""
        : normalize(
            t.specialization ?? t.system?.specialization ?? match?.[2] ?? "",
          ),
      rank = Math.max(
        1,
        Math.min(
          1000,
          Math.trunc(
            Number(t.rank ?? t.system?.rank ?? (numericRank ? match[2] : 1)) ||
              1,
          ),
        ),
      );
    const key = base + "|" + spec,
      old = map.get(key);
    if (!old || old.rank < rank)
      map.set(key, {
        ...t,
        id: t.id,
        name: String(t.name || ""),
        effect: t.effect ?? t.system?.effect ?? "none",
        value: t.value ?? t.system?.value ?? 0,
        base,
        spec,
        rank,
      });
  }
  return [...map.values()];
}
// Таланты, преимущества которых даёт другой талант («Подготовка агента» → «Химическое оскопление», «Ортопраксия»).
const IMPLIED = { "химическое оскопление": ["подготовка агента"], "ортопраксия": ["подготовка агента"] };
export const hasTalent = (actor, name) => {
  const key = canonical(name), list = talentEntries(actor);
  return list.some((t) => t.base === key || (IMPLIED[key] || []).includes(t.base));
};
export const talentRank = (actor, name) =>
  Math.max(
    0,
    ...talentEntries(actor)
      .filter((t) => t.base === canonical(name))
      .map((t) => t.rank),
  );
export function furiousFusillade(actor, weapon, aim, result) {
  if (!result?.success || weapon?.kind !== 'ranged' || !['semi','auto'].includes(weapon.mode) || Number(aim) <= 0 || !hasTalent(actor,'Шквальный огонь')) return false;
  result.degrees += 1;
  return true;
}
export const repeatable = new Set([
  "крепкое телосложение",
  "плоть слаба",
  "пси-рейтинг",
  "мелюзга",
  "няньки",
  "телесное совершенство",
  "органическая машина",
]);
const skillAliases = {
  medicae: ["медика", "медицина"],
  inquiry: ["сбор информации", "расследование"],
  techUse: ["пользование техники", "пользование техникой"],
  psyniscience: ["психическое чутье", "пси-чутье"],
  commonLore: ["обыденное знание", "обыденные знания", "обычные знания"],
  scholasticLore: ["ученое знание", "ученые знания"],
};
export function matchesSkill(spec, key) {
  return [
    key,
    ...CATALOG.filter((x) => x.key === key).map((x) => x.name),
    ...(skillAliases[key] || []),
  ].some((n) => normalize(n) === spec);
}
/**
 * «Железная дисциплина» и «К демону в пасть»: подчинённые (NPC той же стороны на сцене),
 * видящие командира, перебрасывают тесты страха/подавления либо невосприимчивы к ним.
 */
function leaderAura(actor, q) {
  if (!["fear", "pinning"].includes(q.purpose) && !["fear", "pinning"].includes(q.hazard)) return [];
  if (!actor || actor.type !== "npc") return [];
  const own = actor.token || (Array.from(globalThis.game?.scenes?.viewed?.tokens || []).find((t) => t.actor?.uuid === actor.uuid));
  if (!own?.parent) return [];
  const out = [];
  for (const token of Array.from(own.parent.tokens || [])) {
    const leader = token.actor;
    if (!leader || leader.uuid === actor.uuid || leader.type === "npc" || token.disposition !== own.disposition) continue;
    if (hasTalent(leader, "К демону в пасть"))
      out.push({ type: "protection", hazards: ["fear", "pinning"], sourceName: `К демону в пасть · ${leader.name}`, definitionId: "talent:jaws:" + leader.uuid, source: "leader:" + leader.uuid, stackableWithOthers: true });
    else if (hasTalent(leader, "Железная дисциплина"))
      out.push({ type: "reroll", stat: "wp", sourceName: `Железная дисциплина · ${leader.name}`, definitionId: "talent:iron:" + leader.uuid, source: "leader:" + leader.uuid, stackableWithOthers: true });
  }
  return out.slice(0, 1);
}
export function talentEffects(actor, q = {}) {
  const effects = [],
    skill = q.skill,
    skillRecord = actor.system?.skills?.[skill],
    trainedSkill =
      Number(
        (q.speciality ? skillRecord?.specialities?.[q.speciality] : skillRecord)
          ?.advance,
      ) > 0;
  const add = (t, e) =>
    effects.push({
      ...e,
      definitionId: "talent:" + t.base + ":" + t.spec,
      source: "talent:" + t.id,
      sourceName: t.name,
      stackableWithOthers: true,
    });
  const mod = (t, value) =>
    add(t, {
      type: "modifier",
      ...(skill ? { skill } : { stat: q.stat }),
      value,
    });
  effects.push(...faithEffects(actor));
  effects.push(...leaderAura(actor, q));
  for (const t of talentEntries(actor)) {
    switch (t.base) {
      case "телесное совершенство":
        add(t,{type:'armorAdd',value:Math.min(3,t.rank),sourceName:'Машина · Телесное совершенство'});
        break;
      case "знаток выживания":
        if(q.rerollSurvival&&['survival','tracking','wrangling'].includes(skill))add(t,{type:'reroll'});
        break;
      case "одаренный":
        if (
          skill &&
          (matchesSkill(t.spec, skill) ||
            (q.speciality &&
              (() => {
                const m = t.spec.match(/^(.*?)\s*\((.*)\)$/);
                return (
                  m &&
                  matchesSkill(m[1].trim(), skill) &&
                  [q.speciality, subName(skill, q.speciality)]
                    .map(normalize)
                    .includes(m[2])
                );
              })()))
        )
          mod(t, 10);
        break;
      case "дальновидность":
        if (q.stat === "int" && actor.getFlag?.("koronus", "foresightReady"))
          mod(t, 10);
        break;
      case "машинное облачение":
        for (const [stat, value] of Object.entries({
          s: 10,
          t: 10,
          ag: -5,
          fel: -5,
        }))
          add(t, { type: "attribute", stat, value });
        break;
      case "бастион железной воли":
        if (q.purpose === "psychicOpposed")
          mod(t, 2 * (Number(actor.system.psy?.rating) || 0));
        break;
      case "вложенные знания":
        if (["commonLore", "scholasticLore"].includes(skill)) {
          add(t, { type: "basicSkill", skill });
          const s = actor.system.skills?.[skill],
            v = q.speciality ? s?.specialities?.[q.speciality] : s;
          if (Number(v?.advance) > 0) mod(t, 10);
        }
        break;
      case "неистовство":
        add(t, { type: "talent", id: "frenzy" });
        break;
      case "спринт":
        add(t, { type: "talent", id: "sprint" });
        break;
      case "долг превыше смерти":
        if (
          globalThis.game?.combat?.started &&
          game.combat.combatants?.some((c) => c.actor?.uuid === actor.uuid)
        ) {
          add(t, { type: "protection", hazards: ["stunned", "fatigue"] });
          add(t, { type: "ignoreInjuryPenalties" });
        }
        break;
      case "пугающий голос":
        if (["intimidate", "interrogation"].includes(skill)) mod(t, 10);
        else if (q.stat === "fel") mod(t, -10);
        break;
      case "декадент":
        if (q.purpose === "addiction") mod(t, 10);
        break;
      case "шпион":
        if (
          skill === "inquiry" &&
          ["investigation", "findDissent"].includes(q.purpose)
        )
          mod(t, 10);
        break;
      case "двоичный диалог":
        if (q.servitor === true && q.stat === "fel") mod(t, 10);
        break;
      case "электропривой":
        if (
          q.dataPort === true &&
          ["inquiry", "techUse", "commonLore"].includes(skill)
        )
          mod(t, 10);
        break;
      case "на крыльях гнева":
        if (q.purpose === "inspireWrath" && q.stat === "fel") mod(t, 20);
        break;
      case "уважаемый патент":
        if (q.recognizesWarrant === true && q.stat === "fel") mod(t, 10);
        break;
      case "ас":
        if (skill === "pilot") {
          add(t, { type: "basicSkill", skill });
          if (trainedSkill) mod(t, 10);
        }
        break;
      case "полиглот":
        if (skill === "speakLanguage") {
          add(t, { type: "basicSkill", skill });
          if (!trainedSkill) mod(t, -10);
        }
        break;
      case "обостренные чувства":
        if (
          q.sense &&
          (normalize(q.sense) === t.spec ||
            {
              visual: "зрение",
              hearing: "слух",
              smell: "обоняние",
              taste: "вкус",
              touch: "осязание",
            }[q.sense] === t.spec)
        )
          mod(t, 10);
        break;
      case "сопротивляемость":
        if (
          [q.hazard, q.purpose, q.resistance].some(
            (x) => x && normalize(x) === t.spec,
          ) ||
          (
            {
              gas: ["газы", "газ"],
              radiation: ["радиация"],
              poison: ["яды", "яд", "токсины", "токсин"],
              poisonResistance: ["яды", "яд", "токсины", "токсин"],
              cold: ["холод"],
              heat: ["жара", "тепло"],
              fear: ["страх"],
              psychic: ["психосилы", "психические силы", "психические приемы", "психические техники", "психические способности"],
            }[q.hazard || (["psychicOpposed", "psychicSave"].includes(q.purpose) ? "psychic" : q.purpose)] || []
          ).includes(t.spec) ||
          (t.spec === "страх" && q.purpose === "fear")
        )
          mod(t, 10);
        break;
      case "ортопраксия":
        if (["resistInterrogation", "resistMindControl"].includes(q.purpose))
          mod(t, 20);
        break;
      case "мастер-хирургеон":
        if (skill === "medicae") mod(t, 10);
        break;
      case "связи":
      case "хорошая репутация":
      case "соперник":
      case "враг":
        if (
          q.stat === "fel" &&
          (q.organization||q.organizations?.length) &&
          [q.organization,...(q.organizations||[])].some(x=>normalize(x)===t.spec)
        )
          mod(t, ["соперник", "враг"].includes(t.base) ? -10 : 10);
        break;
      case "ненависть":
        if (
          q.stat === "ws" &&
          q.purpose === "attack" &&
          q.targetGroup &&
          normalize(q.targetGroup) === t.spec
        )
          mod(t, 10);
        break;
      case "ритуал чистых помыслов":
        add(t, { type: "protection", hazards: ["fear", "pinning"] });
        break;
      case "бесстрашие":
        add(t, { type: "protection", hazards: ["fear", "pinning"] });
        break;
      case "все видавший":
        if (q.mundaneHorror === true)
          add(t, { type: "protection", hazards: ["insanity"] });
        break;
      case "непоколебимая вера":
        if (q.purpose === "fear") add(t, { type: "reroll", stat: "wp" });
        break;
      case "стальные нервы":
        if (q.purpose === "pinning") add(t, { type: "reroll", stat: "wp" });
        break;
      case "могучий разум":
        if (
          q.purpose === "resistMindPower" ||
          (q.purpose === "psychicOpposed" && q.stat === "wp")
        )
          add(t, { type: "reroll", stat: "wp" });
        break;
      case "имплантаты механикус":
        if (["gas", "poison", "toxic"].includes(q.hazard) || q.purpose === "gas")
          mod(t, 20);
        break;
      case "что не убивает, то не убивает":
        // Сквозь шторм: +20 к Выносливости против жары, холода, вакуума, удушья, болезней, ядов.
        if (q.stat === "t" && (["poisonResistance", "environment", "disease"].includes(q.purpose) ||
            ["gas", "poison", "toxic", "vacuum", "cold", "heat", "disease", "breathing"].includes(q.hazard) || q.environmentHazard))
          mod(t, 20);
        break;
      case "жадность – это хорошо":
      case "жадность - это хорошо":
        if (["fear", "pinning"].includes(q.purpose)) add(t, { type: "reroll", stat: "wp" });
        break;
      case "благословление эфирных":
        // При критическом уроне — невосприимчивость к страху и подавлению.
        if ((Number(actor.system?.wounds?.value) || 0) < 0) add(t, { type: "protection", hazards: ["fear", "pinning"] });
        break;
      case "в ожидании предательства":
        if (!actor.statuses?.has?.("unconscious") && !actor.statuses?.has?.("restrained"))
          add(t, { type: "protection", hazards: ["surprised"] });
        break;
      case "пустотный тактик":
        if (q.stat === "bs" && !q.skill && q.shipShooting) mod(t, 10);
        break;
      case "превосходные линии снабжения":
        if (q.tauGear) mod(t, 20);
        break;
      case "неубиваемый здоровяк":
        if (q.stat === "t" && (q.purpose === "criticalDeath" || q.criticalDeath)) add(t, { type: "reroll", stat: "t" });
        break;
      case "коренастое":
        // Базовая книга, особенность «Коренастое»: +20 к сопротивлению захвату и «Нокдауну».
        if (
          (q.purpose === "grapple" && (q.grappleRole === "resist" || q.grappleHeld)) ||
          ["grappleEscape", "takedown", "knockdown"].includes(q.purpose)
        )
          mod(t, 20);
        break;
      case "плоть слаба":
        add(t, { type: "armorAdd", value: t.rank });
        add(t, { type: "protection", hazards: ["vacuum", "breathing"] });
        break;
    }
  }
  effects.push(...expansionEffects(actor, q));
  effects.push(...altRankEffects(actor, q, { effectiveStat: altStat }));
  return effects;
}
export function damageTalentBonus(actor, kind) {
  const key = kind === "melee" ? "melee" : "ranged",
    known = kind === "melee" ? "сокрушительный удар" : "сокрушительный выстрел";
  return (
    ancestorDamage(actor, kind) +
    (hasTalent(actor, known) ? 2 : 0) +
    talentEntries(actor)
      .filter((t) => t.base !== known && (t.effect ?? t.system?.effect) === key)
      .reduce((n, t) => n + (Number(t.value ?? t.system?.value) || 0), 0)
  );
}
export function calledShotPenalty(actor,kind){
  if(kind==='ranged')return hasTalent(actor,'Снайпер')?0:hasTalent(actor,'Орлиный глаз')?-10:-20;
  return hasTalent(actor,'Точный удар')?0:-20;
}
export function meleeModes(actor, { tokens = false } = {}) {
  return [
    ["single", "Обычная атака", 1],
    ["allOut", "Безоглядная атака · +20, без уклонения и парирования до следующего хода · 2 ЧД", 1],
    ...(tokens ? [] : [["charge", `${hasTalent(actor, "Яростный натиск") ? "Яростный натиск · +20" : "Натиск · +10"} · движение 4+ м по прямой · 2 ЧД`, 1]]),
    ["stun", `Оглушение · ${hasTalent(actor, "Нокдаун") ? "без штрафа (Нокдаун)" : "−20"} · 1к10+БС против 1к10+БВ+броня головы · 2 ЧД`, 1],
    ...(hasTalent(actor, "Нокдаун") ? [["takedown", "Нокдаун · урон не засчитывается, цель тестирует Выносливость или оглушена на 1 раунд · 2 ЧД", 1]] : []),
    ...(hasTalent(actor, "Стремительная атака")
      ? [["swift", "Стремительная атака · 2 атаки / 2 ЧД", 2]]
      : []),
    ...(hasTalent(actor, "Молниеносная атака")
      ? [["lightning", "Молниеносная атака · 3 атаки / 2 ЧД", 3]]
      : []),
  ];
}
export function unarmedProfile(actor, w) {
  if (w.kind !== "melee" || !["Безоружное", "Unarmed"].includes(w.weaponClass))
    return w;
  const blackBones=implants(actor).some(i=>i.profileId==='stormBlackBones'&&i.installed&&i.status==='installed'&&i.active);
  const master = hasTalent(actor, "Мастер кулачного боя");
  if (!master && !hasTalent(actor, "Кулачный боец")) return blackBones?{...w,damage:`${w.damage}+2`}:w;
  return {
    ...w,
    damage: (master ? "1d10+СИЛ" : "1d10-3+СИЛ")+(blackBones?'+2':''),
    traits: master
      ? (w.traits || []).filter((x) => x !== "primitive")
      : [...new Set([...(w.traits || []), "primitive"])],
  };
}
export function trainedWith(actor, w) {
  if(soldierInsightActive(actor,w))return true;
  if(hasTalent(actor,'Владение оружием касты Огня')&&(w.bookFamily==='tau'||/тау/i.test(String(w.trainingTalent||''))))return true;
  if(talentEntries(actor).some(t=>t.base==='владение ксенооружием'&&t.spec==='орочье')&&(w.bookFamily==='ork'||/^Орочье |^Рубило$|^Большое рубило$/.test(w.bookTemplate||w.name)||w.bookFamily==='primitive'&&w.kind==='melee'))return true;
  if (!w.trainingTalent) return w.trained !== false;
  const req = normalize(w.trainingTalent),
    match = req.match(/^(.*?)\s*\((.*)\)$/);
  return talentEntries(actor).some(
    (t) =>
      normalize(t.name) === req ||
      (match &&
        t.base === canonical(match[1]) &&
        ["все", "всё"].includes(t.spec) &&
        !["примитивное", "примитивные"].includes(normalize(match[2])) &&
        t.base !== "владение экзотическим оружием"),
  );
}
export const ACTIONS = {
  ...EXPANSION_ACTIONS,
  ...ALT_RANK_ACTIONS,
  ...SESSION_ACTIONS,
  ...GROUP_ACTIONS,
  ...COMBAT_EXTRA_ACTIONS,
  ...MECH_ACTIONS,
  ...TAU_ACTIONS,
  'Сверкающие сквиги':{id:'glowSquigs',activation:'free',label:'Сверкающие сквиги · поглотить рой: +20 к следующему тесту фокусировки мощи в этом раунде'},
  'Первый после Императора':{id:'masterCommander',activation:'half',label:'Первый после Императора · направить союзников: до начала вашего следующего хода враги не получают бонуса численного превосходства против них'},
  Флагеллант:{id:"flagellant",activation:"free",label:"Самоистязание · завершить 20 минут"},
  Неистовство: {
    id: "frenzy",
    activation: "full",
    label: "Неистовство · разогрев ярости",
  },
  Дальновидность: {
    id: "foresight",
    activation: "free",
    label: "Дальновидность · завершить 10 минут анализа",
  },
  Медитация: {
    id: "meditation",
    activation: "free",
    label: "Медитация · завершить 10 минут",
  },
  "Подзарядка плоти": {
    id: "electrical",
    activation: "free",
    label: "Подзарядка плоти · завершить минуту у источника энергии",
  },
  "Железная челюсть": {
    id: "ironJaw",
    activation: "free",
    label: "Железная челюсть · сбросить оглушение",
  },
  "Мгновенная реакция": {
    id: "rapidReaction",
    activation: "free",
    label: "Мгновенная реакция · снять внезапность",
  },
  Подскок: { id: "leap", activation: "free", label: "Подскок · встать" },
  "Ритуал освобождения": {
    id: "unjam",
    activation: "half",
    label: "Ритуал освобождения · снять осечку",
  },
  "Просангвинация": {
    id: "prosanguine",
    activation: "free",
    label: "Просангвинация · завершить 10 минут медитации",
  },
  "Автосангвинация": {
    id: "autosanguine",
    activation: "free",
    label: "Автосангвинация · завершить день лечения",
  },
  "Резонансный визг": {
    id: "feedbackScreech",
    activation: "free",
    label: "Резонансный визг · 30 м: тест Силы воли каждой слышащей цели; при провале −1 ЧД в следующий ход",
  },
  "Ритуал страха": {id:'riteFear',activation:'free',label:'Ритуал страха · после двух минут песнопений: зона 50 м; люди воспринимают персонажа как Страх (1). Пока действует, персонаж не может говорить.'},
  "Ритуал трепета": {id:'riteAwe',activation:'free',label:'Ритуал трепета · после двух минут песнопений: зона 50 м; люди получают −10 к следующему тесту умения, если не устоят перед тестом Силы воли. Пока действует, персонаж не может говорить.'},
};
export function availableActions(actor) {
  return Object.entries(ACTIONS)
    .filter(([name]) => hasTalent(actor, name))
    .map(([name, a]) => ({ ...a, name, notes: a.label, mechanical: true }));
}

export function basicTalentAccess(actor) {
  const flags = structuredClone(actor?.flags?.koronus || {}),
    keys = [
      ...(hasTalent(actor, "Вложенные знания")
        ? ["commonLore", "scholasticLore"]
        : []),
      ...(hasTalent(actor, "Ас") ? ["pilot"] : []),
      ...(hasTalent(actor, "Полиглот") ? ["speakLanguage"] : []),
    ];
  flags.skillBasicAccess = { ...flags.skillBasicAccess };
  flags.specialityBasicAccess = { ...flags.specialityBasicAccess };
  for(const grant of [...(originEffects(actor).storm?.basics||[]),...(originEffects(actor).basics||[])]){const [skill,sub]=grant.split('.');if(sub){flags.specialityBasicAccess[skill]={...flags.specialityBasicAccess[skill],[sub]:true};}else flags.skillBasicAccess[skill]=true;}
  for (const key of keys) {
    flags.skillBasicAccess[key] = true;
    flags.specialityBasicAccess[key] = { ...flags.specialityBasicAccess[key] };
    for (const sub of Object.keys(
      actor.system.skills?.[key]?.specialities || {},
    ))
      flags.specialityBasicAccess[key][sub] = true;
  }
  return flags;
}
