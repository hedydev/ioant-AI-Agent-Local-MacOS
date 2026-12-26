import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openLeadSuccessions,createLeadSuccession} from '../console/team-lead-succession.mjs';
import {openTeamMembers} from '../console/team-members.mjs';
import {openEmployeeExecution} from '../console/team-employee-execution.mjs';
import {createOwnerWorkChat,openOwnerWorkChat} from '../console/team-owner-work-chat.mjs';
import {createTeamOperator} from '../console/team-operator.mjs';
import {renderSuccession} from '../console/web/team-succession.js';

function setup(t,opts={}){
 const dir=mkdtempSync(join(tmpdir(),'succession-')),file=join(dir,'jobs.sqlite');
 const p='project',accountId=randomUUID(),projectId='g-p-'+'a'.repeat(32);
 const members=openTeamMembers(':memory:'),execution=openEmployeeExecution(':memory:'),journal=openOwnerWorkChat(':memory:');
 const bind=(role,name)=>{
  const m=members.create(p,{name,role});
  return members.bind(p,m.id,{sessionKey:randomUUID(),expectedGeneration:0});
 };
 const source=bind('designer','UI'),lead=bind('lead','TL');
 const lease={taskId:'task1',dispatchId:'dispatch1',sessionKey:source.session_key,generation:1};
 const task={id:'task1',title:'修复交互',projectKey:p,revision:4,state:'running',memberId:source.id,requiredRole:source.role,
  requirements:'明确空状态',acceptance:['手机端可用']};
 if(opts.work)members.claimTask(p,source.id,lease);
 const args={memberId:source.id,expectedGeneration:1,leadId:lead.id,leadGeneration:1,taskId:opts.work?task.id:null,
  taskRevision:opts.work?4:null,note:'完成布局，待验证',confirm:true,reason:'chat_full'};
 const posts=[],jobs=new Map(),creates=[],roster=()=>members.list(p);
 const client={
  runtime:async()=>({protocolVersion:13,providerApiVersion:'1.1',ready:true,capabilities:{modelModeSelection:true,modelModes:['instant'],verifiedCompletion:true,persistentRequestIds:true,jobReconciliation:true}}),
  accounts:async()=>({accounts:[{id:accountId,profileId:accountId,authorized:true,state:'ready'}]}),
  projects:async()=>({projects:[{id:projectId}]}),
  projectConversations:async()=>({projectId,conversations:roster().map(x=>({id:x.session_key,projectId})),cursor:null}),
  activeJob:async()=>({runtime:{known:true,state:'idle'}}),
  async postOwnerWorkChat(request){
   posts.push(request);
   const ack=request.text.match(/ACK-HANDOFF [a-f0-9-]{36}/)?.[0];
   let assistantText=ack?(opts.badAck?'ACK':ack+'\n先检查手机视图'):request.text.includes('接替员工已签收')?'收到':
    JSON.stringify(opts.review??{decision:'prepare',next:'验证小屏布局'});
   if(opts.wrapped)assistantText='<escape>\n'+(!ack&&!request.text.includes('接替员工已签收')?'```json\n'+assistantText+'\n```':assistantText)+'\n</escape>';
   if(opts.malformedEnvelope)assistantText='<escape>'+assistantText+'</escape> trailing unsolicited text';
   const result={job:{...request,id:randomUUID(),status:'complete',submitted:true,projectVerified:true,completionVerified:true,
    assistantText,userMessageId:'user',assistantMessageId:'assistant',model:{actualModelSlug:'instant_fallback'},submittedAt:1234,assistantMessageCreatedAt:1240}};
   jobs.set(request.requestId,result);
   if(opts.lost===posts.length)throw Error('lost_ack');
   return result;
  },
  jobByRequest:async(a,id)=>jobs.get(id)
 };
 const chatRegistry={get:(p,id)=>({member_id:roster().find(m=>m.session_key===id)?.id,generation:1}),
  verification:()=>({account_id:accountId,generation:1}),listProjects:()=>[{project_key:p,provider_project_id:projectId}]};
 const chat=createOwnerWorkChat({client,scopes:[{projectKey:p,accountId,projectId}],store:journal,members,chatRegistry,execution,allowed:async()=>true});
 let store,api;
 function restart(){
  store?.close();store=openLeadSuccessions(file);
  api=createLeadSuccession({store,members,execution,chat,now:()=>Date.now()+100000,
   allowed:key=>key===p&&!opts.denied,registered:()=>true,ready:(p,m)=>m.id===lead.id||!opts.unready,
   visibleTasks:()=>[task],inspectCheckpoint:async()=>({state:'tests_failed',test:'failed',commit:'a'.repeat(40)}),
   creations:{list:()=>creates},recruit:(p,input)=>{
    if(opts.full)throw Error('staffing_capacity_exceeded');
    return members.create(p,input);
   },createChat:(p,input)=>{
    assert.equal(input.continueEnrollment,true);
    const id=randomUUID();
    creates.push({member_id:input.memberId,generation:1,conversation_id:opts.wrong?randomUUID():id,state:'complete',verifiedInstant:!opts.unverified});
    members.bind(p,input.memberId,{sessionKey:id,expectedGeneration:0});
   }});
 }
 restart();
 t.after(()=>{for(const db of [store,members,execution,journal])db.close();rmSync(dir,{force:true,recursive:true});});
 return {args,p,source,lead,posts,creates,task,members,lease,opts,restart,roster,get api(){return api;},
  start:extra=>api.start(p,{...args,...extra}),status:()=>api.list(p)[0],poll:async(n=1)=>{for(let i=0;i<n;i++)await api.poll();}};
}

