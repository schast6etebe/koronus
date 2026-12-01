import {test} from 'node:test';
import assert from 'node:assert/strict';
import {a,queue} from './helpers/equipment-world.mjs';
import {originCheckOptions} from '../origins/checks.mjs';
import {modifiersFor} from '../features/model.mjs';
import {askSheetCheckContext} from '../features/ui.mjs';
import {useFate} from '../combat/fate.mjs';

const choose=(row,value,selections={})=>{
  a.system.bio.originPath[row]={value};
  a.flags.koronus.originConfirmed={...(a.flags.koronus.originConfirmed||{}),[row]:value};
  a.flags.koronus.originSelections={...(a.flags.koronus.originSelections||{}),[row]:selections};
};

test('Paranoid is offered only on social checks and applies only when declared; Survivor applies to a known fear test',()=>{
  choose('homeWorld','Мир смерти');
  assert.equal(originCheckOptions(a,{stat:'ag'}).length,0);
  assert.ok(originCheckOptions(a,{skill:'charm',stat:'fel'}).some(x=>x.id==='formal'));
  assert.equal(modifiersFor(a,{skill:'charm',stat:'fel'}).value,0);
  assert.equal(modifiersFor(a,{skill:'charm',stat:'fel',formal:true}).value,-10);
  assert.equal(modifiersFor(a,{stat:'wp',purpose:'fear'}).value,10);
  choose('homeWorld','Имперский мир');
  assert.equal(modifiersFor(a,{skill:'charm',stat:'fel',formal:true}).value,0);
});

test('Noble etiquette applies once even if both conditions are true; permanent origin penalties need no prompt',()=>{
  choose('homeWorld','Аристократия');
  assert.equal(modifiersFor(a,{skill:'command',stat:'fel',formal:true,authority:true}).value,10);
  choose('homeWorld','Мир-улей');
  assert.equal(modifiersFor(a,{skill:'survival',stat:'int'}).value,-10);
  assert.equal(modifiersFor(a,{skill:'survival',stat:'int',abnormalPlace:true}).value,-15);
  choose('homeWorld','Имперский мир');
  assert.equal(modifiersFor(a,{skill:'forbiddenLore',stat:'int'}).value,-5);
});

test('Noble social roll has one compact prompt for Etiquette and owned Contacts',async()=>{
  choose('homeWorld','Аристократия',{contact:'Военные'});
  let calls=0;
  foundry.applications={api:{DialogV2:{input:async({content})=>{
    calls++;
    assert.match(content,/Этикет/);
    assert.match(content,/Связи \(Военные\)/);
    return new Map([['origin:formal','on'],['relation:1','on']]);
  }}}};
  const q=await askSheetCheckContext(a,{skill:'command',stat:'fel'});
  assert.equal(calls,1);
  assert.equal(modifiersFor(a,q).value,20);
});

test('Fiction-only checks are optional, while the book toxin talent works in automatic poison saves',()=>{
  choose('homeWorld','Мир-кузница');
  assert.equal(modifiersFor(a,{skill:'commonLore',stat:'int',imperialCreed:true}).value,-10);
  choose('lureOfTheVoid','Избрание судьбой',{path:'xenophile'});
  assert.equal(modifiersFor(a,{stat:'wp',xenoArtifactOrPsy:true}).value,-5);
  assert.equal(modifiersFor(a,{skill:'charm',stat:'fel',xenoCulture:true}).value,10);
  choose('homeWorld','Мир смерти',{hardened:'Сопротивляемость (Токсины)'});
  assert.equal(modifiersFor(a,{stat:'t',purpose:'poisonResistance'}).value,10);
});

test('Sheet rolls are immediate without a relevant owned condition; a matching owner sees one compact prompt',async()=>{
  choose('homeWorld','Имперский мир');
  let calls=0;
  foundry.applications={api:{DialogV2:{input:async({content})=>{calls++;assert.match(content,/Параноик/);return new Map([['origin:formal','on']]);}}}};
  assert.deepEqual(await askSheetCheckContext(a,{stat:'ag'}),{stat:'ag'});
  assert.equal(calls,0);
  choose('homeWorld','Мир смерти');
  const query=await askSheetCheckContext(a,{skill:'charm',stat:'fel'});
  assert.equal(calls,1);
  assert.equal(query.formal,true);
  assert.equal(modifiersFor(a,query).value,-10);
});

test('Voidborn natural 9 keeps a spent Fate point; burning does not use that rule',async()=>{
  choose('homeWorld','Пустота');
  a.system.fate={value:3,max:3};
  Roll.prototype.toMessage=async()=>{};
  queue.push(9);
  await useFate(a);
  assert.equal(a.system.fate.value,3);
  queue.push(8);
  await useFate(a);
  assert.equal(a.system.fate.value,2);
});
