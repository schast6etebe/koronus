// Данные для фигурки персонажа: броня и раны по зонам, состояния, поле, руки. Чистые функции, без обращения к Foundry.
import {ZONE_IDS,ZONE_LABELS,DEFAULT_ARMOR_LEVELS,armorVisual} from './figure-shapes.mjs';

/** Состояния: подпись, значок Font Awesome и «тон» (bad — опасное, warn — мешает, info — особое). */
export const STATE_VIEW={
  dead:['Мёртв','fa-skull','bad'],unconscious:['Без сознания','fa-bed','bad'],helpless:['Беспомощность','fa-hand-holding-medical','bad'],
  burning:['Горение','fa-fire','bad'],stunned:['Оглушение','fa-face-dizzy','warn'],prone:['Сбит с ног','fa-person-falling','warn'],
  grappled:['В захвате','fa-link','warn'],restrained:['Опутан','fa-link','bad'],pinned:['Подавление огнём','fa-crosshairs','warn'],
  surprised:['Врасплох','fa-triangle-exclamation','warn'],blind:['Слепота','fa-eye-slash','warn'],deaf:['Глухота','fa-ear-deaf','warn'],
  numb:['Нет осязания','fa-ban','warn'],disarmed:['Оружие выбито','fa-hand','warn'],transfixed:['Скован взором','fa-eye','warn'],
};
export const FEAR_VIEW={
  startle:'Вздрогнул',trembling:'Дрожь',retreat:'Отступает',paralysis:'Паралич от страха',panic:'Паника',unconscious:'Обморок от страха',
  vomiting:'Рвота',mania:'Мания',collapse:'Срыв',stupor:'Ступор',hallucinations:'Галлюцинации',
};
const num=v=>Number(v)||0;

/**
 * Какие попадания ещё «на теле». Журнал попаданий не чистится при лечении, поэтому идём от новых к старым
 * и берём ровно столько потерянных ран, сколько их сейчас не хватает до максимума.
 */
export function activeHits(history=[],deficit=0){
  let left=Math.max(0,Math.trunc(num(deficit)));
  const result=[];
  for(const hit of [...(Array.isArray(history)?history:[])].reverse()){
    if(left<=0)break;
    const loss=Math.max(0,Math.trunc(num(hit?.loss)));
    if(!loss||!ZONE_IDS.includes(hit?.zone))continue;
    const part=Math.min(loss,left);left-=part;
    result.push({zone:hit.zone,loss:part,type:hit.type||'',time:num(hit.time)});
  }
  return result.reverse();
}
/** Тяжесть раны зоны относительно максимума Ран: 0 нет, 1 лёгкая, 2 заметная, 3 тяжёлая. */
export function hitSeverity(loss,max){
  const l=num(loss),m=Math.max(1,num(max));
  return l<=0?0:l/m>=.3?3:l/m>=.12?2:1;
}
export const HEALTH_TONE=(percent,dead=false)=>dead?'dead':percent==null?'ok':percent>66?'ok':percent>33?'warn':'bad';

/**
 * Собирает всё, что нужно любому стилю.
 * @param input zones [{id,name,rating,visualRating}], levels, toughnessBonus, field {active,carried,overloaded,rating},
 *  healthPercent, wounds {value,max}, history [{zone,loss}], conditions [id], bleeding, fatigue, fear [{mode}], weapons, woundLabel.
 */
