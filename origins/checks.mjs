import {xenosCheckOptions} from './xenos.mjs';
import {owCheckOptions} from './only-war-checks.mjs';
import {stormCheckOptions} from './storm-checks.mjs';
import {mutationCheckOptions} from '../mutations/model.mjs';
import {corruptionCheckOptions} from '../corruption/effects.mjs';
import {originEffects,confirmedOriginChoice} from './catalog.mjs';
import {talentCheckOptions} from '../talents/check-options.mjs';

const SOCIAL_SKILLS=new Set(['barter','charm','command','commerce','deceive','inquiry','interrogation','intimidate']);
const social=q=>q.social===true||SOCIAL_SKILLS.has(q.skill)||(!q.skill&&q.stat==='fel');
const fellowship=q=>q.stat==='fel';
const option=(id,label,value)=>({id,label,value});

/** Questions about the fiction are offered only to a character who owns the rule. */
export function originCheckOptions(actor,q={}){
  const home=confirmedOriginChoice(actor,'homeWorld'),lure=confirmedOriginChoice(actor,'lureOfTheVoid');
  const trial=confirmedOriginChoice(actor,'trialsAndTravails');
  const path=actor?.getFlag?.('koronus','originSelections')?.lureOfTheVoid?.path;
  const choices=[...talentCheckOptions(actor,q),...xenosCheckOptions(actor,q),...owCheckOptions(actor,q),...stormCheckOptions(actor,q),...corruptionCheckOptions(actor,q),...mutationCheckOptions(actor,q,originEffects(actor).mutations)];
  if(social(q)){
    if(home==='Мир смерти')choices.push(option('formal','Параноик: официальная обстановка',-10));
    if(home==='Аристократия'){
      choices.push(option('formal','Этикет: официальная обстановка',10));
      choices.push(option('authority','Этикет: общение с властями',10));
    }
    if(lure==='Зов долга'&&path==='throne')choices.push(option('nonImperial','Долг перед Троном: чужаки, предатели или неимперцы',-10));
    if(lure==='Избрание судьбой'&&path==='xenophile')choices.push(option('xenoCulture','Ксенофил: общение с чуждой расой или культурой',10));
    if(trial==='Печать войны')choices.push(option('warEnemy','Печать войны: общение с врагом той войны',-10));
    if(trial==='Потеря корабля')choices.push(option('knowsShipLoss','Потеря корабля: собеседник-пустотник знает о прошлом',-5));
  }
  if(fellowship(q)){
    if(home==='Пустота')choices.push(option('nonVoidborn','Зловещий: собеседник рождён не в пустоте',-5));
    if(home==='Мир-кузница')choices.push(option('forgeEcclesiarchy','Чуждый культу: официальное общение с Экклезиархией',-5));
  }
  const career=confirmedOriginChoice(actor,'career'),careerSel=actor?.getFlag?.('koronus','originSelections')?.career||{};
  if(career==='Пустотный волк'){
    if(careerSel.master==='helm'&&q.skill==='pilot')choices.push(option('shipManoeuvre','Мастер-рулевой: манёвр звёздного корабля (переброс провала)',0));
    if(careerSel.master==='pilot'&&q.skill==='pilot')choices.push(option('smallCraft','Мастер-пилот: малое судно (переброс провала)',0));
    if(careerSel.master==='gun'&&q.stat==='bs'&&!q.skill)choices.push(option('shipShooting','Мастер-канонир: стрельба звёздного корабля (переброс провала)',0));
    if(careerSel.master==='augur'&&['awareness','scrutiny'].includes(q.skill))choices.push(option('shipDetection','Мастер авгуров: обнаружение на борту корабля (переброс провала)',0));
  }
  if(career==='Навигатор'){
    if(careerSel.house==='nomad'&&(social(q)||fellowship(q)))choices.push(option('planetLocals','Презрение к наземникам: общение с местными на планете',-10));
    if(careerSel.house==='magisterial'&&social(q))choices.push(option('imperialNobility','Великая родословная: имперская знать',10));
    if(careerSel.house==='renegade'&&social(q))choices.push(option('imperialAgency','Отступники: имперское ведомство',-10));
  }
  if(home==='Мир-улей'&&q.stat==='int')choices.push(option('abnormalPlace','Дитя улья: место без потолков, электричества и производства',-5));
  if(home==='Мир-кузница'&&q.stat==='int')choices.push(option('imperialCreed','Чуждый культу: проверка знания Имперской веры',-10));
  if(lure==='Избрание судьбой'&&path==='xenophile'&&q.stat==='wp')choices.push(option('xenoArtifactOrPsy','Ксенофил: чуждый артефакт или психосила',-5));
  return choices;
}

