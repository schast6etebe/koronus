// «Руководство по силам Варпа»: новые действия астропата на борту в космическом бою.
// Только неограниченный и усиленный уровень мощи; длительное действие; 1к5−1 усталости; одно действие за стратегический ход.
import {registerFeatureAction,createEventLog} from '../weapons/runtime.mjs';
import {effectiveStat} from '../features/model.mjs';
import {canAct} from '../weapons/states.mjs';
import {sceneCombat} from '../core/scene-context.mjs';
import {psychicCheck,rollPhenomena} from './runtime.mjs';
import {powerLevel,psychicProfile} from './model.mjs';
import {loseCrewMorale} from '../space/rules.mjs';
import {powerOf} from './catalog.mjs';
const MOD='koronus';
const has=(a,id)=>Array.from(a.items||[]).some(i=>powerOf(i)?.id===id);
const disc=(a,d)=>(psychicProfile(a).disciplines||[]).includes(d);
export const ASTROPATH_NAVIS_ACTIONS=Object.freeze([
  {id:'flashFire',name:'Да вспыхнет пламя!',key:'wp',mod:-60,req:a=>disc(a,'telekinesis'),reqText:'дисциплина «Телекинез»',foe:6,
    rule:'Адский (−60) тест СВ: на вражеском корабле в 6 ПЕ пожар в 1 узле + 1 за ступень успеха.'},
  {id:'quellFlames',name:'Да стихнет пламя!',key:'wp',mod:-30,req:a=>disc(a,'telekinesis'),reqText:'дисциплина «Телекинез»',
    rule:'Очень трудный (−30) тест СВ: потушен 1 пожар на своём корабле + 1 за каждые 3 ступени.'},
  {id:'illOmens',name:'Дурные знамения',key:'wp',mod:-40,req:a=>has(a,'terrify'),reqText:'приём «Вселение ужаса»',foe:99,
    rule:'В ответ на вражеский абордаж — напряжённый (−40) тест СВ: абордажная команда (вражеский корабль) теряет 1к5 + ступени боевого духа.'},
  {id:'psychicDeflection',name:'Психический щит',key:'wp',mod:-60,req:a=>disc(a,'telekinesis'),reqText:'дисциплина «Телекинез»',
    rule:'В ответ на вражеский выстрел — адский (−60) тест СВ: +1 пустотный щит против следующего залпа по кораблю, +1 за ступень (до конца раунда).'},
  {id:'maskVoid',name:'Пустотные миражи',key:'wp',mod:-30,req:a=>has(a,'delude'),reqText:'приём «Уловка»',foe:10,
    rule:'Очень трудный (−30) тест СВ: отмеченный корабль в 10 ПЕ стреляет по вашему кораблю с −5 и ещё −5 за ступень до своего следующего хода.'},
  {id:'unnaturalResolve',name:'Сверхъестественное мужество',key:'wp',mod:-30,req:a=>has(a,'inspire'),reqText:'приём «Вдохновление»',once:true,
    rule:'Очень трудный (−30) тест СВ: +1к5 + ступени боевого духа экипажа. Один раз за игровую встречу (бой).'},
  {id:'controlWeakMind',name:'Контроль слабых разумов',key:'psyniscience',mod:-40,req:a=>has(a,'compel'),reqText:'приём «Приказ»',foe:'1+DOS',
    rule:'Напряжённый (−40) тест Психического чутья: одно орудие врага в 1 ПЕ (+1 за ступень) стреляет по выбранной цели (ведущий), затем молчит в его следующий ход.'},
  {id:'darkLabyrinth',name:'Тёмный лабиринт',key:'wp',mod:-30,req:a=>has(a,'delude'),reqText:'приём «Уловка»',
    rule:'Очень трудный (−30) тест СВ: корабль считается оснащённым тенебро-лабиринтом на 1 стратегический ход + 1 за ступень.'},
].map(Object.freeze));
const BY_ID=Object.fromEntries(ASTROPATH_NAVIS_ACTIONS.map(x=>[x.id,x]));
const cells=(a,b,gs)=>Math.max(Math.abs(Math.round(a.x/gs)-Math.round(b.x/gs)),Math.abs(Math.round(a.y/gs)-Math.round(b.y/gs)));

