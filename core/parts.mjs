// 0.119.0: части системы, которые ведущий может выключить для мира. Выключенная часть прячет свои кнопки, вкладки и окна;
// данные (армии, карты, герои) остаются в мире и возвращаются при включении.
const MOD='koronus';
export const PARTS=Object.freeze([
  {id:'ground',key:'partGround',label:'Наземный бой и армии',hint:'Отряды и техника, тактический бой на гексах, вкладка «Армия» во фракции, кнопка «Битва» на панели токенов.'},
  {id:'campaign',key:'partCampaign',label:'Глобальная карта и кампания',hint:'Стратегическая карта, регионы, ходы кампании, вкладка «Герои» во фракции. Нужен наземный бой: без него тоже выключается.'},
  {id:'onlyWar',key:'partOnlyWar',label:'Only War (лист персонажа)',hint:'Специальности и полки Only War при создании персонажа, галочка «Only War» на листе, развитие по таблицам Only War. Выключено: специальности Only War не предлагаются, галочки нет. Уже созданные персонажи не теряют данные.'},
]);
const registered=key=>!!globalThis.game?.settings?.settings?.has?.(`${MOD}.${key}`);
const raw=id=>{const p=PARTS.find(x=>x.id===id);if(!p||!registered(p.key))return true;try{return game.settings.get(MOD,p.key)!==false;}catch{return true;}};
/** Включена ли часть. Кампания держится на наземном бое. */
export function partOn(id){
  if(id==='campaign')return raw('campaign')&&raw('ground');
  return raw(id);
}
// 0.128.0: правила мира без перезагрузки (не части системы).
export const OPTIONS=Object.freeze([
  {key:'mixedCreation',label:'Смешанное создание персонажа',hint:'Выключено: у рода занятий Rogue Trader видны только шаги Rogue Trader, у специальности Only War — только шаги Only War (полк). Включено: игрок видит и выбирает шаги обоих путей.',def:false},
  {key:'freeXp',label:'Свободная трата опыта',hint:'Опыт можно тратить на таблицы любых родов деятельности и любых альтернативных рангов (без замены ранга). Открытый ранг по-прежнему зависит от потраченного опыта, требования талантов — как обычно. Выключено — только своя таблица, как по книге.',def:false},
]);
/** Включено ли правило мира (неизвестное или незарегистрированное — значение по умолчанию). */
export function optionOn(key){const o=OPTIONS.find(x=>x.key===key);if(!o||!registered(key))return !!o?.def;try{return !!game.settings.get(MOD,key);}catch{return !!o.def;}}
Hooks.once('init',()=>{
  for(const p of PARTS)game.settings.register(MOD,p.key,{name:`Часть системы: ${p.label}`,hint:p.hint,scope:'world',config:true,type:Boolean,default:true,requiresReload:true});
  for(const o of OPTIONS)game.settings.register(MOD,o.key,{name:o.label,hint:o.hint,scope:'world',config:true,type:Boolean,default:o.def});
});
export async function openParts(){
  if(!game.user.isGM)throw Error('Доступно только ведущему.');
  const row=p=>`<label class="kor-auto-row"><input type="checkbox" name="${p.key}" ${raw(p.id)?'checked':''}><span><b>${p.label}</b><small>${p.hint}</small></span></label>`;
  const opt=o=>`<label class="kor-auto-row"><input type="checkbox" name="${o.key}" ${optionOn(o.key)?'checked':''}><span><b>${o.label}</b><small>${o.hint}</small></span></label>`;
  const content=`<div class="kor-auto">${PARTS.map(row).join('')}<p class="kor-auto-note"><b>Правила</b> (без перезагрузки)</p>${OPTIONS.map(opt).join('')}<p class="kor-auto-note">Для всего мира. После сохранения страница перезагрузится у всех. Данные выключенных частей не удаляются.</p></div>`;
  const result=await foundry.applications.api.DialogV2.input({window:{title:'Части системы'},position:{width:460},content,ok:{label:'Сохранить'}});
  if(!result)return;
  const v=k=>result?.get?.(k)??result?.object?.[k]??result?.[k];
  for(const o of OPTIONS){const next=!!v(o.key);if(next!==optionOn(o.key))await game.settings.set(MOD,o.key,next);}
  let changed=false;
  for(const p of PARTS){const next=!!v(p.key);if(next!==raw(p.id)){await game.settings.set(MOD,p.key,next);changed=true;}}
  if(!changed)return;
  game.socket?.emit('system.koronus',{type:'partsReload'});
  foundry.utils.debounce(()=>window.location.reload(),300)();
}
Hooks.once('ready',()=>{game.socket?.on('system.koronus',p=>{if(p?.type==='partsReload'&&!game.user.isGM)window.location.reload();});});
