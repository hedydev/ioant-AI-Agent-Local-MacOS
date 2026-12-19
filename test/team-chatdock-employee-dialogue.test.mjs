import test from 'node:test';
import assert from 'node:assert/strict';
import {createChatDockClient} from '../console/team-chatdock-client.mjs';
import {createChatDockEmployeeDialogue,parseEmployeeDialogueReport} from '../console/team-chatdock-employee-dialogue.mjs';
import {openEmployeeExecution} from '../console/team-employee-execution.mjs';
import {openTeamMembers} from '../console/team-members.mjs';
import {openTeamMailbox} from '../console/team-mailbox.mjs';
import {createTeamRecipientVerifier} from '../console/team-recipient-verifier.mjs';
import {createTeamMessageDelivery} from '../console/team-message-delivery.mjs';
import {createMessageResponsePoller} from '../console/team-message-response-poller.mjs';

const projectKey='lab',accountId='11111111-1111-1111-1111-111111111111',projectId='g-p-'+'a'.repeat(32);
const leadChat='22222222-2222-2222-2222-222222222222',devChat='33333333-3333-3333-3333-333333333333';
const jobId='55555555-5555-5555-5555-555555555555';
const scope={projectKey,accountId,projectId};
test('authorized employee message uses one scoped Provider job and imports only a verified formal reply',async t=>{
 let job,posts=0,sent,clock=0;
 const members=openTeamMembers(':memory:'),execution=openEmployeeExecution(':memory:'),mailbox=openTeamMailbox(':memory:',{members});
 t.after(()=>{execution.close();mailbox.close();members.close();});
 for(const [id,role,sessionKey] of [['lead','lead',leadChat],['dev','developer',devChat]]){
  members.create(projectKey,{name:id,role,provisionId:id});
  members.bind(projectKey,id,{sessionKey,expectedGeneration:0});
 }
 const chatRegistry={get:(p,id)=>p===projectKey?{member_id:id===leadChat?'lead':'dev',generation:1}:null,
  verification:(p,id)=>p===projectKey&&[leadChat,devChat].includes(id)?{account_id:accountId,generation:1}:null,
  listProjects:()=>[{project_key:projectKey,provider_project_id:projectId}]};
 const stores={members,mailbox,execution,chatRegistry};
 const client=createChatDockClient({token:'fixture',employeeDialogueWriteScopes:[scope],fetchImpl:async(url,o)=>{
  const route=url.pathname.split('/').at(-1);let out;
  if(route==='runtime')out={protocolVersion:13,providerApiVersion:'1.1',ready:true,capabilities:{
   modelModeSelection:true,modelModes:['instant'],persistentRequestIds:true,verifiedCompletion:true,jobReconciliation:true}};
  else if(route==='accounts')out={accounts:[{id:accountId,profileId:accountId,authorized:true,state:'ready'}]};
  else if(route==='projects')out={projects:[{id:projectId}]};
  else if(route==='project-conversations')out={projectId,conversations:[{id:leadChat,projectId},{id:devChat,projectId}],cursor:null};
  else if(route==='active-job')out={runtime:{known:true,state:'idle'}};
  else if(route==='messages'){
   posts++;sent=JSON.parse(o.body);
   assert.match(url.pathname,new RegExp(devChat+'/messages$'));
   job={id:jobId,accountId,projectId,conversationId:devChat,requestId:sent.requestId,status:'submitting'};
   out={job};
  }else if(route==='jobs'){
   if(!job)return new Response('{}',{status:404});
   out={job};
  }else throw Error('unexpected endpoint '+route);
  return new Response(JSON.stringify(out));
 }});
 const adapter=createChatDockEmployeeDialogue({client,scopes:[scope],clock:()=>clock});
 assert.equal(createChatDockClient({token:'fixture'}).postEmployeeDialogue,undefined);
 await assert.rejects(async()=>client.postEmployeeDialogue({accountId,projectId:'g-p-'+'b'.repeat(32),
  conversationId:devChat,requestId:jobId,text:'unscoped'}),/scope_mismatch/);
 const delivery=createTeamMessageDelivery({execution,resolveRecipient:createTeamRecipientVerifier({members,resolveRecipient:(p,id)=>adapter.resolveMessageRecipient(p,id,stores)}),
  send:s=>adapter.sendEmployeeMessage(s,stores),verifyDelivery:(l,r)=>adapter.verifyMessageDelivery(l,r,stores),
  verifyCompletion:(l,r)=>adapter.verifyResponseCompletion(l,r,stores)});
 const row=mailbox.enqueueContinuation(projectKey,{dispatchId:'disp',taskId:'task',taskRevision:3,round:1,
  leadId:'lead',leadGeneration:1,memberId:'dev',generation:1},'small step',()=>{}).row;
 const first=await delivery.deliver(projectKey,row);
 assert.equal(first.state,'running');assert.equal(posts,1);
 assert.equal(sent.requestId,first.executionId);assert.equal(sent.modelMode,'instant');
 const envelope=JSON.parse(sent.text.split('\n')[1]);
 assert.equal(envelope.v,1);
 assert.deepEqual(envelope.from,{id:'lead',name:'lead',role:'lead'});
 assert.deepEqual(envelope.to,{id:'dev',name:'dev',role:'developer'});
 assert.equal(envelope.body,'small step');
 assert.equal(mailbox.wakeReports(projectKey,row.id),null);
 const poll=createMessageResponsePoller({members,execution,delivery,shouldPoll:adapter.shouldPollMessage,intervalMs:1,clock:()=>++clock});
 job={...job,status:'complete',submitted:true,completionVerified:true,projectVerified:true,userMessageId:'u',assistantMessageId:'a',
  conversationId:leadChat,assistantText:JSON.stringify({messageId:row.id,kind:'review_request',body:'Ready to verify.'})};
 assert.equal(await poll(projectKey),null);
 assert.equal(mailbox.wakeReports(projectKey,row.id),null);
 job={...job,conversationId:devChat};
 const settled=await poll(projectKey);
 assert.equal(settled.state,'settled');
 assert.equal(mailbox.wakeReports(projectKey,row.id).type,'review_request');
 assert.equal(await adapter.verifyResponseCompletion(settled,{},stores),true);
 assert.equal(mailbox.replies(projectKey,row.id).length,1);
 assert.equal(posts,1);
});
test('plain claims and mismatched message ids do not become formal work reports',()=>{
 const id='message-one',raw=JSON.stringify({messageId:id,kind:'progress',body:'Small step complete.'});
 assert.deepEqual(parseEmployeeDialogueReport('<escape>'+raw+'</escape>',id),{type:'progress',body:'Small step complete.'});
 assert.equal(parseEmployeeDialogueReport('All done',id),null);
 assert.equal(parseEmployeeDialogueReport(raw,'message-two'),null);
 assert.equal(parseEmployeeDialogueReport(raw.replace('progress','approved'),id),null);
 assert.equal(parseEmployeeDialogueReport(raw.replace('{','{"tool":"publish",'),id),null);
});
