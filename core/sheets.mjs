import {FEATURE_BY_ID} from '../features/catalog.mjs';
import {openGearFeatures,editEquipment,gearAction} from '../features/ui.mjs';
import {assigned,openTalents,effectLabels} from './talents.mjs';
import {vehicleDamage,pilot,massAttack,generateStats,fear} from './expanded.mjs';
import {award} from './reward.mjs';
import {purchase} from './advance.mjs';
import {records,explorerFields,itemTypes} from './catalog.mjs';
import {colonyProfit} from './rules.mjs';
import {focus,takeHit,fateHeal,crewTest,shipFire} from './actions.mjs';
import {nextStage,procedures} from './voyage.mjs';

const actions={
 endeavour:{award:['Начислить награду династии',award]},
 vehicle:{damage:['Применить попадание',vehicleDamage],pilot:['Манёвр',pilot]},
 acolyte:{generate:['Бросить характеристики',generateStats],fear:['Проверка страха',fear],buy:['Приобрести повышение за опыт',purchase],takeHit:['Применить попадание',takeHit],focus:['Фокус силы',focus],heal:['Исцеление за судьбу',fateHeal]},
 voidship:{fire:['Залп макробатареи',shipFire],crew:['Действие экипажа',crewTest],jump:['Этап варп-перехода',nextStage]},
 colony:{survey:['Этап исследования системы',nextStage]},
 unit:{mass:['Кубики атаки формирования',massAttack],battle:['Открыть панель боя',()=>game.koronus.battle.api.open()]}
};
actions.npc=actions.acolyte;
const allowedItems={voidship:['component','battery'],endeavour:['objective'],acolyte:['talent','trait','psychicpower','navigatorpower','gear']};
allowedItems.npc=allowedItems.acolyte;
const keyInvalid=(key,value)=>key==='size'&&(Number(value)<1||Number(value)>10);
const pathValue=(obj,path)=>path.split('.').reduce((a,k)=>a?.[k],obj);
function fieldsFor(doc){
 const spec=records[doc.type]||Object.fromEntries(Object.entries(explorerFields).map(([k,label])=>[k,[label,0]]));
 return Object.entries(spec).map(([key,[label,initial]])=>({key,label,value:pathValue(['wounds.max','psy.rating'].includes(key)?(doc._source?.system||doc.system):doc.system,key),numeric:typeof initial==='number',long:key==='notes',effects:key==='activation'?Object.entries({passive:'Пассивная / только описание',half:'Активная · 1 ЧД',full:'Активная · 2 ЧД',free:'Активная · свободное действие',reaction:'Активная · реакция'}).map(([id,label])=>({id,label,selected:id===(doc.system.activation||'passive')})):key==='effect'?Object.entries(effectLabels).map(([id,label])=>({id,label,selected:id===doc.system.effect})):null}));
}
function summaries(actor){
 const s=actor.system;
 if(actor.type==='colony')return ['Вклад колонии в фактор прибыли: '+colonyProfit(s.size,s.adjustment)];
 if(actor.type==='endeavour'){
  const points=actor.items.filter(i=>i.type==='objective').reduce((sum,i)=>sum+i.system.points,0);
  return [`Достигнуто ${points} из ${s.required} · ${points>=s.required?'порог достигнут':'осталось '+(s.required-points)}`];
 }
 if(actor.type==='voidship'){
  const c=actor.items.filter(i=>i.type==='component');
  return [`Свободная мощность: ${s.power-c.reduce((n,i)=>n+i.system.power,0)} · свободное место: ${s.space-c.reduce((n,i)=>n+i.system.space,0)}`];
 }
 if(['acolyte','npc'].includes(actor.type)){
  const ag=s.characteristics.agility,b=Math.max(1,Math.floor((ag.base+ag.advance+ag.modifier)/10));
  return [`Опыт к расходованию: ${s.experience.total-s.experience.used}`,`Движение, м: полудействие ${b}, полное ${2*b}, натиск ${3*b}, бег ${6*b}`];
 }
 return [];
}
const mix=Base=>class extends foundry.applications.api.HandlebarsApplicationMixin(Base){
 static DEFAULT_OPTIONS={classes:['kor-record'],position:{width:650,height:700},window:{resizable:true},
   actions:{korGearFeatures:function(){return openGearFeatures(this.document);},korGearEdit:function(){return editEquipment(this.document);},korGearUse:function(){if(this.document.parent)return gearAction(this.document.parent,'item:'+this.document.id,'use');},korTalents:function(){return openTalents(this.document);},save:this.save,act:this.act,add:this.add,open:this.open,remove:this.remove}};
 static PARTS={body:{template:'systems/koronus/core/record.hbs',scrollable:['.kor-body']}};
 async _prepareContext(options){
  const c=await super._prepareContext(options),d=this.document,kind=d.type==='voidship'?'voyage':'survey';
  const log=d.getFlag('koronus',kind)||[];
  return {...c,hasGearUse:d.documentName==='Item'&&d.type==='gear'&&!!d.parent&&(d.getFlag('koronus','equipment')?.features||[]).some(f=>FEATURE_BY_ID[f.id]?.category==='drug'),hasGear:d.documentName==='Item'&&d.type==='gear',hasTalents:['acolyte','npc','unit','vehicle','voidship'].includes(d.type),features:Object.values(assigned(d)),title:d.name,editable:this.isEditable,fields:fieldsFor(d),summary:summaries(d),
   actions:Object.entries(actions[d.type]||{}).map(([id,[label]])=>({id,label})),
   addTypes:(allowedItems[d.type]||[]).map(id=>({id,label:itemTypes[id]})),
   entries:d.items?.contents||[],log,stage:('voidship colony'.split(' ').includes(d.type)?procedures[kind].steps[log.length]||'Цикл завершён':'')};
 }
 static async save(){
  if(!this.isEditable)return;
  const patch={name:this.element.querySelector('[name="recordName"]').value.trim()};
  if(!patch.name)return ui.notifications.warn('Введите название.');
  for(const f of fieldsFor(this.document)){
   const input=this.element.querySelector('[name="field-'+f.key+'"]');
   if(keyInvalid(f.key,input.value))return ui.notifications.warn('Размер колонии должен быть от 1 до 10.');
   if(f.numeric&&(!input.value.trim()||!Number.isSafeInteger(Number(input.value))))return ui.notifications.warn('Введите целое число: '+f.label);
   patch['system.'+f.key]=f.numeric?Number(input.value):input.value;
  }
  try{await this.document.update(patch);}catch(e){ui.notifications.error(e.message);}
 }
 static async act(event,button){
  if(!this.isEditable||this.pendingAction)return;
  this.pendingAction=true;
  try{await actions[this.document.type]?.[button.dataset.id]?.[1](this.document);}
  catch(e){ui.notifications.error(e.message);}finally{this.pendingAction=false;}
 }
 static async add(event,button){
  if(!this.isEditable)return;
  const type=button.dataset.id;if(!allowedItems[this.document.type]?.includes(type))return;
  const [item]=await this.document.createEmbeddedDocuments('Item',[{type,name:itemTypes[type]}]);
  item.sheet.render({force:true});
 }
 static open(event,button){this.document.items.get(button.dataset.id)?.sheet.render({force:true});}
 static async remove(event,button){
  if(!this.isEditable)return;
  const item=this.document.items.get(button.dataset.id);
  if(item&&await foundry.applications.api.DialogV2.confirm({window:{title:'Удалить запись?'},content:foundry.utils.escapeHTML(item.name)}))await item.delete();
 }
};
export class RecordActorSheet extends mix(foundry.applications.sheets.ActorSheetV2){}
export class RecordItemSheet extends mix(foundry.applications.sheets.ItemSheetV2){}


