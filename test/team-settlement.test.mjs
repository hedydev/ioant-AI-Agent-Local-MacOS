import test from 'node:test';
import assert from 'node:assert/strict';
import {createTeamSettlement} from '../console/team-settlement.mjs';
function fixture({revoke=true}={}){
 const calls=[];
 const d={state:'acknowledged',task_id:'task',member_id:'dev',generation:1};
 const s=createTeamSettlement({
  dispatches:{get:()=>d,transition:(p,id,o)=>{calls.push('settle');assert.equal(o.expectedState,d.state);d.state=o.state;return d;}},
  tasks:{get:()=>({state:'completed',memberId:'dev',evidenceId:'receipt'})},
  withSettlementLock:async(p,id,fn)=>fn(),
  verifyAcceptance:async()=>{calls.push('verify');return true;},
  freezeWorkspace:async()=>{calls.push('freeze');return true;},
  revokeTaskAccess:async()=>{calls.push('revoke');return revoke;},
  releaseMember:async()=>{calls.push('release');return true;}
 });
 return {calls,d,s};
}
const request={projectKey:'fixture',dispatchId:'dispatch',evidenceId:'receipt'};
test('settlement revokes access before releasing capacity and does not repeat settled work',async()=>{
 const {calls,s}=fixture();
 assert.equal((await s.settle(request)).state,'settled');
 assert.deepEqual(calls,['verify','freeze','revoke','release','settle']);
 assert.equal((await s.settle(request)).replayed,true);
 assert.equal(calls.length,5);
});
test('unverified revocation retains member capacity and unsettled dispatch',async()=>{
 const {calls,d,s}=fixture({revoke:false});
 await assert.rejects(s.settle(request),/task_revocation_unverified/);
 assert.deepEqual(calls,['verify','freeze','revoke']);
 assert.equal(d.state,'acknowledged');
});
test('wrong acceptance receipt does not start settlement effects',async()=>{
 const {calls,s}=fixture();
 await assert.rejects(s.settle({...request,evidenceId:'wrong'}),/task_acceptance_missing/);
 assert.deepEqual(calls,[]);
});
