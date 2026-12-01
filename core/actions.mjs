import {resolveField} from '../defenses/fields.mjs';
import {zoneToughnessBonus} from '../cyber/model.mjs';
import {effectiveStat,effectiveArmor} from '../features/model.mjs';
import '../weapons/states.mjs';
import {assigned,modifier} from './talents.mjs';
import {test,injury,shipVolley,zones} from './rules.mjs';
import {readCombat} from '../character/scripts/combat.mjs';
import {dynastyOriginProfit} from '../origins/profit.mjs';
const esc=s=>foundry.utils.escapeHTML(String(s));
const num=(key,label,value=0,min=-999,max=999)=>`<label>${label}<input type="number" required name="${key}" min="${min}" max="${max}" value="${value}"></label>`;
const select=(key,label,choices)=>`<label>${label}<select name="${key}">${Object.entries(choices).map(([v,l])=>`<option value="${esc(v)}">${esc(l)}</option>`).join('')}</select></label>`;
const ask=(title,fields)=>foundry.applications.api.DialogV2.input({window:{title},content:'<div class="kor-input">'+fields+'</div>',ok:{label:'Выполнить'}});
const roll=async formula=>new Roll(formula).evaluate();
const total=(actor,key)=>{return effectiveStat(actor,key).value;};
async function chat(doc,title,body,rolls=[]){
 const speaker=doc.documentName==='Actor'?ChatMessage.getSpeaker({actor:doc}):ChatMessage.getSpeaker();
 return ChatMessage.create({speaker,rolls,content:`<section><h3>${esc(title)}</h3><p>${esc(doc.name)}</p>${body}</section>`});
}
const report=r=>`<p>к100 <b>${r.rolled}</b> / ${r.target} · ${r.success?'Успех':'Провал'} · степеней ${r.degrees}</p>`;
export async function acquisition(doc){
 const data=doc.getFlag('koronus','data'),base=Number(data?.resources?.profitFactor)||0;
 const background=dynastyOriginProfit(data,id=>globalThis.game?.actors?.get?.(id));
 const {frozenProfit}=await import('../strategy/relation-effects.mjs'),frozen=frozenProfit(data);
 const traders=(await import('../factions/scripts/relations.mjs')).connection(data||{},'rogueTraders');
 const pf=Math.max(0,base-frozen+background+traders);
 const f=await ask('Приобретение',num('a','Доступность по таблице 9–35')+num('s','Масштаб заказа по таблице 9–35')+select('q','Качество',{'0':'Обычное','10':'Низкое (+10)','-10':'Хорошее (−10)','-30':'Лучшее (−30)'})+select('k','Товар',{gear:'Снаряжение, оружие, услуги',implant:'Имплант (отношения с Механикусом)'})+num('m','Прочие условия'));
 if(!f)return;
 // Импланты: эмбарго Механикуса (−2) запрещает хорошее и лучшее качество; +2/+3 — бонус и снятие штрафа качества.
 let mech=0,q=Number(f.q),mechNote='';
 if(f.k==='implant'){const {mechImplantRules}=await import('../factions/scripts/relations.mjs'),r=mechImplantRules(data||{});
  if(q<0&&!r.qualities.includes(q===-10?'good':'best'))throw new Error(`Механикус (${r.level}): импланты такого качества династии недоступны.`);
  if((q===-10&&r.freeGood)||(q===-30&&r.freeBest)){mechNote=`, штраф качества снят Механикусом`;q=0;}
  mech=r.acquisition;if(mech)mechNote=`, Механикус ${mech>0?'+':''}${mech}`+mechNote;}
 const d=await roll('1d100'),target=pf+Number(f.a)+Number(f.s)+q+mech+Number(f.m);
 return chat(doc,'Приобретение',`<p>Фактор прибыли ${pf} (база ${base}${frozen?`, заморожено Администратумом −${frozen}`:''}, происхождения ${background>=0?'+':''}${background}${traders?`, Вольные торговцы ${traders>0?'+':''}${traders}`:''}), доступность ${+f.a}, масштаб ${+f.s}, качество ${q}${mechNote}, прочее ${+f.m}.</p>`+report(test(d.total,target)),[d]);
}
export async function takeHit(actor){
 const f=await ask('Полученное попадание',num('d','Выпавший урон',10,0)+num('p','Пробивание',0,0)+select('zone','Место попадания',zones)+num('extra','Поправка к бонусу Стойкости',0));
 if(!f)return;
 const fieldLog={lines:[],rolls:[],async roll(formula){const d=await roll(formula);this.rolls.push(d);return d;}};if(await resolveField(actor,fieldLog,'manual:'+Date.now(),{zone:f.zone}))return chat(actor,'Силовое поле',fieldLog.lines.map(l=>`<p>${esc(l)}</p>`).join(''),fieldLog.rolls);
 const armor=effectiveArmor(actor,f.zone,readCombat(actor.getFlag('koronus','combatData')).armor[f.zone].rating);
 const tb=Math.max(0,effectiveStat(actor,'t').bonus+zoneToughnessBonus(actor,f.zone)+Number(f.extra));
 const loss=injury(+f.d,+f.p,armor,tb),after=actor.system.wounds.value-loss;
 await actor.update({'system.wounds.value':after});
 return chat(actor,'Полученное попадание',`<p>${zones[f.zone]} · броня ${armor}, пробивание ${+f.p}, БСт ${tb}. Потеря ран <b>${loss}</b>. Остаток ${after}.</p>`+(after<0&&loss?`<p>Критический урон ${-after}. Примените эффект для типа урона и зоны.</p>`:''));
}
export async function focus(actor){
 const sheet=actor.sheet;if(sheet){sheet.activeTab='psychic';return sheet.render({force:true});}
 const {psychicLibrary}=await import('../psychic/ui.mjs');return psychicLibrary(actor);
}

