/** Client-side protection for owner-editable faction documents.
 * For truly adversarial players use GM-only ownership and an authenticated server-side service.
 * This guard prevents accidental bypass via ordinary document updates.
 */
export const GM_ONLY_SECTIONS=Object.freeze([
  'relations','orkMechanics','chaosMechanics','diplomacy','userIds','leaderActorId','crewActorIds','sharedAccess','factionType'
]);
export function restrictedFactionChanges(previous,proposed){
  if(!proposed || typeof proposed!=='object')return [];
  const violations=[];
  for(const field of GM_ONLY_SECTIONS){
    if(!Object.prototype.hasOwnProperty.call(proposed,field))continue;
    if(JSON.stringify(proposed[field])!==JSON.stringify(previous?.[field]))violations.push(field);
  }
  return violations;
}
