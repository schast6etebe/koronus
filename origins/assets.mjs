import {stormRolls,stormEffects} from './storm-model.mjs';
import {readCombat,cleanWeapon} from '../character/scripts/combat.mjs';
import {cleanEquipment,toggleFeature} from '../features/model.mjs';
import {FEATURE_BY_ID} from '../features/catalog.mjs';
import {cleanImplant} from '../cyber/model.mjs';
import {IMPLANT_BY_ID,implantDefinition} from '../cyber/catalog.mjs';
import {relicAt} from './rewards.mjs';
import {BOOK_WEAPONS,weaponFromBook} from '../weapons/catalog.mjs';
import {careerGear} from './career-gear.mjs';
import {confirmedOriginChoice} from './catalog.mjs';
import {POWER_BY_ID} from '../psychic/catalog.mjs';
import {ADDITIONAL_EQUIPMENT_BY_ID} from '../equipment/additional-catalog.mjs';

export function withoutOriginAssets(actor,row){
  const data=readCombat(actor.getFlag?.('koronus','combatData'));
  const removedImplants=new Set((data.cyber||[]).filter(item=>item.originRow===row).map(item=>item.id));
  for(const key of ['weapons','gear','cyber','armorItems'])data[key]=(data[key]||[]).filter(item=>item.originRow!==row&&(key!=='weapons'||!removedImplants.has(item.cyberSource)));
  return data;
}

/** Rewards use the same inventories as manually acquired possessions. */
export function withOriginAssets(actor,row){
  const data=withoutOriginAssets(actor,row);
  const id=()=>foundry.utils.randomID(),selections=actor.getFlag('koronus','originSelections')?.[row]||{};
  const value=actor.system.bio?.originPath?.[row]?.value;
  if(row==='lureOfTheVoid'&&((value==='Преступление'&&selections.path==='convicted')||(value==='Фанатизм'&&selections.path==='scars'))){
    const selected=actor.getFlag('koronus','originImplant');
    const profile=IMPLANT_BY_ID[selected?.profileId];
    if(!profile)throw Error('Выберите модель импланта.');
    const implant=cleanImplant({id:id(),name:profile.name,profileId:profile.id,quality:selected.quality||'poor',location:selected.location||'',status:'acquired',installed:false,active:false,parameters:{...selected.parameters},resources:structuredClone(profile.resources||{}),originRow:row,notes:'Получен из происхождения; установка проходит обычные проверки. При смене выбора снимается.'});
    const definition=implantDefinition(implant);
    if(definition)implant.standardFeatures={profileId:definition.id,source:definition.source,effects:definition.effects,schema:1};
    data.cyber.push(implant);
  }
  const stormRelic=stormRolls(actor,row).find(r=>r.type==='relic'&&r.ready);
  if(row==='motivation'&&value==='Гордыня'&&selections.reward==='relic'||stormRelic){
    const relic=relicAt(stormRelic?.result??Number(actor.getFlag('koronus','originRelicRoll')));
    if(!relic)throw Error('Сначала бросьте реликвию.');
    if(relic.kind==='armor')data.armorItems.push({id:id(),originRow:row,profileId:'stormtrooper',quality:'best',carried:true,equipped:false,name:relic.name,parameters:{},notes:'Реликвия происхождения. Эффекты брони действуют после надевания.'});
    if(relic.kind==='weapon'){
      const pistol=relic.max===20;
      const definition=BOOK_WEAPONS.find(w=>w.name===(pistol?'Археотехнический лазпистолет':'Цепной меч гекатской модели'));
      data.weapons.push(cleanWeapon({...weaponFromBook(definition,id()),originRow:row,name:relic.name,quality:'best',notes:pistol?'Профиль археотехнического лазпистолета из таблицы 5-4.':'Профиль цепного меча из таблицы 5-8; отдельный профиль исторического экземпляра книга не даёт.'}));
    }
    if(relic.kind==='gear')data.gear.push(cleanEquipment({id:id(),originRow:row,originRelic:relic.max===60?'seal':'reliquary',name:relic.name,category:'general',weight:null,carried:true,equipped:false,notes:relic.max===60?'При экипировке: +10 к социальным тестам с имперскими гражданами и ведомствами. Вес укажите в параметрах.':'При демонстрации членам Министорума: +20 к социальным тестам. Вес укажите в параметрах.'}));
  }
  if(row==='career')for(const item of careerGear(actor))for(let n=0;n<(item.count||1);n++){
    if(item.kind==='weapon'){
      const definition=BOOK_WEAPONS.find(w=>w.name===item.name);
      if(!definition)throw Error(`Не найден книжный профиль оружия: ${item.name}.`);
      data.weapons.push(cleanWeapon({...weaponFromBook(definition,id()),originRow:row,quality:item.quality,
        name:item.displayName||definition.name,upgrades:item.upgrades||[],...(item.extraTraits?{traits:item.extraTraits}:{}),notes:[definition.notes,'Стартовое оружие карьеры. Экипируйте вручную.'].filter(Boolean).join(' ')}));
    }else if(item.kind==='armor'){
      data.armorItems.push({id:id(),originRow:row,profileId:item.profileId,quality:item.quality,
        name:item.name||'',carried:true,equipped:false,parameters:{},notes:'Стартовая броня карьеры. Наденьте для защиты.'});
    }else if(item.kind==='gear'){
      let gear=cleanEquipment({id:id(),originRow:row,name:item.name,profileId:item.profileId,
        category:item.category,carried:true,equipped:false,active:false,weight:ADDITIONAL_EQUIPMENT_BY_ID[item.profileId]?.weight??null,
        notes:'Стартовое имущество карьеры. Если масса не указана в карточке, впишите её вручную.'});
      if(FEATURE_BY_ID[item.profileId])gear=toggleFeature(gear,item.profileId);
      data.gear.push(gear);
    }
  }
  // 0.134.0: техножрец Only War — два импланта хорошего качества; доктрина «Кибернетические улучшения» — два средних или один хороший.
  const owImplant=(key,quality,note)=>{const profile=IMPLANT_BY_ID[selections[key]];if(!profile)return;
    const implant=cleanImplant({id:id(),name:profile.name,profileId:profile.id,quality,location:profile.location?.[0]||'',status:'installed',installed:true,active:true,
      parameters:profile.sense?{sense:'visual'}:{},resources:structuredClone(profile.resources||{}),originRow:row,notes:note});
    const definition=implantDefinition(implant);
    if(definition)implant.standardFeatures={profileId:definition.id,source:definition.source,effects:definition.effects,schema:1};
    data.cyber.push(implant);};
  if(row==='career'&&value==='Техножрец-машиновед'){
    const miu=IMPLANT_BY_ID.miu;
    if(miu){const implant=cleanImplant({id:id(),name:miu.name,profileId:miu.id,quality:'good',location:miu.location?.[0]||'',status:'installed',installed:true,active:true,parameters:{},resources:structuredClone(miu.resources||{}),originRow:row,notes:'Блок мыслеуправления хорошего качества — по книге техножрец-машиновед начинает с ним (Only War, стр. 93).'});
      const definition=implantDefinition(implant);if(definition)implant.standardFeatures={profileId:definition.id,source:definition.source,effects:definition.effects,schema:1};data.cyber.push(implant);}
    for(const key of ['implant1','implant2'])owImplant(key,'good','Стартовый имплант техножреца (Only War); снимется при отмене специальности.');}
  if(row==='owEquipment'&&value==='Кибернетические улучшения'){if(selections.cy==='one')owImplant('cy1','good','Доктрина «Кибернетические улучшения» (Only War).');else{owImplant('cy1','common','Доктрина «Кибернетические улучшения» (Only War).');owImplant('cy2','common','Доктрина «Кибернетические улучшения» (Only War).');}}
  if(row==='career'&&value==='Эксплоратор')for(const key of ['implant1','implant2']){
    const profile=IMPLANT_BY_ID[selections[key]];
    if(selections[key]==='none')continue;
    if(!profile)throw Error('Выберите стартовые импланты Эксплоратора.');
    const upgrade=selections.implantUpgrade||'';
    const quality=upgrade.startsWith(key)?upgrade.endsWith('Best')?'best':'good':'common';
    const implant=cleanImplant({id:id(),name:profile.name,profileId:profile.id,quality,
      location:profile.location?.[0]||'',status:'installed',installed:true,active:true,
      parameters:profile.sense?{sense:'visual'}:{},resources:structuredClone(profile.resources||{}),originRow:row,
      notes:'Стартовый имплант Эксплоратора; установлен при создании персонажа. Снимется при отмене карьеры.'});
    const definition=implantDefinition(implant);
    if(definition)implant.standardFeatures={profileId:definition.id,source:definition.source,effects:definition.effects,schema:1};
    data.cyber.push(implant);
  }
  return data;
}