export async function astropathShipAction(a,c,event,author){
  const log=createEventLog(),x=BY_ID[c.id];if(!x)throw Error('Неизвестное действие астропата.');
  if(!x.req(a))throw Error(`«${x.name}»: нужен ${x.reqText}.`);
  if(!['unfettered','push'].includes(c.mode))throw Error('В космическом бою — только неограниченный или усиленный уровень мощи.');
  canAct(a);
  const scene=game.scenes.get(c.sceneId),tok=scene?.tokens?.get(c.shipTokenId),ship=tok?.actor,state=ship?.getFlag(MOD,'spaceShip');
  if(!state)throw Error('Выберите свой корабль в космическом бою.');
  if(!ship.testUserPermission(author,'OWNER')&&!author.isGM)throw Error('Это не ваш корабль.');
  const s=structuredClone(state);s.effects??={};
  const combat=sceneCombat(scene),round=combat?.round||0,turn=`${combat?.id}:${round}`;
  if(combat?.started&&a.getFlag(MOD,'astropathSpaceTurn')===turn&&!author.isGM)throw Error('Одно действие астропата за стратегический ход.');
  if(x.once&&a.getFlag(MOD,'astropathResolveUsed')===(combat?.id||'free'))throw Error('«Сверхъестественное мужество» — один раз за встречу.');
  let foe=null;
  if(x.foe){const ft=scene.tokens.get(c.foeTokenId),fs=ft?.actor?.getFlag(MOD,'spaceShip');if(!fs||fs.side===s.side)throw Error('Отметьте вражеский корабль (T).');
    foe={token:ft,actor:ft.actor,state:structuredClone(fs)};foe.state.effects??={};}
  const pseudo={id:'astropathShip:'+x.id,discipline:['flashFire','quellFlames','psychicDeflection'].includes(x.id)?'telekinesis':'telepathy',name:x.name};
  const level=powerLevel(a,pseudo,c.mode,c.push,{});const choir=Math.min(5,Math.max(0,Number(c.choir)||0)),pr=level.rating+choir;
  if(choir)log.lines.push(`Астропатический хор: +${choir} к ПР.`);
  const r=await psychicCheck(a,x.key,x.mod+5*pr,log,`${x.name}: ${x.key==='wp'?'Сила воли':'Психическое чутьё'} ${x.mod} (ПР ${pr})`,{focus:true});
  await rollPhenomena(a,pseudo,{...level,rating:pr},r,log,event,c);
  if(choir&&c.mode==='push')log.lines.push('Хор на усиленном уровне: результаты феноменов и прорывов +20 (поражают весь хор).');
  const fat=Math.max(0,(await log.roll('1d5')).total-1);if(fat){await a.update({'system.fatigue.value':(Number(a.system.fatigue?.value)||0)+fat});}
  log.lines.push(`Длительное действие. Усталость астропата: +${fat}.`);
  if(combat?.started)await a.setFlag(MOD,'astropathSpaceTurn',turn);
  if(!r.success){log.lines.push('Варп не подчинился.');return log;}
  const dos=r.degrees||0;
  if(foe&&x.id!=='illOmens'){const max=x.foe==='1+DOS'?1+dos:x.foe,d=cells(foe.token,tok,scene.grid.size);
    if(d>max){log.lines.push(`«${foe.state.name}» в ${d} ПЕ — дальше ${max} ПЕ: действие не достаёт.`);return log;}}
  const save=async(act,st)=>act.setFlag(MOD,'spaceShip',st);
  if(x.id==='flashFire'){const pool=foe.state.components.filter(k=>k.state==='ok'),n=Math.min(pool.length,1+dos),lit=[];
    for(let i=0;i<n;i++){const k=pool.splice(Math.floor(Math.random()*pool.length),1)[0];k.state='fire';lit.push(k.name);}
    await save(foe.actor,foe.state);log.lines.push(`«${foe.state.name}»: пожар — ${lit.join(', ')||'гореть нечему'}.`);}
  if(x.id==='quellFlames'){const fires=s.components.filter(k=>k.state==='fire'),n=Math.min(fires.length,1+Math.floor(dos/3));
    for(const k of fires.slice(0,n)){k.state='ok';delete k.fireKey;}await save(ship,s);log.lines.push(n?`Потушено: ${fires.slice(0,n).map(k=>k.name).join(', ')}.`:'Пожаров на борту нет.');}
  if(x.id==='illOmens'){const n=(await log.roll('1d5')).total+dos;loseCrewMorale(foe.state,0,n);await save(foe.actor,foe.state);log.lines.push(`«${foe.state.name}»: абордажная команда в ужасе — боевой дух −${n} (${foe.state.morale}).`);}
  if(x.id==='psychicDeflection'){s.effects.psyShield={count:1+dos,untilRound:round,by:a.name};await save(ship,s);log.lines.push(`«${s.name}»: +${1+dos} пустотных щита против следующего залпа (до конца раунда).`);}
  if(x.id==='maskVoid'){foe.state.effects.psyMask={value:-5-5*dos,vs:s.name,untilRound:round+1,by:a.name};await save(foe.actor,foe.state);log.lines.push(`«${foe.state.name}»: ${-5-5*dos} к стрельбе по «${s.name}» до конца следующего раунда.`);}
  if(x.id==='unnaturalResolve'){const n=(await log.roll('1d5')).total+dos,before=s.morale;s.morale=Math.min(100,s.morale+n);await save(ship,s);
    await a.setFlag(MOD,'astropathResolveUsed',combat?.id||'free');log.lines.push(`«${s.name}»: боевой дух +${s.morale-before} (${s.morale}).`);}
  if(x.id==='controlWeakMind'){foe.state.effects.psyControlled={untilRound:round+1,by:a.name};await save(foe.actor,foe.state);
    log.lines.push(`«${foe.state.name}»: астропат подчинил стрелка одного орудия — ведущий проводит его выстрел по выбранной цели; в свой следующий ход это орудие не стреляет.`);}
  if(x.id==='darkLabyrinth'){s.effects.psyTenebro={untilRound:round+dos,by:a.name};await save(ship,s);log.lines.push(`«${s.name}»: тенебро-лабиринт действует до конца раунда ${round+dos}.`);}
  return log;
}
registerFeatureAction('astropath:ship',astropathShipAction,{preflight:()=>{}});