export async function shipFire(actor){
 const weapons=actor.items.filter(x=>x.type==='battery');
 if(!weapons.length)return ui.notifications.warn('Добавьте макробатарею на лист корабля.');
 const f=await ask('Залп одной макробатареи',select('weapon','Орудие',Object.fromEntries(weapons.map(w=>[w.id,w.name])))+num('rating','Навык стрельбы офицера / экипажа',actor.system.rating,0)+num('m','Дальность и прочие модификаторы')+num('shields','Действующие щиты цели',1,0)+num('armor','Броня цели',16,0));
 if(!f)return;
 const w=actor.items.get(f.weapon).system,d=await roll('1d100'),r=test(d.total,+f.rating+Number(f.m));
 const v=shipVolley(r,w.strength,+f.shields),dice=[d];let loss=0;
 if(v.through){const dmg=await roll(`${v.through}d10 + ${v.through*w.bonus}`);dice.push(dmg);loss=Math.max(0,dmg.total-Number(f.armor));}
 return chat(actor,'Залп макробатареи',report(r)+`<p>Попаданий ${v.hits}, поглощено щитами ${v.absorbed}. Потеря прочности цели <b>${loss}</b>.</p>`+(v.through&&r.degrees>=w.crit?'<p>Проверьте критическое попадание.</p>':''),dice);
}
export async function crewTest(actor){
 const f=await ask('Действие экипажа',select('kind','Проверка',{plain:'Подготовка экипажа',pilot:'Манёвр',scan:'Сканирование'})+num('base','Умение офицера / подготовка',actor.system.rating,0)+num('mod','Модификатор действия'));
 if(!f)return;
 const bonus={plain:0,pilot:actor.system.handling,scan:actor.system.detection}[f.kind];
 const d=await roll('1d100');return chat(actor,'Действие экипажа',report(test(d.total,+f.base+Number(f.mod)+bonus+modifier(assigned(actor),'quality'))),[d]);
}
export async function fateHeal(actor){
 if(actor.system.fate.value<1)return ui.notifications.warn('Очки судьбы исчерпаны.');
 if(actor.system.wounds.value<0)return ui.notifications.warn('Критический урон этим действием не снимается.');
 if(actor.system.wounds.value>=actor.system.wounds.max)return ui.notifications.warn('Раны уже восстановлены.');
 const d=await roll('1d5'),after=Math.min(actor.system.wounds.max,actor.system.wounds.value+d.total);
 await actor.update({'system.fate.value':actor.system.fate.value-1,'system.wounds.value':after});
 return chat(actor,'Судьба · восстановление ран',`<p>Потрачено 1 очко. Раны после восстановления: ${after}.</p>`,[d]);
}


