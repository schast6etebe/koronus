import {originEffects} from '../origins/catalog.mjs';
import {navigatorMutations} from './model.mjs';
import {mutationAt} from '../origins/rewards.mjs';
import {navigatorMutationAt} from '../navigator/catalog.mjs';
import {serial,createEventLog,registerFeatureAction} from '../weapons/runtime.mjs';
import {effectiveStat,modifiersFor,requireResolved,protectionFor} from '../features/model.mjs';
import {test} from '../core/rules.mjs';
import {hasCondition} from '../weapons/states.mjs';
import {turnState} from '../combat/state.mjs';
export async function rollMutation(actor,navigator,log,additional=[]){
 const owned=new Set(navigator?navigatorMutations(actor):[...originEffects(actor).mutations,...additional]);
 const incompatible={'Вытянутое тело':['Раздутое тело'],'Иссохшее тело':['Раздутое тело'],'Раздутое тело':['Вытянутое тело','Иссохшее тело']};
 for(let attempt=0;attempt<100;attempt++){
  const die=await log.roll('1d100'),name=navigator?navigatorMutationAt(die.total):mutationAt(die.total)?.name;
  if(!name){log.lines.push(`В переводе таблицы отсутствует ${die.total}; требуется решение ведущего.`);return {name:null,roll:die.total,navigator};}
  if(owned.has(name)||navigator&&incompatible[name]?.some(n=>owned.has(n))){log.lines.push(`Мутация ${die.total} → ${name}: повтор или несовместимость, переброс.`);continue;}
  return {name,roll:die.total,navigator};
 }
 throw Error('Не удалось определить новую совместимую мутацию.');
}
export async function prepareMutations(actor,log=createEventLog()){
 const parameters=structuredClone(actor.getFlag('koronus','mutationParameters')||{});let changed=false;
 const roll=async formula=>(await log.roll(formula)).total;
 for(let pass=0;pass<10;pass++){
  const normal=originEffects(actor).mutations||[],nav=navigatorMutations(actor),list=[...normal.map(name=>({name,key:name})),...nav.map(name=>({name,key:'nav:'+name}))];
  let count=0;
  for(const {name,key} of list){
   if(parameters[key])continue;
   count++;changed=true;const p={stats:{}};
   if(key.startsWith('nav:')){
    if(name==='Вытянутое тело')p.stats.t=-await roll('1d5');
    if(name==='Зубы, острые как иглы')p.stats.fel=-await roll('1d5');
   }else{
    if(name==='Калека')p.stats.ag=-await roll('2d10');
    if(name==='Ядовитая кровь'){p.stats.int=-await roll('1d10');p.stats.t=-await roll('1d10');}
    if(name==='Звероподобие')p.stats.int=-await roll('1d10');
    if(name==='Умственная деградация'){
     p.stats.int=-await roll('1d10');p.stats.fel=-await roll('1d10');
     const die=await roll('1d10');p.talent=die<=3?'Неистовство':die<=7?'Бесстрашие':'Потустороннее';
    }
    if(name==='Отупление'){
     p.halfStats=[];
     for(const stat of ['int','per','wp','fel']){const die=await roll('1d10');if(die<=5)p.stats[stat]=-await roll('1d10');else if(die<=7)p.halfStats.push(stat);else if(die===10)p.stats[stat]=-5;}
     p.insanity=await roll('1d10');
    }
    if(name==='Истерзанное тело'){
     p.children=[];const n=await roll('1d5');
     for(let i=0;i<n;i++){const mutation=await rollMutation(actor,false,log,p.children);if(mutation.name)p.children.push(mutation.name);}
    }
   }
   parameters[key]=p;log.lines.push(`Мутация «${name}»: параметры сохранены${Object.keys(p.stats).length?' · '+Object.entries(p.stats).map(([stat,value])=>stat+' '+value).join(', '):''}${p.talent?' · '+p.talent:''}.`);
  }
  if(!count)break;
  await actor.setFlag('koronus','mutationParameters',parameters);
 }
 return {changed,log};
}
export async function regenerate(actor,c,event){
 const names=originEffects(actor).mutations,nav=navigatorMutations(actor);
 if(!names.includes('Трупоед')&&!nav.includes('Необычайная живучесть'))throw Error('Нет Регенерации.');
 const log=createEventLog();if(hasCondition(actor,'dead'))throw Error('Погибший персонаж не регенерирует.');
 const combat=game.combat,turn=turnState(actor,combat).turn;
 if(!combat?.started||combat.combatant?.actor?.uuid!==actor.uuid)throw Error('Регенерация проверяется в начале своего хода.');
 if(actor.getFlag('koronus','regenerationTurn')===turn)throw Error('Регенерация уже проверена в этом ходу.');
 const target=effectiveStat(actor,'t').value+requireResolved(modifiersFor(actor,{stat:'t',purpose:'regeneration'})).value,die=await log.roll('1d100'),result=test(die.total,target);
 const max=Number(actor.system.wounds.max)||0,current=Number(actor.system.wounds.value)||0;
 await actor.update({'flags.koronus.regenerationTurn':turn,...(result.success?{'system.wounds.value':Math.min(max,current+1)}:{})});
 log.lines.push(`Регенерация: Выносливость ${die.total}/${target} — ${result.success?'восстановлена 1 рана':'рана не восстановлена'}.`);return log;
}
registerFeatureAction('combat:regenerate',regenerate,{preflight:()=>{}});
Hooks.on('updateActor',(actor,changes)=>{
 if(game.users.activeGM?.id!==game.user?.id||!['acolyte','npc'].includes(actor.type))return;
 const keys=Object.keys(changes);if(!keys.some(k=>k.startsWith('flags.koronus.')||k==='flags'||k.startsWith('system.bio')))return;
 void serial(async()=>{
  const {changed,log}=await prepareMutations(actor);if(changed&&log.rolls.length)await ChatMessage.create({speaker:ChatMessage.getSpeaker({actor}),rolls:log.rolls,content:log.lines.map(line=>`<p>${foundry.utils.escapeHTML(line)}</p>`).join('')});
 }).catch(console.error);
});
Hooks.on('updateCombat',(combat,changes)=>{
 if(game.users.activeGM?.id!==game.user?.id||!('round' in changes||'turn' in changes))return;
 const actor=combat.combatant?.actor;if(!actor)return;
 if(!originEffects(actor).mutations.includes('Трупоед')&&!navigatorMutations(actor).includes('Необычайная живучесть'))return;
 void serial(async()=>{if(actor.getFlag('koronus','regenerationTurn')===turnState(actor,combat).turn)return;const log=await regenerate(actor,{},'regeneration');await ChatMessage.create({speaker:ChatMessage.getSpeaker({actor}),rolls:log.rolls,content:log.lines.map(l=>`<p>${foundry.utils.escapeHTML(l)}</p>`).join('')});}).catch(console.error);
});

