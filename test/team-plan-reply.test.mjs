import test from 'node:test';
import assert from 'node:assert/strict';
import {parsePlanReviewReply} from '../console/team-plan-reply.mjs';

test('plan reply accepts only exact invitation and assigned nodes with bounded explicit decisions',()=>{
 const scope={invitationId:'invite-1',nodeIds:['one','two']};
 const one={nodeId:'one',decision:'accept',note:''},two={nodeId:'two',decision:'split',note:'needs smaller tasks'};
 const as=(feedback,invitationId=scope.invitationId)=>JSON.stringify({invitationId,feedback});
 assert.deepEqual(parsePlanReviewReply(as([one,two]),scope),[one,two]);
 for(const text of [as([one]),as([one,one]),as([one,{...two,nodeId:'other'}]),as([one,two],'else'),
  as([one,{...two,command:'x'}]),as([one,{...two,note:''}]),'I accept','<escape>'+as([one,two])+'</escape>'])
  assert.throws(()=>parsePlanReviewReply(text,scope),/plan_review_reply_invalid/);
});
