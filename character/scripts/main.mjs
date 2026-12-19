import {actorWeaponProfile} from '../../weapons/actor-profile.mjs';
import {defineNpcSheet} from '../../npc/sheet.mjs';
import {registerNpcHooks} from '../../npc/hooks.mjs';
import {skillIcon} from '../../features/skill-icon.mjs';
const withSkillIcons=rows=>rows.map(r=>({...r,icon:skillIcon(r.name)}));
import {powerIcon} from '../../psychic/tree-model.mjs';
import {navigatorIcon} from '../../navigator/icons.mjs';
import {OWN_STATS,readOwnSkills,addOwnSkill,setOwnStage,removeOwnSkill,ownSkillModifier,ownStageLabel} from './custom-skills.mjs';
import {ORGANIC_CHOICES} from '../../talents/expansion.mjs';
/** «Органическая машина»: сколько рангов, что уже выбрано, что осталось (без повторов). */
function organicContext(actor){const rank=talentRank(actor,'Органическая машина');if(!rank)return null;
  const chosen=Array.isArray(actor.getFlag('koronus','organicMachine'))?actor.getFlag('koronus','organicMachine'):[];
  return {rank,chosen,left:Math.max(0,rank-chosen.length),options:ORGANIC_CHOICES.filter(n=>!chosen.includes(n))};}
import {isStackedWeapon,stackedLabel} from '../../weapons/registry.mjs';
import {isCombi,combiLabel,combineError,combineWeapons,swapBarrel,splitWeapons} from '../../weapons/combi.mjs';
import {characterSheetTheme,displayedCharacterPortrait} from './themes.mjs';
import {altRanksOf,ALT_RANK_BY_ID} from '../../origins/career-advances.mjs';
import {elitesOf,ELITE_BY_ID} from '../../origins/elite-packages.mjs';
import {draftRaceBonuses} from '../../core/starting-characteristics.mjs';
import {xenosCareer,xenosDescription,xenosRolls,xenosFate} from '../../origins/xenos.mjs';
import {POWERS as OW_POWER_SOURCE} from '../../psychic/catalog.mjs';
import {talentIcon} from '../../features/talent-icon.mjs';
import {decorateMutation} from '../../origins/mutation-view.mjs';
import {isOwCareer,owDescription,originRowActive,owPath,owPowerCheck,OW_POWER_BUDGET,owAllowed,owPartOn,OW_CAREER_NAMES} from '../../origins/only-war-careers.mjs';
import {OW_ROW_KEYS,regimentDescription,regimentCost,OW_REGIMENT_POINTS,owStartXp,owStartXpDeltas,owCompatibility} from '../../origins/only-war-regiment.mjs';
import {isStormChoice,stormDescription,stormCost,stormRolls,stormValidation} from '../../origins/storm-model.mjs';
import {rollStormOrigin} from '../../origins/storm-runtime.mjs';
import '../../mutations/runtime.mjs';
import {corruptionPanel,bindCorruptionPanel} from '../../corruption/ui.mjs';
import {insanityPanel,bindInsanityPanel} from '../../insanity/ui.mjs';
import {homeTraits} from '../../origins/home-traits.mjs';
import {insanityPendingCount} from '../../insanity/runtime.mjs';
import {corruptionState} from '../../corruption/runtime.mjs';
import {basicTalentAccess,talentRank,hasTalent} from '../../talents/model.mjs';
import {purchase,rankGroups,rankForXp,editXpEntry,deleteXpEntry} from '../../core/advance.mjs';
import {ORIGIN_ROWS,ORIGIN_PENDING,HOME_WOUND_BONUS,initialWounds,originFate,originChoice,confirmedOriginChoice,originBranches,originEffects,giftedSkillOptions,homeFate,careerImplantCost} from '../../origins/catalog.mjs';
import {MUTATIONS,mutationAt,relicAt,originRewardCost} from '../../origins/rewards.mjs';
import {mutationInfo} from '../../origins/mutations.mjs';
import {navigatorMutations} from '../../mutations/model.mjs';
import {withoutOriginAssets,withOriginAssets,syncCareerPowerItems} from '../../origins/assets.mjs';
import {IMPLANTS,IMPLANT_BY_ID} from '../../cyber/catalog.mjs';
import {psychicView,castDialog,psychicLibrary,profileDialog,mapPower,pendingDialog,sendPsychic} from '../../psychic/ui.mjs';
import {navigatorView,navigatorLibrary,navigatorUpgrade,useNavigatorPower,navigatorAllowed} from '../../navigator/ui.mjs';
import {openGMPanel} from '../../gm/ui.mjs';
import {gmMode} from '../../gm/permissions.mjs';


import {armorCatalogue,armorInventory,armorUiAction} from '../../defenses/armor-ui.mjs';
import '../../features/runtime.mjs';
import {coverageFor,statusLabel} from '../../talents/coverage.mjs';
import {woundState,CATEGORY_LABEL} from '../healing.mjs';
import {companionsOf,companionInfo,companionAllowance,COMPANIONS} from '../companions.mjs';
import {effectiveStat as healStat} from '../../features/model.mjs';
import {request,record,serial,isLuminen,NAV_IMMOLATE_ID} from '../../weapons/runtime.mjs';
import {equipmentPanel} from '../../equipment/panels.mjs';
import {carriedWeight} from '../../equipment/weight.mjs';
import {FIELD_TEMPLATES,FIELD_TEMPLATE_BY_ID} from '../../defenses/field-catalog.mjs';
import {armorFigure,healthFigure,DEFAULT_ARMOR_LEVELS} from '../../defenses/armor.mjs';
import {equipmentMarks,figureWithMarks} from '../../defenses/effect-marks.mjs';
import {figureModel,figureChips} from '../../defenses/figure-model.mjs';
import {FIGURE_STYLES,DEFAULT_FIGURE_STYLE,figureStyle} from '../../defenses/figure-styles.mjs';
import {fearStates} from '../../combat/fear-state.mjs';
import {featureEffects as allEquipmentEffects,equipment as equipmentItems} from '../../features/model.mjs';
import {implants as actorImplants,zoneToughnessBonus} from '../../cyber/model.mjs';
import {armorItems as wornArmorItems,ARMOR_BY_ID as ARMOR_PROFILES,armorItemRating as wornArmorRating} from '../../defenses/armor-catalog.mjs';
import '../../weapons/manual-hit.mjs';
import {chooseImplant,editImplant,cyberPanel,cyberUiAction,cyberContext} from '../../cyber/ui.mjs';
import {openGearLibrary,manageInventory,editEquipment,openGearFeatures,gearViews as equipmentViews,gearAction,equipmentControls,askSheetCheckContext} from '../../features/ui.mjs';
import {statAdjustment,effectiveArmor,armorBreakdown,effectiveStat,movement,attackGearContext} from '../../features/model.mjs';
import '../../weapons/runtime.mjs';
import {hasCombatFormation,requestFormation,requestInitiative,requestJoinCombat} from './initiative.mjs';
import {weaponAction,openConditions} from '../../weapons/ui.mjs';
import {openWeaponSetup} from '../../weapons/setup-ui.mjs';
import {openWeaponCatalog} from '../../weapons/catalog-ui.mjs';
import {manageAmmunition} from '../../weapons/stock-ui.mjs';
import {AMMUNITION,specialRoundChoices} from '../../weapons/ammunition.mjs';
import {reserveCount,stockKey} from '../../weapons/stock.mjs';
import {effectiveWeapon} from '../../weapons/upgrades.mjs';
import {weaponAmmoView,quickReloadContext,upgradeChips} from '../../weapons/card-model.mjs';
import {canAct,removeCondition,hasCondition,CONDITIONS} from '../../weapons/states.mjs';
import {attackProfile,reloadCost} from '../../weapons/rules.mjs';
import {assigned,openTalents} from '../../core/talents.mjs';
import '../../core/difficulty.mjs';
import '../../core/rules.mjs';
import {TABS,getCharacteristics,getResources,itemCategory,itemView} from './model.mjs';
import {buildActorEdit} from './edits.mjs';
import {STAT_OPTIONS,statSources,statPips,editStat,editAdvance,editSkill,editSpeciality,displaySkillRows,evaluateSkillFormula,DEFAULT_SKILL_FORMULA,safeSkillKey,integer,skillTier,advancedStage,skillPips} from './progression.mjs';
import {catalogRows,CATALOG_BY_KEY} from './skills-catalog.mjs';
import {readCustomGroups,addCustomGroupEntry,setCustomGroupStage,removeCustomGroupEntry,CUSTOM_GROUPS} from './custom-groups.mjs';
import {abilities as combatAbilities,runAbility} from '../../combat/hud.mjs';
import {emptyCombat,COMBAT_SECTIONS,WEAPON_TRAITS,GEAR_TRAITS,CYBER_TRAITS,ARMOR_ZONES,DAMAGE_TYPES,readCombat,newWeapon,cleanWeapon,cleanItem,displayArmor,upsertById,jamThreshold,setWeaponHand,weaponHandOptions,handsRequired,compileDamageFormula,fireModeOptions,handsUsed,changeWeaponHands,setWeaponCarried} from './combat.mjs';

const displayedProfile=w=>{try{return attackProfile(w);}catch{return {damageType:w.damageType};}};
const conflictSafeReload=w=>{try{return reloadCost(w);}catch{return '⚠ конфликт';}};
const MOD = 'koronus';
let GothicSheet,NpcSheet;
const dialogValue=(response,key)=>response?.get?.(key)??response?.object?.[key]??response?.[key]??response?.querySelector?.(`[name="${key}"]`)?.value;
const originStatBonus=actor=>{
  const bonuses={},origin=originEffects(actor).stats,draft=draftRaceBonuses(actor);
  const names={ws:'weaponSkill',bs:'ballisticSkill',s:'strength',t:'toughness',ag:'agility',int:'intelligence',per:'perception',wp:'willpower',fel:'fellowship'};
  for(const [id,key] of Object.entries(names))bonuses[id]=(Number(origin[key])||0)+(Number(draft[id])||0);
  return bonuses;
};
const flagValues=actor=>({featureStats:Object.fromEntries(STAT_OPTIONS.map(s=>[s.id,statAdjustment(actor,s.id)])),characteristicSources:actor.getFlag(MOD,'characteristicSources')||{},
  originStatBonus:originStatBonus(actor),
  skillFormulas:actor.getFlag(MOD,'skillFormulas')||{},skillOther:actor.getFlag(MOD,'skillOther')||{},
  skillBasicAccess:basicTalentAccess(actor).skillBasicAccess||{},
  specialityBasicAccess:basicTalentAccess(actor).specialityBasicAccess||{},
  customGroups:actor.getFlag(MOD,'customGroups')||{}});
// Лист видит то же оружие, что и бой: встроенное (когти, желчь, таланты, силы навигатора) строится заново и в данные не пишется.
const isBuiltinWeapon=w=>isLuminen(w)||String(w?.id||'').startsWith('mutation-')||w?.id===NAV_IMMOLATE_ID;
const combatRecord=actor=>{try{return record(actor);}catch(error){console.error('koronus | встроенное оружие',error);return readCombat(actor.getFlag(MOD,'combatData'));}};
const saveCombatRecord=(actor,rec)=>actor.update({[`flags.${MOD}.combatData`]:{...rec,weapons:(rec.weapons||[]).filter(w=>!isBuiltinWeapon(w))}});
async function transferCombatPossession(actor,group,id){
  const source=combatRecord(actor),item=source[group]?.find(row=>row.id===id);if(!item)return;
  if(group==='weapons'&&isBuiltinWeapon(item))throw Error('Встроенное оружие (мутация, талант, сила) передать нельзя.');
  const targets=Array.from(game.actors||[]).filter(a=>a.id!==actor.id&&a.system?.characteristics);
  if(!targets.length)throw Error('Нет другого персонажа, которому можно передать предмет.');
  const result=await foundry.applications.api.DialogV2.input({window:{title:`Передать «${item.name||'броню'}»`},position:{width:440},
    content:`<label>Получатель<select name="recipient">${targets.map(a=>`<option value="${cleanText(a.uuid)}">${cleanText(a.name)}</option>`).join('')}</select></label><p>Предмет исчезнет из вашего имущества и появится у получателя как отдельная вещь.</p>`,ok:{label:'Передать'}});
  if(!result)return;
  const target=targets.find(a=>a.uuid===dialogValue(result,'recipient'));if(!target)throw Error('Получатель не найден.');
  const received=combatRecord(target),copy={...structuredClone(item),id:foundry.utils.randomID(),carried:true,equipped:false};
  delete copy.originRow;
  received[group]||=[];received[group].push(copy);
  await saveCombatRecord(target,received);
  try{source[group]=source[group].filter(row=>row.id!==id);await saveCombatRecord(actor,source);}
  catch(error){received[group]=received[group].filter(row=>row.id!==copy.id);await saveCombatRecord(target,received);throw error;}
}
const checkedValues=(response,name)=>{
  const vals=response?.getAll?.(name);if(vals)return vals;
  const prop=response?.object?.[name]??response?.[name];return prop===undefined?[]:Array.isArray(prop)?prop:[prop];
};

