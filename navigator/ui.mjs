import {NAVIGATOR_POWERS,NAVIGATOR_BY_ID,navigatorMutationAt} from './catalog.mjs';
import './runtime.mjs';
import {effectiveStat} from '../features/model.mjs';
import {test} from '../core/rules.mjs';
import {spendAction} from '../weapons/runtime.mjs';
import {canAct} from '../weapons/states.mjs';
import {originChoice,confirmedOriginChoice} from '../origins/catalog.mjs';
import {hasTalent} from '../talents/model.mjs';
const esc=s=>foundry.utils.escapeHTML(String(s??''));
const value=(r,k)=>r?.get?.(k)??r?.object?.[k]??r?.[k];
export {navigatorAllowed,navigatorView} from './view.mjs';
import {navigatorAllowed,navigatorView,ranks} from './view.mjs';
export async function navigatorLibrary(actor){
 if(!navigatorAllowed(actor))throw Error('Силы навигатора доступны при наличии таланта «Сила навигатора» или рода занятий «Навигатор».');
 const known=new Set(navigatorView(actor).map(p=>p.id));
 return foundry.applications.api.DialogV2.wait({window:{title:'Силы навигатора',resizable:true},position:{width:720,height:680},
  content:`<div class="kor-navigator-library"><p>Силы главы VII базовой книги, «Сквозь шторм» и «Руководства по силам Варпа в пространстве Коронус». Действия на борту доступны каждому навигатору без изучения. При изучении бросается Выносливость +10 против мутации. Стоимость ОО запишите в журнале.</p><input type="search" data-navigator-search placeholder="Найти силу по названию или эффекту"><div class="kor-navigator-list">${NAVIGATOR_POWERS.filter(p=>!known.has(p.id)&&!p.ship).map(p=>`<button type="button" data-navigator-learn="${p.id}" data-search="${esc((p.name+' '+p.description).toLocaleLowerCase('ru'))}"><strong>${esc(p.name)}</strong><small>${p.book==='storm'?'«Сквозь шторм»':p.book==='navis'?'«Руководство по силам Варпа»':'Базовая книга'} · ${p.stat==='wp'?'Сила воли':'Восприятие'} · ${p.action==='full'?'полное действие':p.action==='free'?'свободное действие':'частичное действие'}</small><span>${esc(p.description)}</span></button>`).join('')||'<p>Все силы уже изучены.</p>'}</div></div>`,
  buttons:[{action:'close',label:'Закрыть',default:true}],render:(_event,dialog)=>{
   const root=dialog.element,input=root.querySelector('[data-navigator-search]');
   input.addEventListener('input',()=>{const query=input.value.trim().toLocaleLowerCase('ru');for(const row of root.querySelectorAll('[data-navigator-learn]'))row.hidden=!row.dataset.search.includes(query);});
   root.addEventListener('click',async event=>{const row=event.target.closest('[data-navigator-learn]');if(!row||row.disabled)return;row.disabled=true;
    try{const id=row.dataset.navigatorLearn;if(!NAVIGATOR_BY_ID[id]||navigatorView(actor).some(p=>p.id===id))throw Error('Сила уже изучена или не найдена.');await navigatorMutationCheck(actor,NAVIGATOR_BY_ID[id].name);await actor.update({[`flags.koronus.navigatorPowers.${id}`]:{id,rank:1}});await dialog.close();}
    catch(error){row.disabled=false;ui.notifications.warn(error.message||String(error));}
   });
  }});
}
export async function navigatorUpgrade(actor,id){
 const power=navigatorView(actor).find(p=>p.id===id);if(!power||power.rank>=3)throw Error('Силу нельзя усилить.');
 if(!await foundry.applications.api.DialogV2.confirm({window:{title:`Усилить «${power.name}»?`},content:'Новый уровень требует проверки на мутацию. Стоимость опыта запишите в журнале.'}))return;
 await navigatorMutationCheck(actor,power.name);
 await actor.update({[`flags.koronus.navigatorPowers.${id}`]:{id,rank:power.rank+1}});
}
async function navigatorMutationCheck(actor,label){
 const toughness=effectiveStat(actor,'t').value,target=toughness+10,roll=await new Roll('1d100').evaluate(),result=test(Number(roll.total),target);
 await roll.toMessage({speaker:ChatMessage.getSpeaker({actor}),flavor:`Навигатор · сопротивление мутации после «${label}»: ${roll.total} против ${target} — ${result.success?'успех':'провал'}`});
 if(result.success)return;
 const history=actor.getFlag('koronus','navigatorMutations')||[];
 const incompatible={
  'Вытянутое тело':['Раздутое тело'],
  'Иссохшее тело':['Раздутое тело'],
  'Раздутое тело':['Вытянутое тело','Иссохшее тело']
 };
 for(let attempt=0;attempt<100;attempt++){
  const mutationRoll=await new Roll('1d100').evaluate(),n=Number(mutationRoll.total),mutation=navigatorMutationAt(n);
  const repeat=history.some(row=>row.name===mutation||incompatible[mutation]?.includes(row.name));
  await mutationRoll.toMessage({speaker:ChatMessage.getSpeaker({actor}),flavor:`Навигатор · таблица 7-1: ${n} → ${mutation}.${repeat?' Уже есть или несовместима: переброс.':' Записана в раздел «Мутации» на вкладке «Таланты»; автоматические эффекты действуют сразу, остальное применяет ведущий.'}`});
  if(repeat)continue;
  await actor.update({'flags.koronus.navigatorMutations':[...history,{name:mutation,roll:n,source:label}]});
  return;
 }
 throw Error('Не удалось выбрать новую мутацию после 100 бросков. Ведущий определяет результат.');
}
// ---------- применение: собрать условия на клиенте, рассчитать у ведущего ----------
const myToken=actor=>{const c=globalThis.canvas;return c?.tokens?.controlled?.find(t=>t.actor?.uuid===actor.uuid)?.document||actor.getActiveTokens?.()[0]?.document||null;};
const marked=()=>Array.from(game.user?.targets||[]).map(t=>t.document||t).filter(t=>t?.actor);
/** Точка на сцене: следующий щелчок левой кнопкой. */
function pickPoint(message){
 return new Promise((resolve,reject)=>{const stage=globalThis.canvas?.stage;if(!stage)return reject(Error('Сцена не открыта.'));
  ui.notifications.info(message);
  const done=ev=>{stage.off('pointerdown',done);window.removeEventListener('keydown',esc);const p=ev.getLocalPosition?.(stage)||ev.data?.getLocalPosition?.(stage);p?resolve({x:p.x,y:p.y}):reject(Error('Точка не выбрана.'));};
  const esc=e=>{if(e.key==='Escape'){stage.off('pointerdown',done);window.removeEventListener('keydown',esc);reject(Error('Отменено.'));}};
  stage.on('pointerdown',done);window.addEventListener('keydown',esc);});
}
/** Предпросмотр зоны «взгляда в глаз»: кто попадёт, кто отворачивается (+30). */
async function areaDialog(actor,power,source){
 const {gazeTargets}=await import('./runtime.mjs'),{gazeRadius}=await import('./catalog.mjs');
 const ask=async smoke=>{const radius=gazeRadius({smoke}),list=gazeTargets(source,radius);
  const noAvert=power.id==='redTide'&&power.rank>=3,friendly=t=>t.disposition===source.disposition;
  const rows=list.map(t=>`<label class="kor-nav-target"><input type="checkbox" name="avert" value="${esc(t.uuid)}" ${friendly(t)&&!noAvert?'checked':''} ${noAvert?'disabled':''}> ${esc(t.name)} — отворачивается (+30)</label>`).join('')||'<p>В зоне никого нет.</p>';
  return foundry.applications.api.DialogV2.wait({window:{title:`${power.name}: зона ${radius} м`},
   content:`<p>${esc(power.description)}</p><label><input type="checkbox" name="smoke" ${smoke?'checked':''}> Туман или дым (5 м)</label><p><b>В зоне (${list.length}):</b></p>${rows}${noAvert?'<p>Мастер: отвернуться нельзя.</p>':''}`,
   buttons:[{action:'go',label:'Применить',default:true,callback:(e,b)=>({smoke:b.form.elements.smoke.checked,averts:[...b.form.querySelectorAll('[name=avert]:checked')].map(x=>x.value),again:b.form.elements.smoke.checked!==smoke})},{action:'cancel',label:'Отмена'}]});};
 let smoke=false;for(let i=0;i<3;i++){const r=await ask(smoke);if(!r||r==='cancel')return null;if(r.again){smoke=r.smoke;continue;}return r;}
 return null;
}
/** Свой корабль в космическом бою: выделенный или единственный. */
function myShip(){
 const scene=globalThis.canvas?.scene;if(!scene?.getFlag?.('koronus','spaceBattle'))throw Error('Сила работает в космическом бою: откройте сцену боя.');
 const own=Array.from(scene.tokens).filter(t=>t.actor?.getFlag?.('koronus','spaceShip')&&t.actor.testUserPermission(game.user,'OWNER'));
 const picked=globalThis.canvas.tokens.controlled.map(t=>t.document).find(t=>own.includes(t))||(own.length===1?own[0]:null);
 if(!picked)throw Error('Выделите свой корабль на сцене космического боя.');
 return {sceneId:scene.id,shipTokenId:picked.id};
}
export async function useNavigatorPower(actor,id,extra={}){
 if(!navigatorAllowed(actor))throw Error('Нужен талант «Сила навигатора» или род занятий «Навигатор».');
 const power=navigatorView(actor).find(p=>p.id===id);if(!power)throw Error('Сила навигатора не изучена.');
 const {request,record}=await import('../weapons/runtime.mjs');
 const source=myToken(actor),c={id,source:source?.uuid,...extra};
 if(power.mode==='cone'){
  const w=record(actor).weapons.find(x=>x.id==='navigator-immolate'),t=marked()[0];
  if(!t)throw Error('Отметьте цель (T): конус направлен на неё.');
  return request(actor,w,'attack',{source:source?.uuid,target:t.uuid,modifier:0});
 }
 if(power.mode==='area'){if(!source)throw Error('Нужен токен навигатора на сцене.');const r=await areaDialog(actor,power,source);if(!r)return null;Object.assign(c,{smoke:r.smoke,averts:r.averts});}
 if(power.mode==='target'){const t=marked()[0]||(id==='pass'?source:null);if(!t)throw Error('Отметьте цель (T).');c.target=t.uuid;if(id==='pass')c.targets=(marked().length?marked():[source]).filter(Boolean).map(x=>x.uuid);}
 if(id==='vigil'&&power.rank>=3&&marked()[0])c.target=marked()[0].uuid;
 if(id==='abyss')c.targets=marked().map(t=>t.uuid);
 if(power.mode==='move'){if(!source)throw Error('Нужен токен навигатора на сцене.');c.point=await pickPoint(`«${power.name}»: щёлкните точку назначения (Esc — отмена).`);
  if(power.rank>=3&&game.combat?.started&&game.combat.combatant?.actor?.uuid!==actor.uuid)c.reaction=true;}
 if(power.mode==='space'){Object.assign(c,myShip());if(id==='interference'){const foe=Array.from(game.user?.targets||[])[0];if(!foe)throw Error('Отметьте вражеский корабль (T).');c.foeTokenId=foe.id||foe.document?.id;}}
 return request(actor,null,'navigator:power',c);
}
export async function navigatorOperation(actor,operation,extra={}){
 const {request}=await import('../weapons/runtime.mjs');
 return request(actor,null,'navigator:power',{operation,...extra});
}
