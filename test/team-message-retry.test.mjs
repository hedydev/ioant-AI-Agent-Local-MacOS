import test from 'node:test';
import assert from 'node:assert/strict';
import {openEmployeeExecution} from '../console/team-employee-execution.mjs';
import {createTeamMessageScheduler} from '../console/team-message-scheduler.mjs';
test('pre-send cancellation is retryable with same execution identity',()=>{
 const e=openEmployeeExecution(':memory:');
 try{
 const scope={projectKey:'p',memberId:'m',generation:1,kind:'message',workKey:'msg:x'};
 const a=e.reserve(scope);
 e.transition('p',a.id,{generation:1,expectedState:'reserved',state:'cancelled',verified:true});
 const b=e.reserve(scope);assert.equal(b.id,a.id);assert.equal(b.state,'reserved');
 e.transition('p',b.id,{generation:1,expectedState:'reserved',state:'running',verified:true});
 e.transition('p',b.id,{generation:1,expectedState:'running',state:'uncertain'});
 assert.equal(e.reserve(scope).state,'uncertain');
 }finally{e.close();}
});
test('message budget rotates across employees',async()=>{
 const rows=['a','b','c'].map(id=>({id,session_key:id,generation:1,state:'idle'}));
 const scheduler=createTeamMessageScheduler({members:{list:()=>rows},mailbox:{inbox:(p,id)=>[{id}]},execution:{active:()=>null,find:()=>null},delivery:{deliver:async()=>({state:'queued'})}});
 const seen=[];
 for(let i=0;i<3;i++)seen.push((await scheduler.tick('p',{maxAttempts:1}))[0].memberId);
 assert.deepEqual(seen,['a','b','c']);
});
