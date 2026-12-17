// Вкладка «Обзор»: витрина фракции — герб, состояние, силы, миры, отношения, путь, герои и последние хроники.
// Цвета и настроение меняются от типа фракции и её дел. Чистые функции (данные Foundry передаются снаружи).
import {formatDate,chroniclesView} from './calendar.mjs';
import {worldsView,WORLD_PARAMS} from './worlds.mjs';
import {RELATION_FACTIONS,relationOf,levelLabel} from './relations.mjs';

export const THEMES={
  'rogue-trader':{accent:'#e6c46e',accent2:'#7fb4ff',nebula:'#2a4f7a',label:'Династия вольных торговцев'},
  orks:{accent:'#8fd14f',accent2:'#ffb347',nebula:'#2f5a1f',label:'Вааагх!'},
  chaos:{accent:'#ff4d6d',accent2:'#b48ad8',nebula:'#5a1a2e',label:'Воинство Хаоса'},
  astartes:{accent:'#7fb4ff',accent2:'#e6c46e',nebula:'#1f3a6a',label:'Орден Космодесанта'},
  mechanicus:{accent:'#ff6a4a',accent2:'#d9d9d9',nebula:'#5a2418',label:'Эксплораторский флот Механикус'},
};
/** Герб: щит цвета фракции со знаком типа и инициалами. */
export function crestSvg(type,name=''){
  const t=THEMES[type]||THEMES['rogue-trader'],a=t.accent,b=t.accent2;
  const init=String(name).split(/\s+/).filter(Boolean).slice(0,2).map(x=>x[0]).join('').toUpperCase().replace(/[<>&"]/g,'');
  const sign={
    'rogue-trader':`<path d="M50 30 L54 46 L70 50 L54 54 L50 70 L46 54 L30 50 L46 46 Z" fill="${a}"/><circle cx="50" cy="50" r="22" fill="none" stroke="${b}" stroke-width="2" stroke-dasharray="3 4"/>`,
    orks:`<path d="M34 40 Q50 22 66 40 L66 56 Q60 66 50 66 Q40 66 34 56 Z" fill="${a}"/><circle cx="43" cy="46" r="4" fill="#1b2a12"/><circle cx="57" cy="46" r="4" fill="#1b2a12"/><path d="M40 60 L42 54 L44 60 M56 60 L58 54 L60 60" stroke="#f4f0d8" stroke-width="2.5"/>`,
    chaos:Array.from({length:8},(_,i)=>{const r=i*45;return `<path d="M50 50 L50 26 M46 30 L50 24 L54 30" stroke="${a}" stroke-width="3" fill="none" transform="rotate(${r} 50 50)"/>`;}).join('')+`<circle cx="50" cy="50" r="6" fill="${a}"/>`,
    astartes:`<path d="M50 34 L64 44 L58 66 L42 66 L36 44 Z" fill="${a}"/><path d="M28 40 Q40 36 46 46 M72 40 Q60 36 54 46" stroke="${b}" stroke-width="3" fill="none"/>`,
    mechanicus:`<circle cx="50" cy="50" r="15" fill="none" stroke="${a}" stroke-width="7" stroke-dasharray="6 3.2"/><circle cx="50" cy="50" r="6" fill="${b}"/>`,
  }[type]||'';
  return `<svg class="gwd-crest" viewBox="0 0 100 110" xmlns="http://www.w3.org/2000/svg"><path d="M10 8 H90 V58 Q90 92 50 106 Q10 92 10 58 Z" fill="#0b1714" stroke="${a}" stroke-width="3"/>
    <path d="M16 14 H84 V58 Q84 86 50 99 Q16 86 16 58 Z" fill="none" stroke="${a}" stroke-opacity=".35" stroke-width="1"/>${sign}
    ${init?`<text x="50" y="92" text-anchor="middle" font-size="12" font-weight="800" fill="${b}" font-family="serif">${init}</text>`:''}</svg>`;
}
/** Настроение фракции по её делам: война, нужда, раны, расцвет, экспансия, становление. */
export function moodOf(s){
  if(s.engaged>0)return {key:'war',label:'Война',text:`Армий в бою: ${s.engaged}. Исход решится на поле.`,icon:'fa-burst'};
  if(s.supply<10&&s.type!=='orks'&&s.type!=='chaos')return {key:'need',label:'Нужда',text:'Снабжения почти нет: время для торговли и набегов.',icon:'fa-box-open'};
  if((s.armyHp!=null&&s.armyHp<50)||(s.fleetHull!=null&&s.fleetHull<50))return {key:'wounds',label:'Раны',text:'Силы обескровлены: нужен отдых в резерве и ремонт.',icon:'fa-kit-medical'};
  if(s.worlds>=3||s.allies>=3)return {key:'glory',label:'Расцвет',text:'Владения растут, союзники прислушиваются.',icon:'fa-crown'};
  if(s.jumps>0)return {key:'expansion',label:'Экспансия',text:`Позади ${s.jumps} прыж., впереди — неизвестность.`,icon:'fa-route'};
  return {key:'dawn',label:'Становление',text:'Первые шаги в Просторе Коронус.',icon:'fa-seedling'};
}
const avg=a=>a.length?Math.round(a.reduce((x,y)=>x+y,0)/a.length):null;

/**
 * Данные витрины. input: {data, name, armies:[armyCard], fleets:[fleetCard], heroes:[{name,img,isLeader}], leader:{name,img}, profit}.
 */
export function overviewView({data,name,armies=[],fleets=[],heroes=[],leader=null,profit=0,showArmies=true}){
  const type=data?.factionType||'rogue-trader',theme=THEMES[type]||THEMES['rogue-trader'];
  const chron=chroniclesView(data||{}),worlds=worldsView(data||{});
  const rel=RELATION_FACTIONS.map(f=>({key:f.key,name:f.name,level:relationOf(data||{},f.key).level})).filter(r=>r.level!==0);
  const allies=rel.filter(r=>r.level>0).sort((a,b)=>b.level-a.level),enemies=rel.filter(r=>r.level<0).sort((a,b)=>a.level-b.level);
  const supply=Number(data?.resources?.supplyPoints)||0,jumps=Math.max(0,(data?.route?.length||1)-1);
  const armyHp=avg(armies.filter(a=>a.size).map(a=>a.hpPct)),armyMor=avg(armies.filter(a=>a.size).map(a=>a.moralePct)),fleetHull=avg(fleets.filter(f=>f.size).map(f=>f.hullPct));
  const ships=fleets.reduce((n,f)=>n+f.size,0)+(data?.shipyard?.ships||[]).filter(s=>!s.fleetId).length,units=armies.reduce((n,a)=>n+a.size,0)+((data?.barracks?.reserve||[]).length);
  const mood=moodOf({type,engaged:armies.filter(a=>a.engaged).length,supply,armyHp,fleetHull,worlds:worlds.length,allies:allies.length,jumps});
  const res=type==='orks'?[['Зубы',data?.resources?.teeth],['Орочий металл',data?.resources?.orkMetal]]:type==='chaos'?[['Жертвы',data?.resources?.sacrifices],['Металл Хаоса',data?.resources?.chaosMetal]]:[['Фактор прибыли',profit]];
  const special=type==='orks'?{label:'Вааагх!',value:Number(data?.orkMechanics?.waaaghLevel)||1,max:10}:type==='chaos'?{label:'Скверна',value:Math.round((Number(data?.chaosMechanics?.taintLevel)||0)/1000),max:10}:null;
  return {type,theme,crest:crestSvg(type,name),name,label:theme.label,now:chron.nowText,mood,leader,
    tiles:[...res.map(([l,v])=>({label:l,value:Number(v)||0,icon:'fa-coins'})),{label:'Снабжение',value:supply,icon:'fa-boxes-stacked'},
      {label:'Отряды',value:units,icon:'fa-person-rifle',sub:armyHp!=null?`ХП ${armyHp}% · мораль ${armyMor}%`:''},
      {label:'Корабли',value:ships,icon:'fa-rocket',sub:fleetHull!=null?`прочность ${fleetHull}%`:''},
      {label:'Миры',value:worlds.length,icon:'fa-earth-europe'},{label:'Прыжки',value:jumps,icon:'fa-route'}],
    armies:armies.slice(0,4).map(a=>({name:a.name,hp:a.hpPct,mor:a.moralePct,size:a.size,engaged:a.engaged,where:a.region})),
    fleets:fleets.slice(0,4).map(f=>({name:f.name,hull:f.hullPct,crew:f.crewPct,size:f.size,where:f.transit?`варп → ${f.transitName}`:f.locationName})),
    worlds:worlds.slice(0,4).map(w=>({name:w.name,svg:w.svg})),worldsMore:Math.max(0,worlds.length-4),
    allies:allies.slice(0,4).map(r=>({...r,label:levelLabel(r.level),lv:`+${r.level}`})),enemies:enemies.slice(0,4).map(r=>({...r,label:levelLabel(r.level),lv:String(r.level)})),
    route:(data?.route||[]).slice(-7).map(n=>({name:n.name,status:n.status})),arrived:!!data?.arrived,
    heroes:heroes.slice(0,8),chronicles:chron.past.slice(0,3).map(e=>({title:e.title,text:String(e.text||'').slice(0,180),date:e.hasDate?e.dateText.main:e.at})),
    future:chron.future.slice(0,1).map(e=>({title:e.title||String(e.text).slice(0,60),date:e.dateText.main})),special,
    summary:summaryRows({data,type,worlds,allies:allies.map(r=>({...r,label:levelLabel(r.level),lv:`+${r.level}`,link:relationOf(data||{},r.key).link})),enemies:enemies.map(r=>({...r,label:levelLabel(r.level),lv:String(r.level),link:relationOf(data||{},r.key).link})),
      fleets:fleets.map(f=>({name:f.name,hull:f.hullPct,crew:f.crewPct,size:f.size,where:f.transit?`варп → ${f.transitName}`:f.locationName})),
      armies:armies.map(a=>({name:a.name,hp:a.hpPct,mor:a.moralePct,size:a.size,engaged:a.engaged,where:a.region})),ships,units,supply,profit,showArmies,chron}),
    warrant:type==='rogue-trader'?warrantOf(data):null};
}

// ---------- 0.122.0: сводка фракции (сворачиваемая таблица) ----------
/** Статус патента вольного торговца и его древность — заполняет ведущий. Своё правило: справка, на игру не влияет. */
export const WARRANT_STATUS={valid:{label:'Действует',tone:'pos'},doubt:{label:'Под сомнением',tone:'warn'},contested:{label:'Оспаривается',tone:'warn'},revoked:{label:'Отозван',tone:'neg'},lost:{label:'Утерян',tone:'neg'}};
export const WARRANT_AGE={new:'Новый — первое поколение',inherited:'Наследственный — несколько поколений',ancient:'Древний — со времён Великого крестового похода'};
export const warrantOf=data=>{const w=data?.warrant||{};return {status:WARRANT_STATUS[w.status]?w.status:'valid',age:WARRANT_AGE[w.age]?w.age:'inherited',notes:String(w.notes||'')};};
/** Зажиточность по фактору прибыли (своё правило). */
export const WEALTH_TIERS=[[0,'Нищая'],[20,'Скромная'],[35,'Состоятельная'],[50,'Богатая'],[70,'Могущественная'],[90,'Легендарная']];
export const wealthOf=pf=>{let t=WEALTH_TIERS[0][1];for(const [min,l] of WEALTH_TIERS)if(pf>=min)t=l;return t;};
/** Строки сводки: каждая — короткое значение в заголовке и подробности при раскрытии. */
export function summaryRows({data,type,worlds,allies,enemies,fleets,armies,ships,units,supply,profit,showArmies=true,chron}){
  const rows=[],pf=Number(profit)||Number(data?.resources?.profitFactor)||0;
  if(type==='rogue-trader'){
    rows.push({id:'wealth',icon:'fa-coins',label:'Зажиточность',value:`${wealthOf(pf)} · ФП ${pf}`,meter:Math.min(100,pf),
      lines:[`Фактор прибыли: ${pf}`,`Снабжение: ${supply}`,`Ступени: ${WEALTH_TIERS.map(([m,l])=>`${l} ${m}+`).join(' · ')} (своё правило)`]});
    const w=warrantOf(data),st=WARRANT_STATUS[w.status];
    rows.push({id:'warrant',icon:'fa-scroll',label:'Патент',value:st.label,tone:st.tone,warrant:true,lines:[WARRANT_AGE[w.age],...(w.notes?[w.notes]:[])]});
  }else{
    const res=type==='orks'?[['Зубы',data?.resources?.teeth],['Орочий металл',data?.resources?.orkMetal]]:type==='chaos'?[['Жертвы',data?.resources?.sacrifices],['Металл Хаоса',data?.resources?.chaosMetal]]:[['Фактор прибыли',pf]];
    rows.push({id:'wealth',icon:'fa-coins',label:'Запасы',value:res.map(([l,v])=>`${l} ${Number(v)||0}`).join(' · '),lines:[...res.map(([l,v])=>`${l}: ${Number(v)||0}`),`Снабжение: ${supply}`]});
  }
  const tithed=worlds.filter(x=>x.tithe&&x.tithe!=='none');
  rows.push({id:'worlds',icon:'fa-earth-europe',label:'Миры',value:worlds.length?`${worlds.length} · десятина у ${tithed.length}`:'нет',
    worlds:worlds.map(x=>({name:x.name,svg:x.svg,cls:WORLD_PARAMS.cls.options[x.cls]||'',tithe:WORLD_PARAMS.tithe.options[x.tithe||'none'],control:WORLD_PARAMS.control.options[x.control]||''}))});
  const links=[...allies,...enemies].filter(r=>r.link).length;
  rows.push({id:'relations',icon:'fa-people-arrows',label:'Связи',value:allies.length||enemies.length?`союзников ${allies.length} · врагов ${enemies.length}${links?` · связей ${links}`:''}`:'нейтралитет',
    allies,enemies});
  rows.push({id:'fleet',icon:'fa-rocket',label:'Флот',value:ships?`${ships} кор. · флотов ${fleets.length}`:'нет кораблей',bars:fleets.map(f=>({name:f.name,a:f.hull,b:f.crew,sub:`${f.where||''} · ${f.size} кор.`}))});
  if(showArmies)rows.push({id:'army',icon:'fa-shield-halved',label:'Армии',value:units?`${units} отр. · армий ${armies.length}`:'нет отрядов',bars:armies.map(a=>({name:a.name,a:a.hp,b:a.mor,sub:`${a.where||''} · ${a.size} отр.`,engaged:a.engaged}))});
  if(chron)rows.push({id:'chron',icon:'fa-book-open',label:'Последнее в летописи',value:chron.past[0]?.title||String(chron.past[0]?.text||'—').slice(0,40),
    lines:chron.past.slice(0,3).map(e=>`${e.hasDate?e.dateText.main:e.at} — ${e.title||String(e.text||'').slice(0,120)}`)});
  return rows;
}
