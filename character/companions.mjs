// Спутники персонажа — отдельные NPC со своим листом: дроны тау, мелюзга и няньки орков.
// Создаются ведущим (запрос игрока обрабатывает ведущий), получают права владельца персонажа
// и записываются в экипаж его фракции (династии).
import {hasTalent,talentRank} from '../talents/model.mjs';
import {ARMOR_ZONES,newWeapon,cleanWeapon} from './scripts/combat.mjs';
import {FAMILIAR_TRAITS} from '../psychic/familiar.mjs';

const stats=(ws,bs,s,t,ag,int,per,wp,fel)=>({weaponSkill:ws,ballisticSkill:bs,strength:s,toughness:t,agility:ag,intelligence:int,perception:per,willpower:wp,fellowship:fel});
const melee=(id,name,damage,damageType,pen=0,traits=[],extra={})=>cleanWeapon({...newWeapon(id,'melee'),name,weaponClass:'Холодное',damage,damageType,penetration:pen,traits,equipped:true,carried:true,trained:true,...extra});
const ranged=(id,name,range,rate,damage,damageType,pen,mag,traits=[],extra={})=>{const [a,b,c]=rate.split('/').map(n=>n==='-'?0:Number(n));return cleanWeapon({...newWeapon(id,'ranged'),name,weaponClass:'Пистолет',range,damage,damageType,penetration:pen,ammo:mag,ammoMax:mag,modes:{single:!!a,semi:!!b,auto:!!c},shots:{semi:b||0,auto:c||0},mode:a?'single':b?'semi':'auto',traits,equipped:true,carried:true,trained:true,...extra});};