export async function mutationAction(actor,c,event){
 const log=createEventLog(),names=originEffects(actor).mutations;
 const {spendAction,applyWeaponHit,beginArmorAttack}=await import('../weapons/runtime.mjs');
 const {canAct}=await import('../weapons/states.mjs');canAct(actor);
 if(c.operation==='phase'){
  if(!names.includes('Порождение тьмы'))throw Error('Нет особенности «Фазовое».');
  await spendAction(actor,1,false,false,false,'Фазовое');
  const active=!actor.getFlag('koronus','phased');await actor.setFlag('koronus','phased',active);
  log.lines.push(`Фазовое: персонаж ${active?'стал бестелесным; обычные физические атаки не причиняют урона, обычное оружие персонажа также не поражает материальные цели':'стал телесным'}. Поля Геллера и освящённые преграды определяет ведущий.`);return log;
 }
 if(c.operation==='fly'){
  if(!names.includes('Крылья'))throw Error('Нет крыльев.');
  const units=c.units===2?2:1,speed=2*Math.floor(effectiveStat(actor,'ag').value/10);
  await spendAction(actor,units,false,false,false,'Полёт');log.lines.push(`Летун (${speed}): полёт на ${units===2?speed*2:speed} м; ${units} ЧД. Передвиньте токен с нужной высотой.`);return log;
 }
 if(c.operation==='blood'){
  if(!names.includes('Ядовитая кровь'))throw Error('Нет ядовитой крови.');
  const {nearTarget}=await import('../play/context.mjs');const pair=await nearTarget(actor,c,2),target=pair.target.actor;
  if(protectionFor(target,'toxic')||protectionFor(target,'poison')){log.lines.push(`${target.name}: невосприимчивость к яду.`);return log;}
  const threshold=effectiveStat(target,'t').value+requireResolved(modifiersFor(target,{stat:'t',purpose:'poisonResistance'})).value-10,die=await log.roll('1d100'),result=test(die.total,threshold);
  log.lines.push(`Контакт с ядовитой кровью: ${target.name}, Выносливость ${die.total}/${threshold} — ${result.success?'успех':'провал'}.`);
  if(!result.success){const damage=(await log.roll('1d10')).total;await applyWeaponHit(actor,{id:'blood',name:'Ядовитая кровь',kind:'ranged',damage:'1d10',damageType:'Энергетический',penetration:0,traits:[],quality:'common'},target,'body',{fixedDamage:damage,ignoreArmor:true,ignoreToughness:true,firstAttack:await beginArmorAttack(target,event)},log,event);}
  return log;
 }
 throw Error('Неизвестное действие мутации.');
}
registerFeatureAction('combat:mutation',mutationAction,{preflight:()=>{}});

Hooks.once('ready',()=>{if(game.users.activeGM?.id===game.user?.id)for(const actor of game.actors||[])if(['acolyte','npc'].includes(actor.type))void serial(async()=>{const {changed,log}=await prepareMutations(actor);if(changed&&log.rolls.length)await ChatMessage.create({speaker:ChatMessage.getSpeaker({actor}),rolls:log.rolls,content:log.lines.map(line=>`<p>${foundry.utils.escapeHTML(line)}</p>`).join('')});}).catch(console.error);});
