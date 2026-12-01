import {test} from 'node:test';
import assert from 'node:assert/strict';
import {equipmentMarks,figureWithMarks,describeEffect,layoutMarks} from '../defenses/effect-marks.mjs';
test('marks map worn equipment effects to body zones, inactive grey, globals listed',()=>{
  const m=equipmentMarks({
    effects:[{type:'vision',mode:'night',source:'item:1',sourceName:'Фотовизор'},{type:'modifier',stat:'ag',value:-20,source:'armorItem:a',sourceName:'Броненосец'},
      {type:'safeFall',source:'item:2',sourceName:'Гравишют'},{type:'protection',hazards:['газ'],source:'cyber:c',sourceName:'Лёгочный фильтр'},{type:'modifier',skill:'dodge',value:10,source:'talent:x',sourceName:'Талант'}],
    trace:[{source:'Респиратор',feature:'Респиратор',active:false,reason:'Выключено',effect:{type:'breathing'}}],
    gear:[{name:'Фотовизор',equipped:true},{name:'Гравишют',equipped:true},{name:'Респиратор',equipped:true},{name:'Талисман',equipped:true}],
    armor:[{name:'Флак-шлем',zones:['head'],rating:2,equipped:true}],
    implants:[{name:'Лёгочный фильтр',profileId:'lungFilter',status:'installed'},{name:'Бионическая рука',profileId:'bionicArm',location:'leftArm',status:'damaged'}],
    weapons:[{name:'Лазпистолет',kind:'ranged',equipped:true},{name:'Цепной меч',kind:'melee',equipped:true},{name:'Запасной',kind:'ranged',equipped:false}]});
  const by=n=>m.items.find(i=>i.name===n);
  assert.deepEqual(by('Фотовизор').zones,['head']);assert.ok(by('Фотовизор').active);
  assert.deepEqual(by('Гравишют').zones.sort(),['leftLeg','rightLeg']);
  assert.equal(by('Респиратор').active,false);assert.match(by('Респиратор').off[0],/Выключено/);
  assert.deepEqual(by('Лёгочный фильтр').zones,['body']);
  assert.equal(by('Талисман').lines[0],'без автоматического эффекта');
  assert.deepEqual(by('Лазпистолет').zones,['rightArm']);assert.deepEqual(by('Цепной меч').zones,['leftArm']);assert.ok(!by('Запасной'));
  assert.equal(m.global.length,1);assert.match(m.global[0].text,/Ловкость −?-?20/);
  assert.ok(!m.items.some(i=>i.name==='Талант'),'не снаряжение — не на фигурке');
  assert.match(describeEffect({type:'modifier',skill:'dodge',value:10}),/\+10/);
  const out=figureWithMarks('<svg></svg>',m);assert.match(out.figure,/kor-mark on/);assert.match(out.figure,/kor-mark off/);assert.match(out.legend,/Голова/);assert.match(out.legend,/Ноги/);
  assert.ok(layoutMarks(m.items).every(p=>p.x>0&&p.y>0));
});
