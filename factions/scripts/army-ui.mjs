// Раздел «Армия» листа фракции в Foundry: данные для шаблона и действия страниц «Армии», «Переброска».
// Все изменения армий идут через запросы стратегической карты (их выполняет ведущий), чтобы карта, лист и бой не расходились.
import {armiesView,transferView,unitRow,EQUIPMENT_LABELS,TECHNOLOGY_LABELS,BRANCH_LABELS} from './army-view.mjs';
import {UNIT_TYPES,maxMorale} from '../../battle/scripts/rules.mjs';
import {regionOfHex} from '../../strategy/map.mjs';
import {canLand} from '../../strategy/orbit.mjs';

const SCOPE='koronus';
const esc=s=>foundry.utils.escapeHTML(String(s??''));
/** Сцены со стратегической картой. */
export function mapScenes(){return (game.scenes?.contents||[]).filter(s=>s.getFlag?.(SCOPE,'strategy')?.grid).map(s=>({id:s.id,name:s.name,map:s.getFlag(SCOPE,'strategy')}));}
const actorInfo=id=>{const a=game.actors?.get(id);return a?{name:a.name,img:a.img,canCommand:!!a.getFlag(SCOPE,'canCommand')}:null;};
/** Члены династии: персонажи игроков фракции (тип «персонаж», игрок — владелец) и их назначенные персонажи. */
export function dynastyMembers(data){
  const out=new Map();
  for(const uid of data?.userIds||[]){const u=game.users?.get(uid);if(!u||u.isGM)continue;
    const own=(game.actors?.contents||[]).filter(a=>a.type==='acolyte'&&Number(a.ownership?.[uid])>=3);
    if(u.character&&!own.includes(u.character))own.push(u.character);
    for(const a of own)if(!out.has(a.id))out.set(a.id,{id:a.id,name:a.name,img:a.img,player:u.name,isLeader:a.id===data?.leaderActorId,canCommand:!!a.getFlag(SCOPE,'canCommand')});}
  return [...out.values()];
}
/** Кандидаты в командиры: члены династии, глава и НПС с листами, которым ведущий разрешил командовать. */
export function commanderChoices(data){
  const ids=[...new Set([...dynastyMembers(data).map(m=>m.id),data?.leaderActorId,...(data?.crewActorIds||[])].filter(Boolean))];
  return ids.map(id=>game.actors?.get(id)).filter(a=>a?.getFlag(SCOPE,'canCommand')).map(a=>({id:a.id,name:a.name}));
}

export function armyContext(journal,data,{page='armies',sceneId=null,isGM=false,canEdit=false}={}){
  const strategy=journal?.getFlag(SCOPE,'strategy')||{},scenes=mapScenes();
  const mine=scenes.filter(s=>strategy[s.id]);
  const out={page,isArmies:page==='armies',isTransfer:page==='transfer',isTemplates:page==='templates',isReserve:page==='reserve',mapScenes:scenes.map(s=>({id:s.id,name:s.name})),hasMaps:scenes.length>0,canEdit,isGM,
    branchLabels:BRANCH_LABELS,commanders:commanderChoices(data),isOrks:(data?.factionType||'')==='orks'};
  if(page==='armies'){
    out.groups=armiesView(strategy,scenes.filter(s=>strategy[s.id]||canEdit),{actorInfo}).map(g=>({...g,armies:g.armies.map(a=>({...a,commanders:out.commanders.map(c=>({...c,selected:c.id===a.commanderActorId}))}))}));
    // Карты без армий фракции — чтобы было где собрать первую.
    for(const s of scenes)if(!out.groups.some(g=>g.sceneId===s.id))out.groups.push({sceneId:s.id,scene:s.name,armies:[]});
  }
  if(page==='transfer'){
    const sc=mine.find(s=>s.id===sceneId)||mine[0]||null;out.transferScene=sc?.id||'';
    out.transferScenes=mine.map(s=>({id:s.id,name:s.name,selected:s.id===sc?.id}));
    out.hexGroups=sc?transferView(strategy,sc,{jid:journal.id,reserve:data?.barracks?.reserve||[],isGM}):[];
  }
  if(page==='reserve'){
    const res=data?.barracks?.reserve||[];
    out.reserve=res.map(u=>({...unitRow(u),resting:!!u.resting}));
    // Куда высаживать: армии, стоящие в регионе со своей базой или площадкой (ведущий — любые).
    out.deployTargets=[];
    for(const sc of mine)for(const a of strategy[sc.id]?.armies||[]){if(a.engaged)continue;const r=regionOfHex(sc.map,a.hex);
      if(isGM||(r&&canLand(structuredClone(sc.map),journal.id,r)))out.deployTargets.push({value:`${sc.id}|${a.id}`,name:a.name,where:`${r?.name||'гекс '+a.hex}${mine.length>1?` · ${sc.name}`:''}`});}out.reserveReady=out.reserve.filter(u=>!u.resting).length;out.reserveResting=out.reserve.length-out.reserveReady;
  }
  return out;
}

