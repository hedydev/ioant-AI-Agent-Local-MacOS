import {RepositoryQueue,REPOSITORY_QUEUE_WAIT_MS} from './repository-queue.mjs';
import {runRegisteredExecution} from './project-execution-runner.mjs';
export async function runQueuedExecution(binding,id,{store,run=runRegisteredExecution,sleep=ms=>new Promise(r=>setTimeout(r,ms)),now=Date.now,waitMs=REPOSITORY_QUEUE_WAIT_MS}={}){
 let record=await store.get(id);
 if(!record||record.state!=='accepted')return;
 if(!record.queue)return run(binding,id,{store}); // Already-authorized legacy owner.
 const queue=new RepositoryQueue(store);
 if(!await queue.claimRunner(record))return; // A lost worker is never replayed.
 record={...record,phase:'queued',queueRunnerPid:process.pid};await store.save(record);
 const deadline=Date.parse(record.createdAt)+waitMs;
 while(true){
  await queue.settleExitedWaiters();
  record=await store.get(id);if(record.state!=='accepted')return;
  if(now()>=deadline){
   await store.save({...record,state:'blocked',reason:'project_queue_wait_timeout',finishedAt:new Date(now()).toISOString(),sourceExecutionInvoked:false});
   const active=await queue.active();
   if(active?.operationId===id&&active.digest===record.digest)await store.release(id,record.digest);else await queue.drop(record);
   return;
  }
  if(await queue.acquire(record))break;
  await sleep(500);
 }
 await run(binding,id,{store});
}
