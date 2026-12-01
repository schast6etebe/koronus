export function malignancies(actor){const history=actor?.getFlag?.('koronus','corruptionChecks')?.history;return (Array.isArray(history)?history:[]).map(row=>row.malignancy?.name).filter(Boolean);}
export function corruptionCheckOptions(actor,q={}){
 const names=malignancies(actor),choices=[];
 if(names.includes('Глаза ночи'))choices.push({id:'malignancyBright',label:'Глаза ночи: яркий свет, глаза не защищены',value:-10});
 if(names.includes('Недоверчивость')&&(q.stat==='fel'||['charm','command','deceive','inquiry','intimidate','barter','commerce'].includes(q.skill)))choices.push({id:'malignancyStranger',label:'Недоверчивость: взаимодействие с незнакомцем',value:-10});
 if(names.includes('Ненормальное отвращение')&&!actor.getFlag('koronus','aversionExposure')?.active)choices.push({id:'malignancyAversion',label:'Ненормальное отвращение: появился раздражитель (сначала тест Выносливости)',value:0});
 return choices;
}
export function corruptionEffects(actor,q={}){
 const names=malignancies(actor),effects=[];
 const add=(name,value,skill='*')=>effects.push({type:'modifier',skill,value,sourceName:name,definitionId:`malignancy:${name}`,group:`malignancy:${name}`});
 if(names.includes('Кожный недуг')&&q.skill==='charm')add('Кожный недуг',-20,'charm');
 if(names.includes('Глаза ночи')&&q.malignancyBright)add('Глаза ночи',-10);
 if(names.includes('Недоверчивость')&&q.malignancyStranger)add('Недоверчивость',-10);
 if(actor.getFlag?.('koronus','aversionExposure')?.failed&&actor.getFlag('koronus','aversionExposure')?.active)add('Ненормальное отвращение',-10);
 if(names.includes('Вкус пепла')&&Number(actor.system.fatigue?.value)>0)add('Вкус пепла · удвоенный штраф усталости',-10);
 return effects;
}
