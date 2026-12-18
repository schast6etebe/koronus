import {insanityState,insanityDegree,traumaRemaining} from './runtime.mjs';
import {insanityBand,nextThreshold,GRADES,GRADE_MODIFIER,DISORDER_TYPES,DISORDER_BY_ID,DISORDER_THRESHOLDS,NEXT_GRADE,XP_PER_POINT} from './catalog.mjs';
import {insanitySource} from './points.mjs';
import {request} from '../weapons/runtime.mjs';
const esc=value=>foundry.utils.escapeHTML(String(value??''));
const sign=n=>n>0?`+${n}`:`${n}`;
const duration=seconds=>seconds>=86400?`${Math.ceil(seconds/86400)} дн.`:`${Math.max(1,Math.ceil(seconds/3600))} ч`;
const expiredDisorder=row=>row.temporary&&row.until!=null&&Number.isFinite(Number(globalThis.game?.time?.worldTime))&&Number(game.time.worldTime)>=row.until;
const disorderName=row=>`${DISORDER_BY_ID[row.type]?.name||row.type}${row.sub?`: ${row.sub}`:''}`;

function meter(points){
 const cells=[];
 for(let i=1;i<=10;i++){
  const threshold=i*10,lit=points>=threshold,mark=DISORDER_THRESHOLDS[threshold];
  cells.push(`<i class="${lit?'lit':''}${mark?' mark':''}${threshold===100?' end':''}" title="${threshold} очков${mark?` · расстройство (${GRADES[mark].toLowerCase()})`:threshold===100?' · персонаж удаляется из игры':''}"><s>${threshold}</s></i>`);
 }
 return `<div class="kor-ins-meter" aria-label="Шкала безумия">${cells.join('')}</div>`;
}
function disorderChoices(state,grade){
 const types=DISORDER_TYPES.filter(type=>type.grades.includes(grade)).map(type=>`<option value="new:${type.id}">Новое: ${esc(type.name)}</option>`);
 const old=state.disorders.filter(row=>!row.temporary&&NEXT_GRADE[row.grade]===grade).map(row=>`<option value="aggravate:${esc(row.id)}">Усугубить: ${esc(disorderName(row))} (${GRADES[row.grade].toLowerCase()} → ${GRADES[grade].toLowerCase()})</option>`);
 return [...old,...types].join('');
}
export function insanityPanel(actor,editable){
 const state=insanityState(actor),points=Number(actor.system.insanity)||0,degree=insanityDegree(actor),next=nextThreshold(points),isGM=!!game.user.isGM;
 const traumaPending=state.pending.filter(row=>row.kind==='trauma'),disorderPending=state.pending.filter(row=>row.kind==='disorder');
 const queued=state.traumas.filter(row=>!row.started),running=state.traumas.filter(row=>row.started&&(row.until==null||traumaRemaining(row)!==0));
 const disorders=state.disorders.filter(row=>!expiredDisorder(row));
 const dis=editable?'':' disabled';
 const parts=[];
 parts.push(`<div class="kor-ins-head"><div class="kor-ins-points"><b>${points}</b><span>очков безумия</span></div><div class="kor-ins-degree"><b>${esc(degree.name)}</b><span>${degree.removed?'персонаж удаляется из игры':`модификатор теста на травму: ${degree.modifier?sign(degree.modifier):'нет'}`}</span></div><div class="kor-ins-next"><b>${next??'—'}</b><span>${next?`следующий тест на травму${DISORDER_THRESHOLDS[next]?' и расстройство':''}`:'рубежей больше нет'}</span></div></div>${meter(points)}`);
 if(points>=100)parts.push('<p class="kor-ins-warn">100 очков безумия: по книге персонаж становится «Сумасшедшим» и удаляется из игры. Решение за ведущим.</p>');
 for(const row of traumaPending){
  const band=insanityBand(row.value??row.threshold);
  parts.push(`<fieldset class="kor-ins-card" data-ins-scope><legend>Тест на травму · ${row.threshold} очков</legend><p>Сила воли ${esc(sign(band.modifier||0))} (${esc(band.name)}). Провал — бросок по таблице «Психические травмы», +10 за каждую ступень провала.</p><button type="button" data-ins-run="check" data-id="${esc(row.id)}"${dis}>Бросить тест на травму</button></fieldset>`);
 }
 for(const row of disorderPending){
  const allowed=isGM||state.playerChoose;
  parts.push(`<fieldset class="kor-ins-card" data-ins-scope><legend>Расстройство · ${row.threshold} очков · ${GRADES[row.grade].toLowerCase()}</legend>${allowed?`<label>Что получает персонаж<select data-ins-field="choice">${disorderChoices(state,row.grade)}</select></label><label>Уточнение (чего боится, какая привычка)<input data-ins-field="sub" maxlength="60" placeholder="например: боязнь насекомых"></label><button type="button" data-ins-run="disorder" data-id="${esc(row.id)}"${dis}>Назначить расстройство</button>`:'<p>Расстройство определяет ведущий. Он может предложить выбрать игроку.</p>'}${isGM&&!state.playerChoose?'<button type="button" data-ins-run="playerChoose">Разрешить игроку выбрать самому</button>':''}</fieldset>`);
 }
 if(queued.length)parts.push(`<fieldset class="kor-ins-card"><legend>Травмы ждут конца сцены · ${queued.length}</legend>${queued.map(row=>`<p><b>${esc(row.name)}</b> · ${row.amount} ${row.unit==='hours'?'ч':'дн.'}<br>${esc(row.text)}</p>`).join('')}<button type="button" data-ins-run="startTraumas"${dis}>Сцена окончена — запустить травмы</button></fieldset>`);
 if(running.length)parts.push(`<fieldset class="kor-ins-card active"><legend>Действующие травмы · ${running.length}</legend>${running.map(row=>{const left=traumaRemaining(row);return `<p><b>${esc(row.name)}</b> · ${left==null?`${row.amount} ${row.unit==='hours'?'ч':'дн.'}, снимите вручную`:`осталось ${duration(left)}`}<br>${esc(row.text)}${row.manual?`<br><em>${esc(row.manual)}</em>`:''}<br><button type="button" data-ins-run="endTrauma" data-id="${esc(row.id)}"${dis}>Снять травму</button></p>`;}).join('')}</fieldset>`);
 parts.push(`<fieldset class="kor-ins-card"><legend>Психические расстройства · ${disorders.length}</legend>${disorders.length?disorders.map(row=>{const type=DISORDER_BY_ID[row.type];return `<div class="kor-ins-disorder" data-ins-scope><b>${esc(type?.name||row.type)}</b> <span class="kor-ins-grade ${esc(row.grade)}">${GRADES[row.grade]}${row.temporary?' · временное':''}</span><br><input data-ins-field="sub" maxlength="60" value="${esc(row.sub||'')}" placeholder="уточнение"${dis}><button type="button" data-ins-run="disorderSub" data-id="${esc(row.id)}"${dis}>Записать</button><button type="button" data-ins-run="disorderTest" data-id="${esc(row.id)}"${dis} title="Сила воли ${sign(GRADE_MODIFIER[row.grade])}">Тест СВ ${sign(GRADE_MODIFIER[row.grade])}</button>${isGM?`<button type="button" data-ins-run="removeDisorder" data-id="${esc(row.id)}">Убрать</button>`:''}<small>${esc(type?.text||'')}</small></div>`;}).join(''):'<p>Расстройств нет. Первое слабое появляется на 40 очках, серьёзное — на 60, острое — на 80.</p>'}</fieldset>`);
 if(state.history.length)parts.push(`<details><summary>История тестов на травму · ${state.history.length}</summary>${state.history.map(row=>`<p><b>${row.threshold}</b>: СВ ${row.rolled}/${row.target} (${sign(row.modifier)}) — ${row.success?'успех':`провал, ступеней ${row.degrees}`}${row.trauma?` → ${row.trauma.total} · ${esc(row.trauma.name)}`:''}</p>`).join('')}</details>`);
 parts.push(`<details><summary>Расстройства по книге</summary>${DISORDER_TYPES.map(type=>`<p><b>${esc(type.name)}</b> (${type.grades.map(g=>GRADES[g].toLowerCase()).join(', ')})<br>${esc(type.text)}${type.examples.length?`<br><em>${type.examples.map(esc).join(' · ')}</em>`:''}</p>`).join('')}<p>Тест, чтобы отстраниться от расстройства на сцену: Сила воли, слабое +10, серьёзное без модификатора, острое −10. Усугубить можно только расстройство, которое уже есть в более слабой форме; «Плоть слаба!» слабой формы не имеет.</p></details>`);
 if(isGM){
  const missing=Object.keys(DISORDER_THRESHOLDS).map(Number).filter(t=>t<=points&&!state.disorderThresholds.includes(t));
  parts.push(`<details><summary>Ведущий</summary><div data-ins-scope><label>Снять очков безумия за опыт (${XP_PER_POINT} ОО за очко, только с разрешения ведущего)<input type="number" min="1" max="${insanitySource(actor)}" value="1" data-ins-field="points"></label><button type="button" data-ins-run="reduce"${dis}>Снять и списать опыт</button><small>По книге это не снижает степень безумия и не лечит расстройства.</small></div>${missing.length?`<button type="button" data-ins-run="sync">Добавить расстройства по текущему значению (рубежи ${missing.join(', ')})</button>`:''}<button type="button" data-ins-run="reset" title="Исправление ошибки: тесты пойдут только выше текущего значения">Пересчитать рубежи по текущему значению</button></details>`);
 }
 parts.push('<p class="kor-ins-note">Не автоматизировано: фобия, немота, слепота и глухота, усталость от кошмаров, запрет действий при апатии и проверка Силы воли перед каждым тестом вне боя. Последствия расстройств определяет ведущий.</p>');
 return `<div class="kor-ins">${parts.join('')}</div>`;
}

