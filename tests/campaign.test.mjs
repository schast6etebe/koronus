import test from 'node:test';
import assert from 'node:assert/strict';
import {createExample} from '../core/example.mjs';
import {award} from '../core/reward.mjs';
import {nextStage} from '../core/voyage.mjs';
import {vehicleDamage} from '../core/expanded.mjs';
test('example can be run twice; endeavour credits a dynasty once',async()=>{
 const actors=[],journal=[];
 const create=(collection,source)=>{
  const obj={...source,id:'id'+collection.length,getFlag:(s,k)=>obj.flags[s]?.[k]};
  collection.push(obj);return obj;
 };
 globalThis.game={user:{isGM:true},actors,journal};globalThis.Actor={create:d=>create(actors,d)};globalThis.JournalEntry={create:d=>create(journal,d)};
 globalThis.ui={notifications:{info(){},warn(){}}};await createExample();await createExample();assert.equal(actors.length,5);assert.equal(journal.length,1);
 const j=journal[0],endeavour=actors.find(a=>a.type==='endeavour');
 game.koronus={factions:{api:{list:()=>journal}}};
 j.update=async p=>{j.flags.koronus.data.resources.profitFactor=p['flags.koronus.data.resources.profitFactor'];j.flags.koronus.awards={[endeavour.id]:p['flags.koronus.awards.'+endeavour.id]};};
 globalThis.foundry={utils:{escapeHTML:x=>x},applications:{api:{DialogV2:{input:async()=>({id:j.id})}}}};
 await award(endeavour);assert.equal(j.flags.koronus.data.resources.profitFactor,40);
 endeavour.items[1].system.points=200;await award(endeavour);await award(endeavour);assert.equal(j.flags.koronus.data.resources.profitFactor,41);
});
test('warp stages survive reopening; vehicle uses selected armour facing',async()=>{
 let log=[],patch;
 const actor={type:'voidship',getFlag:()=>log,setFlag:async(s,k,v)=>log=v};
 globalThis.game={tables:[]};globalThis.foundry={utils:{escapeHTML:x=>x},applications:{api:{DialogV2:{input:async()=>({notes:'3 суток'})}}}};
 await nextStage(actor);await nextStage(actor);assert.equal(log.length,2);assert.match(log[1].stage,/Астрономикан/);
 actor.system={front:18,side:12,rear:6,integrity:14};actor.update=async p=>patch=p;
 foundry.applications.api.DialogV2.input=async()=>({side:'rear',d:15,p:3});
 globalThis.ChatMessage={getSpeaker:()=>({}),create:async()=>{}};
 await vehicleDamage(actor);assert.equal(patch['system.integrity'],2);
});

