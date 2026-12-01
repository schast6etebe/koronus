// Армия орков: эволюция отрядов, улучшения за металл, бесплатная «низшая каста», сбор подкреплений ВАААГХ.
// Орки не покупают отряды: стартуют с Бойз, качают отряды в разделе «Армия» (в бою улучшать нельзя).
import {templateToUnit,ALL_ROSTER_BY_ID} from '../../battle/scripts/roster.mjs';
import {grantOrkUpgrade,upgradeAvailability,ORK_UPGRADE_BY_ID,ORK_UPGRADES,isOrkUpgrade,orkSlots} from '../../battle/scripts/ork.mjs';
import {gearErrors,findGear,gearPrice,gearLabel} from '../../battle/scripts/army-gear.mjs';

const ev=(from,teeth,metal)=>Object.freeze({from,teeth,metal});
/** Древо эволюций (картинка «Орки — сводка фракции»): цель ← из кого, цена в зубах и металле. Цены примерные. */
export const ORK_EVOLUTION=Object.freeze({
  'ork-tankbustas':ev('ork-boyz',65,5), 'ork-flash-gitz':ev('ork-tankbustas',80,10),
  'ork-nobz':ev('ork-boyz',50,5), 'ork-meganobz':ev('ork-nobz',100,20),
  'ork-kommandos':ev('ork-boyz',60,5), 'ork-stormboyz':ev('ork-boyz',35,5),
  'ork-troveschik':ev('ork-stormboyz',45,0), 'ork-mek':ev('ork-troveschik',100,10),
  'ork-painboy':ev('ork-boyz',45,0), 'ork-wyrdboy':ev('ork-boyz',200,0),
  // Техника: нобы бросают пушки и строят машины. Грототанки — из гретчинов.
  'ork-buggy':ev('ork-nobz',10,100), 'ork-trukk':ev('ork-nobz',10,100), 'ork-boebanka':ev('ork-nobz',10,200),
  'ork-grot-tanks':ev('ork-gretchin',10,200), 'ork-battlewagon':ev('ork-nobz',75,200), 'ork-squiggoth':ev('ork-nobz',50,100),
  'ork-wartruck':ev('ork-nobz',50,350), 'ork-deff-dread':ev('ork-nobz',25,350),
  // Самолёты и титаны — цепочки.
  'ork-burna-bommer':ev('ork-nobz',10,150), 'ork-blitza-bommer':ev('ork-burna-bommer',10,100), 'ork-dakkajet':ev('ork-blitza-bommer',25,200),
  'ork-gorkanaft':ev('ork-nobz',300,600), 'ork-stompa':ev('ork-gorkanaft',600,1200), 'ork-gargant':ev('ork-stompa',900,4000),
});
/** Низшая каста: бесплатно, до 4 отрядов каждого вида одновременно. */
export const ORK_LOW_CASTE=Object.freeze(['ork-gretchin','ork-snoriki','ork-squighandler']);
export const ORK_LOW_CASTE_LIMIT=4;
export const ORK_STARTER='ork-boyz';
/** Снаряжение, которое даёт ступень эволюции (бесплатно; купить его нельзя, при следующей эволюции теряется). */
export const ORK_BASE_GEAR=Object.freeze({
  'ork-nobz':['Боевой стяг'], 'ork-meganobz':['Боевой стяг','Орало-в-ухо'],
  'ork-kommandos':['Пятнистый плащ','Тихоня'], 'ork-stormboyz':['Ракетный ранец'],
  'ork-tankbustas':['Глядун'], 'ork-flash-gitz':['Нюх-трещалка','Глядун'],
  'ork-troveschik':['Крюк на верёвке','Цеплялка'], 'ork-mek':['Ключ-на-всё'],
  'ork-painboy':['Мешок дока','Тыкалка дока'], 'ork-snoriki':['Крюк на верёвке'],
  'ork-gretchin':['Глядун'], 'ork-battlewagon':['Орало-в-ухо'], 'ork-gargant':['Большое орало'],
});
/** Отряд для подсчёта подкреплений всегда равен 50 оркам. */
export const ORK_UNIT_EQUIV=50, ORK_MUSTER_SHARE=0.1, ORK_MUSTER_PERIOD=10;

