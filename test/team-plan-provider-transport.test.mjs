import test from 'node:test';
import assert from 'node:assert/strict';
import {createChatDockClient} from '../console/team-chatdock-client.mjs';
import {createChatDockPlanReviewTransport} from '../console/team-chatdock-plan-review-transport.mjs';
const accountId='1a111111-1111-1111-1111-111111111111';
const projectId='g-p-'+'1'.repeat(32);
const projectKey='snake';
const sessionKey='2b222222-2222-2222-2222-222222222222';
const operationId='3c333333-3333-3333-3333-333333333333';
const scope={projectKey,accountId,projectId};
const memberId='alice';
const identity={projectKey,memberId,sessionKey,generation:1};
const goodJob={id:'4d444444-4444-4444-4444-444444444444',accountId,projectId,projectVerified:true,conversationId:sessionKey,
 requestId:operationId,status:'complete',submitted:true,completionVerified:true,userMessageId:'prompt',assistantMessageId:'reply',assistantText:'{}'};

test('authorized Provider adapter validates membership, idle state and exact completed receipt',async()=>{
 let post=0,generation=1,job=goodJob,busy=false,last;
 const client=createChatDockClient({token:'test-only',planReviewWriteScopes:[scope],fetchImpl:async(url,options)=>{
  const route=url.pathname.split('/').at(-1);let data;
  if(route==='runtime')data={protocolVersion:13,providerApiVersion:'1.1',ready:true,capabilities:{modelModeSelection:true,
   modelModes:['instant'],persistentRequestIds:true,verifiedCompletion:true,jobReconciliation:true}};
  else if(route==='accounts')data={accounts:[{id:accountId,profileId:accountId,authorized:true,state:'ready'}]};
  else if(route==='projects')data={projects:[{id:projectId}]};
  else if(route==='project-conversations')data={projectId,conversations:[{id:sessionKey,projectId}],cursor:null};
  else if(route==='active-job')data={runtime:{known:true,state:busy?'busy':'idle'}};
  else if(route==='messages'){post++;last=JSON.parse(options.body);data={state:'accepted'};}
  else if(route==='jobs')data={job};
  else throw Error('unexpected endpoint: '+route);
  return new Response(JSON.stringify(data));
 }});
 const stores={members:{get:()=>({session_key:sessionKey,generation})},chatRegistry:{
  get:()=>({member_id:memberId,generation}),verification:()=>({account_id:accountId,generation}),
  listProjects:()=>[{project_key:projectKey,provider_project_id:projectId}]}};
 const transport=createChatDockPlanReviewTransport({client,scopes:[scope]});
 assert.equal(await transport.ready(identity,stores),true);
 busy=true;await assert.rejects(transport.send({...identity,operationId,text:'fixture'},stores),/send_denied/);
 assert.equal(post,0);
 busy=false;await transport.send({...identity,operationId,text:'fixture'},stores);
 assert.deepEqual([post,last.modelMode,last.requestId,last.projectId],[1,'instant',operationId,projectId]);
 const valid=await transport.inspect({...identity,operationId},stores);
 assert.equal(valid.verified,true);assert.equal(valid.memberId,memberId);
 for(const bad of [{projectId:'g-p-'+'a'.repeat(32)},{accountId:'wrong-account'},{conversationId:'wrong-chat'},
  {requestId:'wrong-invite'},{completionVerified:false},{userMessageId:'reply'}]){
  job={...goodJob,...bad};
  assert.equal(await transport.inspect({...identity,operationId},stores),null);
 }
 generation=2;job=goodJob;
 assert.equal(await transport.inspect({...identity,operationId},stores),null);
 assert.equal(createChatDockClient({token:'test-only'}).postPlanReviewMessage,undefined);
});
