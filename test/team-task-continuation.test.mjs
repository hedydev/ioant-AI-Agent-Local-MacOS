import test from 'node:test';
import assert from 'node:assert/strict';
import {createLeadRoundWake} from '../console/team-lead-round-wake.mjs';
import {openPlanDraftOperations} from '../console/team-plan-draft-store.mjs';
import {openTeamTaskPlan} from '../console/team-task-plan.mjs';
import {openTeamDispatchStore} from '../console/team-dispatch-store.mjs';
import {openTeamMembers} from '../console/team-members.mjs';
import {openTeamMailbox} from '../console/team-mailbox.mjs';
import {openEmployeeExecution} from '../console/team-employee-execution.mjs';
import {createTeamTaskContinuation} from '../console/team-task-continuation.mjs';
import {createTeamMessageDelivery} from '../console/team-message-delivery.mjs';
import {createTeamMessageScheduler} from '../console/team-message-scheduler.mjs';
import {createTeamLeaderTools} from '../console/team-leader-tools.mjs';
const p='lab';
function setup(t){
 const tasks=openTeamTaskPlan(':memory:'),dispatches=openTeamDispatchStore(':memory:'),members=openTeamMembers(':memory:');
 const mailbox=openTeamMailbox(':memory:',{members}),execution=openEmployeeExecution(':memory:');
 t.after(()=>{for(const s of [tasks,dispatches,members,mailbox,execution])s.close();});
 for(const [id,role] of [['lead','lead'],['dev','developer'],['other','developer']]){
  members.create(p,{name:id,role,provisionId:id});
  members.bind(p,id,{sessionKey:id+'-session',expectedGeneration:0});
 }
 const task=tasks.create(p,{title:'Snake',requirements:'Move the snake',acceptance:['fixture passes']});
 const d=dispatches.reserve({projectKey:p,taskId:task.id,memberId:'dev',generation:1,taskRevision:1});
 members.claimTask(p,'dev',{taskId:task.id,sessionKey:'dev-session',generation:1,dispatchId:d.id});
 tasks.transition(p,task.id,{expectedRevision:1,state:'assigned',memberId:'dev'});
 tasks.transition(p,task.id,{expectedRevision:2,state:'running',evidenceId:'started'});
 dispatches.transition(p,d.id,{generation:1,expectedState:'reserved',state:'sending',verified:true});
 dispatches.transition(p,d.id,{generation:1,expectedState:'sending',state:'acknowledged',verified:true});
 const base=execution.reserve({projectKey:p,memberId:'dev',generation:1,kind:'task',workKey:'task:'+d.id});
 execution.transition(p,base.id,{generation:1,expectedState:'reserved',state:'running',verified:true});
 const policy={authorized:true,paused:false,allowTaskContinuations:true,maxTaskContinuationRounds:3};
 const continuations=createTeamTaskContinuation({tasks,dispatches,members,mailbox,execution,getPolicy:async()=>policy,available:true});
 const lead={verified:true,memberId:'lead',projectKey:p,generation:1,sessionKey:'lead-session'};
 const tools=createTeamLeaderTools({members,requests:{},continuations,resolveIdentity:x=>x,authorizeProject:k=>k===p});
 const calls=[];const outcome={completed:false,uncertain:false};
 const delivery=createTeamMessageDelivery({execution,allowDelivery:continuations.allowDelivery,
  resolveRecipient:async(projectKey,id)=>{const m=members.get(projectKey,id);return {verified:true,projectKey,id,
   generation:m.generation,state:m.state,responseIdle:true};},
  send:async ({message})=>{calls.push(message);if(outcome.uncertain)throw Error('fixture unknown');return {submitted:true};},
  verifyDelivery:async()=>true,verifyCompletion:async()=>outcome.completed});
 const scheduler=createTeamMessageScheduler({members,mailbox,execution,delivery,allowDelivery:continuations.allowDelivery});
 const defaults={id:task.id,expectedRevision:3,expectedRound:0,nextStep:'Add a failing boundary fixture only.',reportBack:'Report the fixture and result.'};
 const queue=(v={},as=lead)=>tools.call('openclaw_team_continue_task',{...defaults,...v},as);
 const status=()=>tools.call('openclaw_team_task_round_status',{id:task.id},lead);
 const finishBase=()=>execution.transition(p,base.id,{generation:1,expectedState:'running',state:'settled',verified:true});
 return {tasks,execution,members,d,dispatches,continuations,mailbox,outcome,calls,scheduler,queue,policy,status,finishBase,delivery,task};
}
test('Lead advances a single scoped small step after the prior verified response; acceptance is separate',async t=>{
 const f=setup(t);
 await assert.rejects(f.queue(),/continuation_waiting_for_reply/);
 f.finishBase();
 await assert.rejects(f.queue({}, {verified:true,memberId:'dev',projectKey:p,generation:1,sessionKey:'dev-session'}),/leader_access_denied/);
 const job=await f.queue();
 assert.equal(job.round,1);assert.equal(job.state,'queued');
 const retry=await f.queue();
 assert.equal(retry.messageId,job.messageId);assert.equal(retry.replayed,true);
 await assert.rejects(f.queue({nextStep:'A different round with a reused number'}),/message_idempotency_conflict/);
 await assert.rejects(f.queue({expectedRound:1}),/continuation_waiting_for_reply/);
 const tick=await f.scheduler.tick(p);
 assert.equal(tick[0].state,'running');assert.equal(f.calls[0].recipient,'dev');
 assert.match(f.calls[0].body,/"role":"lead"/);assert.match(f.calls[0].body,/Add a failing boundary fixture only/);
 await f.scheduler.tick(p);assert.equal(f.calls.length,1);
 await assert.rejects(f.queue({expectedRound:1}),/continuation_waiting_for_reply/);
 f.outcome.completed=true;
 await f.delivery.reconcile(p,tick[0].executionId,{submitted:true});
 const next=await f.queue({expectedRound:1,nextStep:'Implement only the boundary behavior.'});
 assert.equal(next.round,2);
 await f.scheduler.tick(p);
 f.mailbox.send(p,'dev',{recipient:'lead',type:'review_request',replyTo:next.messageId,requestKey:'ready-signal',body:'Please verify completion.'});
 assert.equal((await f.status()).checkpointReason,'review_request');
 await assert.rejects(f.queue({expectedRound:2}),/continuation_checkpoint_needed/);
 assert.equal(f.tasks.get(p,f.task.id).state,'running');
});
test('policy pause and task revision changes block stale continuation without blocking normal IM',async t=>{
 const f=setup(t);f.finishBase();
 f.policy.allowTaskContinuations=false;
 await assert.rejects(f.queue(),/continuation_disabled/);
 assert.throws(()=>f.mailbox.send(p,'dev',{recipient:'lead',requestKey:'task-continue:forged',type:'request',body:'forged'}),/reserved_continuation_key/);
 f.policy.allowTaskContinuations=true;
 const queued=await f.queue();
 f.policy.paused=true;
 assert.equal((await f.scheduler.tick(p)).length,0);
 assert.equal(f.calls.length,0);
 f.policy.paused=false;
 f.tasks.transition(p,f.task.id,{expectedRevision:3,state:'review',evidenceId:'review'});
 const normal=f.mailbox.send(p,'lead',{recipient:'dev',requestKey:'normal',type:'question',body:'Ordinary communication.'});
 await f.scheduler.tick(p);
 assert.equal(f.calls.length,1);assert.equal(f.calls[0].id,normal.id);
 assert.equal(f.execution.find(p,'dev',1,'msg:'+queued.messageId),null);
});
test('uncertain delivery is neither resent nor treated as permission to advance',async t=>{
 const f=setup(t);f.finishBase();
 const queued=await f.queue();
 f.outcome.uncertain=true;
 const [result]=await f.scheduler.tick(p);
 assert.equal(result.state,'uncertain');
 assert.equal((await f.queue()).messageId,queued.messageId);
 await f.scheduler.tick(p);
 assert.equal(f.calls.length,1);
 await assert.rejects(f.queue({expectedRound:1}),/continuation_waiting_for_reply/);
});

