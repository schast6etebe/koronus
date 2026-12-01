import {CATALOG_BY_KEY,subName} from './skills-catalog.mjs';
/** Galactic Warfare Rogue Trader 3rd: native-actor compatible characteristic and skill progression. */
export const STAT_KEYS=Object.freeze({ws:'weaponSkill',bs:'ballisticSkill',s:'strength',t:'toughness',ag:'agility',int:'intelligence',per:'perception',wp:'willpower',fel:'fellowship'});
export const STAT_NAMES=Object.freeze({ws:'Навык ближнего боя',bs:'Навык стрельбы',s:'Сила',t:'Стойкость',ag:'Ловкость',int:'Интеллект',per:'Восприятие',wp:'Сила воли',fel:'Общительность'});
export const STAT_SHORT=Object.freeze({ws:'WS',bs:'BS',s:'S',t:'T',ag:'Ag',int:'Int',per:'Per',wp:'WP',fel:'Fel'});
export const SHORT_TO_ID=Object.freeze(Object.fromEntries(Object.entries(STAT_SHORT).map(([id,code])=>[code.toLowerCase(),id])));
export const STAT_OPTIONS=Object.freeze(Object.keys(STAT_KEYS).map(id=>({id,short:STAT_SHORT[id],name:STAT_NAMES[id]})));
export const DEFAULT_SKILL_FORMULA='@char + @train + @mod + @other + @situation';
const KEY_PATTERN=/^[A-Za-z][A-Za-z0-9]*$/;
export function safeSkillKey(value){return typeof value==='string' && KEY_PATTERN.test(value);}
export function integer(value,min=-1000,max=1000){
  const s=String(value??'').trim();if(!/^-?\d+$/.test(s))throw new Error('Введите целое число.');
  const n=Number(s);if(!Number.isSafeInteger(n)||n<min||n>max)throw new Error(`Допустимые значения: от ${min} до ${max}.`);
  return n;
}
export function statSources(system,flags,id){
  const key=STAT_KEYS[id], raw=system?.characteristics?.[key];if(!raw)return null;
  const base=Number(raw.base)||0, advance=Number(raw.advance)||0, modifier=Number(raw.modifier)||0;
  const stored=flags?.characteristicSources?.[id];
  const bookOrigin=Number(flags?.originStatBonus?.[id])||0;
  const origin=(stored && Number.isFinite(Number(stored.origin))?Number(stored.origin):0)+bookOrigin;
  // If other modules changed the original modifier, reflect the change rather than hiding it.
  const other=modifier-origin;
  const equipment=Number(flags?.featureStats?.[id]?.value)||0;
  const total=base+advance+modifier+equipment;
  const steps=advance>=0 && advance<=20 && advance%5===0?advance/5:null;
  return {id,key,base,advance,modifier,origin,bookOrigin,other,total,bonus:Math.floor((Math.floor(total/10)+(Number(flags?.featureStats?.[id]?.bonusAdd)||0))*(flags?.featureStats?.[id]?.bonusMultiplier??1)),equipment,steps,
    upgradeLocked:steps===null,hasOrigin:!!stored,formula:`${base} + (${origin}) + (${other}) + (${advance}) = ${total}${equipment?` (снаряжение ${equipment>=0?'+':''}${equipment})`:''}`};
}
export function statPips(source){return [1,2,3,4].map(level=>({level,active:(source?.steps??0)>=level,locked:!source||source.upgradeLocked}));}
export function editStat(system,flags,id,base,origin,other){
  const current=statSources(system,flags,id);
  if(!current)throw new Error('Характеристика отсутствует в исходном персонаже.');
  const b=integer(base,0,1000),o=integer(origin,-500,500),x=integer(other,-500,500);
  return {
    [`system.characteristics.${current.key}.base`]:b,
    [`system.characteristics.${current.key}.modifier`]:o+x-current.bookOrigin,
    [`flags.koronus.characteristicSources.${id}`]:{origin:o-current.bookOrigin}
  };
}
export function editAdvance(system,flags,id,level){
  const current=statSources(system,flags,id);
  if(!current)throw new Error('Характеристика отсутствует в исходном персонаже.');
  if(current.upgradeLocked)throw new Error('В Rogue Trader уже записан нестандартный уровень прокачки; проверь его в штатном листе.');
  const n=integer(level,0,4);
  return {[`system.characteristics.${current.key}.advance`]:n*5};
}
export function resolveCharacteristic(raw){
  const s=String(raw??'').trim().toLowerCase();
  if(SHORT_TO_ID[s])return SHORT_TO_ID[s];
  return Object.keys(STAT_KEYS).find(id=>id===s || STAT_KEYS[id].toLowerCase()===s)||null;
}
export function skillCharacteristic(skill){
  const candidates=[skill?.selectedCharacteristic,skill?.characteristic,...(Array.isArray(skill?.characteristics)?skill.characteristics:[])];
  for(const candidate of candidates){const found=resolveCharacteristic(candidate);if(found)return found;}
  return null;
}
export function skillTier(raw){
  const n=Number(raw)||0;
  if(n>=10 && n%10===0)return Math.min(3,Math.trunc(n/10)+1);
  return Math.max(0,Math.min(3,Math.trunc(n)));
}
export function nativeSkillAdvance(current,level){
  const n=integer(level,0,3);
  // The Rogue Trader 3rd template defines advance as 0 / 1 / 2 / 3.
  // Keep any imported nonstandard representation from being overwritten silently.
  if(Number(current)>=10 && Number(current)%10===0 && n>0)
    throw new Error('У навыка нестандартная шкала обучения; измените её через штатный лист.');
  return n;
}
export function trainingBonus(level){return level<=1?0:(level-1)*10;}
// Only these twenty skills have the core Rogue Trader Basic distinction.
export const BASIC_SKILLS=new Set(Object.keys(CATALOG_BY_KEY).filter(k=>CATALOG_BY_KEY[k].group==='basic'));
export function isBasicSkill(key){return BASIC_SKILLS.has(key);}
/** 0 = unavailable; advanced 1 = permitted at half-stat; 2/3/4 = trained/+10/+20.
 * For Basic: 0 = untrained at half-stat; 1/2/3 = trained/+10/+20.
 */
