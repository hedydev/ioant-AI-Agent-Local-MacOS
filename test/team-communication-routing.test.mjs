import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createTeamCommunicationTools} from '../console/team-communication-tools.mjs';
import {openTeamMailbox} from '../console/team-mailbox.mjs';
import {openTeamMessageWaits} from '../console/team-message-waits.mjs';
import {openEmployeeExecution} from '../console/team-employee-execution.mjs';
import {createTeamMessageDelivery} from '../console/team-message-delivery.mjs';
import {createTeamMessageScheduler} from '../console/team-message-scheduler.mjs';
import {createTeamSessionBindingVerifier} from '../console/team-session-binding-verifier.mjs';
import {createTeamTransportBinding} from '../console/team-transport-binding.mjs';

function fixture(t){
 const p='project',rows=new Map(['A','B','C','D'].map(id=>[id,{id,state:'idle',generation:1,session_key:'chat-'+id}]));
 const members={get:(project,id)=>project===p?rows.get(id):undefined,list:project=>project===p?[...rows.values()]:[]};
 const dir=mkdtempSync(join(tmpdir(),'team-routing-test-'));
 const mailbox=openTeamMailbox(join(dir,'mail.sqlite'),{members});
 let time=Date.now();
 const waits=openTeamMessageWaits(join(dir,'waits.sqlite'),{members,mailbox,now:()=>time});
 const lanePath=join(dir,'lanes.sqlite');
 let lanes=openEmployeeExecution(lanePath);
 const verifyBinding=createTeamSessionBindingVerifier({members,resolveEvidence:async scope=>({...scope,verified:true,authorized:true,shared:false})});
 const call=async(id,name,input)=>{
  const identity={projectKey:p,memberId:id,generation:rows.get(id).generation,sessionKey:rows.get(id).session_key};
  const transport=createTeamTransportBinding({identity,projectKey:p,verifyBinding});
  const tools=createTeamCommunicationTools({members,profiles:{get:()=>null},organization:{},mailbox,waits,
    authorizeProject:async project=>project===p,resolveIdentity:transport.resolveIdentity});
  const principal=await transport.resolvePrincipal({route:{shared:false},binding:{projectKey:p}});
  return tools.call('openclaw_team_'+name,input,principal);
 };
 const send=(from,to,key,{replyTo,type='question'}={})=>call(from,'message_send',{recipient:to,requestKey:key,type,body:'fixture '+key,...(replyTo?{replyTo}:{})});
 const begin=(from,messageId,timeoutMs=1000)=>call(from,'message_wait',{messageId,timeoutMs});
 const read=(id)=>waits.list(p).find(w=>w.message_id===id);
 const routing=(send)=>{const delivery=createTeamMessageDelivery({execution:lanes,
   resolveRecipient:async(project,id)=>({...members.get(project,id),projectKey:project,responseIdle:true,verified:true}),
   send,verifyDelivery:async(lane,r)=>r.executionId===lane.id,verifyCompletion:async(lane,r)=>r.executionId===lane.id&&r.complete===true});
  return {delivery,scheduler:createTeamMessageScheduler({members,mailbox,execution:lanes,delivery})};
 };
 t.after(()=>{lanes.close();waits.close();mailbox.close();rmSync(dir,{recursive:true,force:true});});
 return {p,rows,mailbox,waits,send,begin,read,routing,get lanes(){return lanes;},
   setTime:value=>{time=value;},restart:()=>{lanes.close();lanes=openEmployeeExecution(lanePath);}};
}

test('A and B enqueue independently; C gets one message per lane and replies to the right original sender',async t=>{
 const f=fixture(t);
 const [a,b]=await Promise.all([f.send('A','C','shared-request-key'),f.send('B','C','shared-request-key')]);
 assert.notEqual(a.id,b.id);
 assert.equal((await f.send('A','C','shared-request-key')).id,a.id);
 const pending=f.mailbox.inbox(f.p,'C');
 assert.equal(pending.length,2);
 await Promise.all([f.begin('A',a.id),f.begin('B',b.id)]);
 const sent=[];
 const {scheduler,delivery}=f.routing(async ({message,deliveryKey})=>{sent.push(message.id);return {executionId:deliveryKey};});
 const [first]=await scheduler.tick(f.p);
 assert.equal(first.messageId,pending[0].id);
 assert.equal(first.state,'running');
 assert.deepEqual(await scheduler.tick(f.p),[]);
 assert.equal((await delivery.deliver(f.p,pending[1])).state,'queued');
 await assert.rejects(f.send('C','B','wrong',{replyTo:a.id,type:'answer'}),/message_reply_invalid/);
 assert.equal(f.read(a.id).state,'waiting');
 assert.equal(f.read(b.id).state,'waiting');
 await delivery.reconcile(f.p,first.executionId,{executionId:first.executionId,complete:true});
 const [second]=await scheduler.tick(f.p);
 assert.equal(second.messageId,pending[1].id);
 await delivery.reconcile(f.p,second.executionId,{executionId:second.executionId,complete:true});
 assert.deepEqual(sent,pending.map(m=>m.id));
 const rb=await f.send('C','B','answer-b',{replyTo:b.id,type:'answer'});
 assert.equal(f.read(b.id).reply_id,rb.id);
 assert.equal(f.read(a.id).state,'waiting');
 const ra=await f.send('C','A','answer-a',{replyTo:a.id,type:'answer'});
 assert.equal(f.read(a.id).reply_id,ra.id);
 assert.deepEqual(await scheduler.tick(f.p,{maxAttempts:4}).then(x=>x.filter(v=>v.memberId==='C')),[]);
});