/** Starting astropath powers are real items and are removed with the career, not with later purchases. */
export async function syncCareerPowerItems(actor){
  if(!actor?.createEmbeddedDocuments||!actor?.deleteEmbeddedDocuments)return;
  const choices=actor.getFlag?.('koronus','originSelections')?.career||{};
  const desired=new Map();
  const add=(id,row)=>{if(POWER_BY_ID[id])desired.set(id,[...new Set([...(desired.get(id)||[]),row])]);};
  if(confirmedOriginChoice(actor,'career')==='Великий астропат')for(const id of ['astralTelepathy',choices.telepathy1,choices.telepathy2])add(id,'career');
  // «Руководство по персонажам-оркам»: базовый приём дисциплины «Война!».
  if(confirmedOriginChoice(actor,'career')==='Чудила')add('waaaghSurge','career');
  // 0.134.0: стартовые психосилы санкционированного псайкера Only War.
  if(confirmedOriginChoice(actor,'career')==='Санкционированный псайкер')for(const k of ['pw1','pw2','pw3','pw4'])add(choices[k],'career');
  for(const power of stormEffects(actor).powers)add(power.id,power.row);
  const items=Array.from(actor.items||[]),removed=[],kept=new Set();
  for(const item of items.filter(i=>i.type==='psychicpower'&&['career','legacy'].includes(i.getFlag?.('koronus','originRow')))){
    const id=item.getFlag('koronus','psychic')?.powerId,rows=desired.get(id);
    if(!rows?.length||kept.has(id)){removed.push(item.id);continue;}
    kept.add(id);if(item.update)await item.update({'flags.koronus.originRows':rows,'flags.koronus.originRow':rows[0]});
  }
  if(removed.length)await actor.deleteEmbeddedDocuments('Item',removed);
  const current=items.filter(i=>!removed.includes(i.id)).map(i=>i.getFlag?.('koronus','psychic')?.powerId);
  const missing=[...desired.keys()].filter(id=>!current.includes(id));
  if(missing.length)await actor.createEmbeddedDocuments('Item',missing.map(id=>({name:POWER_BY_ID[id].name,type:'psychicpower',flags:{koronus:{originRow:desired.get(id)[0],originRows:desired.get(id),psychic:{powerId:id}}}})));
}