export function figureModel(input={}){
  const {zones=[],levels=DEFAULT_ARMOR_LEVELS,toughnessBonus=0,field={},wounds={},history=[],conditions=[],bleeding=false,fatigue=0,fear=[],weapons=[],woundLabel=''}=input;
  const max=num(wounds.max),value=wounds.value==null?null:num(wounds.value);
  const percent=input.healthPercent!=null?Math.max(0,Math.min(100,num(input.healthPercent))):max>0&&value!=null?Math.max(0,Math.min(100,Math.round(value*100/max))):null;
  const deficit=max>0&&value!=null?Math.max(0,max-value):0;
  const hits=activeHits(history,deficit);
  const tb=Math.max(0,num(toughnessBonus));
  const byZone={};
  for(const id of ZONE_IDS){
    const z=zones.find(row=>row.id===id)||{name:ZONE_LABELS[id],rating:0};
    const rating=num(z.rating),total=tb+rating,vis=armorVisual(z.visualRating??z.rating,levels);
    const mine=hits.filter(h=>h.zone===id),loss=mine.reduce((s,h)=>s+h.loss,0);
    byZone[id]={id,name:z.name||ZONE_LABELS[id],rating,toughness:tb,total,level:vis.level,opacity:vis.opacity,
      hit:{loss,count:mine.length,severity:hitSeverity(loss,max),last:mine.length?mine[mine.length-1]:null}};
  }
  const ids=new Set(conditions);
  if(bleeding)ids.add('bleeding');
  const fieldReady=Boolean(field.active&&field.carried&&!field.overloaded&&num(field.rating)>0);
  const fieldState=fieldReady?'on':field.overloaded?'overload':num(field.rating)>0?'off':'none';
  const fieldLabel=fieldReady?`АКТИВНО · ${field.rating}`:field.overloaded?'ПЕРЕГРУЗКА':num(field.rating)>0?'ВЫКЛЮЧЕНО':'НЕТ ПОЛЯ';
  const dead=ids.has('dead')||Boolean(input.bleedingDead);
  const states=[];
  for(const [id,[label,icon,tone]] of Object.entries(STATE_VIEW))if(ids.has(id))states.push({id,label,icon,tone});
  if(ids.has('bleeding'))states.splice(Math.min(states.length,2),0,{id:'bleeding',label:input.bleedingDead?'Истёк кровью':'Кровотечение',icon:'fa-droplet',tone:'bad'});
  if(num(fatigue)>0)states.push({id:'fatigue',label:`Утомление ${num(fatigue)}`,icon:'fa-bolt',tone:'warn'});
  for(const f of Array.isArray(fear)?fear:[])if(f&&!f.recovered&&FEAR_VIEW[f.mode])states.push({id:`fear-${f.mode}`,label:FEAR_VIEW[f.mode],icon:'fa-ghost',tone:'warn'});
  if(fieldReady)states.push({id:'field',label:`Поле ${field.rating}`,icon:'fa-shield-halved',tone:'info'});
  const hands={rightArm:null,leftArm:null};
  const held=weapons.filter(w=>w&&w.equipped&&w.carried!==false);
  for(const w of held){
    const view={name:w.name||'Оружие',kind:w.kind==='melee'?'melee':'ranged',ammo:w.kind==='melee'||w.ammo==null?'':`${num(w.ammo)}/${num(w.ammoMax)}`};
    const hand=w.heldHand==='leftArm'?'leftArm':w.heldHand==='rightArm'?'rightArm':!hands.rightArm?'rightArm':'leftArm';
    if(!hands[hand])hands[hand]=view;
    else if(!hands[hand==='rightArm'?'leftArm':'rightArm'])hands[hand==='rightArm'?'leftArm':'rightArm']=view;
  }
  return {
    health:{percent,value,max,tone:HEALTH_TONE(percent,dead),dead,label:woundLabel||''},
    zones:byZone,toughnessBonus:tb,
    field:{state:fieldState,label:fieldLabel,rating:num(field.rating),ready:fieldReady},
    flags:{burning:ids.has('burning'),bleeding:ids.has('bleeding'),dead,unconscious:ids.has('unconscious')||ids.has('helpless'),stunned:ids.has('stunned'),
      blind:ids.has('blind'),bound:ids.has('restrained')||ids.has('grappled'),prone:ids.has('prone')},
    states,hands,totalHitLoss:hits.reduce((s,h)=>s+h.loss,0),
  };
}
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
/** Строки под фигуркой: что в руках и значки состояний. */
export function figureChips(model){
  const hand=(side,label)=>{const w=model.hands[side];
    return `<span class="kor-fig-hand${w?' held':''}" title="${esc(w?`${label}: ${w.name}${w.ammo?' · патроны '+w.ammo:''}`:`${label}: пусто`)}"><i class="fa-solid ${w?w.kind==='melee'?'fa-khanda':'fa-gun':'fa-hand'}"></i><b>${label[0]}</b>${w?`<span class="kor-fig-hand-name">${esc(w.name)}</span>${w.ammo?`<em>${esc(w.ammo)}</em>`:''}`:'<small>пусто</small>'}</span>`;};
  const chips=model.states.length?model.states.map(s=>`<span class="kor-chip tone-${s.tone}" title="${esc(s.label)}"><i class="fa-solid ${s.icon}"></i>${esc(s.label)}</span>`).join(''):'<span class="kor-chip tone-ok"><i class="fa-solid fa-circle-check"></i>Состояний нет</span>';
  return `<div class="kor-fig-info"><div class="kor-fig-hands">${hand('rightArm','Правая рука')}${hand('leftArm','Левая рука')}</div><div class="kor-fig-chips">${chips}</div></div>`;
}
