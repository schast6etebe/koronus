// Среда сцены и областей (Regions Foundry): ведущий отмечает вакуум, гравитацию, жару, газ, дым и т. п.
// Снаряжение, импланты и броня читают это сами, когда токен стоит в области (features/model.mjs → environment()).
// Темнота по умолчанию берётся из освещения Foundry; здесь её можно только принудительно задать.
const esc=s=>foundry.utils.escapeHTML(String(s??''));
export const ENV_FLAGS={
  vacuum:'Вакуум',gas:'Токсичный газ',smoke:'Дым',temperature:'Опасная жара или холод',radiation:'Радиация',water:'Под водой',
  metal:'Металлическая опора (магнитные ботинки)',radioClear:'Чистый радиоканал (вокс)',cover:'Укрытие',darkness:'Темнота (вручную — поверх освещения Foundry)',
};
export const GRAVITY={'':'Как на сцене / обычная',normal:'Обычная',low:'Низкая',zero:'Невесомость'};
const HAZARDS=['gas','temperature','radiation','water','vacuum'];
const tri=(name,label,v)=>`<label class="kor-env-row"><span>${esc(label)}</span><select name="${name}"><option value="" ${v===undefined?'selected':''}>—</option><option value="true" ${v===true?'selected':''}>да</option><option value="false" ${v===false?'selected':''}>нет</option></select></label>`;
const read=(r,k)=>r?.get?.(k)??r?.object?.[k]??r?.[k];
/** Редактор среды для сцены или области. */
export async function editEnvironmentOf(doc,title){
  if(!game.user.isGM)return ui.notifications.warn('Среду задаёт ведущий.');
  const cur=doc.getFlag('koronus','environment')||{};
  const r=await foundry.applications.api.DialogV2.input({window:{title:`Среда · ${title}`},position:{width:480},content:`<div class="kor-env">
    <p class="notes">«—» — не задано: берётся со сцены (для области) или считается обычным. Темнота без отметки определяется освещением Foundry и зрением токена.</p>
    ${Object.entries(ENV_FLAGS).map(([k,l])=>tri(k,l,cur[k])).join('')}
    <label class="kor-env-row"><span>Гравитация</span><select name="gravity">${Object.entries(GRAVITY).map(([k,l])=>`<option value="${k}" ${String(cur.gravity||'')===k?'selected':''}>${esc(l)}</option>`).join('')}</select></label>
    <details><summary>Урон от опасной среды (проверка Выносливости)</summary>${HAZARDS.map(h=>{const z=cur.hazards?.[h]||{};return `<fieldset><legend>${esc(ENV_FLAGS[h])}</legend>
      <label><input type="checkbox" name="hz:${h}" ${cur.hazards?.[h]?'checked':''}> проверять при входе и по времени</label>
      <label>Каждые, сек <input type="number" name="int:${h}" min="1" value="${z.interval||60}"></label><label>Поправка теста <input type="number" name="mod:${h}" value="${z.modifier||0}"></label>
      <label>Урон при провале <input name="dmg:${h}" value="${esc(z.damage||'1d5')}"></label><label><input type="checkbox" name="ign:${h}" ${z.ignoreToughness?'checked':''}> без учёта БВ</label></fieldset>`;}).join('')}</details></div>`,ok:{label:'Сохранить'}});
  if(!r)return;
  const patch={};
  for(const k of Object.keys(ENV_FLAGS)){const v=read(r,k);patch[`flags.koronus.environment.${v===''||v==null?'-='+k:k}`]=v===''||v==null?null:v==='true';}
  const g=read(r,'gravity');patch[`flags.koronus.environment.${g?'gravity':'-=gravity'}`]=g||null;
  const hazards={};for(const h of HAZARDS)if(read(r,'hz:'+h)===true||read(r,'hz:'+h)==='on'||read(r,'hz:'+h)==='true')
    hazards[h]={interval:Math.max(1,Number(read(r,'int:'+h))||60),modifier:Math.max(-60,Math.min(60,Number(read(r,'mod:'+h))||0)),damage:String(read(r,'dmg:'+h)||'0'),ignoreToughness:[true,'on','true'].includes(read(r,'ign:'+h))};
  patch['flags.koronus.environment.hazards']=hazards;
  for(const h of Object.keys(cur.hazards||{}))if(!hazards[h])patch['flags.koronus.environment.hazards.-='+h]=null;
  await doc.update(patch);ui.notifications.info(`Среда сохранена: ${title}.`);
}
/** Кнопка «Среда» в режиме «Коронус»: выбрать сцену целиком или одну из её областей. */
export async function openEnvironment(){
  const scene=canvas?.scene;if(!scene)return ui.notifications.warn('Откройте сцену.');
  const regions=Array.from(scene.regions||[]);
  const r=await foundry.applications.api.DialogV2.input({window:{title:'Среда'},content:`<label>Где<select name="target"><option value="">Вся сцена «${esc(scene.name)}»</option>${regions.map(x=>`<option value="${x.id}">Область: ${esc(x.name)}</option>`).join('')}</select></label>
    <p class="notes">Область рисуется обычным инструментом «Области» Foundry. Её среда добавляется к среде сцены для токенов внутри.</p>`,ok:{label:'Открыть'}});
  if(!r)return;const id=read(r,'target');
  const doc=id?scene.regions.get(id):scene;return editEnvironmentOf(doc,id?`область «${doc.name}»`:`сцена «${scene.name}»`);
}
/** Кнопка в окне настройки области. */
Hooks.on('renderRegionConfig',(app,html)=>{
  if(!game.user.isGM)return;const el=html?.querySelector?html:html?.[0];const doc=app.document;if(!el||!doc||el.querySelector('.kor-env-open'))return;
  const b=document.createElement('button');b.type='button';b.className='kor-env-open';b.innerHTML='<i class="fa-solid fa-wind"></i> Среда Коронуса';
  b.addEventListener('click',()=>editEnvironmentOf(doc,`область «${doc.name}»`));
  (el.querySelector('.form-footer')||el.querySelector('footer')||el).prepend(b);
});
