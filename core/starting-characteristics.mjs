import {STAT_KEYS,STAT_NAMES} from '../character/scripts/progression.mjs';

// Base values from Rogue Trader Core, Into the Storm (tables 2-1 and 2-2),
// and the Tau Character Guide (Fire Warrior characteristics table).
const HUMAN=Object.freeze(Object.fromEntries(Object.keys(STAT_KEYS).map(id=>[id,25])));
const BASES=Object.freeze({
  'Круут-наёмник':Object.freeze({ws:30,bs:25,s:25,t:25,ag:30,int:20,per:25,wp:25,fel:20}),
  'Орксар':Object.freeze({ws:35,bs:15,s:35,t:30,ag:20,int:15,per:20,wp:20,fel:15}),
  // «Руководство по персонажам-оркам», таблица 1-1: чудила использует те же значения, что и орксар (с учётом эрраты).
  'Чудила':Object.freeze({ws:35,bs:15,s:35,t:30,ag:20,int:15,per:20,wp:20,fel:15}),
  'Воин Огня тау':Object.freeze({ws:20,bs:25,s:20,t:25,ag:30,int:30,per:25,wp:25,fel:25})
});
export const startingBases=career=>BASES[career]||HUMAN;
export const racialStartingBonuses=career=>Object.fromEntries(Object.entries(startingBases(career)).filter(([,base])=>base!==25).map(([id,base])=>[id,base-25]));
export function draftRaceBonuses(actor){
  const selected=actor.system?.bio?.originPath?.career?.value||'';
  const confirmed=actor.getFlag?.('koronus','originConfirmed');
  return !confirmed||!Object.hasOwn(confirmed,'career')||confirmed.career===selected?{}:racialStartingBonuses(selected);
}
export const validStartingRolls=rolls=>Object.keys(STAT_KEYS).every(id=>Number.isInteger(rolls?.[id])&&rolls[id]>=2&&rolls[id]<=20);

/** Keep the nine rolled dice when a player changes career. Base remains 25+dice;
 * racial baselines are a derived origin modifier so XP advances remain untouched. */
export async function startingCharacteristicUpdate(actor,{reroll=false}={}){
  const saved=actor.getFlag?.('koronus','startingCharacteristicRolls');
  const raw=actor._source?.system?.characteristics||actor.system?.characteristics||{};
  const bases=Object.fromEntries(Object.entries(STAT_KEYS).map(([id,key])=>[id,Number(raw[key]?.base)]));
  const untouched=[25,30].some(defaultBase=>Object.values(bases).every(base=>base===defaultBase));
  if(!reroll&&validStartingRolls(saved)){
    // An older sheet can have stored dice while its nine bases still show the
    // untouched template. Restore the recorded result without rerolling it.
    if(untouched)return {update:Object.fromEntries(Object.entries(STAT_KEYS).map(([id,key])=>[`system.characteristics.${key}.base`,25+saved[id]])),dice:saved,rolls:[],kind:'restored'};
    return {update:{},dice:saved,rolls:[],kind:'saved'};
  }
  const custom=!untouched;
  if(!reroll&&custom){
    // Older sheets may already contain a player's nine rolls. Do not erase them.
    if(Object.values(bases).every(base=>Number.isInteger(base)&&base>=27&&base<=45)){
      const dice=Object.fromEntries(Object.entries(bases).map(([id,base])=>[id,base-25]));
      return {update:{'flags.koronus.startingCharacteristicRolls':dice},dice,rolls:[],kind:'existing'};
    }
    return {update:{},dice:null,rolls:[],kind:'custom'};
  }
  const dice={},rolls=[],update={};
  for(const [id,key] of Object.entries(STAT_KEYS)){
    const roll=await new Roll('2d10').evaluate();
    dice[id]=Number(roll.total);rolls.push(roll);
    update[`system.characteristics.${key}.base`]=25+dice[id];
  }
  update['flags.koronus.startingCharacteristicRolls']=dice;
  return {update,dice,rolls,kind:'rolled'};
}

export function startingRollLines(dice,career){
  const bases=startingBases(career);
  return Object.keys(STAT_KEYS).map(id=>`${STAT_NAMES[id]}: ${bases[id]} + ${dice[id]} = ${bases[id]+dice[id]}`);
}
