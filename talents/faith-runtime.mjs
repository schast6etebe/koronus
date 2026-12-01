// Исполнение талантов за очко судьбы на стороне ведущего.
import {registerFeatureAction,createEventLog,spendAction} from '../weapons/runtime.mjs';
import {canAct} from '../weapons/states.mjs';
import {payFate} from '../combat/fate.mjs';
import {useFateTalent,faithWard,wrathReady} from './faith.mjs';
import {actorDocument} from '../play/narrative.mjs';
import {channelForce} from '../weapons/force.mjs';

const tokenDoc=async uuid=>uuid?await fromUuid(uuid):null;
/** Отбросить токен цели от источника на metres по прямой (останавливаясь у края сцены). */
async function pushToken(source,target,metres){
  if(!source||!target||source.parent?.id!==target.parent?.id)return;
  const scene=target.parent,g=scene.grid?.size||100,d=scene.grid?.distance||1,px=metres/d*g;
  const dx=target.x-source.x,dy=target.y-source.y,len=Math.hypot(dx,dy)||1;
  const clamp=(v,max)=>Math.max(0,Math.min(max,v));
  const x=clamp(Math.round((target.x+dx/len*px)/g)*g,(scene.width||target.x+px)-g),y=clamp(Math.round((target.y+dy/len*px)/g)*g,(scene.height||target.y+px)-g);
  await target.update({x,y});
}
export async function fateTalent(actor,c,event,author){
  const log=createEventLog();
  const targets=[];for(const uuid of [...new Set(c.targets||[])]){const t=await actorDocument(uuid);if(t)targets.push(t);}
  const tokens={source:await tokenDoc(c.source),target:await tokenDoc(c.target)};
  if(c.id==='purge'){
    canAct(actor);
    await spendAction(actor,1,false,false,false,'Очисти нечестивца');
  }
  const {featureCheck}=await import('../features/runtime.mjs');
  return useFateTalent(actor,c.id,{
    log,targets,tokens,
    spendFate:(a,{burn})=>payFate(a,{burn,log}),
    check:(a,stat,modifier,label)=>featureCheck(a,{stat,purpose:'purgeUnclean'},log,{modifier,label}),
    roll:f=>log.roll(f),
    push:pushToken,
  });
}
registerFeatureAction('talent:fate',fateTalent,{preflight:()=>{}});
registerFeatureAction('weapon:forceChannel',(actor,c,event)=>channelForce(actor,c,event),{preflight:()=>{}});

// «Чистая вера»: на сцене персонаж не получает безумия и порчи.
globalThis.Hooks?.on?.('preUpdateActor',(actor,changes)=>{
  const ward=faithWard(actor);if(!ward)return;
  const blocked=[];
  for(const key of ['insanity','corruption']){
    if(!ward[key])continue;
    const path='system.'+key,flat=Object.hasOwn(changes,path),next=flat?changes[path]:foundry.utils.getProperty(changes,path);
    if(next!=null&&Number(next)>(Number(actor.system[key])||0)){const keep=Number(actor.system[key])||0;if(flat)changes[path]=keep;else foundry.utils.setProperty(changes,path,keep);blocked.push(key==='insanity'?'безумия':'порчи');}
  }
  if(blocked.length&&game.user?.isGM)ChatMessage.create({speaker:ChatMessage.getSpeaker({actor}),content:`${ward.source}: ${actor.name} не получает ${blocked.join(' и ')} до конца сцены.`});
});
export {wrathReady};
