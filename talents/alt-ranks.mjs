// Таланты и особенности, которые дают альтернативные ранги и элитные улучшения:
// «Руководство по силам Варпа» (гл. III), «Чёрные рынки» (гл. II), «Сквозь шторм».
// Сами таблицы альтернативных рангов сверяют игроки; здесь — правила талантов.
import {hasTalent,talentEntries,talentRank,canonical} from './model.mjs';
import {sessionUsed,markSessionUse} from './session.mjs';
const MOD='koronus';
const NAVIS='Руководство по силам Варпа',BM='Чёрные рынки',STORM='Сквозь шторм';
const t=(name,source,requirements,rule,kind='Талант')=>({name,notes:`${source} · ${kind}. Требования: ${requirements}. ${rule}`});
export const ALT_RANK_TALENTS=[
  // «Руководство по силам Варпа»
  t('Кукловод',NAVIS,'Интеллект 30, Сила воли 30, встроенный колхит','Прямое управление сервиторами с колхитом: они получают Ближний и Дальний бой хозяина. Сервиторов — по числу взятий таланта, но не больше десятков Интеллекта; дальность — бонус СВ × 20 м. Пока управляет, персонаж совершает только частичное действие в ход. Можно брать несколько раз.'),
  t('Выгода от ведьм',NAVIS,'Интеллект 35','Завершив авантюру, напрямую связанную с псайкерами, группа получает +1 к уровню дохода.'),
  t('Ловушка разума',NAVIS,'Интеллект 40, Сила воли 40','Удвоенный бонус Интеллекта к состязательному тесту СВ против психического вмешательства; при победе вмешавшийся псайкер получает уровень усталости.'),
  t('Пробуждение псайкера',NAVIS,'Сила воли 35','Пси-рейтинг 1 (или +1 к имеющемуся); колдовство по правилам отступников. Выберите дисциплину (обычно — приёмы отступников или астропатов) и изучите из неё приём до 200 ОО; базовый приём дисциплины не даётся.'),
  t('Богохульное открытие',NAVIS,'Интеллект 40, имплантированный психически заряженный артефакт','Пси-рейтинг 1 (или +1), колдовство по правилам отступников. Каждый встроенный артефакт (до трёх) даёт один приём, который выбирают ведущий и игрок. При встраивании или замене артефакта и при каждом варп-прорыве — 1к5 порчи и 1к5 энергетического урона без брони и БВ.'),
  t('Нечестивые энергии',NAVIS,'Интеллект 45, 2+ имплантированных психически заряженных артефакта','Урон «Светоносного удара» и «Светоносного взрыва» получает свойство «Психосиловое»; провал теста сотворения для этого свойства — 1к5 энергетического урона без брони и БВ.'),
  t('Решительное искупление',NAVIS,'Сила воли 30','Тратя очко судьбы на переброс теста Ближнего или Дальнего боя или состязательного теста СВ против псайкера, персонаж добавляет 5 × бонус СВ (до +30).'),
  t('Вечное бдение',NAVIS,'Восприятие 35, Паранойя','Раз за игровую встречу отметьте видимого персонажа. Раз за сцену — атака по нему реакцией с бонусом полного прицеливания.'),
  t('Связь разумов',NAVIS,'Ловкость 40, Восприятие 35','Страж и подзащитный навсегда связаны. Подзащитный против психической атаки добавляет бонус Восприятия + бонус СВ стража (страж — наоборот). Страж знает, где подзащитный, в пределах бонуса Восприятия × 1 км. Разрыв связи: обоим тест СВ +0, иначе 1к5 усталости; смерть одного — 1к10 безумия выжившему (насильственная — ещё 1к10).','Особенность'),
  t('Неслышный шёпот',NAVIS,'15+ очков безумия, не «Неприкасаемый»','Частичное действие: тест Интеллекта. При успехе и выпавшем числе не больше очков безумия до конца следующего хода любое умение на Интеллекте считается базовым, тесты Интеллекта получают бонус в половину безумия (вверх), но каждый успешный тест Интеллекта даёт 1к5−2 безумия. Элитное улучшение «Безумный пророк Пустоты», 500 ОО.','Особенность'),
  t('Проклятый',NAVIS,'пси-рейтинг (заменяет «Связывание душ»)','На усиленном уровне +1 к ПР и +10 к результатам феноменов и прорывов. Когда эффект вступает в силу — простой (+10) тест СВ с −5 за каждое очко ПР: при успехе эффект поражает выбранную цель в 5 × ПР м. Элитное улучшение «Гексикар», 300 ОО: при получении 1к10 безумия и порчи и одно осквернение.','Особенность'),
  t('Неприкасаемый',NAVIS,'только при создании персонажа, без пси-рейтинга','Укажите уровень Х в специализации (1–9 или «полный»). Психические приёмы и силы Варпа не действуют на персонажа напрямую; «Психическое чутьё» его не находит. ПР приёмов в радиусе бонуса СВ (м) снижается на Х; уровень «полный» (1200 ОО) подавляет приёмы целиком. Существа с «Варп-нестабильностью» получают в радиусе двойной урон.','Особенность'),
  t('Говорящий с машинами',NAVIS,'Восприятие 30, Сила воли 30','Укажите в специализации избранный механизм. +10 ко всем тестам с ним; за очко судьбы — узнать причину неполадки и +5 × бонус Интеллекта (до +30) к ремонту. Гибель механизма — 2к10 безумия. Элитное улучшение, 300 ОО.','Особенность'),
  // «Чёрные рынки»
  t('Взгляд убийцы',BM,'Восприятие 35, «Верный удар» или «Орлиный глаз»','Точечная атака, набравшая ступеней успеха не меньше бонуса Ловкости цели, сразу наносит ещё 1к5 критического урона по поражённой части тела (не складывается с уже нанесённым критическим уроном).'),
  t('Взять живым!',BM,'Восприятие 35, «Верный удар» или «Орлиный глаз»','При точечной атаке можно снизить потерю ран на бонус Восприятия; цель получает уровень усталости за каждое снятое очко. Цели не помогает броня против шокового оружия; −10 к попыткам избежать «Опутывающего» и вырваться из пут.'),
  t('Ледяная душа',BM,'20+ очков безумия','+30 к сопротивлению состязательным тестам Товарищества и «Допроса», −20 ко всем своим тестам Товарищества. Психические расстройства снимаются, броски на психические травмы больше не делаются; снятие безумия стоит вдвое больше ОО.'),
  t('Механик-самоучка',BM,'«Пользование техники» +10','Для требований считается имеющим особенность «Имплантаты Механикус» (без её преимуществ).'),
  t('Подлое вторжение',BM,'«Имплантаты Механикус», «Электропривой»','+20 к «Пользованию техники» и «Безопасности» для незаконного доступа к когитаторам, замкам и подобным системам при прямом подключении имплантатов.'),
  t('Коварное программирование',BM,'«Имплантаты Механикус»','Частичное действие: состязательный тест «Пользования техники» +0 против СВ машины с Интеллектом не выше 20 — следующий раунд она выполняет простые приказы. Удержание — частичное действие в раунд, каждые 4 раунда новый тест.'),
  t('Светоносное осквернение',BM,'«Имплантаты Механикус»','Тест Дальнего боя +0: техзорцистский импульс в цель в 10 м (уклониться можно, защитные поля не спасают). Электрические устройства цели, включая энергетическое оружие и бионику, отключаются на 1к5 раундов; технике — критическое попадание как от праведного гнева с −1 к броску.'),
  t('Насмешник',BM,'Ближний бой 40, «Обаяние» +10, «Мастер клинков»','Каждый раунд частичным действием — состязательный тест «Обаяния» +0 против СВ противника в ближнем бою: при победе −10 и ещё −5 за ступень к его Ближнему бою на полный раунд. Эффекты нескольких насмешников складываются.'),
  t('Подготовка агента',BM,'нет','Даёт преимущества «Химического оскопления» и «Ортопраксии». Победив на допросе в состязательном тесте СВ, агент проходит тест «Проницательности» +0 и узнаёт подробность о пленителях (+1 за ступень).'),
  t('С первого взгляда',BM,'«Трёп» +10, «Проницательность» +10','Перед «Бартером», «Обаянием» или «Торговлей» — состязательный тест «Трёпа» против СВ или «Проницательности» цели, затем «Проницательность» +0: при успехе +5 × бонус Восприятия к следующему такому тесту против этой цели.'),
  t('Судьбоносная речь',BM,'«Обаяние» +10, «Командование» +10, «Мастер-оратор»','Тесты Товарищества и умений на нём воздействуют на число людей в сто раз больше обычного.'),
  // «Сквозь шторм»
  t('Лостокская операция',STORM,'ранг «Воин желёз»','Работает как респиратор; невосприимчивость к большинству токсинов, включая дополнительный урон «Отравленного». Свободное действие и рутинный (+20) тест СВ — железы вводят озверин, забой, стимм или шпоры без побочных проверок и без последствий злоупотребления; провал — железы не работают 1к5 дней.','Особенность'),
  t('Нечестивое озарение',STORM,'элитное улучшение после встречи с космическим ужасом','По желанию +10 к тесту «Запретного знания» — за каждое использование +1 безумие или порча. Вместо тестов Интеллекта или СВ можно бросать против порчи или безумия.','Особенность'),
  // 0.130.0: элитные наборы «Сквозь шторм»
  t('Символ власти',STORM,'элитный набор «Агент Трона»','+10 к «Командованию» и «Запугиванию» с теми, кто понимает, уважает или боится власти, которой вы служите; нужно открыто назваться агентом (отметьте в окне проверки).','Особенность'),
  t('Дозволенный ксенос',STORM,'элитный набор «Дозволенный ксенос»','Можно жить во владениях Императора, пока служите покровителю; клеймо всегда на виду. Нет штрафов социальных тестов и Товарищества за то, что вы не человек (например, от «С чужаком не заговаривай»), если собеседник знает, что означает Дозволение (не автоматизировано — ведущий).','Особенность'),
  t('Церебральный дуализм',STORM,'элитный набор «Ритуал двойного естества»','В голове второй разум со своим листом (Инт 40+2к10, СВ 30+2к10): помогает в тестах общих умений, делится знаниями свободным действием, сам не действует физически, получает половину опыта носителя. Отвлекает: −5 к Восприятию и −5 к инициативе (учитывается).','Особенность'),
];

