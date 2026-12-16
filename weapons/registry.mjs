import {evaluateCondition} from '../features/conditions.mjs';
import {upgradeIds} from './upgrades.mjs';
/** Rogue Trader RU 1.03.01, pp.114–116. Stable IDs retain 0.2.0 inventory data. */
const entries=[
 ['blast','Взрыв','ranged','Все в радиусе X метров поражены; урон и зона бросаются отдельно.','area', {radius:3}],
 ['flexible','Гибкое','melee','Атаку нельзя парировать.','parry'],
 ['unwieldy','Громоздкое','melee','Этим оружием нельзя парировать.','parry'],
 ['smoking','Дымовое','ranged','Облако диаметром 3к10 метров на 2к10 раундов.','area'],
 ['reliable','Надёжное','ranged','При осечке к10: только 10 оставляет осечку, иначе обычный промах.','failure'],
 ['recharge','Накачка','both','После выстрела пропустить целый раунд; огонь через раунд.','fire'],
 ['unreliable','Ненадёжное','ranged','Осечка при 91+ во всех режимах.','failure'],
 ['unstable','Непредсказуемое','both','На попадание к10: 1 — половина урона, 2–9 — обычный, 10 — двойной.','damage'],
 ['unbalanced','Несбалансированное','melee','−10 при парировании.','parry'],
 ['inaccurate','Неточное','ranged','Прицеливание не даёт бонусов.','attack'],
 ['defensive','Оборонительное','melee','+15 к парированию; −10 к атаке самим оружием.','parry,attack'],
 ['flame','Огненное','ranged','Конус 30° длиной в дальность оружия. Ловкость избегает попадания, вторая Ловкость избегает горения. Укрытие игнорируется. Живая 9 на уроне вызывает осечку.','area,damage,condition'],
 ['snare','Опутывающее','both','Попадание: Ловкость или путы. Доступно лишь освобождение полной проверкой Силы или Ловкости.','condition'],
 ['toxic','Отравленное','both','После потери ран: Выносливость −5 за каждую потерянную рану или к10 урона без брони и БВ.','condition'],
 ['overheat','Перегревающееся','ranged','91+ вызывает перегрев вместо осечки. Урон оружия в руку, ББ 0; можно бросить оружие. Остывает целый раунд.','failure'],
 ['customised','Подогнанное','ranged','Перезарядка вдвое быстрее, с округлением; минимум частичное действие.','reload'],
 ['primitive','Примитивное','both','Современная броня удваивается до вычета бронебойности. Примитивная броня не удваивается.','damage'],
 ['scatter','Разброс','ranged','В упор +1 попадание за каждые две степени; на дальней и сверхдальней дистанции броня удваивается.','attack,damage'],
 ['tearing','Разрывающее','both','Дополнительная кость урона; убрать наименьшую.','damage'],
 ['balanced','Сбалансированное','melee','+10 только к парированию.','parry'],
 ['power','Силовое поле','both','После успешного парирования 75% уничтожить оружие без поля. Природное и оружие Варпа исключены. Урон и ББ уже включены в профиль.','parry'],
 ['twinLinked','Спаренное','ranged','+20 к попаданию; +1 попадание при 2+ степенях. Боезапас и перезарядка ×2.','attack,fire,reload'],
 ['accurate','Точное','ranged','Прицеливание дополнительно +10. Лёгкое (Basic), одиночный: +к10 за каждые две степени, максимум +2к10.','attack,damage'],
 ['storm','Шквальное','ranged','Удвоить попадания и расход патронов; очередь ограничена указанным темпом.','attack,fire'],
 ['shocking','Шоковое','both','После потери ран: Выносливость +10 за очко брони зоны; провал оглушает на половину потерянных ран.','condition'],
 ['felling','Разящее','both','При расчёте урона уменьшает множитель Сверхъестественной Выносливости цели на 1. Источник: «Руководство по персонажам-тау», стр. 29. Пока применяет ведущий.','damage'],
 ['proven','Проверенное (X)','both','Кубики урона с результатом ниже X считаются равными X. Источник: «Руководство по персонажам-тау», стр. 29. Пока применяет ведущий.','damage',{proven:2}],
 ['overcharge','Перегрузка (X)','ranged','По выбору стрелка +X к урону, при этом оружие получает Перегревающееся. Источник: «Руководство по персонажам-тау», стр. 29. Пока применяет ведущий.','fire,damage',{overcharge:6}],
 ['gyroStabilized','Гиростабилизованное','ranged','Сверхдальняя дистанция считается дальней; тяжёлое оружие без опоры получает −20 вместо −30. Источник: «Руководство по персонажам-тау», стр. 29.','attack'],
 ['special','Особое','both','Особое правило конкретного оружия приведено в описании его карточки. Источник: «Бестиарий Коронуса», таблица 2-6. Числовой эффект не задан.','damage'],
 ['cleansingFire','Очищающий огонь','both','Поражённая цель проходит Серьёзный (+0) тест Силы воли или загорается. Вместе с Огненным — ещё 1к10 энергетического урона без брони и БВ каждый раунд, пока цель не потушит пламя. Источник: «Вера и монета», стр. 82. Пока применяет ведущий.','damage'],
 ['sanctified','Освящённое','both','Игнорирует бонус Выносливости от черты «Демон» и позволяет поражать существ с «Порождением кошмаров». Источник: «Вера и монета», стр. 82. Пока применяет ведущий.','damage']
];
export const WEAPON_PROPERTIES=Object.freeze(entries.map(([id,name,apply,detail,events,parameters={}],i)=>Object.freeze({id,name,descriptionRu:detail,source:i<25?{book:'Rogue Trader RU 1.03.01',page:i<8?114:i<21?115:116}:i<29?{book:'Руководство по персонажам-тау RU 1.03',page:29}:i<30?{book:'Бестиарий Коронуса RU 1.03',table:'2-6'}:{book:'Вера и монета RU',page:82},category:'weapon',enabled:true,activationType:'conditional',triggers:events.split(','),conditions:[{path:'weapon.kind',in:apply==='both'?['melee','ranged']:[apply]}],apply,detail,events:events.split(','),parameters,icon:['burst','link','weight-hanging','smog','gears','battery-half','triangle-exclamation','bolt','scale-unbalanced','crosshairs','shield','fire','web-awesome','flask','temperature-high','screwdriver-wrench','hammer','braille','saw','scale-balanced','bolt-lightning','gun','bullseye','meteor','plug','crosshairs','dice','fire-flame-curved','arrows-left-right-to-line','circle-info','fire-flame-simple','cross'][i],animation:id,condition:apply,removal:['fire','failure'].some(e=>events.includes(e))?'ready':'resolved'})));
export const PROPERTY_BY_ID=Object.freeze(Object.fromEntries(WEAPON_PROPERTIES.map(p=>[p.id,p])));
export const compatible=(p,w)=>evaluateCondition({path:'weapon.kind',in:p.apply==='both'?['ranged','melee']:[p.apply]},{weapon:w}).ok;
/** Свойства, которые оружие получает от улучшений (не нужно выдавать вручную). */
export const UPGRADE_GRANTS=Object.freeze({orkSparkyBits:'shocking',orkCustomWork:'customised',faithBlessedEdge:'sanctified'});
/** id свойства → id улучшений на оружии, которые его дают. */
export const grantedBy=(w,prop)=>Object.entries(UPGRADE_GRANTS).filter(([u,p])=>p===prop&&upgradeIds(w).has(u)).map(([u])=>u);
export function effectiveIds(w){
 const ids=activeProperties(w);
 if(upgradeIds(w).has('mono'))ids.delete('primitive');
 if(w.kind==='ranged'){
  if(w.quality==='poor'||w.trained===false){ids.add('unreliable');ids.delete('reliable');}
  if(w.quality==='good'){if(ids.has('unreliable')){ids.delete('unreliable');ids.delete('reliable');}else ids.add('reliable');}
  if(w.quality==='best'){ids.delete('reliable');ids.delete('unreliable');}
 }
 if(w.ignoreOrkUnreliable)ids.delete('unreliable');
 // Перегрузка (X) включена стрелком: оружие перегревается.
 if(w.overchargeOn&&ids.has('overcharge'))ids.add('overheat');
 for(const [u,p] of Object.entries(UPGRADE_GRANTS))if(upgradeIds(w).has(u))ids.add(p);
 return ids;
}
/** Своё правило: эти свойства можно взять до ×4 (спаять стволы несколько раз и т. п.), эффекты и минусы складываются. */
export const STACKABLE_PROPERTIES=Object.freeze(new Set(['twinLinked','tearing','accurate','blast','storm']));
export const MAX_PROPERTY_STACKS=4;
/** Сколько раз взято свойство: 0 — нет, 1 — обычное, 2–4 — стаки. */
export function stacksOf(w,id){
 if(!(w?.traits||[]).includes(id))return 0;
 if(!STACKABLE_PROPERTIES.has(id))return 1;
 const n=Math.trunc(Number(w?.propertyStacks?.[id])||1);return Math.max(1,Math.min(MAX_PROPERTY_STACKS,n));
}
export const stackedLabel=w=>[...STACKABLE_PROPERTIES].filter(id=>stacksOf(w,id)>1).map(id=>`${PROPERTY_BY_ID[id]?.name||id} ×${stacksOf(w,id)}`).join(', ');
export const isStackedWeapon=w=>[...STACKABLE_PROPERTIES].some(id=>stacksOf(w,id)>1);
export function setPropertyStacks(w,id,n){
 if(!STACKABLE_PROPERTIES.has(id))throw new Error('Это свойство не складывается.');
 if(!(w.traits||[]).includes(id))throw new Error('Сначала включите свойство.');
 const v=Math.max(1,Math.min(MAX_PROPERTY_STACKS,Math.trunc(Number(n)||1)));
 const stacks={...(w.propertyStacks||{})};if(v===1)delete stacks[id];else stacks[id]=v;return {...w,propertyStacks:stacks};
}
/** Радиус «Взрыва» с учётом стаков: Взрыв (3) ×2 = Взрыв (6). */
export const blastRadius=w=>(Number(w?.propertyParameters?.radius)||3)*Math.max(1,stacksOf(w,'blast'));
/** Спаренный огнемёт (своё правило): каждый стак открывает новый эффект и усиливает прежние.
 *  ×1: −10 к уклонению и поджогу; ×2: −20, +2 урона; ×3: −30, +4, конус +25%; ×4: −40, +6, +50%, шире на 15°. */
