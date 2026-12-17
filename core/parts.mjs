// 0.119.0: части системы, которые ведущий может выключить для мира. Выключенная часть прячет свои кнопки, вкладки и окна;
// данные (армии, карты, герои) остаются в мире и возвращаются при включении.
const MOD='koronus';
export const PARTS=Object.freeze([
  {id:'ground',key:'partGround',label:'Наземный бой и армии',hint:'Отряды и техника, тактический бой на гексах, вкладка «Армия» во фракции, кнопка «Битва» на панели токенов.'},
  {id:'campaign',key:'partCampaign',label:'Глобальная карта и кампания',hint:'Стратегическая карта, регионы, ходы кампании, вкладка «Герои» во фракции. Нужен наземный бой: без него тоже выключается.'},
]);
const registered=key=>!!globalThis.game?.settings?.settings?.has?.(`${MOD}.${key}`);
const raw=id=>{const p=PARTS.find(x=>x.id===id);if(!p||!registered(p.key))return true;try{return game.settings.get(MOD,p.key)!==false;}catch{return true;}};
/** Включена ли часть. Кампания держится на наземном бое. */
export function partOn(id){
  if(id==='campaign')return raw('campaign')&&raw('ground');
  return raw(id);
}
Hooks.once('init',()=>{
  for(const p of PARTS)game.settings.register(MOD,p.key,{name:`Часть системы: ${p.label}`,hint:p.hint,scope:'world',config:true,type:Boolean,default:true,requiresReload:true});
});
export async function openParts(){
  if(!game.user.isGM)throw Error('Доступно только ведущему.');
  const row=p=>`<label class="kor-auto-row"><input type="checkbox" name="${p.key}" ${raw(p.id)?'checked':''}><span><b>${p.label}</b><small>${p.hint}</small></span></label>`;
  const content=`<div class="kor-auto">${PARTS.map(row).join('')}<p class="kor-auto-note">Для всего мира. После сохранения страница перезагрузится у всех. Данные выключенных частей не удаляются.</p></div>`;
  const result=await foundry.applications.api.DialogV2.input({window:{title:'Части системы'},position:{width:460},content,ok:{label:'Сохранить'}});
  if(!result)return;
  const v=k=>result?.get?.(k)??result?.object?.[k]??result?.[k];
  let changed=false;
  for(const p of PARTS){const next=!!v(p.key);if(next!==raw(p.id)){await game.settings.set(MOD,p.key,next);changed=true;}}
  if(!changed)return;
  game.socket?.emit('system.koronus',{type:'partsReload'});
  foundry.utils.debounce(()=>window.location.reload(),300)();
}
Hooks.once('ready',()=>{game.socket?.on('system.koronus',p=>{if(p?.type==='partsReload'&&!game.user.isGM)window.location.reload();});});
