// Исцеление (базовая книга, гл. IX «Исцеление» и умение «Медика», стр. 82).
// Легко ранен: урон ≤ 2×БВ — 1 урон в день (постельный режим: БВ в день).
// Тяжело ранен: урон > 2×БВ — 1 урон в неделю (постельный режим: БВ в неделю).
// Критически ранен: урон > ран — сам не лечится; постельный режим под присмотром врача — 1 критический в неделю.
// Первая помощь: полное действие, тест Медики — легко раненому БИ медика, иначе 1. Раз на одни раны.
// Длительный уход: тест Медики в конце дня (легко) / недели (тяжело, критически): успех — вдвое больше + 1 за ступень;
// провал на 2–3 ступени — +1 урон лёгким и тяжёлым; на 4+ — 1к10 урона всем пациентам. Пациентов до БИ, −10 за лишнего.
// Усталость: −1 уровень за час отдыха, 8 часов подряд — вся. Урон характеристикам: 1 очко в час.
// «Это просто царапина»: лечится как легко раненый. «Наложение рук»: +БСВ за очко судьбы; первая помощь лёгкому — БСВ+БИ.
import {hasTalent} from '../talents/model.mjs';

const num=v=>Number(v)||0;
import {effectiveStat} from '../features/model.mjs';
const bonusOf=(actor,stat)=>{try{return effectiveStat(actor,stat).bonus;}catch{return 0;}};
const effBonus=async(actor,stat)=>bonusOf(actor,stat);

export function woundState(actor,tb){
  const max=num(actor.system?.wounds?.max),value=num(actor.system?.wounds?.value),damage=Math.max(0,max-value),critical=Math.max(0,-value);
  const category=damage<=0?'none':critical>0?'critical':damage<=2*tb?'light':'heavy';
  const treatAs=category!=='none'&&hasTalent(actor,'Это просто царапина')?'light':category;
  return {max,value,damage,critical,category,treatAs};
}
export const CATEGORY_LABEL={none:'не ранен',light:'легко ранен',heavy:'тяжело ранен',critical:'критически ранен'};

async function heal(actor,amount){if(amount<=0)return 0;const max=num(actor.system.wounds.max),v=num(actor.system.wounds.value),nv=Math.min(max,v+amount);await actor.update({'system.wounds.value':nv});return nv-v;}
async function hurt(actor,amount){if(amount<=0)return;await actor.update({'system.wounds.value':num(actor.system.wounds.value)-amount});}

/** Первая помощь. Медик и пациент — документы актёров. */
export async function firstAid(medic,patient,log,{useFate=false}={}){
  const {featureCheck}=await import('../features/runtime.mjs');
  const tb=await effBonus(patient,'t'),st=woundState(patient,tb);
  if(st.category==='none')throw Error(`${patient.name} не ранен.`);
  const treated=patient.getFlag('koronus','firstAid');
  if(treated&&num(treated.damage)>=st.damage)throw Error('Эти раны уже обработаны первой помощью — дальше нужен длительный уход.');
  const combat=globalThis.game?.combat;
  if(combat?.started&&combat.combatants?.some?.(c=>c.actor?.id===medic.id)){const {spendAction}=await import('../weapons/runtime.mjs');await spendAction(medic,2,false,false,false,'Первая помощь');}
  const r=await featureCheck(medic,{skill:'medicae',purpose:'firstAid'},log,{label:`${medic.name}: Медика · первая помощь`});
  await patient.setFlag('koronus','firstAid',{damage:st.damage});
  if(!r.success){log.lines.push('Первая помощь не удалась; эти раны считаются обработанными.');return 0;}
  const ib=await effBonus(medic,'int'),wpb=await effBonus(medic,'wp'),ministration=hasTalent(medic,'Наложение рук');
  let amount=st.treatAs==='light'?ib+(ministration?wpb:0):1;
  if(st.treatAs==='light'&&ministration)log.lines.push(`Наложение рук: первая помощь лёгкому — БСВ + БИ = ${amount}.`);
  if(useFate&&ministration){const {payFate}=await import('../combat/fate.mjs');if(await payFate(medic,{log})){amount+=wpb;log.lines.push(`Наложение рук: очко судьбы — ещё +${wpb}.`);}}
  const healed=await heal(patient,amount);
  if(st.treatAs!==st.category)log.lines.push(`${patient.name}: Это просто царапина — лечится как легко раненый.`);
  log.lines.push(`${patient.name}: снято ${healed} урона (${CATEGORY_LABEL[st.category]}).`);
  await patient.setFlag('koronus','firstAid',{damage:woundState(patient,tb).damage});
  return healed;
}

