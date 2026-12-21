import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createScreenshotEvidenceScope,inspectEmployeeScreenshot} from '../console/team-employee-screenshot-proof.mjs';
import {resolveScreenshotEmployeeBindings} from '../console/team-employee-screenshot-bindings.mjs';
import {createEmployeeScreenshotReadback} from '../console/team-employee-screenshot-readback.mjs';
import {createChatDockClient} from '../console/team-chatdock-client.mjs';
import {createServer} from 'node:http';

const id=x=>x.repeat(8)+'-0000-4000-8000-'+'0'.repeat(12);
const hash=x=>createHash('sha256').update(x).digest('hex');
const t0=10000,answer='IMG3QA55';
const manifest={name:'qa-evidence.png',mime:'image/png',size:211,sha256:'b'.repeat(64)};
const scope=createScreenshotEvidenceScope({teamProjectId:'lab',taskId:'ui-figure',branch:'qa/ui',commit:'c'.repeat(40),
 requestId:id('a'),accountId:id('b'),providerProjectId:'g-p-'+'c'.repeat(32),recipientChatId:id('d'),
 senderMemberId:'qa',senderGeneration:1,recipientMemberId:'dev',recipientGeneration:3,reservedAt:t0,
 attachment:manifest,syntheticAnswerDigest:hash(answer)});
const binding={...scope,verified:true};
const report=(kind='synthetic_read',patch={})=>JSON.stringify({schema:1,requestId:scope.requestId,taskId:scope.taskId,commit:scope.commit,
 kind,...(kind==='synthetic_read'?{answer}:{}),...patch});
