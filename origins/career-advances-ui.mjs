// Окно «Улучшения рода деятельности», запрос альтернативного ранга и особого улучшения у ведущего.
import {careerAdvanceView,buyCareerAdvance,buyCareerStat,ALT_RANKS,ALT_RANK_BY_ID,altRanksOf,careerOf,VIA_CAREER} from './career-advances.mjs';
import {talents} from '../core/talents.mjs';
import {CATALOG} from '../character/scripts/skills-catalog.mjs';
import {applyPurchase,rankForXp} from '../core/advance.mjs';
import {canonical} from '../talents/model.mjs';
import {ELITE_PACKAGES,ELITE_BY_ID,elitesOf,buyElite,eliteGrants} from './elite-packages.mjs';
const MOD='koronus';
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const STATS={ws:'Ближний бой',bs:'Дальний бой',s:'Сила',t:'Выносливость',ag:'Ловкость',int:'Интеллект',per:'Восприятие',wp:'Сила воли',fel:'Товарищество'};

const opt=(src,cur,label)=>`<option value="${esc(src)}"${src===cur?' selected':''}>${esc(label)}</option>`;
function picker(v){
  if(!v.free||!v.sources)return '';
  return `<label style="display:flex;gap:6px;align-items:center;font-size:12px"><b>Таблица</b><select data-src style="flex:1">${opt('own',v.src,`Свой род деятельности: ${v.career||'—'}`)}
    <optgroup label="Рода деятельности">${v.sources.careers.map(c=>opt(c.src,v.src,`${c.name} · ${c.source}`)).join('')}</optgroup>
    <optgroup label="Альтернативные ранги">${v.sources.alts.map(a=>opt(a.src,v.src,`${a.name} · ${a.source}, ранг ${a.minRank}`)).join('')}</optgroup></select></label>
    <p style="font-size:11px;margin:2px 0 6px">Свободная трата опыта включена ведущим: можно брать строки любых таблиц. Ранг открывается потраченным опытом, требования талантов проверяются, характеристики — по ценам своего рода деятельности.</p>`;
}
const MATCH_LABEL=['0 склонностей','1 склонность','2 склонности'];
const owRowHtml=x=>rowHtml(x).replace('<tr>',`<tr data-ow-row="${esc(String(x.name).toLowerCase())}">`).replace('</td>',` <small title="${esc((x.apt||[]).join(' + ')||'нет склонностей')}${x.src?' · '+esc(x.src):''}" style="opacity:.75">· ${x.tier?`ур. ${x.tier} · `:''}${MATCH_LABEL[x.aptMatch]||''}${x.own?' · своё правило':''}</small></td>`);
function owHtml(v){
  return `<p style="font-size:11px">${esc(v.career)} · ${esc(v.source)}. Склонности: <b>${v.aptitudes.map(esc).join(', ')}</b>. Таблиц рангов нет — берите любое улучшение; цена зависит от совпадения склонностей (2 — дёшево, 0 — дорого). Таланты Rogue Trader, которых нет в таблицах Only War, берутся кнопкой «Особое улучшение»: цену утверждает ведущий. Свободно ${v.left} ОО.</p>
    <input type="search" data-ow-search placeholder="Поиск умения или таланта…" style="width:100%;margin:2px 0 6px">`+renderStats(v)+
    `<details open><summary><b>Умения</b> (Обученный → +10 → +20)</summary><table style="width:100%">${v.owSkills.map(owRowHtml).join('')}</table></details>`+
    `<details open><summary><b>Таланты</b></summary><table style="width:100%">${v.owTalents.map(owRowHtml).join('')}</table></details>`+renderElites(v);
}
function renderView(v){
  if(v.ow)return picker(v)+owHtml(v);
  if(v.viewName)return picker(v)+`<p style="font-size:11px">${esc(v.viewName)} · ${esc(v.source)}. Ваш ранг ${v.rank}, свободно ${v.left} ОО.${v.src[0]==='f'?' Особые свойства альтернативного ранга так не выдаются — только строки таблицы; чтобы получить их, возьмите ранг кнопкой «Альтернативный ранг…».':''}</p>`+renderRanks(v)+renderStats(v);
  const head=v.known?`<p style="font-size:11px">${esc(v.career)} · ${esc(v.source)}. Ранг ${v.rank}, свободно ${v.left} ОО. Улучшение берётся, только если требования выполнены (✓); иначе — отметьте «Просить разрешение ГМ» и отправьте запрос.</p>`
    :`<p>Для рода деятельности «${esc(v.career||'не выбран')}» таблиц нет — доступны альтернативные ранги и особые улучшения.</p>`;
  return picker(v)+head+renderStats(v)+renderRanks(v)+renderElites(v);
}
function renderElites(v){
  return (v.elites||[]).map(e=>`<details open><summary>Элитный набор «${esc(e.name)}»${e.spec?` (${esc(e.spec)})`:''} · ${esc(e.source)} — таблица открыта всегда</summary>${e.special?`<p style="font-size:11px">${esc(e.special)}</p>`:''}<table style="width:100%">${e.rows.map(rowHtml).join('')}</table></details>`).join('');
}
function renderStats(v){
  const stats=v.stats.length?`<details open><summary><b>Характеристики</b> (цены вашего рода деятельности)</summary><table style="width:100%">${v.stats.map(s=>`<tr><td>${esc(s.label)}</td><td><small>${s.costs.join(' / ')}</small></td><td>${s.next!=null?`${esc(s.nextLabel)}: ${s.next}`:'предел'}</td><td>${s.canBuy?`<button type="button" data-stat="${s.key}">Купить</button>`:''}</td></tr>`).join('')}</table></details>`:'';
  return stats;
}
const rowHtml=x=>`<tr><td>${esc(x.name)}</td><td>${x.cost}</td><td><small>${esc(x.type)}${x.kind==='manual'?' · запись':''}${x.req?` · <span style="color:${x.reqOk?'#6a9':'#c75'}">${esc(x.reqLabel)}</span>`:''}</small></td><td>${x.owned?'✓':x.canBuy?`<button type="button" data-buy="${x.idx}" data-choose="${x.choose?1:''}">Купить</button>`:x.needsGM?`<label style="font-size:10px"><input type="checkbox" data-ask-check="${x.idx}"> просить разрешение ГМ</label><button type="button" data-ask="${x.idx}" data-choose="${x.choose?1:''}" disabled>Запросить</button>`:''}</td></tr>`;
const baseHtml=r=>!r.base?'':r.base.open?`<p style="font-size:11px;margin:6px 0 2px"><b>Обычная таблица ранга ${r.rank} — элитные улучшения с пропущенного ранга</b>: цена вдвое выше табличной, берутся с разрешения ведущего (по книге).</p><table style="width:100%">${r.base.rows.map(rowHtml).join('')}</table>`
  :`<p style="font-size:11px;margin:6px 0 2px;opacity:.75">Обычная таблица ранга ${r.rank} откроется с ранга ${r.base.opensAt}.</p>`;
