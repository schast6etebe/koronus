// Улучшения рода деятельности: таблицы рангов всех карьер, альтернативные ранги вместо обычных,
// покупка строки — через общую трату опыта (умения, таланты, пси-рейтинг, характеристики применяются сами).
import {talents} from '../core/talents.mjs';
import {canonical,talentEntries,repeatable,talentRank} from '../talents/model.mjs';
import {CATALOG,subName} from '../character/scripts/skills-catalog.mjs';
import {editSpeciality,statSources} from '../character/scripts/progression.mjs';
import {rankForXp,applyPurchase} from '../core/advance.mjs';
import {originChoice} from './catalog.mjs';
import {CAREER_TABLES,CAREER_STAT_COSTS,ALT_RANKS} from './career-advances-data.mjs';
import {checkRequirements,requirementLabel} from './requirements.mjs';
import {ELITE_BY_ID,elitesOf,VIA_ELITE} from './elite-packages.mjs';
import {OW_TALENT_ROWS} from './only-war-talents-data.mjs';
import {isOwCareer,owStatCosts,owAptitudes,OW_SKILL_ROWS,talentAptitudes,skillCost,talentCost,matches} from './only-war-careers.mjs';
export {CAREER_TABLES,CAREER_STAT_COSTS,ALT_RANKS};
const MOD='koronus';
export const ALT_RANK_BY_ID=Object.fromEntries(ALT_RANKS.map(a=>[a.id,a]));
export const VIA_CAREER='Улучшение рода деятельности';
export const VIA_FREE='Свободная трата опыта';
export const VIA_SKIPPED='Элитное улучшение с пропущенного ранга (×2, разрешил ведущий)';
/** 0.136.0: по книге («Чёрные рынки», «Руководство по персонажам-тау») улучшения пропущенного ранга — элитные: с разрешения ведущего, цена по умолчанию вдвое выше. */
const skippedRaw=raw=>{const r=row(raw);return [r.name,r.cost*2,r.type,r.req];};
const isGM=()=>!!globalThis.game?.user?.isGM;
/** 0.128.0: правило мира «Свободная трата опыта» (настройка koronus.freeXp; без настройки — выключено). */
export function freeXpOn(){const g=globalThis.game;if(!g?.settings?.settings?.has?.('koronus.freeXp'))return false;try{return !!g.settings.get('koronus','freeXp');}catch{return false;}}
const CAREER_NAMES=()=>Object.keys(CAREER_TABLES);
/** Таблицы для выбора в окне: своя, другие рода деятельности, альтернативные ранги (только в свободном режиме). */
export function freeSources(actor){
  const own=careerOf(actor);
  return {careers:CAREER_NAMES().map((name,n)=>({src:`k${n}`,name,source:CAREER_TABLES[name].source})).filter(x=>x.name!==own),
    alts:ALT_RANKS.map(a=>({src:`f${a.id}`,name:a.name,source:a.source,minRank:a.minRank}))};
}