const FAM='Руководство по силам Варпа, с. 95–97',FAM_NOTE=' Фамильяр: связь разумов через пси-манок (приказы мыслью в пределах бонуса СВ хозяина, км); получив безумие/порчу, хозяин проходит тест СВ +0 или получает столько же; при смерти фамильяра — тест СВ, иначе оглушение на 1 раунд и 1 безумие. Психофокус в пределах бонуса СВ (м); приёмы «на себя» можно направить на фамильяра.';
export const COMPANIONS={
  famFlyer:{label:'Фамильяр: летающее существо',group:'familiar',img:'systems/koronus/art/tokens/fam-flyer.webp',source:FAM,stats:stats(35,0,10,10,40,10,35,20,15),wounds:4,armor:0,talents:['Стремительная атака'],size:2,
    notes:'Зверь, Летун (8), Природное оружие, Размер (Маленький). Бдительность +20, Скрытность, Уклонение. Скорость 2/4/6/12.'+FAM_NOTE,weapons:()=>[melee('fam-claws','Когти или клыки','1d10+1','Режущий',0,['primitive'],{natural:true})]},
  famCrawler:{label:'Фамильяр: ползающее существо',group:'familiar',img:'systems/koronus/art/tokens/fam-crawler.webp',source:FAM,stats:stats(32,0,14,32,24,12,25,35,10),wounds:6,armor:0,talents:[],size:2,
    notes:'Зверь, Ползучий, Природное оружие, Размер (Маленький), Ядовитое. Бдительность, Плавание. Скорость 2/4/6/12.'+FAM_NOTE,weapons:()=>[melee('fam-fangs','Когти или клыки','1d10+1','Режущий',0,['primitive','toxic'],{natural:true})]},
  famWalker:{label:'Фамильяр: ходячее существо',group:'familiar',img:'systems/koronus/art/tokens/fam-walker.webp',source:FAM,stats:stats(28,0,22,20,30,15,35,20,18),wounds:6,armor:0,talents:[],size:3,
    notes:'Зверь, Природное оружие, Размер (Небольшой), Четвероногое. Бдительность +10, Бесшумный шаг +10, Плавание, Скрытность +10. Скорость 4/8/12/24.'+FAM_NOTE,weapons:()=>[melee('fam-claws','Когти или клыки','1d10+2','Режущий',0,['primitive'],{natural:true})]},
  famGlassHawk:{label:'Фамильяр: испарийский стеклянный ястреб',group:'familiar',img:'systems/koronus/art/tokens/fam-glass-hawk.webp',source:FAM,stats:stats(35,0,20,10,40,10,35,20,15),wounds:5,armor:3,talents:['Обострённые чувства (Зрение)','Стремительная атака'],size:2,
    familiarTraits:['detector'],notes:'Зверь, Летун (6), Машина (3), Размер (Маленький); черты: Странник; особенности: Механический, Сильный; психическая: Пси-детектор. Бдительность +20, Маскировка +10, Психическое чутьё, Уклонение.'+FAM_NOTE,
    weapons:()=>[melee('hawk-beak','Клюв и когти бритвенной остроты','1d10+2','Режущий',0,['primitive'],{natural:true})]},
  famWeirdsquig:{label:'Фамильяр: чудносквиг с Бивня',group:'familiar',img:'systems/koronus/art/tokens/fam-weirdsquig.webp',source:FAM,stats:stats(35,0,35,22,33,13,30,30,0),wounds:11,armor:0,unnatural:{t:2},talents:['Неистовый натиск','Яростный натиск'],size:3,
    familiarTraits:['lightningRod'],notes:'Громоотвод, Зверь, Природное оружие (Укус), Размер (Небольшой), Сверхъестественная Выносливость (×2), Свирепый натиск; черта: Агрессивный; особенность: Большие зубы. Бдительность +10, Запугивание, Выслеживание +10. Скорость 2/4/6/12.'+FAM_NOTE,
    weapons:()=>[melee('wsquig-bite','Укус','1d10+6','Режущий',0,['tearing'],{natural:true})]},
  gunDrone:{label:'Стрелковый дрон',group:'drone',img:'systems/koronus/art/tokens/gun-drone.webp',source:'Руководство по персонажам-тау, с. 29',
    stats:stats(22,22,30,45,40,15,35,30,8),wounds:12,armor:4,talents:['Бесстрашие','Спаситель','Владение экзотическим оружием (Тау)'],size:3,
    notes:'Машина (4), Ночное зрение, Парящий (6), Размер (Небольшой). Без инициативы — действует сразу после оператора. Дальше 50 м от оператора — одно частичное действие в ход, без реакций.',
    weapons:()=>[ranged('drone-carbines','Спаренные импульсные карабины',60,'1/-/3','2d10+2','Энергетический',4,24,['twinLinked'],{weaponClass:'Основное'})]},
  markerDrone:{label:'Дрон-целеуказатель',group:'drone',img:'systems/koronus/art/tokens/marker-drone.webp',source:'Руководство по персонажам-тау, с. 29',
    stats:stats(22,22,30,45,40,15,35,30,8),wounds:12,armor:4,talents:['Бесстрашие','Спаситель'],size:3,marker:true,
    notes:'Несёт целеуказатель (кнопка «Подсветить цель» в боевом окне). Машина (4), Ночное зрение, Парящий (6), Размер (Небольшой).',weapons:()=>[]},
  shieldDrone:{label:'Дрон-щитоносец',group:'drone',img:'systems/koronus/art/tokens/shield-drone.webp',source:'Руководство по персонажам-тау, с. 29',
    stats:stats(22,22,30,45,40,15,35,30,8),wounds:12,armor:4,talents:['Бесстрашие','Спаситель'],size:3,
    notes:'Несёт генератор щита (выдайте поле в листе дрона). Машина (4), Ночное зрение, Парящий (6), Размер (Небольшой).',weapons:()=>[]},
  gretchin:{label:'Гретчин',group:'runt',weight:1,img:'systems/koronus/art/tokens/gretchin.webp',source:'Сквозь шторм; Руководство по персонажам-оркам',
    stats:stats(20,35,15,18,44,33,35,16,24),wounds:5,armor:0,unnatural:{t:2},talents:['Обострённые чувства (Слух)'],size:3,
    notes:'Чувство локтя, Сверхъестественная Выносливость (×2), Размер (Небольшой). Стреляет из любого одноручного пистолета, который даст хозяин.',
    weapons:()=>[melee('runt-knife','Нож-засапожник','1d5+1','Режущий',0,['primitive'])]},
  squig:{label:'Боевой сквиг',group:'runt',weight:1,img:'systems/koronus/art/tokens/squig.webp',source:'Сквозь шторм; Руководство по персонажам-оркам',
    stats:stats(35,0,35,22,33,8,30,25,0),wounds:10,armor:0,unnatural:{t:2},talents:['Неистовый натиск'],size:3,
    notes:'Зверь, Сверхъестественная Выносливость (×2), Размер (Небольшой), Улучшенное природное оружие (Укус).',
    weapons:()=>[melee('squig-bite','Гротескно огромная пасть','1d10+6','Режущий',0,['tearing'],{natural:true})]},
  snotlings:{label:'Сморчки (пара)',group:'runt',weight:0.5,img:'systems/koronus/art/tokens/snotlings.webp',source:'Сквозь шторм',
    stats:stats(15,15,15,15,30,10,25,15,10),wounds:3,armor:0,talents:[],size:2,
    notes:'Сморчки считаются за половину существа — двое на один ранг. В книге профиль не приведён: показатели ориентировочные, ведущий правит их в листе.',
    weapons:()=>[melee('snot-fists','Кулачки и зубы','1d5-2','Ударный',0,['primitive'])]},
  nanny:{label:'Нянька',group:'minder',weight:1,img:'systems/koronus/art/tokens/nanny.webp',source:'Руководство по персонажам-оркам, с. 14',
    stats:stats(32,22,39,44,22,24,36,33,19),wounds:10,armor:2,unnatural:{t:2},talents:['Бугрящиеся бицепсы','Яростный натиск','Сопротивляемость (Психические техники)'],size:4,
    notes:'«Следи за ним»: держится не дальше 5 м от чудилы. Если чудила проваливает тест страха или подавления, нянька пытается взять его в захват. Жестокий натиск, Кто сильнее, тот и прав, Чувство локтя, Сверхъестественная Выносливость (×2).',
    weapons:()=>[melee('nanny-grabba','Палка-хваталка','1d10+3','Ударный',0,['shocking','snare'],{reach:2}),melee('nanny-choppa','Рубило','1d10+4','Режущий',2,['unbalanced']),ranged('nanny-slugga','Стреляло',20,'1/3/-','1d10+4','Ударный',0,18,['inaccurate'])]},
};

