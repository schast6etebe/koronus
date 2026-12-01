import {tidesTurn} from '../navigator/view.mjs';
export const fearStates=actor=>{const stored=actor?.getFlag?.('koronus','fearStates');return Array.isArray(stored)?stored:[];};
export function fearTimed(state){
 if(state.untilTime!=null)return (Number(game.time?.worldTime)||0)<state.untilTime;
 if(state.untilRound!=null&&game.combat?.id===state.combatId)return game.combat.round<state.untilRound||game.combat.round===state.untilRound&&game.combat.turn<state.untilTurn;
 return false;
}
export function fearPenalty(actor){return Math.min(0,...fearStates(actor).map(s=>s.recovered?s.aftermath||0:s.penalty||0));}
export function fearRestriction(actor){
 for(const s of fearStates(actor))if(!s.recovered){
  if(['paralysis','mania','panic'].includes(s.mode)&&!(s.mode==='panic'&&s.trapped))return s.mode;
  if(['unconscious','vomiting','collapse','stupor','hallucinations'].includes(s.mode)&&fearTimed(s))return s.mode;
 }
 return null;
}
export function fearLimit(actor,turn){
 const states=fearStates(actor),tides=tidesTurn(actor,turn);
 if(tides.limit)return 1;
 return states.some(s=>s.halfTurn===turn||s.mode==='vomiting'&&!fearTimed(s))?1:2;
}
export function ritualCommunication(actor){return ['riteFear','riteAwe'].some(id=>actor?.getFlag?.('koronus',id)?.active);}
