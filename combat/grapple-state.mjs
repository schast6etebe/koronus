export function grappleState(actor){
 const state=actor?.getFlag?.('koronus','grapple');
 return state&&game.combat?.started&&state.combatId===game.combat.id?state:null;
}
export function grappleController(actor){return grappleState(actor)?.controller===actor?.uuid;}
