import test from 'node:test';
import assert from 'node:assert/strict';
import {CONNECTIONS,connection,RELATION_EFFECTS,supplyPercent,mechRepairMult} from '../scripts/relations.mjs';
import {surveyTurns,buildPlan,SURVEY_TURNS} from '../../strategy/relation-effects.mjs';
import {connectionBattleUnit,mechMapHp} from '../../battle/scripts/mechanicus.mjs';
import {makeUnit} from '../../battle/scripts/rules.mjs';
const d=(key,level)=>({relations:{[key]:{level}}});

test('connections: every one has a scaled effect at each level',()=>{
  const keys=['navigators','psykers','sororitas','nobility','rogueTraders','merchants','voidborn','scholars','commoners','underworld','mercenaries','renegades','pirates','middleClass','hivers'];
  assert.deepEqual(Object.keys(CONNECTIONS).sort(),[...keys].sort());
  for(const k of keys)for(const l of ['-3','-2','-1','1','2','3'])assert.ok(RELATION_EFFECTS[k][l]?.title&&RELATION_EFFECTS[k][l].text,`${k} ${l}`);
  assert.equal(connection(d('pirates',3),'pirates'),15);assert.equal(connection(d('pirates',-2),'pirates'),-10);assert.equal(connection({},'pirates'),0);
  assert.match(RELATION_EFFECTS.hivers['-2'].text,/^−10%/);
});

test('connections: supply, repair, survey, build',()=>{
  assert.equal(supplyPercent(d('nobility',2)).pct,6);assert.equal(supplyPercent(d('nobility',-1)).pct,-3);
  assert.ok(Math.abs(mechRepairMult(d('merchants',2))-0.8)<1e-9);assert.ok(Math.abs(mechRepairMult(d('merchants',-3))-1.3)<1e-9);
  assert.equal(surveyTurns(d('scholars',2)),SURVEY_TURNS-2);assert.equal(surveyTurns(d('scholars',3)),1);assert.equal(surveyTurns(d('scholars',-1)),SURVEY_TURNS+1);
  assert.equal(buildPlan(d('middleClass',3),'base').turns,1,'не меньше 1 хода');assert.equal(buildPlan(d('middleClass',-2),'base').turns,4);
  assert.equal(buildPlan(d('middleClass',2),'base',{quick:true}).turns,0,'быстрая постройка остаётся мгновенной');
});

test('connections: Sororitas morale and hive infantry HP in battle, back to map without bonus',()=>{
  const inf=makeUnit({kind:'infantry',maxHp:20,hp:20,omen:{label:'Гарнизон',moraleShift:0.1}});
  const b=connectionBattleUnit(inf,{morale:10,hivers:15});
  assert.ok(Math.abs(b.omen.moraleShift-0.2)<1e-9);assert.equal(b.omen.label,'Гарнизон');
  assert.equal(b.maxHp,23);assert.equal(b.hp,23);
  const again=makeUnit(b);assert.equal(again.mechHpBoost,b.mechHpBoost,'бонус переживает нормализацию');
  assert.deepEqual(mechMapHp(again.hp,again.maxHp,again.mechHpBoost),{hp:20,maxHp:20});
  const weak=connectionBattleUnit(inf,{hivers:-10});assert.equal(weak.maxHp,18);assert.deepEqual(mechMapHp(18,18,weak.mechHpBoost),{hp:20,maxHp:20});
  const tank=connectionBattleUnit(makeUnit({kind:'mediumTank',maxHp:40}),{hivers:15});assert.equal(tank.maxHp,40,'технику Ульевики не усиливают');
  assert.equal(connectionBattleUnit(inf,{morale:-5}).omen.moraleShift,0.05);
});
