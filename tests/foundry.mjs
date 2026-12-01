// node tests/foundry.mjs "path/to/Foundry/resources/app"
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
const app=path.resolve(process.argv[2]);
const load=p=>import(pathToFileURL(path.join(app,p)));
await load('common/primitives/_module.mjs');
globalThis.CONST=await load('common/constants.mjs');
const fields=await load('common/data/fields.mjs');
const {default:TypeDataModel}=await load('common/abstract/type-data.mjs');
const {default:DataModel}=await load('common/abstract/data.mjs');
const helpers=await load('common/utils/helpers.mjs');
const hooks=new Map();
globalThis.Hooks={once:(k,f)=>hooks.set(k,[...(hooks.get(k)||[]),f]),on(){}};
const manifest=JSON.parse(fs.readFileSync(new URL('../system.json',import.meta.url)));
globalThis.game={system:{id:'koronus'},documentTypes:{Actor:Object.keys(manifest.documentTypes.Actor)},settings:{register(){}},keybindings:{register(){}}};
globalThis.CONFIG={Actor:{dataModels:{}},Item:{dataModels:{}},Combat:{}};
const sheets=[];
globalThis.foundry={utils:helpers,data:{fields},abstract:{TypeDataModel,DataModel},documents:{Actor:class{},Item:class{}},
 applications:{api:{ApplicationV2:class{},HandlebarsApplicationMixin:B=>B},apps:{DocumentSheetConfig:{registerSheet(...args){sheets.push(args);}}},sheets:{ActorSheetV2:class{},ItemSheetV2:class{}}}};
await import('../main.mjs');
for(const cb of hooks.get('init'))await cb();
assert.ok(game.koronus.battle.api.open);
globalThis.release={version:'14.370',generation:14};
const docs=await load('common/documents/_module.mjs');
globalThis.getDocumentClass=k=>docs['Base'+k];
const {default:BaseSystem}=await load('common/packages/base-system.mjs');
const system=new BaseSystem(manifest);
assert.ok(system.validate());
const codes=CONST.PACKAGE_AVAILABILITY_CODES;
assert.equal(system.availability,codes.VERIFIED);
assert.ok(system.availability<=codes.UNVERIFIED_GENERATION);
const {default:BaseWorld}=await load('common/packages/base-world.mjs');
foundry.packages={BaseSystem};
game.systems=new Map([[system.id,system]]);
game.modules=new Map();
const world=new BaseWorld({id:'koronus-check',title:'Koronus check',system:system.id,coreVersion:release.version,systemVersion:system.version,description:''});
assert.ok(world.validate());
assert.equal(world.availability,codes.VERIFIED);
console.log('Foundry 14.370: system VERIFIED, eligible for the world selector, new world manifest VERIFIED.');
const req=createRequire(path.join(app,'package.json'));
const handlebars=req('handlebars');
for(const file of ['character/templates/sheet.hbs','battle/templates/panel.hbs','factions/templates/sheet.hbs','core/record.hbs']){
 const hbs=fs.readFileSync(new URL('../'+file,import.meta.url),'utf8');handlebars.precompile(hbs);
}
for(const [kind,types] of Object.entries(manifest.documentTypes)){
 for(const key of Object.keys(types)){
  const Model=CONFIG[kind].dataModels[key], instance=new Model();
  assert.ok(instance.validate());assert.deepEqual(new Model(instance.toObject()).toObject(),instance.toObject());
  assert.ok(sheets.some(([cls,,,opt])=>cls===foundry.documents[kind]&&opt.types.includes(key)));
  if(key==='acolyte'){assert.equal(Object.keys(instance.skills).length,48);assert.equal(instance.characteristics.weaponSkill.base,25);}
 }
}
console.log('Foundry '+req('./package.json').version+' · init hook, 15 models, sheet registration, default-data round trip and four templates passed.');




