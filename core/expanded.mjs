import {protectionFor} from '../features/model.mjs';
import {assigned,modifier} from './talents.mjs';
import {injury,test} from './rules.mjs';
import {startingCharacteristicUpdate,startingRollLines} from './starting-characteristics.mjs';
const dialog=(title,content)=>foundry.applications.api.DialogV2.input({window:{title},content,ok:{label:'Применить'}});
const checkRoll=async(formula)=>new Roll(formula).evaluate();
const card=(actor,title,content,rolls=[])=>ChatMessage.create({speaker:ChatMessage.getSpeaker({actor}),rolls,content:`<h3>${title}</h3>${content}`});
export async function vehicleDamage(actor){
 const f=await dialog('Попадание по машине','<label>Проекция<select name="side"><option value="front">Лоб</option><option value="side">Борт</option><option value="rear">Корма</option></select></label><label>Урон до брони<input name="d" type="number" min="0" required value="10"></label><label>Пробивание<input name="p" type="number" min="0" required value="0"></label>');
 if(!f)return;
 const armor=actor.system[f.side]+modifier(assigned(actor),'armor'),loss=injury(+f.d,+f.p,armor,0),after=actor.system.integrity-loss;
 await actor.update({'system.integrity':after});
 return card(actor,'Попадание по машине',`<p>Броня ${armor} · пробивание ${+f.p} · потеря прочности ${loss} · осталось ${after}.</p>`+(loss&&after<0?`<p>Примените критический эффект машины уровня ${-after}.</p>`:''));
}
export async function pilot(actor){
 const f=await dialog('Управление машиной','<label>Навык водителя или пилота<input type="number" name="skill" value="35" required></label><label>Поправка действия и местности<input type="number" name="mod" value="0" required></label>');
 if(!f)return;
 const d=await checkRoll('1d100'),r=test(d.total,+f.skill+actor.system.handling+modifier(assigned(actor),'quality')+Number(f.mod));
 return card(actor,'Манёвр машины',`<p>${r.rolled} / ${r.target} · ${r.success?'Успех':'Провал'} · степеней ${r.degrees}.</p>`,[d]);
}
export async function massAttack(actor){
 const f=await dialog('Battlefleet Koronus · кубики атаки','<label>Размер формирования<select name="dice"><option value="4">Батальон / эскадрилья и крупнее (4к10)</option><option value="3">Рота / звено (3к10)</option><option value="2">Меньший отряд (2к10)</option><option value="1">Меньший отряд (1к10)</option></select></label><label>Дополнительные кубики ведущего за превосходство<input name="bonus" type="number" value="0" min="0" max="20"></label>');
 if(!f)return;
 const d=await checkRoll((Number(f.dice)+Number(f.bonus))+'d10');
 return card(actor,'Кубики атаки формирования',`<p>${d.dice[0].results.map(x=>x.result).join(' · ')}. Примените показатели формирования и боевой порядок по гл. IV Battlefleet Koronus.</p>`,[d]);
}
export async function generateStats(actor){
 const f=await dialog('Повторный бросок характеристик','<p>Девять характеристик будут переброшены по 2к10. База зависит от выбранной роли по правилам книги. Купленные повышения сохранятся.</p>');
 if(!f)return;
 const result=await startingCharacteristicUpdate(actor,{reroll:true});
 await actor.update(result.update);
 const career=actor.system?.bio?.originPath?.career?.value||'';
 return card(actor,'Исходные характеристики',startingRollLines(result.dice,career).join('<br>'),result.rolls);
}
export async function fear(actor){
 if(protectionFor(actor,'fear'))return card(actor,'Страх','<p>Действует иммунитет к страху.</p>');
 const f=await dialog('Страх','<label>Степень страха<select name="grade"><option value="0">1 (0)</option><option value="-10">2 (−10)</option><option value="-20">3 (−20)</option><option value="-30">4 (−30)</option></select></label><label>Модификатор ГМ (таланты и усталость учитываются автоматически)<input type="number" name="mod" value="0" required></label>');
 if(!f)return;
 const {featureCheck}=await import('../features/runtime.mjs'),{createEventLog}=await import('../weapons/runtime.mjs');
 const log=createEventLog(),r=await featureCheck(actor,{stat:'wp',purpose:'fear',hazard:'fear',modifier:Number(f.grade)+Number(f.mod)},log,{label:'Страх'}),rolls=log.rolls;
 let body=log.lines.map(s=>`<p>${foundry.utils.escapeHTML(s)}</p>`).join('');
 if(!r.success){const shock=await checkRoll('1d100 + '+(r.degrees*10));rolls.push(shock);body+=`<p>Результат шока в бою: ${shock.total}. Ведущий применяет таблицу 10–4 и последствия по обстоятельствам.</p>`;}
 return card(actor,'Проверка страха',body,rolls);
}

