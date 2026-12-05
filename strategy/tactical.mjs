// Мост «стратегическая карта → тактический бой → итог в армии».
// Ведущий одной кнопкой создаёт гексовую сцену: отряды обеих армий становятся отрядами боя Galactic Warfare
// со своими сторонами, игроки получают управление своей стороной, отряды расставляются автоматически.
// После боя хиты, состояние и потери записываются обратно в армии, проигравший отступает.
import {battleAftermath,chaosVictory,awardSpoils,forceOf,jidName,factionData,dynasties,MOD,strategyHandlers,saveForce,saveMap,needMap,refreshIntel,whisperTo,report} from './runtime.mjs';
import {TERRAIN} from './terrain.mjs';
import {regionOfHex,regionHas} from './map.mjs';
import {neighborsDir} from './hexgrid.mjs';
import {armyMods} from './heroes.mjs';
import * as OM from './omens.mjs';
import * as GA from './garrison.mjs';
import {applyBattleResult,armySize} from './turn.mjs';
import {makeUnit} from '../battle/scripts/rules.mjs';
import {battleOwnership} from '../ui/dock-model.mjs';
import * as MC from '../battle/scripts/mechanicus.mjs';
import {mechSuspended,mechVehicleBoost,connection} from '../factions/scripts/relations.mjs';
import {ringForFaction} from '../battle/scripts/token-rings.mjs';
import {getSkills} from '../character/scripts/model.mjs';
import {isRod,ROD_ROUT_FRACTION} from '../battle/scripts/army-gear.mjs';
/** Жезл лорда-капитана у командира армии или у героя со свитой при армии. */
const armyHasRod=(a,heroes,turn)=>[a.commanderActorId,...heroes.filter(h=>h.attached===a.id&&!(h.woundedUntil>turn)).map(h=>h.actorId)]
  .filter(Boolean).some(id=>[...(game.actors.get(id)?.items||[])].some(i=>isRod(i.name)));

export const LINK='strategyLink';
const hex6=c=>'#'+Number(c).toString(16).padStart(6,'0');
/** Фракция в тактическом бою: орки и Хаос — свои, Вольные торговцы — rt1…rt3 по порядку династий. */
export function tacticalFaction(jid){
  const t=factionData(game.journal.get(jid)).factionType||'rogue-trader';
  if(t==='orks')return 'orks';if(t==='chaos')return 'chaos';if(t==='astartes')return 'astartes';if(t==='mechanicus')return 'mechanicus';
  const traders=dynasties().filter(j=>(factionData(j).factionType||'rogue-trader')==='rogue-trader').map(j=>j.id);
  const k=traders.indexOf(jid);if(k<0||k>2)throw new Error('Тактический бой поддерживает до трёх династий Вольных торговцев.');
  return `rt${k+1}`;
}
const firstPlayer=jid=>(factionData(game.journal.get(jid)).userIds||[]).find(id=>!game.users.get(id)?.isGM)||null;
/** Навык командования военачальника армии из листа персонажа; без военачальника — 35. */
function commandSkill(armies){
  for(const a of armies){const actor=game.actors.get(a.commanderActorId);if(!actor)continue;
    const s=getSkills(actor.system||{},[...(actor.items||[])]).find(x=>x.id==='command');const v=Number(s?.value);if(Number.isFinite(v)&&v>0)return {value:v,from:actor.name};}
  return {value:35,from:''};
}

