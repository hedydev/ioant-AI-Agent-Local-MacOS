import test from 'node:test';
import assert from 'node:assert/strict';
import {assembleChatHandoff} from '../console/team-chat-handoff-package.mjs';
import {handoffPackageLines} from '../console/web/team-chat-handoff-ui.js';

const projectKey='lab',memberId='dev-a',taskId='task-1',dispatchId='dispatch-1';
const card={projectKey,memberId,generation:2,digest:'a'.repeat(64),currentTask:{id:taskId,state:'review'},
 findings:[{code:'message_not_submitted',reference:'old-receipt',source:'owner_work_chat',at:31,body:'secret input'}],
 reviewedAt:null,blockers:['active_task_requires_manual_reconcile'],lastConfirmedAt:20};
const task={projectKey,id:taskId,revision:4,state:'review',title:'修复断点',raw:'secret checkout'};
const baseCommit='b'.repeat(40),commit='c'.repeat(40);
const workspace={project_key:projectKey,task_id:taskId,member_id:memberId,generation:2,dispatch_id:dispatchId,
 state:'active',branch:'oc/task/fixture',base_commit:baseCommit,path:'/private/raw'};
const checkpoint={taskId,taskRevision:4,taskState:'review',memberId,generation:2,dispatchId,commit,baseCommit,
 clean:true,state:'ready_for_review',test:'passed',testEvidenceId:'run-qa-1'};
test('scoped worktree HEAD and test receipt are visible but active work stays an internal draft',()=>{
 const p=assembleChatHandoff({card,task,workspace,checkpoint});
 assert.equal(p.status,'internal_draft');assert.equal(p.code.commit,commit);assert.equal(p.code.test,'passed');
 assert.equal(p.code.testEvidenceId,'run-qa-1');assert.equal(p.bindingChanged,false);assert.equal(p.dispatched,false);
 assert.doesNotMatch(JSON.stringify(p),/secret|\/private\/raw/);
 const message=handoffPackageLines(p,'Dev A').join('\n');
 assert.match(message,/内部草稿/);assert.match(message,/已核实 HEAD/);assert.match(message,/通过/);
});
test('generation, task revision, scope and dispatch mismatches do not report or export a commit',()=>{
 for(const input of [
  {checkpoint:{...checkpoint,generation:3}},{checkpoint:{...checkpoint,taskRevision:3}},
  {checkpoint:{...checkpoint,dispatchId:'different'}},{workspace:{...workspace,project_key:'different-project'}},
  {workspace:{...workspace,base_commit:'f'.repeat(40)}},{workspace:{...workspace,branch:'malformed\nUnsafe'}},
 ]){
  const p=assembleChatHandoff({card,task,workspace,checkpoint,...input});
  assert.equal(p.code.state,'unverified');assert.equal(p.status,'internal_draft');
  assert.ok(p.blockers.includes('code_or_acceptance_unverified'));assert.equal(p.code.commit,undefined);
 }
});
test('no task and durable manual review yields copy-ready facts without inventing a branch',()=>{
 const p=assembleChatHandoff({card:{...card,currentTask:null,blockers:[],reviewedAt:40}});
 assert.equal(p.status,'reviewed_copy_ready');assert.equal(p.code.state,'not_applicable');
 assert.match(handoffPackageLines(p,'Dev A').join('\n'),/代码版本：不适用/);
 assert.equal(p.task,null);assert.equal(p.code.commit,undefined);
});
