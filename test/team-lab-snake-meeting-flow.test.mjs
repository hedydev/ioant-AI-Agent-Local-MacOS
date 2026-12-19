import assert from 'node:assert/strict';
import test from 'node:test';
import {runSnakePlanMeeting,unwrapMeetingJSON} from '../scripts/ai-team-lab-snake-meeting-flow.mjs';
const ids={A:'a',B:'b',C:'c'},request={id:'request',revision:3};
function fixture(assigned=['a','b']){
 const calls=[];let created=false;let feedback=[];
 const adapter={room:async()=>created?{state:'discussion',version:1,assignedMemberIds:assigned,feedback}:null,
  plan:async()=>[{id:'a',kind:'task',actor:'A'},{id:'b',kind:'task',actor:'B'},{id:'arch',kind:'task',actor:'C'}],sendLead:async()=>{calls.push('lead');return {operationId:'lead-id'};},
  readLead:async()=>{created=true;return {outcome:'draft_created'};},
  sendReview:async({memberId})=>{calls.push(memberId);return {invitationId:memberId};},
  readReview:async({memberId})=>{feedback=feedback.concat({memberId,nodeId:memberId,decision:'accept'});return {outcome:'imported'};}};
 return {adapter,calls};
}
test('draft comes first, then the two verified assignees give feedback, without any execution interface',async()=>{
 const x=fixture(['a','b','c']);
 const result=await runSnakePlanMeeting({ids,request,adapter:x.adapter,pause:async()=>{}});
 assert.equal(result.stage,'reviewed');assert.deepEqual(x.calls,['lead','a','b']);
 assert.deepEqual(result.feedback.map(x=>x.actor),['A','B']);
 const rerun=await runSnakePlanMeeting({ids,request,adapter:x.adapter,pause:async()=>{}});
 assert.equal(rerun.stage,'reviewed');assert.deepEqual(x.calls,['lead','a','b']);
});
test('wrong assignees or unavailable first feedback prevents subsequent messages',async()=>{
 const y=fixture(['a','somebody-else']);
 const wrong=await runSnakePlanMeeting({ids,request,adapter:y.adapter,pause:async()=>{}});
 assert.equal(wrong.stop,'REVIEW_ASSIGNMENTS_OUTSIDE_SCOPE');assert.deepEqual(y.calls,['lead']);
 const x=fixture();x.adapter.readReview=async()=>({state:'uncertain'});
 const result=await runSnakePlanMeeting({ids,request,adapter:x.adapter,pause:async()=>{},checks:1});
 assert.equal(result.stop,'REVIEW_RECEIPT_PENDING');assert.deepEqual(x.calls,['lead','a']);
});
test('only exact JSON wrappers are unwrapped, not surrounding prose',()=>{
 assert.equal(unwrapMeetingJSON('<escape>{"a":1}</escape>'),'{"a":1}');
 assert.equal(unwrapMeetingJSON('notes: <escape>{"a":1}</escape>'),'notes: <escape>{"a":1}</escape>');
});

test('review-only continuation cannot send another Lead request when the draft is missing',async()=>{
 const x=fixture();
 const result=await runSnakePlanMeeting({ids,request,adapter:x.adapter,reviewsOnly:true,pause:async()=>{}});
 assert.equal(result.stop,'SAVED_PLAN_REQUIRED');assert.deepEqual(x.calls,[]);
});