/** Создать тактический бой для битвы стратегической карты. Возвращает сцену. */
export async function startTactical(mapSceneId,battleId){
  if(!game.user.isGM)throw new Error('Только ведущий.');
  const {scene:mapScene,map}=needMap(mapSceneId),b=map.battles.find(x=>x.id===battleId);
  if(!b)throw new Error('Битва не найдена.');
  if(b.tacticalSceneId&&game.scenes.get(b.tacticalSceneId))throw new Error('Для этой битвы уже есть сцена боя.');
  if(b.sides.length!==2)throw new Error('Тактический бой — для двух сторон. Битву нескольких фракций запишите итогом вручную.');
  const sides=b.sides.map(s=>{const armies=forceOf(s.jid,mapScene.id).armies.filter(a=>s.armies.includes(a.id));return {...s,armies,faction:tacticalFaction(s.jid)};});
  // Космодесант (NPC) воюет цветами свободной династии Вольных торговцев.
  for(const s of sides)if(['astartes','mechanicus'].includes(s.faction))s.faction=['rt3','rt2','rt1'].find(f=>!sides.some(x=>x.faction===f))||'rt3';
  if(sides[0].faction===sides[1].faction)throw new Error('Обе стороны получили одну тактическую фракцию.');
  const region=regionOfHex(map,b.hex),terrain=TERRAIN[map.terrain[b.hex]]||TERRAIN.p;
  const setupSides={},skills=[];
  const churchMod=await import('../factions/scripts/church.mjs'),CHm=churchMod;let crusadeCity='';
  const RE=await import('./relation-effects.mjs'),aux={a:[],b:[]},auxNotes=[],garrisonUnits={a:[],b:[]},pct={a:0,b:0},fortFlat={a:0,b:0};
  const garrisonRegion=b.garrison?[...(map.regions||[]),...(map.finale?.breach?.post?.owner?[map.finale.breach.post]:[])].find(r=>r.id===b.garrison):region&&region.capital===b.hex&&GA.garrisonAlive(region).length&&sides.some(s=>s.jid===region.owner)?region:null;
  const push=(key,n,label,templateId)=>{for(let i=0;i<n;i++)aux[key].push({label,templateId});};
  const connOpts={a:{},b:{}};
  ['a','b'].forEach((key,k)=>{const s=sides[k],cs=commandSkill(s.armies);skills.push(cs);
    const own=factionData(game.journal.get(s.jid))||{},foe=factionData(game.journal.get(sides[1-k].jid))||{},foeKey=k?'a':'b';
    const outlaw=RE.outlawBattle(foe),garrison=(map.garrisons||{})[s.jid]?.region===region?.id&&RE.canGarrison(own);
    const init=RE.groundInitiativeBonus(own),omenInit=OM.omenInitiative(s.armies);
    const mil=RE.militarySkill(own,{retraining:map.regions.some(r=>r.owner===s.jid&&r.building==='retraining')});
    const merc=connection(own,'mercenaries'),ren=connection(own,'renegades');
    if(merc)auxNotes.push(`${jidName(s.jid)}: связи с Наёмниками — навык армии ${merc>0?'+':''}${merc}.`);
    if(ren)auxNotes.push(`${jidName(s.jid)}: связи с Ренегатами — инициатива ${ren>0?'+':''}${ren}.`);
    const CH=churchMod,chMorale=CH.factionMoralePct(own),inqInit=CH.inqInitiative(own);
    const gm=RE.guardMods(own);
    connOpts[key]={morale:connection(own,'sororitas')+chMorale+gm.morale,hivers:connection(own,'hivers')};
    if(gm.morale||gm.skill)auxNotes.push(`${jidName(s.jid)}: Имперская Гвардия — ${[gm.morale?`мораль ${gm.morale>0?'+':''}${gm.morale}%`:'',gm.skill?`навык армии ${gm.skill>0?'+':''}${gm.skill}`:''].filter(Boolean).join(', ')}.`);
    if(gm.reinforce&&region?.owner===s.jid){push(key,gm.reinforce,'Имперская Гвардия: подкрепление','rt-guard');auxNotes.push(`${jidName(s.jid)}: Имперская Гвардия — ${gm.reinforce} отр. подкрепления.`);}
    if(gm.deserters&&region?.owner===s.jid){push(foeKey,gm.deserters,'Гвардейцы-дезертиры','rt-guard');auxNotes.push(`${jidName(s.jid)}: Имперская Гвардия −3 — дезертиры на стороне врага.`);}
    if(chMorale)auxNotes.push(`${jidName(s.jid)}: Экклезиархия и Инквизиция — мораль армии ${chMorale>0?'+':''}${chMorale}%.`);
    if(inqInit)auxNotes.push(`${jidName(s.jid)}: открытое расследование Инквизиции — инициатива ${inqInit}.`);
    for(const a of s.armies){const bf=a.buffs||{};
      if(bf.litany)auxNotes.push(`${jidName(s.jid)}: «Литания веры» — «${a.name}» не бежит, +10% морали.`);
      if(bf.storm)auxNotes.push(`${jidName(s.jid)}: «Штурм» — «${a.name}» +10% урона.`);
      if(bf.airDrop)auxNotes.push(`${jidName(s.jid)}: «Воздушный десант» — до ${bf.airDrop} отр. «${a.name}» можно расставить в любой части карты.`);
      if(a.ambush)auxNotes.push(a.ambush==='army'?`${jidName(s.jid)}: «${a.name}» в засаде (командир) — ходит первой.`:`${jidName(s.jid)}: «${a.name}» в засаде (герой) — ходит первой, её отряды бьют первыми.`);}
    for(const a of s.armies){const c=a.church||{};
      if(c.militia){push(key,c.militia,'Фратерис милиция','rel-fratris');auxNotes.push(`${jidName(s.jid)}: «Ополчение верующих» — ${c.militia} отр. фратерис милиции.`);}
      if(c.crusade){push(key,10,'Фанатики','aux-fanatics');auxNotes.push(`${jidName(s.jid)}: «Святой поход» — 10 отрядов фанатиков.`);}}
    setupSides[key]={faction:s.faction,name:jidName(s.jid),commanderSkill:Math.max(0,cs.value+(outlaw?outlaw.skill:0)+mil.value+merc+gm.skill),initiativeBonus:init+omenInit+ren+inqInit,userId:firstPlayer(s.jid)};
    if(outlaw){push(key,outlaw.units,'Арбитрес: враги закона','rel-arbites');auxNotes.push(`${jidName(s.jid)}: +${outlaw.units} отряда Арбитрес против «${jidName(sides[1-k].jid)}» (вне закона), навык армии +${outlaw.skill}.`);}
    if(garrison){push(key,RE.GARRISON_UNITS,'Гарнизон Арбитрес','rel-arbites');auxNotes.push(`${jidName(s.jid)}: гарнизон Арбитрес — +${RE.GARRISON_UNITS} свежих отрядов.`);}
    if(init)auxNotes.push(`${jidName(s.jid)}: Великий астропатический хор — +${init} к инициативе армии.`);
    if(omenInit)auxNotes.push(`${jidName(s.jid)}: знамения — ${omenInit>0?'+':''}${omenInit} к инициативе армии.`);
    if(mil.value)auxNotes.push(`${jidName(s.jid)}: Военные — навык армии ${mil.value>0?'+':''}${mil.value} (${mil.lines.join(', ')}).`);
    // Военные −3: СПО против династии в её регионе. Дикари −2: племена против неё на ничейной земле; +3: за неё в Диких землях.
    const pdf=region?.owner===s.jid?RE.pdfAgainst(own):0;if(pdf){push(foeKey,pdf,'СПО: мятежники','aux-pdf');auxNotes.push(`${jidName(s.jid)}: мятеж офицеров — ${pdf} отряд СПО воюет против династии.`);}
    const sv=!region?.owner?RE.savagesAgainst(own,map.regions.filter(r=>r.owner===s.jid).length):0;if(sv){push(foeKey,sv,'Дикари: охота','aux-savages');auxNotes.push(`${jidName(s.jid)}: охота на пришельцев — ${sv} отр. дикарей воюют против династии.`);}
    const sf=regionHas(region,'wild')?RE.savagesFor(own):0;if(sf){push(key,sf,'Дикари: кровный союз','aux-savages');auxNotes.push(`${jidName(s.jid)}: кровный союз — ${sf} отр. дикарей на стороне династии.`);}
    // Гарнизон столицы: отряды владельца, проценты Военных к морали и стенам; +3 — доп. свежие отряды.
    // Техножрец Механикус в регионе гарнизона: стены укрепления +1 к прочности.
    if(garrisonRegion&&garrisonRegion.owner===s.jid&&forceOf(s.jid,mapScene.id).heroes.some(h=>h.role==='mechPriest'&&!(h.woundedUntil>map.turn)&&regionOfHex(map,h.hex)?.id===garrisonRegion.id)){fortFlat[key]=1;auxNotes.push(`${jidName(s.jid)}: Техножрец укрепил стены «${garrisonRegion.name}» (+1 к прочности).`);}
    if(garrisonRegion&&garrisonRegion.owner===s.jid){pct[key]=RE.militaryPercent(own);
      const exFort=CH.excommunicated(own)&&garrisonRegion.building==='temple'&&(Number(garrisonRegion.fortLevel)||1)>1;
      garrisonUnits[key]=GA.activeGarrison(exFort?{...garrisonRegion,fortLevel:(Number(garrisonRegion.fortLevel)||1)-1}:garrisonRegion,pct[key]);
      if(exFort)auxNotes.push(`${jidName(s.jid)}: отлучение — укрепление «${garrisonRegion.name}» с храмом −1 уровень.`);
      const extra=RE.fortReinforcements(own,Number(garrisonRegion.fortLevel)||1),tpl=garrisonUnits[key].find(u=>u.slot==='infantry')||garrisonUnits[key][0];
      auxNotes.push(`${jidName(s.jid)}: гарнизон «${garrisonRegion.name}» — ${garrisonUnits[key].length} отр.${pct[key]?`, Военные ${pct[key]>0?'+':''}${pct[key]}% (мораль, стены «Стена укрепления»)`:''}.`);
      if(garrisonRegion.church?.crusade){push(key,10,'Фанатики: святой поход','aux-fanatics');auxNotes.push(`${jidName(s.jid)}: «Святой поход» — 10 отрядов фанатиков защищают «${garrisonRegion.name}».`);crusadeCity=garrisonRegion.id;}
      {const tp=CH.ecclLevel(own)>=1?map.regions.filter(r=>r.owner===s.jid&&r.building==='temple').length:0;if(tp){push(key,tp,'Фанатики храма','aux-fanatics');auxNotes.push(`${jidName(s.jid)}: Экклезиархия +1 — ${tp} отр. фанатиков в гарнизон (по храму).`);}}
      if(extra&&tpl){for(let i=0;i<extra;i++)aux[key].push({label:'Военный союз',unit:tpl,garrison:true});auxNotes.push(`${jidName(s.jid)}: военный союз — +${extra} свежих отр. в бой за столицу.`);}}});
  // План расстановки для поля боя: осада города с гарнизоном, засада армии в Диких землях (своё правило). Кисть ведущего важнее.
  const defKey=garrisonRegion?['a','b'][sides.findIndex(s=>s.jid===garrisonRegion.owner)]:null,ambKey=['a','b'][sides.findIndex(s=>s.armies.some(a=>a.ambush))];
  const deployPlan=defKey?{mode:'siege',defender:defKey}:ambKey?{mode:'ambush',ambusher:ambKey}:null;
  if(deployPlan)auxNotes.push(deployPlan.mode==='siege'?`Осада: ${setupSides[defKey].name} расставляется в центре поля, штурмующие — по краям.`:`Засада: ${setupSides[ambKey].name} расставляется по краям и ходит первой; ${setupSides[ambKey==='a'?'b':'a'].name} — полосой посередине.`);
  const FD=await import('../core/folders.mjs'),battleName=`Бой: ${region?.name||'гекс '+b.hex} · ход ${b.turn}`;
  const scene=await Scene.create({name:battleName,folder:await FD.folderId('Scene',FD.PATHS.battleScenes()),width:3000,height:2000,padding:0.1,backgroundColor:hex6(terrain.color),
    grid:{type:CONST.GRID_TYPES.HEXODDR,size:100,distance:1},tokenVision:false,fog:{exploration:false},
    flags:{[MOD]:{battleSetup:{sides:setupSides,attacker:'a',activeSide:null,initiative:null,ready:{a:false,b:false},mode:'skirmish'},battleRoster:{a:[],b:[]},...(deployPlan?{deployPlan}:{}),
      // Источник поля боя: местность гекса битвы и шести соседей (генератор «Поле боя»).
      fieldSource:{center:map.terrain?.[b.hex]||'p',neighbors:neighborsDir(map.grid,b.hex).map(i=>i>=0?map.terrain?.[i]||'p':null),ground:hex6(terrain.color)}}}});
  // Отряды армий → отряды боя.
  const rows=[],links=[],omenNotes=[];
  const token=(name,img,faction)=>({name,actorLink:true,width:1,height:1,displayName:20,texture:{src:img,fit:'contain',scaleX:1,scaleY:1},ring:ringForFaction(faction,img)});
  const mechOpts={};['a','b'].forEach((key,k)=>{const d=factionData(game.journal.get(sides[k].jid))||{};mechOpts[key]={suspended:mechSuspended(d),boost:mechVehicleBoost(d)};});
  ['a','b'].forEach((key,k)=>{const s=sides[k],owner=setupSides[key].userId,heroes=forceOf(s.jid,mapScene.id).heroes;
    for(const a of s.armies){const am=armyMods(a,heroes,map.turn),noRout=am.noRout,rod=armyHasRod(a,heroes,map.turn);let left=0,rodNote=rod,inspired=am.inspired&&CHm.ecclLevel(factionData(game.journal.get(s.jid))||{})<2;
      if(a.omen&&a.omen.until>=map.turn)omenNotes.push(`${jidName(s.jid)}: «${a.name}» — ${OM.omenLine(a.omen)}`);
      for(const u of a.units){if(!((Number(u.hp)||0)>0)||u.status==='destroyed')continue;
        const om=a.omen&&a.omen.until>=map.turn?OM.unitOmen(a.omen):{omen:null,leave:false,hpLoss:0};
        if(om.leave){left++;continue;}
        let omen=om.omen||noRout?{...(om.omen||{label:'Пророк'}),...(noRout?{noRout:true}:{})}:null;
        {const c=a.church||{},d=factionData(game.journal.get(s.jid))||{},relic=d.church?.relic&&d.church.relic.sceneId===mapScene.id&&d.church.relic.until>=map.turn;
         if(inspired){inspired=false;omen={...(omen||{label:'Воодушевлён'}),dmgDealt:(Number(omen?.dmgDealt)||0)+1};omenNotes.push(`${jidName(s.jid)}: миссионер — «${u.name||'отряд'}» Воодушевлён (+1 к урону).`);}
         if(c.bless||c.fury||relic){omen={...(omen||{label:'Чудо'})};if(c.bless)omen.moraleShift=(Number(omen.moraleShift)||0)+0.10;if(c.fury)omen.holyFury='1d3';if(relic)omen.dmgPct=0.10;}
         const bf=a.buffs||{};
         if(rod){omen={...(omen||{label:'Жезл лорда-капитана'}),routFraction:ROD_ROUT_FRACTION};if(rodNote){rodNote=false;omenNotes.push(`${jidName(s.jid)}: «${a.name}» — жезл лорда-капитана: отряды бегут только при 10% морали.`);}}
         if(bf.litany||bf.storm||a.ambush===true){omen={...(omen||{label:'Навык героя'})};if(bf.litany){omen.noRout=true;omen.moraleShift=(Number(omen.moraleShift)||0)+0.10;}if(bf.storm)omen.dmgPct=Math.max(Number(omen.dmgPct)||0,0.10);if(a.ambush===true)omen.firstStrike=true;}}
        const img=u.img||'systems/koronus/battle/assets/squad.webp';
        const ownership={default:0};if(owner)ownership[owner]=3;
        const hp=Math.max(1,(Number(u.hp)||0)-om.hpLoss);
        rows.push({name:u.name||'Отряд',type:'unit',img,ownership,
          flags:{[MOD]:{unit:makeUnit({...MC.mechBattleUnit({...u,hp},mechOpts[key]),faction:s.faction,status:'active',omen}),strategyUnit:{jid:s.jid,armyId:a.id,unitId:u.id,mapSceneId:mapScene.id,side:key}}},
          prototypeToken:token(u.name||'Отряд',img,s.faction)});}
      if(left)omenNotes.push(`${jidName(s.jid)}: из «${a.name}» ${left} отр. ушли с поля (видения) и вернутся после боя.`);}
    const relicOn=(()=>{const d=factionData(game.journal.get(s.jid))||{};return !!(d.church?.relic&&d.church.relic.sceneId===mapScene.id&&d.church.relic.until>=map.turn);})();
    for(const u of garrisonUnits[key]){const img=u.img||'systems/koronus/battle/assets/squad.webp',ownership={default:0};if(owner)ownership[owner]=3;
      rows.push({name:`${u.name||'Гарнизон'} (гарнизон)`,type:'unit',img,ownership,
        flags:{[MOD]:{unit:makeUnit({...u,faction:s.faction,status:'active',omen:{...(pct[key]?{label:'Гарнизон',wallFlat:fortFlat[key]||0,moraleShift:pct[key]/100,wallPct:pct[key]}:{label:'Гарнизон',wallFlat:fortFlat[key]||0,wallPct:0}),...(relicOn?{dmgPct:0.10}:{})}}),
          strategyUnit:{jid:s.jid,garrisonRegion:garrisonRegion.id,unitId:u.id,mapSceneId:mapScene.id,side:key}}},
        prototypeToken:token(`${u.name||'Гарнизон'} (гарнизон)`,img,s.faction)});}});
  const {templateById}=await import('../factions/scripts/ground.mjs'),{auxUnitFromTemplate}=await import('../battle/scripts/roster.mjs');
  const auxRows=[];
  for(const key of ['a','b'])aux[key].forEach((x,i)=>{const faction=setupSides[key].faction,t=x.templateId?templateById(x.templateId):null;if(!t&&!x.unit)return;
    const img=(x.unit?.img||t?.img)||'systems/koronus/battle/assets/squad.webp',owner=setupSides[key].userId,ownership={default:0};if(owner)ownership[owner]=3;
    const base=x.unit?{...x.unit,hp:Number(x.unit.maxHp)||x.unit.hp}:auxUnitFromTemplate(t,faction);
    const omen=x.garrison&&pct[key]?{label:'Гарнизон',wallFlat:fortFlat[key]||0,moraleShift:pct[key]/100,wallPct:pct[key]}:x.garrison?{label:'Гарнизон',wallFlat:fortFlat[key]||0,wallPct:0}:null;
    auxRows.push({name:`${x.label} ${i+1}`,type:'unit',img,ownership,flags:{[MOD]:{unit:makeUnit({...base,name:`${x.label} ${i+1}`,faction,status:'active',omen}),auxiliary:{side:key,source:x.templateId||'garrison'}}},
      prototypeToken:token(`${x.label} ${i+1}`,img,faction)});});
  // Связи: Сороритас — мораль, Ульевики — HP пехоты (на карту HP вернутся без бонуса).
  for(const row of [...rows,...auxRows]){const f=row.flags?.[MOD],side=f?.strategyUnit?.side||f?.auxiliary?.side;if(f?.unit&&side)f.unit=MC.connectionBattleUnit(f.unit,connOpts[side]);}
  {const fid=await FD.folderId('Actor',FD.PATHS.groundBattle(battleName));if(fid)for(const r of rows)r.folder=fid;}
  const created=await Actor.createDocuments(rows);
  const roster={a:[],b:[]};
  if(auxRows.length){{const fid=await FD.folderId('Actor',FD.PATHS.groundBattle(battleName));if(fid)for(const r of auxRows)r.folder=fid;}const extra=await Actor.createDocuments(auxRows);for(const act of extra)roster[act.getFlag(MOD,'auxiliary').side].push(act.id);}
  for(const act of created){const link=act.getFlag(MOD,'strategyUnit');roster[link.side].push(act.id);links.push({actorId:act.id,...link});}
  await scene.setFlag(MOD,'battleRoster',roster);
  // Игроки обеих сторон видят сцену и переходят на неё из окна «Коронус» — бои идут параллельно.
  const players=[...new Set(sides.flatMap(x=>factionData(game.journal.get(x.jid))?.userIds||[]).concat(Object.values(setupSides).map(x=>x.userId)))].filter(id=>id&&!game.users.get(id)?.isGM);
  await scene.update({navigation:true,ownership:battleOwnership(scene.ownership,players)});
  await scene.setFlag(MOD,LINK,{mapSceneId:mapScene.id,battleId,units:links,sides:sides.map(s=>({jid:s.jid,armies:s.armies.map(a=>a.id)}))});
  map.battles=map.battles.map(x=>x.id===battleId?{...x,tacticalSceneId:scene.id}:x);
  if(crusadeCity){const r=map.regions.find(x=>x.id===crusadeCity);if(r?.church){delete r.church.crusade;}}
  await saveMap(mapScene,map);
  // Разовые чудеса («Благословение», «Ополчение», «Святой поход») расходуются этим боем.
  for(const s of sides){const f=forceOf(s.jid,mapScene.id);let ch=false;
    for(const a of f.armies)if(s.armies.some(x=>x.id===a.id)&&a.church&&(a.church.bless||a.church.militia||a.church.crusade)){a.church={...a.church};delete a.church.bless;delete a.church.militia;delete a.church.crusade;ch=true;}
    for(const a of f.armies)if(s.armies.some(x=>x.id===a.id)&&(a.buffs||a.ambush)){delete a.buffs;delete a.ambush;ch=true;}
    if(ch)await saveForce(s.jid,mapScene.id,{armies:f.armies});}
  // Расстановка — когда сцена откроется: сторона А слева, Б справа.
  Hooks.once('canvasReady',async()=>{if(canvas.scene?.id!==scene.id)return;
    let missing=0;for(const id of [...roster.a,...roster.b])if(!(await game.koronus.battle?.api?.deploy?.(id,{silent:true})))missing++;
    ui.notifications.info(`Отряды расставлены.${missing?` Не хватило места: ${missing} — добавьте их кнопкой «Авторасстановка» или увеличьте сцену.`:''}`);
    game.koronus.battle?.api?.open?.();});
  await scene.view();
  await report('Тактический бой',[`${jidName(sides[0].jid)} против ${jidName(sides[1].jid)} в «${region?.name||'гекс '+b.hex}».`,
    ...auxNotes,...omenNotes,`Отрядов: ${roster.a.length} и ${roster.b.length}. Навык командующего: ${skills.map((s,i)=>`${setupSides[i?'b':'a'].name} ${s.value}${s.from?` (${s.from})`:' (по умолчанию)'}`).join(', ')}.`],
    [...new Set(sides.flatMap(s=>whisperTo(s.jid)))]);
  return scene;
}

