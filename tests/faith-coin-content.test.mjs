import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.foundry={utils:{randomID:()=>'x'}};globalThis.game={};
const {FAITH_WEAPONS,STARS_WEAPONS}=await import('../weapons/faith-catalog.mjs');
const {FAITH_AMMUNITION}=await import('../weapons/faith-ammunition.mjs');
const {PROPERTY_BY_ID,UPGRADE_GRANTS}=await import('../weapons/registry.mjs');
const {ARMOR_BY_ID}=await import('../defenses/armor-catalog.mjs');
const {FEATURE_BY_ID}=await import('../features/catalog.mjs');
const {FAITH_TALENTS}=await import('../talents/additional-catalog.mjs');
const {ALT_RANKS}=await import('../origins/career-advances-data.mjs');
const {fateUses}=await import('../talents/faith.mjs');
test('«Вера и монета» и «Звёзды неравенства»: оружие, боеприпасы, свойства',()=>{
  assert.equal(FAITH_WEAPONS.length,44);assert.equal(STARS_WEAPONS.length,5);assert.equal(FAITH_AMMUNITION.length,14);
  assert.ok(PROPERTY_BY_ID.sanctified&&PROPERTY_BY_ID.cleansingFire);
  assert.equal(UPGRADE_GRANTS.faithBlessedEdge,'sanctified');
  for(const w of FAITH_WEAPONS)for(const t of w.traits)assert.ok(PROPERTY_BY_ID[t],`${w.name}: ${t}`);
});
test('броня, снаряжение, таланты и шесть альтернативных рангов',()=>{
  for(const id of ['faithVaporianMirror','faithZayth','faithArtificer','faithArtificerBlessed','faithSabbatHelm','starsGrappleExo','starsResciscum'])assert.ok(ARMOR_BY_ID[id],id);
  for(const id of ['faithBypassSpike','faithLiberHeresius','starsMechadendrite','faithAleynikovVial'])assert.ok(FEATURE_BY_ID[id],id);
  assert.equal(FAITH_TALENTS.length,10);
  assert.deepEqual(ALT_RANKS.filter(a=>a.source==='Вера и монета').map(a=>a.name),['Укротитель','Искатель ведьм','Реликварист','Приверженец Алейниковой','Красный посвящённый','Посвящённый ордена Молота']);
});
test('«Зрение разума» и «Проницательный взгляд» появляются среди применений судьбы',()=>{
  const actor={system:{fate:{value:1,max:2}},items:[],getFlag:(n,k)=>k==='talents'?{a:{name:'Зрение разума'},b:{name:'Проницательный взгляд'}}:undefined};
  const ids=fateUses(actor).map(u=>u.id);
  assert.ok(ids.includes('mindSight')&&ids.includes('discerningEye'),ids.join(','));
});
