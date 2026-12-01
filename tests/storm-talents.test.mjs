import {test} from 'node:test';
import assert from 'node:assert/strict';
import {a} from './helpers/equipment-world.mjs';
import {talents} from '../core/talents.mjs';
import {reactionBonuses} from '../combat/traits.mjs';
import {reactionSlot,turnState} from '../combat/state.mjs';
import {actorWeaponProfile} from '../weapons/actor-profile.mjs';
import {trainedWith} from '../talents/model.mjs';
import {armorBreakdown} from '../features/model.mjs';
import {newWeapon} from '../character/scripts/combat.mjs';
import {armorFigure} from '../defenses/armor.mjs';

test('Into the Storm talents appear once in the player catalog',()=>{
 const rows=talents.filter(t=>t.notes.startsWith('Сквозь шторм.'));
 assert.equal(rows.length,24);
 assert.equal(new Set(rows.map(t=>t.id)).size,rows.length);
 for(const name of ['ВОЙНА!','Круутский прыжок','Мелюзга','Живая легенда','Органическая машина'])assert.ok(rows.some(t=>t.name===name));
});
test('Nymune organ grants one general extra reaction after ordinary reaction',()=>{
 a.flags.koronus.talents={nymune:{name:'Гиперактивные нимуны'}};
 const bonuses=reactionBonuses(a);
 assert.equal(bonuses.extra,true);
 const state={reaction:true,extraNymune:false,extraDodge:false,extraParry:false};
 assert.equal(reactionSlot(state,'dodge',bonuses),'extraNymune');
 state.extraNymune=true;assert.equal(reactionSlot(state,'dodge',bonuses),null);
});
test('Ork weapon talent changes wielder profile but never persists on weapon',()=>{
 a.flags.koronus.talents={worky:{name:'Штучки-дрючки'},training:{name:'Владение ксенооружием (Орочье)'}};
 const gun={...newWeapon('ork-gun','ranged'),bookFamily:'ork',traits:['unreliable'],trainingTalent:'Владение экзотическим оружием (Орочье)',ammo:5};
 const profile=actorWeaponProfile(a,gun);
 assert.ok(profile.traits.includes('reliable'));assert.ok(!profile.traits.includes('unreliable'));
 assert.deepEqual(gun.traits,['unreliable']);assert.equal(trainedWith(a,gun),true);
});
test('Physical Perfection grants Machine armour by purchased rank',()=>{
 a.flags.koronus.talents={machine:{name:'Телесное совершенство',rank:2}};
 assert.equal(armorBreakdown(a,'body',0).value,2);
 const figure=armorFigure([{id:'body',name:'Туловище',rating:2,visualRating:0}],undefined,false,4);
 assert.match(figure,/Туловище: 4 \+ 2 = 6/);
 assert.match(figure,/class="kor-armor-part armor-level-0"/);
});