export function companionInfo(actor){const f=actor?.getFlag?.('koronus','companion');return f&&typeof f==='object'?f:null;}
const allActors=()=>{const A=globalThis.game?.actors;return A?.contents||Array.from(A||[]);};
export function companionsOf(owner){return allActors().filter(a=>companionInfo(a)?.ownerId===owner?.id);}
const alive=a=>!(Number(a.system?.wounds?.value)<0&&Number(a.system.wounds.value)<=-Math.abs(Number(a.system.wounds.max)||0))&&!a.statuses?.has?.('dead');

/** Сколько спутников ещё можно получить по талантам и снаряжению. */
export function companionAllowance(owner,key){
  const def=COMPANIONS[key];if(!def)return {allowed:false,reason:'Неизвестный спутник.'};
  const current=companionsOf(owner).filter(alive);
  if(def.group==='runt'){
    const rank=talentRank(owner,'Мелюзга');if(!rank)return {allowed:false,reason:'Нужен талант «Мелюзга».'};
    const used=current.filter(a=>COMPANIONS[companionInfo(a).key]?.group==='runt').reduce((n,a)=>n+(COMPANIONS[companionInfo(a).key]?.weight??1),0);
    return used+(def.weight??1)<=rank+1e-9?{allowed:true}:{allowed:false,reason:`Свита по рангам «Мелюзги» заполнена (${used}/${rank}).`};
  }
  if(def.group==='minder'){
    const rank=talentRank(owner,'Няньки');if(!rank)return {allowed:false,reason:'Нужен талант «Няньки».'};
    const used=current.filter(a=>companionInfo(a).key==='nanny').length;
    return used<rank?{allowed:true}:{allowed:false,reason:`Нянек по рангам уже ${used}/${rank}.`};
  }
  if(def.group==='familiar'){
    if(Array.from(owner.items||[]).some(i=>/^неприкасаем/i.test(String(i.name||''))))return {allowed:false,reason:'Неприкасаемые не могут владеть фамильярами.'};
    if(current.some(a=>companionInfo(a).group==='familiar'))return {allowed:false,reason:'Фамильяр может быть только один.'};
    return globalThis.game?.user?.isGM?{allowed:true}:{allowed:false,reason:'Фамильяра выдаёт ведущий (покупка или создание по доступности).'};
  }
  if(def.group==='drone'){
    const {equipment}=globalThis.__korEquipment||{};
    const items=[...Array.from(owner.items||[]).map(i=>i.getFlag?.('koronus','equipment')?.profileId),...((owner.getFlag?.('koronus','combatData')?.gear)||[]).map(g=>g.profileId)];
    return items.includes('tauDroneController')||hasTalent(owner,'Стайная тактика')||hasTalent(owner,'Первоочередная цель')?{allowed:true}:{allowed:false,reason:'Нужно устройство управления дронами.'};
  }
  return {allowed:true};
}

