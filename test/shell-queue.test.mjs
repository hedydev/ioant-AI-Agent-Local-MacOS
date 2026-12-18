import test from 'node:test';
import assert from 'node:assert/strict';
import {createShellQueue} from '../integrations/chatgpt-openclaw/shell-queue.mjs';

const tick=()=>new Promise(resolve=>setImmediate(resolve));
const job=(id,projectKey='p')=>({id,projectKey,request:{command:'echo OK'}});
const success={ok:true,processGroupAbsent:true};

test('shell queue bounds concurrency, isolates receipts and cancels waiting jobs',async()=>{
 const releases=[];
 const q=createShellQueue({maxRunning:2,maxWaiting:2,maxRetained:8,run:()=>new Promise(resolve=>releases.push(resolve))});
 q.submit(job('a'));q.submit(job('b'));q.submit(job('c'));q.submit(job('d','other'));
 await tick();
 assert.equal(releases.length,2);
 assert.equal(q.status().waiting,2);
 assert.throws(()=>q.submit(job('e')),/queue_full/);
 assert.throws(()=>q.submit(job('a')),/duplicate_job/);
 assert.throws(()=>q.result('other','a'),/job_not_found/);
 assert.throws(()=>q.cancelQueued('p','d'),/job_not_found/);
 assert.throws(()=>q.cancelQueued('p','a'),/job_not_queued/);
 assert.equal(q.cancelQueued('other','d').state,'cancelled');
 releases[0](success);await tick();
 assert.equal(q.result('p','a').state,'succeeded');
 assert.equal(q.result('p','c').state,'running');
 assert.equal(releases.length,3);
 releases[1]({ok:false,processGroupAbsent:true});releases[2](success);await tick();
 assert.equal(q.result('p','b').state,'failed');
 assert.equal(q.status().runningOrUnsettled,0);
});

test('uncertain execution retains capacity and is not automatically retried',async()=>{
 let calls=0;
 const q=createShellQueue({maxRunning:1,maxWaiting:1,maxRetained:4,run:async()=>{calls++;return {ok:true,processGroupAbsent:false};}});
 q.submit(job('a'));q.submit(job('b'));await tick();
 assert.equal(q.result('p','a').state,'inconclusive');
 assert.equal(q.result('p','b').state,'queued');
 assert.equal(q.status().runningOrUnsettled,1);
 assert.equal(calls,1);
 assert.throws(()=>q.submit(job('c')),/queue_full/);
});

test('runner errors retain capacity and receipt limit is explicit',async()=>{
 const q=createShellQueue({maxRunning:1,maxWaiting:0,maxRetained:1,run:async()=>{throw new Error('unknown');}});
 q.submit(job('a'));await tick();
 assert.equal(q.result('p','a').state,'inconclusive');
 assert.equal(q.status().runningOrUnsettled,1);
 assert.throws(()=>q.submit(job('b')),/receipt_capacity_reached/);
});

test('running cancellation waits for verified process exit before releasing capacity',async()=>{
 let finish,observedSignal;
 const q=createShellQueue({maxRunning:1,maxWaiting:1,maxRetained:4,run:async(request,{signal})=>{
  observedSignal=signal;
  return new Promise(resolve=>{finish=resolve;});
 }});
 q.submit(job('a'));q.submit(job('b'));await tick();
 assert.throws(()=>q.cancel('other','a'),/job_not_found/);
 assert.equal(q.cancel('p','a').state,'cancelling');
 assert.equal(observedSignal.aborted,true);
 assert.equal(q.cancel('p','a').state,'cancelling');
 assert.equal(q.status().runningOrUnsettled,1);
 assert.equal(q.result('p','b').state,'queued');
 finish({ok:false,cancelled:true,processGroupAbsent:true});await tick();
 assert.equal(q.result('p','a').state,'cancelled');
 assert.equal(q.result('p','b').state,'running');
 finish(success);await tick();
 assert.equal(q.status().runningOrUnsettled,0);
});

test('cancelled command with surviving process group remains inconclusive',async()=>{
 const q=createShellQueue({maxRunning:1,maxWaiting:1,maxRetained:4,run:async(request,{signal})=>{
  if(!signal.aborted)await new Promise(resolve=>signal.addEventListener('abort',resolve,{once:true}));
  return {ok:false,cancelled:true,processGroupAbsent:false};
 }});
 q.submit(job('a'));q.submit(job('b'));await tick();
 assert.equal(q.result('p','a').state,'running');
 q.cancel('p','a');await tick();
 assert.equal(q.result('p','a').state,'inconclusive');
 assert.equal(q.result('p','b').state,'queued');
 assert.equal(q.status().runningOrUnsettled,1);
});
