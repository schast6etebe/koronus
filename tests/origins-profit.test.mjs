import test from 'node:test';
import assert from 'node:assert/strict';
import {originProfitBonus,dynastyOriginProfit} from '../origins/profit.mjs';
function actor(home,lure,path,trial){
  return {system:{bio:{originPath:{homeWorld:{value:home},lureOfTheVoid:{value:lure},trialsAndTravails:{value:trial}}}},getFlag(ns,key){return key==='originSelections'?{lureOfTheVoid:{path}}:null}};
}
test('dynasty profit sums each linked character once and reverses on origin change',()=>{
  const a=actor('Аристократия','Зов долга','dynasty','');
  const b=actor('Мир-улей','','','Бедствие');
  const actors=new Map([['a',a],['b',b]]);
  const data={leaderActorId:'a',crewActorIds:['a','b'],resources:{profitFactor:40}};
  assert.equal(originProfitBonus(a),2);
  assert.equal(dynastyOriginProfit(data,id=>actors.get(id)),1);
  b.system.bio.originPath.trialsAndTravails.value='Вендетта';
  assert.equal(dynastyOriginProfit(data,id=>actors.get(id)),2);
  a.system.bio.originPath.homeWorld.value='Имперский мир';
  assert.equal(dynastyOriginProfit(data,id=>actors.get(id)),1);
});
