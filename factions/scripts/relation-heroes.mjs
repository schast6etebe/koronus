// Герои, открытые отношениями: отдельные листы (NPC) в экипаже династии.
// Показатели — заготовка: ведущий уточняет их в листе героя.
import {RELATION_HEROES,heroLimit,FACTION_BY_KEY} from './relations.mjs';

import {rollNpcHero,skillPatch} from './npc-hero-gen.mjs';
import {explorer} from '../../core/catalog.mjs';
export async function hireRelationHero(doc,data,type,{price=0}={}){
  const h=RELATION_HEROES[type];if(!h)throw new Error('Неизвестный герой.');
  const have=game.actors.filter(a=>a.getFlag('koronus','relationHero')?.type===type&&a.getFlag('koronus','relationHero')?.jid===doc.id).length;
  const lim=heroLimit(data,type);
  if(lim<=have)throw new Error(lim?`Лимит героев «${h.label}»: ${lim}.`:`Нужны отношения ${FACTION_BY_KEY[h.faction].name} не ниже +${h.level}.`);
  if(h.price){const cost=Math.max(0,Number(price)||0),have=Number(data.resources?.supplyPoints)||0;
    if(cost>have)throw new Error(`Нужно ${cost} очков снабжения, у фракции ${have}.`);
    data.resources={...(data.resources||{}),supplyPoints:Math.round((have-cost)*100)/100};}
  const gen=rollNpcHero(type,{role:h.role||type});
  const schemaSkills=explorer().skills;
  const ownership={default:0,...Object.fromEntries((data.userIds||[]).map(id=>[id,3]))};
  const {ensureFolder,PATHS}=await import('../../core/folders.mjs'),folder=await ensureFolder('Actor',PATHS.factionHeroes(doc.name));
  const [actor]=await Actor.createDocuments([{name:`${gen.name} · ${h.label}`,type:'npc',img:gen.img,folder:folder?.id,ownership,
    prototypeToken:{name:gen.name,texture:{src:gen.img}},
    system:{characteristics:gen.characteristics,skills:skillPatch(gen.skills,schemaSkills),wounds:{value:gen.wounds,max:gen.wounds},fatigue:{value:0},fate:{value:gen.fate,max:gen.fate},
      bio:{notes:`${h.label} (${FACTION_BY_KEY[h.faction].name}, отношения с +${h.level}). Лист создан случайно: характеristики по роли (ключевые: ${gen.keyStats.join(', ')}), навыки действий роли, раны и судьба по броску; снаряжение — у ведущего. На стратегической карте только этот герой может выполнять роль «${h.label}».`}},
    flags:{koronus:{relationHero:{type,faction:h.faction,jid:doc.id}}}}]);
  data.crewActorIds=[...new Set([...(data.crewActorIds||[]),actor.id])];
  await ChatMessage.create({speaker:{alias:doc.name},content:`<p>Нанят герой: <b>${actor.name}</b>. Лист создан в папке «Коронус / Фракции / ${foundry.utils.escapeHTML(doc.name)} / Герои», записан в экипаж.</p>`});
  return actor;
}

/** Предательство (связи с Хаосом): Космодесант −3, отряды, корабли и брат-космодесантник уходят. Мутирует data и флаг 'strategy' журнала. */
export async function astartesBetrayal(doc,data){
  const {isAstartesUnit}=await import('./relations.mjs'),G=await import('./ground.mjs'),{HULL_BY_ID}=await import('./ships.mjs');
  const lines=[];data.relations={...(data.relations||{}),astartes:{...(data.relations?.astartes||{}),level:-3}};
  const r=G.dropAstartesReserve(data);if(r)lines.push(`Из резерва ушли отряды ордена: ${r}.`);
  const y=data.shipyard;if(y){const ids=new Set((y.designs||[]).filter(d=>HULL_BY_ID[d.hullId]?.relation?.faction==='astartes').map(d=>d.id));
    const gone=(y.ships||[]).filter(s=>ids.has(s.designId));y.ships=(y.ships||[]).filter(s=>!ids.has(s.designId));
    for(const e of y.roster||[])if(ids.has(e.designId)&&e.count){e.log=[{at:new Date().toISOString(),delta:-e.count,reason:'Орден отозвал корабли',by:'Космодесант',cost:0},...(e.log||[])].slice(0,50);e.count=0;}
    if(gone.length)lines.push(`Корабли ордена ушли: ${gone.map(s=>s.name).join(', ')}.`);}
  const heroes=game.actors.filter(a=>a.getFlag('koronus','relationHero')?.type==='astartesHero'&&a.getFlag('koronus','relationHero')?.jid===doc.id).map(a=>a.id);
  if(heroes.length){data.crewActorIds=(data.crewActorIds||[]).filter(id=>!heroes.includes(id));lines.push('Брат-космодесантник покинул династию.');}
  const all=foundry.utils.deepClone(doc.getFlag('koronus','strategy')||{});let n=0;
  for(const f of Object.values(all)){for(const a of f?.armies||[]){const before=(a.units||[]).length;a.units=(a.units||[]).filter(u=>!isAstartesUnit(u));n+=before-a.units.length;}
    if(f?.heroes)f.heroes=f.heroes.filter(h=>h.role!=='astartesHero'&&!heroes.includes(h.actorId));}
  if(n)lines.push(`Из армий ушли отряды ордена: ${n}.`);
  await doc.setFlag('koronus','strategy',all);
  return lines;
}
