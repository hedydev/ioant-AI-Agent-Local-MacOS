import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {openTeamScreenshotTransfers} from '../console/team-employee-screenshot-transfers.mjs';
import {createEmployeeScreenshotTransport,callEmployeeScreenshotTool} from '../console/team-employee-screenshot-tools.mjs';
import {renderEmployeeScreenshotReceipts} from '../console/web/team-employee-screenshot-card.js';

const id=x=>x.repeat(8)+'-0000-4000-8000-'+'0'.repeat(12);
const p='lab',messageId=id('2'),accountId=id('1'),qaChat=id('3'),devChat=id('4'),artifactId='asset-qa-1',providerProjectId='g-p-'+'a'.repeat(32);
const qa={id:'qa',name:'QA',role:'qa',session_key:qaChat,generation:3,state:'idle'};
const dev={id:'dev',name:'Dev',role:'developer',session_key:devChat,generation:6,state:'idle'};
const actor={verified:true,projectKey:p,memberId:qa.id,generation:qa.generation,sessionKey:qaChat};
const stores={
 members:{get:(p0,m)=>p0===p?{qa,dev}[m]:null},
 mailbox:{get:(q,x)=>q===p&&x===messageId?{id:messageId,sender:'qa',recipient:'dev'}:null},
 chatRegistry:{
  listProjects:()=>[{project_key:p,provider_project_id:providerProjectId}],
  get:(q,c)=>q===p?(c===qaChat?{member_id:'qa',generation:3}:c===devChat?{member_id:'dev',generation:6}:null):null,
  verification:(q,c)=>q===p?{account_id:accountId,generation:c===qaChat?3:6}:null
 }
};
const bytes=Buffer.from('synthetic-screenshot-fixture');
const manifest={name:'ui.png',mime:'image/png',size:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')};
const artifact={verified:true,projectKey:p,memberId:'qa',generation:3,artifactId,taskId:'visual-review',branch:'qa/ui',
 commit:'a'.repeat(40),bytes,name:manifest.name,mime:manifest.mime,manifest};
function setup(t){
 const dir=mkdtempSync(join(tmpdir(),'screenshot-mailbox-'));
 t.after(()=>rmSync(dir,{recursive:true,force:true}));
 return join(dir,'state.sqlite');
}
test('authenticated sender forwards exact artifact once and readback updates durable work chat status',async t=>{
 const f=setup(t);let submit=0,reads=0,out='delivered',captured;
 const trans=openTeamScreenshotTransfers(f,{stores,authorize:async()=>true,resolveArtifact:async()=>artifact,post:async v=>{submit++;captured=v;},readback:async()=>{reads++;return {state:out};}});
 t.after(()=>trans.close());
 const tool=(name,args,user=actor)=>callEmployeeScreenshotTool('openclaw_team_screenshot_'+name,args,user,{stores,transfers:trans,authorize:async()=>true});
 const sent=await tool('forward',{messageId,artifactId});
 assert.equal(sent.state,'pending');assert.equal(captured.scope.recipientChatId,devChat);assert.equal(captured.scope.attachment.sha256,manifest.sha256);
 await tool('forward',{messageId,artifactId});assert.equal(submit,1);
 assert.equal((await tool('status',{messageId})).state,'delivered');
 out='read_reported';
 assert.equal((await tool('status',{messageId},{...actor,memberId:dev.id,generation:dev.generation,sessionKey:devChat})).state,'read_reported');
 const count=reads;assert.deepEqual(await trans.readIncidentReceipt(p,{memberId:'dev',generation:6,messageId}),{id:messageId,memberId:'dev',generation:6,state:'read_reported'});assert.equal(await trans.readIncidentReceipt(p,{memberId:'dev',generation:7,messageId}),null);assert.equal(reads,count);
 const row=trans.list(p,[messageId])[0];assert.equal(row.state,'read_reported');assert.equal(row.commit,artifact.commit);
 assert.equal(trans.list('other',[messageId]).length,0);assert.ok(!('bytes' in row));assert.ok(!('accountId' in row));
 await assert.rejects(tool('forward',{messageId,artifactId},{...actor,verified:false}),/not_authorized/);
});
test('lost receipt is never replayed after restart; no verified bytes means no send',async t=>{
 const f=setup(t);let n=0;
 const options={stores,authorize:async()=>true,resolveArtifact:async()=>artifact,post:async()=>{n++;throw Error('lost');},
  readback:async()=>({state:'not_observed'})};
 const a=openTeamScreenshotTransfers(f,options);
 assert.equal((await a.submit(actor,{messageId,artifactId})).state,'uncertain');a.close();
 const b=openTeamScreenshotTransfers(f,options);t.after(()=>b.close());
 assert.equal((await b.submit(actor,{messageId,artifactId})).state,'uncertain');
 assert.equal((await b.reconcile(p,messageId)).state,'uncertain');assert.equal(n,1);
 const wrong=openTeamScreenshotTransfers(f+'-wrong',{...options,resolveArtifact:async()=>({...artifact,manifest:{...manifest,sha256:'b'.repeat(64)}})});
 t.after(()=>wrong.close());
 await assert.rejects(wrong.submit(actor,{messageId,artifactId}),/screenshot_artifact_changed/);assert.equal(n,1);
});
test('native sender uses exact scoped recipient and typed read instruction',async()=>{
 let recorded;
 const tr=createEmployeeScreenshotTransport({stores,client:{jobByRequest:async()=>null,conversation:async()=>null},
  resolveArtifact:async()=>artifact,postScopedAttachment:async input=>{recorded=input;return {job:{...input,id:id('9')}};}});
 const scope={teamProjectId:p,taskId:artifact.taskId,branch:artifact.branch,commit:artifact.commit,requestId:id('8'),
  accountId,providerProjectId,recipientChatId:devChat,senderMemberId:'qa',senderGeneration:3,recipientMemberId:'dev',recipientGeneration:6,
  reservedAt:Date.now(),attachment:manifest};
 await tr.post({scope,bytes,modelMode:'instant',senderName:qa.name,senderRole:qa.role,recipientName:dev.name,recipientRole:dev.role});
 assert.equal(recorded.conversationId,devChat);assert.match(recorded.text,/read_reported/);
 assert.equal(recorded.attachments[0].sha256,manifest.sha256);
 await assert.rejects(tr.post({scope:{...scope,recipientGeneration:4},bytes,modelMode:'instant'}),/scope|binding/);
});
test('work chat renders trusted receipt badges and nothing for unrelated people',()=>{
 const node=(tag,text,cls)=>({tag,text,cls,children:[],append(...x){this.children.push(...x);}});
 const root=node('div'),r={name:'ui.png',sender:'qa',recipient:'dev',state:'delivered',commit:artifact.commit,updatedAt:112};
 const board={members:[qa,dev],employeeScreenshotReceipts:[r]};
 assert.equal(renderEmployeeScreenshotReceipts(root,board,{id:'outsider'},node),0);
 assert.equal(renderEmployeeScreenshotReceipts(root,board,dev,node),1);
 assert.match(JSON.stringify(root),/已送达 · 未确认阅读/);
 assert.doesNotMatch(JSON.stringify(root),/已验证读到/);
});

test('Team service exposes the tool only with capability; bound sender and board share one receipt',async t=>{
 const {openTeamService}=await import('../console/team-service.mjs');
 const dir=mkdtempSync(join(tmpdir(),'screenshot-team-app-'));
 const denied=async()=>{throw Error('fixture_execution_denied');};
 let postCount=0,sent=null,allowed=true,service;
 t.after(async()=>{await service?.close();rmSync(dir,{recursive:true,force:true});});
 const policy=async project=>({authorized:project===p,paused:true,allowEmployeeScreenshotTransfer:allowed});
 const userId=id('5'),assistantId=id('6');
 const memberSessions=new Map();
 const job=()=>{
  if(!sent)return null;
  return {id:id('7'),requestId:sent.requestId,accountId,status:'complete',projectId:providerProjectId,conversationId:devChat,
   submitted:true,completionVerified:true,projectVerified:true,attachmentCount:1,attachmentsVerified:true,attachmentsAccepted:[manifest],
   userMessageId:userId,assistantMessageId:assistantId,createdAt:sent.at,assistantText:sent.reply};
 };
 service=openTeamService({dataRoot:join(dir,'data'),workspaceRoot:join(dir,'workspaces'),providers:new Map(),adapters:{
  policy,resolveRepository:denied,resolveBase:denied,resolveSession:denied,acquireLeases:denied,verifyLeases:denied,buildContext:denied,
  health:async()=>[],verifyTaskEvidence:denied,withSettlementLock:denied,verifyAcceptance:denied,revokeTaskAccess:denied,
  employeeScreenshotTransport:{
   client:{
    jobByRequest:async()=>({job:job()}),
    conversation:async()=>({conversation:{id:devChat,projectId:providerProjectId,complete:true,messages:[
     {id:userId,role:'user',createdAt:sent.at},
     {id:assistantId,role:'assistant',parentId:userId,createdAt:sent.at,endTurn:true,status:'finished_successfully',text:sent.reply}
    ]}})
   },
   resolveArtifact:async v=>({...artifact,memberId:v.memberId,generation:v.generation}),
   postScopedAttachment:async v=>{
    postCount++;
    assert.equal(v.conversationId,devChat);
    const match=v.text.match(/\{"schema":1,"requestId":"[^"]+","taskId":"[^"]+","commit":"[^"]+"\}/);
    assert.ok(match);
    sent={...v,at:Date.now(),reply:JSON.stringify({...JSON.parse(match[0]),kind:'read_reported'})};
    return {job:job()};
   }
  }
 }});
 await service.registerProjectType(p,'development');
 const sender=await service.createMember(p,{name:'QA Fixture',role:'developer'}),recipient=await service.createMember(p,{name:'Dev Fixture',role:'developer'});
 service.stores.chatRegistry.registerProject({projectKey:p,alias:'lab',providerProjectId,projectName:'LabFixture'});
 for(const [m,chat] of [[sender,qaChat],[recipient,devChat]]){
  service.stores.chatRegistry.registerChat({projectKey:p,memberId:m.id,memberLabel:'developer',generation:1,
   url:'https://chatgpt.com/g/'+providerProjectId+'/c/'+chat,createdAt:Date.now()});
  service.stores.chatRegistry.recordVerification(p,chat,{accountId,generation:1,verifiedAt:Date.now()});
  service.stores.members.bind(p,m.id,{sessionKey:chat,expectedGeneration:0});memberSessions.set(m.id,chat);
 }
 const mailbox=service.stores.mailbox.send(p,sender.id,{recipient:recipient.id,requestKey:'fixture-screenshot',type:'test_result',body:'PINNED UI screenshot.'});
 const toolsFor=m=>service.createBoundDevelopmentTools({identity:{projectKey:p,memberId:m.id,generation:1,sessionKey:memberSessions.get(m.id),role:m.role},
  verifyBinding:async()=>true,authorizePath:()=>false});
 const owner=toolsFor(sender),other=toolsFor(recipient),ctx={route:{shared:false},binding:{projectKey:p}};
 assert.ok(owner.catalog().some(x=>x.name==='openclaw_team_screenshot_forward'));
 await assert.rejects(other.call('openclaw_team_screenshot_forward',{messageId:mailbox.id,artifactId},ctx),/invalid/);
 await assert.rejects(owner.call('openclaw_team_screenshot_forward',{messageId:mailbox.id,artifactId},{...ctx,route:{shared:true}}),/unverified/);
 const first=await owner.call('openclaw_team_screenshot_forward',{messageId:mailbox.id,artifactId},ctx);
 assert.equal(first.state,'pending');
 assert.equal((await other.call('openclaw_team_screenshot_status',{messageId:mailbox.id},ctx)).state,'read_reported');
 const board=await service.board(p);
 assert.equal(board.employeeScreenshotReceipts[0].state,'read_reported');assert.equal(board.employeeScreenshotReceipts[0].messageId,mailbox.id);
 await owner.call('openclaw_team_screenshot_forward',{messageId:mailbox.id,artifactId},ctx);assert.equal(postCount,1);
 allowed=false;
 assert.equal((await service.board(p)).employeeScreenshotReceipts.length,0);
});

test('old screenshot failures outside fast poll window remain scoped to original recipient and never resubmit',async t=>{
 const f=setup(t);let time=Date.now(),posts=0,reads=0,allowed=true;
 const trans=openTeamScreenshotTransfers(f,{stores,authorize:async project=>allowed&&project===p,
  resolveArtifact:async()=>artifact,post:async()=>{posts++;throw Error('lost response');},
  readback:async()=>{reads++;return {state:'read_reported'};},clock:()=>time});
 t.after(()=>trans.close());
 const result=await trans.submit(actor,{messageId,artifactId});assert.equal(result.state,'uncertain');
 assert.deepEqual(trans.recoveryCandidates(p),[]);time+=120001;
 await trans.poll(async()=>true);assert.equal(reads,0);
 assert.deepEqual(trans.recoveryCandidates(p),[{memberId:'dev',generation:6,messageId}]);
 assert.deepEqual(trans.recoveryCandidates('other'),[]);
 assert.equal(await trans.reconcileIncident(p,{memberId:'dev',generation:5,messageId}),null);
 allowed=false;assert.equal(await trans.reconcileIncident(p,{memberId:'dev',generation:6,messageId}),null);assert.equal(reads,0);
 allowed=true;assert.deepEqual(await trans.reconcileIncident(p,{memberId:'dev',generation:6,messageId}),{id:messageId,memberId:'dev',generation:6,state:'read_reported'});
 assert.equal(reads,1);assert.equal(posts,1);assert.deepEqual(trans.recoveryCandidates(p),[]);
});

test('legacy screenshot route blocks ordinary or other selected destination before resolving artifact',async t=>{
 const f=setup(t);let resolved=0,posted=0,read=0;
 const trans=openTeamScreenshotTransfers(f,{stores,authorize:async()=>true,allowTransport:()=>false,
  resolveArtifact:async()=>{resolved++;return artifact;},post:async()=>{posted++;},readback:async()=>{read++;return {state:'delivered'};}});
 t.after(()=>trans.close());
 await assert.rejects(trans.submit(actor,{messageId,artifactId}),/route_unavailable/);
 assert.equal(resolved,0);assert.equal(posted,0);assert.equal(read,0);assert.equal(trans.list(p,[messageId]).length,0);
});
test('route changes after artifact resolution block reservation; no legacy upload attempt',async t=>{
 const f=setup(t);let allowed=true,posted=0;
 const trans=openTeamScreenshotTransfers(f,{stores,authorize:async()=>true,allowTransport:()=>allowed,
  resolveArtifact:async()=>{allowed=false;return artifact;},post:async()=>{posted++;},readback:async()=>({state:'delivered'})});
 t.after(()=>trans.close());
 await assert.rejects(trans.submit(actor,{messageId,artifactId}),/route_unavailable/);
 assert.equal(posted,0);assert.equal(trans.list(p,[messageId]).length,0);
});
test('route migration during permit revalidation or readback never replays or settles previous receipt',async t=>{
 const f=setup(t);let allowed=true,posted=0,read=0,writePermitted=null;
 const trans=openTeamScreenshotTransfers(f,{stores,authorize:async()=>true,allowTransport:()=>allowed,
  resolveArtifact:async()=>({...artifact,revalidate:async()=>true}),
  post:async({revalidate})=>{posted++;allowed=false;writePermitted=await revalidate();throw Error('no longer eligible');},
  readback:async()=>{read++;allowed=false;return {state:'delivered'};}});
 t.after(()=>trans.close());
 const first=await trans.submit(actor,{messageId,artifactId});
 assert.equal(first.state,'uncertain');assert.equal(writePermitted,false);assert.equal(posted,1);
 assert.equal((await trans.submit(actor,{messageId,artifactId})).state,'uncertain');assert.equal(posted,1);
 assert.equal((await trans.reconcile(p,messageId)).state,'uncertain');assert.equal(read,0);
 allowed=true;assert.equal((await trans.reconcile(p,messageId)).state,'uncertain');assert.equal(read,1);
 assert.equal((await trans.readIncidentReceipt(p,{memberId:'dev',generation:6,messageId})),null);
});
