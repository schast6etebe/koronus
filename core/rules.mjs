export function test(rolled,target){
 const margin=Math.abs(target-rolled);
 return {rolled,target,margin,success:rolled<=target,degrees:Math.floor(margin/10)};
}
/** «успех, ступеней успеха: 2» / «провал, ступеней провала: 1» (0.116.0). */
export const outcome=r=>`${r.success?'успех':'провал'}, ступеней ${r.success?'успеха':'провала'}: ${r.degrees}`;
export function location(roll){
 const reversed=(roll%10)*10+Math.floor((roll%100)/10)||100;
 return reversed<=10?'head':reversed<=20?'rightArm':reversed<=30?'leftArm':reversed<=70?'body':reversed<=85?'rightLeg':'leftLeg';
}
export function burst(result,mode,rate){
 if(!result.success)return 0;
 const extra=mode==='auto'?result.degrees:mode==='semi'?Math.floor(result.degrees/2):0;
 return Math.min(rate,1+extra);
}
export function injury(damage,pen,armor,toughness){return Math.max(0,damage-Math.max(0,armor-pen)-toughness);}
export function colonyProfit(size,adjustment){return [0,1,2,3,4,6,8,10,12,14,18][size]+adjustment;}
export function shipVolley(result,strength,shields){
 const hits=result.success?Math.min(strength,1+result.degrees):0;
 return {hits,absorbed:Math.min(shields,hits),through:Math.max(0,hits-shields)};
}
export function focusStrength(rating,mode,push){
 if(mode==='fettered')return Math.ceil(rating/2);
 return rating+(mode==='push'?push:0);
}
export function phenomena(roll,mode){return mode==='push'||(mode==='unfettered'&&(roll===100||roll%11===0));}
export const zones={head:'Голова',rightArm:'Правая рука',leftArm:'Левая рука',body:'Корпус',rightLeg:'Правая нога',leftLeg:'Левая нога'};

