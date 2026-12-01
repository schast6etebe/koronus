import test from 'node:test';
import assert from 'node:assert/strict';
import {armyCard,branchOf,transferUnits,editUnit,transferView} from '../scripts/army-view.mjs';
import {unitName} from '../scripts/unit-names.mjs';
import * as G from '../scripts/ground.mjs';
import {computePower,computeArmor,maxMorale,currentMorale,unitBaseArmor} from '../../battle/scripts/rules.mjs';
import {templatesForFaction} from '../../battle/scripts/roster.mjs';

const U=(id,kind,extra={})=>({id,name:id,kind,hp:10,maxHp:10,quality:40,img:`${id}.webp`,status:'active',...extra});
const army=(o={})=>({id:'a1',name:'Армия',hex:5,units:[],order:{type:'hold',path:[]},...o});

test('счётчики родов войск, ХП и мораль в процентах', ()=>{
  const a=army({units:[U('i1','infantry'),U('i2','heavyInfantry',{hp:5}),U('t1','mediumTank'),U('art','artillery'),U('f','other',{air:true}),U('dead','infantry',{hp:0,status:'destroyed'})]});
  const c=armyCard(a,null);
  assert.deepEqual(c.counts,{infantry:2,vehicles:1,artillery:1,air:1});
  assert.equal(c.size,5);
  assert.equal(c.hpPct,Math.round(45/60*100));
  assert.ok(c.moralePct>0&&c.moralePct<100);
  assert.equal(branchOf({kind:'lightVehicle'}),'vehicles');
});

test('командир: герой с разрешением, иначе один и тот же случайный отряд', ()=>{
  const a=army({units:[U('x','infantry'),U('y','infantry')],commanderActorId:'act'});
  const hero=armyCard(a,null,{actorInfo:()=>({name:'Лорд',img:'l.webp',canCommand:true})});
  assert.deepEqual(hero.commander,{name:'Лорд',img:'l.webp',hero:true});
  const noRight=armyCard(a,null,{actorInfo:()=>({name:'Лорд',img:'l.webp',canCommand:false})});
  assert.equal(noRight.commander.hero,false);
  assert.ok(['x','y'].includes(noRight.commander.name));
  assert.equal(armyCard(a,null).commander.name,armyCard(a,null).commander.name);
});

test('переброска между армиями одного гекса, в новую армию и в резерв', ()=>{
  const mk=()=>[army({id:'a',units:[U('1','infantry'),U('2','infantry')]}),army({id:'b',units:[U('3','infantry')]}),army({id:'far',hex:9,units:[U('4','infantry')]})];
  let arm=mk();transferUnits(arm,{hex:5,unitIds:['1'],to:'b'});
  assert.deepEqual(arm.find(a=>a.id==='b').units.map(u=>u.id),['3','1']);
  arm=mk();const r=transferUnits(arm,{hex:5,unitIds:['1','3'],to:'new',name:'Резерв фронта',newArmy:o=>({id:'n',...o})});
  assert.equal(arm.find(a=>a.id==='n').units.length,2);assert.equal(arm.find(a=>a.id==='n').name,'Резерв фронта');
  arm=mk();const back=transferUnits(arm,{hex:5,unitIds:['2'],to:'reserve'});assert.equal(back.toReserve[0].id,'2');
  assert.throws(()=>transferUnits(mk(),{hex:5,unitIds:['1'],to:'far'}),/том же гексе/);
  assert.throws(()=>transferUnits(mk(),{hex:5,unitIds:['4'],to:'a'}),/не найдены/);
  const eng=mk();eng[0].engaged='battle';assert.throws(()=>transferUnits(eng,{hex:5,unitIds:['1'],to:'b'}),/в бою/);
});