test('waiting for D does not reserve C, but a running task and an uncertain send do',async t=>{
 const f=fixture(t);
 const question=await f.send('C','D','dependency');
 await f.begin('C',question.id,60000);
 f.rows.get('C').state='waiting';
 const a=await f.send('A','C','a'),b=await f.send('B','C','b');
 const cInbox=f.mailbox.inbox(f.p,'C');
 const task=f.lanes.reserve({projectKey:f.p,memberId:'C',generation:1,kind:'task',workKey:'existing-task'});
 let sends=0;
 const transport=async({memberId,deliveryKey})=>{
  if(memberId==='C'&&++sends===1)throw Error('ambiguous');
  return {executionId:deliveryKey,complete:true};
 };
 let route=f.routing(transport);
 assert.equal((await route.delivery.deliver(f.p,cInbox[0])).state,'queued');
 f.lanes.transition(f.p,task.id,{generation:1,expectedState:'reserved',state:'cancelled',verified:true});
 const first=(await route.scheduler.tick(f.p)).find(item=>item.memberId==='C');
 assert.equal(first.state,'uncertain');assert.equal(sends,1);
 f.restart();route=f.routing(transport);
 assert.equal((await route.delivery.deliver(f.p,cInbox[0])).deliveryAttempted,false);
 assert.equal((await route.delivery.deliver(f.p,cInbox[1])).state,'queued');
 assert.equal(sends,1);
 await assert.rejects(route.delivery.reconcile(f.p,first.executionId,{executionId:'wrong',complete:true}),/message_completion_unverified/);
 await route.delivery.reconcile(f.p,first.executionId,{executionId:first.executionId,complete:true});
 const next=(await route.scheduler.tick(f.p)).find(item=>item.memberId==='C');
 assert.equal(next.messageId,cInbox[1].id);assert.equal(sends,2);
 assert.equal(f.read(question.id).state,'waiting');
 const reply=await f.send('C','B','while-waiting',{replyTo:b.id,type:'answer'});
 assert.equal(reply.recipient,'B');assert.ok(a.id);
});

test('early replies settle immediately, late replies stay in the inbox, and an old wait cannot block a replacement',async t=>{
 const f=fixture(t);
 const early=await f.send('A','C','early');
 const done=await f.send('C','A','early-reply',{replyTo:early.id,type:'answer'});
 assert.equal((await f.begin('A',early.id)).reply_id,done.id);
 const late=await f.send('A','C','late');
 f.setTime(Date.now()-5000);
 await f.begin('A',late.id);
 const reply=await f.send('C','A','late-reply',{replyTo:late.id,type:'answer'});
 assert.equal(f.read(late.id).state,'waiting');
 assert.equal(f.waits.expire(f.p,Date.now()),1);
 assert.equal(f.read(late.id).state,'timed_out');
 assert.ok(f.mailbox.inbox(f.p,'A').some(m=>m.id===reply.id));
 const previous=await f.send('A','C','former-generation');
 f.setTime(Date.now());
 await f.begin('A',previous.id,60000);
 f.rows.get('A').generation++;
 const other=await f.send('C','A','new-question');
 assert.equal((await f.begin('C',other.id)).state,'waiting');
 const stale=await f.send('C','A','former-reply',{replyTo:previous.id,type:'answer'});
 assert.equal(f.read(previous.id).state,'waiting');
 assert.ok(f.mailbox.inbox(f.p,'A').some(m=>m.id===stale.id));
});

test('a timely persisted reply wins when the scheduler wakes after the deadline',async t=>{
 const f=fixture(t);
 const question=await f.send('A','C','waiting-for-reconcile');
 const record=await f.begin('A',question.id,60000);
 const reply=f.mailbox.send(f.p,'C',{recipient:'A',requestKey:'persisted',type:'answer',body:'fixture',replyTo:question.id});
 assert.equal(f.read(question.id).state,'waiting');
 assert.equal(f.waits.expire(f.p,record.deadline+1),0);
 assert.equal(f.read(question.id).reply_id,reply.id);
});