// ---------- общие помощники ----------
const flag=(a,k)=>a?.getFlag?.(MOD,k);
const combatNow=()=>globalThis.game?.combat;
const stamp=c=>c?.started?`${c.id}:${c.round}`:'free';
export const SKILL_BASED_INT=new Set(['int']);
const stat=async(a,s)=>(await import('../features/model.mjs')).effectiveStat(a,s);

/** Уровень неприкасаемого: число, Infinity для «полного», 0 — нет особенности. */
export function untouchableLevel(actor){
  const e=talentEntries(actor).find(x=>x.base==='неприкасаемый'||x.base.startsWith('неприкасаемый'));
  if(!e)return Array.from(actor?.items||[]).some(i=>/^неприкасаем/i.test(String(i.name||'')))||actor?.getFlag?.(MOD,'untouchable')?1:0;
  const spec=String(e.spec||e.name.match(/\(([^()]+)\)/)?.[1]||'').trim();
  if(/полн|full|∞/i.test(spec))return Infinity;
  return Math.max(1,Number(spec)||e.rank||1);
}
export const isUntouchable=a=>untouchableLevel(a)>0;
/** Подавление ПР неприкасаемыми рядом (в радиусе их бонуса СВ, м). */
export function nullField(caster,{effectiveStat,tokenDocument}){
  const src=tokenDocument?.(caster),scene=src?.parent;if(!src||!scene)return 0;
  const size=Number(scene.grid?.size)||100,dist=Number(scene.grid?.distance)||1;
  let worst=0;
  for(const tok of Array.from(scene.tokens||[])){
    const u=tok.actor;if(!u||u===caster||tok.hidden)continue;const lvl=untouchableLevel(u);if(!lvl)continue;
    const m=Math.hypot(tok.x-src.x,tok.y-src.y)/size*dist;
    if(m<=effectiveStat(u,'wp').bonus+0.01)worst=Math.max(worst,lvl);
  }
  return worst;
}
/** Особая природа колдуна-отступника у пробуждённых и учеников Абраксаса. */
export const renegadeTalent=a=>hasTalent(a,'Пробуждение псайкера')||hasTalent(a,'Богохульное открытие');
export const psyRatingBonus=a=>(hasTalent(a,'Пробуждение псайкера')?1:0)+(hasTalent(a,'Богохульное открытие')?1:0);
export const accursedPush=(a,level)=>level?.mode==='push'&&hasTalent(a,'Проклятый');