export function advancedStage(rawAdvance,flag=false){
  const learned=skillTier(rawAdvance);
  return learned?learned+1:(flag?1:0);
}
export function skillStage(rawAdvance,isBasic,baseAccess=false){
  return isBasic?skillTier(rawAdvance):advancedStage(rawAdvance,baseAccess);
}
export function stageToAdvance(stage,isBasic,current=0){
  const value=integer(stage,0,isBasic?3:4);
  return nativeSkillAdvance(current,isBasic?value:Math.max(0,value-1));
}
export function skillPips(stage,basic){
  const count=basic?3:4;
  const names=basic?['Изучен','+10','+20']:['Базовый: половина характеристики','Изучен','+10','+20'];
  return Array.from({length:count},(_,i)=>({level:i+1,active:stage>=i+1,title:names[i]}));
}
/** Deterministic expression parser, no JavaScript eval or Function. */
export function evaluateSkillFormula(formula,values){
  const source=String(formula??'').trim();
  if(!source||source.length>170)throw new Error('Формула пустая или слишком длинная.');
  const compact=source.replace(/\s+/g,'');
  const tokens=compact.match(/@[a-zA-Z]+|\d+(?:\.\d+)?|[()+*/-]/g)||[];
  if(tokens.join('')!==compact||tokens.length>70)throw new Error('Формула содержит недопустимые символы.');
  let i=0;
  function atom(){
    const token=tokens[i++];
    if(token==='('){const v=sum();if(tokens[i++]!==')')throw new Error('Незакрытая скобка в формуле.');return v;}
    if(token==='-')return -atom();
    if(token==='+')return atom();
    if(token?.startsWith('@')){
      const key=token.slice(1);
      if(!['char','train','mod','other','situation'].includes(key))throw new Error(`Неизвестное поле ${token}.`);
      return Number(values[key])||0;
    }
    if(/^\d+(\.\d+)?$/.test(token||''))return Number(token);
    throw new Error('Ошибка синтаксиса формулы.');
  }
  function product(){let v=atom();while(['*','/'].includes(tokens[i])){const op=tokens[i++],rhs=atom();if(op==='/'&&rhs===0)throw new Error('Деление на ноль.');v=op==='*'?v*rhs:v/rhs;}return v;}
  function sum(){let v=product();while(['+','-'].includes(tokens[i])){const op=tokens[i++],rhs=product();v=op==='+'?v+rhs:v-rhs;}return v;}
  const value=sum();if(i!==tokens.length||!Number.isFinite(value))throw new Error('Ошибка формулы.');
  return Math.trunc(value);
}
export function calculateSkillTarget(skill,characteristics,options={}){
  const id=skillCharacteristic(skill),char=characteristics.find(s=>s.id===id);
  const level=skillTier(options.advance??skill?.advance);
  const basic=Boolean(options.isBasic);
  const advancedBase=Boolean(options.advancedBase);
  const charValue=Number(char?.value)||0;
  const useHalf=level===0&&(basic||advancedBase);
  const effectiveChar=useHalf?Math.floor(charValue/2):charValue;
  const vars={char:effectiveChar,train:trainingBonus(level),mod:Number(skill?.modifier)||0,
    other:Number(options.other)||0,situation:Number(options.situation)||0};
  const formula=options.formula||DEFAULT_SKILL_FORMULA;
  const raw=evaluateSkillFormula(formula,vars);
  return {raw,target:Math.max(0,Math.min(100,raw)),level,basic,advancedBase,
    characteristic:id,charValue,effectiveChar,vars,formula,
    canRoll:basic||level>0||advancedBase,untrainedAdvanced:level===0&&!basic&&!advancedBase};
}
export function editSkill(actorSystem,key,change){
  if(!safeSkillKey(key)||!actorSystem?.skills?.[key])throw new Error('Навык отсутствует в Rogue Trader.');
  const skill=actorSystem.skills[key];
  if(change.kind==='tier')return {[`system.skills.${key}.advance`]:nativeSkillAdvance(skill.advance,change.level)};
  if(change.kind==='modifier')return {[`system.skills.${key}.modifier`]:integer(change.value,-500,500)};
  if(change.kind==='characteristic'){
    const id=resolveCharacteristic(change.value);if(!id)throw new Error('Неизвестная характеристика.');
    const short=STAT_SHORT[id];
    const updates={[`system.skills.${key}.characteristic`]:short};
    if(Object.hasOwn(skill,'selectedCharacteristic'))updates[`system.skills.${key}.selectedCharacteristic`]=short;
    if(Array.isArray(skill.characteristics)&&!skill.characteristics.includes(short))
      updates[`system.skills.${key}.characteristics`]=[...skill.characteristics,short];
    return updates;
  }
  throw new Error('Неизвестное изменение навыка.');
}
export function editSpeciality(system,key,subkey,level){
  if(!safeSkillKey(key)||!safeSkillKey(subkey))throw new Error('Некорректная специализация.');
  const sub=system?.skills?.[key]?.specialities?.[subkey];
  if(!sub)throw new Error('Специализация отсутствует в Rogue Trader.');
  const n=integer(level,0,3),prefix=`system.skills.${key}.specialities.${subkey}`;
  return {[`${prefix}.advance`]:n,[`${prefix}.taken`]:n>0};
}
export function displaySkillRows(system,characteristics,flags={},prettyName=x=>x){
  return Object.entries(system?.skills||{}).map(([key,skill])=>{
    const id=skillCharacteristic(skill), current=characteristics.find(s=>s.id===id);
    const formula=flags.skillFormulas?.[key]||DEFAULT_SKILL_FORMULA;
    const other=Number(flags.skillOther?.[key])||0;
    const basic=isBasicSkill(key);
    const advancedBase=Boolean(flags.skillBasicAccess?.[key]);
    let computed;try{computed=calculateSkillTarget(skill,characteristics,{isBasic:basic,advancedBase,formula,other});}catch{computed=null;}
    const level=skillTier(skill.advance),stage=skillStage(skill.advance,basic,advancedBase);
    const subFlags=flags.specialityBasicAccess?.[key]||{};
    const specialities=Object.entries(skill.specialities||{}).map(([subkey,sub])=>{
      const subStage=sub.taken?Math.max(2,skillTier(sub.advance)+1):subFlags[subkey]?1:0;
      return {key:subkey,label:subName(key,subkey),stage:subStage,level:subStage,
        pips:skillPips(subStage,false),known:subStage>0,taken:Boolean(sub.taken),custom:false};
    });
    return {key,name:CATALOG_BY_KEY[key]?.name||prettyName(skill.label||key),
      charId:id,short:current?.short||'—',value:computed?.canRoll?computed.target:'—',
      valid:Boolean(computed),canRoll:computed?.canRoll||false,stage,level,basic,modifier:Number(skill.modifier)||0,
      other,formula,pips:skillPips(stage,basic),specialities,hasSpecialities:specialities.length>0,
      untrainedAdvanced:computed?.untrainedAdvanced||false,formulaExample:computed?.raw??'—',
      group:CATALOG_BY_KEY[key]?.group||'other'
    };
  });
}
