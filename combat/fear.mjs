import {xenosCareer,isOrkCareer} from '../origins/xenos.mjs';
import {insanityPatch} from '../insanity/points.mjs';
import {originEffects} from '../origins/catalog.mjs';
import {navigatorMutations} from '../mutations/model.mjs';
import {createEventLog,registerFeatureAction,serial,record,saveWeapon} from '../weapons/runtime.mjs';
import {effectiveStat,modifiersFor,requireResolved,protectionFor} from '../features/model.mjs';
import {hasTalent} from '../talents/model.mjs';
import {test} from '../core/rules.mjs';
import {turnState,memberFor} from './state.mjs';
import {fearStates,fearTimed,ritualCommunication} from './fear-state.mjs';
import {center,scale,sightBlocked} from '../play/geometry.mjs';
import {npcFearLevel} from '../npc/traits.mjs';
const esc=s=>foundry.utils.escapeHTML(String(s));
export const SHOCK=[
 [20,'startle','Лишь 1 ЧД в следующем ходу.'],[40,'trembling','−10 ко всем тестам до конца сцены или восстановления от шока.'],
 [60,'retreat','Нельзя добровольно приближаться к источнику; −10 ко всем тестам до конца сцены.'],
 [80,'paralysis','Нельзя двигаться и действовать до восстановления; затем −10 до конца сцены.'],
 [100,'panic','Бегство от источника. Если бежать некуда — только частичные действия и −20 ко всем тестам. После ухода от опасности можно оправиться.'],
 [120,'unconscious','Без сознания 1к5 раундов; затем −10 до конца сцены.'],
 [130,'vomiting','Нет действий 1к5 раундов; всё в руках выпадает. Затем лишь 1 ЧД в ход до отдыха.'],
 [140,'mania','Истерическая стрельба или атаки на случайных окружающих до восстановления или потери сознания; цели и вынужденные действия определяет ГМ.'],
 [160,'collapse','Нет действий 1к5+1 раундов; затем −20 до конца сцены.'],
 [170,'stupor','Ступор на 1к5 часов без возможности прийти в себя раньше.'],
 [Infinity,'hallucinations','Острые галлюцинации 2к10 раундов; затем −20 до конца сцены и постоянная потеря 1к10 СВ.']
];
function nextTurn(actor){const combat=game.combat,member=memberFor(combat,actor),index=Array.from(combat?.turns||combat?.combatants||[]).findIndex(c=>c.actor?.uuid===actor.uuid);return `${combat?.id}:${(combat?.round||0)+(index<=(combat?.turn||0)?1:0)}:${member?.id||actor.uuid}`;}
function duration(state,rounds){const combat=game.combat;if(combat?.started){state.combatId=combat.id;state.untilRound=combat.round+rounds;state.untilTurn=combat.turn||0;}else state.untilTime=(Number(game.time?.worldTime)||0)+rounds*6;}
export async function fearTest(actor,{level=1,sourceKey,sourceToken,xenos=false,combat=game.combat?.started}={},log=createEventLog()){
 level=Math.max(1,Math.min(4,Number(level)||1));
 if(xenos&&level<=2&&hasTalent(actor,'Знакомство с ксеносами')){log.lines.push(`${actor.name}: Знакомство с ксеносами — иммунитет к Страху (${level}) от ксеноса.`);return log;}
 if(protectionFor(actor,'fear')||hasTalent(actor,'Бесстрашие')||!isOrkCareer(xenosCareer(actor))&&Math.floor((Number(actor.system.insanity)||0)/10)>=2*level){log.lines.push(`${actor.name}: невосприимчивость к страху ${level}.`);return log;}
 const {mercenaryBase}=await import('../talents/expansion.mjs'),wpValue=effectiveStat(actor,'wp').value,pfBase=mercenaryBase(actor,wpValue);
 if(pfBase)log.lines.push(`Наёмник: вместо Силы воли (${wpValue}) используется уровень дохода ${pfBase}.`);
 const penalty=-(level-1)*10,target=(pfBase??wpValue)+requireResolved(modifiersFor(actor,{stat:'wp',purpose:'fear',hazard:'fear'})).value+penalty;
 let die=await log.roll('1d100'),result=test(die.total,target);
 if(!result.success&&hasTalent(actor,'Непоколебимая вера')){log.lines.push(`Непоколебимая вера: переброс ${die.total}/${target}.`);die=await log.roll('1d100');result=test(die.total,target);}
 if(!result.success){const {nannyGrabLine}=await import('../character/companions.mjs');const line=nannyGrabLine(actor);if(line)log.lines.push(line);}
 log.lines.push(`${actor.name}: Страх (${level}), СВ ${die.total}/${target} — ${result.success?'успех':'провал'}, ${result.degrees} степ.`);
 if(result.success)return log;
 const state={id:sourceKey||`fear-${Date.now()}`,sourceToken,sourceKey,combatId:game.combat?.id,recovered:false,penalty:0};
 let insanity=0;
 if(!combat){state.mode='nervous';state.penalty=-10;if(result.degrees>=3)insanity=(await log.roll('1d5')).total;}
 else{
  const shock=(await log.roll('1d100')).total+10*result.degrees,row=SHOCK.find(([max])=>shock<=max);
  state.mode=row[1];state.description=row[2];state.shock=shock;
  state.recoverable=['trembling','paralysis','panic','mania'].includes(state.mode);state.recoverTurn=nextTurn(actor);
  log.lines.push(`Шок ${shock}: ${row[2]}`);
  if(state.mode==='startle')state.halfTurn=nextTurn(actor);
  if(['trembling','retreat','paralysis','unconscious'].includes(state.mode))state.penalty=-10;
  if(state.mode==='retreat')insanity=1;
  if(['paralysis','panic','unconscious','vomiting','mania'].includes(state.mode))insanity=(await log.roll('1d5')).total;
  if(state.mode==='paralysis'){state.penalty=0;state.aftermath=-10;}
  if(['unconscious','vomiting'].includes(state.mode))duration(state,(await log.roll('1d5')).total);
  if(state.mode==='collapse'){duration(state,(await log.roll('1d5')).total+1);insanity=(await log.roll('1d5')).total+1;state.penalty=-20;}
  if(state.mode==='stupor'){state.untilTime=(Number(game.time?.worldTime)||0)+(await log.roll('1d5')).total*3600;insanity=(await log.roll('1d10')).total;}
  if(state.mode==='hallucinations'){
   duration(state,(await log.roll('2d10')).total);insanity=(await log.roll('2d10')).total;state.penalty=-20;
   const loss=(await log.roll('1d10')).total;await actor.update({'system.characteristics.willpower.modifier':(Number(actor.system.characteristics.willpower.modifier)||0)-loss});log.lines.push(`Постоянная потеря СВ: ${loss}.`);
  }
  if(state.mode==='vomiting')for(const w of record(actor).weapons.filter(w=>w.equipped))await saveWeapon(actor,{...w,equipped:false,carried:false});
 }
 if(insanity){await actor.update(insanityPatch(actor,insanity));log.lines.push(`Безумие: +${insanity}.`);}
 await actor.setFlag('koronus','fearStates',[...fearStates(actor).filter(s=>s.id!==state.id),state]);return log;
}
export async function fearAction(actor,c,event,author){
 const log=createEventLog(),states=fearStates(actor);
 if(c.operation==='forcedAttack'){
  if(!author?.isGM||!states.some(s=>!s.recovered&&['mania','hallucinations'].includes(s.mode)))throw Error('Вынужденную атаку в этом состоянии назначает ведущий.');
  const weapon=record(actor).weapons.find(w=>w.id===c.weaponId);if(!weapon)throw Error('Выберите оружие.');
  return (await import('../weapons/runtime.mjs')).execute(actor,weapon,'attack',{...c,autoReaction:true,defense:'none'},event,{forced:true});
 }
 if(c.operation==='trapped'){
  if(!author?.isGM)throw Error('Отсутствие пути бегства подтверждает ведущий.');
  for(const state of states)if(state.mode==='panic'&&!state.recovered){state.trapped=!state.trapped;state.penalty=state.trapped?-20:0;}
  await actor.setFlag('koronus','fearStates',states);log.lines.push('Ведущий изменил возможность бегства; ограничения обновлены.');return log;
 }
 if(c.operation==='sceneEnd'||c.operation==='rest'){
  if(!author?.isGM)throw Error('Завершение сцены или отдыха подтверждает ведущий.');
  const keep=states.filter(s=>fearTimed(s)||s.mode==='vomiting'&&c.operation!=='rest');
  await actor.setFlag('koronus','fearStates',keep);log.lines.push(c.operation==='rest'?'Отдых завершён; последствия шока сняты.':'Сцена завершена; завершившиеся последствия шока сняты.');return log;
 }
 const state=states.find(s=>s.id===c.id);if(!state||state.recovered||!state.recoverable)throw Error('От этого эффекта нельзя оправиться таким тестом.');
 const turn=turnState(actor,game.combat).turn;
 if(game.combat?.started&&(game.combat.combatant?.actor?.uuid!==actor.uuid||state.lastRecoveryTurn===turn||state.recoverTurn!==turn&&state.lastRecoveryTurn==null&&Number(state.recoverTurn?.split(':')[1])>Number(turn.split(':')[1])))throw Error('Проверка восстановления доступна один раз в начале своего следующего хода.');
 if(state.mode==='panic'&&!author?.isGM){
  const source=state.sourceToken?await fromUuid(state.sourceToken):null;
  const token=actor.token||actor.getActiveTokens?.()[0]?.document;
  const danger=source&&token&&(state.sourceKey?.startsWith('mutation:')?!sightBlocked(token,source):Math.hypot(center(source).x-center(token).x,center(source).y-center(token).y)<=50*scale(source.parent));
  if(danger)throw Error('Сначала уйдите от источника опасности; ведущий может подтвердить безопасное место.');
 }
 const target=effectiveStat(actor,'wp').value+requireResolved(modifiersFor(actor,{stat:'wp',purpose:'shockRecovery'})).value,die=await log.roll('1d100'),result=test(die.total,target);
 state.lastRecoveryTurn=turn;if(result.success)state.recovered=true;
 await actor.setFlag('koronus','fearStates',states);log.lines.push(`Оправиться от шока: СВ ${die.total}/${target} — ${result.success?'взял себя в руки':'шок сохраняется'}.`);return log;
}
registerFeatureAction('combat:fear',fearAction,{preflight:()=>{}});
export function human(actor){return actor?.type==='acolyte'&&!xenosCareer(actor)||actor?.type==='npc'&&actor.getFlag('koronus','ritualHuman')===true;}
export async function refreshRiteFear(scene){
 for(const source of scene.tokens||[]){
  const rite=source.actor?.getFlag?.('koronus','riteFear');if(!rite?.active||rite.sceneId!==scene.id)continue;
  const key=`${source.actor.uuid}:${rite.templateId||rite.startedAt}`;
  for(const token of scene.tokens||[]){
   const actor=token.actor;if(!human(actor)||actor.uuid===source.actor.uuid||Math.hypot(center(token).x-center(source).x,center(token).y-center(source).y)>50*scale(scene))continue;
   const seen=actor.getFlag('koronus','riteFearSeen')||[];if(seen.includes(key))continue;
   const log=await fearTest(actor,{level:1,sourceKey:key,sourceToken:source.uuid});
   await actor.setFlag('koronus','riteFearSeen',[...seen,key].slice(-100));
   await ChatMessage.create({speaker:ChatMessage.getSpeaker({actor}),rolls:log.rolls,content:`<section class="gwcs-chat"><h3>Ритуал страха</h3>${log.lines.map(line=>`<p>${esc(line)}</p>`).join('')}</section>`});
  }
 }
}
Hooks.on('updateToken',(token,changes)=>{if(game.users.activeGM?.id===game.user?.id&&('x' in changes||'y' in changes))void serial(async()=>{await refreshRiteFear(token.parent);await refreshMutationFear(token.parent);}).catch(console.error);});
Hooks.on('updateCombat',(combat,changes)=>{
 if(game.users.activeGM?.id!==game.user?.id||!('round' in changes||'turn' in changes))return;
 void serial(async()=>{
  const actor=combat.combatant?.actor;if(!actor)return;
  for(const state of fearStates(actor).filter(s=>s.recoverable&&!s.recovered&&s.lastRecoveryTurn!==turnState(actor,combat).turn)){
   if(state.mode==='panic')continue;
   const log=await fearAction(actor,{id:state.id},'shock-turn',game.user);
   await ChatMessage.create({speaker:ChatMessage.getSpeaker({actor}),rolls:log.rolls,content:log.lines.map(l=>`<p>${esc(l)}</p>`).join('')});
  }
 }).catch(console.error);
});
Hooks.on('preUpdateToken',(token,change,options)=>{
 if(options?.koronusGrappleMove||!('x' in change||'y' in change))return;
 for(const state of fearStates(token.actor).filter(s=>!s.recovered&&['retreat','panic'].includes(s.mode))){
  const source=Array.from(token.parent.tokens||[]).find(t=>t.uuid===state.sourceToken);if(!source)continue;
  const old=Math.hypot(token.x-source.x,token.y-source.y),next=Math.hypot((change.x??token.x)-source.x,(change.y??token.y)-source.y);
  if(next<old-0.1){ui.notifications.warn('Страх: нельзя добровольно приблизиться к источнику.');return false;}
 }
});
Hooks.on('preCreateChatMessage',(document,data)=>{
 const ic=globalThis.CONST?.CHAT_MESSAGE_STYLES?.IC??2;
 if((data.type!==2&&data.style!==ic)||!data.speaker?.actor)return;
 const actor=game.scenes?.get?.(data.speaker.scene)?.tokens?.get?.(data.speaker.token)?.actor||game.actors?.get?.(data.speaker.actor);
 if(ritualCommunication(actor)){ui.notifications.warn('Активный ритуал запрещает общение персонажа. Сначала завершите ритуал.');return false;}
});