// ---------- модификаторы тестов ----------
function guardiansOf(actor){
  return Array.from(globalThis.game?.actors||[]).filter(g=>g!==actor&&g.getFlag?.(MOD,'mindLink')===actor.uuid&&hasTalent(g,'Связь разумов'));
}
export function altRankEffects(actor,q={},{effectiveStat}){
  const out=[],push=(name,e)=>out.push({...e,source:'talent:'+name,sourceName:name,definitionId:'talent:'+name,stackableWithOthers:true});
  const mod=(name,value,extra={})=>push(name,{type:'modifier',...(q.skill?{skill:q.skill}:{stat:q.stat}),value,...extra});
  if(q.purpose==='psychicOpposed'&&q.stat==='wp'&&hasTalent(actor,'Ловушка разума'))mod('Ловушка разума',2*effectiveStat(actor,'int').bonus);
  if(q.purpose==='psychicOpposed'){
    for(const g of guardiansOf(actor))mod('Связь разумов',effectiveStat(g,'per').bonus+effectiveStat(g,'wp').bonus,{sourceName:`Связь разумов (${g.name})`});
    const ward=flag(actor,'mindLink');if(ward&&hasTalent(actor,'Связь разумов')){const w=globalThis.game?.actors?.find?.(x=>x.uuid===ward)||Array.from(globalThis.game?.actors||[]).find(x=>x.uuid===ward);
      if(w)mod('Связь разумов',effectiveStat(w,'per').bonus+effectiveStat(w,'wp').bonus,{sourceName:`Связь разумов (${w.name})`});}
  }
  if(q.stat==='fel'&&hasTalent(actor,'Ледяная душа'))mod('Ледяная душа',-20);
  // Противники тестируют Товарищество или «Допрос» против персонажа с «Ледяной душой» — −30 (= +30 к сопротивлению).
  if((q.stat==='fel'||q.skill==='interrogation')&&hasTalent(actor,'Ледяная душа'))push('Ледяная душа',{type:'opposedPenalty',value:-30});
  if(q.stat==='int'){const w=flag(actor,'whispersUnheard');if(w&&activeUntil(w)){const n=Math.ceil((Number(actor.system?.insanity)||0)/2);
    mod('Неслышный шёпот',n);if(q.skill)push('Неслышный шёпот',{type:'basicSkill',skill:q.skill});}}
  if(q.vileIntrusion&&['techUse','security'].includes(q.skill)&&hasTalent(actor,'Подлое вторжение'))mod('Подлое вторжение',20);
  if(q.unholyInsight&&q.skill==='forbiddenLore'&&hasTalent(actor,'Нечестивое озарение'))mod('Нечестивое озарение',10);
  if(q.fateRerollVsPsyker&&(['ws','bs'].includes(q.stat)&&!q.skill||q.purpose==='psychicOpposed')&&hasTalent(actor,'Решительное искупление'))
    mod('Решительное искупление',Math.min(30,5*effectiveStat(actor,'wp').bonus));
  if(q.machineSpeaker&&hasTalent(actor,'Говорящий с машинами'))mod('Говорящий с машинами',10);
  if(q.writOfAuthority&&['command','intimidate'].includes(q.skill)&&hasTalent(actor,'Символ власти'))mod('Символ власти',10);
  if(q.stat==='per'&&hasTalent(actor,'Церебральный дуализм'))mod('Церебральный дуализм',-5);
  const cr=flag(actor,'coldReading');if(cr&&['barter','charm','commerce'].includes(q.skill)&&(!q.targetUuid||q.targetUuid===cr.target))mod('С первого взгляда',cr.bonus);
  const taunt=flag(actor,'combatFlair');if(taunt&&q.stat==='ws'&&!q.skill&&activeUntil(taunt))mod('Насмешник',-taunt.value);
  if(hasTalent(actor,'Лостокская операция'))push('Лостокская операция',{type:'protection',hazards:['toxic','poison','gas','breathing']});
  return out;
}
function activeUntil(f){const c=combatNow();if(!f)return false;if(f.untilTime!=null&&(Number(globalThis.game?.time?.worldTime)||0)>f.untilTime)return false;
  if(f.combatId&&c?.started&&f.combatId===c.id&&f.untilRound!=null)return (Number(c.round)||0)<=f.untilRound;return f.untilTime!=null||!f.combatId;}
