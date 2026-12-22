import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {openOwnerWorkChat,createOwnerWorkChat} from '../console/team-owner-work-chat.mjs';
import {openEmployeeExecution} from '../console/team-employee-execution.mjs';
import {openProviderNodeLeases} from '../console/team-provider-node-leases.mjs';
import {createLabProviderWorkChatRoute} from '../console/team-lab-provider-workchat-route.mjs';

function rig(t,{mixed=false,initialSelected=true,missingRoute=false}={}){
 const projectKey='ai-team-lab',projectId='g-p-'+'a'.repeat(32),conversationId=randomUUID(),accountId=randomUUID(),i7Account=randomUUID();
 const member={id:'lab-developer-a',name:'Dev A · synthetic',role:'developer',generation:1,session_key:conversationId,state:'idle'};
 const state={nodeId:'i7',revision:1,lose:true,wrong:false,disconnect:false,writes:[],polls:[],primaryWrites:[],primaryPolls:[],selected:initialSelected};
 const store=openOwnerWorkChat(':memory:'),execution=openEmployeeExecution(':memory:'),leases=openProviderNodeLeases(':memory:');
 t.after(()=>{store.close();execution.close();leases.close();});
 const a=id=>id==='i7'?i7Account:accountId;
 const directory={workChatTransport(id,p,c,write){
  if(p!==projectId||c!==conversationId)return null;
  return {accountId:a(id),profileId:a(id),client:{
   runtime:async()=>{if(state.disconnect&&id==='i7')throw Error('offline');return {protocolVersion:13,providerApiVersion:'1.1',ready:true,
    capabilities:{modelModeSelection:true,modelModes:['instant'],verifiedCompletion:true,persistentRequestIds:true,jobReconciliation:true}};},
   accounts:async()=>({accounts:[{id:a(id),profileId:a(id),authorized:true,state:'ready'}]}),
   projects:async()=>({projects:[{id:projectId}]}),
   projectConversations:async()=>({projectId,conversations:[{id:conversationId,projectId}],cursor:null}),
   activeJob:async()=>({job:null,sendAdmission:{state:'eligible'},runtime:{known:true,state:'idle',active:false,matchesConversation:true,conversationId}}),
   ...(write?{postOwnerWorkChat:async payload=>{
    state.writes.push([id,payload.accountId,payload.requestId]);
    if(state.lose)throw Error('socket_closed_after_post');
    return {job:receipt(id,payload.requestId)};
   }}:{}),
   jobByRequest:async(account,requestId)=>{
    assert.equal(account,a(id));state.polls.push(id);
    if(state.disconnect&&id==='i7')throw Error('offline');
    return {job:receipt(id,requestId)};
   }
  }};
 }};
 function receipt(id,requestId){
  return {id:randomUUID(),accountId:a(id),projectId,conversationId:state.wrong?randomUUID():conversationId,requestId,
   status:'complete',projectVerified:true,completionVerified:true,submitted:true,userMessageId:'user',assistantMessageId:'assistant',
   assistantText:'i7 QA ready',submittedAt:1000,assistantMessageCreatedAt:1001};
 }
 const selection={pin:()=>({nodeId:state.nodeId,revision:state.revision,projectId,conversationId})};
 const selectedNodeRoute=createLabProviderWorkChatRoute({selection,directory,leases});
 const primary=directory.workChatTransport('m1',projectId,conversationId,true).client;
 const client={...primary,postOwnerWorkChat:async payload=>{
  state.primaryWrites.push(payload.requestId);
  if(state.lose)throw Error('primary_connection_closed');
  return {job:receipt('m1',payload.requestId)};
 },jobByRequest:async(account,requestId)=>{
  assert.equal(account,accountId);state.primaryPolls.push(requestId);return {job:receipt('m1',requestId)};
 }};
 const api=createOwnerWorkChat({selectedNodeRoute:missingRoute?null:selectedNodeRoute,...(mixed?{client,selectNodeForScope:()=>state.selected}:{}),scopes:[{projectKey,accountId,projectId}],store,
  members:{get:()=>member},execution,chatRegistry:{get:()=>({member_id:member.id,generation:1}),verification:()=>({account_id:accountId,generation:1}),
   listProjects:()=>[{project_key:projectKey,provider_project_id:projectId}]},allowed:async p=>p===projectKey});
 return {api,projectKey,leases,state,i7Account,input:{memberId:member.id,expectedGeneration:1,messageId:randomUUID(),body:'Synthetic QA only; reply in text without tools.'}};
}
test('bound i7 receives the sole send and original route returns the reply after a lost acknowledgement',async t=>{
 const f=rig(t), {api,projectKey:p,input,state}=f;
 assert.equal((await api.send(p,input)).state,'uncertain');
 assert.equal(state.writes.length,1);assert.deepEqual(state.writes[0].slice(0,2),['i7',f.i7Account]);
 const requestId=state.writes[0][2];
 assert.equal(f.leases.inspect(requestId).state,'needs_reconciliation');
 state.nodeId='m1';state.revision++;
 assert.equal((await api.send(p,input)).state,'uncertain');
 await api.send(p,{...input,messageId:randomUUID()});
 assert.equal(state.writes.length,1);
 state.disconnect=true;
 assert.equal((await api.reconcile(p,input)).state,'uncertain');
 state.disconnect=false;
 state.wrong=true;
 assert.equal((await api.reconcile(p,input)).state,'uncertain');
 state.wrong=false;
 assert.equal((await api.reconcile(p,input)).reply,'i7 QA ready');
 assert.deepEqual(state.polls,['i7','i7','i7']);
 assert.equal(f.leases.inspect(requestId).state,'settled');
 assert.equal((await api.list(p,input)).messages[0].reply,'i7 QA ready');
});
test('offline selected node stops before submission and does not fall back',async t=>{
 const f=rig(t);f.state.disconnect=true;
 assert.equal((await f.api.send(f.projectKey,f.input)).state,'not_sent');
 assert.deepEqual(f.state.writes,[]);
 assert.deepEqual(f.state.polls,[]);
});

