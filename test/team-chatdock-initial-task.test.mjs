import test from 'node:test';
import assert from 'node:assert/strict';
import {createChatDockClient} from '../console/team-chatdock-client.mjs';
import {createChatDockInitialTask,initialTaskProviderKey} from '../console/team-chatdock-initial-task.mjs';
import {createInitialTaskPoller} from '../console/team-initial-task-poller.mjs';
import {createTeamChatBridge} from '../console/team-chat-bridge.mjs';

const projectKey='lab',accountId='11111111-1111-1111-1111-111111111111',projectId='g-p-'+'1'.repeat(32);
const conversationId='22222222-2222-2222-2222-222222222222',dispatchId='33333333-3333-3333-3333-333333333333';
const jobId='44444444-4444-4444-4444-444444444444',memberId='dev';
const scope={projectKey,memberId,generation:1,dispatchId,taskId:'snake',taskRevision:2};
const config={projectKey,accountId,projectId};
function setup(){
 let job,posts=0,text,now=0;
 const d={project_key:projectKey,id:dispatchId,task_id:scope.taskId,member_id:memberId,generation:1,task_revision:2,state:'sending',updated_at:1};
 const m={id:memberId,generation:1,session_key:conversationId,state:'working',task_id:scope.taskId,dispatch_id:dispatchId,role:'developer',name:'Dev'};
 const task={id:scope.taskId,revision:3,state:'assigned',memberId,requiredRole:'developer',executionHold:false,
  hierarchicalPlan:{memberId,generation:1},title:'Snake Movement',requirements:'Implement step',acceptance:['Pass fixture']};
 const lane={kind:'task',id:'response-lane',project:projectKey,member:memberId,generation:1,state:'running',work_key:'task:'+dispatchId};
 const work={dispatch_id:dispatchId,task_id:task.id,member_id:memberId,generation:1,state:'active',path:'/must-not-leak'};
 const stores={members:{get:()=>m},tasks:{get:()=>task},dispatches:{get:()=>d,unsettled:()=>[d]},workspaces:{list:()=>[work]},
  execution:{find:()=>lane},chatRegistry:{get:()=>({member_id:memberId,generation:1}),verification:()=>({account_id:accountId,generation:1}),
   listProjects:()=>[{project_key:projectKey,provider_project_id:projectId}]}};
 const policy={authorized:true,paused:false,allowHierarchicalPlanExecution:true,allowInitialTaskDelivery:true};
 const client=createChatDockClient({token:'fixture',initialTaskWriteScopes:[config],fetchImpl:async(url,opts)=>{
  const path=url.pathname.split('/').at(-1);let value;
  if(path==='runtime')value={protocolVersion:13,providerApiVersion:'1.1',ready:true,capabilities:{modelModeSelection:true,
   modelModes:['instant'],persistentRequestIds:true,verifiedCompletion:true,jobReconciliation:true}};
  else if(path==='accounts')value={accounts:[{id:accountId,profileId:accountId,authorized:true,state:'ready'}]};
  else if(path==='projects')value={projects:[{id:projectId}]};
  else if(path==='project-conversations')value={projectId,conversations:[{id:conversationId,projectId}],cursor:null};
  else if(path==='active-job')value={runtime:{known:true,state:'idle'}};
  else if(path==='messages'){
   const payload=JSON.parse(opts.body);posts++;text=payload.text;
   assert.equal(payload.requestId,dispatchId);assert.equal(payload.modelMode,'instant');
   job={id:jobId,accountId,projectId,conversationId,requestId:payload.requestId,status:'submitting',submitted:false};
   value={job};
  }else if(path==='jobs'){
   if(!job)return new Response('{}',{status:404});
   value={job};
  }else throw Error('unexpected path '+path);
  return new Response(JSON.stringify(value));
 }});
 const initial=createChatDockInitialTask({client,scopes:[config]}),provider=initial.provider(stores,async()=>policy);
 const bridge=createTeamChatBridge({providers:new Map([[initialTaskProviderKey,provider]]),resolveSession:s=>initial.resolve(s,stores)});
 const send=()=>bridge.send({scope,deliveryKey:dispatchId,context:{digest:'a'.repeat(64),unknownSecret:'never-send-this'}});
 let ack=0;
 const poll=createInitialTaskPoller({initial,stores,clock:()=>++now,intervalMs:0,recordAck:()=>ack++,
  dispatcher:{reconcileAcknowledgment:async(p,id,r)=>{
   assert.equal(await bridge.verifyAck(scope,r),true);d.state='acknowledged';return d;
  }},
  taskResponse:{reconcile:async()=>{
   if(!await initial.verifyResponse(lane,{},stores))throw Error('task_response_completion_unverified');
   lane.state='settled';return lane;
  }}});
 return {client,initial,bridge,send,poll,policy,d,task,m,lane,storeJob:x=>{job={...job,...x};},counts:()=>[posts,ack],text:()=>text};
}
test('first authorized initial task uses one POST, then reconciles delivery and reply as distinct states',async()=>{
 const f=setup();
 assert.equal(createChatDockClient({token:'fixture'}).postInitialTask,undefined);
 assert.equal((await f.bridge.availability(scope)).mode,'automatic');
 const r=await f.send();
 assert.equal(await f.bridge.verifyAck(scope,r),false);
 assert.match(f.text(),/Snake Movement/);assert.doesNotMatch(f.text(),/must-not-leak|never-send-this/);
 f.d.state='uncertain';
 assert.equal(await f.poll(projectKey,f.policy),null);
 f.storeJob({status:'sent',submitted:true,projectVerified:true,userMessageId:'u',conversationId:'other'});
 assert.equal(await f.poll(projectKey,f.policy),null);
 assert.equal(f.d.state,'uncertain');
 f.storeJob({conversationId});
 assert.equal(await f.poll(projectKey,f.policy),null);
 assert.equal(f.d.state,'acknowledged');assert.equal(f.lane.state,'running');
 f.storeJob({status:'complete',completionVerified:true,assistantMessageId:'a'});
 assert.equal((await f.poll(projectKey,f.policy)).state,'settled');
 assert.equal(f.task.state,'assigned');
 assert.deepEqual(f.counts(),[1,1]);
});
test('policy, held plans and a changed lease never authorize a POST',async()=>{
 const f=setup();
 f.policy.allowInitialTaskDelivery=false;
 assert.equal((await f.bridge.availability(scope)).mode,'manual');
 await assert.rejects(f.send(),/bridge_manual_delivery_required/);
 f.policy.allowInitialTaskDelivery=true;
 f.task.executionHold=true;
 await assert.rejects(f.send(),/bridge_session_unverified/);
 f.task.executionHold=false;f.m.dispatch_id='different-dispatch';
 await assert.rejects(f.send(),/chatdock_initial_task_lease_mismatch/);
 assert.deepEqual(f.counts(),[0,0]);
});
test('ChatDock sends only the matching design method and preserves the request at the transport limit',async()=>{
 const designer=setup();
 designer.task.requiredRole=designer.m.role='designer';
 designer.task.title='高保真设计稿';
 await designer.send();
 assert.match(designer.text(),/沿用品牌/);
 assert.doesNotMatch(designer.text(),/软键盘|最小实验|never-send-this/);
 assert.equal(designer.counts()[0],1);
 const regular=setup();await regular.send();
 assert.doesNotMatch(regular.text(),/岗位建议/);
 const full=setup();
 full.task.requirements='fix '+'x'.repeat(22000-regular.text().length+full.task.requirements.length-4);
 await full.send();
 assert.equal(full.text().length,22000);
 assert.ok(full.text().includes(full.task.requirements));
 assert.doesNotMatch(full.text(),/岗位建议/);
});
