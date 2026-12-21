import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync,symlinkSync,realpathSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createApprovedGitScreenshotResolver} from '../console/team-git-screenshot-artifacts.mjs';
import {openScreenshotArtifactGrants} from '../console/team-screenshot-artifact-grants.mjs';
import {createEmployeeScreenshotFixture} from '../console/team-employee-screenshot-fixture.mjs';

function fixture(t){
 const root=realpathSync(mkdtempSync(join(tmpdir(),'shot-source-'))),repo=join(root,'fixture');mkdirSync(repo);
 t.after(()=>rmSync(root,{recursive:true,force:true}));
 const git=(...args)=>execFileSync('/usr/bin/git',['-c','user.name=QA Fixture','-c','user.email=qa@example.invalid',...args],
  {cwd:repo,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
 git('init','-q','-b','qa-ui');
 const image=createEmployeeScreenshotFixture({nextDigit:()=>5}),path='artifacts/screenshots/verification.png';
 mkdirSync(join(repo,'artifacts','screenshots'),{recursive:true});
 writeFileSync(join(repo,path),image.bytes);
 symlinkSync('verification.png',join(repo,'artifacts','screenshots','symbolic.png'));
 git('add','--','artifacts');git('commit','-qm','add reviewed screenshot fixture');
 const proof={projectKey:'lab',artifactId:'artifact1',messageId:'message1',memberId:'qa',generation:2,taskId:'task-ui',
  taskRevision:4,branch:'qa-ui',commit:git('rev-parse','HEAD'),path,sha256:image.attachment.sha256,size:image.bytes.length,
  mime:'image/png',reviewId:'review1'};
 const request={projectKey:proof.projectKey,artifactId:proof.artifactId,messageId:proof.messageId,memberId:proof.memberId,generation:proof.generation};
 const grants=openScreenshotArtifactGrants(join(root,'grants.sqlite'),{verifyApproval:async({principal})=>principal==='trusted'});
 t.after(()=>grants.close());
 const resolver=(verifyCurrentTask=async v=>v.taskRevision===4)=>createApprovedGitScreenshotResolver({approvedRoot:root,
  lookupApproval:async x=>grants.lookup(x),resolveRepository:async p=>({verified:true,projectKey:p,path:repo}),verifyCurrentTask});
 return {root,repo,proof,request,grants,resolver,image,git};
}
test('reads the exact approved screenshot bytes from a pinned commit, never the working tree',async t=>{
 const f=fixture(t);
 await assert.rejects(f.resolver()(f.request),/approval_unverified/);
 await assert.rejects(f.grants.grant(f.proof,'pretender'),/grant_denied/);
 await f.grants.grant(f.proof,'trusted');
 writeFileSync(join(f.repo,f.proof.path),Buffer.from('unapproved working tree substitution'));
 const result=await f.resolver()(f.request);
 assert.ok(result.bytes.equals(f.image.bytes));assert.equal(result.manifest.sha256,f.image.attachment.sha256);
 assert.equal(result.commit,f.proof.commit);assert.equal(result.branch,'qa-ui');
});
test('cannot escape approved paths using links, another project or a stale actor',async t=>{
 const f=fixture(t);await f.grants.grant(f.proof,'trusted');
 await assert.rejects(f.resolver()({...f.request,projectKey:'other'}),/approval_unverified/);
 await assert.rejects(f.resolver()({...f.request,generation:3}),/approval_unverified/);
 await assert.rejects(f.grants.grant({...f.proof,artifactId:'bad',path:'artifacts/screenshots/../../private.png'},'trusted'),/grant_invalid/);
 const linkProof={...f.proof,artifactId:'symbolic',path:'artifacts/screenshots/symbolic.png'};
 await f.grants.grant(linkProof,'trusted');
 await assert.rejects(f.resolver()({...f.request,artifactId:'symbolic'}),/regular_blob_required/);
 await assert.rejects(f.grants.grant({...f.proof,taskRevision:5},'trusted'),/scope_changed/);
});
test('rechecks current task and approver grant before returning image bytes',async t=>{
 const f=fixture(t);await f.grants.grant(f.proof,'trusted');
 let checked=0;
 await assert.rejects(f.resolver(async()=>++checked===1)(f.request),/checkpoint_changed/);
 await f.grants.revoke({projectKey:f.proof.projectKey,artifactId:f.proof.artifactId},'trusted');
 await assert.rejects(f.resolver()(f.request),/approval_unverified/);
 await assert.rejects(f.grants.grant(f.proof,'trusted'),/scope_changed/);
});
test('rejects a blob whose reviewed digest does not match its bytes',async t=>{
 const f=fixture(t);await f.grants.grant({...f.proof,sha256:createHash('sha256').update('different').digest('hex')},'trusted');
 await assert.rejects(f.resolver()(f.request),/content_mismatch/);
});
test('single-project source adapter proves actual Git bytes and live task, message and registry pins',async t=>{
 const f=fixture(t), {createProjectScreenshotPilot,openPilotScreenshotEvidence}=await import('../console/team-screenshot-project-pilot.mjs');
 const {createOwnerApprovedScreenshotResolver,openScreenshotApproval}=await import('../console/team-screenshot-owner-approval.mjs');
 const pinned=Object.fromEntries(['artifactId','messageId','taskId','taskRevision','branch','commit','path','sha256','mime','size'].map(k=>[k,f.proof[k]]));
 const qa={id:'qa',generation:2,session_key:'qa-chat',state:'idle'},dev={id:'dev',generation:1,session_key:'dev-chat',state:'idle'};
 const message={id:pinned.messageId,sender:'qa',recipient:'dev'};
 const task={id:pinned.taskId,revision:pinned.taskRevision,memberId:'qa',state:'review'};
 const workspace={id:'workspace',project_key:'lab',task_id:pinned.taskId,path:f.repo,member_id:'qa',generation:2,branch:pinned.branch,
  dispatch_id:'dispatch',state:'active',updated_at:1};
 const stores={tasks:{get:()=>({...task})},mailbox:{get:()=>({...message})},members:{get:(_p,id)=>id==='qa'?{...qa}:id==='dev'?{...dev}:null},
  workspaces:{list:()=>[{...workspace}],get:()=>({...workspace})},chatRegistry:{
   get:(_p,id)=>id===qa.session_key?{member_id:qa.id,generation:qa.generation}:{member_id:dev.id,generation:dev.generation},
   verification:(_p,id)=>({account_id:'account',generation:id===qa.session_key?qa.generation:dev.generation}),
   listProjects:()=>[{project_key:'lab',provider_project_id:'g-p-lab'}]}};
 const owner=Symbol('owner'),options={projectKey:'lab',artifacts:[pinned],authorizeOwner:async x=>x.principal===owner,
  workspaceRoot:f.root,stores,git:{inspect:async w=>({...w,projectKey:'lab',dispatchId:w.dispatch_id,verified:true,commit:pinned.commit})},
  inspectCheckpoint:async()=>({state:'tests_failed',clean:true,hasCommittedChanges:true,commit:pinned.commit,taskId:task.id,
    taskRevision:task.revision,memberId:'qa',generation:2,dispatchId:'dispatch'})};
 const pilot=createProjectScreenshotPilot(options);
 const approvals=openScreenshotApproval(join(f.root,'owner.sqlite'),{...pilot,allowProject:async p=>p==='lab'});
 t.after(()=>approvals.close());
 const ref={projectKey:'lab',artifactId:pinned.artifactId};
 assert.equal(await pilot.resolveCandidate({...ref,projectKey:'elsewhere'}),null);
 await assert.rejects(approvals.prepare(Symbol('role'),ref),/review_denied/);
 const row=await approvals.prepare(owner,ref);
 await approvals.decide(owner,{...ref,reviewId:row.reviewId,expectedDigest:row.digest,decision:'approve'});
 const resolve=createOwnerApprovedScreenshotResolver({reviews:approvals,...pilot.git});
 assert.ok((await resolve(row)).bytes.equals(f.image.bytes));
 dev.generation++;
 await assert.rejects(resolve(row),/review_unavailable/);
 dev.generation--;
 task.revision++;
 assert.equal(await pilot.resolveCandidate(ref),null);
 task.revision--;
 const ledger=openPilotScreenshotEvidence(join(f.root,'pilot-evidence.sqlite'));
 t.after(()=>ledger.close());
 const dynamic=createProjectScreenshotPilot({...options,artifacts:[],evidence:ledger});
 const spec={projectKey:'lab',messageId:message.id,taskId:task.id,taskRevision:task.revision,fileName:'verification.png'};
 await assert.rejects(dynamic.registerEvidence(Symbol(),spec),/review_denied/);
 await assert.rejects(dynamic.registerEvidence(owner,{...spec,fileName:'../../private.png'}),/artifact_invalid/);
 await assert.rejects(dynamic.registerEvidence(owner,{...spec,fileName:'symbolic.png'}),/regular_blob_required/);
 const newArtifact=await dynamic.registerEvidence(owner,spec);
 assert.equal(newArtifact.sha256,f.proof.sha256);
 assert.equal((await dynamic.registerEvidence(owner,spec)).artifactId,newArtifact.artifactId);
 const staged=await dynamic.resolveCandidate({projectKey:'lab',artifactId:newArtifact.artifactId});
 assert.equal(staged?.commit,f.proof.commit);
 dev.generation++;
 assert.equal(await dynamic.resolveCandidate({projectKey:'lab',artifactId:newArtifact.artifactId}),null);
 dev.generation--;
 const qaActor={projectKey:'lab',memberId:'qa',generation:2,sessionKey:'qa-chat'};
 dev.generation=1; qa.role='qa';dev.role='developer';message.type='test_result';
 let allow=false;
 const policy=createProjectScreenshotPilot({...options,artifacts:[],evidence:ledger,allowQaProject:async()=>allow});
 await assert.rejects(policy.registerQaEvidence(qaActor,spec),/policy_denied/);
 allow=true;
 const registered=await policy.registerQaEvidence(qaActor,spec);
 assert.notEqual(registered.artifactId,newArtifact.artifactId);
 assert.equal(registered.authorization,'qa_project_policy');
 const sent=await policy.resolveQaAuthorized(registered);
 assert.ok(sent.bytes.equals(f.image.bytes));assert.equal(sent.authorization,'qa_project_policy');
 assert.equal(await sent.revalidate(),true);
 await assert.rejects(policy.resolveQaAuthorized({...registered,recipientChatId:'elsewhere'}),/scope_denied/);
 const outOfScope={...qaActor,projectKey:'other'};
 await assert.rejects(policy.registerQaEvidence(outOfScope,spec),/policy_denied/);
 message.type='discussion';
 assert.equal(await sent.revalidate(),false);
 await assert.rejects(policy.registerQaEvidence(qaActor,spec),/checkpoint_unverified/);
 message.type='test_result';dev.role='qa';
 await assert.rejects(policy.resolveQaAuthorized(registered),/policy_denied/);
 dev.role='developer';allow=false;
 assert.equal(await sent.revalidate(),false);
 workspace.branch='different';
 assert.equal(await pilot.resolveCandidate(ref),null);
});
