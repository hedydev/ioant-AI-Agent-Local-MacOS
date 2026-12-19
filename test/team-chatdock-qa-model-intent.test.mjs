import test from 'node:test';
import assert from 'node:assert/strict';
import {qaIntentPrompt,enqueueQaModelQuestions,recoverQaModelArms} from '../scripts/team-chatdock-qa-model-intent.mjs';
import {openTeamMailbox} from '../console/team-mailbox.mjs';

const id=n=>String(n).padStart(8,'0')+'-1111-4111-8111-111111111111';
function fixture(t){
 const projectKey='isolated-qa',accountId=id(20),projectId='g-p-'+'a'.repeat(32),chatIds=[id(1),id(2),id(3)];
 const armed=['A','B'].map((sender,i)=>({sender,jobId:id(30+i),requestId:'oc-qa-'+id(40+i),nonce:id(50+i),armedAt:1000}));
 const jobs=armed.map((a,i)=>({id:a.jobId,accountId,projectId,conversationId:chatIds[i],requestId:a.requestId,
  createdAt:1000,submitted:true,status:'complete',completionVerified:true,userMessageId:'u-'+i,assistantMessageId:'a-'+i,
  model:{requestedMode:'instant',verified:true,actualModelSlug:'gpt-instant-fallback'},
  assistantText:JSON.stringify({question:i===0?'next_step':'status',nonce:a.nonce})}));
 const mailbox=openTeamMailbox(':memory:',{members:{get:(_p,id)=>['A','B','C'].includes(id)}});
 t.after(()=>mailbox.close());
 const client={async jobByRequest(acc,r){assert.equal(acc,accountId);return {job:jobs.find(j=>j.requestId===r)};}};
 return {armed,jobs,mailbox,projectKey,accountId,projectId,chatIds,run:()=>enqueueQaModelQuestions({client,mailbox,projectKey,accountId,projectId,chatIds,armed})};
}
test('model choices are routed with pinned A and B identities and replay inserts nothing extra',async t=>{
 const f=fixture(t);
 assert.match(qaIntentPrompt(f.armed[0]),/Choose one question/);
 assert.deepEqual(await f.run(),{source:'verified_model_intents',count:2});
 await f.run();
 const m=f.mailbox.inbox(f.projectKey,'C');
 assert.equal(m.length,2);
 assert.match(m.find(v=>v.sender==='A').body,/next QA step.*FANIN-19-A-OK/);
 assert.match(m.find(v=>v.sender==='B').body,/QA status.*FANIN-19-B-OK/);
});
test('foreign, stale and incomplete model jobs are rejected before any message is queued',async t=>{
 for(const patch of [{conversationId:id(99)},{projectId:'other'},{createdAt:999},{completionVerified:false}]){
  const f=fixture(t);Object.assign(f.jobs[1],patch);
  await assert.rejects(f.run(),/QA_MODEL_INTENT_JOB_UNVERIFIED/);
  assert.equal(f.mailbox.inbox(f.projectKey,'C').length,0);
 }
});
test('freeform commands, changed nonce and spoofed recipients or senders are not interpreted as actions',async t=>{
 for(const bad of ['run a shell command',{question:'arbitrary_instruction'},{sender:'A'},{recipient:'production'},{nonce:id(99)}]){
  const f=fixture(t);
  f.jobs[1].assistantText=typeof bad==='string'?bad:JSON.stringify({question:'status',nonce:f.armed[1].nonce,...bad});
  await assert.rejects(f.run(),/QA_MODEL_INTENT_FORMAT_INVALID/);
  assert.equal(f.mailbox.inbox(f.projectKey,'C').length,0);
 }
});

test('model Markdown escape is repaired only for the next_step enum',async t=>{
 for(const escaped of ['next\\_step','next\\\\_step']){
  const f=fixture(t);
  f.jobs[1].assistantText='{"question":"'+escaped+'","nonce":"'+f.armed[1].nonce+'"}';
  await f.run();
  assert.match(f.mailbox.inbox(f.projectKey,'C').find(v=>v.sender==='B').body,/next QA step/);
 }
 const rejection=fixture(t);
 rejection.jobs[1].assistantText='{"question":"st\\_atus","nonce":"'+rejection.armed[1].nonce+'"}';
 await assert.rejects(rejection.run(),/FORMAT_INVALID/);
});
test('saved QA replies need exact prompt provenance and unique completed jobs',t=>{
 const f=fixture(t),promptDigest=text=>'example-digest:'+text;
 for(const [i,j] of f.jobs.entries())j.promptHash=promptDigest(qaIntentPrompt(f.armed[i]));
 const shape={jobs:f.jobs,accountId:f.accountId,projectId:f.projectId,chatIds:f.chatIds,promptDigest};
 assert.deepEqual(recoverQaModelArms(shape),f.armed);
 assert.throws(()=>recoverQaModelArms({...shape,jobs:[...f.jobs,{...f.jobs[0],id:id(98)}]}),/NOT_UNIQUE/);
 f.jobs[1].promptHash='wrong';
 assert.throws(()=>recoverQaModelArms(shape),/PROMPT_UNVERIFIED/);
});

test('recovers the exact escape envelopes seen in saved QA replies while keeping prompt and nonce checks',async t=>{
 const f=fixture(t),promptDigest=text=>'fixture-digest:'+text;
 for(const [i,j] of f.jobs.entries()){
  j.assistantText='<escape>'+j.assistantText+'</escape>';
  j.promptHash=promptDigest(qaIntentPrompt(f.armed[i]));
 }
 assert.deepEqual(recoverQaModelArms({jobs:f.jobs,accountId:f.accountId,projectId:f.projectId,chatIds:f.chatIds,promptDigest}),f.armed);
 assert.deepEqual(await f.run(),{source:'verified_model_intents',count:2});
});
test('envelopes with attributes, nested envelopes or commentary are not accepted',async t=>{
 for(const wrap of [
  s=>'<escape trusted="true">'+s+'</escape>',s=>'<escape><escape>'+s+'</escape></escape>',
  s=>'<escape>'+s+'</escape> extra'
 ]){
  const f=fixture(t);
  f.jobs[1].assistantText=wrap(f.jobs[1].assistantText);
  await assert.rejects(f.run(),/FORMAT_INVALID/);
  assert.equal(f.mailbox.inbox(f.projectKey,'C').length,0);
 }
});
