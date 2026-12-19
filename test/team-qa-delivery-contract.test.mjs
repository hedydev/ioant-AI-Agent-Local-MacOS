import test from 'node:test';
import assert from 'node:assert/strict';
import {evaluateIndependentQa,validateQaHandoff} from '../console/team-qa-delivery-contract.mjs';
import {employeeRoleOperatingGuide} from '../console/team-role-operating-guide.mjs';
const candidate={commit:'a'.repeat(40),buildId:'snake-preview-1'};
const handoff={projectKey:'lab',handoffId:'qa1',candidate,environment:'mobile browser',runInstructions:'Open locally',
 authorIds:['dev-a','dev-b'],requiredCases:[{id:'touch',scenario:'Swipe then pause'},{id:'restart',scenario:'Restart twice'}],developerEvidence:[],knownGaps:[]};
const qa={projectKey:'lab',memberId:'qa-1',role:'qa',verified:true,generation:1};
const receipt={projectKey:'lab',handoffId:'qa1',candidate,environment:'mobile fixture',memberId:'qa-1',generation:1,
 cases:[{id:'touch',status:'passed',evidence:'trace-1'},{id:'restart',status:'passed',evidence:'trace-2'}]};
const run=(r=receipt,who=qa)=>evaluateIndependentQa(handoff,{verifiedQa:who,receipt:r});
test('independent QA is pinned to actor, generation and candidate; no release authority',()=>{
 assert.equal(run().state,'verified_qa_pass');
 assert.equal(run().releaseAuthorized,false);
 assert.equal(run(receipt,{...qa,role:'lead'}).state,'not_independent');
 assert.equal(run(receipt,{...qa,memberId:'dev-b'}).state,'not_independent');
 assert.equal(run({...receipt,generation:2}).state,'evidence_unverified');
 assert.equal(run({...receipt,candidate:{...candidate,buildId:'other'}}).state,'evidence_unverified');
});
test('developer self-checks do not replace a QA case; failed cases require reproduction',()=>{
 assert.equal(run({...receipt,cases:[receipt.cases[0]]}).state,'incomplete');
 const failed={id:'restart',status:'failed',evidence:'trace-2'};
 assert.equal(run({...receipt,cases:[receipt.cases[0],failed]}).state,'evidence_unverified');
 assert.equal(run({...receipt,cases:[receipt.cases[0],{...failed,reproduction:'Pause twice'}]}).state,'failed');
 assert.throws(()=>validateQaHandoff({...handoff,authorIds:['dev-a','dev-a']}),/qa_handoff_invalid/);
 assert.equal(employeeRoleOperatingGuide('qa').qaHandoff.length,5);
 assert.equal(employeeRoleOperatingGuide('developer').qaHandoff,undefined);
});
