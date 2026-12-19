import assert from 'node:assert/strict';
import test from 'node:test';
import {createChatDockClient} from '../console/team-chatdock-client.mjs';
import {createTeamChatDockQaDelivery} from '../console/team-chatdock-qa-delivery.mjs';
import {createTeamMessageDelivery} from '../console/team-message-delivery.mjs';
import {createTeamMessageScheduler} from '../console/team-message-scheduler.mjs';
import {openTeamMailbox} from '../console/team-mailbox.mjs';
import {runQaFanIn} from '../scripts/team-chatdock-qa-fanin.mjs';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openEmployeeExecution} from '../console/team-employee-execution.mjs';

const id=n=>String(n).padStart(8,'0')+'-1111-4111-8111-111111111111';
const [A,B,C,accountId]=[1,2,3,4].map(id);
const projectId='g-p-'+'f'.repeat(32),projectKey='qa-openclaw';
const writeScope={accountId,projectId,conversationIds:[A,B,C]};
const url='http://127.0.0.1:38479';
const bindings=['A','B','C'].map((memberId,i)=>({memberId,conversationId:[A,B,C][i],projectKey,projectId,accountId,
 sessionKey:'session-'+memberId,generation:1}));

test('normal ChatDock client stays read-only; QA POST is pinned and always requests Instant',async()=>{
 const requests=[];
 const fetchImpl=async (u,o)=>{requests.push([u,o]);return Response.json({job:{}});};
 const args={baseUrl:url,token:'local-test-token',fetchImpl};
 assert.equal(createChatDockClient(args).postQaMessage,undefined);
 assert.throws(()=>createChatDockClient({...args,baseUrl:'http://127.0.0.1:38473',qaWriteScope:writeScope}),/isolated/);
 assert.throws(()=>createChatDockClient({...args,baseUrl:'http://example.com:38479',qaWriteScope:writeScope}),/loopback/);
 const client=createChatDockClient({...args,qaWriteScope:writeScope});
 const input={accountId,projectId,conversationId:C,requestId:'oc-qa-'+id(5),text:'test'};
 for(const patch of [{accountId:id(8)},{projectId:'wrong'},{conversationId:id(8)},{requestId:'wrong'}])
  assert.throws(()=>client.postQaMessage({...input,...patch}),/scope_mismatch/);
 assert.equal(requests.length,0);
 await client.postQaMessage(input);
 const [[u,o]]=requests;
 assert.equal(u.pathname,'/v1/provider/conversations/'+C+'/messages');
 assert.equal(u.searchParams.get('accountId'),accountId);
 assert.equal(o.redirect,'error');
 assert.deepEqual(JSON.parse(o.body),{text:'test',projectId,requestId:input.requestId,modelMode:'instant',modelFamily:'gpt-6.2-sol'});
});

