import {test} from 'node:test';
import assert from 'node:assert/strict';
import {selectedAttackTokens} from '../weapons/scene-context.mjs';

test('scene attack needs one selected target and the attacker token in that scene',()=>{
  const scene={id:'scene-1',tokens:[]};
  const otherScene={id:'scene-2',tokens:[]};
  const attacker={uuid:'Actor.attacker'};
  const targetActor={uuid:'Actor.target'};
  const source={uuid:'Scene.scene-1.Token.source',actor:attacker,parent:scene};
  const target={uuid:'Scene.scene-1.Token.target',actor:targetActor,parent:scene};
  scene.tokens.push(source,target);
  assert.deepEqual(selectedAttackTokens(attacker,new Set([{document:target}])),{source:source.uuid,target:target.uuid});
  assert.equal(selectedAttackTokens({uuid:'Actor.no-token'},new Set([{document:target}])),null);
  assert.equal(selectedAttackTokens(attacker,new Set()),null);
  assert.equal(selectedAttackTokens(attacker,new Set([target,source])),null);
  const distant={uuid:'Scene.scene-2.Token.distant',actor:targetActor,parent:otherScene};
  otherScene.tokens.push(distant);
  assert.equal(selectedAttackTokens(attacker,new Set([distant])),null);
});
