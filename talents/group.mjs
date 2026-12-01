// Групповые таланты: действуют на союзников рядом или на толпу слушателей.
import {hasTalent,talentEntries} from './model.mjs';
import {currentSession,sessionUsed,markSessionUse} from './session.mjs';

const meters=(scene,a,b)=>{const size=Number(scene?.grid?.size)||100,dist=Number(scene?.grid?.distance)||1;return Math.hypot((a.x||0)-(b.x||0),(a.y||0)-(b.y||0))/size*dist;};
const tokenOf=actor=>actor?.token||actor?.getActiveTokens?.()[0]?.document||Array.from(globalThis.game?.scenes||[]).flatMap(s=>Array.from(s.tokens||[])).find(t=>t.actor?.id===actor?.id);
const isTau=a=>{try{return /тау/i.test(String(a?.getFlag?.('koronus','originSelections')?.career?.career||''))||a?.getFlag?.('koronus','species')==='tau'||/тау/i.test(String(a?.system?.career||''));}catch{return false;}};
async function tauOf(a){try{const {xenosCareer}=await import('../origins/xenos.mjs');return /тау/i.test(String(xenosCareer(a)||''))||isTau(a);}catch{return isTau(a);}}

/** Союзники: отмеченные цели, иначе союзные токены в радиусе. */
export function alliesAround(actor,radius,{limit=Infinity,targets=globalThis.game?.user?.targets}={}){
  const picked=Array.from(targets||[]).map(t=>t.document||t).filter(t=>t.actor&&t.actor.id!==actor.id);
  if(picked.length)return picked.slice(0,limit).map(t=>t.actor);
  const me=tokenOf(actor),scene=me?.parent;if(!scene)return [];
  return Array.from(scene.tokens||[]).filter(t=>t.id!==me.id&&t.actor&&t.disposition===me.disposition&&meters(scene,t,me)<=radius).slice(0,limit).map(t=>t.actor);
}

export const GROUP_ACTIONS={
  'Литания ненависти':{id:'litanyHate',activation:'full',label:'Литания ненависти · тест Обаяния: ваша «Ненависть» передаётся союзникам (по одному за БТов) до конца сессии'},
  'Тактическая гибкость':{id:'tacticalFlex',activation:'half',label:'Тактическая гибкость · раз за сессию: тест Учёного знания — свободное «Отступление» вам и тау в 20 м в этом раунде'},
  'Образец самоотверженности':{id:'followMe',activation:'half',label:'Делай как я · союзные тау в 10 м получают бонус к тому же частичному действию'},
};

