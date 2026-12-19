import {test} from 'node:test';
import assert from 'node:assert/strict';
import {newWeapon,readCombat} from '../character/scripts/combat.mjs';
const hooks=new Map(),registered=[],warnings=[];let response,dialog;
globalThis.Hooks={once:(k,f)=>hooks.set(k,[...(hooks.get(k)||[]),f]),on(){}};
globalThis.CONFIG={statusEffects:[]};
globalThis.canvas={ready:false};
globalThis.game={system:{id:'koronus'},user:{id:'gm',isGM:true},users:{activeGM:null,filter:()=>[]},documentTypes:{Actor:['acolyte','npc']},settings:{register(){}}};
globalThis.ui={notifications:{warn:m=>warnings.push(m),error:m=>{throw Error(m)}}};
globalThis.foundry={utils:{escapeHTML:String},documents:{Actor:class{}},applications:{api:{HandlebarsApplicationMixin:C=>C,DialogV2:{input:async opts=>{dialog=opts;return response;}}},sheets:{ActorSheetV2:class{}},apps:{DocumentSheetConfig:{registerSheet:(...args)=>registered.push(args)}}}};
await import('../character/scripts/main.mjs');for(const cb of hooks.get('init'))cb();
const Sheet=registered[0][2],weapon={...newWeapon('w'),weaponClass:'Основное',traits:['power','explosive','tearing'],customField:'preserved'};
const actor={isOwner:true,flags:{koronus:{combatData:{weapons:[weapon]}}},testUserPermission:()=>true,getFlag(ns,k){return this.flags[ns][k]},async update(p){this.flags.koronus.combatData=structuredClone(p['flags.koronus.combatData'])}};
const sheet={isEditable:true,actor};
test('NPC and player sheets register real weapon/condition/aim action handlers',()=>{
 assert.deepEqual(registered[0][3].types,['acolyte']);assert.deepEqual(registered[1][3].types,['npc']);for(const key of ['gwWeaponRoll','gwWeaponTraits','gwWeaponClearJam','gwWeaponConditions'])assert.equal(typeof Sheet.DEFAULT_OPTIONS.actions[key],'function');
});
test('actual weapon editor persists quality, training, modes, bracing and hand without losing old traits',async()=>{
 response={name:'Лазган',kind:'ranged',damage:'2d10+3',damageType:'Энергетический',penetration:3,range:100,rangedClass:'Основное',mode:'semi',allowSemi:true,allowAuto:false,semi:3,auto:10,ammo:10,ammoMax:30,reload:4,quality:'good',trained:'no',heldHand:'leftArm',trainingTalent:'Владение лазерным',braced:true,natural:false,warp:false,destroyed:false,cooldown:0,notes:'Тест'};
 await Sheet.weaponEdit.call(sheet,null,{dataset:{id:'w'}});const w=readCombat(actor.getFlag('koronus','combatData')).weapons[0];
 assert.equal(w.quality,'good');assert.equal(w.trained,false);assert.equal(w.trainingTalent,'Владение лазерным');assert.equal(w.modes.semi,true);assert.equal(w.modes.auto,false);assert.equal(w.braced,true);assert.equal(w.heldHand,'leftArm');assert.equal(w.customField,'preserved');assert.deepEqual(w.traits,weapon.traits);assert.ok(dialog.content.includes('Дальность (метры)'));
});
test('actual armour editor persists Primitive for all six zones',async()=>{
 response={name:'Шкура',rating:3,primitive:true};await Sheet.armorEdit.call(sheet,null,{dataset:{zone:'all'}});const armor=readCombat(actor.getFlag('koronus','combatData')).armor;assert.equal(Object.keys(armor).length,6);for(const part of Object.values(armor)){assert.equal(part.primitive,true);assert.equal(part.rating,3);}
});
test('sheet catches a missing GM without an unhandled promise or a silent message',async()=>{
 await Sheet.weaponRoll.call(sheet,null,{dataset:{id:'w',roll:'reload'}});assert.match(warnings.at(-1),/подключённый ведущий/);
});
test('portrait picker saves the selected image on the actor',async()=>{
 let pickerOptions,browsed=false;
 foundry.applications.apps={FilePicker:class{constructor(options){pickerOptions=options;}async browse(){browsed=true;await pickerOptions.callback('portraits/new-portrait.webp');}}};
 const owner={img:'portraits/old.webp',async update(change){this.img=change.img;}};
 await Sheet.changeAvatar.call({isEditable:true,actor:owner});
 assert.equal(pickerOptions.type,'image');assert.equal(pickerOptions.current,'portraits/old.webp');
 assert.equal(browsed,true);assert.equal(owner.img,'portraits/new-portrait.webp');
});
