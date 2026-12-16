// Таланты, срабатывающие за очко судьбы (базовая книга, глава «Таланты»).
// Чистая вера · Император защищает · Благословенная отвага · Гнев праведника ·
// Очисти нечестивца · Мастер-машиновед · Знаток технологий (тау).
import {hasTalent} from './model.mjs';

export const sceneStamp=()=>{const c=globalThis.game?.combat;return c?.started?`combat:${c.id}`:`scene:${globalThis.game?.scenes?.viewed?.id||'none'}`;};
const wpBonus=a=>Math.floor((Number(a?.system?.characteristics?.willpower?.total??a?.system?.characteristics?.willpower?.value??a?.system?.characteristics?.willpower?.base)||0)/10);
const perBonus=a=>Math.floor((Number(a?.system?.characteristics?.perception?.total??a?.system?.characteristics?.perception?.value??a?.system?.characteristics?.perception?.base)||0)/10);
const intBonus=a=>Math.floor((Number(a?.system?.characteristics?.intelligence?.total??a?.system?.characteristics?.intelligence?.value??a?.system?.characteristics?.intelligence?.base)||0)/10);

/** Действующая защита веры на актёре (до конца сцены). */
export function faithWard(actor){
  const ward=actor?.getFlag?.('koronus','faithWard');
  return ward&&ward.stamp===sceneStamp()?ward:null;
}
/** Эффекты защиты веры для общего конвейера проверок. */
export function faithEffects(actor){
  const ward=faithWard(actor);if(!ward)return [];
  const hazards=[...(ward.fear?['fear']:[]),...(ward.pinning?['pinning']:[]),...(ward.demonic?['demonicPresence']:[])];
  return hazards.length?[{type:'protection',hazards,sourceName:ward.source,definitionId:'faith:ward',source:'faith:ward',stackableWithOthers:true}]:[];
}
/** Штраф атакам по цели под «Император защищает». */
export const wardAttackPenalty=target=>faithWard(target)?.attackPenalty||0;

/** Список применений судьбы, доступных актёру. */
export function fateUses(actor){
  const fate=Number(actor?.system?.fate?.value)||0,max=Number(actor?.system?.fate?.max)||0,uses=[];
  const push=(id,label,title,burn=false)=>uses.push({id,label,title,burn,disabled:burn?max<1:fate<1});
  if(hasTalent(actor,'Чистая вера')){
    push('pureFaith','Чистая вера · сцена без страха, безумия и порчи','Потратить очко судьбы: до конца сцены персонаж не проходит тесты страха и не получает очков безумия и порчи.'+(hasTalent(actor,'Благословенная отвага')?' «Благословенная отвага»: невосприимчивость к демоническому присутствию получают выбранные союзники (до 2×БСВ).':''));
    push('pureFaithBurn','Чистая вера · сжечь: атака не действует','Сжечь очко судьбы: одна демоническая или психическая атака по персонажу пропадает втуне. Ведущий отменяет её эффект.',true);
  }
  if(hasTalent(actor,'Император защищает'))push('emperorProtects','Император защищает · союзники бесстрашны','Потратить очко судьбы: персонаж и до БСВ выбранных союзников невосприимчивы к страху и подавлению, атаки по ним получают −10 до конца сцены.');
  if(hasTalent(actor,'Гнев праведника')){
    push('wrath','Гнев праведника · +1к5 к урону','Потратить очко судьбы: следующая атака этой сцены наносит +1к5 урона.');
    push('wrathBurn','Гнев праведника · сжечь: наибольший урон +1к10','Подготовить: при следующем успешном попадании очко судьбы сгорает, урон оружия становится максимальным и +1к10 (10 — праведный гнев).',true);
  }
  if(hasTalent(actor,'Очисти нечестивца'))push('purge','Очисти нечестивца · отбросить демона','Частичное действие и очко судьбы: состязание Силы воли с выбранной целью-демоном. При успехе её токен отбрасывается на 2×БСВ м и 2к5 раундов не может приблизиться.');
  if(hasTalent(actor,'Мастер-машиновед'))push('masterEnginseer','Мастер-машиновед · автоуспех Пользования техникой','Потратить очко судьбы: тест Пользования техникой проходит автоматически.');
  if(hasTalent(actor,'Знаток технологий'))push('techExpert','Знаток технологий · автоуспех Пользования техникой','Потратить очко судьбы: тест Пользования техникой автоматически успешен со ступенями, равными БИ.');
  if(hasTalent(actor,'Зрение разума'))push('mindSight','Зрение разума · автоуспех Психического чутья','Потратить очко судьбы: тест Психического чутья автоматически успешен со ступенями, равными бонусу Восприятия.');
  if(hasTalent(actor,'Проницательный взгляд'))push('discerningEye','Проницательный взгляд · автоуспех Оценки','Потратить очко судьбы: тест Оценки автоматически успешен со ступенями, равными бонусу Интеллекта; ведущий сообщает сведения о предмете.');
  if(hasTalent(actor,'Благословенная отвага'))push('lendFate','Благословенная отвага · передать очко судьбы','Свободное действие: одно очко судьбы переходит выбранному союзнику. Если он его не потратит, в конце сцены оно вернётся.');
  return uses;
}

// ---- урон «Гнева праведника» ----
export function wrathReady(actor){const w=actor?.getFlag?.('koronus','wrathReady');return w&&w.stamp===sceneStamp()?w:null;}
/** Максимум формулы урона вида «1d10+4», «2d10-1». */
export function maxOfFormula(formula){
  const expr=String(formula).replace(/\s+/g,'').replace(/(\d*)d(\d+)/gi,(_m,n,x)=>String((Number(n)||1)*Number(x)));
  return (expr.match(/[+-]?\d+/g)||[]).reduce((s,t)=>s+Number(t),0);
}