async function request(op,payload){const {strategyRequest}=await import('../../strategy/runtime.mjs');return strategyRequest(op,payload);}
const opt=(o,cur)=>Object.entries(o).map(([k,v])=>`<option value="${k}" ${k===cur?'selected':''}>${esc(v)}</option>`).join('');

/** Новая армия на своей базе или площадке (ведущий — в любом регионе). */
async function createArmy(jid,sceneId,isGM){
  const sc=game.scenes.get(sceneId),map=sc?.getFlag(SCOPE,'strategy');if(!map)throw new Error('На сцене нет стратегической карты.');
  const {canLand}=await import('../../strategy/orbit.mjs');
  const regions=(map.regions||[]).filter(r=>r.capital>=0&&(isGM||canLand(structuredClone(map),jid,r)));
  if(!regions.length)throw new Error('Нет своей главной базы или посадочной площадки под своей орбитой.');
  const r=await foundry.applications.api.DialogV2.input({window:{title:'Новая армия'},content:`<div class="gwd-form-grid"><label>Название <input name="name" maxlength="80" placeholder="Армия"></label>
    <label>Где собрать <select name="regionId">${regions.map(x=>`<option value="${x.id}">${esc(x.name)}</option>`).join('')}</select></label></div>`,ok:{label:'Создать'}});
  if(!r)return;return request('createArmy',{sceneId,jid,regionId:r.regionId,name:String(r.name||'').trim()});
}

/** Шестерёнка отряда. Игрок видит всё, но меняет только имя. */
async function unitGear(jid,sceneId,armyId,unitId,isGM){
  const f=game.journal.get(jid)?.getFlag(SCOPE,'strategy')?.[sceneId],u=(f?.armies||[]).find(a=>a.id===armyId)?.units?.find(x=>x.id===unitId);
  if(!u)throw new Error('Отряд не найден.');
  const dis=isGM?'':'disabled',w=u.weapon||{},list=k=>esc((u[k]||[]).join('\n'));
  const maxM=Math.round(maxMorale(u.quality,u.maxHp,u.moraleBonus)*10)/10;
  const content=`<div class="gwd-unit-gear">
    <label>Название <input name="name" maxlength="80" value="${esc(u.name||'')}"></label>
    <p class="gwd-muted">${esc(u.designName||'')}${u.designName?' · ':''}${esc(u.air?'Авиация':UNIT_TYPES[u.kind]||'')}</p>
    <fieldset><legend>Состояние</legend><div class="gwd-form-grid">
      <label>ХП <input name="hp" type="number" min="0" value="${Number(u.hp)||0}" ${dis}></label>
      <label>Макс. ХП <input name="maxHp" type="number" min="1" value="${Number(u.maxHp)||1}" ${dis}></label>
      <label>Макс. мораль <input name="maxMorale" type="number" step="0.5" value="${maxM}" ${dis}></label>
      <label>Штраф морали <input name="moralePenalty" type="number" min="0" step="0.5" value="${Number(u.moralePenalty)||0}" ${dis}></label>
    </div></fieldset>
    <fieldset><legend>Характеристики</legend><div class="gwd-form-grid">
      <label>Тип <select name="kind" ${dis}>${opt(UNIT_TYPES,u.kind)}</select></label>
      <label class="gwd-check"><input type="checkbox" name="air" ${u.air?'checked':''} ${dis}> Авиация</label>
      <label>Численность <input name="personnel" type="number" min="1" value="${Number(u.personnel)||1}" ${dis}></label>
      <label>Качество (d100) <input name="quality" type="number" min="1" max="100" value="${Number(u.quality)||35}" ${dis}></label>
      <label>Базовая мощь <input name="basePower" type="number" min="0" value="${Number(u.basePower)||0}" ${dis}></label>
      <label>Снаряжение <select name="equipment" ${dis}>${opt(EQUIPMENT_LABELS,u.equipment)}</select></label>
      <label>Технологии <select name="technology" ${dis}>${opt(TECHNOLOGY_LABELS,u.technology)}</select></label>
      <label>Ход в бою <input name="movement" type="number" min="0" value="${Number(u.movement)||0}" ${dis}></label>
      <p class="gwd-muted">Мощь ${Number(u.power)||0} · броня ${Number(u.armor)||0} (пересчитаются при сохранении)</p>
    </div></fieldset>
    <fieldset><legend>Оружие</legend><div class="gwd-form-grid">
      <label>Название <input name="wName" value="${esc(w.name||'')}" ${dis}></label>
      <label>Дальность <input name="wRange" type="number" min="0" value="${Number(w.range)||0}" ${dis}></label>
      <label>Пробивание <input name="wPen" type="number" min="0" value="${Number(w.penetration)||0}" ${dis}></label>
      <label>Урон + <input name="wBonus" type="number" value="${Number(w.bonus)||0}" ${dis}></label>
    </div></fieldset>
    <label>Снаряжение отряда (по одному на строку) <textarea name="gear" rows="3" ${dis}>${list('gear')}</textarea></label>
    <label>Особенности (по одной на строку) <textarea name="features" rows="3" ${dis}>${list('features')}</textarea></label>
    <label>Улучшения (по одному на строку) <textarea name="improvements" rows="3" ${dis}>${list('improvements')}</textarea></label>
    ${isGM?'':'<p class="gwd-muted">Игрок меняет только название; остальное — ведущий.</p>'}</div>`;
  const r=await foundry.applications.api.DialogV2.input({window:{title:`Отряд: ${u.name||''}`},position:{width:620},content,ok:{label:'Сохранить'}});
  if(!r)return;
  const patch={name:r.name};
  if(isGM){
    Object.assign(patch,{hp:r.hp,maxHp:r.maxHp,moralePenalty:r.moralePenalty,kind:r.kind,air:!!r.air,personnel:r.personnel,quality:r.quality,basePower:r.basePower,
      equipment:r.equipment,technology:r.technology,movement:r.movement,weapon:{name:r.wName,range:r.wRange,penetration:r.wPen,bonus:r.wBonus},gear:r.gear,features:r.features,improvements:r.improvements});
    // Макс. мораль задаётся напрямую: поправка = желаемый максимум − базовый по качеству и ХП.
    const q=Number(r.quality)||Number(u.quality)||35,mh=Number(r.maxHp)||Number(u.maxHp)||1;
    if(r.maxMorale!==''&&r.maxMorale!=null)patch.moraleBonus=Math.round((Number(r.maxMorale)-maxMorale(q,mh))*10)/10;
  }
  return request('editUnit',{sceneId,jid,armyId,unitId,patch});
}

