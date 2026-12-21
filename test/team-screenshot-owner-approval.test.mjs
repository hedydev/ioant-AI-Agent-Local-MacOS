import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openScreenshotApproval} from '../console/team-screenshot-owner-approval.mjs';
const source={projectKey:'project-a',artifactId:'artifact-a',messageId:'msg-a',memberId:'qa',generation:1,
 senderChatId:'qa-chat',recipientId:'dev',recipientGeneration:2,recipientChatId:'dev-chat',
 accountId:'profile-a',providerProjectId:'g-p-approved',taskId:'task-a',taskRevision:3,branch:'qa/task',
 commit:'a'.repeat(40),path:'artifacts/screenshots/proof.png',mime:'image/png',size:72,sha256:'b'.repeat(64)};
function fixture(t){
 const dir=mkdtempSync(join(tmpdir(),'team-screenshot-approval-')),file=join(dir,'reviews.sqlite');
 const state={candidate:{...source},allowed:true},owner=Object.freeze({});
 const open=()=>openScreenshotApproval(file,{authorizeOwner:async ({principal})=>principal===owner,
  allowProject:async p=>state.allowed&&p===source.projectKey,resolveCandidate:async()=>({...state.candidate})});
 let reviews=open();
 t.after(()=>{reviews.close();rmSync(dir,{recursive:true,force:true});});
 return {state,owner,get reviews(){return reviews;},restart(){reviews.close();reviews=open();}};
}
const ref={projectKey:source.projectKey,artifactId:source.artifactId};
const decision=(r,d)=>({...ref,reviewId:r.reviewId,expectedDigest:r.digest,decision:d});
test('only authenticated owner can review and approval never implies delivery',async t=>{
 const f=fixture(t);
 await assert.rejects(f.reviews.prepare({role:'owner'},ref),/review_denied/);
 const pending=await f.reviews.prepare(f.owner,ref);
 assert.equal(pending.state,'pending');
 assert.equal(await f.reviews.approved(source),null);
 await assert.rejects(f.reviews.decide({},decision(pending,'approve')),/review_denied/);
 await assert.rejects(f.reviews.decide(f.owner,{...decision(pending,'approve'),expectedDigest:'bad'}),/review_stale/);
 assert.equal((await f.reviews.decide(f.owner,decision(pending,'approve'))).state,'approved');
 f.restart();
 assert.equal((await f.reviews.approved(source)).reviewId,pending.reviewId);
});
test('approval never moves to another chat, employee, message, account or project',async t=>{
 const f=fixture(t);const r=await f.reviews.prepare(f.owner,ref);
 await f.reviews.decide(f.owner,decision(r,'approve'));
 for(const k of ['messageId','senderChatId','recipientChatId','recipientId','accountId','providerProjectId','projectKey','memberId','artifactId'])
  assert.equal(await f.reviews.approved({...source,[k]:'other'}),null,k);
 assert.equal(await f.reviews.approved({...source,recipientGeneration:3}),null);
 f.state.allowed=false;assert.equal(await f.reviews.approved(source),null);
});
test('changed task, bytes, or recipient before approval invalidates the viewed record',async t=>{
 const f=fixture(t);const r=await f.reviews.prepare(f.owner,ref);
 for(const change of [{taskRevision:4},{sha256:'c'.repeat(64)},{recipientGeneration:3}]){
  f.state.candidate={...source,...change};
  await assert.rejects(f.reviews.decide(f.owner,decision(r,'approve')),/scope_changed/);
 }
 f.state.candidate={...source};
 await f.reviews.decide(f.owner,decision(r,'approve'));
 f.state.candidate={...source,taskRevision:4};
 assert.equal(await f.reviews.approved(source),null);
});
test('revocation survives restart and cannot be undone by replaying approval',async t=>{
 const f=fixture(t);const r=await f.reviews.prepare(f.owner,ref);
 await f.reviews.decide(f.owner,decision(r,'approve'));
 await f.reviews.decide(f.owner,decision(r,'revoke'));
 f.restart();
 assert.equal(await f.reviews.approved(source),null);
 await assert.rejects(f.reviews.decide(f.owner,decision(r,'approve')),/review_stale/);
});
test('one of two conflicting decisions wins without overwriting the other',async t=>{
 const f=fixture(t);const r=await f.reviews.prepare(f.owner,ref);
 const out=await Promise.allSettled(['approve','reject'].map(d=>f.reviews.decide(f.owner,decision(r,d))));
 assert.equal(out.filter(x=>x.status==='fulfilled').length,1);
});
test('operator approves only under authenticated project access with opaque fields',async()=>{
 const {createTeamOperator}=await import('../console/team-operator.mjs');
 const principal={kind:'local-console'}, calls=[];
 const service={
  async prepareScreenshotReview(...args){calls.push(args);return {state:'pending'};},
  async decideScreenshotReview(...args){calls.push(args);return {state:'approved'};}
 };
 const run=createTeamOperator({service,authorize:async(p,{projectKey})=>p===principal&&projectKey===ref.projectKey});
 const req={...ref,action:'prepareScreenshotReview'};
 await assert.rejects(run({},req),/operator_access_denied/);
 await assert.rejects(run(principal,{...req,path:source.path}),/invalid_operator_action/);
 assert.equal((await run(principal,req)).state,'pending');
 assert.equal((await run(principal,{...decision({reviewId:'id',digest:'d'},'approve'),action:'decideScreenshotReview'})).state,'approved');
 assert.equal(calls.length,2);
 assert.equal(calls[1][2],principal);
});
test('owner list is project scoped and redacts account, conversation IDs and repository paths',async t=>{
 const f=fixture(t);await f.reviews.prepare(f.owner,ref);
 assert.deepEqual(await f.reviews.list({},ref.projectKey),[]);
 assert.deepEqual(await f.reviews.list(f.owner,'another'),[]);
 const [r]=await f.reviews.list(f.owner,ref.projectKey);
 assert.equal(r.state,'pending');assert.equal(r.name,'proof.png');
 assert.equal(r.recipientGeneration,source.recipientGeneration);
 for(const k of ['accountId','senderChatId','recipientChatId','providerProjectId','path'])assert.equal(Object.hasOwn(r,k),false);
 f.state.allowed=false;assert.deepEqual(await f.reviews.list(f.owner,ref.projectKey),[]);
});