function setup(t,{autoComplete=false,failBeforeSubmit=false}={}){
 const rows=new Map(bindings.map(x=>[x.memberId,{id:x.memberId,generation:1,session_key:x.sessionKey,state:'idle'}]));
 const members={get:(p,id)=>p===projectKey?rows.get(id):null,list:()=>[...rows.values()]};
 const mailbox=openTeamMailbox(':memory:',{members}),execution=openEmployeeExecution(':memory:');
 const jobs=new Map(),posts=[];
 let authenticated=true,idle=true,ambiguous=false,errorId=10;
 const response=(u,o={})=>{
  const route=u.pathname.replace('/v1/provider/','');
  if(o.method==='POST'){
   assert.equal(route,'conversations/'+C+'/messages');
   const input=JSON.parse(o.body);posts.push(input);
   const job={...input,id:id(errorId++),accountId,conversationId:C,submitted:true,status:'streaming'};
   assert.doesNotMatch(input.text,/[\r\n]/);
   if(failBeforeSubmit){
    Object.assign(job,{status:'error',submitted:false,submissionAttempted:false,errorCode:'SUBMIT_FAILED'});
   }else if(autoComplete){
    const tag=input.text.match(/OPENCLAW-FANIN-14-[AB]-OK/)?.[0];
    Object.assign(job,{status:'complete',completionVerified:true,userMessageId:'u-'+errorId,
     assistantMessageId:'r-'+errorId,assistantText:tag,model:{actualModelSlug:'gpt-instant-fallback'}});
   }
   jobs.set(input.requestId,job);
   if(ambiguous)throw Error('simulated disconnect after submit');
   return Response.json({job});
  }
  if(route==='runtime')return Response.json({protocolVersion:13,providerApiVersion:'1.1',ready:true});
  if(route==='accounts')return Response.json({accounts:[{id:accountId,profileId:accountId,authorized:authenticated,state:'ready'}]});
  if(route==='projects')return Response.json({projects:[{id:projectId}]});
  if(route==='project-conversations')return Response.json({projectId,conversations:[A,B,C].map(id=>({id,projectId})),cursor:null});
  if(route.endsWith('/active-job'))return Response.json({runtime:{known:idle,state:idle?'idle':'unknown'}});
  if(route==='jobs'){
   const job=jobs.get(u.searchParams.get('requestId'));
   return job?Response.json({job}):Response.json({error:'not found'},{status:404});
  }
  throw Error('unexpected route:'+route);
 };
 const client=createChatDockClient({baseUrl:url,token:'fixture',qaWriteScope:writeScope,fetchImpl:async(u,o)=>response(u,o)});
 const bridge=createTeamChatDockQaDelivery({members,mailbox,execution,client,bindings});
 const delivery=createTeamMessageDelivery({execution,...bridge});
 const scheduler=createTeamMessageScheduler({members,mailbox,execution,delivery});
 const send=(from,k)=>mailbox.send(projectKey,from,{recipient:'C',requestKey:k,type:'question',body:'fixture-'+k});
 const complete=(lane,key)=>{
  const job=jobs.get('oc-qa-'+lane.id);
  Object.assign(job,{status:'complete',completionVerified:true,userMessageId:'u-'+key,assistantMessageId:'r-'+key,
   assistantText:'answer-'+key,model:{actualModelSlug:'gpt-instant-fallback'}});
  return job;
 };
 t.after(()=>{execution.close();mailbox.close();});
 return {response,members,rows,mailbox,execution,bridge,delivery,scheduler,client,jobs,posts,send,complete,
  unknown:()=>{idle=false;},busyTransport:()=>{ambiguous=true;},unverify:()=>{authenticated=false;}};
}

test('A and B go through one C chat in series; completed replies stay tied to the original message',async t=>{
 const f=setup(t);
 f.send('A','a');f.send('B','b');
 const queued=f.mailbox.inbox(projectKey,'C');
 for(const [i,m] of queued.entries()){
  const [step]=await f.scheduler.tick(projectKey);
  assert.equal(step.messageId,m.id);assert.equal(step.state,'running');
  const lane=f.execution.get(projectKey,step.executionId);
  assert.equal(await f.bridge.completedReply(lane),null);
  assert.ok(f.posts[i].text.includes(m.body));
  assert.deepEqual(await f.scheduler.tick(projectKey),[]);
  f.complete(lane,i);
  const reply=await f.bridge.completedReply(lane);
  assert.deepEqual(reply,{replyTo:m.id,sender:'C',recipient:m.sender,text:'answer-'+i,actualModelSlug:'gpt-instant-fallback'});
  const recorded=f.mailbox.send(projectKey,reply.sender,{recipient:reply.recipient,replyTo:reply.replyTo,body:reply.text,type:'answer',requestKey:'answer-'+i});
  assert.equal(f.mailbox.acknowledge(projectKey,reply.recipient,recorded.id),true);
  await f.delivery.reconcile(projectKey,lane.id);
 }
 assert.equal(f.posts.length,2);
 for(const m of queued)assert.equal(f.mailbox.replies(projectKey,m.id)[0].recipient,m.sender);
});

test('an ambiguous POST is reconciled read-only; wrong job or changed binding cannot release it',async t=>{
 const f=setup(t),m=f.send('A','a');
 f.busyTransport();
 const [step]=await f.scheduler.tick(projectKey);
 assert.equal(step.state,'uncertain');assert.equal(f.posts.length,1);
 const lane=f.execution.get(projectKey,step.executionId),job=f.complete(lane,'a');
 job.conversationId=B;
 await assert.rejects(f.delivery.reconcile(projectKey,lane.id),/completion_unverified/);
 job.conversationId=C;
 f.rows.get('C').generation=2;
 assert.equal(await f.bridge.completedReply(lane),null);
 f.rows.get('C').generation=1;
 await f.delivery.reconcile(projectKey,lane.id);
 assert.equal(f.execution.active(projectKey,'C'),null);
 assert.equal(f.posts.length,1);
 assert.equal(f.mailbox.replies(projectKey,m.id).length,0);
});

