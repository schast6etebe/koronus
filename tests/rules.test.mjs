import testCase from 'node:test';
import assert from 'node:assert/strict';
import {test,injury,burst,location,shipVolley,focusStrength,phenomena,colonyProfit} from '../core/rules.mjs';
import {explorer} from '../core/catalog.mjs';
import {simpleRoll} from '../character/scripts/model.mjs';
import {calculateSkillTarget} from '../character/scripts/progression.mjs';
import {focus,takeHit,shipFire,acquisition} from '../core/actions.mjs';
import {purchase} from '../core/advance.mjs';
testCase('FFG example and exact threshold',()=>{
 assert.equal(simpleRoll(22,44).degrees,2);assert.deepEqual(test(44,44),{rolled:44,target:44,degrees:0,margin:0,success:true});
 assert.equal(test(45,44).success,false);assert.equal(test(54,44).degrees,1);
});
testCase('hit location, burst limits and penetration',()=>{
 assert.equal(location(1),'head');assert.equal(location(12),'leftArm');assert.equal(location(100),'leftLeg');
 assert.equal(burst(test(12,68),'auto',3),3);assert.equal(burst(test(12,68),'semi',6),3);
 assert.equal(injury(12,3,5,4),6);assert.equal(injury(5,99,2,6),0);
});
testCase('macro salvo, colony sizes and psychic strength',()=>{
 assert.deepEqual(shipVolley(test(22,44),2,1),{hits:2,absorbed:1,through:1});
 assert.equal(shipVolley(test(81,35),4,1).hits,0);
 assert.equal(colonyProfit(10,1),19);assert.equal(focusStrength(5,'fettered',0),3);
 assert.equal(phenomena(22,'fettered'),false);assert.equal(phenomena(99,'unfettered'),true);
});
testCase('untrained skills',()=>{
 const a=explorer();
 assert.equal(calculateSkillTarget(a.skills.dodge,[{id:'ag',value:35}],{isBasic:true}).target,17);
 assert.equal(calculateSkillTarget(a.skills.techUse,[{id:'int',value:45}]).canRoll,false);
});
testCase('sheet actions issue real document patches and roll cards',async()=>{
 let form={},rolls=[],patch,card;
 globalThis.foundry={utils:{escapeHTML:s=>s},applications:{api:{DialogV2:{input:async()=>form}}}};
 globalThis.ChatMessage={getSpeaker:()=>({}),create:async data=>card=data};
 globalThis.Roll=class{async evaluate(){return {total:rolls.shift()};}};
 const actor={name:'Тест',documentName:'Actor',system:explorer(),getFlag:()=>({armor:{body:{rating:5}}}),update:async p=>patch=p};
 form={choice:'stat.ag',cost:'100'};await purchase(actor);assert.equal(patch['system.experience.used'],4600);assert.equal(patch['system.characteristics.agility.advance'],5);
 form={d:12,p:2,zone:'body',extra:0};await takeHit(actor);assert.equal(patch['system.wounds.value'],3);
 actor.sheet={activeTab:'overview',render(){return this;}};await focus(actor);
 assert.equal(actor.sheet.activeTab,'psychic'); // The legacy entry now opens the one shared psychic controller.
 actor.system={rating:40};const battery={id:'a',name:'Тест',type:'battery',system:{strength:3,bonus:2,crit:4}};
 actor.items=Object.assign([battery],{get:()=>battery});form={weapon:'a',rating:40,m:0,shields:1,armor:5};rolls=[20,13];await shipFire(actor);assert.match(card.content,/цели <b>8/);
 actor.getFlag=()=>({resources:{profitFactor:40}});form={a:-10,s:30,q:-10,m:0};rolls=[45];await acquisition(actor);assert.match(card.content,/\/ 50/);
});

