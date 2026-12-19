import assert from 'node:assert/strict';
import {test} from 'node:test';
import {evaluateIndependentQa} from '../console/team-qa-delivery-contract.mjs';

const projectKey='lab',handoffId='handoff-1';
const candidate={commit:'a'.repeat(40),buildId:'build-17'};
const qa={verified:true,role:'qa',projectKey,memberId:'qa',generation:2};
const requiredMaterials=[
 {fileId:'ScreenshotFixture',revision:'rev-17',kind:'screenshot'},
 {fileId:'ReportFixture',revision:'rev-3',kind:'report'}
];
const handoff={projectKey,handoffId,candidate,requiredMaterials,environment:'browser',runInstructions:'Use build 17',
 authorIds:['developer'],requiredCases:[{id:'touch',scenario:'Swipe'}],developerEvidence:[],knownGaps:[]};
const receipt={projectKey,handoffId,candidate,memberId:qa.memberId,generation:qa.generation,environment:'browser',
 cases:[{id:'touch',status:'passed',evidence:'trace'}]};
const reads=requiredMaterials.map(p=>({...p,projectKey,handoffId,candidate,memberId:qa.memberId,generation:qa.generation,
 status:'read',contentRead:true}));
const run=(trustedFileReads,r=receipt)=>evaluateIndependentQa(handoff,{verifiedQa:qa,receipt:r,trustedFileReads});

test('QA case passes and model read claims are not enough; both exact material revisions need trusted reads',()=>{
 const before=run(undefined,{...receipt,trustedFileReads:reads,materialsRead:true});
 assert.equal(before.state,'incomplete');
 assert.deepEqual(before.materials.map(x=>x.state),['read_unverified','read_unverified']);
 const complete=run(reads);
 assert.equal(complete.state,'verified_qa_pass');
 assert.deepEqual(complete.materials.map(x=>x.state),['verified_read','verified_read']);
 assert.equal(complete.releaseAuthorized,false);
});

test('denied, unavailable, stale revision and metadata-only reads remain distinct',()=>{
 const blocked=run([{...reads[0],status:'access_denied',contentRead:false},{...reads[1],revision:'rev-2'}]);
 assert.equal(blocked.state,'incomplete');
 assert.deepEqual(blocked.materials.map(x=>x.state),['access_denied','revision_mismatch']);
 const partial=run([{...reads[0],status:'unavailable',contentRead:false},{...reads[1],contentRead:false}]);
 assert.deepEqual(partial.materials.map(x=>x.state),['unavailable','read_unverified']);
});

test('stale members, wrong build/project, and conflicting observations cannot verify a read',()=>{
 for(const change of [{memberId:'developer'},{generation:1},{projectKey:'other'},{handoffId:'prior'},
  {candidate:{...candidate,buildId:'build-16'}}]){
  assert.equal(run([{...reads[0],...change},reads[1]]).materials[0].state,'read_unverified');
 }
 assert.equal(run([...reads,reads[0]]).materials[0].state,'read_unverified');
 assert.throws(()=>evaluateIndependentQa({...handoff,requiredMaterials:[requiredMaterials[0],requiredMaterials[0]]}),/qa_handoff_invalid/);
});
