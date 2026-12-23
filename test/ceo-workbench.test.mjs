import test from 'node:test';
import assert from 'node:assert/strict';
import {openCeoWorkbench,parseTaskMarkdown} from '../console/ceo-workbench-store.mjs';
import {createTeamOperator} from '../console/team-operator.mjs';
const source='| 编号 | 项目 | 内容 | 状态 | 证据 |\n| CD-01 | ChatDock | 完成测试 | 已完成 | 真实 [证据](https://example.test) |\n| BR-04 | Black Relay | 附件 | 部分验收 | 原始未确认，不重发 |';
const task={id:'CD-12',project:'ChatDock',title:'稳定编号',priority:'P1',status:'待开发',evidence:'待验收'};
test('one-time migration retains legacy status and evidence; rows never silently overwritten',()=>{
 const l=openCeoWorkbench(':memory:',{now:()=>123});try{
  assert.equal(l.importMarkdown(source).count,2);assert.equal(l.list().rows.length,2);
  assert.match(l.list().rows[1].evidence,/原状态：已完成/);
  assert.match(l.list().rows[0].evidence,/原始未确认，不重发/);
  assert.throws(()=>l.importMarkdown(source),/already_initialized/);assert.equal(l.list().rows.length,2);
  assert.throws(()=>parseTaskMarkdown(source+'\n| CD-01 | ChatDock | 重复 | 已完成 | 证据 |'),/row_invalid/);
 }finally{l.close();}
});
test('validated mutations are revision-bound and append history',()=>{
 let t=100;const l=openCeoWorkbench(':memory:',{now:()=>++t});try{
  const a=l.add(task);assert.equal(a.revision,1);
  assert.throws(()=>l.add(task));assert.throws(()=>l.update({id:a.id,expectedRevision:1,patch:{id:'BR-04'}}),/invalid/);
  const b=l.update({id:a.id,expectedRevision:1,patch:{status:'进行中',priority:'P0'}});
  assert.equal(b.revision,2);assert.equal(b.status,'进行中');assert.ok(b.updated_at>a.updated_at);
  assert.throws(()=>l.update({id:a.id,expectedRevision:1,patch:{status:'已完成'}}),/conflict/);
  assert.deepEqual(l.history(a.id).events.map(x=>x.snapshot.status),['进行中','待开发']);
  assert.throws(()=>l.update({id:a.id,expectedRevision:2,patch:{status:'任意值'}}),/invalid/);
 }finally{l.close();}
});
test('explicit activity only; task in progress alone is not proof dot running',()=>{
 const l=openCeoWorkbench(':memory:');try{
  l.add({...task,status:'进行中'});assert.equal(l.list().activity,null);
  assert.throws(()=>l.reportActivity({state:'working',taskId:'BR-99',note:'未知任务'}),/invalid/);
  assert.equal(l.reportActivity({state:'working',taskId:task.id,note:'正在运行测试'}).task_id,task.id);
  const idle=l.reportActivity({state:'idle',taskId:null,note:'本轮结束'});assert.equal(idle.state,'idle');assert.equal(idle.revision,2);
 }finally{l.close();}
});
test('operator restricts workbench to verified console principal and rejects extra routing fields',async()=>{
 const l=openCeoWorkbench(':memory:');try{
  const execute=createTeamOperator({service:{},authorize:async()=>false,ceoWorkbench:l});
  await assert.rejects(execute({kind:'employee'},{action:'ceoWorkbenchList'}),/denied/);
  await assert.rejects(execute({kind:'local-console'},{action:'ceoWorkbenchAdd',row:task,projectKey:'Lab'}),/invalid_operator_action/);
  assert.equal((await execute({kind:'local-console'},{action:'ceoWorkbenchAdd',row:task})).id,task.id);
  assert.equal((await execute({kind:'local-console'},{action:'ceoWorkbenchList'})).rows.length,1);
  await assert.rejects(execute({kind:'employee'},{action:'ceoWorkbenchUpdate',id:task.id,expectedRevision:1,patch:{status:'已完成'}}),/denied/);
 }finally{l.close();}
});