// ---- применение ----
/**
 * @param ctx {log, spendFate(actor,{burn}), targets:[actor], tokens:{source,target}, roll, moveToken}
 */
export async function useFateTalent(actor,id,ctx){
  const use=fateUses(actor).find(u=>u.id===id);
  if(!use)throw Error('У персонажа нет этого таланта.');
  if(use.disabled)throw Error(use.burn?'Максимум очков судьбы равен нулю.':'Нет текущих очков судьбы.');
  const {log}=ctx,stamp=sceneStamp(),allies=(ctx.targets||[]).filter(t=>t&&t.uuid!==actor.uuid);
  const limit=n=>{if(allies.length>n)throw Error(`Можно выбрать не больше ${n} союзников (сейчас ${allies.length}).`);};
  if(id==='emperorProtects')limit(wpBonus(actor));
  if(id==='pureFaith'&&hasTalent(actor,'Благословенная отвага'))limit(2*wpBonus(actor));
  if(id==='lendFate'&&allies.length!==1)throw Error('Выберите целью ровно одного союзника.');
  if(id==='purge'&&!ctx.tokens?.target)throw Error('Выберите целью токен демона.');
  // «Гнев праведника» со сжиганием: очко сгорает только при успешном попадании (см. rawDamage).
  if(id!=='wrathBurn'&&!(await ctx.spendFate(actor,{burn:use.burn})))return log;
  if(id==='pureFaith'){
    await actor.setFlag('koronus','faithWard',{stamp,source:'Чистая вера',fear:true,pinning:false,demonic:true,insanity:true,corruption:true});
    log.lines.push(`Чистая вера: до конца сцены ${actor.name} не проходит тесты страха и не получает безумия и порчи.`);
    for(const ally of allies){await ally.setFlag('koronus','faithWard',{...faithWard(ally),stamp,source:'Благословенная отвага',demonic:true});}
    if(allies.length)log.lines.push(`Благословенная отвага: невосприимчивы к демоническому присутствию — ${allies.map(a=>a.name).join(', ')}.`);
  }
  if(id==='pureFaithBurn')log.lines.push(`Чистая вера: ${actor.name} сжигает очко судьбы — одна демоническая или психическая атака не действует. Ведущий отменяет её эффект.`);
  if(id==='emperorProtects'){
    for(const target of [actor,...allies])await target.setFlag('koronus','faithWard',{...faithWard(target),stamp,source:'Император защищает',fear:true,pinning:true,attackPenalty:-10});
    log.lines.push(`Император защищает: ${[actor,...allies].map(a=>a.name).join(', ')} — невосприимчивость к страху и подавлению, атаки по ним −10 до конца сцены.`);
  }
  if(id==='wrath'||id==='wrathBurn'){
    await actor.setFlag('koronus','wrathReady',{stamp,mode:id==='wrath'?'spend':'burn'});
    log.lines.push(id==='wrath'?'Гнев праведника: следующая атака этой сцены нанесёт +1к5 урона.':'Гнев праведника: при следующем успешном попадании очко судьбы сгорит, урон станет максимальным +1к10.');
  }
  if(id==='masterEnginseer'||id==='techExpert'){
    const degrees=id==='techExpert'?intBonus(actor):0;
    log.lines.push(`${use.label.split(' · ')[0]}: тест Пользования техникой автоматически успешен${degrees?`, ступеней успеха: ${degrees}`:''}.`);
  }
  if(id==='mindSight')log.lines.push(`Зрение разума: тест Психического чутья автоматически успешен, ступеней успеха: ${perBonus(actor)}.`);
  if(id==='discerningEye')log.lines.push(`Проницательный взгляд: тест Оценки автоматически успешен, ступеней успеха: ${intBonus(actor)}. Ведущий сообщает сведения о предмете.`);
  if(id==='lendFate'){
    const ally=allies[0];
    await ally.update({'system.fate.value':(Number(ally.system.fate?.value)||0)+1});
    const loans=[...(ally.getFlag('koronus','loanedFate')||[]).filter(l=>l.stamp===stamp),{stamp,from:actor.uuid,name:actor.name}];
    await ally.setFlag('koronus','loanedFate',loans);
    log.lines.push(`Благословенная отвага: ${actor.name} передаёт очко судьбы ${ally.name}. Неистраченное очко вернётся в конце сцены (ведущий возвращает его вручную).`);
  }
  if(id==='purge'){
    const target=ctx.tokens.target.actor;
    const mine=await ctx.check(actor,'wp',0,'Очисти нечестивца'),theirs=await ctx.check(target,'wp',0,'Сопротивление изгнанию');
    const win=mine.success&&(!theirs.success||mine.degrees>theirs.degrees);
    log.lines.push(`Очисти нечестивца: ${actor.name} ${mine.success?`успех (${mine.degrees})`:'провал'} против ${target.name} ${theirs.success?`успех (${theirs.degrees})`:'провал'}.`);
    if(win){
      const metres=2*wpBonus(actor);
      await ctx.push?.(ctx.tokens.source,ctx.tokens.target,metres);
      const rounds=(await ctx.roll('2d5')).total;
      log.lines.push(`${target.name} отброшен на ${metres} м и не может приблизиться к ${actor.name} ${rounds} раунд(ов).`);
    }
  }
  return log;
}