/** Итоги боя на текущей сцене: что записать в армии. Чистое чтение. */
export function readTacticalResult(scene){
  const link=scene?.getFlag(MOD,LINK);if(!link)return null;
  const updates=link.units.map(l=>{const actor=game.actors.get(l.actorId),u=actor?.getFlag(MOD,'unit');
    const hp=u?Math.max(0,Number(u.hp)||0):0,status=!u||hp<=0||u.status==='destroyed'?'destroyed':u.status==='routed'?'routed':'active';
    const back=MC.mechMapHp(hp,Number(u?.maxHp)||0,u?.mechHpBoost);
    return {...l,hp:back.hp,maxHp:back.maxHp,status,moralePenalty:Number(u?.moralePenalty)||0,upgrades:u?.upgrades,activeUpgrades:u?.activeUpgrades};});
  const strength={};
  for(const s of link.sides){const mine=updates.filter(x=>x.jid===s.jid);
    strength[s.jid]={alive:mine.filter(x=>x.status==='active').length,routed:mine.filter(x=>x.status==='routed').length,lost:mine.filter(x=>x.status==='destroyed').length,
      share:mine.reduce((t,x)=>t+(x.status==='active'?x.hp:0),0)/Math.max(1,mine.reduce((t,x)=>t+x.maxHp,0))};}
  const [p,q]=link.sides.map(s=>s.jid);
  const suggested=strength[p].share===strength[q].share?'':strength[p].share>strength[q].share?p:q;
  return {link,updates,strength,suggested};
}
/** Записать итог: хиты и потери отрядов → армии, отступление проигравшего (на стороне ведущего). */
strategyHandlers.tacticalResult={gm:true,async run({sceneId,battleId,updates=[],winner=''}){
  const {scene,map}=needMap(sceneId),b=map.battles.find(x=>x.id===battleId);if(!b)throw new Error('Битва уже записана или не найдена.');
  const ids=[...new Set(b.sides.map(s=>s.jid))],forces=ids.map(jid=>({jid,armies:forceOf(jid,scene.id).armies}));
  const before=(await import('./spoils.mjs')).battleSnapshot(map,b,forces);
  for(const up of updates){if(up.garrisonRegion){const r=map.regions.find(x=>x.id===up.garrisonRegion),u=r?.garrison?.units?.find(x=>x.id===up.unitId);if(!u)continue;
      u.hp=up.status==='destroyed'?0:Math.min(Number(u.maxHp)||up.hp,up.hp);u.status=up.status==='destroyed'?'destroyed':'active';if(up.moralePenalty!=null)u.moralePenalty=up.moralePenalty;continue;}
    const a=forces.find(f=>f.jid===up.jid)?.armies.find(x=>x.id===up.armyId),u=a?.units.find(x=>x.id===up.unitId);if(!u)continue;
    u.hp=up.status==='destroyed'?0:Math.min(Number(u.maxHp)||up.hp,up.hp);u.status=up.status==='destroyed'?'destroyed':'active';u.moralePenalty=up.moralePenalty;
    if(Array.isArray(up.upgrades))u.upgrades=up.upgrades;if(Array.isArray(up.activeUpgrades))u.activeUpgrades=up.activeUpgrades;}
  for(const r of map.regions)if(r.garrison?.units)r.garrison.units=r.garrison.units.filter(u=>u.status!=='destroyed'&&(Number(u.hp)||0)>0);
  const holy=[...await battleAftermath(scene,map,b,forces,winner),...await chaosVictory(b,forces,winner)],out=applyBattleResult(map,forces,b,{winner,losses:{}});
  holy.push(...await awardSpoils(map,b,forces,before,winner));
  for(const f of forces)await saveForce(f.jid,scene.id,{armies:f.armies});
  map.battles=map.battles.filter(x=>x.status==='pending');
  await saveMap(scene,map);await refreshIntel(scene.id);
  const lost=jid=>updates.filter(x=>x.jid===jid&&x.status==='destroyed').length;
  await report('Итог тактического боя',[winner?`Победа: ${jidName(winner)}.`:'Ничья: обе стороны остаются.',...ids.map(j=>`${jidName(j)}: потеряно отрядов ${lost(j)}.`),...holy,
    ...out.retreated.map(r=>`${jidName(r.jid)}: армия отступила.`),...out.destroyed.map(r=>`${jidName(r.jid)}: армия окружена и сдалась.`)],[...new Set(ids.flatMap(whisperTo))]);
}};
/** Ведущий на сцене боя: подтвердить победителя, записать итог, убрать отряды и сцену. */
export async function finishTactical(scene=canvas.scene){
  const r=readTacticalResult(scene);if(!r)throw new Error('Эта сцена не связана со стратегической картой.');
  const {DialogV2}=foundry.applications.api,esc=foundry.utils.escapeHTML;
  const rows=r.link.sides.map(s=>{const st=r.strength[s.jid];return `<tr><td>${esc(jidName(s.jid))}</td><td>${st.alive}</td><td>${st.routed}</td><td>${st.lost}</td><td>${Math.round(st.share*100)}%</td></tr>`;}).join('');
  const d=await DialogV2.input({window:{title:'Итог тактического боя'},content:`<div class="kst-form"><table class="kst-units"><tr><th>Сторона</th><th>В строю</th><th>Бегут</th><th>Потеряно</th><th>Сила</th></tr>${rows}</table>
    <label>Победитель <select name="winner"><option value="">ничья — все остаются</option>${r.link.sides.map(s=>`<option value="${s.jid}" ${s.jid===r.suggested?'selected':''}>${esc(jidName(s.jid))}</option>`).join('')}</select></label>
    <label class="kst-check"><input type="checkbox" name="cleanup" checked> удалить отряды боя и эту сцену</label>
    <p class="kst-note">Хиты, мораль и улучшения отрядов перейдут в армии. Уничтоженные отряды исчезнут, бегущие останутся в армии. Проигравший отступит в соседний свободный гекс, окружённый сдастся. Победитель предложен по оставшейся силе.</p></div>`,ok:{label:'Записать итог'}});
  if(!d)return;
  const {link,updates}=r;
  await strategyHandlers.tacticalResult.run({sceneId:link.mapSceneId,battleId:link.battleId,updates,winner:d.winner||''});
  if(d.cleanup){
    const ids=link.units.map(u=>u.actorId).filter(id=>game.actors.get(id));
    if(ids.length)await Actor.deleteDocuments(ids);
    {const FD=await import('../core/folders.mjs');await FD.removeIfEmpty('Actor',FD.PATHS.groundBattle(scene.name));}
    const mapScene=game.scenes.get(link.mapSceneId);if(mapScene)await mapScene.view();
    await scene.delete();
  }else await scene.unsetFlag(MOD,LINK);
}
export {armySize};
