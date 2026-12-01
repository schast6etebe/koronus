// Психическое чутьё в бою: полное действие; «Чутьё Варпа» — частичное; «Глубокое чутьё Варпа» — свободное.
import {hasTalent} from '../talents/model.mjs';
export function psynisciencePlan(actor){
  const skill=actor?.system?.skills?.psyniscience;
  const known=Number(skill?.advance)>0||Number(actor?.system?.psy?.rating)>0||hasTalent(actor,'Навигатор');
  if(!known)return null;
  if(hasTalent(actor,'Глубокое чутьё Варпа'))return {units:0,label:'свободное действие'};
  if(hasTalent(actor,'Чутьё Варпа'))return {units:1,label:'частичное действие'};
  return {units:2,label:'полное действие'};
}