test('owner confirmation is idempotent through lost Lead ACK, restart and verified signed summary',async t=>{
 const f=setup(t,{lost:1});
 const [a,b]=await Promise.all([f.start(),f.start()]);
 assert.deepEqual(a,b);assert.equal(f.posts.length,0);
 await Promise.all([f.poll(),f.poll()]);assert.equal(f.status().state,'lead_pending');f.restart();
 await f.poll(9);assert.equal(f.status().state,'received');
 assert.deepEqual(f.posts.map(x=>x.conversationId),[f.lead.session_key,f.creates[0].conversation_id,f.lead.session_key]);
 assert.match(f.posts[1].text,/验证小屏布局/);assert.match(f.posts[2].text,/先检查手机视图/);
 assert.equal(f.creates.length,1);assert.equal(f.roster().length,3);assert.equal(f.members.get(f.p,a.successorId).role,'designer');
 assert.equal(f.api.blocked(f.p).has(f.source.id+':1'),true);assert.equal(f.api.blocked(f.p).has(a.successorId+':1'),false);
 assert.deepEqual(f.api.list('other'),[]);assert.doesNotMatch(JSON.stringify(f.status()),/待验证|session_key/);
 await f.start();await f.poll();assert.equal(f.posts.length,3);
});
test('in-flight work includes checkpoint and acceptance, never copies the lease or marks completion',async t=>{
 const f=setup(t,{work:true,lost:2});const a=await f.start();await f.poll(10);
 assert.equal(f.status().state,'needs_reconciliation');assert.equal(f.status().executionTransferred,false);
 assert.match(f.posts[1].text,/tests_failed/);assert.match(f.posts[1].text,/手机端可用/);
 assert.equal(f.members.get(f.p,f.source.id).task_id,'task1');assert.equal(f.members.get(f.p,a.successorId).task_id,null);
 assert.equal(f.api.blocked(f.p).size,2);assert.equal(f.posts.length,3);
 f.members.releaseTask(f.p,f.source.id,{...f.lease,workReconciled:true});await f.poll();assert.equal(f.status().state,'needs_reconciliation');
 Object.assign(f.task,{state:'completed',revision:6,evidenceId:'verified'});await f.poll();assert.equal(f.status().state,'received');
 assert.equal(f.posts.length,3);
});
test('malformed or overreaching Lead response cannot hire, retry requires exact previous attempt',async t=>{
 const f=setup(t,{review:{decision:'prepare',next:'ok',role:'lead'}});const a=await f.start();await f.poll(3);
 assert.equal(f.status().state,'lead_hold');assert.equal(f.roster().length,2);
 await f.start();await f.poll();assert.equal(f.posts.length,1);
 f.opts.review=null;await Promise.all([f.start({retryOf:a.successorId}),f.start({retryOf:a.successorId})]);
 await f.poll(8);assert.equal(f.status().state,'received');assert.equal(f.roster().length,3);
});
test('scope, quota, stale version, confirmation and capacity gates',async t=>{
 const f=setup(t,{work:true,full:true});
 for(const args of [{reason:'quota'},{confirm:false},{taskRevision:3},{leadId:f.source.id},{expectedGeneration:2}])
  await assert.rejects(f.start(args));
 assert.equal(f.posts.length,0);await f.start();await f.poll(4);
 assert.equal(f.status().state,'no_capacity');assert.equal(f.roster().length,2);
});
test('task changes during review prevent hire',async t=>{
 const f=setup(t,{work:true});await f.start();await f.poll();f.task.revision++;await f.poll();
 assert.equal(f.status().state,'scope_changed');assert.equal(f.creates.length,0);
});
for(const [key,state,count] of [['unverified','needs_review',1],['wrong','scope_changed',1],['unready','enrolling',1],['badAck','ack_unverified',2]]){
 test('no delivery or completion on '+key,async t=>{
  const f=setup(t,{[key]:true});await f.start();await f.poll(8);
  assert.equal(f.status().state,state);assert.equal(f.posts.length,count);assert.equal(f.creates.length,1);
 });
}
test('operator rejects ordinary chat, missing grants and injected destinations',async()=>{
 const request={action:'startLeadSuccession',projectKey:'p'};
 let calls=0,denied='createEmployeeChat';
 const run=createTeamOperator({service:{startLeadSuccession(){calls++;}},authorize:async(_,q)=>q.action!==denied,authorizeTalent:async()=>true});
 const owner={kind:'local-console'};
 await assert.rejects(run(owner,request));denied=null;
 await assert.rejects(run({kind:'agent'},request));await assert.rejects(run(owner,{...request,url:'x'}));
 assert.equal(calls,0);await run(owner,request);assert.equal(calls,1);
});
test('employee panel requires explicit confirmation and sends only pinned identity and task',async()=>{
 const node=(tag,text)=>({tag,text,children:[],append(...xs){this.children.push(...xs);},setAttribute(){},focus(){}});
 const body=node('div'),m={id:'dev',role:'developer',generation:3,state:'idle',chatBinding:{state:'bound'}},lead={...m,id:'L',role:'lead'};
 const b={members:[m,lead],roleDetails:{developer:{}},leadSuccessionAvailable:true,operatorControls:{startLeadSuccession:true},
  onboarding:[{memberId:'L',generation:3,ready:true}]};
 let yes=false,live=true,request;
 renderSuccession({node,body,b,m,current:()=>live,submit:x=>request=x,confirm:async()=>yes});
 const rows=body.children[0].children,btn=rows.find(x=>x.tag==='button');
 const note=rows.flatMap(x=>x.children).find(x=>x.tag==='textarea');note.value='续接';
 await btn.onclick();assert.equal(request,undefined);yes=true;live=false;await btn.onclick();assert.equal(request,undefined);
 live=true;await btn.onclick();assert.equal(request.expectedGeneration,3);assert.equal(request.leadId,'L');assert.equal(request.taskId,null);
});
test('revoked authorization stops queued actions before any provider post',async t=>{
 const f=setup(t);await f.start();f.opts.denied=true;await f.poll(3);
 assert.equal(f.status().state,'needs_review');assert.equal(f.roster().length,2);assert.deepEqual(f.posts,[]);
});
test('summary report reuses its own request after lost reply, with no extra hire',async t=>{
 const f=setup(t,{lost:3});await f.start();await f.poll(6);
 assert.equal(f.status().state,'report_pending');f.restart();await f.poll(4);
 assert.equal(f.status().state,'received');assert.equal(f.posts.length,3);assert.equal(f.creates.length,1);
});


