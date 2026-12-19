import assert from 'node:assert/strict';
import test from 'node:test';
import {createFinalLeadDraftGuard} from '../scripts/ai-team-lab-final-lead-guard.mjs';
const scope={accountId:'account',projectId:'project',conversationId:'lead-c'};
const options={...scope,expectedModelMode:'instant',expectedModelFamily:'gpt-6.2-sol'};
function fixture(states){
 const calls=[];
 const runtime={inspectIsolatedQaJobComposer:async(_id,input)=>{calls.push(input.clearVerifiedDraft?'clean':'read');return states.shift();},
  submitMessage:async()=>{calls.push('submit');return {submitted:true};}};
 const execute=createFinalLeadDraftGuard({runtime,scope,digest:'exact',promptDigest:x=>x});
 return {execute,calls};
}
test('after model preparation cleanup and final blank check occur before one submission',async()=>{
 const x=fixture(['known_unsent_draft','verified_qa_draft_cleared','empty']);
 assert.equal((await x.execute('account','exact',options)).submitted,true);
 assert.deepEqual(x.calls,['read','clean','read','submit']);
});
test('a different or recurring draft is preserved, and incorrect target or text do not reach the composer',async()=>{
 const x=fixture(['known_unsent_draft','verified_qa_draft_cleared','known_unsent_draft']);
 assert.equal((await x.execute('account','bad',options)).submitted,false);
 assert.deepEqual(x.calls,[]);
 assert.equal((await x.execute('account','exact',options)).submitted,false);
 assert.deepEqual(x.calls,['read','clean','read']);
 const y=fixture(['different_draft']);
 assert.equal((await y.execute('account','exact',options)).submitted,false);
 assert.deepEqual(y.calls,['read']);
});
