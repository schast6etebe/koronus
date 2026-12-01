import {test} from 'node:test';
import assert from 'node:assert/strict';
import {BOOK_WEAPONS,weaponFromBook} from '../weapons/catalog.mjs';
import {AMMUNITION,ammoChoices,equipAmmunition} from '../weapons/ammunition.mjs';
import {addStock,cleanStock,profileKey,reserveCount,roundsKey,stockChoices,stockKey,takeStock} from '../weapons/stock.mjs';
import {ARMORS,ordinaryArmor} from '../defenses/armor-catalog.mjs';

test('a carried grenade template is one ready physical grenade, while new launchers start empty',()=>{
 const frag=weaponFromBook(BOOK_WEAPONS.find(w=>w.name==='Фраг-граната'),'frag');
 const launcher=weaponFromBook(BOOK_WEAPONS.find(w=>w.name==='Гранатомёт «Мезоа»'),'launcher');
 assert.equal(frag.grenadeAmmoId,'fragGrenade');assert.equal(frag.ammo,1);assert.equal(frag.equipped,false);assert.equal(launcher.ammo,0);
 assert.equal(stockKey(frag),profileKey('fragGrenade'));
 assert.ok(ammoChoices(launcher).some(a=>a.id==='smokeGrenade'));
 assert.ok(!ammoChoices(launcher).some(a=>a.id==='fragRocket'));
});
test('stock counts only carried rounds, allows partial consumption and never silently replenishes',()=>{
 const gun=weaponFromBook(BOOK_WEAPONS.find(w=>w.name==='Лазган'),'gun'),data={weapons:[gun],ammunition:[]};
 assert.ok(stockChoices(data).some(x=>x.key===roundsKey(gun)));
 addStock(data,roundsKey(gun),12);addStock(data,roundsKey(gun),3);
 assert.equal(reserveCount(data,roundsKey(gun)),15);
 takeStock(data,roundsKey(gun),10);assert.equal(reserveCount(data,roundsKey(gun)),5);
 assert.throws(()=>takeStock(data,roundsKey(gun),6),/Недостаточно/);
 data.ammunition[0].carried=false;assert.equal(reserveCount(data,roundsKey(gun)),0);
 assert.equal(cleanStock(data.ammunition)[0].quantity,5);
});
test('launcher profile binds damage and smoke rule to its loaded ammunition',()=>{
 const launcher=weaponFromBook(BOOK_WEAPONS.find(w=>w.name==='Гранатомёт «Восс»'),'launcher');
 const smoke=AMMUNITION.find(a=>a.id==='smokeGrenade');
 const loaded=equipAmmunition(launcher,smoke);
 assert.equal(loaded.ammoProfile,'smokeGrenade');assert.equal(loaded.damage,'0');assert.ok(loaded.traits.includes('smoking'));
 assert.equal(loaded.needsAmmoProfile,false);
 assert.throws(()=>equipAmmunition(launcher,AMMUNITION.find(a=>a.id==='fragRocket')),/не подходит/);
});
test('supplemental armor tables add eight distinct wearable profiles',()=>{
 const ids=['eldarRaider','flexsteel','thermal','ironclad','orkIronJaw','orkSquigSkin','orkHeavy','orkHat'];
 for(const id of ids)assert.ok(ARMORS.some(a=>a.id===id&&a.source.book==='Сквозь шторм RU 1.03'));
 const actor={system:{bio:{originPath:{career:{value:'Орксар'}}}},getFlag:(n,k)=>k==='combatData'?{armorItems:[{id:'skin',profileId:'orkSquigSkin',equipped:true,carried:true}]}:null};
 assert.equal(ordinaryArmor(actor,'body')[0].primitive,false);
 actor.system.bio.originPath.career.value='Миссионер';assert.equal(ordinaryArmor(actor,'body')[0].primitive,true);
});
