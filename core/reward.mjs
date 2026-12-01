export async function award(actor){
 if(!game.user.isGM)return ui.notifications.warn('Награду за предприятие выдаёт ведущий.');
 const earned=actor.items.filter(i=>i.type==='objective').reduce((n,i)=>n+i.system.points,0);
 if(earned<actor.system.required)return ui.notifications.warn('Порог очков достижения ещё не достигнут.');
 const dynasties=game.koronus.factions.api.list().filter(j=>j.getFlag('koronus','data')?.factionType==='rogue-trader');
 if(!dynasties.length)return ui.notifications.warn('Создайте династию Вольного торговца в окне «Фракции».');
 const f=await foundry.applications.api.DialogV2.input({window:{title:'Наградить династию'},content:`<label>Династия<select name="id">${dynasties.map(j=>`<option value="${j.id}">${foundry.utils.escapeHTML(j.name)}</option>`).join('')}</select></label><p>Фактор прибыли +${actor.system.reward}. Начисление однократное для этой династии и этого предприятия.</p>`,ok:{label:'Начислить'}});
 if(!f)return;
 const doc=dynasties.find(j=>j.id===f.id);
 if(!doc)return;
 if(doc.getFlag('koronus','awards')?.[actor.id])return ui.notifications.warn('Эта династия уже получила награду.');
 const pf=doc.getFlag('koronus','data').resources.profitFactor;
 await doc.update({'flags.koronus.data.resources.profitFactor':pf+actor.system.reward,['flags.koronus.awards.'+actor.id]:{amount:actor.system.reward,name:actor.name}});
 ui.notifications.info('Фактор прибыли обновлён.');
}

