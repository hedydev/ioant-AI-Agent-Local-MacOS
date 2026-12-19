import test from 'node:test';
import assert from 'node:assert/strict';
import {readLeadDraft} from '../console/team-lead-provider-draft.mjs';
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

test('Lead draft parser rejects invented people, wrong roles and extra action fields',()=>{
 const roster=[{id:'alice',role:'developer'}];
 const nodes=[{id:'build',kind:'phase',title:'Build'},{id:'code',kind:'task',parentId:'build',
  title:'Code',memberId:'alice',requiredRole:'developer',requirements:'Write a module',acceptance:['Fixture passes']}];
 const parse=(v)=>readLeadDraft(JSON.stringify(v),'op',roster);
 assert.equal(parse({operationId:'op',kind:'plan',nodes}).state,'plan');
 assert.equal(parse({operationId:'op',kind:'blocked',reason:'No QA role'}).state,'blocked');
 assert.throws(()=>parse({operationId:'op',kind:'plan',nodes:[nodes[0],{...nodes[1],memberId:'invented'}]}),/assignee_invalid/);
 assert.throws(()=>parse({operationId:'op',kind:'plan',nodes:[nodes[0],{...nodes[1],requiredRole:'qa'}]}),/assignee_invalid/);
 assert.throws(()=>parse({operationId:'wrong',kind:'plan',nodes}),/format_invalid/);
 assert.throws(()=>parse({operationId:'op',kind:'plan',nodes,deploy:true}),/format_invalid/);
});
