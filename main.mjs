import './core/parts.mjs';
import './talents/runtime.mjs';
import {personalInitiative} from './talents/initiative.mjs';
import {psyRatingBonus} from './talents/alt-ranks.mjs';
import {talentRank} from './talents/model.mjs';
import {applyOriginDerived} from './origins/runtime.mjs';
import './combat/hud.mjs';
import './gm/ui.mjs';
import './psychic/runtime.mjs';
import './psychic/astropath-space.mjs';
import './origins/career-advances-ui.mjs';
import './play/mode.mjs';
import './play/ui.mjs';
import './defenses/armor-runtime.mjs';
import {migrateInventory} from './features/migrations.mjs';
import './cyber/runtime.mjs';
import {characterActors} from './features/model.mjs';
import './core/talents.mjs';
import {createExample} from './core/example.mjs';
import {actorTypes,itemTypes,records,explorer} from './core/catalog.mjs';
import {RecordActorSheet,RecordItemSheet} from './core/sheets.mjs';
import {acquisition} from './core/actions.mjs';
import './core/bootstrap.mjs';
import './factions/scripts/main.mjs';
import './battle/scripts/main.mjs';
import './space/panel.mjs';
import './strategy/panel.mjs';
import './character/scripts/main.mjs';
import './ui/controls.mjs';
import './ui/initiative-bar.mjs';
import './i18n/translator.mjs';
import './ui/chat-look.mjs';
import './gm/automation.mjs';
import {registerSuppression} from './combat/suppression.mjs';
import {registerHealing} from './character/healing.mjs';
import {registerSession} from './talents/session.mjs';
import {registerCompanions} from './character/companions.mjs';
import {registerTau} from './talents/tau.mjs';
Hooks.once('init',()=>{registerSuppression();registerHealing();registerSession();registerCompanions();registerTau();});

function field(value,key){
 const F=foundry.data.fields;
 if(Array.isArray(value))return new F.ArrayField(new F.StringField(),{initial:()=>[...value]});
 if(typeof value==='object')return new F.SchemaField(Object.fromEntries(Object.entries(value).map(([k,v])=>[k,field(v,k)])));
 if(typeof value==='boolean')return new F.BooleanField({initial:value});
 if(typeof value==='number'){
  const options={initial:value,integer:true,nullable:false};
  if(['size','strength','required'].includes(key))options.min=1;
  if(key==='size')options.max=10;
  if(['points','power','space','shields','armor','rating','max','used','range','crit'].includes(key))options.min=0;
  return new F.NumberField(options);
 }
 return new F.StringField({initial:value,blank:true});
}
function model(type){
 return class extends foundry.abstract.TypeDataModel{
  static defineSchema(){
   const data=records[type]?Object.fromEntries(Object.entries(records[type]).map(([k,v])=>[k,v[1]])):explorer();
   return Object.fromEntries(Object.entries(data).map(([k,v])=>[k,field(v,k)]));
  }
 };
}
Hooks.once('init',()=>{if(CONFIG.time){CONFIG.time.roundTime=6;CONFIG.time.turnTime=0;}for(const [i,value]of [1,4,7].entries())game.settings.register('koronus','armorVisualLevel'+i,{name:'Броня: визуальный уровень '+(i+1)+' от ОБ',hint:'Меняет только отображение пластин. Интервалы должны возрастать.',scope:'world',config:true,type:Number,default:value,range:{min:1,max:30,step:1}});
 Object.assign(game.koronus,{acquisition,createExample,
  openRecord:actor=>new RecordActorSheet({document:actor}).render({force:true})});
 for(const [kind,types] of Object.entries({Actor:actorTypes,Item:itemTypes})){
  for(const type of Object.keys(types))CONFIG[kind].dataModels[type]=model(type);
 }
 const registry=foundry.applications.apps.DocumentSheetConfig;
 registry.registerSheet(foundry.documents.Actor,'koronus',RecordActorSheet,{types:Object.keys(actorTypes).filter(t=>!['acolyte','npc'].includes(t)),label:'Коронус · запись',makeDefault:true});
 registry.registerSheet(foundry.documents.Item,'koronus',RecordItemSheet,{types:Object.keys(itemTypes),label:'Коронус · предмет',makeDefault:true});
 class KoronusActor extends foundry.documents.Actor{
  prepareDerivedData(){
   super.prepareDerivedData();
   applyOriginDerived(this);
   if(this.system.psy)this.system.psy.rating=Math.min(10,Math.max(Number(this._source?.system?.psy?.rating??this.system.psy.rating),talentRank(this,'Пси-рейтинг'))+psyRatingBonus(this));
  }
  getRollData(){
   const data=super.getRollData(),ag=this.system.characteristics?.agility;
   return {...data,initiativeBonus:ag?personalInitiative(this):this.type==='voidship'?Math.floor(this.system.detection/10)+voidshipRelationInitiative(this):0};
  }
 }
 CONFIG.Actor.documentClass=KoronusActor;
 CONFIG.Combat.initiative={formula:'1d10 + @initiativeBonus',decimals:0};
});



Hooks.once('ready',()=>{if(game.users.activeGM?.id===game.user.id)for(const actor of characterActors())migrateInventory(actor).catch(e=>console.error('Коронус | миграция инвентаря',e));});

/** Корабли династии с Великим астропатическим хором (+3): +1 к инициативе. */
function voidshipRelationInitiative(actor){
 try{const st=actor.getFlag('koronus','spaceShip'),j=st?.journalId&&game.journal.get(st.journalId);return j?Number(j.getFlag('koronus','data')?.relations?.astropaths?.level)>=3?1:0:0;}catch{return 0;}
}
// Папки: всё, что создаёт система, — под «Коронус». Раскладка уже созданного — один раз у ведущего; повтор — game.koronus.sortFolders().
Hooks.once('init',()=>{game.settings.register('koronus','foldersSorted',{scope:'world',config:false,type:Number,default:0});});
Hooks.once('ready',async()=>{
  const {sortExisting}=await import('./core/folders.mjs');
  game.koronus??={};game.koronus.sortFolders=async()=>{const n=await sortExisting();ui.notifications?.info(`Коронус: разложено по папкам — ${n}.`);return n;};
  if(game.users.activeGM?.id!==game.user.id||game.settings.get('koronus','foldersSorted')>=1)return;
  try{const n=await sortExisting();await game.settings.set('koronus','foldersSorted',1);if(n)ui.notifications?.info(`Коронус: разложено по папкам — ${n}.`);}catch(e){console.error('Коронус | папки',e);}
});
// Единый стиль жетонов (0.80): старые спутники со значками-заглушками получают новые картинки. Один раз у ведущего, повторно безопасно.
Hooks.once('ready',async()=>{
  if(game.users.activeGM?.id!==game.user.id)return;
  try{const {upgradeArt}=await import('./core/art-upgrade.mjs');const n=await upgradeArt();if(n)ui.notifications?.info(`Коронус: новые жетоны у спутников — ${n}.`);}catch(e){console.error('Коронус | жетоны',e);}
});
