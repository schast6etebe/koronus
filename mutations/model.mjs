export const navigatorMutations=actor=>[...new Set((Array.isArray(actor?.getFlag?.('koronus','navigatorMutations'))?actor.getFlag('koronus','navigatorMutations'):[]).map(row=>row.name))];
export function mutationEffects(actor,q={},names=[]){
 const effects=[],params=actor?.getFlag?.('koronus','mutationParameters')||{},nav=navigatorMutations(actor);
 const add=(name,e)=>effects.push({...e,source:'mutation:'+name,sourceName:'Мутация · '+name,definitionId:'mutation:'+name+':'+(e.stat||e.skill||e.type),group:'mutation:'+name});
 const mod=(name,value,skill='*')=>add(name,{type:'modifier',skill,value});
 for(const name of names){
  const p=params[name]||{};
  for(const [stat,value] of Object.entries(p.stats||{}))add(name,{type:'attribute',stat,value});
  for(const stat of p.halfStats||[])add(name,{type:'characteristicMultiplier',stat,value:0.5});
 }
 for(const name of nav){
  const p=params['nav:'+name]||{};
  for(const [stat,value] of Object.entries(p.stats||{}))add(name,{type:'attribute',stat,value});
 }
 if(names.includes('Отродье Ада'))add('Демон',{type:'protection',hazards:['toxic','poison','disease']});
 if(names.includes('Отродье Ада')||names.some(name=>params[name]?.talent==='Потустороннее'))add('Потустороннее',{type:'protection',hazards:['fear','pinned','insanity','mindControl']});
 if(names.includes('Гротеск')&&q.normalHuman&&q.stat==='fel')mod('Гротеск',-20);
 if(names.includes('Гротеск')&&q.skill==='intimidate')mod('Гротеск · запугивание',10,'intimidate');
 if(names.includes('Изуродованные руки')&&q.fineWork)mod('Изуродованные руки · тонкая работа',-20);
 if(names.includes('Ночник')||nav.includes('Глаза чёрные, как пустота'))add('Ночное зрение',{type:'vision',mode:'night',ignoreDarkness:true});
 if(names.includes('Ночник')&&q.mutantBright)mod('Ночник · яркий свет',-10);
 if(names.includes('Ядовитая кровь')&&['poisonResistance','poison'].includes(q.purpose))mod('Ядовитая кровь',20);
 if(names.includes('Нечеловеческая мощь'))add('Нечеловеческая мощь',{type:'bonusMultiplier',stat:'s',value:2});
 if(names.includes('Раздутое тело'))add('Раздутое тело',{type:'bonusMultiplier',stat:'t',value:2});
 if(names.includes('Червь'))add('Червь',{type:'movementMultiplier',value:0.5,roundUp:true});
 if(names.includes('Крылья'))add('Крылья',{type:'flight',agMultiplier:2});
 if(nav.includes('Ненормальная грация')){
  add('Ненормальная грация',{type:'bonusMultiplier',stat:'ag',value:2});
  // Unnatural Agility never increases movement.
  add('Ненормальная грация',{type:'movementMultiplier',value:1});
 }
 if(nav.includes('Иссохшее тело')){
  add('Иссохшее тело',{type:'attribute',stat:'s',value:-10});
  add('Иссохшее тело',{type:'movementMultiplier',value:0.5,roundUp:true});
 }
 if(nav.includes('Перепонки'))add('Перепонки',{type:'attribute',stat:'fel',value:-5});
 if(nav.includes('Раздутое тело'))add('Раздутое тело навигатора',{type:'noRun'});
 if(nav.includes('Пугающая аура')&&q.friendlyInteraction)mod('Пугающая аура',-10);
 if(nav.includes('Пугающая аура')&&(q.skill==='intimidate'||q.causingFear))mod('Пугающая аура · запугивание',10);
 if(q.skill==='climb'||q.purpose==='grapple'){
  if(names.includes('Лишние руки'))mod('Лишние руки',10);
  if(names.includes('Податливость'))mod('Податливость',20);
 }
 if(nav.includes('Многосуставчатые конечности'))add('Многосуставчатые конечности',{type:'basicSkill',skill:'contortionist'});
 if(nav.includes('Раздутое тело'))add('Раздутое тело навигатора',{type:'noRun'});
 return effects;
}
export function mutationCheckOptions(actor,q={},names=[]){
 const options=[],nav=navigatorMutations(actor),add=(id,label,value)=>options.push({id,label,value});
 if(names.includes('Гротеск')&&q.stat==='fel')add('normalHuman','Гротеск: общение с обычным человеком',-20);
 if(names.includes('Ночник'))add('mutantBright','Ночник: яркий свет, глаза и кожа не защищены',-10);
 if(names.includes('Изуродованные руки'))add('fineWork','Изуродованные руки: тонкая работа',-20);
 if(nav.includes('Пугающая аура')&&q.stat==='fel')add('friendlyInteraction','Пугающая аура: дружелюбное взаимодействие',-10);
 return options;
}