test('mixed chat mode keeps an in-flight selected request on i7 after rollout flag changes', async t=>{
 const {api,projectKey,input,state}=rig(t,{mixed:true});
 assert.equal((await api.send(projectKey,input)).state,'uncertain');
 assert.equal(state.writes.length,1);
 state.selected=false;
 assert.equal((await api.reconcile(projectKey,input)).state,'complete');
 assert.deepEqual(state.polls,['i7']);
 assert.equal(state.primaryPolls.length,0);
 assert.equal(state.primaryWrites.length,0);
 state.lose=false;
 assert.equal((await api.send(projectKey,{...input,messageId:randomUUID()})).state,'complete');
 assert.equal(state.primaryWrites.length,1);
 assert.equal(state.writes.length,1);
 assert.equal((await api.list(projectKey,input)).messages.length,2);
});
test('mixed chat mode keeps a primary receipt on its original path after selecting i7', async t=>{
 const {api,projectKey,input,state}=rig(t,{mixed:true,initialSelected:false});
 assert.equal((await api.send(projectKey,input)).state,'uncertain');
 assert.equal(state.primaryWrites.length,1);
 state.selected=true;
 assert.equal((await api.reconcile(projectKey,input)).state,'complete');
 assert.deepEqual(state.primaryPolls,state.primaryWrites);
 assert.equal(state.writes.length,0);
 assert.equal(state.polls.length,0);
});
test('mixed chat mode does not fall back to the primary node when an intended i7 send is blocked', async t=>{
 const {api,projectKey,input,state}=rig(t,{mixed:true});
 state.disconnect=true;
 assert.equal((await api.send(projectKey,input)).state,'not_sent');
 assert.equal(state.writes.length,0);
 assert.equal(state.primaryWrites.length,0);
});

test('configured selected scope fails closed when the directory cannot create a route', async t=>{
 const {api,projectKey,input,state}=rig(t,{mixed:true,missingRoute:true});
 assert.equal(await api.availability(projectKey,input.memberId,1),false);
 assert.equal((await api.send(projectKey,input)).state,'not_sent');
 assert.equal(state.primaryWrites.length,0);
});
