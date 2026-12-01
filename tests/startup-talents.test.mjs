import {test} from 'node:test';
import assert from 'node:assert/strict';
import {explorer} from '../core/catalog.mjs';
const hooks=new Map(),sheets=[];
globalThis.Hooks={once:(key,f)=>hooks.set(key,[...(hooks.get(key)||[]),f]),on(){}};
class BaseActor{
 prepareDerivedData(){}
 getRollData(){return {}}
 getFlag(ns,key){return this.flags?.[ns]?.[key]}
}
globalThis.CONFIG={Actor:{dataModels:{}},Item:{dataModels:{}},Combat:{},statusEffects:[],Canvas:{visionModes:{}},time:{}};
globalThis.game={system:{id:'koronus'},documentTypes:{Actor:['acolyte','npc','unit','voidship','vehicle','colony','endeavour']},user:{id:'gm',isGM:true},settings:{register(){}},keybindings:{register(){}}};
globalThis.foundry={utils:{escapeHTML:String},abstract:{TypeDataModel:class{}},data:{fields:{}},documents:{Actor:BaseActor,Item:class{}},applications:{api:{ApplicationV2:class{},HandlebarsApplicationMixin:C=>C},apps:{DocumentSheetConfig:{registerSheet:(...args)=>sheets.push(args)}},sheets:{ActorSheetV2:class{},ItemSheetV2:class{}}}};
await import('../main.mjs');
for(const f of hooks.get('init')||[])await f();
test('entire main module initializes character, NPC, records, battle and faction APIs',()=>{
 for(const type of game.documentTypes.Actor)assert.ok(sheets.some(s=>s[3].types.includes(type)),type);
 assert.ok(game.koronus.character.active);assert.ok(game.koronus.factions.active);assert.ok(game.koronus.battle.api.open);
 assert.equal(CONFIG.Combat.initiative.formula,'1d10 + @initiativeBonus');
});
test('repeated Foundry derived preparation does not accumulate wounds or psy rank; removal reverses it',()=>{
 const actor=new CONFIG.Actor.documentClass();actor.system=explorer();actor.items=[];actor._source={system:structuredClone(actor.system)};actor.flags={koronus:{talents:{w:{name:'Крепкое телосложение',rank:3},p:{name:'Пси-рейтинг',rank:2}}}};
 const wounds=actor.system.wounds.max,psy=actor.system.psy.rating;
 actor.prepareDerivedData();actor.prepareDerivedData();assert.equal(actor.system.wounds.max,wounds+3);assert.equal(actor.system.psy.rating,psy+2);
 actor.flags.koronus.talents={};actor.prepareDerivedData();assert.equal(actor.system.wounds.max,wounds);assert.equal(actor.system.psy.rating,psy);
});
