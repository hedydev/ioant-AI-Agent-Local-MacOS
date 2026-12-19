import test from 'node:test';
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {git,jointLab,project} from './support/team-lab-joint-fixture.mjs';

const phase=(id,title)=>({id,title,kind:'phase'});
const leaf=(id,parentId,memberId,title,dependsOn=[])=>({id,parentId,memberId,title,dependsOn,kind:'task',
 requiredRole:'developer',requirements:'Implement '+title+' in the isolated fixture.',
 acceptance:['The local contract assertions pass.']});
const plan=[phase('build','Build'),leaf('logic','build','a','Logic'),leaf('ui','build','b','UI'),
 phase('integration','Integration'),leaf('merge','integration','a','Integration',['logic','ui'])];

test('isolated AI Team Lab: one requirement through planning, bounded wake, Git review and dependency release',async t=>{
 const f=await jointLab(t);
 const request=await f.call('submitProductRequest',{body:'Build a small Snake fixture with a movement module and UI module.'});
 f.requests.propose(project,request.id,{expectedRevision:request.revision,proposal:'Two modules, then integrate after independent review.'});
 const owner=await f.call('decideProductRequest',{id:request.id,expectedRevision:request.revision+1,approve:true});
 const at={id:owner.id,requestRevision:owner.revision},round={...at,version:1};
 const draft=await f.call('sendLeadPlanDraft',at);
 f.reply(draft.operationId,{kind:'plan',nodes:plan});
 assert.equal((await f.call('reconcileLeadPlanDraft',{...at,operationId:draft.operationId})).outcome,'draft_created');
 for(const [memberId,items] of [['a',['logic','merge']],['b',['ui']]]){
  const inv=await f.call('sendPlanInvitation',{...round,memberId});
  f.reply(inv.invitationId,{invitationId:inv.invitationId,feedback:items.map(nodeId=>({nodeId,decision:'accept',note:''}))});
  const value=await f.call('reconcilePlanInvitation',{...round,memberId,invitationId:inv.invitationId});
  assert.equal(value.count,items.length);
 }
 const lock=await f.call('sendLeadPlanFinalization',round);
 const digest=f.jobs.get(lock.operationId).scope.text.match(/"reviewDigest":"([^"]+)"/)[1];
 f.reply(lock.operationId,{reviewDigest:digest,decision:'finalize',note:''});
 assert.equal((await f.call('reconcileLeadPlanFinalization',{...round,operationId:lock.operationId})).outcome,'finalized');
 assert.equal((await f.call('board')).tasks.length,0,'finalizing must not create executable tasks');
 assert.equal((await f.call('stageFinalizedTaskPlan',round)).taskCount,3);
 await f.service.tick(project);assert.equal(f.sent.length,0,'a held plan must not dispatch');
 await f.call('releaseFinalizedTaskPlan',{...round,confirm:true});
 await f.service.tick(project);
 let board=await f.call('board');
 const items=new Map(board.tasks.map(t=>[t.hierarchicalPlan.nodeId,t]));
 const byId=id=>f.service.stores.tasks.get(project,id);
 const workspace=s=>f.service.stores.workspaces.list(project).find(w=>w.dispatch_id===s.dispatchId).path;
 const forNode=node=>f.sent.find(d=>d.taskId===items.get(node).id);
 assert.deepEqual(new Set(f.sent.map(d=>d.memberId)),new Set(['a','b']));
 assert.equal(!!forNode('merge'),false,'integration has two pending prerequisites');
 for(const name of ['logic','ui'])f.event('task.execution_started',byId(items.get(name).id),forNode(name),'start-'+name);
 await f.service.tick(project);

 const logic=forNode('logic');
 const first=await f.tool('lead','continue_task',{id:logic.taskId,expectedRevision:byId(logic.taskId).revision,
  expectedRound:0,nextStep:'Implement the bounded movement helper.',reportBack:'Report progress before moving to the next piece.'});
 await f.service.tick(project);
 assert.ok(f.messages.some(m=>m.id===first.messageId));
 await f.tool('a','message_send',{recipient:'lead',requestKey:'a-progress',type:'progress',replyTo:first.messageId,body:'The helper is ready for a small test.'});
 const count=f.jobs.size;
 await f.service.tick(project);
 const wake=[...f.jobs.entries()].at(-1);
 assert.equal(f.jobs.size,count+1);
 assert.equal(wake[1].scope.memberId,'lead');
 assert.match(wake[1].scope.text,/"reportType":"progress"/);
 assert.doesNotMatch(wake[1].scope.text,/"checkpoint":/);
 f.reply(wake[0],{decision:'continue',nextStep:'Check the boundary with a local fixture.',reportBack:'Report whether the check passed.'});
 await f.service.tick(project);
 assert.equal((await f.tool('lead','task_round_status',{id:logic.taskId})).round,2);

 const logicPath=workspace(logic);
 const logicCommit=f.sandboxCommit(logicPath,'movement.mjs','export const step=(x)=>Math.min(x+1,9);\n',
  'import assert from "node:assert/strict";import {step} from "./movement.mjs";assert.equal(step(8),9);assert.equal(step(9),9);');
 const logicFinish=f.finish(byId(logic.taskId),logic,logicCommit);
 const checkpoint=await f.call('inspectTaskCheckpoint',{id:logic.taskId,expectedRevision:byId(logic.taskId).revision,reason:'employee_reported_done'});
 assert.equal(checkpoint.commit,logicCommit);assert.equal(checkpoint.state,'ready_for_acceptance');
 logicFinish.review();await f.service.tick(project);logicFinish.accept();await f.service.tick(project);
 assert.equal(!!forNode('merge'),false,'one completed prerequisite is not enough');

 const ui=forNode('ui');
 const uiCommit=f.sandboxCommit(workspace(ui),'ui.mjs','export const label=(x)=>"Cell "+x;\n',
  'import assert from "node:assert/strict";import {label} from "./ui.mjs";assert.equal(label(4),"Cell 4");');
 const uiFinish=f.finish(byId(ui.taskId),ui,uiCommit);
 uiFinish.review();await f.service.tick(project);uiFinish.accept();await f.service.tick(project);
 const merge=forNode('merge');
 assert.ok(merge,'integration starts only after both accepted tasks');
 assert.equal(merge.memberId,'a');
 f.event('task.execution_started',byId(merge.taskId),merge,'start-integration');await f.service.tick(project);
 const integrationPath=workspace(merge);
 git(integrationPath,'cherry-pick',logicCommit,uiCommit);
 const jointCommit=f.sandboxCommit(integrationPath,'combined.mjs',
  'import {step} from "./movement.mjs";import {label} from "./ui.mjs";export const move=(x)=>label(step(x));\n',
  'import assert from "node:assert/strict";import {move} from "./combined.mjs";assert.equal(move(8),"Cell 9");assert.equal(move(9),"Cell 9");');
 const finish=f.finish(byId(merge.taskId),merge,jointCommit);
 finish.review();await f.service.tick(project);finish.accept();await f.service.tick(project);
 board=await f.call('board');
 assert.equal(board.planExecution[0].state,'accepted');
 assert.equal(board.planExecution[0].totals.accepted,3);
 assert.equal(board.productProgress.find(p=>p.requestId===at.id).state,'tasks_completed');
 assert.equal(f.sent.length,3,'only the three planned leaves may dispatch');
 assert.equal(git(f.repo,'rev-parse','HEAD'),f.base,'fixture base branch never changes');
 assert.equal(git(f.repo,'remote'),'','no remote publishing is configured');
});
