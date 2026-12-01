import './grapple.mjs';
import {grappleState,grappleController} from './grapple-state.mjs';
import {selectedAttackTokens} from '../weapons/scene-context.mjs';
import {request} from '../weapons/runtime.mjs';
export async function grappleDialog(actor){
 const state=grappleState(actor),controller=grappleController(actor),esc=s=>foundry.utils.escapeHTML(s);
 const options=!state?[['start','Попытаться захватить цель · 1 ЧД']]:controller?[['damage','Нанести урон'],['throw','Сбить с ног'],['push','Толкнуть'],['stand','Поднять обоих'],['hold','Сохранить контроль'],['prepare','Подготовить предмет'],['use','Использовать предмет'],['release','Отпустить · свободное действие']]:[['escape','Вырваться · Сила против Силы'],['slip','Выскользнуть · Побег (Ловкость)'],['takeover','Перехватить контроль · Сила против Силы']];
 const result=await foundry.applications.api.DialogV2.input({window:{title:state?'Действия в захвате':'Начать захват',resizable:true},position:{width:470},
 content:`<p>${state?(controller?'Вы контролируете захват. Действие стоит 2 ЧД; после перехвата контроля — оставшийся 1 ЧД.':'Вы жертва захвата. Попытка освобождения или перехвата стоит 1 ЧД.'):'Выберите соседний токен целью. Это безоружная атака: цель может уклониться или парировать.'}</p><label>Действие<select name="operation">${options.map(([id,name])=>`<option value="${id}">${esc(name)}</option>`).join('')}</select></label><label>Модификатор ГМ<input type="number" name="modifier" placeholder="0"></label>${state?'<label>Модификатор соперника (помощь и обстоятельства)<input type="number" name="opponentModifier" placeholder="0"></label><div data-grapple-push hidden><label>Направление в градусах (0 — вправо; 90 — вниз)<input name="direction" type="number" value="0"></label><label>Расстояние, м<input name="distance" type="number" value="1" min="0.1" step="0.1"></label></div><label data-grapple-item hidden>Предмет и действие<input name="item" maxlength="150"></label>':''}`,
 render:(_event,dialog)=>dialog.element.querySelector('[name="operation"]').addEventListener('change',event=>{const push=dialog.element.querySelector('[data-grapple-push]'),item=dialog.element.querySelector('[data-grapple-item]');if(push)push.hidden=event.target.value!=='push';if(item)item.hidden=!['prepare','use'].includes(event.target.value);}),ok:{label:'Выполнить'}});
 if(!result)return;
 const value=k=>result.get?.(k)??result.object?.[k]??result[k];
 const tokens=!state?selectedAttackTokens(actor):{};
 if(!state&&!tokens)throw Error('Выберите соседний токен целью.');
 return request(actor,null,'combat:grapple',{...tokens,operation:value('operation'),modifier:Number(value('modifier'))||0,opponentModifier:Number(value('opponentModifier'))||0,direction:Number(value('direction'))||0,distance:Number(value('distance'))||1,item:value('item')||''});
}
