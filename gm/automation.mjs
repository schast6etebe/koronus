// 0.117.0: меню автоматизации для ведущего (на весь мир).
// tacticalChecks — дистанция, дальность, ОД, ход (выкл. → повествовательный режим: броски без проверок сцены);
// autoDamage — потеря ран, критический урон и состояния списываются с цели сами (выкл. → только расчёт в чате);
// npcReactions — штатная настройка реакций неписей (спрашивать / автоматически / без реакции).
const MOD='koronus';
// Незарегистрированная настройка (тесты, старт мира) — значение по умолчанию.
const get=(key,fallback)=>{try{const st=globalThis.game?.settings;if(!st?.settings?.has?.(`${MOD}.${key}`))return fallback;const v=st.get(MOD,key);return v===undefined?fallback:v;}catch{return fallback;}};
export const tacticalChecksOn=()=>get('autoTactical',true)!==false;
export const autoDamageOn=()=>get('autoDamage',true)!==false;
globalThis.Hooks?.once?.('init',()=>{
  game.settings.register(MOD,'autoTactical',{name:'Автоматизация: тактические проверки',hint:'Дистанция, дальность, ОД и ход на сцене. Выключено — броски без проверок сцены.',scope:'world',config:false,type:Boolean,default:true});
  game.settings.register(MOD,'autoDamage',{name:'Автоматизация: урон по цели',hint:'Раны, критический урон и состояния списываются с цели сами. Выключено — только расчёт в чате.',scope:'world',config:false,type:Boolean,default:true});
});
export async function openAutomation(){
  if(!game.user.isGM)throw Error('Доступно только ведущему.');
  const react=get('npcReactions','ask');
  const row=(name,label,hint,on)=>`<label class="kor-auto-row"><input type="checkbox" name="${name}" ${on?'checked':''}><span><b>${label}</b><small>${hint}</small></span></label>`;
  const content=`<div class="kor-auto">
    ${row('autoTactical','Тактические проверки','Дистанция и дальность оружия, очки действий, ход персонажа. Выключите для боя «на словах»: броски идут без проверок сцены.',tacticalChecksOn())}
    ${row('autoDamage','Авто-урон по цели','Раны, критический урон, оглушение и прочие состояния сами списываются с токена цели. Выключите — в чате будет расчёт, раны снимаете сами.',autoDamageOn())}
    <label class="kor-auto-row"><span><b>Реакции неписей</b><small>Уклонение и парирование персонажей ведущего при атаке по ним.</small></span>
      <select name="npcReactions">${[['ask','Спрашивать ведущего'],['auto','Автоматически'],['none','Без реакции']].map(([v,l])=>`<option value="${v}" ${v===react?'selected':''}>${l}</option>`).join('')}</select></label>
    <p class="kor-auto-note">Действует для всех сцен и игроков сразу.</p></div>`;
  const result=await foundry.applications.api.DialogV2.input({window:{title:'Автоматизация'},position:{width:460},content,ok:{label:'Сохранить'}});
  if(!result)return;
  const v=k=>result?.get?.(k)??result?.object?.[k]??result?.[k];
  await game.settings.set(MOD,'autoTactical',!!v('autoTactical'));
  await game.settings.set(MOD,'autoDamage',!!v('autoDamage'));
  if(['ask','auto','none'].includes(v('npcReactions')))await game.settings.set(MOD,'npcReactions',v('npcReactions'));
  ui.notifications.info(`Автоматизация: тактика ${tacticalChecksOn()?'вкл.':'выкл.'}, урон ${autoDamageOn()?'вкл.':'выкл.'}.`);
  const {refreshPlaySheets}=await import('../play/mode.mjs');refreshPlaySheets();
}
