// Полоса инициативы сверху экрана, как в компьютерных играх: портреты по порядку ходов, чей ход сейчас, раунд.
// Игроки видят «Ваш ход» и кнопку «Передать ход». Ведущему под полосой — управление боем.
// Скрытые ведущим участники игрокам не видны; состояние чужих — только примерно (цел / ранен / тяжело ранен).
import {getResources} from '../character/scripts/model.mjs';
const esc=s=>foundry.utils.escapeHTML(String(s??''));
let root=null,banner=null,lastTurnKey='';

/** Состояние по ранам: точное — владельцу и ведущему, примерное — остальным. */
export function healthState(actor,{exact=false}={}){
  const r=getResources(actor?.system||{}),hp=r.wounds,max=r.woundsMax;
  if(hp==null||!max)return {label:'',pct:null,cls:''};
  const pct=Math.max(0,Math.min(100,Math.round(hp*100/max)));
  const cls=pct>=99?'ok':pct>50?'hurt':pct>0?'bad':'down';
  const word={ok:'цел',hurt:'ранен',bad:'тяжело ранен',down:'выведен из строя'}[cls];
  return {label:exact?`${hp}/${max} ран`:word,pct:exact?pct:null,cls};
}
/** Порядок ходов, который видит пользователь. */
export function visibleTurns(combat,user=game.user){
  return (combat?.turns||[]).filter(c=>user.isGM||!c.hidden).map(c=>({c,id:c.id,name:c.name||c.actor?.name||'Участник',img:c.img||c.token?.texture?.src||c.actor?.img||'icons/svg/mystery-man.svg',
    own:!!c.actor?.testUserPermission?.(user,'OWNER'),hidden:!!c.hidden,defeated:!!c.isDefeated,initiative:c.initiative==null?null:Math.round(Number(c.initiative)*100)/100,current:combat.combatant?.id===c.id,
    health:healthState(c.actor,{exact:user.isGM||!!c.actor?.testUserPermission?.(user,'OWNER')})}));
}
const myTurn=combat=>!!(combat?.started&&combat.combatant&&!game.user.isGM&&combat.combatant.actor?.testUserPermission?.(game.user,'OWNER'));

export function renderInitiativeBar(){
  const combat=game.combat;
  if(!combat||!combat.combatants?.size){root?.remove();root=null;return;}
  if(!root){root=document.createElement('section');root.id='kor-initiative';root.setAttribute('aria-label','Порядок ходов');document.body.append(root);root.addEventListener('click',onClick);}
  const list=visibleTurns(combat),gm=game.user.isGM,mine=myTurn(combat);
  const cur=combat.combatant;
  root.className=mine?'mine':'';
  root.innerHTML=`<div class="kor-ini-row">
    <div class="kor-ini-round">${combat.started?`Раунд <b>${combat.round}</b>`:'Бой не начат'}</div>
    <ol class="kor-ini-list">${list.map(t=>`<li class="${t.current?'current':''} ${t.own?'own':''} ${t.defeated?'defeated':''} ${t.hidden?'hidden':''} ${t.health.cls}" data-id="${t.id}" title="${esc(t.name)}${t.initiative!=null?` · инициатива ${t.initiative}`:' · инициатива не брошена'}${t.health.label?` · ${esc(t.health.label)}`:''}">
      <img src="${esc(t.img)}" alt=""><span class="kor-ini-name">${esc(t.name)}</span><span class="kor-ini-value">${t.initiative??'—'}</span>${t.health.pct!=null?`<i class="kor-ini-hp" style="width:${t.health.pct}%"></i>`:''}</li>`).join('')}</ol></div>
    ${mine?`<div class="kor-ini-player"><b>Ваш ход: ${esc(cur?.name)}</b><button type="button" data-op="endTurn"><i class="fa-solid fa-forward"></i> Передать ход</button></div>`:''}
    ${gm?`<div class="kor-ini-gm">${!combat.started?btn('start','fa-play','Начать бой'):''}${btn('prev','fa-backward-step','Предыдущий ход',!combat.started)}${btn('next','fa-forward-step','Следующий ход',!combat.started)}${btn('round','fa-forward-fast','Следующий раунд',!combat.started)}${btn('npc','fa-dice-d20','Инициатива неписей')}${btn('end','fa-flag-checkered','Завершить бой')}</div>`:''}`;
  // Крупная надпись «Ваш ход» — один раз при наступлении хода.
  const key=`${combat.id}:${combat.round}:${combat.turn}`;
  if(mine&&key!==lastTurnKey)showBanner(`Ваш ход — ${cur?.name||''}`);
  lastTurnKey=key;
}
const btn=(op,icon,label,disabled=false)=>`<button type="button" data-op="${op}" ${disabled?'disabled':''} title="${esc(label)}"><i class="fa-solid ${icon}"></i> ${esc(label)}</button>`;
function showBanner(text){
  banner?.remove();banner=document.createElement('div');banner.id='kor-turn-banner';banner.textContent=text;document.body.append(banner);
  setTimeout(()=>banner?.classList.add('fade'),1600);setTimeout(()=>{banner?.remove();banner=null;},2400);
}
async function onClick(event){
  const b=event.target.closest('button'),li=event.target.closest('li[data-id]'),combat=game.combat;if(!combat)return;
  try{
    if(li&&!b){const c=combat.combatants.get(li.dataset.id),t=c?.token?.object;if(t?.isVisible){canvas.animatePan?.({x:t.center.x,y:t.center.y});if(t.isOwner)t.control?.({releaseOthers:true});}return;}
    if(!b||b.disabled)return;const op=b.dataset.op;
    if(op==='endTurn'){if(!myTurn(combat))throw new Error('Сейчас не ваш ход.');return await combat.nextTurn();}
    if(!game.user.isGM)return;
    if(op==='start')return await combat.startCombat();
    if(op==='prev')return await combat.previousTurn();
    if(op==='next')return await combat.nextTurn();
    if(op==='round')return await combat.nextRound();
    if(op==='npc')return await combat.rollNPC();
    if(op==='end'){const ok=await foundry.applications.api.DialogV2.confirm({window:{title:'Завершить бой?'},content:'<p>Бой будет удалён из трекера.</p>'});if(ok)return await combat.endCombat?.()??combat.delete();}
  }catch(e){ui.notifications.warn(e.message);}
}
let t=null;const queue=()=>{clearTimeout(t);t=setTimeout(renderInitiativeBar,30);};
Hooks.once('ready',()=>{
  for(const h of ['createCombat','updateCombat','deleteCombat','createCombatant','updateCombatant','deleteCombatant','updateActor','updateToken','canvasReady','combatStart','combatTurn','combatRound'])Hooks.on(h,queue);
  renderInitiativeBar();
});
