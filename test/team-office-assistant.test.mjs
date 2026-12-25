import test from 'node:test';import assert from 'node:assert/strict';
import {officeAssistantStatus,UNKNOWN_ASSISTANT} from '../console/web/team-ceo-workbench-ui.js';
import {assistantMotion,officeAssistantHit} from '../console/web/team-office-decor.js';
import {officeLayout} from '../console/web/team-office-scene.js';
import {openCeoWorkbench} from '../console/ceo-workbench-store.mjs';
import {createTeamOperator} from '../console/team-operator.mjs';
const runner={taskId:'BR-15',step:'test',state:'working',observedAt:100000};
test('newer runner evidence is authoritative, finite freshness and terminal states are explicit',()=>{
 const r={observedAt:100004,runnerActivity:runner,reportedActivity:{state:'idle',at:99999,note:'休息'}};
 assert.equal(officeAssistantStatus(r).state,'working');assert.equal(officeAssistantStatus(r).taskId,'BR-15');
 assert.equal(officeAssistantStatus({...r,runnerActivity:{...runner,state:'waiting'}}).state,'waiting');
 assert.equal(officeAssistantStatus({...r,runnerActivity:{...runner,state:'step_succeeded'}}).state,'step_succeeded');
 assert.equal(officeAssistantStatus(r,15000).state,'idle');assert.equal(officeAssistantStatus(r,300000),UNKNOWN_ASSISTANT);
});
test('fresh manual report does not masquerade as actual running or authorize an action',()=>{
 const r={observedAt:1000,reportedActivity:{state:'working',task_id:'BR-15',note:'开发',at:999}};
 assert.equal(officeAssistantStatus(r).state,'reported');assert.match(officeAssistantStatus(r).label,/最近报告/);
 assert.equal(officeAssistantStatus(undefined),UNKNOWN_ASSISTANT);assert.equal(officeAssistantStatus({observedAt:1000,runnerActivity:{...runner,observedAt:1001}}),UNKNOWN_ASSISTANT);
 assert.equal(officeAssistantStatus({...r,reportedActivity:{...r.reportedActivity,state:'paused'}}).state,'paused');
});
test('reduced motion and unknown status are static; separate floor hit stays inside layout',()=>{
 for(const state of ['working','waiting','queued','idle','unknown','paused','reported']){
  const m=assistantMotion(state,300,true);assert.equal(m.animated,false);assert.equal(m.hop,0);assert.equal(m.scaleX,1);assert.equal(m.scaleY,1);
 }
 assert.notEqual(assistantMotion('working',185).scaleY,1);assert.equal(assistantMotion('reported',185).animated,false);
 for(const width of [160,320,390,1240]){const l=officeLayout(width,12,4,{extra:220}),h=officeAssistantHit(l);assert.ok(h.x>=0&&h.x+h.w<=l.w&&h.y>=0&&h.y+h.h<=l.height-84);}
});
test('office projection reuses owner-only read action, never exposes task table or changes authority',async()=>{
 const l=openCeoWorkbench(':memory:');try{l.add({id:'BR-15',project:'BR',title:'frog',status:'进行中',priority:'P1',evidence:''});l.reportActivity({state:'working',taskId:'BR-15',note:'真实报告'});
 const execute=createTeamOperator({service:{},authorize:async()=>false,ceoWorkbench:l});const result=await execute({kind:'local-console'},{action:'ceoRunnerStatus'});
 assert.equal(result.rows,undefined);assert.equal(result.runnerActivity,null);const report=await execute({kind:'local-console'},{action:'ceoWorkbenchList'});assert.equal(report.activity.task_id,'BR-15');assert.equal(report.activity.note,'真实报告');
 await assert.rejects(execute({kind:'employee'},{action:'ceoRunnerStatus'}),/denied/);await assert.rejects(execute({kind:'local-console'},{action:'ceoRunnerStatus',state:'working'}),/invalid/);
 }finally{l.close();}
});