export async function refreshMutationFear(scene){
 for(const source of scene.tokens||[]){
  if(!source.actor||source.hidden)continue;
  const names=originEffects(source.actor).mutations,nav=navigatorMutations(source.actor),critical=source.actor.getFlag('koronus','blasphemousFear'),criticalActive=critical&&(game.combat?.started?critical.combatId===game.combat.id&&critical.round===game.combat.round:critical.untilTime>(Number(game.time?.worldTime)||0));
  const npcFear=npcFearLevel(source.actor);
  const level=Math.max(npcFear,names.includes('Гость из кошмара')?3:0,names.includes('Отродье Ада')?2:0,names.includes('Жуткое уродство')||nav.includes('Нечеловеческое лицо')||hasTalent(source.actor,'Живая легенда')?1:0,criticalActive?2:0);
  if(!level)continue;
  const key=`mutation:${source.actor.uuid}:${level}:${game.combat?.id||scene.id}`;
  for(const token of scene.tokens||[]){
   const actor=token.actor;if(!actor||actor.uuid===source.actor.uuid||sightBlocked(token,source))continue;
   // 0.152.0: Страх НПС из книги — тестируют только противники (другая принадлежность токена) без своего Страха не ниже.
   if(npcFear&&level===npcFear&&(token.disposition===source.disposition||npcFearLevel(actor)>=npcFear))continue;
   const seen=actor.getFlag('koronus','riteFearSeen')||[];if(seen.includes(key))continue;
   const log=await fearTest(actor,{level,sourceKey:key,sourceToken:source.uuid,xenos:source.actor.getFlag?.('koronus','xenos')===true});await actor.setFlag('koronus','riteFearSeen',[...seen,key].slice(-100));
   await ChatMessage.create({speaker:ChatMessage.getSpeaker({actor}),rolls:log.rolls,content:`<h3>Страх · ${esc(source.actor.name)}</h3>`+log.lines.map(l=>`<p>${esc(l)}</p>`).join('')});
  }
 }
}
Hooks.on('updateActor',(actor,changes)=>{
 if(game.users.activeGM?.id!==game.user?.id||!Object.keys(changes||{}).some(key=>key.includes('Mutation')||key.includes('mutation')||key.includes('blasphemousFear')))return;
 for(const scene of game.scenes||[])if(Array.from(scene.tokens||[]).some(t=>t.actor?.uuid===actor.uuid))void serial(()=>refreshMutationFear(scene)).catch(console.error);
});

Hooks.on('createToken',token=>{if(game.users.activeGM?.id===game.user?.id)void serial(async()=>{await refreshRiteFear(token.parent);await refreshMutationFear(token.parent);}).catch(console.error);});
Hooks.once('ready',()=>{if(game.users.activeGM?.id===game.user?.id)for(const scene of game.scenes||[])void serial(async()=>{await refreshRiteFear(scene);await refreshMutationFear(scene);}).catch(console.error);});
