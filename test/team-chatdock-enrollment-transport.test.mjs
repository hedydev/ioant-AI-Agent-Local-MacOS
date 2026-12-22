import test from 'node:test';
import assert from 'node:assert/strict';
import {createChatDockClient} from '../console/team-chatdock-client.mjs';
import {createChatDockEnrollmentTransport} from '../console/team-chatdock-enrollment-transport.mjs';
const id=n=>'aabbccdd-1111-4222-8333-'+String(n).padStart(12,'0');
const config={projectKey:'lab',accountId:id(1),projectId:'g-p-'+'a'.repeat(32)};
const session=id(2),operationId=id(3),digest='b'.repeat(64);
const scope={projectKey:'lab',memberId:'employee',sessionKey:session,generation:1,operationId,digest};
function fixture({wrong=false,wrongAck=false,personaReply=null,rawTrailing='',personaEnabled=false,verification=true,runtimeReady=true,inspectionOnly=false}={}){
 const posts=[],inspections=[];
 const fetchImpl=async(url,opts)=>{
  const route=url.pathname.slice('/v1/provider/'.length),body=opts.body?JSON.parse(opts.body):null;
  assert.equal(url.hostname,'127.0.0.1');assert.equal(opts.redirect,'error');
  if(opts.method==='POST'){
   posts.push([route,body]);return Response.json({job:{id:'job'}});
  }
  if(route==='runtime')return Response.json({protocolVersion:13,providerApiVersion:'1.1',ready:true,capabilities:{
   verifiedCompletion:true,persistentRequestIds:true,modelModeSelection:true,modelModes:['instant'],createConversation:runtimeReady}});
  if(route==='accounts')return Response.json({accounts:[{id:config.accountId,profileId:config.accountId,authorized:true,state:'ready'}]});
  if(route==='projects')return Response.json({projects:[{id:config.projectId}]});
  if(route==='project-conversations')return Response.json({projectId:config.projectId,cursor:null,conversations:[{id:session,projectId:config.projectId}]});
  if(route==='jobs')return Response.json({job:{id:'job',requestId:operationId,accountId:config.accountId,projectId:config.projectId,
   conversationId:wrong?id(80):session,projectVerified:true,completionVerified:true,status:'complete',submitted:true,
   userMessageId:'user',assistantMessageId:'assistant',assistantText:wrongAck?'READY':'ACK-ONBOARDING '+operationId+' '+digest+(personaReply!==null?'\nPERSONA '+JSON.stringify(personaReply):rawTrailing)}});
  assert.fail('unexpected route '+route);
 };
 const member={id:scope.memberId,session_key:session,generation:1,state:'idle',task_id:null};
 const stores={members:{get:()=>member},chatRegistry:{get:()=>({member_id:member.id,generation:1}),
  verification:()=>verification?{account_id:config.accountId,generation:1}:null,
  listProjects:()=>[{project_key:config.projectKey,provider_project_id:config.projectId}]}};
 const client=createChatDockClient({token:'qa-fixture',fetchImpl,...(inspectionOnly?{}:{enrollmentWriteScopes:[config]})});
 const bridge=createChatDockEnrollmentTransport({client,scopes:[config],inspectionOnly,personaEnabled,onInspection:e=>inspections.push(e.state)});
 return {client,bridge,posts,inspections,stores,scope:{...scope,packet:{digest,employee:{projectKey:'lab',memberId:'employee',generation:1},roleGuide:{role:'qa'}}}};
}
test('only explicit configured scope can create; read-only clients still have no new POST methods',async()=>{
 const f=fixture();
 const dry=createChatDockClient({token:'test'});
 assert.equal(dry.createEnrollmentConversation,undefined);assert.equal(dry.postEnrollmentMessage,undefined);
 assert.throws(()=>f.client.createEnrollmentConversation({accountId:id(6),projectId:config.projectId,requestId:operationId,text:'x'}),/scope_mismatch/);
 assert.equal(f.posts.length,0);
 await f.bridge.employeeChatCreator.createConversation({...config,requestId:operationId,text:'initial label'});
 assert.equal(f.posts[0][0],'conversations');assert.equal(f.posts[0][1].requestId,operationId);
});
test('initialization posts the exact packet then separately verifies matching conversation and marker',async()=>{
 const f=fixture();const transport=f.bridge.employeeOnboardingTransport;
 await transport.send(f.scope,f.stores);
 assert.equal(f.posts[0][0],'conversations/'+session+'/messages');
 const text=f.posts[0][1].text;
 assert.deepEqual(JSON.parse(text.split('\nPacket: ')[1]),f.scope.packet);
 assert.equal(f.posts[0][1].modelMode,'instant');
 assert.equal((await transport.inspect(scope,f.stores)).acknowledged,true);
});
test('cross-chat, altered ack and unverified registry do not show ready',async()=>{
 for(const flags of [{wrong:true},{wrongAck:true},{verification:false}]){
  const f=fixture(flags);assert.equal(await f.bridge.employeeOnboardingTransport.inspect(scope,f.stores),null);
 }
});
test('missing creation capability and unverified registry prohibit writes',async()=>{
 const f=fixture({runtimeReady:false,verification:false});
 await assert.rejects(f.bridge.employeeChatCreator.createConversation({...config,requestId:operationId,text:'x'}),/create_denied/);
 await assert.rejects(f.bridge.employeeOnboardingTransport.send(f.scope,f.stores),/send_denied/);
 assert.equal(f.posts.length,0);
});