export const evolutionsOf=templateId=>Object.entries(ORK_EVOLUTION).filter(([,e])=>e.from===templateId).map(([id,e])=>({id,...e,template:ALL_ROSTER_BY_ID[id]})).filter(x=>x.template);
const res=data=>({teeth:Number(data?.resources?.teeth)||0,metal:Number(data?.resources?.orkMetal)||0});
const pay=(data,teeth,metal)=>{const r=res(data);
  if(r.teeth<teeth||r.metal<metal)throw new Error(`Нужно ${teeth} зубов и ${metal} металла, у орков ${r.teeth} и ${r.metal}.`);
  data.resources={...(data.resources||{}),teeth:r.teeth-teeth,orkMetal:r.metal-metal};};

/**
 * Эволюция отряда. Прежнее снаряжение ступени теряется, новое выдаётся бесплатно;
 * купленное снаряжение остаётся, кроме совпавшего с новым и несовместимого с новым видом отряда. Улучшения сохраняются.
 */
export function evolveUnit(data,unit,targetId,{isGM=false}={}){
  const e=ORK_EVOLUTION[targetId],t=ALL_ROSTER_BY_ID[targetId];
  if(!e||!t)throw new Error('Такой эволюции нет.');
  if(e.from!==unit?.templateId)throw new Error(`«${t.name}» получается только из «${ALL_ROSTER_BY_ID[e.from]?.name||e.from}».`);
  if(!isGM)pay(data,e.teeth,e.metal);
  const base=templateToUnit(t,'orks'),oldTpl=ALL_ROSTER_BY_ID[unit.templateId];
  const extraHp=Math.max(0,(Number(unit.maxHp)||0)-(oldTpl?Math.ceil(oldTpl.personnel*oldTpl.hpPerTen/10):0)); // HP от улучшений
  const maxHp=base.maxHp+extraHp,ratio=unit.maxHp?Math.max(0,Math.min(1,(Number(unit.hp)||0)/unit.maxHp)):1;
  const baseGear=[...(ORK_BASE_GEAR[targetId]||[])];
  const baseIds=new Set(baseGear.map(g=>findGear(g)?.id).filter(Boolean));
  const kept=[],lost=[];
  for(const g of unit.gear||[]){const item=findGear(g);
    if(item&&baseIds.has(item.id)){lost.push(g);continue;}
    if(gearErrors([...baseGear,...kept,g],{kind:t.kind,faction:'orks',templateId:t.id}).length){lost.push(g);continue;}
    kept.push(g);}
  const wasDefault=!unit.name||unit.name===oldTpl?.name||unit.name===unit.designName;
  const next={...unit,...base,id:unit.id,name:wasDefault?t.name:unit.name,designName:t.name,img:t.img||unit.img,air:t.category==='air',
    maxHp,hp:Math.max(1,Math.round(maxHp*ratio)),upgrades:[...(unit.upgrades||[])],activeUpgrades:[...(unit.activeUpgrades||unit.upgrades||[])],
    orkWardHp:Number(unit.orkWardHp)||0,baseGear,gear:kept,improvements:[...(unit.improvements||[])],status:unit.status||'active'};
  // Второстепенное оружие — по новой ступени (вариант по умолчанию); у пехоты его нет.
  if(base.secondary)next.secondary=[...base.secondary];else delete next.secondary;
  return {unit:next,lost,cost:isGM?{teeth:0,metal:0}:{teeth:e.teeth,metal:e.metal}};
}
/** Цена улучшения в металле: простые дорожают на +5 за каждый следующий уровень. */
export function orkUpgradeCost(unit,id){
  const info=ORK_UPGRADE_BY_ID[id];if(!info)return null;
  const rank=(unit?.upgrades||[]).filter(k=>isOrkUpgrade(k)&&k.split(':')[1]===id).length+1;
  return info.metal+(info.category==='simple'?5*(rank-1):0);
}
export function buyOrkUpgrade(data,unit,id,{isGM=false}={}){
  const slots=orkSlots(data?.orkMechanics?.waaaghLevel);
  const u={...unit,faction:'orks'},cost=orkUpgradeCost(u,id);
  const reason=upgradeAvailability(u,id,slots);if(reason)throw new Error(reason);
  if(!isGM)pay(data,0,cost);
  return {unit:grantOrkUpgrade(u,id,slots),cost:isGM?0:cost};
}
/** Покупка снаряжения отряду орков за металл (цены каталога). Снаряжение ступени покупать нельзя. */
export function buyOrkGear(data,unit,line,{isGM=false}={}){
  const item=findGear(line);if(!item)throw new Error('Такого предмета нет в каталоге.');
  if((unit.baseGear||[]).some(g=>findGear(g)?.id===item.id))throw new Error('Этот предмет отряд уже получил от эволюции.');
  const errs=gearErrors([...(unit.baseGear||[]),...(unit.gear||[]),item.name],{kind:unit.kind,faction:'orks',templateId:unit.templateId});if(errs.length)throw new Error(errs[0]);
  if(!isGM)pay(data,0,item.price);
  return {unit:{...unit,gear:[...(unit.gear||[]),gearLabel(item,'orks')]},cost:isGM?0:item.price};
}
/** Сколько отрядов низшей касты этого вида уже есть (армии + резерв). */
export const lowCasteCount=(units,templateId)=>(units||[]).filter(u=>u?.templateId===templateId&&u.status!=='destroyed').length;
export function lowCasteError(units,templateId,n=1){
  if(!ORK_LOW_CASTE.includes(templateId))return 'Орки не покупают отряды: новые появляются эволюцией и сбором ВАААГХ.';
  const have=lowCasteCount(units,templateId);
  return have+n>ORK_LOW_CASTE_LIMIT?`Низшая каста: не больше ${ORK_LOW_CASTE_LIMIT} отрядов «${ALL_ROSTER_BY_ID[templateId]?.name}» (сейчас ${have}).`:null;
}
/**
 * Сбор ВАААГХ раз в 10 ходов: 10% от всех орков (живые + погибшие, отряд = 50) → отряды Бойз; остаток копится.
 * muster: {seen:[id], acc}. aliveIds — отряды сейчас (армии + резерв). Возвращает {muster, boyz}.
 */
