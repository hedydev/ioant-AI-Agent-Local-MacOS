import {planTeamDispatch} from './team-scheduler.mjs';
// Single runtime instance per project; persistent reservations still protect
// against competing processes. No automatic replay of uncertain deliveries.
export function createTeamRuntime({snapshot,bridge,dispatcher,events,reconcilePending,intervalMs=5000,onError=()=>{}}={}){
 if(typeof snapshot!=='function'||!bridge||!dispatcher||!events||(reconcilePending!==undefined&&typeof reconcilePending!=='function')||!Number.isSafeInteger(intervalMs)||intervalMs<1000)throw new Error('runtime_dependencies_required');
 const running=new Map(),loops=new Map(),status=new Map();
 async function tick(projectKey){
  if(running.has(projectKey))return running.get(projectKey);
  const work=(async()=>{
   status.set(projectKey,{state:'running',startedAt:Date.now()});
   // Reconcile only through the injected trusted adapter; never replay delivery.
   if(reconcilePending&&!loops.get(projectKey)?.stopping)await reconcilePending(projectKey);
   if(loops.get(projectKey)?.stopping)return {results:[],blocked:[],reason:'runtime_stopping'};
   const data=await snapshot(projectKey);
   const plan=planTeamDispatch({...data,projectKey});
   const results=[];
   for(const assignment of plan.assignments){
    if(loops.get(projectKey)?.stopping)break;
    try{
     const availability=await bridge.availability(assignment);
     if(loops.get(projectKey)?.stopping)break;
     if(availability.mode!=='automatic'){
      events.publish({projectKey,eventKey:'manual:'+assignment.taskId+':'+assignment.taskRevision+':'+assignment.memberId+':'+assignment.generation,type:'dispatch.manual_required',payload:{...assignment,reason:availability.reason}});
      results.push({taskId:assignment.taskId,state:'manual_required'});continue;
     }
     const result=await dispatcher.dispatch(assignment);
     const d=result.dispatch;
     events.publish({projectKey,eventKey:'dispatch:'+d.id+':'+d.state,type:'dispatch.'+d.state,payload:{dispatchId:d.id,taskId:d.task_id,memberId:d.member_id,generation:d.generation}});
     results.push({taskId:assignment.taskId,state:d.state});
     if(['reserved','sending','uncertain'].includes(d.state))break;
    }catch(e){onError({projectKey,taskId:assignment.taskId,error:e});results.push({taskId:assignment.taskId,state:'blocked'});break;}
   }
   return {results,blocked:plan.blocked,reason:plan.reason};
  })();
  running.set(projectKey,work);
  try{const result=await work;status.set(projectKey,{state:'idle',finishedAt:Date.now(),reason:result.reason??null,results:result.results});return result;}catch(e){status.set(projectKey,{state:'failed',finishedAt:Date.now()});throw e;}finally{running.delete(projectKey);}
 }
 return {
  tick,
  status(projectKey){return {...(status.get(projectKey)??{state:'idle'}),automatic:loops.has(projectKey)&&!loops.get(projectKey).stopping,inFlight:running.has(projectKey)};},
  async drain(){await Promise.allSettled([...running.values()]);},
  start(projectKey){
   if(loops.has(projectKey))return false;
   const loop={stopping:false,timer:null};loops.set(projectKey,loop);
   const cycle=async()=>{
    if(loop.stopping)return;
    try{await tick(projectKey);}catch(e){onError({projectKey,error:e});}
    finally{if(!loop.stopping)loop.timer=setTimeout(cycle,intervalMs);}
   };
   loop.timer=setTimeout(cycle,0);return true;
  },
  async stop(projectKey){
   const loop=loops.get(projectKey);
   if(!loop)return false;
   loop.stopping=true;clearTimeout(loop.timer);
   try{await running.get(projectKey);}finally{loops.delete(projectKey);}
   return true;
  }
 };
}
