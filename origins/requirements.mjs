// Проверка требований улучшений («Ловкость 30, Уклонение», «Командование+10», «Парное оружие (Стрельба)»).
// Каждое условие: характеристика с числом, умение (со ступенью +10/+20) или талант. Что не распознано — «проверяет ведущий».
import {advancePlan} from './career-advances.mjs';
import {statSources} from '../character/scripts/progression.mjs';
import {CATALOG} from '../character/scripts/skills-catalog.mjs';
import {talents} from '../core/talents.mjs';
import {canonical} from '../talents/model.mjs';

export const STAT_BY_NAME={'ближний бой':'ws','навык ближнего боя':'ws','нбб':'ws','дальний бой':'bs','навык дальнего боя':'bs','ндб':'bs','сила':'s','выносливость':'t','стойкость':'t',
  'ловкость':'ag','интеллект':'int','восприятие':'per','сила воли':'wp','товарищество':'fel','общительность':'fel'};
const NONE=/^(—|-|нет|нет требований|)$/i;
const clean=s=>String(s||'').replace(/[«»"]/g,'').replace(/\s+/g,' ').trim();
/** Разбить строку требований на условия; «или» внутри условия — альтернативы. */
export function parseRequirements(text){
  const t=clean(text);if(NONE.test(t))return [];
  // Запятые внутри скобок не делят: «Парное оружие (Стрельба, Рукопашное)».
  const parts=[];let depth=0,cur='';for(const ch of t){if(ch==='(')depth++;if(ch===')')depth--;if((ch===','||ch===';')&&depth===0){parts.push(cur);cur='';}else cur+=ch;}parts.push(cur);
  return parts.map(p=>p.trim()).filter(Boolean).map(p=>p.split(/\s+или\s+/i).map(x=>x.trim()).filter(Boolean));
}
const statValue=(actor,key)=>{try{return Number(statSources(actor.system,actor.flags?.koronus||{},key)?.total)||0;}catch{return Number(actor.system?.characteristics?.[{ws:'weaponSkill',bs:'ballisticSkill',s:'strength',t:'toughness',ag:'agility',int:'intelligence',per:'perception',wp:'willpower',fel:'fellowship'}[key]]?.base)||0;}};
const SPECIALIST=/^(обыденн|обыд\.|учён|учен|запретн|навигац|вождени|пилотирован|ремесл|шифр|языкознан|тайный язык|исполнител|связи)/i;
/** Проверить одно условие. Возвращает 'ok' | 'no' | 'unknown'. */
export function checkClause(actor,c){
  c=c.replace(/\s+-\s+.*$/,'').replace(/[†*]/g,'').trim();if(!c)return 'ok';
  const s=/^(.+?)\s+(\d{2,3})(?:\s+(.+))?$/.exec(c);
  if(s&&STAT_BY_NAME[s[1].toLowerCase()]){const ok=statValue(actor,STAT_BY_NAME[s[1].toLowerCase()])>=Number(s[2]);if(!ok)return 'no';return s[3]?checkClause(actor,s[3]):'ok';}
  const name=c.replace(/\s*\+\s*(\d+)$/,'+$1');
  const t=advancePlan(actor,{name,type:'Талант',cost:0},1);if(t.kind==='talent')return t.owned?'ok':'no';
  const k=advancePlan(actor,{name,type:'Умение',cost:0},1);if(['skill','speciality'].includes(k.kind))return k.owned?'ok':'no';
  if(SPECIALIST.test(name)&&/\(/.test(name))return 'no';
  return 'unknown';
}
/** Итог: {ok, unmet:[условия не выполнены], unknown:[не распознано — решает ведущий], text}. */
export function checkRequirements(actor,text){
  const clauses=parseRequirements(text),unmet=[],unknown=[];
  for(const alts of clauses){const res=alts.map(a=>checkClause(actor,a));
    if(res.includes('ok'))continue;if(res.every(r=>r==='unknown'))unknown.push(alts.join(' или '));else unmet.push(alts.join(' или '));}
  return {ok:!unmet.length&&!unknown.length,unmet,unknown,text:clean(text)};
}
/** Короткая подпись для листа: «✓ требования выполнены» / «нет: …» / «проверяет ведущий: …». */
export function requirementLabel(r){
  if(!r||!r.text)return '';
  if(r.ok)return `✓ ${r.text}`;
  return [r.unmet.length?`нет: ${r.unmet.join(', ')}`:'',r.unknown.length?`проверяет ведущий: ${r.unknown.join(', ')}`:''].filter(Boolean).join(' · ');
}
/** Требования таланта по книгам: из таблиц родов деятельности и альтернативных рангов, иначе из описания («Требования: …»). */
let REQ_INDEX=null;
export async function talentRequirementIndex(){
  if(REQ_INDEX)return REQ_INDEX;const {CAREER_TABLES}=await import('./career-advances-data.mjs');REQ_INDEX=new Map();
  const add=(name,req)=>{const k=canonical(String(name).replace(/\s*\(.*$/,''));if(req&&!REQ_INDEX.has(k))REQ_INDEX.set(k,req);};
  for(const t of Object.values(CAREER_TABLES))for(const rank of t.ranks||[])for(const r of rank)if(r[2]==='Талант')add(r[0],r[3]);
  try{const {ALT_RANKS}=await import('./career-advances-data.mjs');for(const a of ALT_RANKS||[])for(const r of a.rows||[]){const x=Array.isArray(r)?r:[r.name,r.cost,r.type,r.req];if(x[2]==='Талант')add(x[0],x[3]);}}catch{}
  for(const t of talents){const m=/Требования:\s*([^.]+)/.exec(t.notes||'');if(m)add(t.name,m[1]);
    // 0.118.2: описание книги «Требования: нет» важнее строки отдельной таблицы (у эксплоратора «Крепкое телосложение» — «Имплантаты Механикус»).
    if(m&&/^\s*нет\s*$/i.test(m[1])){const k=canonical(String(t.name).replace(/\s*\(.*$/,''));if(REQ_INDEX.get(k)==='Имплантаты Механикус')REQ_INDEX.delete(k);}}
  return REQ_INDEX;
}
export async function talentRequirement(name){return (await talentRequirementIndex()).get(canonical(String(name).replace(/\s*\(.*$/,'')))||'';}
