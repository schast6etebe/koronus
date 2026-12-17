import {xenosCareer,xenosFate,isOrkCareer,OW_SCAR_ROLLS} from './xenos.mjs';
import {talentRank} from '../talents/model.mjs';
import {originEffects,confirmedOriginChoice,initialWounds,homeFate} from './catalog.mjs';
import {owPath} from './only-war-careers.mjs';
import {owFate} from './only-war-regiment.mjs';
import {draftRaceBonuses} from '../core/starting-characteristics.mjs';
import {STAT_KEYS} from '../character/scripts/progression.mjs';

/** Apply only derived origin values. Native purchases stay in _source and survive a path change. */
export function applyOriginDerived(actor){
  const source=actor._source?.system||actor.system,system=actor.system,origin=originEffects(actor);
  if(system.experience){
    system.experience.total=Number(source.experience?.total??system.experience.total)+origin.xpBonus;
    system.experience.used=Number(source.experience?.used??system.experience.used)+origin.originCost;
  }
  // Recalculate *all* characteristics from their saved values on every origin
  // change. Updating only the affected stats leaves old career modifiers behind
  // (and draft race bonuses can accumulate across repeated preparations).
  const draftBonuses=draftRaceBonuses(actor);
  for(const [id,key] of Object.entries(STAT_KEYS)){
    const stat=system.characteristics?.[key];
    if(!stat)continue;
    const saved=source.characteristics?.[key]?.modifier;
    stat.modifier=Number(saved??stat.modifier??0)+(Number(origin.stats[key])||0)+(Number(draftBonuses[id])||0);
  }
  const skillGrants=new Map();for(const key of origin.skills)skillGrants.set(key,(skillGrants.get(key)||0)+1);
  for(const [key,grants] of skillGrants)if(system.skills?.[key]){
    const raw=Number(source.skills?.[key]?.advance??system.skills[key].advance)||0;
    system.skills[key].advance=raw>=10&&raw%10===0?Math.min(30,raw+10*grants):Math.min(3,raw+grants);
  }
  const specialityGrants=new Map();for(const [key,subkey] of origin.specialities){const id=`${key}.${subkey}`;specialityGrants.set(id,(specialityGrants.get(id)||0)+1);}
  for(const [id,grants] of specialityGrants){
    const [key,subkey]=id.split('.'),record=system.skills?.[key]?.specialities?.[subkey];if(!record)continue;
    const native=source.skills?.[key]?.specialities?.[subkey],raw=Number(native?.advance??record.advance)||0;
    record.advance=Math.min(3,raw+grants);record.taken=true;
  }
  const mutationParameters=actor.getFlag?.('koronus','mutationParameters')||{};
  system.insanity=Number(source.insanity??system.insanity)+(origin.storm?.insanity||0)+(origin.mutations||[]).reduce((n,name)=>n+(mutationParameters[name]?.insanity||0),0);
  system.corruption=Number(source.corruption??system.corruption)+(origin.storm?.corruption||0);
  const die=Number(actor.getFlag?.('koronus','originWoundsDie'));
  let calculated=null;
  if(Number.isInteger(die)&&die>=1&&die<=5)try{calculated=initialWounds(actor,die);}catch{ /* Await home world. */ }
  if(system.wounds)system.wounds.max=(calculated??Number(source.wounds?.max??system.wounds.max))+talentRank(actor,'Крепкое телосложение')+(calculated?origin.wounds-(confirmedOriginChoice(actor,'motivation')==='Тяга к испытаниям'?1:0):origin.wounds);
  if(system.fate){
    const fateDie=Number(actor.getFlag?.('koronus','originFateDie')),fate=xenosFate(actor,fateDie)??(owPath(actor)?(confirmedOriginChoice(actor,'owHome')?owFate(fateDie):null):homeFate(confirmedOriginChoice(actor,'homeWorld'),fateDie));
    const override=actor.getFlag?.('koronus','fateMaxOverride');
    system.fate.max=Math.max(0,Number.isInteger(override)&&override>=0?override:(fate??Number(source.fate?.max??system.fate.max))+origin.fate);
    system.fate.value=Math.min(Number(system.fate.value)||0,system.fate.max);
  }
  const scar=Number(actor.getFlag?.('koronus','originScarRoll'));
  const scarKind=actor.getFlag?.('koronus','originSelections')?.birthright?.scar;
  if(Number.isInteger(scar)&&scar>=1&&scar<=5&&['corruption','insanity'].includes(scarKind)&&['Нищий','Проходимец'].includes(origin.birth))
    system[scarKind]=Number(system[scarKind])+scar;
  if(Number.isInteger(scar)&&scar>=1&&scar<=5&&origin.birth==='Солдат удачи')system.insanity=Number(system.insanity)+scar;
  if(Number.isInteger(scar)&&scar>=1&&scar<=5&&origin.birth==='Баловень судьбы')system.corruption=Number(system.corruption)+scar;
  const trialScar=Number(actor.getFlag?.('koronus','originTrialScarRoll'));
  if(Number.isInteger(trialScar)&&trialScar>=1&&trialScar<=5&&confirmedOriginChoice(actor,'trialsAndTravails')==='Путешествие во тьму')system.insanity=Number(system.insanity||0)+trialScar;
  const lureScar=Number(actor.getFlag?.('koronus','originLureScarRoll'));
  if(Number.isInteger(lureScar)&&lureScar>=1&&lureScar<=21){
    const {lure,lurePath}=origin;
    if(lure==='Скверна'&&lurePath==='madman'&&lureScar<=20)system.insanity=Number(system.insanity||0)+lureScar;
    if(lure==='Отступничество'&&lurePath==='oracle'&&lureScar<=6){const kind=actor.getFlag?.('koronus','originSelections')?.lureOfTheVoid?.oracleScar;if(['corruption','insanity'].includes(kind))system[kind]=Number(system[kind]||0)+lureScar;}
    if(lure==='Фанатизм'&&lurePath==='conviction'&&actor.getFlag?.('koronus','originSelections')?.lureOfTheVoid?.convictionLoss==='insanity'&&lureScar<=10)system.insanity=Number(system.insanity||0)+lureScar;
    if(lure==='Избрание судьбой'&&lurePath==='greatness')system.insanity=Number(system.insanity||0)+lureScar;
  }
  const renegade=actor.getFlag?.('koronus','stormRolls')?.career?.renegadeCorruption?.value;
  if(confirmedOriginChoice(actor,'career')==='Навигатор'&&actor.getFlag?.('koronus','originSelections')?.career?.house==='renegade'&&Number.isInteger(renegade)&&renegade>=1&&renegade<=5)system.corruption=Number(system.corruption||0)+renegade;
  // 0.136.0: стартовые порча и безумие Only War (псайкер 1к5, «Осквернённые» и «Сломленные потерями» 1к10).
  for(const [row,table] of Object.entries(OW_SCAR_ROLLS)){const name=confirmedOriginChoice(actor,row),d=table[name];if(!d)continue;
    const v=actor.getFlag?.('koronus','stormRolls')?.[row]?.[d.id]?.value;if(Number.isInteger(v)&&v>=1&&v<=d.max)system[d.type]=Number(system[d.type]||0)+v;}
  if(isOrkCareer(xenosCareer(actor)))system.corruption=0;
}
