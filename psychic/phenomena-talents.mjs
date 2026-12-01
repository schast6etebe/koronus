// Таланты, меняющие бросок по таблице психических феноменов (базовая книга):
// «Благосклонность Варпа» — два броска, выбрать один;
// «Ритуал санкционирования (результат)» — заменить выпавший результат выбранным, кроме прорыва Варпа;
// «Родство с Варпом» — отказаться от результата и перебросить без модификаторов ценой 1к5 порчи.
import {hasTalent,talentEntries,normalize} from '../talents/model.mjs';
export const REROLL=0;
export function sanctionedRow(actor,table){
  const t=talentEntries(actor).find(x=>x.base==='ритуал санкционирования');
  if(!t)return null;
  const wanted=normalize(String(t.spec||''));
  return table.find(row=>!row.perils&&normalize(row.name)===wanted)||{missing:true,spec:t.spec};
}
export function phenomenaTalents(actor,table){
  const sanction=sanctionedRow(actor,table);
  return {
    favoured:hasTalent(actor,'Благосклонность Варпа'),
    sanction:sanction?.missing?null:sanction,
    sanctionMissing:sanction?.missing?sanction.spec||'':null,
    affinity:hasTalent(actor,'Родство с Варпом')&&!sanction,
  };
}
/** Варианты выбора: значения таблицы и (для «Родства с Варпом») 0 — переброс. */
export function phenomenonChoices(values,opt,table,lookup){
  const rows=values.map(v=>lookup(table,v));
  const labels={};const candidates=[];
  const add=(v,label)=>{if(candidates.includes(v))return;candidates.push(v);labels[v]=label;};
  values.forEach((v,i)=>add(v,`${v} — ${rows[i].perils?'Прорыв Варпа':rows[i].name}`));
  if(opt.sanction&&rows.some(r=>!r.perils))add(opt.sanction.min,`Ритуал санкционирования — ${opt.sanction.name}`);
  if(opt.affinity)add(REROLL,'Родство с Варпом: перебросить без модификаторов (+1к5 порчи)');
  const distinct=new Set(candidates.map(v=>v===REROLL?'reroll':lookup(table,v).name));
  return {candidates,labels,choice:distinct.size>1};
}
