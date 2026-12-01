// Диалог «Улучшения чудилы по рангам».
import {weirdboyAdvanceView,buyWeirdboyAdvance,WEIRDBOY_STAT_COSTS} from './weirdboy-advances.mjs';
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const STAT={ws:'ББ',bs:'ДБ',s:'Сил',t:'Вын',ag:'Лов',int:'Инт',per:'Вос',wp:'СВ',fel:'Тов'};
export async function weirdboyAdvanceDialog(actor){
  for(;;){
    const view=weirdboyAdvanceView(actor);
    const stats=`<details><summary>Цены характеристик (простой/средний/отточенный/предельный)</summary><p>${Object.entries(WEIRDBOY_STAT_COSTS).map(([k,v])=>`<b>${STAT[k]}</b> ${v.join('/')}`).join(' · ')}</p><p>Характеристики покупаются через «Добавить трату опыта» с этой ценой.</p></details>`;
    const html=view.map(r=>`<details${r.open?' open':''}><summary>Ранг ${r.rank}${r.open?'':' (закрыт)'}</summary><table style="width:100%">${r.rows.map(x=>`<tr><td>${esc(x.name)}</td><td>${x.cost}</td><td><small>${esc(x.type)}${x.kind==='manual'?' · запись':''}</small></td><td>${x.owned?'✓':x.canBuy?`<button type="button" data-buy="${x.idx}">Купить</button>`:''}</td></tr>`).join('')}</table></details>`).join('');
    const pick=await new Promise(resolve=>{
      const d=new foundry.applications.api.DialogV2({window:{title:`Улучшения чудилы — ${actor.name}`,resizable:true},position:{width:560,height:640},
        content:`<p style="font-size:11px">Руководство по силам Варпа, гл. III. Таланты и умения из справочника применяются сразу; особенности и «Психический приём» — записью (приём изучите через «Изучить психосилу»). Требования проверяет ведущий.</p>${stats}${html}`,
        buttons:[{action:'close',label:'Закрыть',default:true}],submit:()=>resolve(null)});
      d.addEventListener('render',()=>d.element.querySelectorAll('[data-buy]').forEach(b=>b.addEventListener('click',()=>{resolve(b.dataset.buy);d.close();})),{once:true});
      d.addEventListener('close',()=>resolve(null),{once:true});
      d.render(true);
    });
    if(!pick)return;
    try{const p=await buyWeirdboyAdvance(actor,pick);ui.notifications.info(`Куплено: ${p.form.label} (${p.form.cost} ОО).`);}catch(e){ui.notifications.warn(e.message||String(e));}
  }
}