const cleanText = text => String(text??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
async function originRollPopup(actor,formula,label){
  let rolled=null;
  const result=await foundry.applications.api.DialogV2.input({
    window:{title:`Происхождение · ${label}`,resizable:true},position:{width:440},
    content:`<p>${cleanText(label)} · ${cleanText(formula)}. Бросок будет показан в общем чате ведущему и игрокам. Результат применится после подтверждения происхождения.</p><button type="button" data-origin-popup-roll>Бросить ${cleanText(formula)}</button><strong data-origin-popup-result>Результат ещё не выпал</strong><label><input type="checkbox" name="accepted" required> Подтверждаю результат</label>`,
    ok:{label:'Сохранить результат'},
    render:(_event,dialog)=>dialog.element.querySelector('[data-origin-popup-roll]')?.addEventListener('click',async()=>{
      const roll=await new Roll(formula).evaluate();rolled=Number(roll.total);
      await roll.toMessage({speaker:ChatMessage.getSpeaker({actor}),flavor:`Происхождение: ${label} · результат ${rolled}`});
      dialog.element.querySelector('[data-origin-popup-result]').textContent=`Результат: ${rolled}`;
    }),
  });
  return result&&dialogValue(result,'accepted')&&Number.isInteger(rolled)?rolled:null;
}

/** Keep spent Fate points when an origin changes its maximum. */
async function updateOriginFate(actor,update){
  const previousMax=Number(actor.system.fate?.max)||0;
  const previousCurrent=Number(actor.system.fate?.value)||0;
  const previousWoundsMax=Number(actor.system.wounds?.max)||0,previousWounds=Number(actor.system.wounds?.value)||0;
  await actor.update(update);
  const nextMax=Number(actor.system.fate?.max)||0;
  const nextCurrent=Math.max(0,nextMax-Math.max(0,previousMax-previousCurrent));
  const resourceUpdate={};
  if(nextCurrent!==Number(actor._source?.system?.fate?.value))resourceUpdate['system.fate.value']=nextCurrent;
  const nextWoundsMax=Number(actor.system.wounds?.max)||0;
  if(nextWoundsMax!==previousWoundsMax)resourceUpdate['system.wounds.value']=nextWoundsMax-Math.max(0,previousWoundsMax-previousWounds);
  if(Object.keys(resourceUpdate).length)await actor.update(resourceUpdate);
}


async function openSystemSheet(actor) { return game.koronus.openRecord(actor); }

function sourceName(actor) {
  const path=actor.system?.bio?.originPath||{};
  // 0.118.3: «Род занятий» первым — от него зависит вид листа (раса, портрет, таблицы).
  const rows=[...ORIGIN_ROWS.filter(r=>r.key==='career'),...ORIGIN_ROWS.filter(r=>r.key!=='career')].filter(r=>originRowActive(actor,r.key));
  // 0.133.0: блок ран и судьбы — под родным миром своего пути.
  const homeRow=owPath(actor)?'owHome':'homeWorld';
  const points=OW_ROW_KEYS.filter(k=>k!=='owDrawback').reduce((n,k)=>n+(originRowActive(actor,k)?regimentCost(k,String(path[k]?.value||'')):0),0);
  const budget=OW_REGIMENT_POINTS+(originRowActive(actor,'owDrawback')?regimentCost('owDrawback',String(path.owDrawback?.value||'')):0);
  const owOk=owAllowed(actor);
  return rows.map(({key,label,options:allOptions})=>{
    const options=key==='career'&&!owOk?allOptions.filter(o=>!OW_CAREER_NAMES.includes(o)):allOptions;
    const value=String(path[key]?.value??'');
    const confirmed=actor.getFlag(MOD,'originConfirmed')?.[key]===value && !!value;
    return {key,label,value,confirmed,isHomeWorld:key===homeRow,homeTraits:key==='homeWorld'?homeTraits(value):[],branches:originBranches(actor,key),pending:key==='career'&&xenosCareer(actor,{draft:true})?xenosDescription(actor):key==='career'&&isOwCareer(value)?owDescription(actor):OW_ROW_KEYS.includes(key)?`${regimentDescription(key,value)||ORIGIN_PENDING[key]} Очки полка: ${points} из ${budget}${points>budget?' — больше нормы, нужно согласие ведущего':''}.`:isStormChoice(actor,key)?stormDescription(actor,key):ORIGIN_PENDING[key],storm:isStormChoice(actor,key),stormRolls:(key==='career'||key==='owDrawback'||key==='owHome')?xenosRolls(actor,key):stormRolls(actor,key),psychicGuide:key==='legacy'&&value==='Ведьмина кровь'&&actor.getFlag(MOD,'originSelections')?.legacy?.stormPath==='Неоспоримая чистота',
      conscript:key==='trialsAndTravails'&&value==='Насильственная вербовка',
      conscriptChoice:actor.getFlag(MOD,'originSelections')?.trialsAndTravails?.conscriptChoice||'',
      canChooseMutation:key==='lureOfTheVoid'&&value==='Скверна'&&actor.getFlag(MOD,'originSelections')?.lureOfTheVoid?.path==='mutant',
      editPath:Object.hasOwn(path[key]||{},'value')?`system.bio.originPath.${key}.value`:null,
      options:[...(value&&!options.includes(value)?[{value,label:`${value} (прежняя запись)`,selected:true}]:[]),
        ...options.map(option=>({value:option,label:option+(isStormChoice({system:{bio:{originPath:{[key]:{value:option}}}}},key)?' · Сквозь шторм':''),selected:value===option}))]};
  });
}

function editableResources(system={},isGM=false) {
  const entries=[
    ['Раны','wounds.value'],['Утомление','fatigue.value'],['Очки судьбы','fate.value'],
    ['Пси-рейтинг','psy.rating'],
    ...(isGM?[['Максимум очков судьбы','fate.max']]:[])
  ];
  return entries.filter(([,path])=>path.split('.').reduce((a,k)=>a?.[k],system)!==undefined)
    .map(([label,path])=>({label,path:`system.${path}`,value:path.split('.').reduce((a,k)=>a?.[k],system)}));
}

function groupItems(items) {
  const groups={combat:[],talents:[],psychic:[],other:[]};
  for(const item of items){const v=itemView(item);if(String(item.type).toLowerCase()==='talent'){const c=coverageFor(item.name);Object.assign(v,{status:c.status,statusText:statusLabel[c.status],statusIcon:TALENT_STATUS_ICON[c.status]});}groups[itemCategory(item)].push(v);}
  return groups;
}

const STAT_RU_SHORT={ws:'НББ',bs:'НС',s:'С',t:'СТ',ag:'ЛВ',int:'ИНТ',per:'ВОС',wp:'СВ',fel:'ОБ'};
const typeRU={talent:'Талант',trait:'Черта',weapon:'Оружие',armor:'Броня',armour:'Броня',
  equipment:'Снаряжение',gear:'Снаряжение',cybernetic:'Кибернетика',implant:'Имплант',
  psychicpower:'Психическая сила',acolyte:'Герой',npc:'Персонаж ведущего',voidship:'Корабль'};
function enrichSkillGroups(rows,flags){
  const custom=readCustomGroups(flags.customGroups);
  for(const row of rows){
    if(!CUSTOM_GROUPS.includes(row.key))continue;
    row.specialities=[...row.specialities,...custom[row.key].map(entry=>({
      key:entry.id,label:entry.name,custom:true,stage:entry.stage,level:entry.stage,
      pips:skillPips(entry.stage,false),known:entry.stage>0,taken:entry.stage>=2
    }))];
    row.hasSpecialities=Boolean(row.specialities.length);
    row.canAddCustom=true;
    row.isLanguage=row.key==='speakLanguage';
  }
  return rows;
}
/** 0.116.0 (своё правило): «Вождение» и «Пилотирование» на листе — одно умение «Управление техникой».
 * Ключи в данных прежние (drive / pilot), у каждой специализации свой owner — бросок уходит в нужное умение. */
function mergeVehicleSkills(rows){
  for(const row of rows)for(const s of row.specialities||[])s.owner=row.key;
  const drive=rows.find(r=>r.key==='drive'),pilot=rows.find(r=>r.key==='pilot');
  if(!drive||!pilot)return rows;
  drive.name='Управление техникой';drive.mergedVehicle=true;
  drive.specialities=[...drive.specialities,...pilot.specialities];
  drive.hasSpecialities=drive.specialities.length>0;
  return rows.filter(r=>r!==pilot);
}
function visibleKnownGroups(rows){
  return ['speakLanguage','drive'].map(key=>{
    const row=rows.find(s=>s.key===key);
    return {key,label:key==='speakLanguage'?'Языки':'Управление техникой',
      specialities:row?.specialities.filter(s=>s.stage>0).map(s=>({...s,stageLabel:['','Базовый','Изучен','+10','+20'][s.stage]||'—'}))||[],hasKnown:Boolean(row?.specialities.some(s=>s.stage>0))};
  });
}
function labelForSkillRow(s){return CATALOG_BY_KEY[s.key]?.name||s.name;}
function russianSkillAbbreviations(rows){
  return rows.map(row=>({...row,short:STAT_RU_SHORT[row.charId]||'—',name:labelForSkillRow(row)}));
}
function actorHasRead(actor){return Boolean(actor?.testUserPermission?.(game.user,'OBSERVER'));}

Hooks.once('init',()=>{
  if(!['koronus'].includes(game.system.id)) {
    console.warn(`${MOD} | Система ${game.system.id} не протестирована; лист регистрируется только для совместимых миров Rogue Trader.`);
    return;
  }
  const {HandlebarsApplicationMixin}=foundry.applications.api;
  const {ActorSheetV2}=foundry.applications.sheets;

  GothicSheet=class GalacticCharacterSheet extends HandlebarsApplicationMixin(ActorSheetV2) {
    static DEFAULT_OPTIONS={
      classes:['gwcs','gwcs-sheet'],
      position:{width:1220,height:870},
      window:{resizable:true,icon:'fa-solid fa-crown'},
      actions:{
        gwGM:function(){return openGMPanel(this.actor);},
        gwInitiative:async function(){try{await requestInitiative(this.actor);}catch(e){ui.notifications.warn(e.message);}},
        gwJoinCombat:async function(){try{await requestJoinCombat(this.actor);}catch(e){ui.notifications.warn(e.message);}},
        gwFormation:async function(){try{await requestFormation(this.actor);}catch(e){ui.notifications.warn(e.message);}},
        gwPsy:async function(event,target){try{if((Number(this.actor.system.psy?.rating)||0)<1)return ui.notifications.warn('Псайкана недоступна: нет даже 1 пси-рейтинга.');const d=target.dataset,op=d.psy;if(op==='library')return psychicLibrary(this.actor);if(op==='profile')return profileDialog(this.actor);if(op==='map')return mapPower(this.actor,d.id);if(op==='pending')return pendingDialog(this.actor);if(op==='cast')return castDialog(this.actor,d.id);if(op==='followup')return castDialog(this.actor,null,{castId:d.cast});return sendPsychic(this.actor,{operation:op,castId:d.cast,ritualId:d.ritual,itemId:d.id});}catch(e){ui.notifications.warn(e.message);}},
        gwAstroShip:async function(event,target){try{const {astropathShipUse}=await import('../../psychic/ui.mjs');return await astropathShipUse(this.actor,target.dataset.id);}catch(e){ui.notifications.warn(e.message||String(e));}},
        gwNavigator:async function(event,target){try{if(target.dataset.navigator==='library')return await navigatorLibrary(this.actor);if(target.dataset.navigator==='upgrade')return await navigatorUpgrade(this.actor,target.dataset.id);if(target.dataset.navigator==='use')return await useNavigatorPower(this.actor,target.dataset.id);}catch(e){ui.notifications.warn(e.message||String(e));}},
        korTalents:function(){return openTalents(this.actor);},
        gwTab:GalacticCharacterSheet.switchTab,
        gwRoll:GalacticCharacterSheet.rollStat,
        gwAllStats:GalacticCharacterSheet.editAllCharacteristics,
        gwStatPip:GalacticCharacterSheet.setStatLevel,
        gwSkillRoll:GalacticCharacterSheet.rollSkill,
        gwSkillEdit:GalacticCharacterSheet.editSkillDialog,
        gwSkillPip:GalacticCharacterSheet.setSkillLevel,
        gwSpecPip:GalacticCharacterSheet.setSpecialityLevel,
        gwCustomPip:GalacticCharacterSheet.setCustomLevel,
        gwOwnSkillAdd:GalacticCharacterSheet.addOwnSkill,gwOwnSkillPip:GalacticCharacterSheet.ownSkillPip,gwOwnSkillRoll:GalacticCharacterSheet.ownSkillRoll,gwOwnSkillRemove:GalacticCharacterSheet.ownSkillRemove,
        gwAddCustom:GalacticCharacterSheet.addCustomSpeciality,
        gwRemoveCustom:GalacticCharacterSheet.removeCustomSpeciality,
        gwShowKnown:GalacticCharacterSheet.showKnownSpeciality,
        gwItem:GalacticCharacterSheet.openItem,
        gwOriginal:GalacticCharacterSheet.openOriginal,
        gwDynasty:GalacticCharacterSheet.openDynasty,
        gwSaveNotes:GalacticCharacterSheet.saveNotes,
        gwAvatar:GalacticCharacterSheet.changeAvatar,
        gwOwToggle:async function(event,target){
          if(!this.isEditable){target.checked=!target.checked;return ui.notifications.warn('Нет прав на редактирование персонажа.');}
          const on=!!target.checked;
          if(!on&&isOwCareer(String(this.actor.system?.bio?.originPath?.career?.value||''))){target.checked=true;return ui.notifications.warn('Нельзя снять галочку: у персонажа выбрана специальность Only War. Сначала отмените подтверждение рода занятий (кнопка «Отменить») и выберите другой.');}
          await this.actor.setFlag(MOD,'owEnabled',on);
        },
        gwTokenLib:async function(){try{return await (await import('../../tokens/library.mjs')).openTokenLibrary({actor:this.actor});}catch(e){ui.notifications.warn(e.message||String(e));}},
        gwSaveField:GalacticCharacterSheet.saveField,
        gwDeathCheck:GalacticCharacterSheet.deathCheck,
        gwBleeding:GalacticCharacterSheet.toggleBleeding,
        gwConditionPanel:GalacticCharacterSheet.conditionPanel,
        gwPersonalState:GalacticCharacterSheet.personalState,
        gwOriginDie:GalacticCharacterSheet.saveOriginDie,
        gwOriginRoll:GalacticCharacterSheet.rollOrigin,
        gwStormRoll:GalacticCharacterSheet.stormOriginRoll,
        gwOriginConfirm:GalacticCharacterSheet.confirmOrigin,
        gwOriginUndo:GalacticCharacterSheet.undoOrigin,
        gwOriginMutation:GalacticCharacterSheet.chooseOriginMutation,
        gwMutationAdd:GalacticCharacterSheet.addManualMutation,
        gwMutationRemove:GalacticCharacterSheet.removeManualMutation,
        gwOriginApplyFate:async function(event){return GalacticCharacterSheet.confirmOrigin.call(this,event,{dataset:{originRow:xenosCareer(this.actor,{draft:true})?'career':'homeWorld'}});},
        gwOriginImplant:GalacticCharacterSheet.chooseOriginImplant,
        gwNavMutationRemove:async function(event,target){if(!game.user.isGM)return ui.notifications.warn('Мутацию навигатора снимает ведущий.');const name=target.dataset.name,list=this.actor.getFlag('koronus','navigatorMutations')||[];await this.actor.setFlag('koronus','navigatorMutations',list.filter(r=>r.name!==name));},
        gwCareerAdvances:async function(){try{const {careerAdvanceDialog}=await import('../../origins/career-advances-ui.mjs');return await careerAdvanceDialog(this.actor);}catch(e){ui.notifications.warn(e.message||String(e));}},
        gwOrganicPick:async function(event,target){try{const sel=target.closest('.gwcs-origin-die')?.querySelector('[data-organic-choice]'),choice=sel?.value;if(!choice)return ui.notifications.warn('Выберите мутацию.');
          const {request}=await import('../../weapons/runtime.mjs');await request(this.actor,null,'talent:use',{id:'organicMachine',choice});}catch(e){ui.notifications.warn(e.message||String(e));}},
        gwAltRankRemove:async function(event,target){try{const {removeAltRank}=await import('../../origins/career-advances-ui.mjs');return await removeAltRank(this.actor,target.dataset.rank);}catch(e){ui.notifications.warn(e.message||String(e));}},
        gwEliteRemove:async function(event,target){try{const {removeElite}=await import('../../origins/career-advances-ui.mjs');return await removeElite(this.actor,target.dataset.elite);}catch(e){ui.notifications.warn(e.message||String(e));}},
        gwElite:async function(){try{const {requestElite}=await import('../../origins/career-advances-ui.mjs');return await requestElite(this.actor);}catch(e){ui.notifications.warn(e.message||String(e));}},
        gwAltRank:async function(){try{const {requestAltRank}=await import('../../origins/career-advances-ui.mjs');return await requestAltRank(this.actor);}catch(e){ui.notifications.warn(e.message||String(e));}},
        gwSpecialAdvance:async function(){try{const {requestSpecialAdvance}=await import('../../origins/career-advances-ui.mjs');return await requestSpecialAdvance(this.actor);}catch(e){ui.notifications.warn(e.message||String(e));}},
        gwWeirdboyAdvances:async function(){try{const {weirdboyAdvanceDialog}=await import('../../origins/weirdboy-ui.mjs');return await weirdboyAdvanceDialog(this.actor);}catch(e){ui.notifications.warn(e.message||String(e));}},
        gwPurchase:async function(){try{return await purchase(this.actor);}catch(e){ui.notifications.warn(e.message||String(e));}},
        gwXpTotal:GalacticCharacterSheet.editXpTotal,
        gwXpEdit:async function(event,target){try{return await editXpEntry(this.actor,target.dataset.id);}catch(e){ui.notifications.warn(e.message||String(e));}},
        gwXpDelete:async function(event,target){try{return await deleteXpEntry(this.actor,target.dataset.id);}catch(e){ui.notifications.warn(e.message||String(e));}},
        gwSaveName:GalacticCharacterSheet.saveName,
        gwOpenNotes:GalacticCharacterSheet.openNotes,
        gwCombatTab:GalacticCharacterSheet.switchCombatSection,gwAbility:GalacticCharacterSheet.useAbility,
        gwWeaponEdit:GalacticCharacterSheet.weaponEdit,
        gwWeaponCatalog:GalacticCharacterSheet.weaponCatalog,
        gwWeaponEquip:GalacticCharacterSheet.weaponEquip,
        gwTagline:GalacticCharacterSheet.editTagline,
        gwWeaponHand:GalacticCharacterSheet.weaponHand,gwWeaponTrained:GalacticCharacterSheet.weaponTrained,
        gwWeaponCarry:GalacticCharacterSheet.weaponCarry,
        gwWeaponOvercharge:GalacticCharacterSheet.weaponOvercharge,
        gwCompanionNew:async function(){const {requestCompanion}=await import('../../character/companions.mjs');try{await requestCompanion(this.actor);}catch(e){ui.notifications.warn(e.message);}},
        gwCompanionOpen:function(event,target){game.actors.get(target.dataset.id)?.sheet?.render(true);},
        gwFirstAid:async function(){const {requestFirstAid}=await import('../../character/healing.mjs');try{await requestFirstAid(this.actor);}catch(e){ui.notifications.warn(e.message);}},
        gwSuppress:async function(event,target){const w=readCombat(this.actor.getFlag('koronus','combatData')).weapons.find(x=>x.id===target.dataset.id);if(!w)return;const {requestSuppression}=await import('../../combat/suppression.mjs');try{await requestSuppression(this.actor,w);}catch(e){ui.notifications.warn(e.message);}},
        gwStatDamage:async function(){if(!this.isEditable)return;const cur=this.actor.getFlag('koronus','statDamage')||{};
          const r=await foundry.applications.api.DialogV2.input({window:{title:'Урон характеристикам'},content:`<p>Урон от ядов и наркотиков вычитается из характеристик, пока не вылечен. Поставьте 0, чтобы снять.</p>${Object.entries(STAT_NAMES_RU).map(([k,l])=>`<label>${l} <input type="number" name="${k}" min="0" value="${Number(cur[k])||0}"></label>`).join('')}`,ok:{label:'Сохранить'}});
          if(!r)return;const next={};for(const k of Object.keys(STAT_NAMES_RU)){const v=Math.max(0,Number(r[k]??r.get?.(k))||0);if(v)next[k]=v;}
          await this.actor.update({'flags.koronus.-=statDamage':null});if(Object.keys(next).length)await this.actor.setFlag('koronus','statDamage',next);},
        gwWeaponClearJam:GalacticCharacterSheet.weaponClearJam,
        gwWeaponTraits:GalacticCharacterSheet.weaponTraits,
        gwWeaponUpgrades:GalacticCharacterSheet.weaponUpgrades,
        gwWeaponAmmo:GalacticCharacterSheet.weaponAmmo,gwWeaponReload:GalacticCharacterSheet.weaponReload,
        gwWeaponTransfer:GalacticCharacterSheet.weaponTransfer,
        gwWeaponDelete:GalacticCharacterSheet.weaponDelete,
        gwWeaponCombi:GalacticCharacterSheet.weaponCombi,
        gwWeaponBarrel:GalacticCharacterSheet.weaponBarrel,
        gwWeaponRoll:GalacticCharacterSheet.weaponRoll,
        gwWeaponConditions:GalacticCharacterSheet.weaponConditions,
        gwItemEdit:GalacticCharacterSheet.combatItemEdit,
        gwEquipmentCategory:GalacticCharacterSheet.equipmentCategoryClick,gwAmmunitionManage:GalacticCharacterSheet.ammunitionManage,gwInventoryManage:GalacticCharacterSheet.inventoryManage,gwCyberAdd:GalacticCharacterSheet.cyberAdd,gwCyberEdit:GalacticCharacterSheet.cyberEdit,gwCyberAction:GalacticCharacterSheet.cyberAction,gwCyberContext:GalacticCharacterSheet.cyberContext,gwGearAction:GalacticCharacterSheet.gearAction,gwGearControl:GalacticCharacterSheet.gearControl,
        gwItemTraits:GalacticCharacterSheet.combatItemTraits,
        gwItemDelete:GalacticCharacterSheet.combatItemDelete,
        gwArmorCatalogue:GalacticCharacterSheet.armorCatalogue,gwArmorItemAction:GalacticCharacterSheet.armorItemAction,gwArmorEdit:GalacticCharacterSheet.armorEdit,gwArmorClearZones:GalacticCharacterSheet.armorClearZones,
        gwFieldEdit:GalacticCharacterSheet.fieldEdit,gwFieldRemove:GalacticCharacterSheet.fieldRemove,gwFieldCatalog:GalacticCharacterSheet.fieldCatalog,gwFieldTransfer:GalacticCharacterSheet.fieldTransfer,gwCritical:GalacticCharacterSheet.criticalStep,gwManualHit:GalacticCharacterSheet.manualHit,gwRitualHuman:GalacticCharacterSheet.ritualHuman,gwXenos:GalacticCharacterSheet.xenos
      }
    };
    static PARTS={sheet:{template:`systems/koronus/character/templates/sheet.hbs`,scrollable:['.gwcs-main']}};
    activeTab='overview';
    combatSection='weapons';
    equipmentCategory='general';
    get title(){return `${this.actor.name} · Готический лист`;}
    /** ± критический урон: хранится как Раны ниже 0. Снятие до 0 возвращает Раны к 0. */
    static async criticalStep(_event,target){
      const actor=this.actor;if(!this.isEditable||actor.type==='npc')return;
      const v=Number(actor.system.wounds?.value)||0,crit=Math.max(0,-v),next=Math.max(0,crit+(Number(target?.dataset?.delta)||0));
      await actor.update({'system.wounds.value':next>0?-next:Math.max(0,v)});
      if(next===0)await actor.unsetFlag?.('koronus','lastCritical');
    }

    async _prepareContext(options) {
      const context=await super._prepareContext(options);
      const actor=this.actor;
      const system=actor.system||{};
      if(!TABS.some(tab=>tab.id===this.activeTab))this.activeTab='overview';
      if(this.activeTab==='psychic'&&(Number(system.psy?.rating)||0)<1)this.activeTab='overview';
      if(this.activeTab==='navigator'&&!navigatorAllowed(actor))this.activeTab='overview';
      const resources=getResources(system);
      if(resources.xp===null && Number.isFinite(Number(system.experience?.total)) && Number.isFinite(Number(system.experience?.used)))
        resources.xp=Number(system.experience.total)-Number(system.experience.used);
      const display=Object.fromEntries(Object.entries(resources).map(([key,value])=>[key,value===null?'—':String(value)]));
      // Раны внутри могут уходить ниже 0: это критический урон. В листе Раны не меньше 0, критический урон — отдельным счётчиком 0/10 (только у персонажей игроков).
      const rawWounds=Number(system.wounds?.value),criticalNow=actor.type!=='npc'&&Number.isFinite(rawWounds)&&rawWounds<0?-rawWounds:0;
      if(Number.isFinite(rawWounds))display.wounds=String(Math.max(0,rawWounds));
      const lastCrit=actor.getFlag?.('koronus','lastCritical');
      const criticalView=actor.type==='npc'?null:{value:criticalNow,max:10,percent:Math.min(100,criticalNow*10),dead:criticalNow>10,last:criticalNow>0&&lastCrit?.text?`${lastCrit.severity}: ${lastCrit.text}`:''};
      const flags=flagValues(actor);
      const stats=getCharacteristics(system).map(stat=>{
        const source=statSources(system,flags,stat.id);
        return source?{...stat,...source,short:STAT_RU_SHORT[stat.id]||stat.short,
          value:source.total,available:true,pips:statPips(source)}:{...stat,short:STAT_RU_SHORT[stat.id]||stat.short};
      });
      const skills=mergeVehicleSkills(enrichSkillGroups(russianSkillAbbreviations(displaySkillRows(system,stats,flags)),flags));
      const knownGroups=visibleKnownGroups(skills);
      const items=groupItems(actor.items?.contents||[]);
      const combat=combatRecord(actor);
      const activeCombat=game.combat||null;
      const initiativeCombatant=activeCombat?.combatants?.find(c=>c.actor?.uuid===actor.uuid);
      const inCombat=Boolean(initiativeCombatant);
      const weaponViews=combat.weapons.map(w=>({...w,stacked:isStackedWeapon(w),stackedLabel:stackedLabel(w),isCombi:isCombi(w),combiUnder:isCombi(w)&&w.combi.role==='under',combiLabel:combiLabel(w),canCombi:!isCombi(w)&&w.kind==='ranged'&&combat.weapons.some(o=>!combineError(w,o)),...actorWeaponProfile(actor,effectiveWeapon(w)),damageType:displayedProfile(w).damageType,isLauncher:w.bookFamily==='launcher',usesAmmunition:w.bookFamily==='launcher'||(w.kind==='ranged'&&!w.grenadeAmmoId&&!w.natural&&specialRoundChoices(w).length>0),ammoView:weaponAmmoView(w,combat),upgradeChips:upgradeChips(w),hasOvercharge:(w.traits||[]).includes('overcharge'),canSuppress:w.kind==='ranged'&&!!w.modes?.auto&&Number(w.shots?.auto)>0,ammoProfileLabel:AMMUNITION.find(a=>a.id===(w.ammoProfile||w.specialRounds))?.name||'',ammoReserve:reserveCount(combat,stockKey(w)),notes:w.ammoProfile?w.notes.replace('Заполните профиль боеприпаса перед атакой.','').trim():w.notes,
        cooldownLabel:w.cooldownKind==='overheat'?'Перегрев':'Зарядка',handOptions:weaponHandOptions(w,attackGearContext(actor)),handLabel:!w.equipped?'':weaponHandOptions(w,attackGearContext(actor)).length===0?'Обе руки':w.oneHandedBasic||handsRequired(w,attackGearContext(actor))===1?(w.heldHand==='leftArm'?'Левая рука':'Правая рука'):'Обе руки',derivedTraits:[...(w.equipped&&w.oneHandedBasic&&!(w.upgrades||[]).includes('blackPistolGrip')?[{name:'Взято в одну руку',detail:'Лёгкое оружие держат одной рукой: −20 к стрельбе из него (учитывается само). Пистолетная рукоять или снаряжение для хвата одной рукой снимают штраф.'}]:[]),...(w.kind==='ranged'&&w.weaponClass==='Пистолет'?[{name:'Пистолет',detail:'Пистолетное оружие: держится одной рукой без условий и штрафов; подходит для стрельбы с двух рук.'}]:[])],kindLabel:(displayedProfile(w).hybrid?'Пусковое · огненный взрыв':w.kind==='melee'?'Ближний бой':'Дальний бой')+(w.oneHandedBasic&&w.equipped?' · одной рукой (−20)':''),isRanged:w.kind==='ranged',
        jam:w.quality==='best'?'нет':jamThreshold(w),weightKnown:w.weight!=null,reloadEffective:conflictSafeReload(w),
        selectedTraits:w.traits.map(id=>WEAPON_TRAITS.find(t=>t.id===id)||{id,name:`Прежнее свойство: ${id}`,detail:'Сохранено без изменений; отсутствует в 25 свойствах базовой книги.'}),
        fireModesLabel:fireModeOptions(w).map(([id,count])=>`${{single:'Одиночный',semi:'Короткая',auto:'Длинная'}[id]}: ${count}`).join(' · ')}));
      const gearViews=group=>combat[group].map(x=>({...x,chosenTraits:x.traits.map(id=>(group==='gear'?GEAR_TRAITS:CYBER_TRAITS).find(t=>t.id===id)).filter(Boolean)}));
      const armorViews=displayArmor(Object.fromEntries(Object.entries(combat.armor).map(([z,a])=>[z,{...a,rating:effectiveArmor(actor,z,a.rating)}])));
      const toughnessBonus=effectiveStat(actor,'t').bonus;
      for(const z of armorViews){const b=armorBreakdown(actor,z.id,combat.armor[z.id].rating);z.sources=(b.sources.filter(e=>e.value).map(e=>`${e.name} ${e.value}`).join(' + ')||'брони нет')+(b.sources.filter(e=>e.value).length>1?` = ${b.value} ОБ`:'')+(b.ordinary.filter(o=>o!==b.selected&&o.value>0).length?` · не складывается: ${b.ordinary.filter(o=>o!==b.selected&&o.value>0).map(o=>`${o.name} ${o.value}`).join(', ')}`:'');{const zt=zoneToughnessBonus(actor,z.id)||0;z.toughnessBonus=zt?`${toughnessBonus}+${zt}`:toughnessBonus;z.totalProtection=toughnessBonus+zt+z.rating;if(zt)z.sources+=` · бионика: +${zt} БВ этой зоне`;}z.visualRating=b.selected.value;}
      const armorLevels=DEFAULT_ARMOR_LEVELS.map((fallback,i)=>{try{const n=game.settings.get('koronus','armorVisualLevel'+i);return typeof n==='number'&&n>0?n:fallback;}catch{return fallback;}});

      const legacyNotes=String(actor.getFlag(MOD,'notes')||'');
      const personalNotes=String(system.bio?.notes || legacyNotes);
      const oldNotesPending=Boolean(legacyNotes && !system.bio?.notes);
      const dynastyModule=game.koronus.factions;
      const hp=resources.wounds, max=resources.woundsMax;
      const lurePath=actor.getFlag(MOD,'originSelections')?.lureOfTheVoid?.path;
      const lureChoice=originChoice(actor,'lureOfTheVoid');
      const origin=originEffects(actor);
      const originDuplicates=origin.duplicates.map(row=>({...row,gifted:row.choice==='gifted',xp:row.choice==='xp',skillOptions:giftedSkillOptions(actor).map(option=>({...option,selected:row.skill===option.value}))}));
      const originLureScarFormula=lureChoice==='Скверна'&&lurePath==='madman'?'2к10':lureChoice==='Отступничество'&&lurePath==='oracle'?'1к5+1':lureChoice==='Фанатизм'&&lurePath==='conviction'&&actor.getFlag(MOD,'originSelections')?.lureOfTheVoid?.convictionLoss==='insanity'?'1к10':lureChoice==='Избрание судьбой'&&lurePath==='greatness'?'1к10+1':'';
      const healthPercent=hp===null || max===null || max<=0?null:Math.max(0,Math.min(100,Math.round(hp*100/max)));
      const sheetTheme=characterSheetTheme(originChoice(actor,'career'));
      const actorImg=displayedCharacterPortrait(actor.img,sheetTheme);
      return {
        ...context,
        systemVersion:game.system?.version||'—',woundCategory:woundCategoryLabel(actor),...companionView(actor),features:talentStatusViews([...Object.values(assigned(actor)),...originEffects(actor).talents].filter(t=>!t.name?.startsWith('Мутант:'))),talentLegend:talentLegend(),actorName:actor.name,
        inCombat,initiativePending:!!initiativeCombatant?.getFlag('koronus','initiativePending'),hasCombatFormation:hasCombatFormation(actor),initiativeSet:initiativeCombatant?.initiative!=null,initiativeValue:initiativeCombatant?.getFlag('koronus','initiativeSource')?.base??initiativeCombatant?.initiative,
        actorImg,actorPortraitIsRoleArt:Boolean(sheetTheme.career)&&actorImg===sheetTheme.placeholder,
        sheetTheme,
        actorType:typeRU[actor.type]||'Герой',
        actorId:actor.id,
        stats,skills,resources,display,items,statOptions:STAT_OPTIONS,knownGroups,
        ownTagline:String(actor.getFlag(MOD,'tagline')||'').slice(0,240),background:sourceName(actor),owPartOn:owPartOn(),owEnabled:owAllowed(actor),owLocked:isOwCareer(String(actor.system?.bio?.originPath?.career?.value||'')),originDie:actor.getFlag(MOD,'originWoundsDie')??'',
        originFateDie:actor.getFlag(MOD,'originFateDie')||'',tauFateFixed:xenosCareer(actor,{draft:true})==='Воин Огня тау',originFateReady:(!!actor.getFlag(MOD,'originFateDie')||xenosCareer(actor,{draft:true})==='Воин Огня тау')&&(xenosCareer(actor,{draft:true})?actor.getFlag(MOD,'originConfirmed')?.career!==originChoice(actor,'career'):actor.getFlag(MOD,'originConfirmed')?.homeWorld!==originChoice(actor,'homeWorld')),originScarDie:actor.getFlag(MOD,'originScarRoll')||'',originTrialScarDie:actor.getFlag(MOD,'originTrialScarRoll')||'',
        mutationFeatures:([...origin.mutations.map(name=>({name,origin:name===origin.mutation,manual:name!==origin.mutation,id:(Array.isArray(actor.getFlag(MOD,'extraMutations'))?actor.getFlag(MOD,'extraMutations'):[]).find(m=>m.name===name)?.id,...mutationInfo(name)}))].concat(navigatorMutations(actor).map(name=>({name,navigator:true,...mutationInfo(name)})))).map(decorateMutation),
        originScarNeeded:['Нищий','Проходимец','Солдат удачи','Баловень судьбы'].includes(originChoice(actor,'birthright')),
        originTrialScarNeeded:originChoice(actor,'trialsAndTravails')==='Путешествие во тьму',
        originLureScarFormula,originLureScarDie:actor.getFlag(MOD,'originLureScarRoll')||'',
        originMutationNeeded:lureChoice==='Скверна'&&lurePath==='mutant',originMutation:actor.getFlag(MOD,'originMutation'),
        originImplantNeeded:(lureChoice==='Преступление'&&lurePath==='convicted')||(lureChoice==='Фанатизм'&&lurePath==='scars'),originImplant:actor.getFlag(MOD,'originImplant'),
        originRelicNeeded:originChoice(actor,'motivation')==='Гордыня'&&actor.getFlag(MOD,'originSelections')?.motivation?.reward==='relic',
        originRelic:relicAt(Number(actor.getFlag(MOD,'originRelicRoll'))),originCost:originRewardCost(actor),
        originDuplicates,originXpBonus:origin.xpBonus,originXpSources:origin.duplicates.filter(row=>row.choice==='xp'),
        xpUsed:Number(system.experience?.used)||0,isWeirdboy:xenosCareer(actor)==='Чудила',altRanks:altRanksOf(actor).map(x=>({rank:x.rank,name:ALT_RANK_BY_ID[x.id].name})),elitePackages:elitesOf(actor).map(x=>({id:x.id,name:ELITE_BY_ID[x.id].name+(x.spec?` (${x.spec})`:'')})),organicMachine:organicContext(actor),xpRank:rankForXp(Number(system.experience?.used)||0),xpRanks:rankGroups(actor),
        originWoundsReady:!!xenosCareer(actor)||originChoice(actor,'homeWorld') in HOME_WOUND_BONUS||owPath(actor)&&!!originChoice(actor,'owHome'),
        carry:carriedWeight(actor),
        skillsOne:withSkillIcons(catalogRows(skills,'basic')), skillsTwo:withSkillIcons(catalogRows(skills,'advanced')),
        skillsExtra:withSkillIcons(catalogRows(skills,'other')),skillsCore:withSkillIcons([...catalogRows(skills,'basic'),...catalogRows(skills,'advanced')]),
        ...(()=>{const own=readOwnSkills(actor.getFlag(MOD,'customSkills')).map(o=>{const v=stats.find(x=>x.id===o.stat);const mod=ownSkillModifier(o,v?.value);return {...o,icon:skillIcon(o.name),statShort:v?.short||o.stat,value:mod==null?'—':(Number(v?.value)||0)+mod,canRoll:mod!=null,stageLabel:ownStageLabel(o),pips:skillPips(o.stage,!o.advanced)};});return {ownCore:own.filter(o=>o.section==='core'),ownExtra:own.filter(o=>o.section==='extra')};})(),
        statSet:stats.filter(s=>s.available),
        combat,weaponViews,equipmentMovement:movement(actor),gearViews:equipmentViews(actor),cyberViews:gearViews('cyber'),
        armorViews,armorInventory:armorInventory(actor),armorFigure:armorFigure(armorViews,armorLevels,this.isEditable,toughnessBonus),...(()=>{const model=figureModel(figureInput(actor,combat,{armorViews,armorLevels,toughnessBonus,healthPercent,hp,max,fatigue:system.fatigue?.value}));this._figureModel=model;const style=figureStyle(DEFAULT_FIGURE_STYLE),fig=statusFigureWithMarks(actor,combat,style.render(model),{overlay:style.marks});return {statusFigure:fig.figure,effectLegend:figureChips(model)+fig.legend,figureStyleName:style.name};})(),toughnessBonus,equipmentPanel:equipmentPanel(actor,this.equipmentCategory,this.isEditable),cyberPanel:cyberPanel(actor,this.isEditable),combatField:combat.field,
        combatSections:COMBAT_SECTIONS.map(s=>({...s,active:this.combatSection===s.id})),
        isWeaponSection:this.combatSection==='weapons',isGearSection:this.combatSection==='gear',
        isArmorSection:this.combatSection==='armor',isFieldSection:this.combatSection==='field',isCyberSection:this.combatSection==='cyber',isAbilitySection:this.combatSection==='abilities',abilityViews:this.combatSection==='abilities'?(()=>{try{return combatAbilities(this.actor).map(a=>({key:a.key,label:a.label,title:a.title||a.label,disabled:!!a.disabled}));}catch(e){console.error(e);return [];}})():[],
        canEdit:this.isEditable,
        npcRitualSpecies:actor.type==='npc'&&game.user.isGM,
        xenosLabel:actor.getFlag(MOD,'xenos')===true?'Да':'Нет / неизвестно',
        ritualHumanLabel:actor.getFlag(MOD,'ritualHuman')===true?'Человек':actor.getFlag(MOD,'ritualHuman')===false?'Не человек':'Не определено',
        personalNotes,oldNotesPending,editableResources:editableResources(system,game.user.isGM),
        dieHard:hasTalent(actor,'Крепкий орешек'),
        bleeding:!!actor.getFlag(MOD,'bleeding'),bleedingDead:!!actor.getFlag(MOD,'bleedingDead'),
        corruptionArmor:hasTalent(actor,'Броня презрения'),
        seenItAll:hasTalent(actor,'Всё видавший'),
        insanityPending:insanityPendingCount(actor),corruptionPending:corruptionState(actor).pending.length,
        frenzyActive:(actor.getFlag(MOD,'featureState')?.sessions||[]).some(s=>s.featureId==='frenzy'&&Number(s.start)<=Number(game.time?.worldTime||0)&&Number(s.end)>Number(game.time?.worldTime||0)),
        intoxication:Number(actor.getFlag(MOD,'intoxication'))||0,
        dependence:Number(actor.getFlag(MOD,'dependence'))||0,
        hiddenCavity:hasTalent(actor,'Скрытая полость'),hiddenCavityItem:actor.getFlag(MOD,'hiddenCavityItem')||'',
        healthPercent,criticalView,
        healthPercentLabel:healthPercent===null?'—':`${healthPercent}%`,
        tabs:TABS.map(t=>({...t,selected:this.activeTab===t.id,
          locked:t.id==='psychic'&&(Number(system.psy?.rating)||0)<1||t.id==='navigator'&&!navigatorAllowed(actor),
          reason:t.id==='psychic'&&(Number(system.psy?.rating)||0)<1?'Псайкана недоступна: у персонажа нет даже 1 пси-рейтинга.':t.id==='navigator'&&!navigatorAllowed(actor)?'Нужен род занятий «Навигатор» или талант «Сила навигатора».':null})),
        isOverview:this.activeTab==='overview',isSkills:this.activeTab==='skills',
        isCombat:this.activeTab==='combat',isTalents:this.activeTab==='talents',
        psychic:(()=>{const view=psychicView(this.actor);return {...view,items:view.items.filter(i=>!i.navigator).map(i=>({...i,icon:powerIcon({name:i.name})}))};})(),psychicLocked:(Number(system.psy?.rating)||0)<1,
        navigatorPowers:navigatorView(actor).map(p=>({...p,icon:navigatorIcon(p),pips:[1,2,3].map(n=>({on:n<=p.rank}))})),navigatorMutations:actor.getFlag(MOD,'navigatorMutations')||[],
        isGM:game.user.isGM,gmMode:gmMode(),isPsychic:this.activeTab==='psychic',isNavigator:this.activeTab==='navigator',isJournal:this.activeTab==='journal',
        showDynasty:Boolean(dynastyModule?.active&&dynastyModule.api?.open),
        hasSkills:skills.length>0,
        hasTalents:items.talents.length>0,
        hasCombat:items.combat.length>0,
        hasPsychic:items.psychic.length>0
      };
    }
    static switchTab(event,button) {
      if(!TABS.some(tab=>tab.id===button.dataset.tab))return;
      if(button.dataset.tab==='psychic'&&(Number(this.actor.system.psy?.rating)||0)<1)return;
      if(button.dataset.tab==='navigator'&&!navigatorAllowed(this.actor))return;
      this.activeTab=button.dataset.tab||'overview';
      return this.render({force:true});
    }
    static async rollStat(event,button) {
      try{canAct(this.actor);if(this.actor.getFlag('koronus','weaponAim'))await this.actor.setFlag('koronus','weaponAim',null);}catch(e){return ui.notifications.warn(e.message);}
      if(!this.actor.testUserPermission(game.user,'OBSERVER'))return;
      const flags=flagValues(this.actor);
      const data=getCharacteristics(this.actor.system||{}).map(s=>{
        const source=statSources(this.actor.system,flags,s.id);
        return {...s,value:source?.total??s.value,available:source?true:s.available};
      });
      const stat=data.find(s=>s.id===button.dataset.stat);
      if(!stat?.available)return ui.notifications.warn('Число характеристики не найдено в системе Rogue Trader.');
      const query=await askSheetCheckContext(this.actor,{stat:stat.id});if(!query)return;
      return request(this.actor,null,'feature:check',{query:{...query,sheetContext:true},label:stat.name});
    }
    static async editAllCharacteristics(){
      if(!this.isEditable)return ui.notifications.warn('Нет прав на редактирование.');
      const flags=flagValues(this.actor);
      const sources=STAT_OPTIONS.map(s=>({...s,source:statSources(this.actor.system,flags,s.id)})).filter(s=>s.source);
      if(!sources.length)return ui.notifications.warn('Данные характеристик не найдены.');
      const lines=sources.map(({id,name,source:s})=>`<tr><th>${cleanText(name)}</th>
        <td><input type="number" name="base_${id}" value="${s.base}" min="0" max="1000"></td>
        <td><input type="number" name="origin_${id}" value="${s.origin}" min="-500" max="500"></td>
        <td><input type="number" name="other_${id}" value="${s.other}" min="-500" max="500"></td>
        <td><b>+${s.advance}</b></td><td><b>${s.total}</b></td><td>${s.bonus}</td>
        <td class="gwcs-unnat" title="${cleanText((flags.featureStats?.[id]?.bonusMultiplierSources||[]).join('; ')||'Обычные условия')}"><b>×${flags.featureStats?.[id]?.bonusMultiplier??1}</b> <span>+</span><input type="number" name="unnat_${id}" value="${Math.max(0,Number(this.actor.getFlag(MOD,'unnaturalExtra')?.[id])||0)}" min="0" max="5" title="Сверххарактеристика: +1 добавляет ещё ×1 к бонусу"></td></tr>`).join('');
      const result=await foundry.applications.api.DialogV2.input({
        window:{title:'Все формулы характеристик',resizable:true},
        position:{width:1060,height:695},
        classes:['gwcs-formula-window'],
        content:`<div class="gwcs-formula-dialog gwcs-all-stats"><p>Итог = база + происхождение + другие источники + прокачка. Каждый отмеченный кружочек добавляет +5. Множитель — сверххарактеристика: ×1 обычно, ×2 и выше от имплантов и особенностей; в поле «+» можно добавить ещё (например, +1 → ×3).</p>
          <div class="gwcs-formula-scroll"><table><thead><tr><th>Характеристика</th><th>База</th><th>Происхождение</th><th>Другие</th><th>Прокачка</th><th>Итог</th><th>Бонус</th><th title="Сверххарактеристика: множитель бонуса. Поле «+» — ручная прибавка">Множитель</th></tr></thead><tbody>${lines}</tbody></table></div>
          <p>Изменение значений сохраняет родные поля Rogue Trader. Кружочки прокачки редактируются на самой карточке персонажа.</p></div>`,
        ok:{label:'Сохранить все'}
      });
      if(!result)return;
      try{
        const update={};
        for(const item of sources)Object.assign(update,editStat(this.actor.system,flags,item.id,
          dialogValue(result,`base_${item.id}`),dialogValue(result,`origin_${item.id}`),dialogValue(result,`other_${item.id}`)));
        update[`flags.${MOD}.unnaturalExtra`]=Object.fromEntries(sources.map(item=>[item.id,Math.max(0,Math.min(5,Math.floor(Number(dialogValue(result,`unnat_${item.id}`))||0)))]));
        await this.actor.update(update);
      }catch(error){console.error(`${MOD} | all stat formulas`,error);ui.notifications.error(error.message||'Не удалось сохранить формулы.');}
    }
    static async editCharacteristic(event,button){
      if(!this.isEditable)return ui.notifications.warn('Нет прав на редактирование.');
      const id=button.dataset.stat,source=statSources(this.actor.system,flagValues(this.actor),id);
      if(!source)return ui.notifications.warn('Характеристика не найдена.');
      const result=await foundry.applications.api.DialogV2.input({
        window:{title:`Формула: ${STAT_OPTIONS.find(s=>s.id===id)?.name||id}`},
        content:`<div class="gwcs-formula-dialog"><p>Итог: <strong>${source.formula}</strong></p>
          <p>Формула: база + происхождение + другие источники + прокачка (+5 за кружок).</p>
          <label>База <input name="base" type="number" value="${source.base}" min="0" max="1000"></label>
          <label>Происхождение <input name="origin" type="number" value="${source.origin}" min="-500" max="500"></label>
          <label>Другие источники <input name="other" type="number" value="${source.other}" min="-500" max="500"></label>
          <p>Прокачка: ${source.advance} (${source.steps===null?'нестандартное значение в оригинальной системе':`${source.steps}/4 уровня`}). Её меняют кружочками на листе.</p>
          <p>Значения записываются непосредственно в поля характеристик Rogue Trader.</p></div>`,
        ok:{label:'Сохранить формулу'}
      });
      if(!result)return;
      try{await this.actor.update(editStat(this.actor.system,flagValues(this.actor),id,
        dialogValue(result,'base'),dialogValue(result,'origin'),dialogValue(result,'other')));}
      catch(error){console.error(`${MOD} | stat edit`,error);ui.notifications.error(error.message||'Не удалось изменить формулу.');}
    }
    static async setStatLevel(event,button){
      if(!this.isEditable)return ui.notifications.warn('Нет прав на редактирование.');
      const id=button.dataset.stat,source=statSources(this.actor.system,flagValues(this.actor),id);
      if(!source)return;
      const requested=Number(button.dataset.level),level=source.steps===requested?requested-1:requested;
      try{await this.actor.update(editAdvance(this.actor.system,flagValues(this.actor),id,level));}
      catch(error){ui.notifications.error(error.message||'Не удалось обновить прокачку.');}
    }
    static async rollSkill(event,button) {
      try{canAct(this.actor);if(this.actor.getFlag('koronus','weaponAim'))await this.actor.setFlag('koronus','weaponAim',null);}catch(e){return ui.notifications.warn(e.message);}
      if(!actorHasRead(this.actor))return;
      const key=button.dataset.skill,skill=this.actor.system?.skills?.[key];
      if(!safeSkillKey(key)||!skill)return;
      const flags=flagValues(this.actor);
      const stats=getCharacteristics(this.actor.system).map(stat=>{
        const source=statSources(this.actor.system,flags,stat.id);
        return source?{...stat,value:source.total}:stat;
      });
      const row=enrichSkillGroups(displaySkillRows(this.actor.system,stats,flags),flags).find(s=>s.key===key);
      if(!row)return;
      const subkey=button.dataset.speciality;
      let trial=skill,displayName=row.name,advancedBase=Boolean(flags.skillBasicAccess[key]),basic=row.basic;
      if(subkey){
        const chosen=row.specialities.find(s=>s.key===subkey);
        if(!chosen)return;
        const stage=chosen.stage;
        if(stage===0)return ui.notifications.warn('Эта специализация ещё не доступна персонажу.');
        trial={...skill,advance:stage>=2?stage-1:0};
        advancedBase=stage===1;
        basic=false;
        displayName+=` — ${chosen.label}`;
      }
      try{
        const query=await askSheetCheckContext(this.actor,{skill:key,stat:row.charId,speciality:subkey});if(!query)return;
        return request(this.actor,null,'feature:check',{query:{...query,sheetContext:true},label:displayName});
      }catch(error){console.error(`${MOD} | roll skill`,error);ui.notifications.error(error.message||'Не удалось бросить умение.');}
    }
    static async setSkillLevel(event,button){
      if(!this.isEditable)return ui.notifications.warn('Нет прав на редактирование.');
      const key=button.dataset.skill,skill=this.actor.system?.skills?.[key];if(!skill)return;
      const basic=CATALOG_BY_KEY[key]?.group==='basic';
      const flags=flagValues(this.actor);
      const requested=Number(button.dataset.level);
      const current=basic?skillTier(skill.advance):advancedStage(skill.advance,flags.skillBasicAccess[key]);
      const stage=requested===current?requested-1:requested;
      try{
        const granted=originEffects(this.actor).skills.filter(s=>s===key).length;
        if(granted&&stage<granted)return ui.notifications.warn('Этот уровень умения даёт происхождение; сначала смените источник.');
        const updates=editSkill(this.actor.system,key,{kind:'tier',level:basic?stage-granted:Math.max(0,stage-1-granted)});
        if(!basic)updates[`flags.${MOD}.skillBasicAccess.${key}`]=stage===1;
        await this.actor.update(updates);
      }catch(error){ui.notifications.error(error.message||'Не удалось изменить обучение.');}
    }
    static async setSpecialityLevel(event,button){
      if(!this.isEditable)return ui.notifications.warn('Нет прав на редактирование.');
      const key=button.dataset.skill,subkey=button.dataset.speciality;
      const skill=this.actor.system?.skills?.[key],sub=skill?.specialities?.[subkey];
      if(!sub)return;
      const flags=flagValues(this.actor);
      const old=sub.taken?Math.max(2,skillTier(sub.advance)+1):flags.specialityBasicAccess?.[key]?.[subkey]?1:0;
      const requested=Number(button.dataset.level),stage=requested===old?requested-1:requested;
      try{
        const granted=originEffects(this.actor).specialities.filter(([k,s])=>k===key&&s===subkey).length;
        if(granted&&stage<granted+1)return ui.notifications.warn('Эту специализацию даёт происхождение; сначала смените источник.');
        const updates=editSpeciality(this.actor.system,key,subkey,Math.max(0,stage-1-granted));
        updates[`flags.${MOD}.specialityBasicAccess.${key}.${subkey}`]=stage===1;
        await this.actor.update(updates);
      }catch(error){ui.notifications.error(error.message||'Не удалось изменить специализацию.');}
    }
    static async setCustomLevel(event,button){
      if(!this.isEditable)return ui.notifications.warn('Нет прав на редактирование.');
      const flags=flagValues(this.actor),group=button.dataset.skill,id=button.dataset.speciality;
      const current=readCustomGroups(flags.customGroups)[group]?.find(s=>s.id===id)?.stage;
      if(current===undefined)return;
      const requested=Number(button.dataset.level),stage=requested===current?requested-1:requested;
      try{await this.actor.update({[`flags.${MOD}.customGroups`]:setCustomGroupStage(flags.customGroups,group,id,stage)});}
      catch(error){ui.notifications.error(error.message||'Не удалось изменить пользовательское умение.');}
    }
    static async addOwnSkill(event,button){
      if(!this.isEditable)return ui.notifications.warn('Нет прав на редактирование.');
      const section=button.dataset.section==='extra'?'extra':'core';
      const opts=Object.entries(OWN_STATS).map(([id,n])=>`<option value="${id}">${n}</option>`).join('');
      const result=await foundry.applications.api.DialogV2.input({
        window:{title:'Своё умение'},
        content:`<div class="gwcs-formula-dialog"><label>Название <input name="name" maxlength="60" placeholder="Например: Учёное знание (Сады Коронуса)"></label><label>Характеристика <select name="stat">${opts}</select></label><label><input type="checkbox" name="advanced"> Продвинутое (без обучения бросать нельзя)</label><p>Умение появится в этом разделе. Ступени — как у обычных умений.</p></div>`,
        ok:{label:'Добавить'}
      });
      if(!result)return;
      try{
        const id='own_'+foundry.utils.randomID(12).toLowerCase();
        await this.actor.update({[`flags.${MOD}.customSkills`]:addOwnSkill(this.actor.getFlag(MOD,'customSkills'),{name:dialogValue(result,'name'),stat:dialogValue(result,'stat'),advanced:!!dialogValue(result,'advanced'),section},id)});
      }catch(error){ui.notifications.error(error.message||'Не удалось добавить умение.');}
    }
    static async ownSkillPip(event,button){
      if(!this.isEditable)return ui.notifications.warn('Нет прав на редактирование.');
      try{await this.actor.update({[`flags.${MOD}.customSkills`]:setOwnStage(this.actor.getFlag(MOD,'customSkills'),button.dataset.own,Number(button.dataset.level))});}
      catch(error){ui.notifications.error(error.message);}
    }
    static async ownSkillRemove(event,button){
      if(!this.isEditable)return ui.notifications.warn('Нет прав на редактирование.');
      const ok=await foundry.applications.api.DialogV2.confirm({window:{title:'Удалить умение?'},content:'<p>Удалить своё умение? Штатные умения не затрагиваются.</p>'});
      if(!ok)return;
      await this.actor.update({[`flags.${MOD}.customSkills`]:removeOwnSkill(this.actor.getFlag(MOD,'customSkills'),button.dataset.own)});
    }
    static async ownSkillRoll(event,button){
      try{canAct(this.actor);}catch(e){return ui.notifications.warn(e.message);}
      if(!actorHasRead(this.actor))return;
      const own=readOwnSkills(this.actor.getFlag(MOD,'customSkills')).find(o=>o.id===button.dataset.own);if(!own)return;
      if(own.advanced&&own.stage===0)return ui.notifications.warn('Продвинутое умение не изучено — проверку бросить нельзя.');
      const query=await askSheetCheckContext(this.actor,{stat:own.stat});if(!query)return;
      return request(this.actor,null,'feature:check',{query:{...query,sheetContext:true},label:own.name,ownSkill:own.id});
    }
    static async addCustomSpeciality(event,button){
      if(!this.isEditable)return ui.notifications.warn('Нет прав на редактирование.');
      const group=button.dataset.skill;
      if(!CUSTOM_GROUPS.includes(group))return;
      const result=await foundry.applications.api.DialogV2.input({
        window:{title:group==='speakLanguage'?'Добавить язык':'Добавить вид транспорта'},
        content:`<div class="gwcs-formula-dialog"><label>Название <input name="name" maxlength="70" placeholder="${group==='speakLanguage'?'Название языка':'Вид транспорта'}"></label><p>Новая запись сохраняется в данных персонажа Gothic Sheet, не заменяя родные специализации Rogue Trader.</p></div>`,
        ok:{label:'Добавить'}
      });
      if(!result)return;
      try{
        const uuid='custom_'+foundry.utils.randomID(16).toLowerCase();
        await this.actor.update({[`flags.${MOD}.customGroups`]:addCustomGroupEntry(flagValues(this.actor).customGroups,group,dialogValue(result,'name'),uuid)});
      }catch(error){ui.notifications.error(error.message||'Не удалось добавить запись.');}
    }
    static async removeCustomSpeciality(event,button){
      if(!this.isEditable)return ui.notifications.warn('Нет прав на редактирование.');
      const group=button.dataset.skill,id=button.dataset.speciality;
      if(!CUSTOM_GROUPS.includes(group))return;
      const ok=await foundry.applications.api.DialogV2.confirm({window:{title:'Удалить запись?'},
        content:'<p>Удалить пользовательский язык или вид транспорта? Это действие не затронет штатные умения Rogue Trader.</p>'});
      if(!ok)return;
      try{await this.actor.update({[`flags.${MOD}.customGroups`]:removeCustomGroupEntry(flagValues(this.actor).customGroups,group,id)});}
      catch(error){ui.notifications.error(error.message||'Не удалось удалить запись.');}
    }
    static async showKnownSpeciality(event,button){
      if(!actorHasRead(this.actor))return;
      const group=button.dataset.skill,id=button.dataset.speciality;
      const flags=flagValues(this.actor),rows=enrichSkillGroups(displaySkillRows(this.actor.system,[],flags),flags);
      const speciality=rows.find(r=>r.key===group)?.specialities.find(s=>s.key===id);
      if(!speciality||speciality.stage===0)return ui.notifications.warn('Эта специализация не изучена.');
      const levelNames=['Не изучен','Базовый','Изучен','+10','+20'];
      await ChatMessage.create({speaker:ChatMessage.getSpeaker({actor:this.actor}),flags:{koronus:{checkContext:{skill:group,speciality:id}}},
        content:`<div class="gwcs-chat"><strong>${cleanText(this.actor.name)}</strong><p>Владеет: <b>${cleanText(speciality.label)}</b></p><small>Уровень: ${levelNames[speciality.stage]||'—'}</small></div>`});
    }
    static async editSkillDialog(event,button){
      if(!this.isEditable)return ui.notifications.warn('Нет прав на редактирование.');
      const key=button.dataset.skill,skill=this.actor.system?.skills?.[key];if(!safeSkillKey(key)||!skill)return;
      const flags=flagValues(this.actor);
      const selected=skill.selectedCharacteristic||skill.characteristic||skill.characteristics?.[0];
      const options=STAT_OPTIONS.map(s=>`<option value="${s.short}" ${s.short===selected?'selected':''}>${s.name}</option>`).join('');
      const currentFormula=flags.skillFormulas?.[key]||DEFAULT_SKILL_FORMULA;
      const other=Number(flags.skillOther?.[key])||0;
      const result=await foundry.applications.api.DialogV2.input({window:{title:`Формула умения: ${cleanText(skill.label||key)}`},
        content:`<div class="gwcs-formula-dialog">
          <label>Характеристика<select name="char">${options}</select></label>
          <label>Модификатор умения (оригинальная система)<input name="modifier" type="number" value="${Number(skill.modifier)||0}" min="-500" max="500"></label>
          <label>Другие источники (для проверок в новом листе)<input name="other" type="number" value="${other}" min="-500" max="500"></label>
          <label>Формула проверки<input name="formula" type="text" maxlength="170" value="${cleanText(currentFormula)}"></label>
          <small>Переменные: @char, @train, @mod, @other, @situation; допустимы +, −, *, / и скобки. По умолчанию базовые необученные навыки используют половину характеристики.</small>
          <p>Характеристика и модификатор сохраняются в Rogue Trader. Своя формула — только для проверок Gothic Sheet.</p></div>`,
        ok:{label:'Сохранить умение'}});
      if(!result)return;
      try{
        const modifier=integer(dialogValue(result,'modifier'),-500,500);
        const extras=integer(dialogValue(result,'other'),-500,500);
        const formula=String(dialogValue(result,'formula')||DEFAULT_SKILL_FORMULA);
        evaluateSkillFormula(formula,{char:30,train:10,mod:modifier,other:extras,situation:0});
        await this.actor.update({
          ...editSkill(this.actor.system,key,{kind:'characteristic',value:dialogValue(result,'char')}),
          ...editSkill(this.actor.system,key,{kind:'modifier',value:modifier}),
          [`flags.${MOD}.skillFormulas.${key}`]:formula,
          [`flags.${MOD}.skillOther.${key}`]:extras
        });
      }catch(error){console.error(`${MOD} | skill formula`,error);ui.notifications.error(error.message||'Не удалось сохранить умение.');}
    }
    /** Те же способности, что в боевом окне токена: таланты, приёмы, психосилы, мутации, импланты. */
    static async useAbility(event,button){
      if(!this.isEditable)return;
      const ability=combatAbilities(this.actor).find(a=>a.key===button.dataset.key);
      if(!ability)return ui.notifications.warn('Способность больше недоступна.');
      const weapons=readCombat(this.actor.getFlag(MOD,'combatData')).weapons.filter(w=>w.carried&&w.equipped&&!w.destroyed);
      button.disabled=true;
      try{await runAbility(this.actor,ability,weapons[0]);}catch(e){ui.notifications.warn(e.message);}finally{button.disabled=false;}
    }
    static switchCombatSection(event,button){
      this.combatSection=COMBAT_SECTIONS.some(s=>s.id===button.dataset.section)?button.dataset.section:'weapons';
      return this.render({force:true});
    }
    static async weaponCatalog(){
      if(!this.isEditable)return;
      return openWeaponCatalog(this.actor,()=>GalacticCharacterSheet.weaponEdit.call(this,null,{dataset:{kind:'ranged'}}));
    }
    static async weaponEdit(event,button){
      if(!this.isEditable)return ui.notifications.warn('Нет прав на редактирование оружия.');
      const data=combatRecord(this.actor),id=button.dataset.id;
      const weapon=id?data.weapons.find(w=>w.id===id):newWeapon(foundry.utils.randomID(),button.dataset.kind||'ranged');
      if(!weapon)return ui.notifications.warn('Оружие не найдено.');
      const w=cleanWeapon(weapon),choice=(options,value)=>options.map(x=>`<option value="${cleanText(x)}" ${x===value?'selected':''}>${cleanText(x)}</option>`).join('');
      const families=[['','Не назначена'],['laser','Лазерное'],['stub','Стаб'],['bolt','Болтерное'],['melta','Мельта'],['plasma','Плазменное'],['flame','Зажигательное'],['primitive','Примитивное'],['launcher','Пусковое'],['chain','Цепное'],['power','Силовое'],['shocking','Шоковое'],['exotic','Экзотическое'],['ork','Орочье']];
      const result=await foundry.applications.api.DialogV2.input({
        window:{title:`${id?'Изменить':'Создать'} оружие`,resizable:true},position:{width:840,height:730},
        classes:['gwcs-combat-window'],
        content:`<div class="gwcs-weapon-dialog gwcs-combat-form">
          <p>Тип можно поменять в любой момент. Название, урон, оснащение и свойства сохранятся. Особые свойства и улучшения выбираются кнопками на карточке после сохранения.</p>
          <div class="gwcs-form-row"><label>Название<input name="name" maxlength="120" value="${cleanText(w.name)}" required></label>
            <label>Тип оружия<select name="kind"><option value="ranged" ${w.kind==='ranged'?'selected':''}>Дальнобойное</option><option value="melee" ${w.kind==='melee'?'selected':''}>Ближнего боя</option></select></label></div>
          <label>Вес, кг<input type="number" name="weight" min="0" step="0.1" value="${w.weight??''}" placeholder="Укажите вес из книги"></label>
          <label class="checkbox"><input type="checkbox" name="orkMade" ${w.orkMade||w.bookFamily==='ork'?'checked':''}> Орочье оружие — можно ставить орочий обвес</label>
          <details><summary>Тип для совместимости улучшений</summary><label>Семья оружия<select name="bookFamily">${families.map(([value,label])=>`<option value="${value}" ${w.bookFamily===value?'selected':''}>${label}</option>`).join('')}</select></label></details>
          <div class="gwcs-form-row"><label>Формула урона<input name="damage" value="${cleanText(w.damage)}" placeholder="1d10+5 или 1d10+5+СИЛ"></label>
            <label>Тип урона<select name="damageType">${choice(DAMAGE_TYPES,w.damageType)}</select></label>
            <label>Пробивание<input type="number" name="penetration" value="${w.penetration}" min="0" max="999"></label></div>
          <div class="gwcs-form-row gwcs-ranged-fields"><label>Дальность (метры)<input type="number" name="range" value="${w.range}" min="1"></label>
            <label>Класс оружия<select name="rangedClass">${choice(['Пистолет','Лёгкое','Основное','Тяжёлое','Метательное','Экзотическое'],w.weaponClass)}</select></label></div>
          <div class="gwcs-form-row gwcs-ranged-fields"><label><input type="checkbox" name="allowSingle" ${w.modes.single?'checked':''}> Доступен одиночный выстрел</label><label><input type="checkbox" name="allowSemi" ${w.modes.semi?'checked':''}> Доступна короткая очередь</label><label><input type="checkbox" name="allowAuto" ${w.modes.auto?'checked':''}> Доступна длинная очередь</label><label>Выстрелов в короткой очереди<input type="number" name="semi" min="1" max="100" value="${w.modes.semi?w.shots.semi:''}" placeholder="Режим недоступен"></label>
            <label>Выстрелов в длинной очереди<input type="number" name="auto" min="1" max="100" value="${w.modes.auto?w.shots.auto:''}" placeholder="Режим недоступен"></label>
            <label>Патронов сейчас (исправляет ведущий)<input type="number" name="ammo" min="0" value="${w.ammo}" ${game.user.isGM?'':'disabled'}></label>
            <label>Вместимость<input type="number" name="ammoMax" min="0" value="${w.ammoMax}"></label>
            <label>Перезарядка (ЧД: 1 = частичное, 2 = полное)<input type="number" name="reload" min="0" value="${w.reload}"></label></div>
          <div class="gwcs-form-row gwcs-melee-fields"><label>Тип холодного оружия<select name="meleeClass">${choice(['Холодное','Безоружное','Двуручное','Экзотическое'],w.weaponClass)}</select></label></div>
          <div class="gwcs-form-row"><label>Качество<select name="quality">${Object.entries({poor:'Низкое',common:'Обычное',good:'Хорошее',best:'Высшее'}).map(([v,l])=>`<option value="${v}" ${w.quality===v?'selected':''}>${l}</option>`).join('')}</select></label>
          <label>Обучение<select name="trained"><option value="yes" ${w.trained?'selected':''}>Талант есть</option><option value="no" ${!w.trained?'selected':''}>Нет таланта</option></select></label>
          <label>Рука с пистолетом<select name="heldHand"><option value="rightArm" ${w.heldHand!=='leftArm'?'selected':''}>Правая</option><option value="leftArm" ${w.heldHand==='leftArm'?'selected':''}>Левая</option></select></label><label>Требуемый талант (точное название, проверяется автоматически)<input name="trainingTalent" value="${cleanText(w.trainingTalent||'')}"></label></div>
          <label><input type="checkbox" name="braced" ${w.braced?'checked':''}> Тяжёлое оружие установлено на опору</label>
          <label><input type="checkbox" name="natural" ${w.natural?'checked':''}> Природное оружие (не разрушается полем)</label>
          <label><input type="checkbox" name="blade" ${w.blade?'checked':''}> Клинковое оружие (для «Мастера клинка»; мечи, топоры, кинжалы)</label>
          <label><input type="checkbox" name="warp" ${w.warp?'checked':''}> Оружие Варпа (не разрушается полем)</label>
          ${game.user.isGM?`<fieldset><legend>Коррекция состояния ведущим</legend><label><input type="checkbox" name="destroyed" ${w.destroyed?'checked':''}> Оружие уничтожено</label><label>Раундов зарядки / остывания<input name="cooldown" type="number" min="0" max="2" value="${w.cooldown}"></label></fieldset>`:''}
          <label>Описание, примечания<textarea name="notes" rows="3" maxlength="2000">${cleanText(w.notes)}</textarea></label>
          <p>«Основное» — лёгкое оружие (Basic) книги. Старое «Лёгкое» в листе 0.2.0 обозначало пистолет. Новый профиль пистолета выбирайте явно. Дальность теперь в метрах.</p><p>Заклинивание: 96+ для одиночного режима, 94+ для очередей, 91+ при свойствах «Перегрев» или «Ненадёжное».</p>
        </div>`,ok:{label:'Сохранить оружие'},
        render:(_event,dialog)=>{
          for(const [check,field,initial] of [['allowSemi','semi',5],['allowAuto','auto',10]]){
            const checkbox=dialog.element.querySelector(`[name="${check}"]`),input=dialog.element.querySelector(`[name="${field}"]`);
            const sync=()=>{input.disabled=!checkbox.checked;if(checkbox.checked&&!input.value)input.value=initial;};
            checkbox?.addEventListener('change',sync);if(checkbox&&input)sync();
          }
        }
      });
      if(!result)return;
      try{
        const get=k=>dialogValue(result,k);
        const kind=get('kind')==='melee'?'melee':'ranged';
        // Accept the custom STRENGTH token in formulas; do not call Roll for validation.
        compileDamageFormula(get('damage'),0);
        const modes={single:!!get('allowSingle'),semi:!!get('allowSemi'),auto:!!get('allowAuto')};
        const selectedMode=modes[w.mode]?w.mode:Object.keys(modes).find(key=>modes[key])||'single';
        const next=cleanWeapon({...w,name:get('name'),kind,weight:get('weight'),bookFamily:get('bookFamily')??w.bookFamily,orkMade:[true,'on','true'].includes(get('orkMade')),damage:get('damage'),damageType:get('damageType'),penetration:get('penetration'),
          range:get('range'),weaponClass:kind==='melee'?get('meleeClass'):get('rangedClass'),
          mode:selectedMode,modes,shots:{single:1,semi:get('semi'),auto:get('auto')},
          ammo:game.user.isGM?get('ammo'):w.ammo,ammoMax:get('ammoMax'),reload:get('reload'),quality:get('quality'),destroyed:game.user.isGM?!!get('destroyed'):w.destroyed,cooldown:game.user.isGM?get('cooldown'):w.cooldown,trained:get('trained')==='yes',heldHand:get('heldHand')==='leftArm'?'leftArm':'rightArm',trainingTalent:String(get('trainingTalent')||'').trim(),braced:!!get('braced'),natural:!!get('natural'),blade:!!get('blade'),warp:!!get('warp'),notes:get('notes'),needsDamageType:false,needsAmmoProfile:w.needsAmmoProfile&&String(get('damage')).trim()==='0'});
        if(kind==='ranged'&&!Object.values(next.modes).some(Boolean))throw Error('Выберите хотя бы один доступный режим стрельбы.');
        const candidate=upsertById(data.weapons,next);
        if(handsUsed(candidate,attackGearContext(this.actor))>2){ui.notifications.warn('Изменённый тип оружия занимает больше двух рук. Сначала убери другое оружие из рук.');return;}
        data.weapons=candidate;await saveCombatRecord(this.actor,data);
      }catch(error){ui.notifications.error(error.message||'Не удалось сохранить оружие.');}
    }
    static async editTagline(){
      if(!this.isEditable)return;
      const cur=String(this.actor.getFlag(MOD,'tagline')||'');
      const result=await foundry.applications.api.DialogV2.input({window:{title:'Цитата под портретом'},position:{width:460},
        content:`<div class="gwcs-formula-dialog"><label>Цитата персонажа<textarea name="tagline" maxlength="240" rows="4" placeholder="Например: «Император защищает, но и болтер не помешает»">${cleanText(cur)}</textarea></label><p>До 240 символов, переносится по строкам. Пустое поле вернёт цитату по умолчанию.</p></div>`,
        ok:{label:'Сохранить'}});
      if(!result)return;
      const text=String(dialogValue(result,'tagline')??'').replace(/[\u0000-\u001f]/g,' ').replace(/\s+/g,' ').trim().replace(/^[«"]+|[»"]+$/g,'').slice(0,240);
      await this.actor.setFlag(MOD,'tagline',text);
    }
    static async weaponHand(event,button){
      if(!this.isEditable)return;
      const data=combatRecord(this.actor),w=data.weapons.find(x=>x.id===button.dataset.id);if(!w)return;
      const ctx=attackGearContext(this.actor),opts=weaponHandOptions(w,ctx);if(!opts.length)return;
      const cur=weaponHandOptions(w,ctx).includes('both')&&!w.oneHandedBasic?'both':w.heldHand==='leftArm'?'leftArm':'rightArm';
      const next=opts[(opts.indexOf(cur)+1)%opts.length];
      try{data.weapons=setWeaponHand(data.weapons,w.id,next,ctx);await saveCombatRecord(this.actor,data);}
      catch(error){ui.notifications.warn(error.message);}
    }
    static async weaponTrained(event,button){
      if(!this.isEditable)return;
      const data=combatRecord(this.actor),w=data.weapons.find(x=>x.id===button.dataset.id);if(!w)return;
      w.trained=!w.trained;data.weapons=upsertById(data.weapons,w);await saveCombatRecord(this.actor,data);
    }
    static async weaponEquip(event,button){
      if(!this.isEditable)return;
      const data=combatRecord(this.actor),w=data.weapons.find(x=>x.id===button.dataset.id);
      if(!w)return;
      try{data.weapons=changeWeaponHands(data.weapons,w.id,attackGearContext(this.actor));await saveCombatRecord(this.actor,data);if(data.weapons.some(item=>item.equipped))await removeCondition(this.actor,'disarmed');}
      catch(error){ui.notifications.warn(error.message);}
    }
    /** Перегрузка (X): по выбору стрелка +X к урону, оружие становится Перегревающимся. */
    static async weaponOvercharge(event,button){
      if(!this.isEditable)return;
      const data=combatRecord(this.actor),w=data.weapons.find(x=>x.id===button.dataset.id);if(!w)return;
      w.overchargeOn=!w.overchargeOn;await saveCombatRecord(this.actor,data);
      ui.notifications.info(`${w.name}: перегрузка ${w.overchargeOn?'включена (+урон, Перегревающееся)':'выключена'}.`);
    }
    static async weaponCarry(event,button){
      if(!this.isEditable)return;
      const data=combatRecord(this.actor);
      data.weapons=setWeaponCarried(data.weapons,button.dataset.id);
      await saveCombatRecord(this.actor,data);
    }
    static async weaponClearJam(event,button){
      return weaponAction(this.actor,button.dataset.id,'clearJam');
    }
    /** Свойства, улучшения и боеприпасы оружия — одно окно, три вкладки. */
    static async weaponTraits(event,button){
      if(!this.isEditable)return;
      return openWeaponSetup(this.actor,button.dataset.id,'traits');
    }
    static async weaponUpgrades(event,button){
      if(!this.isEditable)return;
      return openWeaponSetup(this.actor,button.dataset.id,'upgrades');
    }
    static async weaponAmmo(event,button){
      if(!this.isEditable)return;
      return openWeaponSetup(this.actor,button.dataset.id,'ammo');
    }
    static async editXpTotal(){
      if(!this.isEditable)return;
      const bonus=Number(originEffects(this.actor).xpBonus)||0,current=Number(this.actor.system.experience?.total)||0;
      const result=await foundry.applications.api.DialogV2.input({window:{title:'Общий опыт персонажа'},position:{width:400},content:`<label>Всего доступно ОО<input type="number" name="total" min="${bonus}" step="1" value="${current}"></label><p>В том числе ${bonus} ОО от обмена повторного таланта. Остаток считается после трат журнала и стоимости происхождения.</p>`,ok:{label:'Сохранить опыт'}});
      if(!result)return;
      const n=Number(dialogValue(result,'total'));
      if(!Number.isSafeInteger(n)||n<bonus||n<Number(this.actor.system.experience?.used||0))return ui.notifications.warn('Общий опыт должен быть целым числом не меньше уже потраченного.');
      await this.actor.update({'system.experience.total':n-bonus});
    }
    static async weaponDelete(event,button){
      if(!this.isEditable)return;
      const data=combatRecord(this.actor),w=data.weapons.find(x=>x.id===button.dataset.id);if(!w)return;
      if(!(await foundry.applications.api.DialogV2.confirm({window:{title:'Удалить оружие?'},content:`<p>Удалить «${cleanText(w.name)}»?</p>${w.originRow?'<p>Это предмет из стартового набора (происхождение). Он вернётся, только если заново подтвердить происхождение.</p>':''}`})))return;
      data.weapons=data.weapons.filter(x=>x.id!==w.id);await saveCombatRecord(this.actor,data);
    }
    /** Комбиоружие («Сквозь шторм»): объединить с другим оружием того же класса или разобрать обратно. */
    static async weaponCombi(event,button){
      if(!this.isEditable)return;
      const data=combatRecord(this.actor),w=data.weapons.find(x=>x.id===button.dataset.id);if(!w)return;
      try{
        if(isCombi(w)){
          if(!(await foundry.applications.api.DialogV2.confirm({window:{title:'Разобрать комбиоружие?'},content:`Разобрать «${cleanText(w.name)}» на два отдельных оружия?`})))return;
          data.weapons=splitWeapons(data.weapons,w.id);return await saveCombatRecord(this.actor,data);
        }
        const options=data.weapons.filter(o=>!combineError(w,o));
        if(!options.length)return ui.notifications.warn('Нет подходящего второго оружия: по книге объединяются два лёгких (основных) или два пистолета.');
        const content=`<p>«${cleanText(w.name)}» станет главным стволом. Выбранное оружие уйдёт под ствол: только одиночный огонь и 1 выстрел в магазине. Вес — главное + половина вторичного. Последнее слово — за ведущим («Сквозь шторм»).</p><label>Подствольное оружие <select name="under">${options.map(o=>`<option value="${o.id}">${cleanText(o.name)}</option>`).join('')}</select></label>`;
        const under=await foundry.applications.api.DialogV2.prompt({window:{title:'Комбиоружие'},content,ok:{label:'Объединить',callback:(e,b)=>b.form?.elements?.under?.value}});
        if(!under)return;
        data.weapons=combineWeapons(data.weapons,w.id,under);await saveCombatRecord(this.actor,data);
      }catch(error){ui.notifications.warn(error.message||String(error));}
    }
    /** Переключить ствол комбиоружия (стрелять из двух сразу нельзя). */
    static async weaponBarrel(event,button){
      if(!this.isEditable)return;
      const data=combatRecord(this.actor),w=data.weapons.find(x=>x.id===button.dataset.id);if(!w||!isCombi(w))return;
      try{data.weapons=data.weapons.map(x=>x.id===w.id?swapBarrel(x):x);await saveCombatRecord(this.actor,data);}catch(error){ui.notifications.warn(error.message||String(error));}
    }
    static async weaponTransfer(event,button){try{return await transferCombatPossession(this.actor,'weapons',button.dataset.id);}catch(error){ui.notifications.warn(error.message||String(error));}}
    static async weaponRoll(event,button){
      return weaponAction(this.actor,button.dataset.id,button.dataset.roll);
    }
    /** Перезарядка с карточки: берёт тип патронов или снаряд из выпадающего списка рядом с кнопкой. */
    static async weaponReload(event,button){
      const id=button.dataset.id,w=combatRecord(this.actor).weapons.find(row=>row.id===id);
      if(!w)return;
      const pick=button.closest('.kor-wc-ammo')?.querySelector('select[data-ammo-pick]');
      return weaponAction(this.actor,id,'reload',pick?{reload:quickReloadContext(w,pick.value)}:{});
    }
    static async weaponConditions(){return openConditions(this.actor);}
    static async equipmentCategoryClick(event,button){this.equipmentCategory=button.dataset.category;this.render();}
    static async ammunitionManage(event,button){return manageAmmunition(this.actor,button.dataset.operation,button.dataset.key);}
    static async inventoryManage(){return manageInventory(this.actor);}
    static async cyberAdd(){return chooseImplant(this.actor);}
    static async cyberEdit(event,button){return editImplant(this.actor,button.dataset.id);}
    static async cyberAction(event,button){return cyberUiAction(this.actor,button.dataset.id,button.dataset.operation);}
    static async cyberContext(){return cyberContext(this.actor);}
    static async gearAction(event,button){return gearAction(this.actor,button.dataset.id,button.dataset.operation);}
    static async gearControl(){return equipmentControls(this.actor);}
    static async combatItemEdit(event,button){
      if(!this.isEditable)return;
      const group=button.dataset.group;if(group==='gear')return button.dataset.id?editEquipment(this.actor,button.dataset.id):openGearLibrary(this.actor,this.equipmentCategory);if(group==='cyber')return button.dataset.id?editImplant(this.actor,button.dataset.id):chooseImplant(this.actor);if(!['gear','cyber'].includes(group))return;
      const data=combatRecord(this.actor);const obj=data[group].find(x=>x.id===button.dataset.id)||{id:foundry.utils.randomID(),name:'Новый предмет',traits:[],notes:''};
      const res=await foundry.applications.api.DialogV2.input({window:{title:group==='gear'?'Снаряжение':'Кибернетика'},
        content:`<div class="gwcs-combat-form"><label>Название<input name="name" required maxlength="120" value="${cleanText(obj.name)}"></label><label>Описание<textarea name="notes" maxlength="2000" rows="5">${cleanText(obj.notes)}</textarea></label><p>Особенности выбираются после сохранения через шестерёнку. Их влияние пока описательное.</p></div>`,ok:{label:'Сохранить'}});
      if(!res)return;
      data[group]=upsertById(data[group],cleanItem({...obj,name:dialogValue(res,'name'),notes:dialogValue(res,'notes')},group==='gear'?GEAR_TRAITS:CYBER_TRAITS));
      await saveCombatRecord(this.actor,data);
    }
    static async combatItemTraits(event,button){
      if(!this.isEditable)return;
      const group=button.dataset.group;if(group==='gear')return openGearFeatures(this.actor,button.dataset.id);if(group==='cyber')return editImplant(this.actor,button.dataset.id);if(!['gear','cyber'].includes(group))return;
      const data=combatRecord(this.actor),obj=data[group].find(x=>x.id===button.dataset.id);if(!obj)return;
      const catalog=group==='gear'?GEAR_TRAITS:CYBER_TRAITS;
      const res=await foundry.applications.api.DialogV2.input({window:{title:`Особенности — ${obj.name}`},position:{width:540,height:640},
        content:`<div class="gwcs-trait-pick">${catalog.map(t=>`<label><input type="checkbox" name="trait" value="${t.id}" ${obj.traits.includes(t.id)?'checked':''}><b>${cleanText(t.name)}</b><small>${cleanText(t.detail)}</small></label>`).join('')}</div>`,ok:{label:'Применить'}});
      if(!res)return;
      obj.traits=checkedValues(res,'trait').filter(id=>catalog.some(x=>x.id===id));await saveCombatRecord(this.actor,data);
    }
    static async combatItemDelete(event,button){
      if(!this.isEditable)return;
      const group=button.dataset.group;if(!['gear','cyber'].includes(group))return;
      if(group==='gear'&&button.dataset.id?.startsWith('item:')){const i=this.actor.items.get(button.dataset.id.slice(5));if(i&&await foundry.applications.api.DialogV2.confirm({window:{title:'Удалить снаряжение?'},content:cleanText(i.name)}))await i.delete();return;}
      const data=combatRecord(this.actor),obj=data[group].find(x=>x.id===(group==='gear'?button.dataset.id?.replace(/^legacy:/,''):button.dataset.id));if(!obj)return;
      const linked=group==='cyber'?data.weapons.filter(w=>w.cyberSource===obj.id):[];
      if(!(await foundry.applications.api.DialogV2.confirm({window:{title:group==='cyber'?'Удалить имплант?':'Удалить снаряжение?'},content:`<p>Удалить «${cleanText(obj.name)}»?</p>${linked.length?`<p>Вместе с ним удалится встроенное оружие: ${linked.map(w=>cleanText(w.name)).join(', ')}.</p>`:''}${obj.originRow?'<p>Это предмет из стартового набора (происхождение). Он вернётся, только если заново подтвердить происхождение.</p>':''}`})))return;
      data[group]=data[group].filter(x=>x.id!==obj.id);
      if(linked.length)data.weapons=data.weapons.filter(w=>w.cyberSource!==obj.id);
      await saveCombatRecord(this.actor,data);
    }
    static async armorCatalogue(){return armorCatalogue(this.actor);}
    static async armorItemAction(event,button){if(button.dataset.operation==='transfer'){try{return await transferCombatPossession(this.actor,'armorItems',button.dataset.id);}catch(error){ui.notifications.warn(error.message||String(error));}}return armorUiAction(this.actor,button.dataset.id,button.dataset.operation);}
    static async armorEdit(event,button){
      if(!this.isEditable)return;
      const zone=button.dataset.zone||'head';
      const part=ARMOR_ZONES.find(x=>x.id===zone);
      if(!part && zone!=='all')return;
      const data=combatRecord(this.actor),item=part?data.armor[zone]:{name:'',rating:0};
      const res=await foundry.applications.api.DialogV2.input({window:{title:part?`Броня: ${part.name}`:'Броня всего тела'},
        content:`<div class="gwcs-combat-form"><p>${part?'Изменение этой части тела не затрагивает другие зоны.':'Эти значения будут применены ко всем шести зонам.'}</p>
          <label>Название брони<input name="name" maxlength="150" value="${cleanText(item.name)}" placeholder="Например, панцирная броня"></label>
          <label>Очки брони<input name="rating" type="number" min="0" max="999" value="${item.rating}"></label><label>Качество<select name="quality">${Object.entries({poor:'Низкое',common:'Среднее',good:'Хорошее',best:'Высшее'}).map(([k,v])=>`<option value="${k}" ${(item.quality||'common')===k?'selected':''}>${v}</option>`).join('')}</select></label><label>Как считать<select name="stack"><option value="add" ${item.stack!=='max'?'selected':''}>Складывается с надетой бронёй (модификатор)</option><option value="max" ${item.stack==='max'?'selected':''}>Обычная броня: берётся лучшая, не складывается</option></select></label><label>Тип<select name="type"><option value="ordinary">Обычная броня</option><option value="flak" ${item.type==='flak'?'selected':''}>Флак</option></select></label><label><input type="checkbox" name="primitive" ${item.primitive?'checked':''}> Примитивная броня</label><label><input type="checkbox" name="warded" ${item.warded?'checked':''}> Печати-обереги (защищают от урона и порчи Варпа)</label></div>`,ok:{label:'Сохранить броню'}});
      if(!res)return;
      const next={...item,name:String(dialogValue(res,'name')||'').slice(0,150),rating:integer(dialogValue(res,'rating'),0,999),quality:dialogValue(res,'quality')||item.quality||'common',type:dialogValue(res,'type')||item.type||'ordinary',primitive:!!dialogValue(res,'primitive'),warded:!!dialogValue(res,'warded'),stack:dialogValue(res,'stack')==='max'?'max':'add'};
      if(zone==='all')ARMOR_ZONES.forEach(p=>data.armor[p.id]={...next});else data.armor[zone]=next;
      await saveCombatRecord(this.actor,data);
    }
    static async fieldCatalog(){
      if(!this.isEditable)return;
      const res=await foundry.applications.api.DialogV2.input({window:{title:'Защитное поле · шаблон'},content:`<div class="gwcs-combat-form"><label>Шаблон<select name="profileId">${FIELD_TEMPLATES.map(d=>`<option value="${d.id}">${cleanText(d.name)} · ${d.rating}% · ${d.weight} кг</option>`).join('')}</select></label><p>Шаблон заменит текущее поле. Его описание и ограничения будут видны в листе.</p></div>`,ok:{label:'Выбрать поле'}});
      if(!res)return;
      const profile=FIELD_TEMPLATE_BY_ID[dialogValue(res,'profileId')];
      if(!profile)return;
      const data=combatRecord(this.actor);
      data.field={name:profile.name,profileId:profile.id,rating:profile.rating,weight:profile.weight,source:profile.source,notes:`${profile.notes} Доступность: ${profile.availability}.`,carried:true,quality:'common',active:false,overloaded:false,protectedArm:'leftArm'};
      await saveCombatRecord(this.actor,data);
    }
    static async fieldTransfer(){
      if(!this.isEditable)return;
      const own=combatRecord(this.actor);
      if(!own.field.name)return;
      const targets=Array.from(game.actors||[]).filter(a=>a.id!==this.actor.id&&a.system?.characteristics);
      if(!targets.length)return ui.notifications.warn('Нет другого персонажа для передачи поля.');
      const result=await foundry.applications.api.DialogV2.input({window:{title:`Передать · ${own.field.name}`},content:`<label>Получатель<select name="recipient">${targets.map(a=>`<option value="${cleanText(a.uuid)}">${cleanText(a.name)}</option>`).join('')}</select></label>`,ok:{label:'Передать'}});
      if(!result)return;
      const target=targets.find(a=>a.uuid===dialogValue(result,'recipient'));
      if(!target)return;
      if(combatRecord(target).field.name)return ui.notifications.warn('У получателя уже назначено поле. Освободите его ячейку.');
      await serial(async()=>{
        const source=combatRecord(this.actor),received=combatRecord(target);
        if(!source.field.name||received.field.name)throw Error('Состояние полей изменилось. Повторите передачу.');
        const transferred={...source.field,carried:true,active:false};
        received.field=transferred;
        await saveCombatRecord(target,received);
        try{source.field={name:'',rating:0,notes:''};await saveCombatRecord(this.actor,source);}
        catch(error){received.field={name:'',rating:0,notes:''};await saveCombatRecord(target,received);throw error;}
      });
    }
    static async armorClearZones(){
      if(!this.isEditable)return;
      const data=combatRecord(this.actor);
      if(!ARMOR_ZONES.some(p=>Number(data.armor?.[p.id]?.rating)||data.armor?.[p.id]?.name))return ui.notifications.info('В зонах нет брони, вписанной вручную. Доспехи из имущества удаляются кнопкой «Удалить» на их карточке.');
      if(!(await foundry.applications.api.DialogV2.confirm({window:{title:'Очистить зоны защиты?'},content:'<p>Обнулить броню, вписанную вручную во все шесть зон? Доспехи из имущества останутся.</p>'})))return;
      ARMOR_ZONES.forEach(p=>data.armor[p.id]={...data.armor[p.id],name:'',rating:0,primitive:false,warded:false});
      await saveCombatRecord(this.actor,data);
    }
    static async fieldRemove(){
      if(!this.isEditable)return;
      const data=combatRecord(this.actor);
      if(!data.field?.name&&!Number(data.field?.rating))return ui.notifications.info('Силовое поле не назначено.');
      if(!(await foundry.applications.api.DialogV2.confirm({window:{title:'Убрать силовое поле?'},content:`<p>Убрать «${cleanText(data.field.name||'силовое поле')}»?</p>`})))return;
      data.field=emptyCombat().field;await saveCombatRecord(this.actor,data);
    }
    static async fieldEdit(){
      if(!this.isEditable)return;
      const data=combatRecord(this.actor),field=data.field;
      const res=await foundry.applications.api.DialogV2.input({window:{title:'Силовое поле'},content:`<div class="gwcs-combat-form"><label>Название<input name="name" maxlength="150" value="${cleanText(field.name)}"></label><label>Номинал поля<input type="number" name="rating" min="0" max="100" value="${field.rating}"></label><label>Вес, кг<input type="number" name="weight" min="0" step="0.01" value="${field.weight??''}"></label><label>Качество<select name="quality">${Object.entries({poor:'Низкое',common:'Среднее',good:'Хорошее',best:'Высшее'}).map(([k,v])=>`<option value="${k}" ${field.quality===k?'selected':''}>${v}</option>`).join('')}</select></label>${field.profileId==='mirror'?`<label>Рука со щитом<select name="protectedArm"><option value="leftArm" ${field.protectedArm==='leftArm'?'selected':''}>Левая</option><option value="rightArm" ${field.protectedArm==='rightArm'?'selected':''}>Правая</option></select></label>`:''}<label>Примечания<textarea name="notes" maxlength="2000" rows="3">${cleanText(field.notes)}</textarea></label><label><input name="carried" type="checkbox" ${field.carried?'checked':''}> При персонаже</label><label><input name="active" type="checkbox" ${field.active?'checked':''}> Поле активно</label><label><input name="overloaded" type="checkbox" ${field.overloaded?'checked':''}> Перегружено (снимите после перезарядки или ремонта)</label><label>Источник<input name="source" value="${cleanText(field.source)}"></label><p>к100 ≤ номиналу блокирует попадание. Бросок ≤ порога качества перегружает поле: низкое 20, среднее 10, хорошее 5, высшее 1.</p></div>`,ok:{label:'Сохранить'}});
      if(!res)return;
      data.field={...field,name:String(dialogValue(res,'name')||'').slice(0,150),rating:integer(dialogValue(res,'rating'),0,100),weight:dialogValue(res,'weight')===''?null:Math.max(0,Number(dialogValue(res,'weight'))||0),quality:dialogValue(res,'quality')||'common',protectedArm:dialogValue(res,'protectedArm')||field.protectedArm,carried:!!dialogValue(res,'carried'),active:!!dialogValue(res,'active'),overloaded:!!dialogValue(res,'overloaded'),source:String(dialogValue(res,'source')||'').slice(0,150),notes:String(dialogValue(res,'notes')||'').slice(0,2000)};
      await saveCombatRecord(this.actor,data);
    }
    static openItem(event,button) {
      const item=this.actor.items.get(button.dataset.id);
      if(!item)return;
      if(!item.testUserPermission?.(game.user,'OBSERVER') && !this.actor.testUserPermission(game.user,'OBSERVER'))return;
      item.sheet.render({force:true});
    }
    static async openOriginal(){await openSystemSheet(this.actor);}
    static openDynasty(){
      const api=game.koronus.factions?.api;
      if(api?.open)return api.open();
      ui.notifications.info('Установите модуль «Galactic Warfare — Династии», чтобы открыть лист фракции.');
    }
    static async saveNotes(event,button) {
      if(!this.isEditable)return ui.notifications.warn('Нет прав на редактирование персонажа.');
      const input=this.element?.querySelector('[name="gwcs-notes"]');
      if(!input)return;
      try {
        // This is the original Rogue Trader biography, not a parallel module flag.
        await this.actor.update(buildActorEdit(this.actor.system,'system.bio.notes',input.value));
        ui.notifications.info('Заметки записаны в биографию Rogue Trader.');
      } catch(e) {console.error(`${MOD} | notes`,e);ui.notifications.error(e.message||'Не удалось сохранить.');}
    }
    static async saveField(event,button) {
      if(!this.isEditable)return ui.notifications.warn('Нет прав на редактирование персонажа.');
      const editor=button.closest('[data-gwcs-editor]');
      const input=editor?.querySelector('[data-gwcs-input]');
      const path=editor?.dataset.gwcsPath;
      if(!input || !path)return;
      try {
        if(path==='system.fate.max'&&!game.user.isGM)throw Error('Максимум очков судьбы меняет только ведущий.');
        const update=buildActorEdit(this.actor.system,path,input.value);
        if(path==='system.fate.value'&&update[path]>Number(this.actor.system.fate.max))throw Error('Текущие очки судьбы не могут превышать максимум.');
        if(path==='system.psy.rating')update[path]=update[path]>talentRank(this.actor,'Пси-рейтинг')?update[path]:0;
        if(path==='system.fate.max'){
          update['flags.koronus.fateMaxOverride']=update[path];
          update['system.fate.value']=Math.min(Number(this.actor.system.fate.value)||0,update[path]);
        }
        await this.actor.update(update);
      } catch(e) {
        console.error(`${MOD} | update field`,e);
        ui.notifications.error(`Не сохранено: ${e.message||e}`);
      }
    }
    static async toggleBleeding(){
      if(!this.isEditable)return ui.notifications.warn('Нет прав на изменение состояния.');
      const next=!this.actor.getFlag(MOD,'bleeding');
      await this.actor.setFlag(MOD,'bleeding',next);
      if(next)await this.actor.setFlag(MOD,'bleedingDead',false);
    }
    static async deathCheck(){
      if(!this.isEditable)return ui.notifications.warn('Нет прав на проверку этого персонажа.');
      if(!this.actor.getFlag(MOD,'bleeding'))return ui.notifications.warn('Отметьте кровотечение перед проверкой.');
      if(this.actor.getFlag(MOD,'bleedingDead'))return ui.notifications.warn('Персонаж уже погиб от кровотечения. Ведущий может изменить состояние.');
      const count=hasTalent(this.actor,'Крепкий орешек')?2:1;
      const rolls=[];
      for(let i=0;i<count;i++)rolls.push(await new Roll('1d100').evaluate());
      const dead=rolls.every(r=>Number(r.total)<=10);
      for(const [index,roll] of rolls.entries())await roll.toMessage({speaker:ChatMessage.getSpeaker({actor:this.actor}),
        flavor:`Кровотечение · проверка ${index+1}/${count}: ${roll.total} · ${Number(roll.total)<=10?'смертельный результат':'выжил'}`});
      if(dead)await this.actor.setFlag(MOD,'bleedingDead',true);
      await ChatMessage.create({speaker:ChatMessage.getSpeaker({actor:this.actor}),content:`<p><b>${cleanText(this.actor.name)} · кровотечение:</b> ${dead?'персонаж погиб; требуется решение ведущего о дальнейшем состоянии':'персонаж пережил этот раунд'}. ${count===2?'«Крепкий орешек»: два броска, смерть лишь если оба смертельны.':''}</p>`});
    }
    static async manualHit(){
      if(!this.isEditable)return ui.notifications.warn('Нет прав на изменение ран персонажа.');
      const target=this.actor,actors=Array.from(game.actors||[]).filter(a=>['acolyte','npc'].includes(a.type));
      const hp=Number(target.system.wounds?.value)||0,max=Number(target.system.wounds?.max)||1;
      const figure=healthFigure(Math.round(100*hp/max),target.getFlag(MOD,'hitHistory')||[]);
      const sourceOptions=actors.map(a=>`<option value="${cleanText(a.uuid)}">${cleanText(a.name)}</option>`).join('');
      const typeOptions=DAMAGE_TYPES.map(type=>`<option value="${cleanText(type)}">${cleanText(type)}</option>`).join('');
      const result=await foundry.applications.api.DialogV2.input({window:{title:`Ранения · ${target.name}`,resizable:true},position:{width:620},
        content:`<div class="kor-manual-hit"><p><b>Раны: ${hp} / ${max}.</b> Раны общие; зона определяет броню и критические последствия. Выберите место попадания на силуэте.</p><div class="kor-manual-hit-layout">${figure}<div class="kor-manual-hit-fields"><strong data-hit-zone-label>Туловище</strong><input type="hidden" name="zone" value="body"><label>Кто нанёс попадание<select name="sourceUuid"><option value="">Без источника (ловушка, окружение, урон из чата)</option>${sourceOptions}</select></label><label>Оружие атакующего<select name="weaponId"><option value="">Без оружия в карточке · ручные ББ и тип</option></select></label><label>Итог броска урона<input type="number" name="damage" min="0" max="999" step="1" required placeholder="Урон после Праведного гнева"></label><label>Бронебойность<input type="number" name="penetration" min="0" max="999" step="1" value="0"></label><label>Тип урона<select name="damageType">${typeOptions}</select></label><label>ОБ укрытия<input type="number" name="cover" min="0" max="100" step="1" value="0"></label><label><input type="checkbox" name="flameNaturalNine"> На кости урона огненного оружия выпала натуральная 9</label></div></div><p>Система применит силовое поле, броню выбранной зоны, бронебойность, бонус Стойкости, критический урон и свойства выбранного оружия. Итог урона уже должен включать все кубики и «Праведный гнев»; повторного броска урона не будет.</p></div>`,ok:{label:'Применить попадание'},
        render:(_event,dialog)=>{
          const root=dialog.element,zone=root.querySelector('[name="zone"]'),label=root.querySelector('[data-hit-zone-label]');
          const names=Object.fromEntries(ARMOR_ZONES.map(row=>[row.id,row.name]));
          const chooseZone=id=>{zone.value=id;label.textContent=names[id];for(const part of root.querySelectorAll('[data-hit-zone]'))part.classList.toggle('selected',part.dataset.hitZone===id);};
          root.addEventListener('click',event=>{const part=event.target.closest('[data-hit-zone]');if(part)chooseZone(part.dataset.hitZone);});
          root.addEventListener('keydown',event=>{const part=event.target.closest('[data-hit-zone]');if(part&&['Enter',' '].includes(event.key)){event.preventDefault();chooseZone(part.dataset.hitZone);}});
          const source=root.querySelector('[name="sourceUuid"]'),weapon=root.querySelector('[name="weaponId"]');
          const refresh=()=>{const a=actors.find(item=>item.uuid===source.value);weapon.innerHTML='<option value="">Без оружия в карточке · ручные ББ и тип</option>';
            for(const w of a?record(a).weapons:[]){const option=document.createElement('option');option.value=w.id;option.textContent=w.name;weapon.append(option);}};
          source.addEventListener('change',refresh);
          weapon.addEventListener('change',()=>{const a=actors.find(item=>item.uuid===source.value),w=a?record(a).weapons.find(item=>item.id===weapon.value):null;if(!w)return;
            const profile=effectiveWeapon(w);root.querySelector('[name="penetration"]').value=profile.penetration;root.querySelector('[name="damageType"]').value=profile.damageType;});
          chooseZone('body');
          // Подсказка: последнее попадание по этому персонажу из чата (зона и урон), если оно есть.
          const hint=target.getFlag(MOD,'pendingIncoming');if(hint){if(hint.zone)chooseZone(hint.zone);if(hint.damage!=null)root.querySelector('[name="damage"]').value=hint.damage;if(hint.penetration!=null)root.querySelector('[name="penetration"]').value=hint.penetration;
            if(hint.sourceUuid&&source.querySelector(`option[value="${CSS.escape(hint.sourceUuid)}"]`)){source.value=hint.sourceUuid;refresh();if(hint.weaponId)weapon.value=hint.weaponId;}}
        }});
      if(!result)return;
      return request(target,null,'combat:manualHit',{sourceUuid:dialogValue(result,'sourceUuid'),weaponId:dialogValue(result,'weaponId'),zone:dialogValue(result,'zone'),damage:Number(dialogValue(result,'damage')),penetration:Number(dialogValue(result,'penetration')),damageType:dialogValue(result,'damageType'),cover:Number(dialogValue(result,'cover'))||0,flameNaturalNine:!!dialogValue(result,'flameNaturalNine')});
    }
    static async xenos(){if(game.user.isGM&&this.actor.type==='npc')await this.actor.setFlag(MOD,'xenos',this.actor.getFlag(MOD,'xenos')!==true);}
    static async ritualHuman(){
      if(!game.user.isGM||this.actor.type!=='npc')return;
      const old=this.actor.getFlag(MOD,'ritualHuman'),next=old===undefined?true:old===true?false:null;
      await this.actor.setFlag(MOD,'ritualHuman',next);
    }
    /** Окно выбора вида фигурки: все стили с данными этого персонажа. Выбор хранится на этом компьютере. */
    static async conditionPanel(event,button){
      const corruption=button.dataset.condition==='corruption',path=corruption?'system.corruption':'system.insanity';
      const current=Number(corruption?this.actor.system.corruption:this.actor.system.insanity)||0;
      const passives=corruption?(hasTalent(this.actor,'Броня презрения')?'<p>Броня презрения: каждое получение порчи уменьшается на 1, минимум 0. Тест СВ свободным действием может подавить влияние порчи на один раунд.</p>':'<p>Пассивных талантов, снижающих порчу, нет.</p>'):(hasTalent(this.actor,'Всё видавший')?'<p>Всё видавший: обычные ужасы не вызывают у персонажа страха и безумия; сверхъестественные эффекты проверяются отдельно.</p>':'<p>Особых защит от безумия нет.</p>');
      const result=await foundry.applications.api.DialogV2.input({window:{title:corruption?'Порча':'Безумие',resizable:true},position:{width:560},render:(_event,dialog)=>{if(corruption)bindCorruptionPanel(this.actor,dialog);else bindInsanityPanel(this.actor,dialog,()=>this.constructor.conditionPanel.call(this,event,button));},content:`<div class="gwcs-condition-dialog"><p>Текущее значение: <b>${current}</b></p>${passives}${corruption&&hasTalent(this.actor,'Тёмная душа')?'<p>Тёмная душа: половина штрафа на тесты осквернения. На сопротивление мутации не влияет.</p>':''}${corruption?corruptionPanel(this.actor,this.isEditable):insanityPanel(this.actor,this.isEditable)}${this.isEditable?'<label>Новое значение <input type="number" name="value" min="0" max="100" value="'+current+'"></label>':'<p>Изменение доступно владельцу листа.</p>'}</div>`,ok:{label:this.isEditable?'Сохранить':'Закрыть'}});
      if(!result||!this.isEditable)return;
      let value=Math.max(0,Math.min(100,Math.trunc(Number(dialogValue(result,'value'))||0)));
      if(corruption&&value>current&&hasTalent(this.actor,'Броня презрения'))value=Math.max(current,value-1);
      // Значение на листе включает добавки происхождения и мутаций; записываем только собственную часть.
      const stored=Number(this.actor._source?.system?.[corruption?'corruption':'insanity']??current)||0;
      await this.actor.update({[path]:Math.max(0,value-(current-stored))});
    }
    static async personalState(){
      if(!this.isEditable)return ui.notifications.warn('Нет прав на изменение.');
      const cavity=hasTalent(this.actor,'Скрытая полость');
      const result=await foundry.applications.api.DialogV2.input({window:{title:'Опьянение и зависимость'},position:{width:440},content:`<div class="gwcs-condition-dialog"><label>Опьянение <input type="number" name="intoxication" min="0" value="${Number(this.actor.getFlag(MOD,'intoxication'))||0}"></label><label>Зависимость <input type="number" name="dependence" min="0" value="${Number(this.actor.getFlag(MOD,'dependence'))||0}"></label>${cavity?`<label>Скрытая полость · предмет размером не больше кулака <input name="cavity" maxlength="120" value="${cleanText(this.actor.getFlag(MOD,'hiddenCavityItem')||'')}"></label><p>Поиск тайника: −10, с медсканером или ауспиком +10.</p>`:''}</div>`,ok:{label:'Сохранить'}});
      if(!result)return;
      const changes={[`flags.${MOD}.intoxication`]:Math.max(0,Math.trunc(Number(dialogValue(result,'intoxication'))||0)),[`flags.${MOD}.dependence`]:Math.max(0,Math.trunc(Number(dialogValue(result,'dependence'))||0))};
      if(cavity)changes[`flags.${MOD}.hiddenCavityItem`]=String(dialogValue(result,'cavity')||'').slice(0,120);
      await this.actor.update(changes);
    }
    static async stormOriginRoll(event,button){
      try{await rollStormOrigin(this.actor,button.dataset.originRow,button.dataset.stormRoll);}catch(error){ui.notifications.warn(error.message);}
    }
    static async confirmOrigin(event,button){
      if(!this.isEditable)return ui.notifications.warn('Нет прав на редактирование персонажа.');
      const key=button.dataset.originRow,value=originChoice(this.actor,key);
      if(!ORIGIN_ROWS.some(row=>row.key===key)||!value)return ui.notifications.warn('Сначала выберите происхождение.');
      const selections=this.actor.getFlag(MOD,'originSelections')?.[key]||{};
      const storm=isStormChoice(this.actor,key);
      if(storm){const error=stormValidation(this.actor,key);if(error)return ui.notifications.warn(error);}
      const missing=(storm?[]:originBranches(this.actor,key)).filter(branch=>{
        if(['madmanLoss','stat','oracleScar','convictionLoss','truthEnemy'].includes(branch.id)){
          const path=selections.path;
          if(branch.id==='madmanLoss'&&path!=='madman')return false;
          if(branch.id==='oracleScar'&&path!=='oracle')return false;
          if(branch.id==='convictionLoss'&&path!=='conviction')return false;
          if(branch.id==='truthEnemy'&&path!=='truth')return false;
          if(branch.id==='stat'&&key==='lureOfTheVoid'&&!['freethinker','humanity'].includes(path))return false;
        }
        return !selections[branch.id]||!branch.options.some(option=>option.id===selections[branch.id]);
      });
      if(missing.length)return ui.notifications.warn('Завершите выбор: '+missing.map(row=>row.label).join(', '));
      if(key==='owHome'||key==='homeWorld'){const other=key==='owHome'?'homeWorld':'owHome';if(value&&value===String(this.actor.system?.bio?.originPath?.[other]?.value||''))return ui.notifications.warn('Родной мир не должен повторяться: у полка и у персонажа выбраны одинаковые.');}
      if(owPath(this.actor)&&['career','owHome'].includes(key)){const bad=owCompatibility(originChoice(this.actor,'owHome'),originChoice(this.actor,'career'));if(bad)return ui.notifications.warn(bad);}
      if((key==='career'||key==='owDrawback'||key==='owHome')&&xenosRolls(this.actor,key).some(r=>!r.ready))return ui.notifications.warn('Сначала выполните броски: '+xenosRolls(this.actor,key).filter(r=>!r.ready).map(r=>r.label).join(', ')+'.');
      if(key==='career'&&xenosCareer(this.actor,{draft:true})&&xenosCareer(this.actor,{draft:true})!=='Воин Огня тау'&&!this.actor.getFlag(MOD,'originFateDie'))return ui.notifications.warn('Бросьте начальную судьбу в блоке под происхождением, затем подтвердите карьеру.');
      if(key==='career'&&selections.telepathy1&&selections.telepathy1===selections.telepathy2&&selections.telepathy1!=='none')return ui.notifications.warn('Два начальных приёма Телепатии должны быть разными.');
      if(key==='career'&&selections.implant1&&selections.implant1!=='none'&&selections.implant1===selections.implant2)return ui.notifications.warn('Выберите два разных стартовых импланта.');
      if(key==='career'&&value==='Санкционированный псайкер'){const c=owPowerCheck(selections,OW_POWER_SOURCE);if(c.duplicate)return ui.notifications.warn('Начальные психосилы не должны повторяться.');if(c.over)return ui.notifications.warn(`Начальные психосилы стоят ${c.sum} ОО — по книге не больше ${OW_POWER_BUDGET}.`);}
      if(key==='owEquipment'&&value==='Кибернетические улучшения'&&(!selections.cy1||selections.cy1==='none'||selections.cy==='two'&&(!selections.cy2||selections.cy2==='none'||selections.cy2===selections.cy1)))return ui.notifications.warn('Выберите импланты доктрины: два разных среднего качества или один хорошего.');
      if(key==='career'&&selections.implantUpgrade&&selections.implantUpgrade!=='none'&&selections[selections.implantUpgrade.slice(0,8)]==='none')return ui.notifications.warn('Для улучшения качества сначала выберите соответствующий имплант.');
      if(key==='trialsAndTravails'&&value==='Насильственная вербовка'&&!String(selections.conscriptChoice||'').trim())return ui.notifications.warn('Впишите выбранное умение или талант. Добавьте его персонажу вручную.');
      if(key===(owPath(this.actor)?'owHome':'homeWorld')&&!this.actor.getFlag(MOD,'originFateDie'))return ui.notifications.warn('Сначала бросьте очки судьбы.');
      if(key==='birthright'&&['Нищий','Проходимец','Солдат удачи','Баловень судьбы'].includes(value)&&!this.actor.getFlag(MOD,'originScarRoll'))return ui.notifications.warn('Сначала бросьте порчу или безумие.');
      const path=selections.path;
      if(key==='lureOfTheVoid'&&value==='Скверна'&&path==='mutant'&&!this.actor.getFlag(MOD,'originMutation')?.name)return ui.notifications.warn('Сначала определите мутацию.');
      if(key==='lureOfTheVoid'&&['Скверна','Отступничество','Фанатизм','Избрание судьбой'].includes(value)&&['madman','oracle','conviction','greatness'].includes(path)&&!this.actor.getFlag(MOD,'originLureScarRoll')&&!(path==='conviction'&&selections.convictionLoss==='fel'))return ui.notifications.warn('Сначала выполните бросок происхождения.');
      if(key==='trialsAndTravails'&&value==='Путешествие во тьму'&&!this.actor.getFlag(MOD,'originTrialScarRoll'))return ui.notifications.warn('Сначала бросьте безумие.');
      if(key==='motivation'&&value==='Гордыня'&&selections.reward==='relic'&&!this.actor.getFlag(MOD,'originRelicRoll'))return ui.notifications.warn('Сначала определите реликвию.');
      if(key==='lureOfTheVoid'&&((value==='Преступление'&&path==='convicted')||(value==='Фанатизм'&&path==='scars'))&&!this.actor.getFlag(MOD,'originImplant')?.profileId)return ui.notifications.warn('Сначала выберите имплант.');
      const cost=storm?stormCost(this.actor,key):key==='lureOfTheVoid'?originRewardCost(this.actor):key==='career'?careerImplantCost(this.actor):0;
      if(cost>Number(this.actor.system.experience.total)-Number(this.actor.system.experience.used))return ui.notifications.warn(`Для выбора нужно ${cost} ОО.`);
      // 0.133.0: стартовый опыт Only War — 600 у гвардейца, 300 у приписанного специалиста (вместо 500 Rogue Trader).
      const xpExtra={};
      if(key==='career'&&isOwCareer(value)&&owPath(this.actor)&&this.actor.getFlag(MOD,'owStartXpDelta')==null){const d=owStartXpDeltas(value);xpExtra['system.experience.total']=Number(this.actor._source?.system?.experience?.total??this.actor.system.experience.total)+d.total;xpExtra['system.experience.used']=Number(this.actor._source?.system?.experience?.used??this.actor.system.experience.used)+d.used;xpExtra['flags.koronus.owStartXpDelta']=d.total;xpExtra['flags.koronus.owStartUsedDelta']=d.used;}
      await updateOriginFate(this.actor,{[`flags.koronus.originConfirmed.${key}`]:value,'flags.koronus.combatData':withOriginAssets(this.actor,key),...xpExtra});
      if(['career','legacy'].includes(key))await syncCareerPowerItems(this.actor);
      ui.notifications.info(`${value}: подтверждено${cost?`, потрачено ${cost} ОО`:''}.`);
    }
    static async undoOrigin(event,button){
      if(!this.isEditable)return ui.notifications.warn('Нет прав на редактирование персонажа.');
      const key=button.dataset.originRow;
      if(!ORIGIN_ROWS.some(row=>row.key===key))return;
      const xpBack={},xd=this.actor.getFlag(MOD,'owStartXpDelta');
      if(key==='career'&&xd!=null){xpBack['system.experience.total']=Number(this.actor.system.experience.total)-Number(xd);xpBack['flags.koronus.-=owStartXpDelta']=null;const ud=this.actor.getFlag(MOD,'owStartUsedDelta');if(ud!=null){xpBack['system.experience.used']=Number(this.actor._source?.system?.experience?.used??this.actor.system.experience.used)-Number(ud);xpBack['flags.koronus.-=owStartUsedDelta']=null;}}
      await updateOriginFate(this.actor,{[`flags.koronus.originConfirmed.${key}`]:'','flags.koronus.combatData':withoutOriginAssets(this.actor,key),...xpBack});
      if(['career','legacy'].includes(key))await syncCareerPowerItems(this.actor);
      ui.notifications.info('Выбор происхождения отменён. Его эффекты и затраты опыта сняты.');
    }
    static async chooseOriginMutation(){
      if(!this.isEditable)return;
      let rolled=null;
      const options=MUTATIONS.map(m=>`<option value="${cleanText(m.name)}">${String(m.min).padStart(2,'0')}–${String(m.max).padStart(2,'0')} · ${cleanText(m.name)}</option>`).join('');
      const result=await foundry.applications.api.DialogV2.input({
        window:{title:'Скверна · мутация',resizable:true},position:{width:530},
        content:`<p>Базовая книга, таблица 14-4. Бросок к100 бесплатен. Выбрать мутацию с результатом до 73 можно за 200 ОО; сумма спишется после подтверждения происхождения.</p><label>Способ<select name="method"><option value="roll">Бросок к100</option><option value="choose">Выбор · 200 ОО</option></select></label><button type="button" data-origin-mutation-roll>Бросить к100 в общий чат</button><p data-origin-mutation-result>Результат ещё не определён</p><label>Мутация<select name="mutation">${options}</select></label><label><input type="checkbox" name="accepted" required> Подтверждаю результат</label>`,
        ok:{label:'Сохранить результат'},
        render:(_event,dialog)=>dialog.element.querySelector('[data-origin-mutation-roll]')?.addEventListener('click',async()=>{
          const roll=await new Roll('1d100').evaluate();rolled=Number(roll.total);
          const mutation=mutationAt(rolled);
          await roll.toMessage({speaker:ChatMessage.getSpeaker({actor:this.actor}),flavor:`Происхождение · мутация: ${rolled} → ${mutation?.name||'не определена'}`});
          if(!mutation){rolled=null;dialog.element.querySelector('[data-origin-mutation-result]').textContent='Результат 90 отсутствует в таблице 14-4. Требуется решение ведущего.';return;}
          dialog.element.querySelector('[name="mutation"]').value=mutation.name;
          dialog.element.querySelector('[name="method"]').value='roll';
          dialog.element.querySelector('[data-origin-mutation-result]').textContent=`${rolled} → ${mutation.name}`;
        }),
      });
      if(!result)return;
      const method=dialogValue(result,'method'),name=dialogValue(result,'mutation');
      if(!dialogValue(result,'accepted'))return ui.notifications.warn('Подтвердите результат.');
      const mutation=MUTATIONS.find(m=>m.name===name);
      if(!mutation)return ui.notifications.warn('Неизвестная мутация.');
      if(method==='roll'&&(!rolled||mutationAt(rolled)?.name!==name))return ui.notifications.warn('Сначала выполните бросок.');
      if(method==='choose'&&mutation.min>=74)return ui.notifications.warn('По книге за 200 ОО можно выбрать только результат ниже 74.');
      await this.actor.update({'flags.koronus.originMutation':{name:mutation.name,roll:method==='roll'?rolled:null,method},'flags.koronus.originConfirmed.lureOfTheVoid':'','flags.koronus.combatData':withoutOriginAssets(this.actor,'lureOfTheVoid')});
    }
    static async addManualMutation(){
      if(!this.isEditable)return ui.notifications.warn('Нет прав на редактирование персонажа.');
      const existing=new Set(originEffects(this.actor).mutations);
      const available=MUTATIONS.filter(m=>!existing.has(m.name));
      if(!available.length)return ui.notifications.info('Все мутации уже записаны.');
      const {openPicker}=await import('../../equipment/picker-ui.mjs');
      const entries=available.map(m=>{const info=mutationInfo(m.name),d=decorateMutation({name:m.name,...info});
        return {id:m.name,name:m.name,icon:d.icon,iconLabel:'Мутация',description:info.detail,facets:{'Автоматизация':info.status},line:info.status,source:`Таблица мутаций · бросок ${m.min===m.max?m.min:`${m.min}–${m.max}`}`};});
      return openPicker({title:'Добавить мутацию',entries,facetKeys:['Автоматизация'],owned:{},addLabel:'Записать мутацию',closeOnAdd:true,
        onAdd:async entry=>{
          if(!available.some(m=>m.name===entry.id))throw Error('Неизвестная или уже добавленная мутация.');
          const stored=this.actor.getFlag(MOD,'extraMutations'),list=Array.isArray(stored)?stored:[];
          await this.actor.update({'flags.koronus.extraMutations':[...list,{id:foundry.utils.randomID(),name:entry.id}]});
        }});
    }
    static async removeManualMutation(event,button){
      if(!this.isEditable)return ui.notifications.warn('Нет прав на редактирование персонажа.');
      const id=button.dataset.mutationId,stored=this.actor.getFlag(MOD,'extraMutations'),list=Array.isArray(stored)?stored:[];
      if(!list.some(m=>m.id===id))return;
      await this.actor.update({'flags.koronus.extraMutations':list.filter(m=>m.id!==id)});
    }
    static async chooseOriginImplant(){
      if(!this.isEditable)return;
      const current=this.actor.getFlag(MOD,'originImplant')||{};
      const options=(name,values,selected)=>`<label>${name}<select name="${values.id}">${values.rows.map(([value,label])=>`<option value="${value}" ${value===selected?'selected':''}>${cleanText(label)}</option>`).join('')}</select></label>`;
      const locations={leftArm:'Левая рука',rightArm:'Правая рука',leftEye:'Левый глаз',rightEye:'Правый глаз',shoulder:'Плечо',back:'Спина',chest:'Грудь'};
      const fieldsFor=id=>{
        const d=IMPLANT_BY_ID[id];if(!d)return '';
        const same=current.profileId===id,p=same?current.parameters||{}:{};
        return `<p>${cleanText(d.descriptionRu)}</p>`+
          (d.location?options('Место установки',{id:'location',rows:d.location.map(k=>[k,locations[k]||k])},same&&d.location.includes(current.location)?current.location:d.location[0]):'')+
          (d.sense?options('Орган чувств',{id:'sense',rows:[['visual','Зрение'],['hearing','Слух'],['smell','Обоняние'],['taste','Вкус'],['touch','Осязание']]},p.sense||'visual'):'')+
          (d.signal?options('Единственный сигнал низкого качества',{id:'signal',rows:[['heat','Тепло'],['radiation','Радиация'],['electromagnetic','Электромагнитные волны']]},p.signal||'heat'):'')+
          (d.options?['nightVision','photoVisor','scope','vox'].map((key,n)=>`<label><input type="checkbox" name="${key}" ${p[key]?'checked':''}> ${['Ночное зрение','Фотовизор','Оптический прицел','Вокс-бусина'][n]}</label>`).join(''):'')+
          (d.weaponLink?options('Подключённое стрелковое оружие',{id:'weaponId',rows:[['','Выбрать позже'],...combatRecord(this.actor).weapons.filter(w=>w.kind==='ranged').map(w=>[w.id,w.name])]},p.weaponId||''):'')+
          (d.restriction?`<label>Запрет<input name="restriction" value="${cleanText(p.restriction||'')}"></label>${options('Последствие',{id:'punishment',rows:[['unconscious','Беспамятство'],['death','Смерть']]},p.punishment||'unconscious')}`:'')+
          (d.mech?'<p>Для использования механодендрита требуется соответствующий талант.</p>':'');
      };
      const result=await foundry.applications.api.DialogV2.input({
        window:{title:'Имплант происхождения',resizable:true},position:{width:570},
        content:`<p>Низкое качество — бесплатно. Среднее — 200 ОО, хорошее — 300 ОО. Опыт списывается после подтверждения происхождения.</p><label>Имплант<select name="profileId">${IMPLANTS.map(d=>`<option value="${d.id}" ${current.profileId===d.id?'selected':''}>${cleanText(d.name)}</option>`).join('')}</select></label><div data-origin-implant-fields></div>${options('Качество',{id:'quality',rows:[['poor','Низкое · 0 ОО'],['common','Среднее · 200 ОО'],['good','Хорошее · 300 ОО']]},current.quality||'poor')}<label><input type="checkbox" name="accepted" required> Подтверждаю выбор</label>`,
        ok:{label:'Сохранить имплант'},
        render:(_event,dialog)=>{const root=dialog.element,select=root.querySelector('[name="profileId"]'),fields=root.querySelector('[data-origin-implant-fields]');const refresh=()=>{fields.innerHTML=fieldsFor(select.value);};select.addEventListener('change',refresh);refresh();},
      });
      if(!result)return;
      const profileId=dialogValue(result,'profileId'),quality=dialogValue(result,'quality'),d=IMPLANT_BY_ID[profileId],location=d?.location?dialogValue(result,'location'):'';
      if(!dialogValue(result,'accepted')||!d||!['poor','common','good'].includes(quality)||d.location&&!d.location.includes(location))return ui.notifications.warn('Выберите и подтвердите имплант и место установки.');
      const parameters={};
      if(d.sense)parameters.sense=dialogValue(result,'sense')||'visual';
      if(d.signal)parameters.signal=dialogValue(result,'signal')||'heat';
      if(d.options)for(const key of ['nightVision','photoVisor','scope','vox'])parameters[key]=!!dialogValue(result,key);
      if(d.weaponLink)parameters.weaponId=dialogValue(result,'weaponId')||'';
      if(d.restriction){parameters.restriction=String(dialogValue(result,'restriction')||'').slice(0,300);parameters.punishment=dialogValue(result,'punishment')||'unconscious';}
      await this.actor.update({'flags.koronus.originImplant':{profileId,quality,location,parameters},'flags.koronus.originConfirmed.lureOfTheVoid':'','flags.koronus.combatData':withoutOriginAssets(this.actor,'lureOfTheVoid')});
    }
    static async saveOriginDie(event,button){
      if(!this.isEditable)return ui.notifications.warn('Нет прав на редактирование персонажа.');
      const raw=this.element?.querySelector('[data-gwcs-origin-die]')?.value?.trim();
      const die=Number(raw);
      if(!/^[1-5]$/.test(raw||''))return ui.notifications.warn('Укажите выпавший результат 1к5: от 1 до 5.');
      try{
        const max=initialWounds(this.actor,die);
        const update={'flags.koronus.originWoundsDie':die};
        if(!this.actor.getFlag(MOD,'originWoundsDie')&&Number(this.actor.system.wounds?.value)===Number(this.actor.system.wounds?.max))update['system.wounds.value']=max+talentRank(this.actor,'Крепкое телосложение');
        await this.actor.update(update);
      }catch(e){ui.notifications.warn(e.message||String(e));}
    }
    static async rollOrigin(event,button){
      if(!this.isEditable)return ui.notifications.warn('Нет прав на редактирование персонажа.');
      const kind=button.dataset.originRoll;
      if(kind==='fate'&&xenosCareer(this.actor,{draft:true})==='Воин Огня тау')return ui.notifications.info('По книге тау получает 1 очко судьбы без броска. Подтвердите карьеру.');
      const lure=originChoice(this.actor,'lureOfTheVoid'),path=this.actor.getFlag(MOD,'originSelections')?.lureOfTheVoid?.path;
      const formula=kind==='lureScar'?(lure==='Скверна'&&path==='madman'?'2d10':lure==='Отступничество'&&path==='oracle'?'1d5+1':lure==='Фанатизм'&&path==='conviction'?'1d10':lure==='Избрание судьбой'&&path==='greatness'?'1d10+1':null):kind==='relic'?'1d100':kind==='fate'?'1d10':'1d5';
      if(!formula)return ui.notifications.warn('Для этого происхождения бросок не предусмотрен.');
      if(kind==='fate'&&!xenosCareer(this.actor,{draft:true})&&!(owPath(this.actor)&&originChoice(this.actor,'owHome'))&&!(originChoice(this.actor,'homeWorld') in HOME_WOUND_BONUS))return ui.notifications.warn('Выберите родной мир.');
      // Проверить заранее, чтобы не тратить бросок в чат впустую.
      if(kind==='wounds'&&!xenosCareer(this.actor,{draft:true})&&!(owPath(this.actor)&&confirmedOriginChoice(this.actor,'owHome'))&&!(confirmedOriginChoice(this.actor,'homeWorld') in HOME_WOUND_BONUS))return ui.notifications.warn('Сначала подтвердите родной мир или выберите карьеру ксеноса: от них зависят раны.');
      if(kind==='scar'&&!['Нищий','Проходимец','Солдат удачи','Баловень судьбы'].includes(originChoice(this.actor,'birthright')))return ui.notifications.warn('Этот бросок не нужен для выбранной уготованной судьбы.');
      if(['scar','trialScar','lureScar','relic'].includes(kind)){
        const label=kind==='scar'?'Порча или безумие':kind==='trialScar'?'Безумие':kind==='lureScar'?'Путь в пустоту':'Реликвия';
        const n=await originRollPopup(this.actor,formula,label);
        if(n===null)return;
        if(kind==='scar')return this.actor.update({'flags.koronus.originScarRoll':n,'flags.koronus.originConfirmed.birthright':''});
        if(kind==='trialScar')return this.actor.update({'flags.koronus.originTrialScarRoll':n,'flags.koronus.originConfirmed.trialsAndTravails':''});
        if(kind==='lureScar')return this.actor.update({'flags.koronus.originLureScarRoll':n,'flags.koronus.originConfirmed.lureOfTheVoid':''});
        if(kind==='relic')return this.actor.update({'flags.koronus.originRelicRoll':n,'flags.koronus.originConfirmed.motivation':'','flags.koronus.combatData':withoutOriginAssets(this.actor,'motivation')});
      }
      const roll=await new Roll(formula).evaluate();
      const n=Number(roll.total);
      const awarded=kind==='fate'?(xenosFate(this.actor,n,{draft:true})??originFate(this.actor,n)):null;
      const fateOverride=this.actor.getFlag(MOD,'fateMaxOverride');
      const fateMaximum=Number.isInteger(fateOverride)&&fateOverride>=0?fateOverride:Math.max(0,(awarded||0)+originEffects(this.actor).fate);
      const label=kind==='wounds'?'начальные раны':kind==='fate'?'очки судьбы':kind==='relic'?'реликвия':kind==='mutation'?'мутация':'порча или безумие';
      await roll.toMessage({speaker:ChatMessage.getSpeaker({actor:this.actor}),flavor:`Происхождение: ${label}${kind==='fate'?` · ${n} → ${awarded} по таблице; максимум после подтверждения: ${fateMaximum}${Number.isInteger(fateOverride)&&fateOverride>=0?' (значение ведущего)':''}`:''}`});
      if(kind==='wounds'){
        this.element.querySelector('[data-gwcs-origin-die]').value=String(n);
        return GalacticCharacterSheet.saveOriginDie.call(this,event,button);
      }
      if(kind==='fate'){
        const value=(xenosFate(this.actor,n,{draft:true})??originFate(this.actor,n));
        if(value===null)return ui.notifications.warn('В таблице очков судьбы этой книги отсутствует результат '+n+'. Уточните с ведущим.');
        return updateOriginFate(this.actor,{'flags.koronus.originFateDie':n,[`flags.koronus.originConfirmed.${xenosCareer(this.actor,{draft:true})?'career':owPath(this.actor)?'owHome':'homeWorld'}`]:'',...(xenosCareer(this.actor,{draft:true})?{'flags.koronus.combatData':withoutOriginAssets(this.actor,'career')}:{})});
      }
      if(kind==='scar')return this.actor.update({'flags.koronus.originScarRoll':n});
      if(kind==='trialScar')return this.actor.update({'flags.koronus.originTrialScarRoll':n});
      if(kind==='lureScar')return this.actor.update({'flags.koronus.originLureScarRoll':n});
      if(kind==='relic')return this.actor.update({'flags.koronus.originRelicRoll':n});
    }
    static async saveName(event,button) {
      if(!this.isEditable)return ui.notifications.warn('Нет прав на редактирование.');
      const name=this.element?.querySelector('[name="gwcs-name"]')?.value?.trim();
      if(!name || name.length>110)return ui.notifications.warn('Имя должно содержать от 1 до 110 символов.');
      await this.actor.update({name});
    }
    static async changeAvatar(){
      if(!this.isEditable)return ui.notifications.warn('Нет прав на изменение портрета.');
      const Picker=foundry.applications.apps?.FilePicker||globalThis.FilePicker;
      if(!Picker)return ui.notifications.error('Выбор файлов Foundry недоступен.');
      const actor=this.actor;
      try{
        const picker=new Picker({type:'image',current:actor.img||'',callback:async path=>{
          if(!path)return;
          try{await actor.update({img:path});}catch(error){ui.notifications.error(error.message||'Не удалось сохранить портрет.');}
        }});
        await picker.browse();
      }catch(error){ui.notifications.error(error.message||'Не удалось открыть выбор файлов.');}
    }
    static openNotes(){this.activeTab='journal';this.render({force:true});}
    async _onRender(context,options){
      await super._onRender(context,options);
      // Поиск по карточкам имущества (броня, снаряжение, инструменты, препараты, одежда, боеприпасы).
      for(const filter of this.element.querySelectorAll('[data-card-filter]')){
        const apply=()=>{const q=filter.value.toLocaleLowerCase('ru').trim().split(/\s+/).filter(Boolean);const list=filter.parentElement.querySelector('[data-card-list]');
          for(const card of list?.children||[]){const t=card.textContent.toLocaleLowerCase('ru');card.hidden=!q.every(w=>t.includes(w));}};
        filter.addEventListener('input',apply);
      }
      // 0.147.0: клик по части фигурки — окно ввода попадания по зоне.
      for(const zone of this.element.querySelectorAll('.gwcs-status-card [data-fig-zone]'))zone.addEventListener('click',async event=>{event.preventDefault();try{const {openZoneHit}=await import('../../defenses/zone-hit-ui.mjs');await openZoneHit(this.actor,zone.dataset.figZone);}catch(error){ui.notifications.warn(error.message||String(error));}});
      const input=this.element.querySelector('[data-gwcs-search]');
      input?.addEventListener('input',()=>{
        const q=input.value.toLocaleLowerCase('ru').trim();
        this.element.querySelectorAll('[data-gwcs-skill-row]').forEach(row=>{row.hidden=!row.textContent.toLocaleLowerCase('ru').includes(q);});
      });
      this.element.querySelectorAll('[data-gwcs-origin-select]').forEach(select=>select.addEventListener('change',async()=>{
        if(!this.isEditable)return;
        const editor=select.closest('[data-gwcs-editor]'),path=editor?.dataset.gwcsPath,key=editor?.dataset.gwcsOriginKey;
        try{
          // 0.118.1: характеристики при выборе карьеры больше не бросаются автоматически — игрок вводит их сам.
          const update={...buildActorEdit(this.actor.system,path,select.value),[`flags.koronus.originSelections.${key}`]:{},[`flags.koronus.stormRolls.${key}`]:{},[`flags.koronus.originConfirmed.${key}`]:'','flags.koronus.combatData':withoutOriginAssets(this.actor,key)};
          if(key==='career'&&this.actor.getFlag(MOD,'originSelections')?.legacy?.stormPath==='Несомненный наследник'){update['flags.koronus.originConfirmed.legacy']='';update['flags.koronus.originSelections.legacy.gifted']='';}
          if(key==='homeWorld'||key==='career'&&(xenosCareer(this.actor,{draft:true})||['Орксар','Чудила','Круут-наёмник','Воин Огня тау'].includes(select.value)))update['flags.koronus.originFateDie']=0;
          if(key==='birthright')update['flags.koronus.originScarRoll']=0;
          if(key==='trialsAndTravails')update['flags.koronus.originTrialScarRoll']=0;
          if(key==='lureOfTheVoid'){update['flags.koronus.originLureScarRoll']=0;update['flags.koronus.originMutation']=null;update['flags.koronus.originImplant']=null;}
          if(key==='motivation')update['flags.koronus.originRelicRoll']=0;
          if(key==='career'&&['Великий астропат','Чудила'].includes(originChoice(this.actor,'career'))&&select.value!==originChoice(this.actor,'career')&&Number(this.actor._source?.system?.psy?.rating)===1)update['system.psy.rating']=0;
          await updateOriginFate(this.actor,update);
          if(['career','legacy'].includes(key))await syncCareerPowerItems(this.actor);
        }
        catch(e){ui.notifications.error(`Происхождение не сохранено: ${e.message||e}`);this.render({force:true});}
      }));
      this.element.querySelectorAll('[data-gwcs-origin-branch]').forEach(select=>select.addEventListener('change',async()=>{
        if(!this.isEditable)return;
        const {originRow,originBranch}=select.dataset;
        try{await updateOriginFate(this.actor,{[`flags.koronus.originSelections.${originRow}.${originBranch}`]:select.value,[`flags.koronus.stormRolls.${originRow}`]:originRow==='career'?(this.actor.getFlag(MOD,'stormRolls')?.career||{}):{},[`flags.koronus.originConfirmed.${originRow}`]:'','flags.koronus.combatData':withoutOriginAssets(this.actor,originRow),...(originRow==='lureOfTheVoid'?{'flags.koronus.originLureScarRoll':0,...(originBranch==='path'?{'flags.koronus.originMutation':null,'flags.koronus.originImplant':null}:{})}:{}),...(originRow==='motivation'?{'flags.koronus.originRelicRoll':0}:{})});if(['career','legacy'].includes(originRow))await syncCareerPowerItems(this.actor);}
        catch(e){ui.notifications.error(`Выбор происхождения не сохранён: ${e.message||e}`);this.render({force:true});}
      }));
      this.element.querySelectorAll('[data-gwcs-conscript-choice]').forEach(input=>input.addEventListener('change',async()=>{
        if(!this.isEditable)return;
        try{await updateOriginFate(this.actor,{'flags.koronus.originSelections.trialsAndTravails.conscriptChoice':input.value.trim().slice(0,160),'flags.koronus.originConfirmed.trialsAndTravails':'','flags.koronus.combatData':withoutOriginAssets(this.actor,'trialsAndTravails')});}
        catch(e){ui.notifications.error(`Выбор вербовки не сохранён: ${e.message||e}`);this.render({force:true});}
      }));
      this.element.querySelectorAll('[data-gwcs-origin-duplicate]').forEach(select=>select.addEventListener('change',async()=>{
        if(!this.isEditable)return;
        const {originDuplicate,originDuplicateField}=select.dataset;
        try{await this.actor.update({[`flags.koronus.originDuplicateChoices.${originDuplicate}.${originDuplicateField}`]:select.value});}
        catch(e){ui.notifications.error(`Обмен таланта не сохранён: ${e.message||e}`);this.render({force:true});}
      }));
    }
  };

  const registeredTypes=game.documentTypes?.Actor || [];
  // Only Rogue Trader player characters get this sheet by default. Do not hijack
  // NPC, xenos, vehicle or voidship sheets, whose system data may differ.
  const allowed=registeredTypes.filter(type=>type==='acolyte');
  // 0.151.0: НПС получают простой лист; большой остаётся у игровых персонажей и доступен кнопкой «Полный лист».
  const registerNpc=()=>{
    if(!registeredTypes.includes('npc'))return;
    NpcSheet=defineNpcSheet({HandlebarsApplicationMixin,ActorSheetV2,Full:GothicSheet});
    foundry.applications.apps.DocumentSheetConfig.registerSheet(foundry.documents.Actor,MOD,NpcSheet,{
      label:'Koronus · Простой лист НПС',types:['npc'],makeDefault:true,canBeDefault:true
    });
  };
  if(!allowed.length){console.warn(`${MOD} | Тип acolyte не найден, штатные листы остаются без изменений.`);registerNpc();return;}
  foundry.applications.apps.DocumentSheetConfig.registerSheet(foundry.documents.Actor,MOD,GothicSheet,{
    label:'Galactic Warfare · Готический лист (совместимый)',types:allowed,makeDefault:true,canBeDefault:true
  });
  registerNpc();
  console.info(`${MOD} | Готический лист зарегистрирован по умолчанию для: ${allowed.join(', ')}`);
});

Hooks.once('ready',()=>{
  const mod=game.koronus.character;if(!mod)return;
  mod.api={
    open(actorOrId) {
      const actor=typeof actorOrId==='string'?game.actors.get(actorOrId):actorOrId;
      if(!actor) return ui.notifications.warn('Персонаж не найден.');
      if(!actor.testUserPermission(game.user,'OBSERVER')) return ui.notifications.warn('Нет доступа к этому персонажу.');
      if(!GothicSheet) return ui.notifications.warn('Этот модуль работает только с системой Rogue Trader.');
      new ((actor.type==='npc'&&NpcSheet)||GothicSheet)({document:actor}).render({force:true});
    }
  };
});

// Optional easy launch from older system's actor sheets; no patches to game rules.
function injectOpenButton(app,root) {
  if(!GothicSheet||app instanceof GothicSheet)return;
  const actor=app.actor||app.document||app.object;
  if(!['acolyte','npc'].includes(actor?.type)||actor.documentName!=='Actor'||!actor.testUserPermission?.(game.user,'OBSERVER'))return;
  const el=root?.jquery?root[0]:root?.element??root;
  const header=(el?.matches?.('.window-app,.application')?el:el?.closest?.('.window-app,.application'))?.querySelector?.('.window-header');
  if(!header || header.querySelector('[data-gwcs-open]'))return;
  const btn=document.createElement('button');
  btn.type='button';btn.className='gwcs-open-button';btn.dataset.gwcsOpen='true';
  btn.title='Открыть альтернативный готический лист';btn.innerHTML='<i class="fa-solid fa-crown"></i>';
  btn.addEventListener('click',()=>new GothicSheet({document:actor}).render({force:true}));
  header.insertBefore(btn,header.querySelector('.header-button.close,.window-close')||null);
}
Hooks.on('renderActorSheet',(app,html)=>injectOpenButton(app,html));
Hooks.on('renderActorSheetV2',(app,html)=>injectOpenButton(app,html));


/** Выбранный на этом компьютере вид фигурки. */
/** Исходные данные для фигурки: броня, раны, состояния, страх, оружие в руках. */
/** Оружие для фигурки: сколько рук занимает (как в бою) и откуда оно встроено. Встроенное рук не занимает. */
function figureWeapons(actor,combat){
  let ctx={};try{ctx=attackGearContext(actor);}catch{}
  return (combat.weapons||[]).map(w=>{
    let hands=1;try{hands=handsRequired(w,ctx);}catch{}
    const source=hands>0?'':w.natural?'природное':w.cyberSource?'имплантат':w.mountedTo?'на имплантате':'встроено';
    return {name:w.name,kind:w.kind,equipped:!!w.equipped,carried:w.carried,heldHand:w.heldHand,ammo:w.ammo,ammoMax:w.ammoMax,hands,source};
  });
}
function figureInput(actor,combat,{armorViews,armorLevels,toughnessBonus,healthPercent,hp,max,fatigue}){
  let conditions=[];
  try{conditions=Object.keys(CONDITIONS).filter(id=>hasCondition(actor,id));}catch(error){console.error('koronus | состояния для фигурки',error);}
  return {zones:armorViews,levels:armorLevels,toughnessBonus,field:combat.field,healthPercent,wounds:{value:hp,max},
    history:actor.getFlag(MOD,'hitHistory')||[],conditions,bleeding:!!actor.getFlag(MOD,'bleeding'),bleedingDead:!!actor.getFlag(MOD,'bleedingDead'),
    fatigue:Number(fatigue)||0,fear:fearStates(actor),woundLabel:woundCategoryLabel(actor),
    weapons:figureWeapons(actor,combat)};
}
/** Фигурка справа: значки всех эффектов надетого снаряжения, имплантов и оружия в руках. Ошибка здесь не ломает лист. */
function statusFigureWithMarks(actor,combat,svg,{overlay=true}={}){
  try{
    const fx=allEquipmentEffects(actor);
    const armor=wornArmorItems(actor).filter(i=>i.equipped&&ARMOR_PROFILES[i.profileId]).map(i=>({name:i.name||ARMOR_PROFILES[i.profileId].name,zones:ARMOR_PROFILES[i.profileId].zones,rating:wornArmorRating(i),equipped:true}));
    const marks=equipmentMarks({effects:fx.effects,trace:fx.trace,gear:equipmentItems(actor),armor,implants:actorImplants(actor),weapons:figureWeapons(actor,combat)});
    const fig=figureWithMarks(svg,marks,{overlay}),dmg=Object.entries(actor.getFlag('koronus','statDamage')||{}).filter(([,v])=>Number(v)>0);
    if(dmg.length)fig.legend+=`<div class="kor-stat-damage"><b>Урон характеристикам</b> ${dmg.map(([k,v])=>`${STAT_NAMES_RU[k]||k} −${v}`).join(', ')} <button type="button" data-action="gwStatDamage" title="Изменить или снять урон (лечение, отдых)"><i class="fa-solid fa-kit-medical"></i></button></div>`;
    return fig;
  }catch(error){console.error('koronus | эффекты на фигурке',error);return {figure:svg,legend:''};}
}

const STAT_NAMES_RU={ws:'НББ',bs:'НСБ',s:'Сила',t:'Выносливость',ag:'Ловкость',int:'Интеллект',per:'Восприятие',wp:'Сила воли',fel:'Общительность'};

const TALENT_STATUS_ICON={auto:'fa-circle-check',partial:'fa-circle-half-stroke',pending:'fa-book-open'};
const TALENT_STATUS_HINT={auto:'Система применяет сама — ничего нажимать не нужно, кроме указанного выбора.',partial:'Часть работает сама, остальное — напомните ведущему.',pending:'Система не применяет. Помните о таланте и скажите ведущему, когда он срабатывает.'};
function talentStatusViews(list){
  const order={pending:0,partial:1,auto:2};
  return list.map(t=>{const c=coverageFor(t.name);return {...t,icon:talentIcon(t.name),status:c.status,statusText:statusLabel[c.status],statusIcon:TALENT_STATUS_ICON[c.status],statusDetail:c.status==='pending'?'Система этот талант не применяет — действует по описанию ниже.':c.detail,statusHint:TALENT_STATUS_HINT[c.status],openByDefault:c.status!=='auto',showRank:Number(t.rank)>1};})
    .sort((a,b)=>order[a.status]-order[b.status]||String(a.name).localeCompare(String(b.name),'ru'));
}
function talentLegend(){return ['auto','partial','pending'].map(k=>({key:k,label:statusLabel[k],icon:TALENT_STATUS_ICON[k],hint:TALENT_STATUS_HINT[k]}));}

function woundCategoryLabel(actor){try{const st=woundState(actor,healStat(actor,'t').bonus);const l=CATEGORY_LABEL[st.category];return st.treatAs!==st.category?`${l} · лечится как легко`:l[0].toUpperCase()+l.slice(1);}catch{return 'Состояние';}}

function companionView(actor){
  try{
    const list=companionsOf(actor).map(a=>({id:a.id,name:a.name,img:a.img,label:COMPANIONS[companionInfo(a).key]?.label||'Спутник',wounds:`${a.system?.wounds?.value??0}/${a.system?.wounds?.max??0}`}));
    const can=Object.keys(COMPANIONS).some(k=>companionAllowance(actor,k).allowed);
    return {companions:list,canCompanion:can,hasCompanions:list.length>0||can};
  }catch{return {companions:[],canCompanion:false,hasCompanions:false};}
}

registerNpcHooks();
