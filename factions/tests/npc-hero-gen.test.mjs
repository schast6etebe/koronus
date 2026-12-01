import test from 'node:test';
import assert from 'node:assert/strict';
import {rollNpcHero,roleSkills,skillPatch,skillStat,PORTRAITS,NAMES} from '../scripts/npc-hero-gen.mjs';
import {RELATION_HEROES} from '../scripts/relations.mjs';
import {explorer} from '../../core/catalog.mjs';
import fs from 'node:fs';

const seq=vals=>{let i=0;return ()=>vals[i++%vals.length];};
test('у каждого героя отношений есть имя, портрет, навыки роли',()=>{
  for(const [type,h] of Object.entries(RELATION_HEROES)){
    assert.ok(NAMES[type],`имена: ${type}`);assert.ok(PORTRAITS[type],`портреты: ${type}`);
    for(const p of PORTRAITS[type])assert.ok(fs.existsSync(p.replace('systems/koronus/','')),p);
    assert.ok(roleSkills(h.role).length>0,`навыки: ${type}`);
    for(const k of roleSkills(h.role))assert.ok(skillStat(k),`характеристика навыка ${k}`);
  }
});
test('случайность: разные броски — разные листы; границы',()=>{
  const lo=rollNpcHero('missionary',{rand:()=>0}),hi=rollNpcHero('missionary',{rand:()=>0.999});
  assert.equal(lo.characteristics.agility.base,27);assert.equal(hi.characteristics.agility.base,45);
  for(const s of lo.keyStats)assert.ok(lo.characteristics[{ws:'weaponSkill',bs:'ballisticSkill',s:'strength',t:'toughness',ag:'agility',int:'intelligence',per:'perception',wp:'willpower',fel:'fellowship'}[s]].base>=37,'ключевая +10');
  assert.ok(lo.keyStats.length<=3);
  assert.equal(lo.fate,1);assert.equal(hi.fate,3);
  assert.equal(lo.wounds,2*Math.floor(lo.characteristics.toughness.base/10)+1);
  const names=new Set(Array.from({length:40},()=>rollNpcHero('missionary').name));assert.ok(names.size>5,'имена разные');
  const ws=new Set(Array.from({length:40},()=>rollNpcHero('arbitrator').characteristics.weaponSkill.base));assert.ok(ws.size>5,'характеристики разные');
  const ast=rollNpcHero('astartesHero',{rand:()=>0});assert.equal(ast.characteristics.strength.base,42);assert.ok(ast.wounds>=16);
});
test('навыки ложатся в схему листа',()=>{
  const sk=explorer().skills,h=rollNpcHero('krootScout',{rand:seq([0.1,0.5,0.9])}),p=skillPatch(h.skills,sk);
  for(const k of Object.keys(p))assert.ok(sk[k],`навык ${k} есть в листе`);
  assert.ok(Object.values(p).every(v=>v.advance>=1||Object.values(v.specialities)[0].taken));
});
