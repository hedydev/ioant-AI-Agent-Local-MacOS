import test from 'node:test';
import assert from 'node:assert/strict';
import {createLeaderScheduler} from '../console/team-leader-scheduler.mjs';
test('scheduler requires readiness and skips previously attempted revisions',async()=>{
 let ready=false,attempted=false,calls=0;
 const scheduler=createLeaderScheduler({requests:{pendingLeader:()=>[{id:'r',revision:1,state:'submitted'}]},members:{list:()=>[{id:'l',role:'lead',generation:1,state:'idle',session_key:'s'}]},execution:{active:()=>null,find:()=>attempted?{state:'settled'}:null},isReady:async()=>ready,delivery:{deliver:async()=>{calls++;attempted=true;return {state:'settled'};}}});
 await scheduler.tick('alpha');assert.equal(calls,0);
 ready=true;await scheduler.tick('alpha');assert.equal(calls,1);
 assert.equal((await scheduler.tick('alpha')).state,'awaiting_proposal_or_recovery');assert.equal(calls,1);
});

test('report work alternates with proposals and skips settled revisions',async()=>{
 const seen=new Map(),calls=[];
 const scheduler=createLeaderScheduler({requests:{pendingLeader:()=>[{id:'p1',revision:1},{id:'p2',revision:1}]},members:{list:()=>[{id:'l',role:'lead',generation:1,state:'idle',session_key:'s'}]},execution:{active:()=>null,find:(_p,_m,_g,k)=>seen.get(k)},isReady:async()=>true,reportWork:()=>[{id:'r',revision:3,reportRevision:0}],delivery:{deliver:async a=>{calls.push(a.requestId);seen.set('product:'+a.requestId+':'+a.revision+(a.reportRevision===undefined?'':':report:'+a.reportRevision),{state:'settled'});return {state:'settled'};}}});
 for(let i=0;i<4;i++)await scheduler.tick('alpha');
 assert.deepEqual(calls,['p1','r','p2']);
});
