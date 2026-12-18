import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.foundry={utils:{escapeHTML:s=>String(s)}};
const {kindOf}=await import('../equipment/kinds.mjs');
const {categoryFor,catalogFor}=await import('../equipment/catalog.mjs');

test('значок вида предмета: одежда, очки, обувь, имплант, запасной по категории',()=>{
  assert.deepEqual(kindOf({profileId:'clothes',name:'Ряса'}),['fa-shirt','Одежда']);
  assert.equal(kindOf({profileId:'photoVisor',name:'Фотовизор'})[0],'fa-glasses');
  assert.equal(kindOf({profileId:'magboots',name:'Магнитные ботинки'})[0],'fa-shoe-prints');
  assert.deepEqual(kindOf({name:'Нейронный имплант'}),['fa-microchip','Имплант']);
  assert.equal(kindOf({profileId:'',name:'Нечто',features:[]})[0],'fa-box');
});
test('в «Одежде и амуниции» нет приборов и устройств, они ушли в общее снаряжение',()=>{
  for(const id of ['stormWarpTeleporter','stormChronoAmplifier','owPictTransmitter','owAstartesCasings','stormConcealedHolster','bestiaryClawedCollar','bestiaryExplosiveCollar']){
    assert.equal(categoryFor({profileId:id}),'general',id);
    assert.ok(!catalogFor('wearable').some(x=>x.id===id),id);
    assert.ok(catalogFor('general').some(x=>x.id===id),id);
  }
  assert.equal(categoryFor({profileId:'selenite'}),'wearable');
});
