import test from 'node:test';
import assert from 'node:assert/strict';
import {ensureFolder,removeIfEmpty,PATHS,sortExisting} from '../core/folders.mjs';

function world(){
  const folders=[];let n=0;
  const mk=d=>{const f={id:'f'+(++n),...d,async delete(){folders.splice(folders.indexOf(f),1);}};folders.push(f);return f;};
  const doc=(o)=>({...o,async update(u){Object.assign(this,u);}});
  globalThis.Folder={create:async d=>mk(d)};
  const actors=[doc({id:'h1',type:'npc',folder:null,flags:{koronus:{relationHero:{jid:'j1'}}}}),doc({id:'u1',type:'unit',folder:null,flags:{}}),doc({id:'pc',type:'acolyte',folder:null,flags:{}})];
  const journal=[doc({id:'j1',name:'Дом Вейл',folder:null,flags:{koronus:{kind:'dynasty',data:{crewActorIds:[]}}},getFlag(s,k){return this.flags.koronus[k];}})];
  const scenes=[doc({id:'s1',name:'Бой: Ржавь · ход 3',folder:null,flags:{koronus:{battleSetup:{}}},tokens:[{actorId:'u1'},{actorId:'pc'}]}),doc({id:'m',name:'Карта',folder:null,flags:{koronus:{strategy:{}}},tokens:[]})];
  globalThis.game={user:{isGM:true},folders:Object.assign(folders,{contents:folders}),actors:{contents:actors,get:id=>actors.find(a=>a.id===id)},journal:{contents:journal,get:id=>journal.find(j=>j.id===id)},scenes:{contents:scenes}};
  return {folders,actors,journal,scenes};
}
test('папки: вложенность без дублей, пустая папка боя удаляется',async()=>{
  const w=world();const a=await ensureFolder('Actor',PATHS.groundBattle('Бой 1')),b=await ensureFolder('Actor',PATHS.groundBattle('Бой 1'));
  assert.equal(a.id,b.id);assert.equal(w.folders.length,3);
  await ensureFolder('Actor',PATHS.spaceBattle('Бой 1'));assert.equal(w.folders.filter(f=>f.name==='Коронус').length,1,'один корень');
  await removeIfEmpty('Actor',PATHS.groundBattle('Бой 1'));assert.ok(!w.folders.some(f=>f.id===a.id));
});
test('раскладка уже созданного: герой фракции, отряды боя, журналы, сцены; персонажи игроков не трогаются',async()=>{
  const w=world();const n=await sortExisting();
  const path=id=>{const out=[];let f=w.folders.find(x=>x.id===id);while(f){out.unshift(f.name);f=w.folders.find(x=>x.id===f.folder);}return out.join(' / ');};
  assert.equal(path(w.actors[0].folder),'Коронус / Фракции / Дом Вейл / Герои');
  assert.equal(path(w.actors[1].folder),'Коронус / Наземные бои / Бой: Ржавь · ход 3');
  assert.equal(w.actors[2].folder,null,'лист игрока остаётся');
  assert.equal(path(w.journal[0].folder),'Коронус / Фракции');
  assert.equal(path(w.scenes[0].folder),'Коронус / Бои');assert.equal(path(w.scenes[1].folder),'Коронус / Стратегические карты');
  assert.equal(n,5);
});
