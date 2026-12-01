import test from 'node:test';
import assert from 'node:assert/strict';
import {explorer} from '../core/catalog.mjs';
import {STORM_HOMES,STORM_RECIPES,stormGroups} from '../origins/storm-catalog.mjs';
import {stormEffects,stormBranches,stormValidation,stormCost} from '../origins/storm-model.mjs';
import {originEffects,homeFate,initialWounds} from '../origins/catalog.mjs';
import {applyOriginDerived} from '../origins/runtime.mjs';
import {basicTalentAccess,hasTalent,talentRank} from '../talents/model.mjs';
import {originProfitBonus} from '../origins/profit.mjs';
import {stormCheckOptions,stormCheckEffects} from '../origins/storm-checks.mjs';
import {psychicProfile} from '../psychic/model.mjs';
function actor(){return {system:explorer(),flags:{koronus:{}},items:[],getFlag(ns,key){return this.flags[ns]?.[key];}};}
function choose(a,row,group,path,selection={},confirmed=true){a.system.bio.originPath[row]={value:group};a.flags.koronus.originSelections??={};a.flags.koronus.originSelections[row]={stormPath:path,...selection};a.flags.koronus.originConfirmed??={};a.flags.koronus.originConfirmed[row]=confirmed?group:'';}
function apply(a){a._source??={system:structuredClone(a.system)};a.system=structuredClone(a._source.system);applyOriginDerived(a);}
test('supplement includes six worlds, expanded intermediate paths and eighteen optional lineage variants',()=>{
 assert.equal(Object.keys(STORM_HOMES).length,6);assert.equal(STORM_RECIPES.length,63);assert.equal(STORM_RECIPES.filter(r=>r.row==='legacy').length,18);
 const a=actor();assert.equal(a.system.bio.originPath.legacy.value,'');assert.equal(stormEffects(a).cost,0);
 assert.equal(stormValidation(a,'legacy'),'Выберите вариант жизненного пути.');
});
test('new home worlds give exact characteristic changes, wound increments and Fate intervals',()=>{
 const a=actor();choose(a,'homeWorld','Мир-фронтир',null);apply(a);
 assert.equal(a.system.characteristics.strength.modifier,5);assert.equal(a.system.characteristics.intelligence.modifier,-5);
 assert.equal(initialWounds(a,4),10);assert.equal(homeFate('Мир-фронтир',5),2);assert.equal(homeFate('Мир-фронтир',6),3);
 for(const name of Object.keys(STORM_HOMES))for(let n=1;n<=10;n++)assert.ok(homeFate(name,n)>=2);
 assert.equal(homeFate('Поступь',8),4);assert.equal(homeFate('Линейный флот',7),4);
});
test('confirming and undoing lineage applies and refunds XP without changing purchased advances',()=>{
 const a=actor();a.system.characteristics.intelligence.advance=10;
 choose(a,'legacy','Гордые традиции','Победитель междоусобицы',{stat:'int'},false);apply(a);
 assert.equal(a.system.experience.used,4500);assert.equal(a.system.characteristics.intelligence.modifier,0);
 a.flags.koronus.originConfirmed.legacy='Гордые традиции';apply(a);
 assert.equal(a.system.experience.used,4800);assert.equal(a.system.characteristics.intelligence.modifier,3);assert.ok(hasTalent(a,'Паранойя'));
 a.flags.koronus.originConfirmed.legacy='';apply(a);
 assert.equal(a.system.experience.used,4500);assert.equal(a.system.characteristics.intelligence.modifier,0);assert.equal(a.system.characteristics.intelligence.advance,10);assert.ok(!hasTalent(a,'Паранойя'));
});
test('Heretek grants only two untrained basic skills, and knowledge specialities exist in the native schema',()=>{
 const a=actor();choose(a,'birthright','Изгой общества','Еретех',{basic1:'techUse',basic2:'forbiddenLore.archeotech'});
 a.flags.koronus.stormRolls={birthright:{corrupt:{value:3,formula:'1d5'}}};apply(a);
 const access=basicTalentAccess(a);assert.equal(access.skillBasicAccess.techUse,true);assert.equal(access.specialityBasicAccess.forbiddenLore.archeotech,true);
 assert.equal(a.system.skills.techUse.advance,0);assert.equal(a.system.skills.forbiddenLore.specialities.archeotech.taken,false);assert.equal(a.system.corruption,3);
});
test('different skill, stat and lineage choices are required and optional paid upgrades default to no',()=>{
 const a=actor();choose(a,'birthright','Выродок','Ложный человек',{stat1:'s',stat2:'s',loss:'t',penalty:'fate'});
 assert.match(stormValidation(a,'birthright'),/разные/);
 choose(a,'motivation','Поиски знания','Знай врага своего',{lore1:'forbiddenLore.warp'});
 assert.equal(stormCost(a,'motivation'),200);assert.equal(stormValidation(a,'motivation'),null);
 assert.ok(!stormBranches(a,'motivation').some(b=>b.id==='lore2'));
 a.flags.koronus.originSelections.motivation.extraLore='yes';assert.equal(stormCost(a,'motivation'),400);assert.match(stormValidation(a,'motivation'),/выбор/);
});
test('lineage modifiers add to the same dynasty profit calculation and disappear when unconfirmed',()=>{
 const a=actor();choose(a,'homeWorld','Аристократия');choose(a,'legacy','Короны и миллионы','Рождённый для богатства');
 assert.equal(originProfitBonus(a),3);a.flags.koronus.originConfirmed.legacy='';assert.equal(originProfitBonus(a),1);
});
test('new conditional checks are only offered to characters owning their source and only apply when checked',()=>{
 const a=actor();assert.equal(stormCheckOptions(a,{stat:'fel'}).length,0);
 choose(a,'homeWorld','Династия');assert.ok(stormCheckOptions(a,{stat:'fel'}).some(o=>o.id==='dynastyFormal'));
 assert.equal(stormCheckEffects(a,{stat:'fel'}).length,0);assert.equal(stormCheckEffects(a,{stat:'fel',dynastyFormal:true})[0].value,5);
});
test('witch lineage grants Psy Rating and an unbound psychic nature without blocking Astropaths',()=>{
 const a=actor();choose(a,'legacy','Ведьмина кровь','Опасное решение',{discipline:'telepathy',power:'thoughtSending'});
 assert.equal(talentRank(a,'Пси-рейтинг'),1);assert.equal(psychicProfile(a).nature,'unbound');
 choose(a,'career','Великий астропат');assert.ok(stormEffects(a).powers.length);assert.equal(psychicProfile(a).nature,'bound');assert.equal(talentRank(a,'Пси-рейтинг'),2);
});
test('every supplemental option has a valid, complete configuration and applies only known effects',()=>{
 for(const recipe of STORM_RECIPES){
  const a=actor();choose(a,'career','Вольный торговец');choose(a,recipe.row,recipe.group,recipe.name);
  const selection=a.flags.koronus.originSelections[recipe.row],used=new Set();
  for(let pass=0;pass<3;pass++)for(const branch of stormBranches(a,recipe.row)){
   if(selection[branch.id])continue;
   selection[branch.id]=branch.isText?branch.label+' '+branch.id:branch.options.find(o=>o.id==='no')?.id||branch.options.find(o=>!used.has(o.id))?.id||branch.options[0]?.id;
   if(selection[branch.id])used.add(selection[branch.id]);
  }
  a.flags.koronus.stormRolls??={};a.flags.koronus.stormRolls[recipe.row]={};
  for(const roll of recipe.rolls)a.flags.koronus.stormRolls[recipe.row][roll.id]={value:roll.type==='mutation'?8:roll.type==='relic'?10:3,formula:roll.formula,name:roll.type==='mutation'?'Прочная шкура':''};
  assert.equal(stormValidation(a,recipe.row),null,recipe.name);
  const result=originEffects(a);assert.ok(result.originCost>=0,recipe.name);assert.ok(!Object.hasOwn(result.stats,'undefined'),recipe.name);
 }
});
test('duplicate trained skills may lower the purchase price by fifty XP without granting another advance',()=>{
 const a=actor();a.system.skills.deceive.advance=1;
 choose(a,'legacy','Гордые традиции','Победитель междоусобицы',{stat:'int',duplicateSkills:'discount'});
 assert.equal(stormCost(a,'legacy'),250);assert.ok(!stormEffects(a).skills.includes('deceive'));
 apply(a);assert.equal(a.system.experience.used,4750);assert.equal(a.system.skills.deceive.advance,1);
});
test('Archeotechnologist relic uses the existing inventory and rollback removes only its own reward',async()=>{
 const {withOriginAssets,withoutOriginAssets}=await import('../origins/assets.mjs');
 const previous=globalThis.foundry;let n=0;globalThis.foundry={utils:{randomID:()=>String(++n)}};
 try{
  const a=actor();choose(a,'lureOfTheVoid','Новые горизонты','Археотехнолог',{stat:'int'});
  a.flags.koronus.stormRolls={lureOfTheVoid:{relic:{value:30,formula:'1d100'}}};
  a.flags.koronus.combatData={weapons:[{id:'personal',name:'Личный предмет'}]};
  const data=withOriginAssets(a,'lureOfTheVoid');assert.ok(data.weapons.some(w=>w.originRow==='lureOfTheVoid'));
  a.flags.koronus.combatData=data;const restored=withoutOriginAssets(a,'lureOfTheVoid');
  assert.ok(restored.weapons.some(w=>w.id==='personal'));assert.ok(!restored.weapons.some(w=>w.originRow==='lureOfTheVoid'));
 }finally{globalThis.foundry=previous;}
});
test('psychic lineage and career share a granted power without deleting another source or a purchased power',async()=>{
 const {syncCareerPowerItems}=await import('../origins/assets.mjs');
 const a=actor();let serial=0;
 const item=(power,row)=>({id:'i'+(++serial),name:power,type:'psychicpower',flags:{koronus:{...(row?{originRow:row}:{}),psychic:{powerId:power}}},getFlag(ns,key){return this.flags[ns]?.[key];},async update(data){for(const [key,value] of Object.entries(data))this.flags.koronus[key.split('.').at(-1)]=value;}});
 a.items=[item('mindMatter')];
 a.createEmbeddedDocuments=async(_type,rows)=>{const added=rows.map(row=>({...item(row.flags.koronus.psychic.powerId,row.flags.koronus.originRow),name:row.name,flags:row.flags}));a.items.push(...added);return added;};
 a.deleteEmbeddedDocuments=async(_type,ids)=>{a.items=a.items.filter(i=>!ids.includes(i.id));};
 choose(a,'legacy','Ведьмина кровь','Опасное решение',{discipline:'telepathy',power:'thoughtSending'});
 await syncCareerPowerItems(a);assert.equal(a.items.length,2);
 choose(a,'career','Великий астропат',null,{telepathy1:'thoughtSending'});await syncCareerPowerItems(a);
 assert.equal(a.items.filter(i=>i.getFlag('koronus','psychic').powerId==='thoughtSending').length,1);
 a.flags.koronus.originConfirmed.legacy='';await syncCareerPowerItems(a);
 assert.ok(a.items.some(i=>i.getFlag('koronus','psychic').powerId==='thoughtSending'));
 a.flags.koronus.originConfirmed.career='';await syncCareerPowerItems(a);
 assert.deepEqual(a.items.map(i=>i.getFlag('koronus','psychic').powerId),['mindMatter']);
});
