import {isOrk} from '../origins/xenos.mjs';
import {effectiveStat,featureEffects} from '../features/model.mjs';
import {hasTalent} from '../talents/model.mjs';
import {forceProfile} from './force.mjs';
/** Changes that belong to the wielder, never persisted over an inventory profile. */
export function actorWeaponProfile(actor,weapon){
 if(weapon.actorProfile)return weapon;
 const forced=forceProfile(actor,weapon);
 if(forced!==weapon)weapon={...forced,actorProfile:true};
 const ork=isOrk(actor);
 const orkMade=weapon.bookFamily==='ork'||/^Орочье |^Рубило$/.test(weapon.bookTemplate||weapon.name);
 // Импульсный ускоритель тау и подобное: множитель дальности от надетого снаряжения.
 const rangeFx=weapon.kind==='ranged'?featureEffects(actor).effects.filter(e=>e.type==='rangeMultiplier'&&(!e.weaponName||String(weapon.name||'').includes(e.weaponName))):[];
 if(rangeFx.length){weapon={...weapon,actorProfile:true,range:Math.round(weapon.range*Math.max(...rangeFx.map(e=>Number(e.value)||1)))};}
 if(!orkMade&&!weapon.rangeMultiplier&&!weapon.strengthMultiplierAdd)return weapon;
 const w={...weapon,actorProfile:true,traits:[...(weapon.traits||[])]};
 if(ork&&orkMade)w.ignoreOrkUnreliable=true;
 if(orkMade&&hasTalent(actor,'Штучки-дрючки')){w.traits=w.traits.filter(id=>id!=='unreliable');w.traits.push('reliable');w.ignoreOrkUnreliable=true;}
 if(!ork&&orkMade&&w.kind==='melee')w.traits=w.traits.filter(id=>id!=='tearing');
 if(w.rangeMultiplier)w.range=Math.max(1,effectiveStat(actor,'s').bonus*w.rangeMultiplier);
 if(w.strengthMultiplierAdd){const stat=effectiveStat(actor,'s');w.damage+=`+${(Math.floor(stat.value/10)+stat.adjustment.bonusAdd)*w.strengthMultiplierAdd}`;}
 return w;
}