function renderRanks(v){
  const ranks=v.ranks.map(r=>`<details${r.open?' open':''}><summary>Ранг ${r.rank}${r.alt?` — альтернативный ранг «${esc(r.alt.name)}» (${esc(r.alt.source)})`:''}${r.open?'':' (закрыт)'}</summary>
    ${r.alt?.special?`<p style="font-size:11px">${esc(r.alt.special)}</p>`:''}
    <table style="width:100%">${r.rows.map(rowHtml).join('')}</table>${baseHtml(r)}</details>`).join('');
  return ranks;
}
export async function careerAdvanceDialog(actor){
  let src='own';
  for(;;){
    const v=careerAdvanceView(actor,src);src=v.src||'own';
    const pick=await new Promise(resolve=>{
      const d=new foundry.applications.api.DialogV2({window:{title:`Улучшения рода деятельности — ${actor.name}`,resizable:true},position:{width:620,height:700},
        content:`<div class="kor-scroll-body" style="max-height:calc(100vh - 230px);min-height:200px;overflow-y:auto;padding-right:8px">${renderView(v)}</div><p><button type="button" data-alt>Альтернативный ранг…</button> <button type="button" data-elite>Элитный набор…</button> <button type="button" data-special>Особое улучшение…</button></p>`,
        buttons:[{action:'close',label:'Закрыть',default:true}],submit:()=>resolve(null)});
      d.addEventListener('render',()=>{const el=d.element;
        el.querySelectorAll('[data-buy]').forEach(b=>b.addEventListener('click',()=>{resolve({buy:b.dataset.buy,choose:!!b.dataset.choose});d.close();}));
        el.querySelectorAll('[data-ask-check]').forEach(cb=>cb.addEventListener('change',()=>{const b=el.querySelector(`[data-ask="${CSS.escape(cb.dataset.askCheck)}"]`);if(b)b.disabled=!cb.checked;}));
        el.querySelectorAll('[data-ask]').forEach(b=>b.addEventListener('click',()=>{resolve({ask:b.dataset.ask,choose:!!b.dataset.choose});d.close();}));
        el.querySelector('[data-src]')?.addEventListener('change',e=>{resolve({src:e.target.value});d.close();});
        el.querySelector('[data-ow-search]')?.addEventListener('input',e=>{const q=e.target.value.trim().toLowerCase();el.querySelectorAll('[data-ow-row]').forEach(tr=>{tr.hidden=!!q&&!tr.dataset.owRow.includes(q);});});
        el.querySelectorAll('[data-stat]').forEach(b=>b.addEventListener('click',()=>{resolve({stat:b.dataset.stat});d.close();}));
        el.querySelector('[data-alt]')?.addEventListener('click',()=>{resolve({alt:true});d.close();});
        el.querySelector('[data-elite]')?.addEventListener('click',()=>{resolve({elite:true});d.close();});
        el.querySelector('[data-special]')?.addEventListener('click',()=>{resolve({special:true});d.close();});},{once:true});
      d.addEventListener('close',()=>resolve(null),{once:true});d.render(true);
    });
    if(!pick)return;
    if(pick.src){src=pick.src;continue;}
    try{
      if(pick.alt){await requestAltRank(actor);continue;}
      if(pick.elite){await requestElite(actor);continue;}
      if(pick.special){await requestSpecialAdvance(actor);continue;}
      if(pick.stat){await buyCareerStat(actor,pick.stat);ui.notifications.info(`${STATS[pick.stat]} повышена.`);continue;}
      let specialization;
      if(pick.choose){specialization=await foundry.applications.api.DialogV2.prompt({window:{title:'Специализация'},content:'<label>Специализация таланта <input name="s" autofocus></label>',ok:{callback:(e,b)=>b.form.elements.s.value.trim()}}).catch(()=>null);if(!specialization)continue;}
      if(pick.ask){const row=[...v.ranks.flatMap(r=>[...r.rows,...(r.base?.rows||[])]),...(v.elites||[]).flatMap(e=>e.rows),...(v.owSkills||[]),...(v.owTalents||[])].find(x=>x.idx===pick.ask);await requestTalentApproval(actor,{idx:pick.ask,specialization,cost:row?.cost,rank:Number(pick.ask.split(':')[1])+1,label:row?.name||'улучшение',req:row?.req||'',check:row?.reqLabel||'',elite:pick.ask.startsWith('b:')});ui.notifications.info('Запрос отправлен ведущему.');continue;}
      const p=await buyCareerAdvance(actor,pick.buy,{specialization});ui.notifications.info(`Куплено: ${p.form.label} (${p.form.cost} ОО).`);
    }catch(e){ui.notifications.warn(e.message||String(e));}
  }
}