/** Варианты в окне проверки. */
export function altRankCheckOptions(actor,q={}){
  const out=[],o=(id,label,value)=>out.push({id,label,value});
  if(hasTalent(actor,'Подлое вторжение')&&['techUse','security'].includes(q.skill))o('vileIntrusion','Подлое вторжение: незаконный доступ через импланты',20);
  if(hasTalent(actor,'Нечестивое озарение')&&q.skill==='forbiddenLore')o('unholyInsight','Нечестивое озарение: +10 (получите 1 безумие или порчу)',10);
  if(hasTalent(actor,'Решительное искупление')&&(['ws','bs'].includes(q.stat)&&!q.skill||q.purpose==='psychicOpposed'))o('fateRerollVsPsyker','Решительное искупление: переброс за очко судьбы против псайкера',0);
  if(hasTalent(actor,'Говорящий с машинами'))o('machineSpeaker','Говорящий с машинами: тест связан с избранным механизмом',10);
  if(hasTalent(actor,'Символ власти')&&['command','intimidate'].includes(q.skill))o('writOfAuthority','Символ власти: вы открыто действуете как агент своего ведомства',10);
  return out;
}

// ---------- крючки ----------
/** «Ловушка разума»: псайкер, проигравший состязание СВ, получает усталость. */
export async function mindtrapPunish(target,caster,log){
  if(!hasTalent(target,'Ловушка разума')||!caster)return;
  await caster.update({'system.fatigue.value':(Number(caster.system.fatigue?.value)||0)+1});
  log.lines.push(`Ловушка разума: ${caster.name} запутался в видениях — +1 уровень усталости.`);
}
/** «Богохульное открытие»: при каждом варп-прорыве — 1к5 порчи и 1к5 энергетического урона без брони и БВ. */
export async function unhallowedPerils(actor,log){
  if(!hasTalent(actor,'Богохульное открытие'))return;
  const c=(await log.roll('1d5')).total,d=(await log.roll('1d5')).total,before=Number(actor.system.corruption)||0;
  await actor.update({'system.corruption':before+c,'system.wounds.value':(Number(actor.system.wounds?.value)||0)-d});
  const {observeCorruption}=await import('../corruption/runtime.mjs');await observeCorruption(actor,before,before+c);
  log.lines.push(`Богохульное открытие: ксеноартефакт откликается на прорыв — +${c} порчи, ${d} энергетического урона без брони и БВ.`);
}
/** «Нечестивое озарение»: за использованный бонус — 1 безумие. */
export async function unholyInsightCost(actor,query,log){
  if(!query?.unholyInsight||!hasTalent(actor,'Нечестивое озарение'))return;
  await actor.update({'system.insanity':(Number(actor.system.insanity)||0)+1});
  log.lines.push('Нечестивое озарение: +1 очко безумия (ведущий может заменить на порчу).');
}
/** «Неслышный шёпот»: каждый успешный тест Интеллекта в окне — 1к5−2 безумия. */
export async function whispersCost(actor,query,r,log){
  if(!r?.success||query?.stat!=='int')return;const w=flag(actor,'whispersUnheard');if(!w||!activeUntil(w))return;
  const n=Math.max(0,(await log.roll('1d5')).total-2);if(!n)return;
  await actor.update({'system.insanity':(Number(actor.system.insanity)||0)+n});log.lines.push(`Неслышный шёпот: +${n} безумия.`);
}
/** «Взять живым!»: снижение потери ран (точечная атака, режим включён). Возвращает новую потерю. */
export async function takeAliveAdjust(attacker,target,c,loss,log,perBonus){
  if(!c?.calledZone||!loss||!hasTalent(attacker,'Взять живым!')||!flag(attacker,'takeAlive'))return loss;
  const cut=Math.min(loss,perBonus);if(!cut)return loss;
  await target.update({'system.fatigue.value':(Number(target.system.fatigue?.value)||0)+cut});
  log.lines.push(`Взять живым!: потеря ран −${cut}, ${target.name} получает ${cut} уровн. усталости.`);
  return loss-cut;
}
/** «Взгляд убийцы»: при точечной атаке со ступенями ≥ бонуса Ловкости цели — 1к5 критического урона. */
export async function killersEye(attacker,target,c,log,agBonus){
  if(!c?.calledZone||!hasTalent(attacker,'Взгляд убийцы')||(Number(c.degrees)||0)<agBonus)return 0;
  const n=(await log.roll('1d5')).total,cur=Number(target.system.wounds?.value)||0,next=Math.min(cur,-n);
  if(next<cur)await target.update({'system.wounds.value':next});
  log.lines.push(`Взгляд убийцы: ${c.degrees} ступ. ≥ бонус Ловкости ${agBonus} — ${n} критического урона${next<cur?'':' (уже нанесённый критический урон больше — не складывается)'}.`);
  return next<cur?-next:0;
}
export const takeAliveAgainst=attacker=>hasTalent(attacker,'Взять живым!');
/** «Вечное бдение»: атака по отмеченной цели реакцией с бонусом полного прицеливания (раз за сцену). */
export async function vigilAttack(actor,target){
  const f=flag(actor,'eternalVigil');if(!f?.armed||!target||f.target!==target.uuid)return null;
  await actor.setFlag(MOD,'eternalVigil',{...f,armed:false,sceneUsed:sceneKey()});
  return {bonus:20,label:`Вечное бдение: атака реакцией по ${target.name}, бонус полного прицеливания +20.`};
}
const sceneKey=()=>String(globalThis.canvas?.scene?.id||globalThis.game?.scenes?.active?.id||'scene')+':'+(Number(globalThis.game?.time?.worldTime)>0?Math.floor(Number(globalThis.game.time.worldTime)/3600):0);