async function dynastyFor(owner){
  return (globalThis.game?.journal?.contents||[]).find(j=>j.getFlag('koronus','kind')==='dynasty'&&(()=>{const d=j.getFlag('koronus','data')||{};return d.leaderActorId===owner.id||(d.crewActorIds||[]).includes(owner.id);})());
}
/** Создать спутника (ведущий). */
export async function createCompanion(owner,key,{name,log,familiarTraits:famTraits,tunedDiscipline}={}){
  const game=globalThis.game,def=COMPANIONS[key];if(!def)throw Error('Неизвестный спутник.');
  const ok=companionAllowance(owner,key);if(!ok.allowed&&!log?.gm)throw Error(ok.reason);
  const ownership={...(owner.ownership||{}),default:owner.ownership?.default??0};
  const {ensureFolder,PATHS}=await import('../core/folders.mjs'),folder=await ensureFolder('Actor',PATHS.companions());
  const characteristics=Object.fromEntries(Object.entries(def.stats).map(([k,v])=>[k,{base:v,advance:0,modifier:0}]));
  const armor=Object.fromEntries(ARMOR_ZONES.map(z=>[z.id,{name:def.armor?(def.group==='drone'?'Корпус машины':'Броня'):'',rating:def.armor||0,primitive:def.group!=='drone'&&def.armor>0}]));
  const data={name:name||`${def.label} · ${owner.name}`,type:'npc',img:def.img,folder:folder?.id,ownership,
    system:{characteristics,wounds:{value:def.wounds,max:def.wounds},fatigue:{value:0},fate:{value:0,max:0},bio:{notes:`${def.label}. ${def.notes} Источник: ${def.source}. Хозяин: ${owner.name}.`}},
    flags:{koronus:{companion:{key,ownerId:owner.id,ownerUuid:owner.uuid,group:def.group,noInitiative:def.group==='drone',leash:def.group==='drone'?50:def.group==='minder'?5:null,marker:!!def.marker,source:def.source,...(def.group==='familiar'?{familiarTraits:[...new Set([...(def.familiarTraits||[]),...(famTraits||[])])],tunedDiscipline:tunedDiscipline||null}:{})},
      talents:Object.fromEntries(def.talents.map((n,i)=>['c'+i,{name:n}])),
      unnatural:def.unnatural||{},companionNotes:def.notes,
      combatData:{weapons:def.weapons(),armor}}}};
  const [actor]=await globalThis.Actor.createDocuments([data]);
  const j=await dynastyFor(owner);
  if(j){const d=foundry.utils.deepClone(j.getFlag('koronus','data')||{});d.crewActorIds=[...new Set([...(d.crewActorIds||[]),actor.id])];await j.setFlag('koronus','data',d);}
  log?.lines.push(`${owner.name}: новый спутник «${actor.name}» (${def.source}).${j?` Записан в экипаж «${j.name}».`:' Фракция персонажа не найдена — добавьте спутника в экипаж вручную.'}`);
  return actor;
}