test('unknown availability and ambiguous employee mappings never send to ChatDock',async t=>{
 const f=setup(t);
 f.send('A','a');f.unknown();
 assert.equal((await f.scheduler.tick(projectKey))[0].state,'queued');
 assert.equal(f.posts.length,0);
 f.unverify();
 assert.equal((await f.scheduler.tick(projectKey))[0].state,'queued');
 assert.equal(f.posts.length,0);
 const duplicates=bindings.map(b=>({...b,conversationId:C}));
 assert.throws(()=>createTeamChatDockQaDelivery({...f,bindings:duplicates}),/invalid_binding/);
});

test('launcher runner verifies real job shape and correlates two responses without exposing message bodies in its receipt',async t=>{
 const f=setup(t,{autoComplete:true}),dataDir=mkdtempSync(join(tmpdir(),'fanin-'));
 t.after(()=>rmSync(dataDir,{recursive:true,force:true}));
 const evidence=[];
 const result=await runQaFanIn({baseUrl:url,token:'fixture',accountId,projectId,chatIds:[A,B,C],dataDir,
  fetchImpl:async(u,o)=>f.response(u,o),wait:async()=>{},onProgress:r=>evidence.push(JSON.stringify(r))});
 assert.equal(result.serialDelivery,true);
 assert.equal(result.repliesCorrelated,true);
 assert.equal(result.jobReceipts,2);
 assert.equal(f.posts.length,2);
 assert.deepEqual(result.completed.map(r=>r.recipient).sort(),['A','B']);
 assert.doesNotMatch(evidence.join(''),/FANIN-14|fixture|\/v1\/provider/);
});

test('runner stops immediately after a proved pre-submit failure, without polling or sending the next question',async t=>{
 const f=setup(t,{failBeforeSubmit:true}),dataDir=mkdtempSync(join(tmpdir(),'fanin-error-'));
 t.after(()=>rmSync(dataDir,{recursive:true,force:true}));
 let polls=0;
 await assert.rejects(runQaFanIn({baseUrl:url,token:'fixture',accountId,projectId,chatIds:[A,B,C],dataDir,
  fetchImpl:async(u,o)=>f.response(u,o),wait:async()=>{polls++;}}),/QA_PROVIDER_NOT_SUBMITTED/);
 assert.equal(f.posts.length,1);assert.equal(polls,0);
});

test('initial QA check uses one shared inventory scan and does not queue or send before launcher admission',async t=>{
 const f=setup(t,{autoComplete:true}),dataDir=mkdtempSync(join(tmpdir(),'fanin-admission-'));
 t.after(()=>rmSync(dataDir,{recursive:true,force:true}));
 const seen=[];
 const stopAtAdmission=runQaFanIn({baseUrl:url,token:'fixture',accountId,projectId,chatIds:[A,B,C],dataDir,
  fetchImpl:async(u,o)=>{seen.push(u.pathname);return f.response(u,o);},wait:async()=>{},
  onBindingsVerified:async()=>{throw Error('launcher_paused');}});
 await assert.rejects(stopAtAdmission,/launcher_paused/);
 assert.deepEqual(seen,['runtime','accounts','projects','project-conversations'].map(r=>'/v1/provider/'+r));
 assert.equal(f.posts.length,0);
});

test('three QA pins require positive membership across pages and refuse a foreign Chat before admission',async t=>{
 const f=setup(t),dataDir=mkdtempSync(join(tmpdir(),'fanin-project-'));
 t.after(()=>rmSync(dataDir,{recursive:true,force:true}));
 let pages=0,admitted=false;
 await assert.rejects(runQaFanIn({baseUrl:url,token:'fixture',accountId,projectId,chatIds:[A,B,C],dataDir,
  fetchImpl:async(u,o)=>{
   if(!u.pathname.endsWith('project-conversations'))return f.response(u,o);
   pages++;
   if(u.searchParams.get('cursor')==='0')return Response.json({projectId,conversations:[{id:A,projectId},{id:B,projectId}],cursor:'next'});
   return Response.json({projectId,conversations:[{id:C,projectId:'other'}],cursor:null});
  },
  onBindingsVerified:async()=>{admitted=true;}
 }),/QA_MEMBERSHIP_UNVERIFIED/);
 assert.equal(pages,2);assert.equal(admitted,false);assert.equal(f.posts.length,0);
});