// ---------- элитные наборы (0.130.0) ----------
const gmWhisper=()=>[...new Set([...game.users.filter(u=>u.isGM).map(u=>u.id),game.user.id])];
/** Окно выбора элитного набора: описание, цена, требования; покупка сразу, ведущему — сообщение. */
export async function requestElite(actor){
  const have=new Set(elitesOf(actor).map(x=>x.id)),list=ELITE_PACKAGES.filter(p=>!have.has(p.id));
  if(!list.length)throw Error('Все элитные наборы уже взяты.');
  const left=(Number(actor.system?.experience?.total)||0)-(Number(actor.system?.experience?.used)||0);
  const r=await foundry.applications.api.DialogV2.prompt({window:{title:'Элитный набор улучшений'},position:{width:560},
    content:`<p style="font-size:11px">Элитные наборы — «Сквозь шторм», гл. II. Берутся по согласованию с ведущим: он получит сообщение в чате. Набор можно удалить на листе (×) — опыт вернётся. Свободно: ${left} ОО.</p>
      <label>Набор <select name="id">${list.map(p=>`<option value="${p.id}">${esc(p.name)} — ${p.cost} ОО</option>`).join('')}</select></label>
      <div data-elite-info style="font-size:11px;margin:6px 0"></div>
      <label data-elite-spec>Выбор <select name="spec"></select></label>
      <label data-elite-scar>2к10 идут в <select name="scar"><option value="corruption">порчу</option><option value="insanity">безумие</option></select> (решает ведущий)</label>
      <label>Пояснение (для чата) <input name="why" maxlength="200"></label>`,
    render:(event,dialog)=>{const el=dialog.element,sel=el.querySelector('[name=id]'),info=el.querySelector('[data-elite-info]'),spec=el.querySelector('[data-elite-spec]'),scar=el.querySelector('[data-elite-scar]');
      const show=()=>{const p=ELITE_BY_ID[sel.value];info.innerHTML=`<b>Требования:</b> ${esc(p.requires)}<br><b>Эффект:</b> ${esc(p.effect)}${p.rows.length?`<br><b>Таблица:</b> ${p.rows.length} строк`:''}`;
        spec.hidden=!p.choose;if(p.choose){spec.firstChild.textContent=p.choose.label+' ';spec.querySelector('select').innerHTML=p.choose.options.map(o=>`<option>${esc(o)}</option>`).join('');}
        scar.hidden=!p.scar;};
      sel.addEventListener('change',show);show();},
    ok:{label:'Взять набор',callback:(e,b)=>({id:b.form.elements.id.value,spec:b.form.elements.spec.value,scar:b.form.elements.scar.value,why:b.form.elements.why.value.trim()})}}).catch(()=>null);
  if(!r)return null;
  const p=ELITE_BY_ID[r.id];if(p.cost>left)throw Error(`Не хватает опыта: нужно ${p.cost} ОО, свободно ${left}.`);
  let scarRoll=null;
  if(p.scar){const roll=await new Roll(p.scar).evaluate();scarRoll=roll.total;await roll.toMessage({speaker:ChatMessage.getSpeaker({actor}),flavor:`Элитный набор «${p.name}»: ${r.scar==='insanity'?'безумие':'порча'}`});}
  const res=await buyElite(actor,r.id,{spec:p.choose?r.spec:'',scarTo:r.scar,scarRoll});
  let partner='';
  if(p.partner){const a=await createCortexPartner(actor);if(a)partner=` Создан лист второго разума «${esc(a.name)}».`;}
  await ChatMessage.create({speaker:ChatMessage.getSpeaker({actor}),whisper:gmWhisper(),content:`<p><b>${esc(actor.name)}</b> берёт элитный набор <b>«${esc(p.name)}»</b> (${esc(p.source)}, ${p.cost} ОО).${r.why?` «${esc(r.why)}»`:''}</p><p style="font-size:11px">Требования по книге: ${esc(p.requires)}<br>${esc(res)}${partner}</p>`});
  ui.notifications.info(`Элитный набор «${p.name}» взят.`);
}
/** «Церебральный дуализм»: отдельный лист второго разума. Инт 40+2к10, СВ 30+2к10 (уже с 2 и 1 улучшением), тело — нет. */
export async function createCortexPartner(actor){
  const ri=await new Roll('2d10').evaluate(),rw=await new Roll('2d10').evaluate(),int=40+ri.total,wp=30+rw.total;
  const sys=foundry.utils.deepClone(actor._source?.system||actor.system);
  for(const k of Object.keys(sys.characteristics||{}))sys.characteristics[k]={...sys.characteristics[k],base:0,advance:0,modifier:0};
  if(sys.characteristics?.intelligence)sys.characteristics.intelligence={...sys.characteristics.intelligence,base:int-10,advance:10};
  if(sys.characteristics?.willpower)sys.characteristics.willpower={...sys.characteristics.willpower,base:wp-5,advance:5};
  for(const k of Object.keys(sys.skills||{}))sys.skills[k]={...sys.skills[k],advance:0,...(sys.skills[k].specialities?{specialities:Object.fromEntries(Object.entries(sys.skills[k].specialities).map(([sk,sv])=>[sk,{...sv,advance:0}]))}:{})};
  sys.experience={total:0,used:0};
  const a=await Actor.create({name:`Второй разум: ${actor.name}`,type:actor.type,system:sys,ownership:foundry.utils.deepClone(actor.ownership||{}),
    flags:{[MOD]:{cortexHost:actor.uuid,originSelections:foundry.utils.deepClone(actor.getFlag(MOD,'originSelections')||{})}}});
  await actor.setFlag(MOD,'cortexPartner',a?.uuid||'');
  await ChatMessage.create({speaker:ChatMessage.getSpeaker({actor}),whisper:gmWhisper(),content:`<p>Второй разум <b>${esc(a?.name)}</b>: Интеллект 40+${ri.total} = ${int}, Сила воли 30+${rw.total} = ${wp}. По книге он сразу выбирает умений на Интеллекте, равное бонусу Интеллекта (${Math.floor(int/10)}), из таблиц уже открытых рангов носителя, и получает половину опыта носителя (выдаёт ведущий). Тела нет: физические характеристики 0.</p>`});
  return a;
}
export async function removeElite(actor,id){
  const p=ELITE_BY_ID[id];if(!p||!elitesOf(actor).some(x=>x.id===id))return;
  const {rows,talents:tal}=eliteGrants(actor,id),what=[...rows.map(r=>`${r.label} (${Number(r.cost)||0} ОО)`),...tal.map(t=>t.name)];
  const ok=await foundry.applications.api.DialogV2.confirm({window:{title:'Удалить элитный набор'},content:`<p>Удалить «${esc(p.name)}»?</p>${what.length?`<p>Будет убрано, опыт вернётся: ${what.map(esc).join(', ')}.</p>`:''}${p.scar?'<p>Полученные порча или безумие не снимаются — это решает ведущий.</p>':''}${p.partner?'<p>Лист второго разума не удаляется — удалите его вручную, если нужно.</p>':''}`});
  if(!ok)return;
  const {revertDelta}=await import('../core/advance.mjs'),notes=[];
  for(const row of rows.slice().reverse()){
    const {delta,note}=revertDelta(actor,row);if(note)notes.push(note);
    const hist=(actor.getFlag(MOD,'xpHistory')||[]).filter(h=>h.id!==row.id),used=Number(actor._source?.system?.experience?.used??actor.system.experience?.used)||0;
    await actor.update({...delta,'system.experience.used':Math.max(0,used-(Number(row.cost)||0)),[`flags.${MOD}.xpHistory`]:hist});
  }
  const del={};for(const t of tal)if(actor.getFlag(MOD,'talents')?.[t.id])del[`flags.${MOD}.talents.-=${t.id}`]=null;
  del[`flags.${MOD}.elitePackages`]=elitesOf(actor).filter(x=>x.id!==id);
  await actor.update(del);
  await ChatMessage.create({speaker:ChatMessage.getSpeaker({actor}),whisper:gmWhisper(),content:`<p>${esc(actor.name)} удаляет элитный набор «${esc(p.name)}».${what.length?` Убрано: ${what.map(esc).join(', ')}.`:''}</p>`});
  if(notes.length)ui.notifications.warn(notes.join(' '));
}

