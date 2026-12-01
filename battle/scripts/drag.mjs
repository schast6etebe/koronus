// Foundry V14 passes movement as per-token waypoints on drop.
export function tacticalTokenClass(Base,{enabled,plan,preview,clear}){
 return class extends Base{
  _getDragWaypointPosition(current,changes,options){
   const destination=super._getDragWaypointPosition(current,changes,options);
   if(!enabled(this))return destination;
   const key=[destination.x,destination.y,destination.elevation].join('/');
   if(this._korDrag?.key!==key){
    const points=plan(this.document,destination);
    this._korDrag={key,points,destination};
    preview(this,points);
   }
   return {...destination,...this._korDrag.points.at(-1)};
  }
  findMovementPath(waypoints,options){
   const preview=this._korDrag;
   if(!preview||!enabled(this))return super.findMovementPath(waypoints,options);
   const end=waypoints.at(-1);
   const result=preview.points.map((p,i)=>({...waypoints[0],...end,...p,action:end.action||this.document.movementAction,snapped:true,explicit:i===0||i===preview.points.length-1}));
   return {result,promise:Promise.resolve(result),cancel(){}};
  }
  _prepareDragLeftDropUpdates(event){
   for(const context of Object.values(event.interactionData.contexts)){
    const token=context.token;
    if(!enabled(token)||!token._korDrag)continue;
    const points=plan(token.document,token._korDrag.destination);
    context.searchId++;
    context.search?.cancel();
    context.foundPath=points.map((p,i)=>({...context.origin,...context.destination,...p,action:context.destination.action||token.document.movementAction,snapped:true,explicit:i===points.length-1,checkpoint:i===points.length-1}));
   }
   return super._prepareDragLeftDropUpdates(event);
  }
  _finalizeDragLeft(event){
   const tokens=Object.values(event.interactionData.contexts||{}).map(c=>c.token);
   try{return super._finalizeDragLeft(event);}
   finally{for(const token of tokens)delete token._korDrag;delete this._korDrag;clear();}
  }
 };
}