const base=(text=report())=>{
 const u={id:id('e'),role:'user',createdAt:t0+20},a={id:id('f'),role:'assistant',parentId:u.id,createdAt:t0+30,endTurn:true,status:'finished_successfully',text};
 const j={id:id('1'),requestId:scope.requestId,accountId:scope.accountId,projectId:scope.providerProjectId,conversationId:scope.recipientChatId,
 createdAt:t0+10,status:'complete',submitted:true,completionVerified:true,projectVerified:true,userMessageId:u.id,assistantMessageId:a.id,
 attachmentsVerified:true,attachmentsAccepted:[manifest],assistantText:text};
 return {scope,binding,providerJob:j,conversation:{id:scope.recipientChatId,projectId:scope.providerProjectId,complete:true,messages:[u,a]},hashSyntheticAnswer:hash,now:t0+100};
};
test('delivered content and independent synthetic read are different states',()=>{
 const f=base();
 assert.equal(inspectEmployeeScreenshot({...f,conversation:null}).state,'delivered');
 assert.equal(inspectEmployeeScreenshot(f).state,'synthetic_read_verified');
 assert.equal(inspectEmployeeScreenshot(base(report('read_reported'))).state,'read_reported');
 for(const kind of ['unavailable','revision_mismatch']){
  const r=inspectEmployeeScreenshot(base(report(kind)));assert.equal(r.state,'delivered');assert.equal(r.reason,kind);
 }
});
test('reject wrong generation, project, Chat, bytes and replies from another active turn',()=>{
 const f=base(),j=f.providerJob,a=f.conversation.messages[1];
 assert.equal(inspectEmployeeScreenshot({...f,binding:{...binding,recipientGeneration:4}}).state,'blocked');
 for(const [k,v] of [['projectId','g-p-'+'d'.repeat(32)],['conversationId',id('2')],['requestId',id('3')],['createdAt',t0-1]])
  assert.equal(inspectEmployeeScreenshot({...f,providerJob:{...j,[k]:v}}).state,'blocked');
 for(const accepted of [[{...manifest,sha256:'d'.repeat(64)}],[manifest,manifest],[]])
  assert.equal(inspectEmployeeScreenshot({...f,providerJob:{...j,attachmentsAccepted:accepted}}).state,'unverified');
 for(const m of [{...a,parentId:id('4')},{...a,createdAt:t0-1},{...a,endTurn:false},{...a,text:report('read_reported')}])
  assert.equal(inspectEmployeeScreenshot({...f,conversation:{...f.conversation,messages:[f.conversation.messages[0],m]}}).state,'delivered');
});
test('never automatically resends uncertain work and never promotes unverifiable read claims',()=>{
 const f=base();
 assert.equal(inspectEmployeeScreenshot({...f,providerJob:{...f.providerJob,status:'uncertain'}}).canRetry,false);
 assert.equal(inspectEmployeeScreenshot(base(report('synthetic_read',{answer:'WRONGQA1'}))).state,'delivered');
 assert.equal(inspectEmployeeScreenshot(base(report('synthetic_read',{commit:'d'.repeat(40)}))).state,'delivered');
 assert.equal(inspectEmployeeScreenshot({...f,scope:{...scope,syntheticAnswerDigest:undefined}}).state,'delivered');
});
test('uses actual ChatDock HTTP client read routes; rechecks employee binding after reading the reply',async t=>{
 const f=base(),calls=[];
 const http=createServer((req,res)=>{
  calls.push(req.method+' '+req.url);
  assert.equal(req.headers.authorization,'Bearer fixture-team');
  const u=new URL(req.url,'http://127.0.0.1');
  assert.equal(u.searchParams.get('accountId'),scope.accountId);
  res.setHeader('content-type','application/json');
  if(u.pathname==='/v1/provider/jobs'){
   assert.equal(u.searchParams.get('requestId'),scope.requestId);return res.end(JSON.stringify({job:f.providerJob}));
  }
  assert.equal(u.pathname,'/v1/provider/conversations/'+scope.recipientChatId);
  return res.end(JSON.stringify({conversation:f.conversation}));
 });
 await new Promise(resolve=>http.listen(0,'127.0.0.1',resolve));
 t.after(()=>new Promise(resolve=>http.close(resolve)));
 const client=createChatDockClient({baseUrl:'http://127.0.0.1:'+http.address().port,token:'fixture-team'});
 const stable=createEmployeeScreenshotReadback({client,resolveBinding:async()=>binding,clock:()=>t0+100});
 assert.equal((await stable(scope)).state,'synthetic_read_verified');
 let tries=0;
 const changed=createEmployeeScreenshotReadback({client,resolveBinding:async()=>++tries===1?binding:{...binding,senderGeneration:2},clock:()=>t0+100});
 assert.equal((await changed(scope)).state,'blocked');
 assert.equal(calls.length,4);assert.ok(calls.every(x=>x.startsWith('GET ')));
});

test('real member and verified Chat registry scope reject reused bindings and stale senders',()=>{
 const qaChat=id('9');
 const people={qa:{session_key:qaChat,generation:scope.senderGeneration,state:'idle'},dev:{session_key:scope.recipientChatId,generation:scope.recipientGeneration,state:'working'}};
 const stores={
  members:{get:(project,member)=>project==='lab'?people[member]:null},
  chatRegistry:{listProjects:()=>[{project_key:'lab',provider_project_id:scope.providerProjectId}],
   get:(p,c)=>p==='lab'?Object.values({qa:{member_id:'qa',generation:1,chat:qaChat},dev:{member_id:'dev',generation:3,chat:scope.recipientChatId}}).find(x=>x.chat===c):null,
   verification:(p,c)=>p==='lab'?{account_id:scope.accountId,generation:c===qaChat?1:3}:null}
 };
 assert.equal(resolveScreenshotEmployeeBindings(stores,scope).recipientChatId,scope.recipientChatId);
 people.qa.generation=2;
 assert.equal(resolveScreenshotEmployeeBindings(stores,scope),null);
 people.qa.generation=1;people.dev.session_key=qaChat;
 assert.equal(resolveScreenshotEmployeeBindings(stores,scope),null);
});