/** Отменить альтернативный ранг (передумали или ошиблись). Купленные улучшения остаются в журнале опыта. */
/** Записи опыта и таланты, полученные через альтернативный ранг x ({id,rank}). Старые покупки без метки узнаются по названию строки таблицы ранга. */
export function altRankGrants(actor,x){
  const a=ALT_RANK_BY_ID[x.id],names=new Set((a?.rows||[]).map(r=>String(r.name??r[0]??'')));
  const history=actor.getFlag?.(MOD,'xpHistory')||[];
  const rows=history.filter(h=>h.altRank===x.id||(!h.altRank&&h.via===VIA_CAREER&&Number(h.rank)===Number(x.rank)&&names.has(h.label)));
  const tal=Object.values(actor.getFlag?.(MOD,'talents')||{}).filter(t=>t?.altRank===x.id||t?.source===`Альтернативный ранг «${a?.name}»`);
  return {rows,talents:tal};
}
export async function removeAltRank(actor,rank){
  const list=altRanksOf(actor),x=list.find(r=>Number(r.rank)===Number(rank));if(!x)return;
  const a=ALT_RANK_BY_ID[x.id],{rows,talents:tal}=altRankGrants(actor,x),refund=rows.reduce((s,r)=>s+(Number(r.cost)||0),0);
  const what=[...rows.map(r=>`${r.label} (${Number(r.cost)||0} ОО)`),...tal.map(t=>t.name)];
  const ok=await foundry.applications.api.DialogV2.confirm({window:{title:'Удалить альтернативный ранг'},content:`<p>Удалить «${esc(a.name)}» с ранга ${x.rank}? Ранг снова получит обычную таблицу рода деятельности.</p>${what.length?`<p>Будет убрано: ${what.map(esc).join(', ')}.</p><p>Вернётся опыта: <b>${refund}</b> ОО.</p>`:'<p>Через этот ранг ничего не куплено.</p>'}`}).catch(()=>false);
  if(!ok)return;
  const {revertDelta}=await import('../core/advance.mjs'),notes=[];
  // Откат по одной записи, с конца: ступени умений и характеристик снимаются по порядку.
  for(const row of rows.slice().reverse()){
    const {delta,note}=revertDelta(actor,row);if(note)notes.push(note);
    const hist=(actor.getFlag(MOD,'xpHistory')||[]).filter(h=>h.id!==row.id),used=Number(actor._source?.system?.experience?.used??actor.system.experience?.used)||0;
    await actor.update({...delta,'system.experience.used':Math.max(0,used-(Number(row.cost)||0)),[`flags.${MOD}.xpHistory`]:hist});
  }
  const delTal={};for(const t of tal)if(actor.getFlag(MOD,'talents')?.[t.id])delTal[`flags.${MOD}.talents.-=${t.id}`]=null;
  if(Object.keys(delTal).length)await actor.update(delTal);
  await actor.setFlag(MOD,'altRanks',altRanksOf(actor).filter(r=>!(r.id===x.id&&Number(r.rank)===Number(x.rank))));
  await ChatMessage.create({speaker:ChatMessage.getSpeaker({actor}),whisper:[...new Set([...game.users.filter(u=>u.isGM).map(u=>u.id),game.user.id])],content:`<p>${esc(actor.name)} удаляет альтернативный ранг «${esc(a.name)}» (ранг ${x.rank}).${what.length?` Убрано: ${what.map(esc).join(', ')}. Возвращено ${refund} ОО.`:''}</p>`});
  if(notes.length)ui.notifications.warn(notes.join(' '));
}
/** Взять альтернативный ранг сразу (без одобрения ведущего); выданные рангом таланты помечаются altRank. */
export async function applyAltRank(actor,id,rank){
  const a=ALT_RANK_BY_ID[id],list=altRanksOf(actor).filter(x=>Number(x.rank)!==Number(rank));
  await actor.setFlag(MOD,'altRanks',[...list,{id,rank:Number(rank),chosenBy:game.user.name}]);
  const granted=grantedBySpecial(a.special),delta={};
  for(const name of granted){const b=name.replace(/\s*\(.*$/,''),def=talents.find(t=>canonical(t.name)===canonical(b)),spec=/\(([^()]+)\)/.exec(name)?.[1]||'';
    const tid='alt-'+foundry.utils.randomID();delta[`flags.${MOD}.talents.${tid}`]={...def,id:tid,name:def.name+(spec?` (${spec})`:''),specialization:spec,rank:1,source:`Альтернативный ранг «${a.name}»`,altRank:id};}
  if(granted.length)await actor.update(delta);
  return granted.length?`Получено: ${granted.join(', ')}.`:'';
}
// ---------- запросы ведущему ----------
async function postRequest(actor,request,html){
  const gms=game.users.filter(u=>u.isGM).map(u=>u.id);
  return ChatMessage.create({speaker:ChatMessage.getSpeaker({actor}),whisper:[...new Set([...gms,game.user.id])],
    content:`<div class="koronus-advance-request">${html}<p class="kor-gm-only"><button type="button" data-adv-approve>Одобрить</button> <button type="button" data-adv-reject>Отклонить</button></p></div>`,
    flags:{[MOD]:{advanceRequest:{...request,actorUuid:actor.uuid,actorName:actor.name,userId:game.user.id,status:'pending'}}}});
}
/** Запрос ведущему: улучшение/талант без выполненных требований. */
export async function requestTalentApproval(actor,{talent,specialization='',cost,rank,label,req,check,idx='',elite=false}){
  return postRequest(actor,{kind:'reqTalent',talent,specialization,cost,rank,label,idx,elite},elite?`<p><b>${esc(actor.name)}</b> просит разрешения взять «${esc(label)}» как элитное улучшение с пропущенного ранга за ${Number(cost)||0} ОО (вдвое дороже таблицы, по книге).</p>`+`<p><small>Требования: ${esc(req)}<br>${esc(check)}</small></p>`:`<p><b>${esc(actor.name)}</b> просит разрешения взять «${esc(label)}» (${Number(cost)||0} ОО) без выполненных требований.</p><p><small>Требования: ${esc(req)}<br>${esc(check)}</small></p>`);
}
export async function requestAltRank(actor){
  const career=careerOf(actor),have=altRanksOf(actor);
  const options=ALT_RANKS.map(a=>{const fits=!a.career||/любой/i.test(a.career)||canonical(a.career).includes(canonical(career).slice(0,6));
    return `<option value="${a.id}">${fits?'':'· '}${esc(a.name)} — ${esc(a.source)}, ранг ${a.minRank}${a.only?' (только)':'+'}</option>`;}).join('');
  const r=await foundry.applications.api.DialogV2.prompt({window:{title:'Альтернативный ранг'},position:{width:560},
    content:`<p style="font-size:11px">Альтернативный ранг заменяет один ранг рода деятельности и его таблицу улучшений. Применяется сразу; удалить можно кнопкой «×» (всё полученное убирается, опыт возвращается). Пометка «·» — по книге ранг рассчитан на другой род деятельности.</p>
      <label>Ранг <select name="id">${options}</select></label><div data-alt-info style="font-size:11px;margin:6px 0"></div>
      <label>Заменяет ранг <input name="rank" type="number" min="1" max="8" value="${Math.max(1,rankForXp(Number(actor.system.experience?.used)||0))}"></label>
      <label>Пояснение (для чата) <input name="why" maxlength="200"></label>${have.length?`<p>Уже взяты: ${have.map(x=>`${esc(ALT_RANK_BY_ID[x.id].name)} (ранг ${x.rank})`).join(', ')}</p>`:''}`,
    render:(event,dialog)=>{const el=dialog.element,info=el.querySelector('[data-alt-info]'),sel=el.querySelector('[name=id]'),rk=el.querySelector('[name=rank]');
      const show=()=>{const a=ALT_RANK_BY_ID[sel.value];info.innerHTML=`<b>Род деятельности:</b> ${esc(a.career||'—')}<br><b>Заменяет:</b> ${esc(a.replaces)}<br>${a.other?`<b>Прочие требования:</b> ${esc(a.other)}<br>`:''}${a.special?`<b>Особое:</b> ${esc(a.special)}`:''}`;
        if(Number(rk.value)<a.minRank)rk.value=a.minRank;rk.min=a.minRank;if(a.only){rk.value=a.minRank;rk.max=a.minRank;}else rk.max=8;};
      sel.addEventListener('change',show);show();},
    ok:{label:'Взять ранг',callback:(e,b)=>({id:b.form.elements.id.value,rank:Number(b.form.elements.rank.value),why:b.form.elements.why.value.trim()})}}).catch(()=>null);
  if(!r)return null;
  const a=ALT_RANK_BY_ID[r.id];if(r.rank<a.minRank||(a.only&&r.rank!==a.minRank))throw Error(`«${a.name}» заменяет ${a.replaces}.`);
  if(have.some(x=>Number(x.rank)===r.rank))throw Error(`Ранг ${r.rank} уже заменён альтернативным.`);
  const res=await applyAltRank(actor,r.id,r.rank);
  await ChatMessage.create({speaker:ChatMessage.getSpeaker({actor}),whisper:[...new Set([...game.users.filter(u=>u.isGM).map(u=>u.id),game.user.id])],content:`<p><b>${esc(actor.name)}</b> берёт альтернативный ранг <b>«${esc(a.name)}»</b> (${esc(a.source)}) вместо ранга ${r.rank}.${r.why?` «${esc(r.why)}»`:''}</p>${res?`<p>${esc(res)}</p>`:''}`});
  ui.notifications.info(`Альтернативный ранг «${a.name}» взят.`);
  return;
  await postRequest(actor,{kind:'alt',id:r.id,rank:r.rank,why:r.why},`<p><b>${esc(actor.name)}</b> просит альтернативный ранг <b>«${esc(a.name)}»</b> (${esc(a.source)}) вместо ранга ${r.rank}.</p><p style="font-size:11px">Род деятельности по книге: ${esc(a.career||'—')}. Заменяет: ${esc(a.replaces)}.${a.other?` Прочие требования: ${esc(a.other)}.`:''}</p>${r.why?`<p>«${esc(r.why)}»</p>`:''}`);
  ui.notifications.info('Запрос отправлен ведущему.');
}
export async function requestSpecialAdvance(actor){
  const talentOpts=talents.map(t=>`<option value="${esc(t.name)}">`).join(''),skillOpts=CATALOG.filter(s=>s.group!=='other').map(s=>`<option value="${s.key}">${esc(s.name)}</option>`).join('');
  const r=await foundry.applications.api.DialogV2.prompt({window:{title:'Особое улучшение'},position:{width:520},
    content:`<p style="font-size:11px">Улучшение вне таблиц рода деятельности. Цену предлагаете вы, ведущий утверждает или меняет её. По книге улучшение с пропущенного ранга стоит вдвое дороже.</p>
      <label>Вид <select name="type"><option value="talent">Талант или особенность из справочника</option><option value="skill">Умение (следующая ступень)</option><option value="stat">Характеристика (+5)</option><option value="manual">Другое (запись)</option></select></label>
      <label>Талант <input name="talent" list="kor-special-talents"><datalist id="kor-special-talents">${talentOpts}</datalist></label>
      <label>Специализация <input name="specialization"></label>
      <label>Умение <select name="skill">${skillOpts}</select></label>
      <label>Характеристика <select name="stat">${Object.entries(STATS).map(([k,v])=>`<option value="${k}">${v}</option>`).join('')}</select></label>
      <label>Название записи <input name="label" maxlength="140"></label>
      <label>Предлагаемая цена, ОО <input name="cost" type="number" min="0" value="200"></label>
      <label>Причина <input name="why" maxlength="200" placeholder="наставник, награда за авантюру…"></label>`,
    ok:{label:'Отправить ведущему',callback:(e,b)=>Object.fromEntries(['type','talent','specialization','skill','stat','label','cost','why'].map(k=>[k,b.form.elements[k]?.value?.trim?.()??'']))}}).catch(()=>null);
  if(!r)return null;
  const what=r.type==='talent'?`${r.talent}${r.specialization?` (${r.specialization})`:''}`:r.type==='skill'?CATALOG.find(s=>s.key===r.skill)?.name:r.type==='stat'?`${STATS[r.stat]} +5`:r.label;
  if(!what)throw Error('Укажите, что именно покупается.');
  if(r.type==='talent'&&!talents.some(t=>canonical(t.name)===canonical(r.talent)))throw Error('Выберите талант из справочника (подсказка в поле).');
  await postRequest(actor,{kind:'special',type:r.type,talent:r.talent,specialization:r.specialization,skill:r.skill,stat:r.stat,label:r.label||what,cost:Number(r.cost)||0,why:r.why,what},
    `<p><b>${esc(actor.name)}</b> просит особое улучшение: <b>${esc(what)}</b> за ${Number(r.cost)||0} ОО.</p>${r.why?`<p>«${esc(r.why)}»</p>`:''}`);
  ui.notifications.info('Запрос отправлен ведущему.');
}
/** Таланты, которые ранг даёт сразу (поле «Особое»): «Враг (Механикус)» и т. п. */
export function grantedBySpecial(text){
  if(!text||!/получа/i.test(text))return [];
  return [...String(text).matchAll(/«([^»]+)»/g)].map(m=>m[1]).filter(n=>{const b=n.replace(/\s*\(.*$/,'');return talents.some(t=>canonical(t.name)===canonical(b));});
}
export async function approveAdvanceRequest(message,req){
  const actor=await fromUuid(req.actorUuid);if(!actor)throw Error('Персонаж не найден.');
  let result='';
  if(req.kind==='reqTalent'){
    if(req.idx){const {buyCareerAdvance}=await import('./career-advances.mjs');await buyCareerAdvance(actor,req.idx,{specialization:req.specialization,force:true});}
    else await applyPurchase(actor,{type:'talent',talent:req.talent,specialization:req.specialization,cost:Number(req.cost)||0,rank:Number(req.rank)||1,label:req.label,approvedByGM:true});
    result=req.elite?`Одобрено ведущим: «${req.label}» (${Number(req.cost)||0} ОО) — элитное улучшение с пропущенного ранга.`:`Одобрено ведущим: «${req.label}» (${Number(req.cost)||0} ОО) без выполненных требований.`;
    await message.update({content:message.content.replace(/<p class="kor-gm-only">[\s\S]*?<\/p>/,`<p><b>${esc(result)}</b></p>`),[`flags.${MOD}.advanceRequest.status`]:'approved'});return;
  }
  if(req.kind==='alt'){
    const a=ALT_RANK_BY_ID[req.id];
    result=`Одобрено: ранг ${req.rank} — «${a.name}». ${await applyAltRank(actor,req.id,req.rank)}`;
  }else{
    const cost=await foundry.applications.api.DialogV2.prompt({window:{title:'Цена особого улучшения'},content:`<p>${esc(req.what)}</p><label>Цена, ОО <input name="c" type="number" min="0" value="${Number(req.cost)||0}"></label>`,
      ok:{callback:(e,b)=>Number(b.form.elements.c.value)}}).catch(()=>null);
    if(cost==null)return;
    const form={type:req.type,cost,rank:rankForXp(Number(actor.system.experience?.used)||0),label:req.type==='manual'?req.label:'',via:'Особое улучшение (одобрено ведущим)'};
    if(req.type==='talent')Object.assign(form,{talent:req.talent,specialization:req.specialization});
    if(req.type==='skill')form.skill=req.skill;if(req.type==='stat')form.stat=req.stat;
    await applyPurchase(actor,form);
    result=`Одобрено: ${req.what} за ${cost} ОО.`;
  }
  await message.update({content:message.content.replace(/<p class="kor-gm-only">[\s\S]*?<\/p>/,`<p><b>${esc(result)}</b></p>`),[`flags.${MOD}.advanceRequest.status`]:'approved'});
}
Hooks.once('ready',()=>{
  Hooks.on('renderChatMessageHTML',(message,html)=>{
    const req=message.getFlag?.(MOD,'advanceRequest'),root=html?.[0]||html;if(!req||!root?.querySelectorAll)return;
    const bar=root.querySelector('.kor-gm-only');if(!bar)return;
    if(!game.user.isGM||req.status!=='pending'){bar.style.display=req.status==='pending'?'':'none';bar.querySelectorAll('button').forEach(b=>b.disabled=true);if(req.status==='pending'&&!game.user.isGM)bar.innerHTML='<i>Ожидает решения ведущего.</i>';return;}
    bar.querySelector('[data-adv-approve]')?.addEventListener('click',async e=>{e.currentTarget.disabled=true;try{await approveAdvanceRequest(message,req);}catch(err){ui.notifications.warn(err.message);e.currentTarget.disabled=false;}});
    bar.querySelector('[data-adv-reject]')?.addEventListener('click',async()=>{await message.update({content:message.content.replace(/<p class="kor-gm-only">[\s\S]*?<\/p>/,'<p><b>Отклонено ведущим.</b></p>'),[`flags.${MOD}.advanceRequest.status`]:'rejected'});});
  });
});
export {VIA_CAREER};
