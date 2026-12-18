import test from 'node:test';
import assert from 'node:assert/strict';
import {inspectEnrollmentReadiness} from '../console/team-enrollment-readiness.mjs';
test('provider observation alone cannot activate employee',()=>{
 const member={id:'m',project_key:'p',generation:0,state:'unbound',task_id:null};
 const chat={chat_id:'c',member_id:'m',project_key:'p',generation:1};
 const observation={chat_id:'c',generation:1,verified_at:100};
 const input={member,chat,observation,now:200};
 assert.deepEqual(inspectEnrollmentReadiness(input),{state:'authenticated_transport_unavailable',canActivate:false});
 assert.equal(inspectEnrollmentReadiness({...input,transportAvailable:true}).state,'independent_transport_verification_required');
 assert.equal(inspectEnrollmentReadiness({...input,now:400000}).state,'fresh_provider_verification_required');
 assert.equal(inspectEnrollmentReadiness({...input,now:50}).state,'fresh_provider_verification_required');
 assert.equal(inspectEnrollmentReadiness({...input,chat:{...chat,project_key:'other'}}).state,'enrollment_missing_or_stale');
 assert.equal(inspectEnrollmentReadiness({...input,member:{...member,generation:1}}).state,'enrollment_missing_or_stale');
});