/** Действие-запрос игрока (выполняет ведущий). */
export async function companionAction(actor,c){
  const {createEventLog}=await import('../weapons/runtime.mjs'),log=createEventLog();
  await createCompanion(actor,c.key,{log,familiarTraits:c.familiarTraits,tunedDiscipline:c.tunedDiscipline});return log;
}
export async function requestCompanion(actor){
  const options=Object.entries(COMPANIONS).map(([k,d])=>({k,d,ok:companionAllowance(actor,k)}));
  const esc=s=>String(s??'').replace(/[&<>"]/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[ch]));
  const avail=options.filter(o=>o.ok.allowed);
  if(!avail.length)throw Error(options.map(o=>o.ok.reason).filter((v,i,a)=>a.indexOf(v)===i).join(' '));
  const r=await foundry.applications.api.DialogV2.prompt({window:{title:'Новый спутник'},content:`<label>Спутник <select name="k">${avail.map(o=>`<option value="${o.k}">${esc(o.d.label)}</option>`).join('')}</select></label><p style="font-size:11px">Спутник появится отдельным листом с вашими правами и будет записан в экипаж вашей фракции.</p>${avail.some(o=>o.d.group==='familiar')?`<fieldset><legend>Психические особенности фамильяра (табл. 4-10)</legend>${Object.entries(FAMILIAR_TRAITS).map(([k,t])=>`<label title="${esc(t.rule)}"><input type="checkbox" name="ft" value="${k}"> ${esc(t.name)}${t.auto?' ⚙':''}</label>`).join('<br>')}<br><label>Дисциплина для «Тонкой настройки» <input name="tuned" placeholder="telepathy"></label></fieldset>`:''}`,ok:{label:'Получить',callback:(e,b)=>({k:b.form.elements.k.value,ft:[...b.form.querySelectorAll('[name=ft]:checked')].map(x=>x.value),tuned:b.form.elements.tuned?.value?.trim()||null})}});
  if(!r)return null;
  const {request}=await import('../weapons/runtime.mjs');return request(actor,null,'companion:create',{key:r.k,...(COMPANIONS[r.k]?.group==='familiar'?{familiarTraits:r.ft,tunedDiscipline:r.tuned}:{})});
}

/** Сверхъестественные характеристики спутника (для featureEffects). */
export function companionEffects(actor){
  const u=actor?.getFlag?.('koronus','unnatural');if(!u||typeof u!=='object')return [];
  return Object.entries(u).filter(([,v])=>Number(v)>1).map(([stat,v])=>({type:'bonusMultiplier',stat,value:Number(v),sourceName:`Сверхъестественная характеристика (×${v})`,definitionId:'companion:unnatural:'+stat}));
}

/** Дрон дальше 50 м от оператора: одно частичное действие, без реакций. */
export function outOfLeash(actor){
  const info=companionInfo(actor);if(!info||info.group!=='drone')return false;
  const owner=allActors().find(x=>x.id===info.ownerId);if(!owner)return true;
  const t=actor.token||actor.getActiveTokens?.()[0]?.document,o=owner.token||owner.getActiveTokens?.()[0]?.document;
  if(!t||!o||t.parent?.id!==o.parent?.id)return false;
  const sc=t.parent,size=Number(sc.grid?.size)||100,dist=Number(sc.grid?.distance)||1;
  return Math.hypot(t.x-o.x,t.y-o.y)/size*dist>50;
}

/** Хук: дрон без инициативы ходит сразу после оператора; нянька реагирует на провал страха. */
export function registerCompanions(){
  import('../weapons/runtime.mjs').then(W=>W.registerFeatureAction('companion:create',companionAction,{preflight:()=>{}}));
  globalThis.Hooks?.on?.('updateCombatant',async(combatant,change)=>{
    const game=globalThis.game;if(!game.user?.isGM||!('initiative' in change)||change.initiative==null)return;
    const combat=combatant.parent;if(!combat)return;
    for(const other of combat.combatants){const info=companionInfo(other.actor);if(info?.noInitiative&&info.ownerId===combatant.actor?.id&&other.initiative!==change.initiative-0.01)await other.update({initiative:Number(change.initiative)-0.01});}
  });
}
export function nannyGrabLine(owner){
  const n=companionsOf(owner).filter(a=>companionInfo(a).key==='nanny'&&alive(a));
  return n.length?`Нянька ${n[0].name}: ${owner.name} провалил тест — нянька пытается взять его в захват, чтобы не дать сбежать или спрятаться.`:null;
}