function afterStateChange(actor,callback){
 let finished=false,hookId,timer;
 const finish=()=>{if(finished)return;finished=true;Hooks.off('updateActor',hookId);clearTimeout(timer);callback();};
 hookId=Hooks.on('updateActor',(doc,changes)=>{if(doc.id===actor.id&&foundry.utils.getProperty(changes,'flags.koronus.insanityState')!==undefined)finish();});
 timer=setTimeout(finish,6000);
}
export function bindInsanityPanel(actor,dialog,reopen){
 // Enter в поле уточнения не должен отправлять и закрывать всё окно.
 for(const input of dialog.element.querySelectorAll('[data-ins-field]'))input.addEventListener('keydown',event=>{if(event.key==='Enter')event.preventDefault();});
 for(const button of dialog.element.querySelectorAll('[data-ins-run]'))button.addEventListener('click',async()=>{
  const op=button.dataset.insRun,scope=button.closest('[data-ins-scope]'),field=name=>scope?.querySelector(`[data-ins-field="${name}"]`)?.value;
  button.disabled=true;
  try{
   if(op==='check')await request(actor,null,'insanity:check',{id:button.dataset.id});
   else{
    const context={operation:op,id:button.dataset.id};
    if(op==='disorder'){const [kind,value]=String(field('choice')||'').split(':');if(kind==='aggravate')context.aggravate=value;else context.type=value;context.sub=field('sub');}
    if(op==='disorderSub')context.sub=field('sub');
    if(op==='reduce')context.points=Number(field('points'));
    await request(actor,null,'insanity:manage',context);
   }
   afterStateChange(actor,reopen?()=>{dialog.close().then(reopen);}:()=>dialog.close());
  }catch(error){button.disabled=false;ui.notifications.warn(error.message);}
 });
}
