import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {openTeamSecretaryQueue} from '../console/team-secretary-queue.mjs';

const sha=s=>createHash('sha256').update(s).digest('hex');
const make=()=>{
 const dir=mkdtempSync(join(tmpdir(),'br06-secretary-')),file=join(dir,'secretary.sqlite');
 const identities=new Map([
  ['owner-a',{verified:true,project:'a',kind:'owner',id:'owner',generation:0}],
  ['owner-b',{verified:true,project:'b',kind:'owner',id:'owner',generation:0}],
  ['emp-a',{verified:true,project:'a',kind:'employee',id:'dev',generation:1}],
  ['mcp-a',{verified:true,project:'a',kind:'mcp_client',id:'independent',generation:1}],
  ['emp-a-new',{verified:true,project:'a',kind:'employee',id:'dev',generation:2}],
  ['emp-b',{verified:true,project:'b',kind:'employee',id:'dev',generation:1}],
  ['worker-a',{verified:true,project:'a',kind:'secretary',id:'dot',generation:0}],
  ['worker-a-other',{verified:true,project:'a',kind:'secretary',id:'other',generation:0}],
  ['worker-b',{verified:true,project:'b',kind:'secretary',id:'dot',generation:0}]
 ]);
 let proof=false;
 const options={
  resolveActor:async principal=>identities.get(principal)??null,
  authorize:async()=>true,
  verifyTaskRef:async (a,r)=>r.taskRef==='project-'+a.project,
  verifyEvidence:async (_a,r)=>proof&&r.evidence_digest===sha('actual-evidence')
 };
 let q=openTeamSecretaryQueue(file,options);
 const request=(project='a',extra={})=>({requestKey:'request-1',taskRef:'project-'+project,summary:'Compare a synthetic diagnostic receipt',action:'reason.text',inputDigest:sha('fixture'),...extra});
 return {get q(){return q},request,allowProof:()=>{proof=true},reopen:()=>{q.close();q=openTeamSecretaryQueue(file,options)},close:()=>{q.close();rmSync(dir,{recursive:true,force:true})}};
};
test('employee request requires owner approval, only same project may approve',async t=>{
 const f=make();t.after(()=>f.close());
 const {row}=await f.q.submit('emp-a','a',f.request());
 assert.equal(row.state,'awaiting_review');
 assert.deepEqual(await f.q.list('worker-a','a'),[]);
 await assert.rejects(f.q.claim('worker-a','a',row.id,{expectedRevision:1}),/state_conflict/);
 await assert.rejects(f.q.review('owner-b','a',row.id,{expectedRevision:1,requestDigest:row.request_digest,approve:true}),/actor_denied/);
 await assert.rejects(f.q.review('owner-a','a',row.id,{expectedRevision:1,requestDigest:sha('different'),approve:true}),/digest_conflict/);
 assert.equal((await f.q.review('owner-a','a',row.id,{expectedRevision:1,requestDigest:row.request_digest,approve:true})).state,'queued');
 assert.equal((await f.q.list('worker-a','a')).length,1);
});
test('owner request approved directly, same key exact request idempotent, different body conflicts',async t=>{
 const f=make();t.after(()=>f.close());
 const a=await f.q.submit('owner-a','a',f.request()),b=await f.q.submit('owner-a','a',f.request());
 assert.equal(a.row.state,'queued');assert.equal(a.row.id,b.row.id);assert.equal(b.created,false);
 await assert.rejects(f.q.submit('owner-a','a',f.request('a',{summary:'different'})),/id_conflict/);
 const other=await f.q.submit('owner-b','b',f.request('b'));
 assert.notEqual(a.row.id,other.row.id);
});
test('forged principal, arbitrary commands, unknown task and scope spoof rejected',async t=>{
 const f=make();t.after(()=>f.close());
 await assert.rejects(f.q.submit({verified:true,project:'a',kind:'owner',id:'fake'},'a',f.request()),/actor_denied/);
 await assert.rejects(f.q.submit('emp-a','b',f.request('b')),/actor_denied/);
 await assert.rejects(f.q.submit('emp-a','a',f.request('b')),/scope_denied/);
 await assert.rejects(f.q.submit('owner-a','a',f.request('a',{action:'shell.exec'})),/request_invalid/);
 await assert.rejects(f.q.submit('emp-a','a',f.request('a',{authorized:true})),/request_invalid/);
});
test('dedicated MCP identity cannot bypass channel or request scope',async t=>{
 const f=make();t.after(()=>f.close());
 await assert.rejects(f.q.submit('mcp-a','a',f.request()),/channel_invalid/);
 await assert.rejects(f.q.submit('mcp-a','a',f.request('a',{action:'git.inspect'}),{channel:'mcp'}),/scope_denied/);
 await assert.rejects(f.q.submit('mcp-a','a',f.request(),{channel:'mcp'}),/scope_denied/);
 await assert.rejects(f.q.review('mcp-a','a','00000000-0000-0000-0000-000000000000',{}),/actor_denied/);
});
test('claim fenced once, other worker cannot report, evidence is independently required',async t=>{
 const f=make();t.after(()=>f.close());
 const {row}=await f.q.submit('owner-a','a',f.request());
 const claim=await f.q.claim('worker-a','a',row.id,{expectedRevision:row.revision});
 assert.equal(claim.row.state,'running');assert.equal(claim.row.claim_digest,undefined);
 await assert.rejects(f.q.claim('worker-a-other','a',row.id,{expectedRevision:row.revision}),/state_conflict/);
 const report={expectedRevision:claim.row.revision,claim:claim.claim,summary:'Observed local fixture',evidenceDigest:sha('actual-evidence')};
 await assert.rejects(f.q.report('worker-a-other','a',row.id,report),/claim_denied/);
 const r=await f.q.report('worker-a','a',row.id,report);assert.equal(r.state,'reported');
 await assert.rejects(f.q.accept('owner-a','a',r.id,{expectedRevision:r.revision,evidenceDigest:r.evidence_digest}),/evidence_unverified/);
 f.allowProof();assert.equal((await f.q.accept('owner-a','a',r.id,{expectedRevision:r.revision,evidenceDigest:r.evidence_digest})).state,'accepted');
});
test('employee cannot read another project, owner request or previous generation',async t=>{
 const f=make();t.after(()=>f.close());
 const {row}=await f.q.submit('emp-a','a',f.request());
 const owner=await f.q.submit('owner-a','a',f.request());
 assert.equal((await f.q.status('emp-a','a',row.id)).id,row.id);
 assert.equal(await f.q.status('emp-a-new','a',row.id),null);
 assert.equal(await f.q.status('emp-a','a',owner.row.id),null);
 assert.equal(await f.q.status('emp-b','b',row.id),null);
 await assert.rejects(f.q.list('emp-a','a'),/actor_denied/);
});
test('restart retains claim; uncertain cannot requeue or accept',async t=>{
 const f=make();t.after(()=>f.close());
 const {row}=await f.q.submit('owner-a','a',f.request());
 const claim=await f.q.claim('worker-a','a',row.id,{expectedRevision:row.revision});
 f.reopen();
 assert.equal((await f.q.status('worker-a','a',row.id)).state,'running');
 await assert.rejects(f.q.claim('worker-a','a',row.id,{expectedRevision:claim.row.revision}),/state_conflict/);
 const reported=await f.q.report('worker-a','a',row.id,{expectedRevision:claim.row.revision,claim:claim.claim,summary:'Execution result uncertain; reconcile',evidenceDigest:sha('log'),uncertain:true});
 assert.equal(reported.state,'uncertain');
 await assert.rejects(f.q.accept('owner-a','a',row.id,{expectedRevision:reported.revision,evidenceDigest:reported.evidence_digest}),/state_conflict/);
 assert.equal((await f.q.submit('owner-a','a',f.request())).row.state,'uncertain');
});