test('шестерёнка: игрок меняет только имя, ведущий — всё с пересчётом', ()=>{
  const u=U('u','infantry',{basePower:4,equipment:'medium',technology:'imperial',weapon:{name:'Автоган',range:5,penetration:0,bonus:0}});
  const p=editUnit(u,{name:'Новое имя',maxHp:99},{isGM:false});
  assert.equal(p.name,'Новое имя');assert.equal(p.maxHp,10);
  const g=editUnit(u,{maxHp:20,hp:25,basePower:6,equipment:'heavy',moraleBonus:3,features:'Стойкие\nВетераны',weapon:{range:8}},{isGM:true,computePower,computeArmor:unitBaseArmor});
  assert.equal(g.maxHp,20);assert.equal(g.hp,20,'ХП не выше нового максимума');
  assert.equal(g.power,computePower(6,'heavy','imperial'));assert.equal(g.armor,0,'пехота: броня из снаряжения, своей нет');
  assert.deepEqual(g.features,['Стойкие','Ветераны']);assert.equal(g.weapon.range,8);assert.equal(g.weapon.name,'Автоган');
  assert.equal(editUnit(u,{hp:50},{isGM:true}).hp,10);
});

test('поправка максимальной морали двигает максимум и текущую мораль', ()=>{
  assert.equal(maxMorale(40,10,5),maxMorale(40,10)+5);
  assert.equal(currentMorale(40,10,10,0,5),currentMorale(40,10,10)+5);
});

test('автоимя: два слова и фракция, без повторов', ()=>{
  const seq=[0,0,0,0,0.5,0.5];let i=0;const rng=()=>seq[i++%seq.length];
  const taken=new Set();const a=unitName({name:'Дом Валенс'},taken,rng);taken.add(a);const b=unitName({name:'Дом Валенс'},taken,rng);
  assert.match(a,/^«\S+ \S+» · Дом Валенс$/);assert.notEqual(a,b);
  assert.match(unitName({factionType:'orks',name:'Вааагх'},new Set(),()=>0),/«Злые зубы»/);
});

test('отряды из проекта получают имена и списки проекта', ()=>{
  const data={name:'Дом Валенс',barracks:{}};const t=templatesForFaction('rt1').find(x=>!x.relation);
  const d=G.createDesign(data,{templateId:t.id,isGM:true});G.updateDesign(data,d.id,{features:'Стойкие',gear:['Плащи']},{isGM:true});
  const e=G.addToRoster(data,d.id);const {units}=G.addUnits(data,e.id,3,{isGM:true});
  assert.equal(new Set(units.map(u=>u.name)).size,3);assert.ok(units.every(u=>u.name.includes('Дом Валенс')&&u.designName===d.name));
  assert.deepEqual(units[0].features,['Стойкие']);assert.deepEqual(units[0].gear,['Плащи']);
});

test('отряды чужих фракций в выборе шаблона — только по отношениям, и у ведущего', ()=>{
  const ids=G.templateChoices({barracks:{}},{isGM:true}).map(t=>t.id);
  assert.ok(!ids.some(id=>id.startsWith('rel-')),'без отношений чужих нет');
  const open=G.templateChoices({barracks:{},relations:{tau:{level:3}}},{isGM:true}).map(t=>t.id);
  assert.ok(open.some(id=>id.startsWith('rel-tau')));
});

test('страница переброски: группы по гексу, резерв только у своей базы', ()=>{
  const map={grid:{cols:4,rows:4},regions:[{id:'r1',name:'Столица',owner:'j',building:'base',capital:5,hexes:[5]},{id:'r2',name:'Пустошь',owner:'',capital:9,hexes:[9]}],regionOf:{}};
  const strategy={s:{armies:[army({id:'a',units:[U('1','infantry')]}),army({id:'b',units:[U('2','infantry')]}),army({id:'c',hex:9,units:[U('3','infantry')]})]}};
  const v=transferView(strategy,{id:'s',map},{jid:'j',reserve:[{designId:'d',name:'x',designName:'Гвардия'},{designId:'d',name:'y',designName:'Гвардия'}]});
  assert.equal(v.length,2);
  const g5=v.find(g=>g.hex===5);assert.equal(g5.armies.length,2);
  assert.equal(typeof g5.base,'boolean');
});
