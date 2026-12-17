import test from 'node:test';
import assert from 'node:assert/strict';
import {explorer} from '../core/catalog.mjs';
globalThis.foundry={utils:{randomID:()=>'1',setProperty(){}}};
globalThis.game={settings:{settings:new Map(),get:()=>undefined}};
globalThis.Hooks={once(){},on(){}};
const {OW_ROW_DATA,OW_REGIMENT_NOTES,regimentRowEffects,regimentBranches}=await import('../origins/only-war-regiment.mjs');
const {owBranches,owPowerCheck}=await import('../origins/only-war-careers.mjs');
const {originEffects}=await import('../origins/catalog.mjs');
const {talents}=await import('../core/talents.mjs');
const {POWERS}=await import('../psychic/catalog.mjs');
const sys=explorer(),names=new Set(talents.map(t=>t.name.toLowerCase()));
test('все умения и таланты строк полка существуют в системе',()=>{
  for(const [key,rows] of Object.entries(OW_ROW_DATA))for(const [name,d] of Object.entries(rows)){
    for(const sk of d.skills||[]){const [a,b]=sk.split('.');assert.ok(b?sys.skills[a]?.specialities?.[b]:sys.skills[a],`${name}: ${sk}`);}
    for(const t of d.talents||[]){const base=t.replace(/\s*\(.*\)$/,'').toLowerCase();assert.ok(names.has(base)||/^(автостабилизация|коренастое|неуклюжий|но там темно!|размер|сверхъестественная|имплантаты механикус)/i.test(t),`${name}: ${t}`);}
    for(const f of d.features||[])assert.ok(OW_REGIMENT_NOTES[f],`${name}: нет описания «${f}»`);
    for(const c of d.choices||[])if(c.id==='talent')for(const [v] of c.options){const base=v.replace(/\s*\(.*\)$/,'').toLowerCase();assert.ok(names.has(base),`${name}: ${v}`);}
  }
});
test('огринский мир, мир ратлингов, недостатки',()=>{
  const o=regimentRowEffects('owHome','Огринский мир',{st1:'t',talent:'Железная челюсть'});
  assert.deepEqual(o.stats,{s:10,t:13,ag:-10,int:-15});assert.equal(o.wounds,15);assert.ok(o.talents.includes('Неуклюжий'));
  const r=regimentRowEffects('owHome','Мир ратлингов',{st1:'per',skill:'concealment'});assert.equal(r.stats.per,13);assert.ok(r.skills.includes('concealment'));
  assert.ok(regimentRowEffects('owDrawback','Приговоренные',{talent:'Паранойя'}).talents.includes('Паранойя'));
  assert.deepEqual(regimentBranches('owEquipment','Кибернетические улучшения').map(b=>b.id),['cy','cy1','cy2']);
});
test('психосилы псайкера: до 400 ОО, без повторов; импланты техножреца',()=>{
  const a={system:{bio:{originPath:{career:{value:'Санкционированный псайкер'}}}},getFlag(){return undefined;}};
  assert.equal(owBranches(a).filter(b=>/^pw/.test(b.id)).length,4);
  const cheap=POWERS.filter(p=>p.discipline==='telepathy'&&p.cost===200).slice(0,3).map(p=>p.id);
  assert.ok(owPowerCheck({pw1:cheap[0],pw2:cheap[1],pw3:cheap[2]},POWERS).over);
  assert.ok(owPowerCheck({pw1:cheap[0],pw2:cheap[0]},POWERS).duplicate);
  const t={system:{bio:{originPath:{career:{value:'Техножрец-машиновед'}}}},getFlag(){return undefined;}};
  assert.ok(owBranches(t).some(b=>b.id==='implant2'));
});
