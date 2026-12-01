// A GM can attach the world's own RollTables to each stage.
export const procedures={
 survey:{name:'Исследование системы',steps:['Особенности системы','Звезда и зоны','Объекты в зонах','Тело и гравитация планеты','Орбита и атмосфера','Климат и обитаемость','Территории','Ресурсы','Обитатели']},
 voyage:{name:'Переход через варп',steps:['Оценить длительность пути','Обнаружить Астрономикан','Проложить курс','Провести корабль через варп','Выйти в материум']}
};
export async function nextStage(actor){
 const kind=actor.type==='voidship'?'voyage':'survey',procedure=procedures[kind];
 const log=actor.getFlag('koronus',kind)||[];
 const stage=procedure.steps[log.length];
 if(!stage){
  const yes=await foundry.applications.api.DialogV2.confirm({window:{title:'Начать новый цикл?'},content:'Текущий журнал будет перенесён в заметки.'});
  if(yes)await actor.update({['flags.koronus.'+kind]:[],'system.notes':[actor.system.notes,procedure.name,...log.map(x=>x.stage+' — '+x.result)].filter(Boolean).join('\n')});
  return;
 }
 const esc=s=>foundry.utils.escapeHTML(String(s));
 const tables=game.tables.filter(t=>t.testUserPermission(game.user,'OBSERVER'));
 const f=await foundry.applications.api.DialogV2.input({window:{title:stage},content:`<label>Таблица мира<select name="table"><option value="">Ручной результат</option>${tables.map(t=>`<option value="${t.id}">${esc(t.name)}</option>`).join('')}</select></label><label>Результат проверки, длительность или описание<textarea name="notes"></textarea></label>`,ok:{label:'Записать этап'}});
 if(!f)return;
 let result=String(f.notes||'').trim();
 if(f.table){
  const table=game.tables.get(f.table);const drawn=await table.draw({displayChat:true});
  result=[table.name,...drawn.results.map(r=>r.name||r.description||String(drawn.roll.total)),result].filter(Boolean).join(' · ');
 }
 if(!result)return ui.notifications.warn('Введите результат или выберите таблицу.');
 await actor.setFlag('koronus',kind,[...log,{stage,result}]);
}