/** Ход времени у ведущего. hours — сколько прошло. options.rest: Set uuid отдыхающих (постельный режим и сон),
 *  options.care: {patientUuid: medicUuid} — длительный уход. */
export async function advanceTime(actors,hours,{rest=new Set(),care={}}={},log){
  hours=Math.max(0,num(hours));const days=Math.floor(hours/24);
  const byUuid=new Map(actors.map(a=>[a.uuid,a]));
  const medicLoad={};for(const m of Object.values(care))medicLoad[m]=(medicLoad[m]||0)+1;
  for(const actor of actors){
    const lines=[],resting=rest.has(actor.uuid);
    // Усталость.
    const fat=num(actor.system?.fatigue?.value);
    if(fat>0&&resting){const left=hours>=8?0:Math.max(0,fat-Math.floor(hours));if(left!==fat){await actor.update({'system.fatigue.value':left});lines.push(`усталость ${fat} → ${left}`);}}
    // Урон характеристикам — 1 очко в час.
    const sd={...(actor.getFlag('koronus','statDamage')||{})};let sdChanged=false;
    for(const k of Object.keys(sd)){const nv=Math.max(0,num(sd[k])-Math.floor(hours));if(nv!==num(sd[k])){sdChanged=true;lines.push(`урон характеристике ${k}: ${sd[k]} → ${nv}`);}if(nv)sd[k]=nv;else delete sd[k];}
    if(sdChanged){await actor.update({'flags.koronus.-=statDamage':null});if(Object.keys(sd).length)await actor.setFlag('koronus','statDamage',sd);}
    // Раны — по дням.
    const clock=num(actor.getFlag('koronus','healClock'))+days;let weekDays=num(actor.getFlag('koronus','healWeek'));
    const medicUuid=care[actor.uuid],medic=medicUuid?byUuid.get(medicUuid)||(await globalThis.fromUuid?.(medicUuid)):null;
    const tb=await effBonus(actor,'t');let healedTotal=0,before=woundState(actor,tb);
    for(let d=0;d<days;d++){
      weekDays++;
      const st=woundState(actor,tb);if(st.category==='none'){weekDays=0;break;}
      const daily=st.treatAs==='light',weekly=!daily&&weekDays>=7;
      if(!daily&&!weekly)continue;
      if(weekly||daily)weekDays=0;
      if(st.treatAs==='critical'&&!(resting&&medic))continue;
      let base=st.treatAs==='critical'?(resting&&medic?1:0):(resting?tb:1);
      if(medic&&(daily||weekly)){
        const {featureCheck}=await import('../features/runtime.mjs');
        const extra=Math.max(0,(medicLoad[medicUuid]||1)-await effBonus(medic,'int'));
        const r=await featureCheck(medic,{skill:'medicae',purpose:'extendedCare'},log,{modifier:-10*extra,label:`${medic.name}: длительный уход за ${actor.name}${extra?` (−${10*extra}: лишние пациенты)`:''}`});
        if(r.success){let amount=2*Math.max(1,base)+num(r.degrees);if(hasTalent(medic,'Наложение рук'))lines.push('Наложение рук: можно потратить очко судьбы кнопкой «Первая помощь / уход» — +БСВ.');healedTotal+=await heal(actor,amount);continue;}
        const fail=num(r.degrees);
        if(fail>=4){const d10=(await log.roll('1d10')).total;await hurt(actor,d10);lines.push(`уход провален на ${fail}: +${d10} урона`);continue;}
        if(fail>=2&&st.category!=='critical'){await hurt(actor,1);lines.push(`уход провален на ${fail}: +1 урон`);continue;}
      }
      healedTotal+=await heal(actor,base);
    }
    await actor.update({'flags.koronus.healClock':clock,'flags.koronus.healWeek':weekDays});
    if(healedTotal)lines.push(`раны: снято ${healedTotal} урона (${CATEGORY_LABEL[before.category]} → ${CATEGORY_LABEL[woundState(actor,tb).category]})`);
    if(healedTotal&&before.treatAs!==before.category)lines.push('Это просто царапина: лечится как легко раненый');
    const fa=actor.getFlag('koronus','firstAid');if(fa&&woundState(actor,tb).damage<num(fa.damage))await actor.setFlag('koronus','firstAid',{damage:woundState(actor,tb).damage});
    if(lines.length)log.lines.push(`${actor.name}: ${lines.join('; ')}.`);
  }
  return log;
}

