import {createChatDockClient} from '../console/team-chatdock-client.mjs';
import {pathToFileURL} from 'node:url';
import {createChatDockHandoffRevocation} from '../console/team-chatdock-revocation.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {openTeamService} from '../console/team-service.mjs';
import {createTeamOperator} from '../console/team-operator.mjs';

test('isolated Team service: old binding fenced, signed target alone initializes, and no task or duplicate send runs',async t=>{
 const root=mkdtempSync(join(tmpdir(),'signed-chat-switch-'));
 const projectKey='fixture',providerProjectId='g-p-'+'a'.repeat(32);
 let accountId=randomUUID();
 const oldChat=randomUUID(),newChat=randomUUID();
 const url=id=>'https://chatgpt.com/g/'+providerProjectId+'/c/'+id;
 let oldBusy=true,history=[],initialization=null,allowAck=false;
 let verifiedFence=null;const sending=[];
 let provider={
  runtime:async()=>({protocolVersion:13,providerApiVersion:'1.1',ready:true,capabilities:{modelModeSelection:true,
   modelModes:['instant'],persistentRequestIds:true,verifiedCompletion:true,jobReconciliation:true}}),
  accounts:async()=>({accounts:[{id:accountId,profileId:accountId,authorized:true,state:'ready'}]}),
  projects:async()=>({projects:[{id:providerProjectId}]}),
  projectConversations:async()=>({projectId:providerProjectId,conversations:[oldChat,newChat].map(id=>({id,projectId:providerProjectId})),cursor:null}),
  activeJob:async(_account,id)=>({runtime:{known:true,state:id===oldChat&&oldBusy?'busy':'idle',matchesConversation:true,conversationId:id},
   sendAdmission:id===oldChat&&verifiedFence?{state:'unavailable',code:'CHAT_WRITE_FENCED'}:{state:'eligible'}}),
  writeFenceStatus:async(a,p,id)=>{assert.deepEqual([a,p,id],[accountId,providerProjectId,oldChat]);return {fence:verifiedFence};},
  conversation:async(_account,id)=>{assert.equal(id,newChat);return {conversation:{id,projectId:providerProjectId,complete:true,messages:history}};},
  postOwnerWorkChat:async()=>{throw Error('must_not_send_old_message');},
 };
 let installFence=async operationId=>{verifiedFence={schema:1,state:'fenced',conversationId:oldChat,accountId,projectId:providerProjectId,generation:1,operationId,fencedAt:Date.now()};};
 if(process.env.TEAM_TEST_CHATDOCK_SERVER){
  const {createSessionManagerServer}=await import(pathToFileURL(process.env.TEAM_TEST_CHATDOCK_SERVER).href);
  const server=createSessionManagerServer({port:0,host:'127.0.0.1',dataDir:join(root,'provider'),chatWriteFencesLocalOnly:true,
   providerToken:'fixture-provider-token',adminToken:'fixture-admin-token',browserRuntimeFactory:()=>({
    status:()=>({running:true,loginRunning:false}),
    generationState:async(_account,id)=>({conversationId:id,matchesConversation:true,known:true,active:oldBusy&&id===oldChat,source:'fixture'}),
    fetchJson:async(_account,raw)=>{
     const path=new URL(raw,'https://chatgpt.com').pathname;
     if(path==='/backend-api/gizmos/snorlax/sidebar')return {items:[{id:providerProjectId,name:'Fixture'}]};
     if(path==='/backend-api/gizmos/'+providerProjectId+'/conversations')return {items:[oldChat,newChat].map(id=>({id,title:'Fixture chat'}))};
     if(path.startsWith('/backend-api/conversation/')){
      const id=path.split('/').at(-1);
      assert.ok([oldChat,newChat].includes(id));
      const mapping={root:{id:'root',parent:null}};
      let current_node='root';
      for(const m of id===newChat?history:[]){
       mapping[m.id]={id:m.id,parent:current_node,message:{id:m.id,author:{role:m.role},content:{parts:[m.text]},
        create_time:m.createdAt/1000,status:m.status,end_turn:m.endTurn}};
       current_node=m.id;
      }
      return {conversation_id:id,gizmo_id:providerProjectId,mapping,current_node};
     }
     throw Error('fixture request outside of expected ChatDock routes: '+path);
    },
    async submitMessage(){throw Error('handoff must not cause a provider send');}
   })});
  const address=await server.listen();t.after(()=>server.close());
  accountId=server.store.createProfile({name:'Fixture'}).id;server.store.updateProfileState(accountId,'ready');
  const base='http://127.0.0.1:'+address.port;
  provider=createChatDockClient({baseUrl:base,token:'fixture-provider-token',ownerWorkChatWriteScopes:[{projectKey,accountId,projectId:providerProjectId}]});
  installFence=async operationId=>{
   const res=await fetch(base+'/v1/admin/chat-write-fences',{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer fixture-admin-token'},
    body:JSON.stringify({accountId,conversationId:oldChat,projectId:providerProjectId,generation:1,operationId,confirm:true})});
   const body=await res.json();assert.equal(res.status,200,JSON.stringify(body));assert.equal(body.fence.state,'fenced');
  };
 }
 const denied=async()=>{throw Error('fixture_task_execution_denied');};
 const policy=async p=>({authorized:p===projectKey,paused:true,allowOwnerWorkChat:true,allowEmployeeChatReplacement:true,
  requireOnboarding:true,allowEmployeeInitialization:true});
 const service=openTeamService({dataRoot:join(root,'data'),workspaceRoot:join(root,'workspaces'),providers:new Map(),adapters:{
  policy,resolveRepository:denied,resolveBase:denied,resolveSession:denied,acquireLeases:denied,verifyLeases:denied,buildContext:denied,
  health:async()=>[],verifyTaskEvidence:denied,withSettlementLock:denied,verifyAcceptance:denied,revokeTaskAccess:denied,
  verifyEmployeeAccessRevoked:createChatDockHandoffRevocation({client:provider,scopes:[{projectKey,accountId,projectId:providerProjectId}]}),
  resolveSessionEvidence:async s=>({...s,authorized:s.projectKey===projectKey&&[oldChat,newChat].includes(s.sessionKey),shared:false,verified:true}),
  ownerWorkChat:{client:provider,scopes:[{projectKey,accountId,projectId:providerProjectId}]},
  employeeOnboardingTransport:{
   async send(s){
    assert.equal(s.sessionKey,newChat);assert.equal(s.generation,3);sending.push(s.operationId);
    const {packet,...scope}=s;initialization=scope;
   },
   async inspect(s){
    return allowAck&&initialization?.operationId===s.operationId?{...initialization,verified:true,completed:true,acknowledged:true}:null;
   }
  }
 }});
 t.after(async()=>{await service.close();rmSync(root,{recursive:true,force:true});});
 const operator=createTeamOperator({service,authorize:async (actor,{projectKey:p})=>actor.kind==='local-console'&&p===projectKey});
 const act=(action,fields={})=>operator({kind:'local-console'},{projectKey,action,...fields});
 await service.registerProjectType(projectKey,'development');
 const m=await service.createMember(projectKey,{name:'Dev A',role:'developer'});
 const memberId=m.id;
 service.stores.chatRegistry.registerProject({projectKey,alias:'fix',providerProjectId,projectName:'Fixture'});
 service.stores.chatRegistry.registerChat({projectKey,memberId,memberLabel:'developer',generation:1,url:url(oldChat),createdAt:Date.now()});
 service.stores.chatRegistry.recordVerification(projectKey,oldChat,{accountId,generation:1,verifiedAt:Date.now()});
 service.stores.members.bind(projectKey,memberId,{sessionKey:oldChat,expectedGeneration:0});
 const failSend=await act('sendOwnerWorkChat',{memberId,expectedGeneration:1,messageId:randomUUID(),body:'Fixture old message'});
 assert.equal(failSend.state,'not_sent');
 oldBusy=false;
 const card=(await service.board(projectKey)).chatRecoveryCards[0];
 assert.equal(card.memberId,memberId);
 const scope={memberId,expectedGeneration:1,expectedDigest:card.digest};
 await act('confirmChatRecoveryReview',scope);
 const pkg=await act('readChatHandoffPackage',scope);
 const target={...scope,packageDigest:pkg.digest,targetUrl:url(newChat)};
 const prep=await act('prepareChatHandoffSignoff',target),moment=Date.now();
 const owner={id:randomUUID(),text:prep.text,role:'user',createdAt:moment};
 history=[owner,{id:randomUUID(),parentId:owner.id,text:prep.text.split('\n').at(-1).slice('只回复：'.length),
  role:'assistant',createdAt:moment,status:'finished_successfully',endTurn:true}];
 const pinned={...target,signoffId:prep.id};
 assert.equal((await act('verifyChatHandoffSignoff',pinned)).state,'receipt_verified');
 const blocked=await act('inspectChatHandoffSwitch',pinned);
 assert.deepEqual(blocked.blockers,['oldAccess']);
 await assert.rejects(act('stageSignedChatHandoff',{...pinned,confirm:true}),/not_ready/);
 assert.equal(service.stores.members.get(projectKey,memberId).session_key,oldChat);
 await installFence(prep.id);
 assert.equal((await act('inspectChatHandoffSwitch',pinned)).state,'ready_for_operator_review');
 const staged=await act('stageSignedChatHandoff',{...pinned,confirm:true});
 assert.equal(staged.state,'awaiting_initialization');
 assert.equal(sending.length,0);
 await assert.rejects(act('listOwnerWorkChat',{memberId,expectedGeneration:1}),/binding_changed/);
 assert.equal(service.stores.members.get(projectKey,memberId).session_key,null);
 const init=await act('initializeEmployeeChat',{memberId,expectedGeneration:2,chatId:newChat});
 assert.equal(init.ready,false);
 await assert.rejects(act('listOwnerWorkChat',{memberId,expectedGeneration:3}),/binding_changed/);
 assert.equal(sending.length,1);
 allowAck=true;
 const ack=await act('reconcileEmployeeInitialization',{memberId,generation:3});
 assert.equal(ack.ready,true);
 const board=await service.board(projectKey);
 assert.equal(board.ownerWorkChatReady[memberId],true);
 assert.equal(board.signedChatSwitches[0].state,'ready');
 assert.equal(sending.length,1);
 assert.equal(board.scheduler.automatic,false);assert.equal(board.tasks.length,0);assert.equal(board.dispatches.length,0);
 if(process.env.TEAM_TEST_CHATDOCK_SERVER)console.log(JSON.stringify({crossServiceFenceAndHandoff:true,simulatedUpstream:true,productionChanged:false}));
});