// Разные переводы одного названия в таблицах книг и в справочниках системы.
const TALENT_ALIASES={'Благословление оружия':'Благословение оружия','Благословление предков':'Благословение предков','Обострённый чувства':'Обострённые чувства','Чувство Варпа':'Чутьё Варпа','Вспомнить всё':'Мнемоник','Сплетник':'Шпион','Вложенное знание':'Вложенные знания','Коварное перепрограммирование':'Коварное программирование','Очисть нечистое':'Очисти нечестивца','Проницательный глаз':'Проницательный взгляд'};
const SKILL_ALIASES={'Безопаность':'security','Сбор инфомрации':'inquiry','Медика':'medicae','Психическое чутьё':'psyniscience','Лазанье':'climb','Плаванье':'swim','Бесшумный шаг':'silentMove','Медика':'medicae','Пользование техники':'techUse','Химика':'chemUse','Звероводство':'wrangling','Воззвание':'invocation','Сбор информации':'inquiry','Скрытность':'concealment','Маскировка':'disguise','Ловкость рук':'sleightOfHand','Слежка':'shadowing','Выслеживание':'tracking','Подрывное дело':'demolitions','Кутёж':'carouse','Азартные игры':'gamble','Грамотность':'literacy','Дрессура':'wrangling','Химпользование':'chemUse','Психочувство':'psyniscience','Пси-чутьё':'psyniscience','Дознание':'inquiry','Ловкач':'contortionist'};
const SPECIALITY_SKILLS={'Ученое знание':'scholasticLore','Исполнитель':'performer','Обыденное знание':'commonLore','Запретное знание':'forbiddenLore','Учёное знание':'scholasticLore','Языкознание':'speakLanguage','Вождение':'drive','Пилотирование':'pilot','Навигация':'navigation','Тайный язык':'secretTongue','Шифры':'ciphers','Ремесло':'trade','Выступление':'performer'};
const SPEC_ALIASES={'Пространство Коронус':['Простор Коронус'],'Низкий готический':['Низкий готик'],'Высокий готический':['Высокий готик'],'Жаргон торговцев':['Жаргон Вольных торговцев'],
  'Глиссер':['Скиммер / ховер'],'Глиссеры':['Скиммер / ховер'],'Наземная техника':['Наземный транспорт'],'Звёздная':['Звёздная навигация'],'Планетарная':['Поверхность'],'Наземная':['Поверхность'],'Имперское Кредо':['Имперская вера','Имперское кредо'],'Имперское кредо':['Имперская вера'],
  'Вольные торговцы':['Вольных торговцев'],'Вольный торговец':['Вольные торговцы','Вольных торговцев'],'Нижние палубы':['Нижних палуб'],'Военные':['Военный'],'Корабел':['Кораблестроитель'],'Летописец':['Ремембрансер'],
  'Адептус Механикус':['Культ Механикус','Адептус Механикус'],'Культ Машины':['Культ Механикус'],'Тактика Импелиалис':['Тактика Империалис']};
/** Специализации, у которых в системе английские ключи. */
const SPEC_KEYS={pilot:{'Космические суда':'spacecraft','Воздушная техника':'flyers','Прыжковый ранец':'personal'},performer:{'Сказитель':'storyteller','Рассказчик':'storyteller','Певец':'singer','Танцор':'dancer'}};
const base0=n=>String(n).replace(/\s*†\s*$/,'').replace(/\s*\((?:Выберите|выберите) одн[уоа]\)$/,'').replace(/\s*\(×\d+\)$/,'').replace(/\s*\+\s*\d+$/,'').trim();
const base=n=>{const b=base0(n);return TALENT_ALIASES[b]||b;};
const tierOf=n=>{n=String(n).replace(/\s*†\s*$/,'').replace(/\s*\(×\d+\)$/,'');return /\+\s*20$/.test(n)?3:/\+\s*10$/.test(n)?2:1;};
const history=actor=>actor?.getFlag?.(MOD,'xpHistory')||[];
const row=r=>Array.isArray(r)?{name:r[0],cost:r[1],type:r[2],req:r[3]||''}:r;
const real=r=>String(row(r).name||'').trim().length>1;

