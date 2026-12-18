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