/** Прокачка отряда орков (стрелка вверх): эволюция, улучшения за металл, снаряжение за металл. */
async function orkUnitUp(jid,sceneId,armyId,unitId,isGM){
  const j=game.journal.get(jid),data=j?.getFlag(SCOPE,'data')||{},f=j?.getFlag(SCOPE,'strategy')?.[sceneId];
  const a=(f?.armies||[]).find(x=>x.id===armyId),u=a?.units?.find(x=>x.id===unitId);if(!u)throw new Error('Отряд не найден.');
  if(a.engaged)throw new Error('Армия в бою: улучшать отряды можно только вне боя.');
  const OA=await import('./ork-army.mjs'),{ARMY_GEAR,gearLabel}=await import('../../battle/scripts/army-gear.mjs'),{upgradeAvailability,orkSlots,orkUpgradeLabel}=await import('../../battle/scripts/ork.mjs');
  const teeth=Number(data.resources?.teeth)||0,metal=Number(data.resources?.orkMetal)||0,slots=orkSlots(data.orkMechanics?.waaaghLevel);
  const evo=OA.evolutionsOf(u.templateId).map(e=>{const ok=isGM||(teeth>=e.teeth&&metal>=e.metal);
    return `<label class="gwd-check"><input type="radio" name="evolve" value="${e.id}" ${ok?'':'disabled'}> <b>${esc(e.template.name)}</b> — ${e.teeth} зубов, ${e.metal} металла${(OA.ORK_BASE_GEAR[e.id]||[]).length?` · даёт: ${esc(OA.ORK_BASE_GEAR[e.id].join(', '))}`:''}</label>`;}).join('')||'<p class="gwd-muted">Дальше этот отряд не эволюционирует.</p>';
  const ups=OA.ORK_UPGRADES.map(x=>{const why=upgradeAvailability({...u,faction:'orks'},x.id,slots),cost=OA.orkUpgradeCost(u,x.id),ok=!why&&(isGM||metal>=cost);
    return `<option value="${x.id}" ${ok?'':'disabled'}>${esc(x.name)} — ${cost} металла · ${esc(x.effect)}${why?` (${esc(why)})`:''}</option>`;}).join('');
  const gearOpts=ARMY_GEAR.filter(g=>g.kind!=='upgrade').map(g=>`<option value="${esc(gearLabel(g,'orks'))}">${esc(gearLabel(g,'orks'))} — ${g.price} металла</option>`).join('');
  const have=[...(u.upgrades||[])].map(orkUpgradeLabel).join(', ')||'нет';
  const content=`<div class="gwd-unit-gear"><p><b>${esc(u.name)}</b> · ${esc(u.designName||'')} · зубы ${teeth}, металл ${metal} · слотов ВАААГХ ${slots}</p>
    <p class="gwd-muted">Снаряжение ступени: ${esc((u.baseGear||[]).join(', ')||'нет')}. Купленное: ${esc((u.gear||[]).join(', ')||'нет')}. Улучшения: ${esc(have)}.</p>
    <fieldset><legend>Эволюция</legend>${evo}<p class="gwd-muted">Снаряжение прежней ступени теряется, новое выдаётся бесплатно; купленное остаётся, кроме совпавшего и несовместимого. Улучшения сохраняются.</p></fieldset>
    <fieldset><legend>Улучшение за металл</legend><select name="upgrade"><option value="">— не покупать —</option>${ups}</select></fieldset>
    <fieldset><legend>Снаряжение за металл</legend><select name="gear"><option value="">— не покупать —</option>${gearOpts}</select></fieldset></div>`;
  const r=await foundry.applications.api.DialogV2.input({window:{title:`Прокачка: ${u.name||''}`},position:{width:640},content,ok:{label:'Применить'}});
  if(!r)return;
  if(r.evolve)await request('orkEvolve',{sceneId,jid,armyId,unitId,targetId:r.evolve});
  if(r.upgrade)await request('orkUpgrade',{sceneId,jid,armyId,unitId,upgradeId:r.upgrade});
  if(r.gear)await request('orkGear',{sceneId,jid,armyId,unitId,line:r.gear});
}
/** Действия раздела. Возвращает true, если действие обработано. */
export async function armyAction(app,op,target){
  const jid=app.current?.id,isGM=game.user.isGM,d=target.dataset||{};
  if(op==='forces-page'){app.forcesPage=d.page;return app.render()||true;}
  if(op==='transfer-scene'){app.transferScene=target.value;return app.render()||true;}
  if(op==='ga-create'){await createArmy(jid,d.scene,isGM);return true;}
  if(op==='ga-rename'){
    const r=await foundry.applications.api.DialogV2.input({window:{title:'Армия'},content:`<label>Название <input name="name" maxlength="80" value="${esc(d.name||'')}"></label>`,ok:{label:'Сохранить'}});
    if(r?.name)await request('rename',{sceneId:d.scene,jid,armyId:d.army,name:r.name});return true;}
  if(op==='ga-commander'){await request('rename',{sceneId:d.scene,jid,armyId:d.army,commanderActorId:target.value||''});return true;}
  if(op==='ga-disband'){await request('disband',{sceneId:d.scene,jid,armyId:d.army});return true;}
  if(op==='ga-unit-gear'){await unitGear(jid,d.scene,d.army,d.unit,isGM);return true;}
  if(op==='ga-unit-up'){await orkUnitUp(jid,d.scene,d.army,d.unit,isGM);return true;}
  if(op==='ga-transfer'){
    const box=target.closest('[data-hex-group]'),ids=[...box.querySelectorAll('input[data-unit-check]:checked')].map(x=>x.value);
    const to=box.querySelector('select[data-transfer-to]')?.value;if(!ids.length)throw new Error('Отметьте отряды галочками.');
    let name='';if(to==='new'){const r=await foundry.applications.api.DialogV2.input({window:{title:'Новая армия'},content:'<label>Название <input name="name" maxlength="80" placeholder="Новая армия"></label>',ok:{label:'Создать'}});if(!r)return true;name=String(r.name||'').trim();}
    await request('transfer',{sceneId:app.transferScene||d.scene,jid,hex:Number(box.dataset.hexGroup),unitIds:ids,to,name});return true;}
  if(op==='ga-deploy'){
    const box=target.closest('[data-hex-group]'),armyId=box.querySelector('select[data-deploy-to]')?.value;if(!armyId)throw new Error('Выберите армию.');
    const jobs=[...box.querySelectorAll('input[data-reserve-count]')].map(x=>({designId:x.dataset.design,count:Math.trunc(Number(x.value)||0)})).filter(x=>x.count>0);
    if(!jobs.length)throw new Error('Укажите, сколько отрядов высадить.');
    for(const j of jobs)await request('deploy',{sceneId:app.transferScene||d.scene,jid,armyId,designId:j.designId,count:j.count});return true;}
  if(op==='ga-reserve-deploy'){
    const box=target.closest('[data-reserve-group]'),ids=[...box.querySelectorAll('input[data-unit-check]:checked')].map(x=>x.value),[sceneId,armyId]=String(box.querySelector('select[data-deploy-target]')?.value||'').split('|');
    if(!ids.length)throw new Error('Отметьте отряды галочками.');if(!armyId)throw new Error('Выберите армию.');
    await request('deployUnits',{sceneId,jid,armyId,unitIds:ids});return true;}
  if(op==='can-command'){if(!isGM)return true;const a=game.actors.get(d.id);if(a)await a.setFlag(SCOPE,'canCommand',!a.getFlag(SCOPE,'canCommand'));app.render();return true;}
  return false;
}