/** Как купить строку: талант/умение/пси-рейтинг из справочника или ручная запись. */
export function advancePlan(actor,raw,rank,via=VIA_CAREER){
  const r=row(raw),name=base(r.name),times=Number(/\(×(\d+)\)/.exec(r.name)?.[1]||1);
  const pr=/^Пси-рейтинг\s*\(?(\d+)\)?$/.exec(name);
  if(pr){const want=Number(pr[1]),have=talentRank(actor,'Пси-рейтинг');
    return {kind:'talent',owned:have>=want,blocked:have<want-1,form:{type:'talent',talent:'Пси-рейтинг',specialization:'',cost:r.cost,rank,label:r.name,via}};}
  const sp=/^(.+?)\s*\(([^()]+)\)$/.exec(name);
  if(r.type==='Умение'&&sp&&SPECIALITY_SKILLS[sp[1]]){
    const key=SPECIALITY_SKILLS[sp[1]],names=[sp[2],...(SPEC_ALIASES[sp[2]]||[])];
    const subs=actor.system?.skills?.[key]?.specialities||{},direct=SPEC_KEYS[key]?.[sp[2]];
    const sub=direct&&subs[direct]?direct:Object.keys(subs).find(k=>names.some(x=>canonical(subName(key,k))===canonical(x)));
    if(sub){const tier=tierOf(r.name),adv=Number(actor.system.skills[key].specialities[sub].advance)||0;
      return {kind:'speciality',key,sub,tier,owned:adv>=tier,blocked:adv<tier-1,form:{type:'manual',cost:r.cost,rank,label:r.name,via}};}
  }
  const numbered=/^(.*?)\s*\((\d+)\)$/.exec(name),numDef=numbered&&talents.find(t=>canonical(t.name)===canonical(numbered[1])&&!t.specialized);
  if(r.type==='Талант'&&numDef){const want=Number(numbered[2]),have=talentRank(actor,numDef.name);
    return {kind:'talent',owned:have>=want,blocked:have<want-1,form:{type:'talent',talent:numDef.name,specialization:'',cost:r.cost,rank,label:r.name,via}};}
  if(r.type==='Талант'){
    const m=/^(.*?)\s*\((.+)\)$/.exec(name),direct=talents.find(t=>[name,name.replace(/!$/,''),name+'!'].some(n=>canonical(t.name)===canonical(n))),
      spec=m&&talents.find(t=>t.specialized&&canonical(t.name)===canonical(TALENT_ALIASES[m[1]]||m[1]));
    const def=direct||spec;
    if(def&&!/^Психическ(ий|ие) при[её]м/.test(name)){
      const choose=spec&&!direct&&/^выберите|^любое|^любой|^любая/i.test(m[2]);
      const full=spec&&!direct?`${spec.name} (${m[2]})`:def.name,owned=!choose&&talentEntries(actor).some(t=>canonical(t.name)===canonical(full));
      return {kind:'talent',choose,owned:owned&&!repeatable.has(canonical(def.name)),form:{type:'talent',talent:def.name,specialization:spec&&!direct?(choose?'':m[2]):'',cost:r.cost,rank,label:r.name,via},times};}
  }
  if(r.type==='Умение'||SKILL_ALIASES[name]){const alias=SKILL_ALIASES[name],sk=CATALOG.find(s=>s.group!=='other'&&(s.key===alias||canonical(s.name)===canonical(name)));
    if(sk){const tier=tierOf(r.name),adv=Number(actor.system.skills?.[sk.key]?.advance)||0;
      return {kind:'skill',owned:adv>=tier,blocked:adv<tier-1,form:{type:'skill',skill:sk.key,cost:r.cost,rank,label:r.name,via}};}}
  const owned=history(actor).some(h=>h.label===r.name&&(h.via===via||h.source===via||h.source==='Улучшение чудилы'));
  return {kind:'manual',owned,form:{type:'manual',cost:r.cost,rank,label:r.name,via}};
}

/** Одобренные ведущим альтернативные ранги персонажа: [{id, rank}]. */
export const altRanksOf=actor=>(actor?.getFlag?.(MOD,'altRanks')||[]).filter(x=>ALT_RANK_BY_ID[x.id]);
export const careerOf=actor=>originChoice(actor,'career');

