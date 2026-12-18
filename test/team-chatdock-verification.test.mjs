import test from 'node:test';
import assert from 'node:assert/strict';
import {inspectProviderCreation,inspectProviderRuntime,inspectProviderJob,inspectProviderActivity,inspectProviderModel,verifyChatDockMembership} from '../console/team-chatdock-verification.mjs';
const scope={accountId:'a',projectId:'p',conversationId:'c',requestId:'r'};
const runtime={protocolVersion:13,providerApiVersion:'1.1',ready:true};
test('completion requires exact scope and positive final evidence',()=>{
 const job={...scope,id:'j',projectVerified:true,status:'complete',submitted:true,completionVerified:true,userMessageId:'u',assistantMessageId:'v'};
 assert.equal(inspectProviderJob({job},scope).completed,true);
 for(const patch of [{accountId:'b'},{requestId:'other'},{conversationId:'other'},{projectId:'other'},{projectVerified:false},{completionVerified:false},{assistantMessageId:''},{status:'uncertain'}])assert.equal(inspectProviderJob({job:{...job,...patch}},scope).completed,false);
 assert.equal(inspectProviderRuntime({...runtime,providerApiVersion:'1.0'}).compatible,false);
});
test('unknown activity is never interpreted as idle',()=>{
 assert.equal(inspectProviderActivity({runtime:{known:false,state:'idle'}}),'unknown');
 assert.equal(inspectProviderActivity({runtime:{known:true,state:'idle'},uncertainJob:{id:'j'}}),'unknown');
 assert.equal(inspectProviderActivity({runtime:{known:true,state:'idle'},job:{status:'streaming'}}),'busy');
 assert.equal(inspectProviderActivity({runtime:{known:true,state:'idle'}}),'idle');
});
test('membership requires authorized profile and exact paginated project',async()=>{
 const client={runtime:async()=>runtime,accounts:async()=>({accounts:[{id:'a',profileId:'a',authorized:true,state:'ready'}]}),projects:async()=>({projects:[{id:'p'}]}),projectConversations:async(_a,_p,cursor)=>({projectId:'p',conversations:cursor==='0'?[]:[{id:'c',projectId:'p'}],cursor:cursor==='0'?'next':null})};
 assert.equal((await verifyChatDockMembership(client,scope)).verified,true);
 assert.equal((await verifyChatDockMembership(client,{...scope,conversationId:'other'})).verified,false);
 assert.equal((await verifyChatDockMembership(client,scope,1)).reason,'page_limit');
 assert.equal((await verifyChatDockMembership({...client,projectConversations:async()=>({projectId:'p',conversations:[],cursor:'0'})},scope)).reason,'cursor_cycle');
 assert.equal((await verifyChatDockMembership({...client,accounts:async()=>({accounts:[]})},scope)).reason,'profile_not_ready');
});

test('Instant capability is not proof of model execution',()=>{
 assert.equal(inspectProviderRuntime(runtime).instantSelectionSupported,false);
 assert.equal(inspectProviderRuntime({...runtime,capabilities:{modelModeSelection:true,modelModes:['instant']}}).instantSelectionSupported,true);
 const job={...scope,id:'j',projectVerified:true,status:'complete',submitted:true,completionVerified:true,userMessageId:'u',assistantMessageId:'v',model:{requestedMode:'instant',selectedMode:'instant',verified:true}};
 assert.deepEqual(inspectProviderModel({job},scope),{state:'instant_picker_verified',pickerVerified:true,actualModelSlug:null});
 assert.equal(inspectProviderModel({job:{...job,model:{...job.model,verified:false}}},scope).pickerVerified,false);
 assert.equal(inspectProviderModel({job:{...job,requestId:'other'}},scope).state,'unknown');
});

test('missing or blank job scope never verifies completion',()=>{
 const job={id:'j',projectVerified:true,status:'complete',submitted:true,completionVerified:true,userMessageId:'u',assistantMessageId:'v'};
 for(const scope of [undefined,null,{}, {accountId:' ',requestId:'r',conversationId:'c',projectId:'p'}]){
  assert.deepEqual(inspectProviderJob({job:{...job,...scope}},scope),{state:'unverified',completed:false});
 }
});

test('creation exposes conversation identity only after verified completion',()=>{
 const creationScope={accountId:'a',projectId:'p',requestId:'r'};
 const job={...scope,id:'j',projectVerified:true,status:'complete',submitted:true,completionVerified:true,userMessageId:'u',assistantMessageId:'v'};
 assert.deepEqual(inspectProviderCreation({job},creationScope),{state:'complete',completed:true,jobId:'j',conversationId:'c'});
 for(const patch of [{accountId:'other'},{projectId:'other'},{requestId:'other'},{conversationId:''},{completionVerified:false},{status:'streaming'},{status:'uncertain'}]){
  const result=inspectProviderCreation({job:{...job,...patch}},creationScope);
  assert.equal(result.completed,false);assert.equal(result.conversationId,null);
 }
 assert.equal(inspectProviderCreation({job},null).completed,false);
});