// ---------- действия ----------
export const ALT_RANK_ACTIONS={
  'Вечное бдение':{id:'eternalVigilMark',activation:'free',label:'Вечное бдение · отметить цель (T) на игровую встречу / подготовить атаку-реакцию'},
  'Связь разумов':{id:'mindLinkSet',activation:'free',label:'Связь разумов · связать с отмеченным персонажем (T)'},
  'Неслышный шёпот':{id:'whispers',activation:'half',label:'Неслышный шёпот · тест Интеллекта: прислушаться к шёпоту'},
  'Насмешник':{id:'combatFlair',activation:'half',label:'Насмешник · Обаяние против СВ противника (T) в ближнем бою'},
  'С первого взгляда':{id:'coldReading',activation:'free',label:'С первого взгляда · Трёп против цели (T), затем Проницательность'},
  'Коварное программирование':{id:'subversive',activation:'half',label:'Коварное программирование · Пользование техники против СВ машины (T)'},
  'Светоносное осквернение':{id:'luminenDesecration',activation:'half',label:'Светоносное осквернение · импульс в цель (T) до 10 м'},
  'Лостокская операция':{id:'lostokGland',activation:'free',label:'Лостокская операция · ввести препарат железами (СВ +20)'},
  'Взять живым!':{id:'takeAliveToggle',activation:'free',label:'Взять живым! · переключить нелетальный режим точечных атак'},
  'Кукловод':{id:'mastermind',activation:'free',label:'Кукловод · пределы управления сервиторами'},
};
async function targetOf(c){
  const id=c.targetUuid||Array.from(globalThis.game?.user?.targets||[])[0]?.document?.uuid;if(!id)return null;
  const d=await fromUuid(id);return d?.actor||d;
}
export async function runAltRankAction(actor,id,log,c,{featureCheck,spendAction,effectiveStat}){
  const combat=combatNow();
  if(id==='takeAliveToggle'){const on=!flag(actor,'takeAlive');await actor.setFlag(MOD,'takeAlive',on);
    log.lines.push(`Взять живым!: ${on?'включено — точечные атаки снижают потерю ран на бонус Восприятия и утомляют цель':'выключено'}.`);return log;}
  if(id==='mastermind'){const n=talentRank(actor,'Кукловод'),cap=Math.floor(effectiveStat(actor,'int').value/10),range=20*effectiveStat(actor,'wp').bonus;
    log.lines.push(`Кукловод: до ${Math.min(n,cap)} сервитор(ов) с колхитом (взято ${n}, предел по Интеллекту ${cap}), дальность ${range} м. Пока управляет — только частичное действие в ход; сервиторы получают ББ ${effectiveStat(actor,'ws').value} и ДБ ${effectiveStat(actor,'bs').value}.`);return log;}
  if(id==='eternalVigilMark'){
    const f=flag(actor,'eternalVigil')||{},target=await targetOf(c);
    if(target&&(!sessionUsed(actor,'eternalVigil')||f.target===target.uuid)){
      if(!sessionUsed(actor,'eternalVigil'))await markSessionUse(actor,'eternalVigil');
      if(f.sceneUsed===sceneKey())throw Error('Атака «Вечного бдения» уже была в этой сцене.');
      await actor.setFlag(MOD,'eternalVigil',{target:target.uuid,targetName:target.name,armed:true,sceneUsed:f.sceneUsed||null});
      log.lines.push(`Вечное бдение: ${actor.name} следит за ${target.name}. Следующая атака по нему идёт реакцией с бонусом полного прицеливания (+20), раз за сцену.`);return log;}
    if(target)throw Error(`За игровую встречу отметить можно одного: уже отмечен ${f.targetName||'другой персонаж'}.`);
    throw Error('Отметьте цель (T).');
  }
  if(id==='mindLinkSet'){const target=await targetOf(c);if(!target)throw Error('Отметьте подзащитного (T).');
    await actor.setFlag(MOD,'mindLink',target.uuid);log.lines.push(`Связь разумов: ${actor.name} — страж ${target.name}. В состязаниях против психических атак каждый добавляет бонусы Восприятия и СВ другого.`);return log;}
  if(id==='whispers'){
    if(combat?.started)await spendAction(actor,1,false,false,false,'Неслышный шёпот');
    const r=await featureCheck(actor,{stat:'int',purpose:'talent:whispers'},log,{label:'Неслышный шёпот: Интеллект'});
    const ins=Number(actor.system.insanity)||0,rolled=Number(r.rolled)||0;
    if(!r.success||(rolled&&rolled>ins)){log.lines.push(`Шёпот не складывается в смысл${rolled>ins?` (выпало ${rolled} > безумия ${ins})`:''}.`);return log;}
    await actor.setFlag(MOD,'whispersUnheard',combat?.started?{combatId:combat.id,untilRound:(Number(combat.round)||0)+1}:{untilTime:(Number(globalThis.game?.time?.worldTime)||0)+12});
    log.lines.push(`Неслышный шёпот: до конца следующего хода умения на Интеллекте — базовые, +${Math.ceil(ins/2)} к тестам Интеллекта; каждый успешный тест Интеллекта — 1к5−2 безумия.`);return log;}
  if(id==='combatFlair'){const target=await targetOf(c);if(!target)throw Error('Отметьте противника (T).');
    if(combat?.started)await spendAction(actor,1,false,false,false,'Насмешник');
    const me=await featureCheck(actor,{skill:'charm',purpose:'talent:combatFlair'},log,{label:'Насмешник: Обаяние'}),
      them=await featureCheck(target,{stat:'wp',purpose:'resistCombatFlair'},log,{label:`${target.name}: Сила воли`});
    const win=me.success&&(!them.success||me.degrees>them.degrees);
    if(!win){log.lines.push(`${target.name} не поддался на остроты.`);return log;}
    const prev=flag(target,'combatFlair'),value=10+5*(Number(me.degrees)||0)+(prev&&activeUntil(prev)?prev.value:0);
    await target.setFlag(MOD,'combatFlair',combat?.started?{combatId:combat.id,untilRound:(Number(combat.round)||0)+1,value}:{untilTime:(Number(globalThis.game?.time?.worldTime)||0)+6,value});
    log.lines.push(`Насмешник: ${target.name} −${value} к Ближнему бою на полный раунд${prev&&activeUntil(prev)?' (складывается с другими насмешками)':''}.`);return log;}
  if(id==='coldReading'){const target=await targetOf(c);if(!target)throw Error('Отметьте цель (T).');
    const me=await featureCheck(actor,{skill:'blather',purpose:'talent:coldReading'},log,{label:'С первого взгляда: Трёп'}),
      useScrutiny=effectiveStat(target,'per').value>effectiveStat(target,'wp').value,
      them=await featureCheck(target,useScrutiny?{skill:'scrutiny',purpose:'resistColdReading'}:{stat:'wp',purpose:'resistColdReading'},log,{label:`${target.name}: ${useScrutiny?'Проницательность':'Сила воли'}`});
    if(!(me.success&&(!them.success||me.degrees>them.degrees))){log.lines.push(`${target.name} ничего не выдал.`);return log;}
    const s=await featureCheck(actor,{skill:'scrutiny',purpose:'talent:coldReading2'},log,{label:'С первого взгляда: Проницательность +0'});
    if(!s.success){log.lines.push('Сведения есть, но их ценность не понятна.');return log;}
    const bonus=5*effectiveStat(actor,'per').bonus;await actor.setFlag(MOD,'coldReading',{target:target.uuid,bonus});
    log.lines.push(`С первого взгляда: +${bonus} к следующему тесту Бартера, Обаяния или Торговли против ${target.name}.`);return log;}
  if(id==='subversive'){const target=await targetOf(c);if(!target)throw Error('Отметьте машину (T).');
    const machine=Array.from(target.items||[]).some(i=>/^машина/i.test(String(i.name||'')))||/сервитор|машин/i.test(String(target.name||''));
    if(!machine)throw Error(`${target.name}: нужна особенность «Машина».`);
    if(effectiveStat(target,'int').value>20)throw Error(`${target.name}: Интеллект выше 20 — коварное программирование не действует.`);
    if(combat?.started)await spendAction(actor,1,false,false,false,'Коварное программирование');
    const me=await featureCheck(actor,{skill:'techUse',purpose:'talent:subversive'},log,{label:'Коварное программирование: Пользование техники'}),
      them=await featureCheck(target,{stat:'wp',purpose:'resistSubversive'},log,{label:`${target.name}: Сила воли`});
    if(!(me.success&&(!them.success||me.degrees>them.degrees))){log.lines.push(`${target.name} отвергает чужой код.`);return log;}
    await target.setFlag(MOD,'subverted',{by:actor.uuid,byName:actor.name,combatId:combat?.id||null,fromRound:Number(combat?.round)||0});
    log.lines.push(`${target.name} следующий раунд выполняет простые приказы ${actor.name} («Беги», «Падай», «Атакуй ближайшего»). Удержание — частичное действие в раунд, новый тест через 4 раунда.`);return log;}
  if(id==='luminenDesecration'){const target=await targetOf(c);if(!target)throw Error('Отметьте цель (T) до 10 м.');
    if(combat?.started)await spendAction(actor,1,false,false,false,'Светоносное осквернение');
    const r=await featureCheck(actor,{stat:'bs',purpose:'talent:luminenDesecration'},log,{label:'Светоносное осквернение: Дальний бой +0'});
    if(!r.success){log.lines.push('Импульс прошёл мимо.');return log;}
    const rounds=(await log.roll('1d5')).total;
    await target.setFlag(MOD,'luminenDesecrated',{rounds,combatId:combat?.id||null,untilRound:(Number(combat?.round)||0)+rounds});
    log.lines.push(`Светоносное осквернение: цель может уклониться (защитные поля не спасают). При попадании электрические устройства ${target.name} — энергетическое оружие, бионика — обесточены на ${rounds} раунд(а); технике — критическое попадание как от праведного гнева с −1 к броску (ведущий).`);return log;}
  if(id==='lostokGland'){
    const day=Math.floor((Number(globalThis.game?.time?.worldTime)||0)/86400),broken=flag(actor,'lostokBroken');
    if(broken&&day<broken)throw Error(`Железы восстанавливаются до дня ${broken}.`);
    const r=await featureCheck(actor,{stat:'wp',purpose:'talent:lostok'},log,{modifier:20,label:'Лостокская операция: СВ +20'});
    if(!r.success){const n=(await log.roll('1d5')).total;await actor.setFlag(MOD,'lostokBroken',day+n);log.lines.push(`Сбой желёз: ${n} дн. без инъекций.`);return log;}
    log.lines.push('Железы готовы: примените озверин, забой, стимм или шпоры из снаряжения — без проверок побочных эффектов и без последствий злоупотребления.');return log;}
  return null;
}