/** Таблицы на листе: ранги карьеры, где альтернативный ранг подменяет свой. */
export function careerAdvanceView(actor,src='own'){
  const career=careerOf(actor),table=CAREER_TABLES[career],alts=altRanksOf(actor);
  const used=Number(actor.system?.experience?.used)||0,rank=rankForXp(used),left=(Number(actor.system?.experience?.total)||0)-used;
  const free=freeXpOn();
  if(isOwCareer(career)&&(!src||src==='own'))return {...owView(actor,career,rank,left),career,free,src:'own',sources:free?freeSources(actor):null,stats:statView(actor,career,left),elites:eliteSections(actor,rank,left)};
  if(free&&src&&src!=='own'){const v=freeView(actor,src,rank,left);if(v)return {...v,career,free,src,sources:freeSources(actor),stats:statView(actor,career,left)};}
  const ranks=[];
  for(let i=0;i<8;i++){
    const alt=alts.find(x=>Number(x.rank)===i+1),def=alt?ALT_RANK_BY_ID[alt.id]:null,rows=(def?def.rows:table?.ranks?.[i]||[]).map((r,j)=>[r,j]).filter(([r])=>real(r));
    ranks.push({rank:i+1,open:i+1<=rank,alt:def?{id:def.id,name:def.name,source:def.source,special:def.special}:null,
      rows:rows.map(([raw,j])=>{const r=row(raw),p=advancePlan(actor,r,i+1),chk=r.req?checkRequirements(actor,r.req):{ok:true,unmet:[],unknown:[],text:''};
        const free=i+1<=rank&&!p.owned&&!p.blocked&&r.cost<=left;
        return {...r,idx:`${def?def.id:'c'}:${i}:${j}`,kind:p.kind,choose:!!p.choose,owned:p.owned,reqOk:chk.ok,reqLabel:requirementLabel(chk),canBuy:free&&chk.ok,needsGM:free&&!chk.ok};}),
      // 0.129.0: базовая таблица ранга, заменённого альтернативным, открывается со следующего ранга.
      base:def&&table?.ranks?.[i]?{open:rank>i+1,opensAt:i+2,elite:true,rows:(table.ranks[i]||[]).map((r,j)=>[r,j]).filter(([r])=>real(r)).map(([r,j])=>skippedView(actor,r,`b:${i}:${j}`,i+1,rank>i+1,left))}:null});
  }
  // 0.130.0: таблицы взятых элитных наборов — открыты всегда, покупка записывается на текущий ранг.
  const elites=eliteSections(actor,rank,left);
  return {career,source:table?.source||null,known:!!table,rank,left,ranks,elites,stats:statView(actor,career,left),free,src:'own',sources:free?freeSources(actor):null};
}
function eliteSections(actor,rank,left){
  return elitesOf(actor).map(x=>{const p=ELITE_BY_ID[x.id];return {id:p.id,name:p.name,source:p.source,special:p.special||'',spec:x.spec||'',
    rows:p.rows.map((r,j)=>viewRow(actor,r,`e${p.id}:${rank-1}:${j}`,rank,true,left,VIA_ELITE))};}).filter(e=>e.rows.length);
}
// ---------- 0.132.0: специальности Only War — покупка по склонностям ----------
/** Покупаемые таланты: всё, что есть в таблицах Rogue Trader и Only War (особенности рас и рангов сюда не входят). */
let OW_TALENT_LIST=null;
export function owTalentList(){
  if(OW_TALENT_LIST)return OW_TALENT_LIST;
  const key=n=>String(n).toLowerCase().replaceAll('ё','е').trim(),reqs=new Map();
  const add=(name,req)=>{const b=String(name).replace(/\s*†\s*$/,'').replace(/\s*\(×\d+\)$/,'').replace(/\s*\(.*\)$/,'').trim();if(!reqs.has(key(b)))reqs.set(key(b),req||'');};
  for(const c of Object.values(CAREER_TABLES))for(const r of c.ranks)for(const x of r)if(x[2]==='Талант')add(x[0],x[3]);
  for(const a of ALT_RANKS)for(const x of a.rows){const r=row(x);if(r.type==='Талант')add(r.name,r.req);}
  for(const r of OW_TALENT_ROWS)add(r[0],r[4]);
  OW_TALENT_LIST=talents.filter(t=>reqs.has(key(t.name))&&!/^пси-рейтинг$/i.test(t.name)).map(t=>({base:t.name,name:t.specialized?`${t.name} (Выберите одно)`:t.name,req:reqs.get(key(t.name))||''}))
    .sort((a,b)=>a.base.localeCompare(b.base,'ru'));
  return OW_TALENT_LIST;
}
/** Строки окна: умения и таланты с ценой по склонностям персонажа. */
/** 0.135.0: пси-рейтинг Only War растёт не быстрее, чем у астропата RT по рангам (таблица «Великий астропат»). */
export function psyCapForRank(rank){
  let cap=1;(CAREER_TABLES['Великий астропат']?.ranks||[]).slice(0,Math.max(1,rank)).forEach(r=>r.forEach(x=>{const m=/^Пси-рейтинг\s*\(?(\d+)\)?$/.exec(x[0]);if(m)cap=Math.max(cap,Number(m[1]));}));
  return cap;
}
const psyRankFor=n=>{for(let r=1;r<=8;r++)if(psyCapForRank(r)>=n)return r;return null;};
export function owRows(actor){
  const apt=owAptitudes(actor),psy=/пси-рейтинг/i;
  const skills=OW_SKILL_ROWS.map((r,j)=>({raw:[r.name,skillCost(apt,r),'Умение',r.req],idx:`ws:0:${j}`,m:matches(apt,r.apt),apt:r.apt,own:r.own,group:'skill'}));
  // 0.150.0: таланты Rogue Trader без строки в таблицах Only War не оцениваются автоматически — их берут как «Особое улучшение» (цену утверждает ведущий). Исключение — «Владение …оружием»: у Only War оно устроено иначе, цена по своему правилу.
  const tal=owTalentList().filter(r=>!talentAptitudes(r.base,r.req).own||/^Владение /i.test(r.base)).map((r,j)=>{const info=talentAptitudes(r.base,r.req);
    return {raw:[r.name,talentCost(apt,info),'Талант',info.req||r.req],idx:`wt:0:${j}`,m:matches(apt,info.apt),apt:info.apt,own:info.own,tier:info.tier,src:info.source,group:'talent'};});
  const extra=[];
  if(apt.includes('Псайкерство')){const pr=Math.max(0,...talentEntries(actor).filter(t=>psy.test(t.name)).map(t=>Number(/\((\d+)\)/.exec(t.name)?.[1])||0));
    const rank=rankForXp(Number(actor.system?.experience?.used)||0),need=psyRankFor(pr+1),lock=!need||need>rank;
    if(pr<10)extra.push({raw:[`Пси-рейтинг (${pr+1})`,200*(pr+1),'Талант',''],idx:`wp:0:${pr+1}`,m:2,apt:['Сила воли','Псайкерство'],own:false,tier:0,lock,
      src:`Only War, стр. 90: 200 ОО × новый пси-рейтинг. Своё правило: не быстрее астропата RT — ${need?`пси-рейтинг ${pr+1} с ранга ${need}`:`пси-рейтинг ${pr+1} в RT недоступен`}${lock?' (пока закрыто)':''}.`,group:'talent'});}
  return [...extra,...skills,...tal];
}
function owView(actor,career,rank,left){
  const rows=owRows(actor).map(x=>({...viewRow(actor,x.raw,x.idx,rank,!x.lock,left,VIA_CAREER),aptMatch:x.m,apt:x.apt,own:x.own,tier:x.tier||0,src:x.src||'',group:x.group}));
  return {ow:true,known:true,source:'Only War RU 1.05',rank,left,aptitudes:owAptitudes(actor),ranks:[],owSkills:rows.filter(r=>r.group==='skill'),owTalents:rows.filter(r=>r.group==='talent')};
}
/** Строка пропущенного ранга: цена ×2; игроку — только запрос ведущему, ведущий покупает сразу. */
const skippedView=(actor,raw,idx,rankNo,open,left)=>{const x=skippedRaw(raw),v=viewRow(actor,x,idx,rankNo,open,left,VIA_SKIPPED),ok=open&&!v.owned&&!v.blocked&&v.cost<=left;
  return {...v,elite:true,canBuy:ok&&v.reqOk&&isGM(),needsGM:ok&&!(v.reqOk&&isGM())};};