test('reconciliation can verify a receipt with the real GET-only client and cannot send',async()=>{
 const f=fixture({inspectionOnly:true});
 assert.equal(f.client.postEnrollmentMessage,undefined);
 assert.equal((await f.bridge.employeeOnboardingTransport.inspect(scope,f.stores)).acknowledged,true);
 await assert.rejects(f.bridge.employeeOnboardingTransport.send(f.scope,f.stores),/send_denied/);
 assert.equal(await f.bridge.employeeChatCreator.authorize({project_key:'lab'}),false);
 await assert.rejects(f.bridge.employeeChatCreator.createConversation(config),/create_denied/);
 assert.deepEqual(f.inspections,['acknowledgement_verified']);
 assert.equal(f.posts.length,0);
});
test('reconciliation reports an ACK mismatch without accepting or leaking the reply',async()=>{
 const f=fixture({inspectionOnly:true,wrongAck:true});
 assert.equal(await f.bridge.employeeOnboardingTransport.inspect(scope,f.stores),null);
 assert.deepEqual(f.inspections,['acknowledgement_mismatch']);
 assert.equal(f.posts.length,0);
});

test('optional persona reuses the verified onboarding request and rejects foreign conversation',async()=>{
 const personaReply={name:'墨芽',gender:'unspecified',personality:'curious',hobbies:['plants','reading']};
 const f=fixture({personaEnabled:true,personaReply});
 await f.bridge.employeeOnboardingTransport.send(f.scope,f.stores);
 assert.match(f.posts[0][1].text,/Optional avatar profile/);
 assert.equal(f.posts[0][1].requestId,operationId);
 assert.deepEqual((await f.bridge.employeeOnboardingTransport.inspect(scope,f.stores)).persona,personaReply);
 assert.equal(f.posts.length,1);
 const other=fixture({personaEnabled:true,personaReply,wrong:true});
 assert.equal(await other.bridge.employeeOnboardingTransport.inspect(scope,other.stores),null);
 const noProfile=fixture({personaEnabled:true,personaReply:{...personaReply,name:'<script>'}});
 const proof=await noProfile.bridge.employeeOnboardingTransport.inspect(scope,noProfile.stores);
 assert.equal(proof.acknowledged,true);assert.equal(proof.persona,undefined);
});

test('authenticated first-line ACK is retained but malformed optional persona is never stored or replayed',async()=>{
 const f=fixture({personaEnabled:true,inspectionOnly:true,rawTrailing:'\n**PERSONA**: invalid optional content'});
 const proof=await f.bridge.employeeOnboardingTransport.inspect(scope,f.stores);
 assert.equal(proof.acknowledged,true);assert.equal(proof.persona,undefined);assert.equal(f.posts.length,0);
 const bad=fixture({personaEnabled:true,inspectionOnly:true,wrongAck:true,rawTrailing:'\nPERSONA {}'});
 assert.equal(await bad.bridge.employeeOnboardingTransport.inspect(scope,bad.stores),null);
 assert.equal(bad.posts.length,0);
});
