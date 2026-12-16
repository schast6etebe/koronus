import {test} from 'node:test';
import assert from 'node:assert/strict';
import {STORM_EQUIPMENT} from '../equipment/storm-catalog.mjs';
import {catalogFor} from '../equipment/catalog.mjs';
import {IMPLANTS} from '../cyber/catalog.mjs';
import {ARMORS,ordinaryArmor,armorEffects} from '../defenses/armor-catalog.mjs';
import {FIELD_TEMPLATES,FIELD_OVERLOAD} from '../defenses/field-catalog.mjs';
import {AMMUNITION,ammoChoices} from '../weapons/ammunition.mjs';
import {STORM_SPECIAL_AMMUNITION} from '../weapons/storm-special-ammunition.mjs';
import {hasTalent,unarmedProfile} from '../talents/model.mjs';
import {stockChoices} from '../weapons/stock.mjs';

test('Supplement tables are exposed in their existing equipment and cyber catalogues',()=>{
  assert.equal(STORM_EQUIPMENT.length,52);
  for(const d of STORM_EQUIPMENT){
    assert.ok(catalogFor(d.category).some(x=>x.id===d.id),d.name);
    assert.equal(d.source.book,'Сквозь шторм RU 1.03');
  }
  assert.equal(IMPLANTS.filter(d=>d.source.table==='3-15').length,6);
  assert.equal(ARMORS.filter(d=>d.source.table==='3-8'&&/Сквозь шторм/.test(d.source.book)).length,4);
  assert.equal(ARMORS.filter(d=>d.source.table==='3-20').length,4);
});

test('All supplement grenades have stock entries, while throw-only grenades stay out of launchers',()=>{
  const stock=stockChoices({weapons:[]});
  for(const id of ['stormEMP','orkStink','orkStikk','orkBoom','orkSquig']){
    assert.ok(AMMUNITION.some(a=>a.id===id));
    assert.ok(stock.some(s=>s.key==='profile:'+id));
    assert.ok(!ammoChoices({launcherType:'grenade'}).some(a=>a.id===id));
  }
});

test('All nine unusual ammunition profiles are available as separate stock templates',()=>{
  assert.equal(STORM_SPECIAL_AMMUNITION.length,9);
  const stock=stockChoices({weapons:[]});
  for(const ammo of STORM_SPECIAL_AMMUNITION){
    assert.ok(stock.some(s=>s.key==='profile:'+ammo.id));
    assert.ok(ammo.notes.length>20);
    assert.ok(!ammoChoices({launcherType:'rocket'}).some(a=>a.id===ammo.id));
  }
});

test('Shield templates preserve the source ratings and quality overload thresholds',()=>{
  assert.deepEqual(FIELD_TEMPLATES.filter(d=>d.source.startsWith('Сквозь шторм')).map(d=>d.rating),[60,30,55,70,50,80,80,75]);
  assert.deepEqual(FIELD_TEMPLATES.filter(d=>d.source.startsWith('Сквозь шторм')).map(d=>d.weight),[1.5,2,2,0.05,1,500,50,0.2]);
  assert.deepEqual(FIELD_OVERLOAD,{poor:20,common:10,good:5,best:1});
});

test('Ork iron jaw adds to other head armour instead of competing for its maximum',()=>{
  const a={getFlag:(_scope,key)=>key==='combatData'?{armorItems:[
    {id:'helm',profileId:'flakHelmet',equipped:true,carried:true,quality:'common',parameters:{}},
    {id:'jaw',profileId:'orkIronJaw',equipped:true,carried:true,quality:'common',parameters:{}}
  ]}:null};
  assert.equal(ordinaryArmor(a,'head').length,1);
  assert.ok(armorEffects(a).some(e=>e.type==='armorAdd'&&e.value===2&&e.zones.includes('head')));
  assert.ok(armorEffects(a).some(e=>e.skill==='intimidate'&&e.value===10));
});

test('Installed black bones grant their printed talents and unarmed damage',()=>{
  const a={items:[],getFlag:(_scope,key)=>key==='combatData'?{cyber:[{id:'bones',profileId:'stormBlackBones',installed:true,status:'installed',active:true}]}:null};
  assert.ok(hasTalent(a,'Бугрящиеся бицепсы'));
  assert.ok(hasTalent(a,'Железная челюсть'));
  assert.equal(unarmedProfile(a,{kind:'melee',weaponClass:'Безоружное',damage:'1d10-3+СИЛ',traits:[]}).damage,'1d10-3+СИЛ+2');
});