const viewRow=(actor,raw,idx,rankNo,open,left,via)=>{const r=row(raw),p=advancePlan(actor,r,rankNo,via),chk=r.req?checkRequirements(actor,r.req):{ok:true,unmet:[],unknown:[],text:''};
  const ok=open&&!p.owned&&!p.blocked&&r.cost<=left;
  return {...r,idx,kind:p.kind,choose:!!p.choose,owned:p.owned,reqOk:chk.ok,reqLabel:requirementLabel(chk),canBuy:ok&&chk.ok,needsGM:ok&&!chk.ok};};
/** Чужая таблица в свободном режиме: k<n> — род деятельности, f<id> — альтернативный ранг (строки — на его минимальном ранге). */
function freeView(actor,src,rank,left){
  if(src[0]==='k'){const name=CAREER_NAMES()[Number(src.slice(1))],t=CAREER_TABLES[name];if(!t)return null;
    return {viewName:name,source:t.source,known:true,rank,left,ranks:Array.from({length:8},(_,i)=>({rank:i+1,open:i+1<=rank,alt:null,
      rows:(t.ranks?.[i]||[]).map((r,j)=>[r,j]).filter(([r])=>real(r)).map(([r,j])=>viewRow(actor,r,`${src}:${i}:${j}`,i+1,i+1<=rank,left,VIA_FREE))}))};}
  if(src[0]==='f'){const a=ALT_RANK_BY_ID[src.slice(1)];if(!a)return null;const i=Math.max(0,(Number(a.minRank)||1)-1);
    return {viewName:a.name,source:a.source,known:true,rank,left,ranks:[{rank:i+1,open:i+1<=rank,alt:{id:a.id,name:a.name,source:a.source,special:a.special},
      rows:a.rows.map((r,j)=>[r,j]).filter(([r])=>real(r)).map(([r,j])=>viewRow(actor,r,`${src}:${i}:${j}`,i+1,i+1<=rank,left,VIA_FREE))}]};}
  return null;
}
const STAT_LABEL={ws:'Ближний бой',bs:'Дальний бой',s:'Сила',t:'Выносливость',ag:'Ловкость',int:'Интеллект',per:'Восприятие',wp:'Сила воли',fel:'Товарищество'};
const STEP_LABEL=['Простой','Средний','Отточенный','Предельный'];
const statCostsOf=career=>CAREER_STAT_COSTS[career]||owStatCosts(career);
function statView(actor,career,left){
  const costs=statCostsOf(career);if(!costs)return [];
  return Object.entries(costs).map(([k,list])=>{let steps=0;try{steps=statSources(actor.system,{},k).steps??0;}catch{}
    const next=steps<4?list[steps]:null;return {key:k,label:STAT_LABEL[k],costs:list,steps,next,nextLabel:next!=null?STEP_LABEL[steps]:'предел',canBuy:next!=null&&next<=left};});
}
function findRow(actor,idx){
  const [src,ri,j]=String(idx).split(':'),i=Number(ri),career=careerOf(actor);
  if(src==='ws'||src==='wt'||src==='wp'){if(!isOwCareer(career))throw Error('Эти строки — только для специальностей Only War.');
    const x=owRows(actor).find(r=>r.idx===String(idx));if(!x)throw Error('Неизвестное улучшение.');
    if(x.lock)throw Error('Этот пси-рейтинг откроется на том же ранге, что и у астропата Rogue Trader.');
    return {r:row(x.raw),i:rankForXp(Number(actor.system?.experience?.used)||0)-1,via:VIA_CAREER};}
  if(src[0]==='e'){const id=src.slice(1);if(!elitesOf(actor).some(x=>x.id===id))throw Error('Этот элитный набор не взят.');
    const r=ELITE_BY_ID[id]?.rows?.[Number(j)];if(!r)throw Error('Неизвестное улучшение.');
    return {r:row(r),i:rankForXp(Number(actor.system?.experience?.used)||0)-1,via:VIA_ELITE,elite:id};}
  if(src[0]==='k'||src[0]==='f'){if(!freeXpOn())throw Error('Свободная трата опыта выключена ведущим.');
    const r=src[0]==='k'?CAREER_TABLES[CAREER_NAMES()[Number(src.slice(1))]]?.ranks?.[i]?.[Number(j)]:ALT_RANK_BY_ID[src.slice(1)]?.rows?.[Number(j)];
    if(!r)throw Error('Неизвестное улучшение.');if(src[0]==='f'&&i+1!==(Number(ALT_RANK_BY_ID[src.slice(1)].minRank)||1))throw Error('Неверный ранг.');
    return {r:row(r),i,via:VIA_FREE};}
  if(src==='b'){const alt=altRanksOf(actor).find(x=>Number(x.rank)===i+1);if(!alt)throw Error('Этот ранг не заменён альтернативным.');
    if(rankForXp(Number(actor.system?.experience?.used)||0)<=i+1)throw Error(`Этот ранг заменён альтернативным; его обычная таблица откроется с ранга ${i+2}.`);
    const r=CAREER_TABLES[career]?.ranks?.[i]?.[Number(j)];if(!r)throw Error('Неизвестное улучшение.');return {r:row(skippedRaw(r)),i,via:VIA_SKIPPED,skipped:true};}
  if(src==='c'){const alt=altRanksOf(actor).find(x=>Number(x.rank)===i+1);
    if(alt)throw Error(`Этот ранг заменён альтернативным; улучшения его обычной таблицы покупаются только как элитные (с ранга ${i+2}, по разрешению ведущего, вдвое дороже).`);
    const r=CAREER_TABLES[career]?.ranks?.[i]?.[Number(j)];if(!r)throw Error('Неизвестное улучшение.');return {r:row(r),i};}
  const alt=altRanksOf(actor).find(x=>x.id===src&&Number(x.rank)===i+1);if(!alt)throw Error('Этот альтернативный ранг не выбран.');
  const r=ALT_RANK_BY_ID[src].rows[Number(j)];if(!r)throw Error('Неизвестное улучшение.');return {r:row(r),i};
}
export async function buyCareerAdvance(actor,idx,{specialization,force=false}={}){
  const {r,i,via=VIA_CAREER,elite,skipped}=findRow(actor,idx),rank=rankForXp(Number(actor.system.experience?.used)||0);
  if(r.req&&!force&&!globalThis.game?.user?.isGM){const chk=checkRequirements(actor,r.req);if(!chk.ok)throw Error(`Требования не выполнены (${requirementLabel(chk)}). Отметьте «Просить разрешение ГМ».`);}
  if(skipped&&!force&&!globalThis.game?.user?.isGM)throw Error('Улучшения с пропущенного ранга — элитные: нужно разрешение ведущего (кнопка «Запросить»).');
  if(i+1>rank)throw Error(`Ранг ${i+1} ещё не открыт.`);
  const p=advancePlan(actor,r,i+1,via);if(p.owned)throw Error('Это улучшение уже куплено.');if(p.blocked)throw Error('Сначала купите предыдущую ступень умения.');
  const s0=String(idx).split(':')[0],form={...p.form,tableChecked:true};if(s0!=='c'&&via===VIA_CAREER)form.altRank=s0;if(elite)form.elite=elite;if(p.choose){if(!specialization)throw Error('Укажите специализацию таланта.');form.specialization=specialization;}
  await applyPurchase(actor,form);
  if(p.kind==='speciality')await actor.update(editSpeciality(actor.system,p.key,p.sub,p.tier));
  return p;
}
export async function buyCareerStat(actor,key){
  const career=careerOf(actor),list=statCostsOf(career)?.[key];if(!list)throw Error('Для этого рода деятельности нет цен характеристик.');
  const steps=statSources(actor.system,{},key).steps??0;if(steps>=4)throw Error('Достигнут предел повышения характеристики.');
  await applyPurchase(actor,{type:'stat',stat:key,cost:list[steps],rank:rankForXp(Number(actor.system.experience?.used)||0),label:`${STAT_LABEL[key]} — ${STEP_LABEL[steps].toLowerCase()} (+5)`,via:VIA_CAREER});
}
