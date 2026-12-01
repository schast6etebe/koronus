import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {HULLS,createDesign} from '../scripts/ships.mjs';
import {hullCards,hullGroups} from '../scripts/shipyard-view.mjs';
import {RELATION_ROSTER,AUX_ROSTER} from '../../battle/scripts/roster.mjs';
const file=p=>new URL('../../'+p.replace('systems/koronus/',''),import.meta.url);
test('картинки есть у всех 61 корпуса, и файлы на месте',()=>{
  const withImg=HULLS.filter(h=>h.img);
  assert.equal(withImg.length,61);
  for(const h of withImg)assert.ok(fs.existsSync(file(h.img)),h.id);
  assert.deepEqual(HULLS.filter(h=>!h.img).map(h=>h.id),[]);
});
test('новый проект корабля получает картинку корпуса',()=>{
  const d=createDesign({},{hullId:'sword'});assert.match(d.img,/hulls\/sword\.webp$/);
});
test('шаблоны корпусов разбиты на разделы: игроку — классы, ведущему ещё и противники',()=>{
  const player=hullGroups(hullCards({isGM:false}));
  assert.ok(player.every(g=>g.id.startsWith('class-')));
  assert.equal(player.reduce((n,g)=>n+g.count,0),hullCards({isGM:false}).length);
  const gm=hullGroups(hullCards({isGM:true}));
  assert.ok(gm.some(g=>g.label==='Противник · Орки'));
  assert.ok(gm.flatMap(g=>g.items).every(h=>h.search.includes(h.name.toLowerCase())));
});
test('жетоны союзных отрядов установлены',()=>{
  const real=[...RELATION_ROSTER,...AUX_ROSTER].filter(u=>u.img.includes('/relations/')||u.img.includes('/art/tokens/'));
  assert.ok(real.length>=29,String(real.length));
  for(const u of real)assert.ok(fs.existsSync(file(u.img)),u.id);
});

test('единый стиль: все пути на art/tokens существуют (ростер, герои, спутники, роли)',async()=>{
  const {ALL_ROSTER}=await import('../../battle/scripts/roster.mjs');
  const {PORTRAITS}=await import('../scripts/npc-hero-gen.mjs');
  const {COMPANIONS}=await import('../../character/companions.mjs');
  const {ROLES,roleImage}=await import('../../strategy/heroes.mjs');
  const paths=[...ALL_ROSTER.map(u=>u.img),...Object.values(PORTRAITS).flat(),...Object.values(COMPANIONS).map(c=>c.img),...Object.keys(ROLES).map(roleImage).filter(Boolean)].filter(p=>p.includes('/art/tokens/'));
  assert.ok(paths.length>=60,String(paths.length));
  for(const p of paths)assert.ok(fs.existsSync(file(p)),p);
  for(const k of ['torpedo','fury','starhawk','shark'])assert.ok(fs.existsSync(file(`systems/koronus/space/assets/ordnance/${k}.webp`)),k);
});

test('значки сторон и родов войск в едином стиле на месте',()=>{
  for(const p of ['factions/rt1','factions/rt2','factions/rt3','factions/neutral','units/infantry','units/vehicle','units/artillery','squad'])assert.ok(fs.existsSync(file(`systems/koronus/battle/assets/${p}.webp`)),p);
});
