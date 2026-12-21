import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {createChatDockClient} from '../console/team-chatdock-client.mjs';
import {createProviderNodeDirectory} from '../console/team-provider-node-directory.mjs';
import {openProviderNodeLeases} from '../console/team-provider-node-leases.mjs';
import {createProviderLeaseReconciler} from '../console/team-provider-lease-reconcile.mjs';

const accountId='11111111-1111-4111-8111-111111111111';
const conversationId='22222222-2222-4222-8222-222222222222';
const requestId='33333333-3333-4333-8333-333333333333';
const retained='44444444-4444-4444-8444-444444444444';
const projectId='g-p-'+'a'.repeat(32);
const nodes=['original','replacement'].map((id,i)=>({id,port:38590+i,label:id,tokenFile:'/fixture/'+id,accountId,profileId:accountId}));
const basePin={nodeId:'original',projectKey:'lab',memberId:'developer-a',generation:1,accountId,profileId:accountId,providerProjectId:projectId,conversationId};

test('isolated Provider flow never re-submits after a lost POST reply; only original GET can settle',async()=>{
 const root=mkdtempSync(join(tmpdir(),'black-relay-provider-round-trip-'));
 const db=join(root,'leases.sqlite');
 let leases=openProviderNodeLeases(db);
 let pin=basePin;
 let phase='lost';
 let accepted;
 const transport=[];
 const path='/v1/provider/conversations/'+conversationId;
 const allReads={
  '/v1/provider/runtime':{protocolVersion:13,providerApiVersion:'1.1',ready:true},
  '/v1/provider/accounts':{accounts:[{id:accountId,profileId:accountId,state:'ready',authorized:true}]},
  '/v1/provider/projects':{projects:[{id:projectId}]},
  '/v1/provider/project-conversations':{projectId,cursor:null,conversations:[{id:conversationId,projectId}]},
  [path+'/active-job']:{job:null,sendAdmission:{state:'eligible'},runtime:{known:true,active:false,matchesConversation:true,conversationId,state:'idle'}}
 };
 // Injected HTTP-protocol fixture: no socket, credentials or real Provider are reachable.
 const fetchImpl=async(url,init)=>{
  const node=nodes.find(n=>n.port===Number(url.port));
  assert.ok(node);
  assert.equal(init.headers.authorization,'Bearer fixture-'+node.id);
  if(url.pathname===path+'/messages'){
   assert.equal(init.method,'POST');
   assert.equal(node.id,'original');
   assert.equal(url.searchParams.get('accountId'),accountId);
   const body=JSON.parse(init.body);
   assert.equal(body.requestId,requestId);
   assert.equal(body.projectId,projectId);
   assert.equal(body.modelMode,'instant');
   transport.push(['POST',node.id,body.requestId]);
   accepted={job:{id:'fixture-job',accountId,projectId,conversationId,requestId,status:'complete',
    submitted:true,projectVerified:true,completionVerified:true,userMessageId:'user-fixture',assistantMessageId:'assistant-fixture'}};
   throw Error('fixture_reply_lost_after_acceptance');
  }
  assert.equal(init.method,'GET');
  if(url.pathname==='/v1/provider/jobs'){
   transport.push(['GET',node.id,url.searchParams.get('requestId')]);
   assert.equal(url.searchParams.get('accountId'),accountId);
   if(phase==='offline')throw Error('fixture_offline');
   if(phase==='wrong')return Response.json({job:{...accepted.job,conversationId:'wrong-chat'}});
   return Response.json(accepted);
  }
  assert.ok(Object.hasOwn(allReads,url.pathname));
  return Response.json(allReads[url.pathname]);
 };
 const client=node=>createChatDockClient({baseUrl:'http://127.0.0.1:'+node.port,token:'fixture-'+node.id,fetchImpl});
 const writer=createChatDockClient({baseUrl:'http://127.0.0.1:'+nodes[0].port,token:'fixture-original',fetchImpl,
  initialTaskWriteScopes:[{accountId,projectId}]});
 const stores={
  members:{get:()=>({generation:pin.generation,state:'idle',session_key:conversationId})},
  chatRegistry:{listProjects:()=>[{project_key:'lab',provider_project_id:projectId}],
   get:()=>({chat_id:conversationId,generation:pin.generation,member_id:pin.memberId}),
   verification:()=>({generation:pin.generation,account_id:accountId})}
 };
 const binding=()=>createProviderNodeDirectory({catalog:{schemaVersion:1,nodes,bindings:[pin]},
  readToken:file=>'fixture-'+file.split('/').at(-1),fetchImpl})
  .resolveVerifiedBinding(pin.projectKey,pin.memberId,pin.generation,stores);
 try{
  const verified=await binding();
  assert.deepEqual(verified,basePin);
  const reservation=leases.reserve({requestId,scope:verified});
  assert.equal(reservation.state,'reserved');
  const {leaseId}=reservation.lease;
  // Persist before POST. Losing that reply does not tell us that POST failed.
  leases.markStarting(requestId,leaseId);
  await assert.rejects(writer.postInitialTask({accountId,projectId,conversationId,requestId,text:'Synthetic transport fixture only.'}),
   /fixture_reply_lost_after_acceptance/);
  assert.deepEqual(transport,[['POST','original',requestId]]);
  leases.markUncertain(requestId,leaseId);
  leases.close();
  leases=openProviderNodeLeases(db);
  assert.equal(leases.inspect(requestId).state,'needs_reconciliation');
  assert.equal(leases.reserve({requestId,scope:basePin}).state,'replayed');
  pin={...basePin,nodeId:'replacement',generation:2};
  const replacement=await binding();
  assert.deepEqual(replacement,pin);
  assert.equal(leases.reserve({requestId:retained,scope:replacement}).state,'conversation_occupied');
  const reconcile=createProviderLeaseReconciler({leases,readClientForNode:id=>client(nodes.find(n=>n.id===id))});
  for(phase of ['offline','wrong']){
   assert.equal((await reconcile(requestId)).state,'needs_reconciliation');
   assert.equal(leases.reserve({requestId:retained,scope:replacement}).state,'conversation_occupied');
  }
  phase='complete';
  assert.equal((await reconcile(requestId)).state,'settled');
  assert.equal(leases.inspect(requestId).scope.nodeId,'original');
  assert.equal((await reconcile(requestId)).state,'settled');
  assert.deepEqual(transport,[['POST','original',requestId],...Array.from({length:3},()=>['GET','original',requestId])]);
  assert.equal(leases.reserve({requestId:retained,scope:replacement}).state,'reserved');
 }finally{leases.close();rmSync(root,{recursive:true,force:true});}
});