test('actual ChatDock outer escape envelope and exact structured fence preserve verified succession receipts',async t=>{
 const f=setup(t,{wrapped:true});await f.start();await f.poll(12);
 assert.equal(f.status().state,'received');assert.equal(f.posts.length,3);assert.equal(f.creates.length,1);
});
test('arbitrary text after a provider envelope cannot trigger recruitment',async t=>{
 const f=setup(t,{malformedEnvelope:true});await f.start();await f.poll(6);
 assert.equal(f.status().state,'lead_hold');assert.equal(f.creates.length,0);assert.equal(f.posts.length,1);
});

test('owner-approved assistant succession never sends Lead an HR review or hires before exact assistant review',async t=>{
 const f=setup(t);
 await f.api.start(f.p,f.args,{reviewByAssistant:true});assert.equal(f.status().state,'assistant_review');
 await f.poll(4);assert.equal(f.posts.length,0);assert.equal(f.roster().length,2);
 const r=f.api.assistantReviews(f.p)[0];assert.equal(r.reviewer,'assistant');
 const input={memberId:r.memberId,expectedGeneration:r.generation,successorId:r.successorId,expectedDigest:r.reviewDigest,decision:'prepare',note:'核对原任务，接替只移交摘要',confirm:true};
 await assert.rejects(f.api.reviewAssistant(f.p,{...input,expectedDigest:'0'.repeat(64)}),/stale/);
 f.restart();await f.api.reviewAssistant(f.p,input);await f.poll(8);
 assert.equal(f.status().state,'received');assert.equal(f.creates.length,1);
 assert.equal(f.posts.length,2);assert.ok(f.posts.some(p=>p.text.includes('ACK-HANDOFF')));assert.ok(f.posts.some(p=>p.text.includes('接替员工已签收')));
 await assert.rejects(f.api.reviewAssistant(f.p,input),/stale/);
});