/** Book modifiers that can be computed from the declared check and its context. */
export function originCheckEffects(actor,q={}){
  const home=confirmedOriginChoice(actor,'homeWorld');
  const effects=[];
  const add=(name,value)=>effects.push({type:'modifier',stat:q.stat,skill:q.skill,value,source:'origin',sourceName:name,definitionId:`origin:${name}:${effects.length}`,stackableWithOthers:true});
  if(home==='Мир смерти'){
    if(['fear','shock','pinning'].includes(q.purpose))add('Мир смерти · Выживший',10);
    if(social(q)&&q.formal)add('Мир смерти · Параноик',-10);
  }
  if(home==='Пустота'&&fellowship(q)&&q.nonVoidborn)add('Пустота · Зловещий',-5);
  if(home==='Мир-кузница'){
    if(q.imperialCreed&&q.stat==='int')add('Мир-кузница · Чуждый культу',-10);
    if(fellowship(q)&&q.forgeEcclesiarchy)add('Мир-кузница · Чуждый культу',-5);
  }
  if(home==='Мир-улей'){
    if(q.skill==='survival')add('Мир-улей · Дитя улья',-10);
    if(q.stat==='int'&&q.abnormalPlace)add('Мир-улей · Дитя улья',-5);
  }
  if(home==='Имперский мир'&&q.skill==='forbiddenLore')add('Имперский мир · Блаженное неведение',-5);
  if(home==='Аристократия'&&social(q)&&(q.formal||q.authority))add('Аристократия · Этикет',10);
  const lure=confirmedOriginChoice(actor,'lureOfTheVoid'),path=actor?.getFlag?.('koronus','originSelections')?.lureOfTheVoid?.path;
  if(lure==='Зов долга'&&path==='throne'&&social(q)&&q.nonImperial)add('Зов долга · Трон',-10);
  if(lure==='Избрание судьбой'&&path==='xenophile'){
    if(social(q)&&q.xenoCulture)add('Избрание судьбой · Ксенофил',10);
    if(q.stat==='wp'&&q.xenoArtifactOrPsy)add('Избрание судьбой · Ксенофил',-5);
  }
  const trial=confirmedOriginChoice(actor,'trialsAndTravails');
  if(trial==='Печать войны'&&social(q)&&q.warEnemy)add('Печать войны · Лицо врага',-10);
  if(trial==='Потеря корабля'&&social(q)&&q.knowsShipLoss)add('Потеря корабля · Дурные знамения',-5);
  const career=confirmedOriginChoice(actor,'career'),careerSel=actor?.getFlag?.('koronus','originSelections')?.career||{};
  const reroll=name=>effects.push({type:'reroll',stat:q.stat,source:'origin',sourceName:name,definitionId:`origin:${name}`,stackableWithOthers:true});
  if(career==='Пустотный волк'){
    if(careerSel.master==='helm'&&q.skill==='pilot'&&q.shipManoeuvre)reroll('Мастер-рулевой');
    if(careerSel.master==='pilot'&&q.skill==='pilot'&&q.smallCraft)reroll('Мастер-пилот');
    if(careerSel.master==='gun'&&q.stat==='bs'&&q.shipShooting)reroll('Мастер-канонир');
    if(careerSel.master==='augur'&&['awareness','scrutiny'].includes(q.skill)&&q.shipDetection)reroll('Мастер авгуров');
  }
  if(career==='Навигатор'){
    if(careerSel.house==='nomad'&&(social(q)||fellowship(q))&&q.planetLocals)add('Странствующий дом · Презрение к наземникам',-10);
    if(careerSel.house==='magisterial'&&social(q)&&q.imperialNobility)add('Властвующий дом · Великая родословная',10);
    if(careerSel.house==='renegade'&&social(q)&&q.imperialAgency)add('Опальный дом · Отступники',-10);
    if(careerSel.house==='shrouded'&&['barter','charm','carouse'].includes(q.skill))add('Таящийся дом · Охотники за наживой',10);
  }
  return effects;
}
