import test from 'node:test';
import assert from 'node:assert/strict';
import {BOOK_WEAPONS,weaponFromBook} from '../weapons/catalog.mjs';
import {AMMUNITION,ammoChoices} from '../weapons/ammunition.mjs';
import {ARMORS,armorItemRating} from '../defenses/armor-catalog.mjs';
import {catalogFor} from '../equipment/catalog.mjs';
import {IMPLANTS} from '../cyber/catalog.mjs';
import {WEAPON_UPGRADES,effectiveWeapon} from '../weapons/upgrades.mjs';
import {FIELD_TEMPLATES} from '../defenses/field-catalog.mjs';
import {ammoCost,readiness} from '../weapons/rules.mjs';

test('new source profiles are searchable, create valid cards, and preserve unavailable rules as notes',()=>{
  for(const name of ['Дальнобойная импульсная винтовка','Выжигала','Рельсовая винтовка','Паутинная граната']){
    const row=BOOK_WEAPONS.find(w=>w.name===name);
    assert.ok(row, name);
    const card=weaponFromBook(row,name);
    assert.equal(card.name,name);
    assert.ok(card.bookTemplate);
  }
  const relic=weaponFromBook(BOOK_WEAPONS.find(w=>w.name==='Нечестивый скипетр'),'relic');
  relic.equipped=true;
  assert.equal(ammoCost(relic),0);
  assert.doesNotThrow(()=>readiness(relic));
  assert.ok(BOOK_WEAPONS.find(w=>w.name==='Эфирный клинок').notes.includes('Игнорирует'));
});

test('new armour, ammunition, implants and gear are connected to their player catalogs',()=>{
  assert.equal(armorItemRating({profileId:'tauCombatArmor',quality:'common'}),6);
  assert.equal(armorItemRating({profileId:'tauReconArmor',quality:'common'}),4);
  assert.ok(ARMORS.some(a=>a.id==='blackAugmetic'));
  assert.ok(AMMUNITION.some(a=>a.id==='tauKrootSniperRounds'));
  assert.ok(ammoChoices({launcherType:'rocket'}).some(a=>a.id==='blackWebRocket'));
  assert.ok(IMPLANTS.some(i=>i.id==='bestiaryExcruciator'));
  assert.ok(catalogFor('tool').some(i=>i.id==='tauMarkerlight'));
  assert.ok(catalogFor('drug').some(i=>i.id==='blackDrugdread'));
  assert.ok(FIELD_TEMPLATES.some(f=>f.id==='tauSuitShield'&&f.rating===40));
  assert.ok(WEAPON_UPGRADES.some(u=>u.id==='blackMicroWeapon'));
  const micro=effectiveWeapon({kind:'ranged',weaponClass:'Пистолет',bookFamily:'laser',weight:4,range:40,damage:'1d10+5',ammoMax:20,penetration:0,upgrades:['blackMicroWeapon']});
  assert.equal(micro.weight,1);
  assert.equal(micro.range,10);
  assert.equal(micro.damage,'1d10+5-2');
});