export function orkMuster(muster,aliveIds,turn){
  const seen=new Set([...(muster?.seen||[]),...aliveIds]),out={seen:[...seen],acc:Number(muster?.acc)||0,lastTurn:muster?.lastTurn??null};
  if(!(turn>0)||turn%ORK_MUSTER_PERIOD!==0||out.lastTurn===turn)return {muster:out,boyz:0};
  out.acc+=seen.size*ORK_UNIT_EQUIV*ORK_MUSTER_SHARE;
  const boyz=Math.floor(out.acc/ORK_UNIT_EQUIV);out.acc=Math.round((out.acc-boyz*ORK_UNIT_EQUIV)*100)/100;out.lastTurn=turn;
  return {muster:out,boyz};
}
/** Обменник орков (своё правило): курс задаёт ведущий; по умолчанию 1 металл → 2 зуба, 3 зуба → 1 металл. */
export const ORK_EXCHANGE_DEFAULT=Object.freeze({metalToTeeth:2,teethToMetal:3});
/**
 * Настроение барыги (своё правило): множитель курса k от 0.5 до 1.5, по умолчанию 1.
 * Каждая единица металла в сделке (отданная или полученная) снижает k на 0.01;
 * каждый ход без обменов k растёт на 0.05 (за 10 ходов тишины — с 1.0 до 1.5).
 * Металл → зубы: база × k. Зубы → металл: база / k зубов за 1 металл.
 */
export const EXCHANGE_MOOD=Object.freeze({min:0.5,max:1.5,start:1,drop:0.01,regen:0.05});
const r2=v=>Math.round(v*100)/100;
export function exchangeMood(data,turn){const x=data?.orkMechanics?.exchange||{},M=EXCHANGE_MOOD;
  const k=Number.isFinite(Number(x.mood))?Number(x.mood):M.start,t0=x.moodTurn==null?0:Number(x.moodTurn),t=Number(turn); // без обменов — рост с начала кампании (ход 0)
  const up=Number.isFinite(t0)&&Number.isFinite(t)&&t>t0?(t-t0)*M.regen:0;return r2(Math.max(M.min,Math.min(M.max,k+up)));}
