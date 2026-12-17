// Handlers must durably deduplicate by event identity before side effects.
// Failed or uncertain processing leaves the cursor unchanged.
export function createTeamEventConsumer({events,consumer='team-runtime',handlers}={}){
 if(!events||!(handlers instanceof Map))throw new Error('consumer_dependencies_required');
 const running=new Map();
 return {
  drain(projectKey,{limit=100}={}){
   if(running.has(projectKey))return running.get(projectKey);
   const work=Promise.resolve().then(async()=>{
    let processed=0;
    for(const event of events.pending(projectKey,consumer,{limit})){
     const handler=handlers.get(event.type);
     if(typeof handler!=='function')return {processed,blocked:event.id,reason:'handler_missing'};
     const receipt=await handler(event,{idempotencyKey:projectKey+':'+event.id});
     if(receipt?.verified!==true)return {processed,blocked:event.id,reason:'handler_unverified'};
     events.acknowledge(projectKey,consumer,event.id);
     processed++;
    }
    return {processed,blocked:null};
   }).finally(()=>running.delete(projectKey));
   running.set(projectKey,work);return work;
  }
 };
}