/** Окно ведущего «Прошло время». preset — часы (24 для «Прошли сутки») или null для ввода. */
export async function openTimeDialog(presetHours=null){
  const game=globalThis.game;if(!game.user.isGM)throw Error('Время двигает ведущий.');
  const actors=game.actors.contents.filter(a=>['acolyte','npc'].includes(a.type)&&a.system?.wounds&&(a.hasPlayerOwner||num(a.system.wounds.max)-num(a.system.wounds.value)>0||num(a.system.fatigue?.value)>0));
  const medics=game.actors.contents.filter(a=>['acolyte','npc'].includes(a.type)&&num(a.system?.skills?.medicae?.advance)>0);
  const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const rows=actors.map(a=>{const st=woundState(a,bonusOf(a,'t'));return `<tr><td>${esc(a.name)}</td><td>${CATEGORY_LABEL[st.category]}${st.critical?` (крит. ${st.critical})`:''}; уст. ${num(a.system.fatigue?.value)}</td><td><input type="checkbox" name="rest-${a.id}" checked></td><td><select name="care-${a.id}"><option value="">—</option>${medics.filter(m=>m.id!==a.id).map(m=>`<option value="${m.uuid}">${esc(m.name)}</option>`).join('')}</select></td></tr>`;}).join('');
  const content=`${presetHours==null?`<label>Прошло <input type="number" name="amount" value="8" min="0" style="width:70px"> <select name="unit"><option value="1">часов</option><option value="24" selected>суток</option><option value="168">недель</option></select></label>`:`<p>Прошли сутки (24 часа).</p>`}
    <p style="font-size:11px">Отдых — постельный режим и сон (лечение быстрее, снимается усталость). Уход — кто ведёт длительный уход (тест Медики раз в день или неделю).</p>
    <table style="font-size:12px"><tr><th>Персонаж</th><th>Состояние</th><th>Отдых</th><th>Уход</th></tr>${rows}</table>
    <label><input type="checkbox" name="clock" checked> Сдвинуть игровое время Foundry</label>`;
  const res=await foundry.applications.api.DialogV2.prompt({window:{title:presetHours==null?'Прошло время':'Прошли сутки'},position:{width:560},content,ok:{label:'Применить',callback:(e,b)=>{const f=b.form,v=n=>f.elements[n]?.value,c=n=>!!f.elements[n]?.checked;return {hours:presetHours??num(v('amount'))*num(v('unit')),clock:c('clock'),rest:new Set(actors.filter(a=>c('rest-'+a.id)).map(a=>a.uuid)),care:Object.fromEntries(actors.map(a=>[a.uuid,v('care-'+a.id)]).filter(([,m])=>m))};}}});
  if(!res)return null;
  const {createEventLog}=await import('../weapons/runtime.mjs'),log=createEventLog();
  await advanceTime(actors,res.hours,res,log);
  if(res.clock&&res.hours)await game.time.advance(res.hours*3600);
  const label=res.hours%24===0?`${res.hours/24} сут.`:`${res.hours} ч.`;
  await ChatMessage.create({speaker:{alias:'Время'},content:`<p><b>Прошло ${label}</b></p><p>${log.lines.join('</p><p>')||'Изменений нет.'}</p>`,rolls:log.rolls});
  return log;
}

/** Запрос игрока «Первая помощь»: медик — персонаж игрока, пациент — отмеченная цель или он сам. */
export async function firstAidAction(actor,c){
  const {createEventLog}=await import('../weapons/runtime.mjs'),log=createEventLog();
  const patient=c.patient?await globalThis.fromUuid(c.patient):actor;const p=patient?.actor||patient;
  if(!p)throw Error('Пациент не найден.');
  await firstAid(actor,p,log,{useFate:!!c.useFate});
  return log;
}
export async function requestFirstAid(actor){
  const game=globalThis.game,target=Array.from(game.user.targets||[])[0]?.actor;
  const patient=target||actor;
  const ministration=hasTalent(actor,'Наложение рук');
  const ok=await foundry.applications.api.DialogV2.prompt({window:{title:'Первая помощь'},content:`<p>${actor.name} оказывает первую помощь: <b>${patient.name}</b>${target?'':' (себе — отметьте цель клавишей T, чтобы лечить другого)'}.</p>${ministration?'<label><input type="checkbox" name="fate"> Наложение рук: потратить очко судьбы (+БСВ)</label>':''}`,ok:{label:'Лечить',callback:(e,b)=>({useFate:!!b.form.elements.fate?.checked})}});
  if(!ok)return null;
  const {request}=await import('../weapons/runtime.mjs');
  return request(actor,null,'heal:firstAid',{patient:patient.uuid,useFate:ok.useFate});
}
export function registerHealing(){
  import('../weapons/runtime.mjs').then(W=>W.registerFeatureAction('heal:firstAid',firstAidAction,{preflight:()=>{}}));
}