export const twinFlameStacks=w=>(w?.traits||[]).includes('flame')?stacksOf(w,'twinLinked'):0;
export const twinFlame=w=>{const s=twinFlameStacks(w);return {stacks:s,dodge:s?-10*s:0,ignite:s?-10*s:0,damage:2*Math.max(0,s-1),reach:1+0.25*Math.max(0,s-2),angle:15*Math.max(0,s-3)};};
export const flameReach=w=>Math.round((Number(w?.range)||0)*twinFlame(w).reach);
export const flameAngle=w=>(Number(w?.flameAngle)||30)+twinFlame(w).angle;
export const EXCLUSIVE_PROPERTIES=[['balanced','unbalanced'],['accurate','inaccurate'],['reliable','unreliable']];
export function conflicts(w){return EXCLUSIVE_PROPERTIES.filter(p=>p.every(id=>w.traits?.includes(id))).map(p=>p.join('+'));}
export function toggleProperty(w,id){
 const ids=new Set(w.traits||[]),wasActive=ids.has(id)||id==='gyroStabilized'&&!!w.gyroStabilized;
 if(wasActive)ids.delete(id);else{for(const pair of EXCLUSIVE_PROPERTIES)if(pair.includes(id))for(const other of pair)ids.delete(other);ids.add(id);}
 return {...w,traits:[...ids],gyroStabilized:id==='gyroStabilized'?!wasActive:!!w.gyroStabilized};
}
export function activeProperties(w){
 const ids=new Set(w.traits||[]);
 if(w.gyroStabilized)ids.add('gyroStabilized');
 return new Set([...ids].filter(id=>!PROPERTY_BY_ID[id]||compatible(PROPERTY_BY_ID[id],w)));
}
export function requireRulings(w){
 if(conflicts(w).length)throw new Error('Взаимоисключающие свойства: '+conflicts(w).map(key=>key.split('+').map(id=>PROPERTY_BY_ID[id].name).join(' + ')).join('; ')+'. Выберите одно в панели свойств.');
 return effectiveIds(w);
}