function wakeFixture(t){
 const f=setup(t);f.finishBase();f.policy.allowLeadRoundWake=true;
 let sent=null,receipt=null,checks=0,wakes=0;
 const operations=openPlanDraftOperations(':memory:');t.after(()=>operations.close());
 const service=createLeadRoundWake({...f,operations,stores:{},isReady:()=>true,getPolicy:async()=>f.policy,pollMs:0,
  record:()=>{},transport:{ready:async()=>true,send:async x=>{sent=x;wakes++;},inspect:async()=>receipt},
  inspectCheckpoint:async()=>{checks++;return {state:'tests_missing'};}});
 const actor={projectKey:p,memberId:'dev',sessionKey:'dev-session',generation:1,verified:true};
 const formal=(job,type)=>f.mailbox.sendAuthenticated(p,'dev',{recipient:'lead',requestKey:'worker-'+type+'-'+job.round,type,
  replyTo:job.messageId,body:'Report for this step.'},actor);
 const reply=(decision,override={})=>{
  receipt={...sent,verified:true,reply:JSON.stringify({operationId:sent.operationId,decision,
   nextStep:decision==='continue'?'Fix the boundary only.':'',reportBack:decision==='continue'?'Say what changed.':''}),...override};
 };
 return {...f,service,formal,reply,counts:()=>[wakes,checks]};
}
test('verified formal progress wakes Lead exactly once and queues a bounded next round without Git',async t=>{
 const f=wakeFixture(t);const first=await f.queue();
 const [delivery]=await f.scheduler.tick(p);
 f.mailbox.send(p,'dev',{recipient:'lead',type:'progress',requestKey:'ordinary',body:'done'});
 assert.equal(await f.service.tick(p),null);
 const progress=f.formal(first,'progress');
 assert.equal(await f.service.allowMessage(p,progress),false);
 assert.equal(await f.service.tick(p),null);
 f.outcome.completed=true;await f.delivery.reconcile(p,delivery.executionId,{});
 assert.equal((await f.service.tick(p)).state,'running');
 f.reply('continue',{sessionKey:'not-lead'});
 assert.equal(await f.service.tick(p),null);
 f.reply('continue');
 assert.equal((await f.service.tick(p)).outcome,'queued_next');
 assert.equal(await f.service.allowMessage(p,progress),false);
 assert.equal((await f.status()).round,2);
 assert.deepEqual(f.counts(),[1,0]);
 assert.equal(await f.service.tick(p),null);
});
test('reported completion checks evidence once and cannot trigger another development turn',async t=>{
 const f=wakeFixture(t);const first=await f.queue();
 f.outcome.completed=true;await f.scheduler.tick(p);
 f.formal(first,'review_request');
 assert.equal((await f.service.tick(p)).state,'running');
 f.reply('continue');
 assert.equal((await f.service.tick(p)).outcome,'invalid_reply');
 assert.equal((await f.status()).round,1);
 assert.deepEqual(f.counts(),[1,1]);
});
test('a formal terminal report arriving after progress still blocks the queued successor',async t=>{
 const f=wakeFixture(t);const first=await f.queue();
 f.outcome.completed=true;await f.scheduler.tick(p);
 f.formal(first,'progress');await f.service.tick(p);
 f.reply('continue');assert.equal((await f.service.tick(p)).outcome,'queued_next');
 const stop=f.formal(first,'blocker');
 assert.equal(await f.service.allowMessage(p,stop),true);
 const next=f.mailbox.get(p,f.mailbox.latestContinuation(p,f.d.id).message);
 assert.equal(await f.continuations.allowDelivery(p,next,1),false);
});