export async function runGroupAction(actor,id,log,{featureCheck,spendAction,effectiveStat}){
  const combat=globalThis.game?.combat;
  if(id==='litanyHate'){
    const hates=talentEntries(actor).filter(t=>t.base==='ненависть');
    if(!hates.length)throw Error('Нужен талант «Ненависть».');
    if(combat?.started)await spendAction(actor,2,false,false,false,'Литания ненависти');
    const r=await featureCheck(actor,{skill:'charm',purpose:'talent:litanyHate'},log,{label:'Литания ненависти: Обаяние'});
    if(!r.success){log.lines.push('Литания ненависти: союзники не воодушевлены.');return log;}
    const felb=effectiveStat(actor,'fel').bonus,allies=alliesAround(actor,5,{limit:felb});
    if(!allies.length){log.lines.push('Литания ненависти: рядом нет союзников — отметьте их целями (T).');return log;}
    for(const ally of allies){
      const list=(Array.isArray(ally.getFlag('koronus','borrowedTalents'))?ally.getFlag('koronus','borrowedTalents'):[]).filter(t=>Number(t.session)===currentSession());
      for(const h of hates)if(!talentEntries(ally).some(t=>t.base==='ненависть'&&t.spec===h.spec))list.push({name:h.name,from:actor.name,session:currentSession()});
      await ally.setFlag('koronus','borrowedTalents',list);
    }
    log.lines.push(`Литания ненависти: ${allies.map(a=>a.name).join(', ')} получают ${hates.map(h=>`«${h.name}»`).join(', ')} (+10 к Ближнему бою против ненавистных врагов) до конца сессии.`);
    return log;
  }
  if(id==='tacticalFlex'){
    if(sessionUsed(actor,'tacticalFlex'))throw Error('Уже использовано в этой сессии.');
    if(!combat?.started)throw Error('Действует в начатом бою.');
    await spendAction(actor,1,false,false,false,'Тактическая гибкость');
    await markSessionUse(actor,'tacticalFlex');
    const r=await featureCheck(actor,{skill:'scholasticLore',purpose:'talent:tacticalFlex'},log,{label:'Тактическая гибкость: Учёное знание (Империя Тау)'});
    if(!r.success){log.lines.push('Тактическая гибкость: не удалось.');return log;}
    const allies=[];for(const a of alliesAround(actor,20,{targets:[]}))if(await tauOf(a))allies.push(a);
    for(const a of [actor,...allies])await a.setFlag('koronus','freeDisengage',{combatId:combat.id,round:combat.round});
    log.lines.push(`Тактическая гибкость: ${[actor,...allies].map(a=>a.name).join(', ')} в этом раунде могут «Отступить» без затраты действия.`);
    return log;
  }
  if(id==='followMe'){
    if(combat?.started)await spendAction(actor,1,false,false,false,'Делай как я');
    const bonus=hasTalent(actor,'Образец самоотверженности')?20:10;
    const allies=[];for(const a of alliesAround(actor,10,{targets:[]}))if(await tauOf(a))allies.push(a);
    log.lines.push(`Делай как я: ${allies.length?allies.map(a=>a.name).join(', '):'союзные тау в 10 м'} получают +${bonus} к тому же частичному действию, совершённому до вашего следующего хода. Добавьте модификатор в окне проверки.`);
    return log;
  }
  return null;
}

/** «Тактическая гибкость»: свободное отступление в этом раунде. */
export function freeDisengage(actor,combat=globalThis.game?.combat){
  const f=actor?.getFlag?.('koronus','freeDisengage');return !!(f&&combat?.started&&f.combatId===combat.id&&f.round===combat.round);
}

/** Строки о размере аудитории для социальных тестов. */
export async function audienceLines(actor,query,r,log){
  if(!r?.success)return;
  const skill=query.skill,stat=query.stat;
  if(skill==='command'&&hasTalent(actor,'Аура власти')){const n=(await log.roll('1d10')).total;const {effectiveStat}=await import('../features/model.mjs');log.lines.push(`Аура власти: приказ действует на ${n+effectiveStat(actor,'fel').bonus} подчинённых NPC (1к10+БТов). На врагов не действует.`);}
  if((stat==='fel'||['charm','command','deceive','blather','intimidate','barter','commerce','inquiry'].includes(skill))&&hasTalent(actor,'Мастер-оратор'))log.lines.push('Мастер-оратор: тест действует на вдесятеро больше слушателей.');
  if((stat==='fel'||['charm','command','deceive','blather','intimidate','barter','commerce','inquiry'].includes(skill))&&hasTalent(actor,'Судьбоносная речь'))log.lines.push('Судьбоносная речь: тест воздействует на число людей в сто раз больше обычного.');
  if(['command','intimidate'].includes(skill)&&hasTalent(actor,'Кто сильнее, тот и прав')){
    const {effectiveStat}=await import('../features/model.mjs'),sb=effectiveStat(actor,'s').bonus,big=hasTalent(actor,'Слушай меня, я тут самый большой');
    log.lines.push(big?`Слушай меня, я тут самый большой: один тест действует на союзников до ${10*sb} (10×БС), не только на зеленокожих.`:`Кто сильнее, тот и прав: один тест действует на зеленокожих до ${sb} (БС).`);
  }
}
