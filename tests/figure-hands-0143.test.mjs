import test from 'node:test';
import assert from 'node:assert/strict';
import {figureModel,figureChips,placeHeld} from '../defenses/figure-model.mjs';
import {equipmentMarks} from '../defenses/effect-marks.mjs';

const gun=(extra={})=>({name:'Болтер',kind:'ranged',equipped:true,carried:true,ammo:18,ammoMax:30,hands:2,...extra});
const sword=(extra={})=>({name:'Меч',kind:'melee',equipped:true,carried:true,hands:1,...extra});

test('built-in weapons (natural, implant, mounted) never occupy a hand and do not push real weapons out',()=>{
  const claws={name:'Природное оружие · когти',kind:'melee',equipped:true,carried:true,heldHand:'rightArm',hands:0,source:'природное'};
  const implant={name:'Имплант-клинок',kind:'melee',equipped:true,carried:true,hands:0,source:'имплантат'};
  const p=placeHeld([claws,implant,sword({heldHand:'rightArm'})]);
  assert.equal(p.hands.rightArm.name,'Меч');assert.equal(p.hands.leftArm,null);
  assert.deepEqual(p.builtin.map(w=>w.name),['Природное оружие · когти','Имплант-клинок']);
  assert.deepEqual(p.builtin.map(w=>w.source),['природное','имплантат']);
});

test('a two-handed weapon holds both hands and shows as one row',()=>{
  const m=figureModel({zones:[],weapons:[gun()]});
  assert.equal(m.hands.rightArm.name,'Болтер');assert.equal(m.hands.leftArm.shared,true);assert.equal(m.hands.rightArm.twoHanded,true);
  const html=figureChips(m);
  assert.equal((html.match(/kor-fig-hand-name/g)||[]).length,1);assert.match(html,/обе руки/);
});

test('one-handed weapons in separate hands keep their placement and chips show both rows',()=>{
  const m=figureModel({zones:[],weapons:[sword({heldHand:'leftArm'}),{...sword(),name:'Пистолет',kind:'ranged',ammo:5,ammoMax:10,heldHand:'rightArm'}]});
  assert.equal(m.hands.leftArm.name,'Меч');assert.equal(m.hands.rightArm.name,'Пистолет');
  assert.equal((figureChips(m).match(/kor-fig-hand-name/g)||[]).length,2);
});

test('built-in row is listed under the hands and hides the fake 9999 ammo',()=>{
  const m=figureModel({zones:[],weapons:[{name:'Едкая желчь',kind:'ranged',equipped:true,carried:true,ammo:9999,ammoMax:9999,hands:0,source:'природное'}]});
  assert.deepEqual(m.hands,{rightArm:null,leftArm:null});assert.equal(m.builtin.length,1);
  const html=figureChips(m);
  assert.match(html,/kor-fig-builtin/);assert.match(html,/природное/);assert.ok(!html.includes('9999'));
});

test('weapons without a hands field behave as before (one hand, first free)',()=>{
  const p=placeHeld([{name:'А',kind:'ranged',equipped:true},{name:'Б',kind:'melee',equipped:true},{name:'В',kind:'melee',equipped:true}]);
  assert.equal(p.hands.rightArm.name,'А');assert.equal(p.hands.leftArm.name,'Б');assert.deepEqual(p.builtin,[]);
});

test('equipment marks: built-in weapons get no hand mark, two-handed marks both arms',()=>{
  const claws={name:'Когти',kind:'melee',equipped:true,carried:true,hands:0};
  const marks=equipmentMarks({weapons:[claws,gun()]});
  const items=marks.items.filter(i=>i.kind==='weapon'||i.group==='weapon'||i.name==='Болтер'||i.name==='Когти');
  assert.ok(!items.some(i=>i.name==='Когти'),'встроенное оружие не должно получать значок в руке');
  const bolter=marks.items.find(i=>i.name==='Болтер');
  assert.ok(bolter);assert.deepEqual([...bolter.zones].sort(),['leftArm','rightArm']);
});
