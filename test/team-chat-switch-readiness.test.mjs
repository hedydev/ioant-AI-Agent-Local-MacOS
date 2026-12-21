import test from 'node:test';
import assert from 'node:assert/strict';
import {assessChatSwitchReadiness,replacementTargetGeneration} from '../console/team-chat-switch-readiness.mjs';
const ready={source:true,generation:6,signoff:true,policy:true,hasRevocationVerifier:true,oldAccess:true,oldActivity:'idle',newActivity:'idle',
 localWork:true,memberState:'idle'};
test('the existing staged switch reserves one generation and binds only the generation after it',()=>{
 assert.equal(replacementTargetGeneration(6),8);
 assert.equal(replacementTargetGeneration(Number.MAX_SAFE_INTEGER-1),null);
 assert.equal(replacementTargetGeneration('6'),null);
});
test('receipt or idle by itself never substitutes for revoking permissions',()=>{
 const result=assessChatSwitchReadiness({...ready,policy:false,hasRevocationVerifier:false});
 assert.deepEqual(result.blockers,['oldAccess','policy']);assert.equal(result.checks.oldAccess,'verifier_missing');
 assert.equal(result.state,'blocked');
 assert.equal(assessChatSwitchReadiness({...ready,oldAccess:false}).checks.oldAccess,'not_revoked');
});
test('busy or unknown exact Chat, changed generation, and worktree leases all block readiness',()=>{
 const result=assessChatSwitchReadiness({...ready,localWork:false,oldActivity:'unknown',newActivity:'busy',scopeFresh:false});
 assert.deepEqual(result.blockers,['scope','localWork','oldChat','newChat']);
});
test('readiness never binds, transfers tasks or dispatches even with all evidence verified',()=>{
 const result=assessChatSwitchReadiness(ready);
 assert.equal(result.state,'ready_for_operator_review');assert.deepEqual(result.blockers,[]);
 assert.deepEqual([result.bindingChanged,result.taskTransferred,result.dispatched],[false,false,false]);
});