export function exchangeRates(data,turn){const x=data?.orkMechanics?.exchange||{},n=(v,d)=>Math.max(0.01,Number(v)||d);
  const base={metalToTeeth:n(x.metalToTeeth,ORK_EXCHANGE_DEFAULT.metalToTeeth),teethToMetal:n(x.teethToMetal,ORK_EXCHANGE_DEFAULT.teethToMetal)},k=exchangeMood(data,turn);
  return {metalToTeeth:r2(base.metalToTeeth*k),teethToMetal:r2(base.teethToMetal/k),mood:k,base};}
/** Обмен: give — что отдаём ('metal'|'teeth'), amount — сколько. Курс портится с каждой единицей металла прямо в сделке. */
export function orkExchange(data,give,amount,turn){
  const n=Math.floor(Number(amount)||0);if(n<=0)throw new Error('Укажите, сколько обменять.');
  const r=res(data),{base}=exchangeRates(data,turn),M=EXCHANGE_MOOD;let k=exchangeMood(data,turn),spend=0,got=0;
  if(give==='metal'){if(n>r.metal)throw new Error(`У орков только ${r.metal} металла.`);let acc=0;
    for(let i=0;i<n;i++){acc+=base.metalToTeeth*k;k=Math.max(M.min,k-M.drop);}spend=n;got=Math.floor(acc+1e-9);
    data.resources={...(data.resources||{}),orkMetal:r.metal-spend,teeth:r.teeth+got};}
  else if(give==='teeth'){if(n>r.teeth)throw new Error(`У орков только ${r.teeth} зубов.`);let acc=0;
    while(true){const p=base.teethToMetal/k;if(acc+p>n+1e-9)break;acc+=p;got++;k=Math.max(M.min,k-M.drop);}
    if(!got)throw new Error(`Нужно хотя бы ${Math.ceil(base.teethToMetal/exchangeMood(data,turn)-1e-9)} зубов.`);
    spend=Math.ceil(acc-1e-9);
    data.resources={...(data.resources||{}),teeth:r.teeth-spend,orkMetal:r.metal+got};}
  else throw new Error('Неизвестный обмен.');
  const mood=r2(k);data.orkMechanics={...(data.orkMechanics||{}),exchange:{...(data.orkMechanics?.exchange||{}),mood,...(Number.isFinite(Number(turn))?{moodTurn:Number(turn)}:{})}};
  return {give,spend,got,mood};
}
/**
 * «Хорошая драка» (своё правило): вся армия, только полностью здоровая и не в бою, раз в 10 ходов.
 * Каждый отряд теряет 50% максимальных хитов; за каждый отряд, кроме низшей касты, — 1d4 × 5 зубов.
 */
export const BRAWL_COOLDOWN=10,BRAWL_HP=0.5,BRAWL_DIE=4,BRAWL_MULT=5;
export function brawlError(army,turn){
  if(!army?.units?.length)return 'В армии нет отрядов.';
  if(army.engaged)return 'Армия в бою — драться между собой некогда.';
  const next=(Number(army.brawlTurn)||-Infinity)+BRAWL_COOLDOWN;if(Number(turn)<next)return `Армия уже дралась: следующая драка на ходу ${next}.`;
  const hurt=army.units.filter(u=>(Number(u.hp)||0)<(Number(u.maxHp)||Number(u.hp)||0));if(hurt.length)return `Драться может только полностью здоровая армия (ранены: ${hurt.length}).`;
  return '';
}
export function orkBrawl(army,turn,rand=Math.random){
  const err=brawlError(army,turn);if(err)throw new Error(err);
  let teeth=0,rolls=[];
  const units=army.units.map(u=>{const max=Number(u.maxHp)||Number(u.hp)||1,hp=Math.max(1,max-Math.ceil(max*BRAWL_HP));
    if(!ORK_LOW_CASTE.includes(u.templateId)){const r=1+Math.floor(rand()*BRAWL_DIE);rolls.push(r);teeth+=r*BRAWL_MULT;}
    return {...u,hp};});
  return {army:{...army,units,brawlTurn:Number(turn)||0},teeth,rolls};
}
export {ORK_UPGRADES,gearPrice};
