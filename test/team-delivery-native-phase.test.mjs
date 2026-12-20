import test from 'node:test';
import assert from 'node:assert/strict';
import {planNativeDeliveryAssignments,createTeamDeliveryNativePhase} from '../console/team-delivery-native-phase.mjs';
const base='a'.repeat(40),one='b'.repeat(40),two='c'.repeat(40),candidate='d'.repeat(40);
const run={projectKey:'lab',id:'request',requestRevision:3,version:2,phaseId:'classic',baseCommit:base,targetId:'snake',operationId:'op1'};
const make=(id,member,phaseId='classic',extra={})=>({projectKey:'lab',productRequestId:'request',approvedRevision:3,
 id,requiredRole:'developer',revision:1,state:'ready',dependencies:[],priority:0,executionHold:false,
 hierarchicalPlan:{path:[{id:phaseId}],version:2,memberId:member,generation:1,nodeId:id},...extra});
const person=id=>({id,project_key:'lab',state:'idle',role:'developer',session_key:id+'-session',task_id:null,generation:1});
const health=id=>({memberId:id,projectKey:'lab',state:'idle',generation:1});

test('native planner keeps predecessor evidence and never dispatches another phase, request, or generation',()=>{
 const tasks=[make('base','lead','design',{state:'completed'}),make('core','a','classic',{dependencies:['base']}),
  make('ui','b'),make('extensions','a','later',{priority:100}),make('wrong-request','b','classic',{productRequestId:'foreign',priority:100})];
 const scope={tasks,members:[person('a'),person('b')],health:[health('a'),health('b')],maxParallel:4};
 assert.deepEqual(planNativeDeliveryAssignments(run,scope).map(a=>a.taskId),['core','ui']);
 tasks[0].state='ready';
 scope.members[1].generation=2;
 assert.deepEqual(planNativeDeliveryAssignments(run,scope),[]);
});

test('implementation can advance only after every exact leaf is approved, tested and in the same integrated candidate',async()=>{
 let permitted=true,tasks=[make('logic','a'),make('ui','b')],attempts=0,opens=0,includes=['r1'];
 const data={r1:{project_key:'lab',task_id:'logic',author_id:'a',commit_sha:one},r2:{project_key:'lab',task_id:'ui',author_id:'b',commit_sha:two}};
 const reviews={get:(_p,id)=>data[id]?{...data[id],base_sha:base,review_state:'approved',test_state:'passed',review_receipt:'lead',test_receipt:'node'}:null};
 const adapter=createTeamDeliveryNativePhase({authorize:()=>permitted,open:()=>opens++,readTasks:()=>tasks,readPhaseNodes:()=>['logic','ui'],
  reviews,progress:()=>attempts++,inspectCandidate:(_r,proof)=>{
   assert.equal(proof.length,2);return {operationId:'op1',verified:true,projectKey:'lab',targetId:'snake',baseCommit:base,commit:candidate,includedReviewIds:includes};
  }});
 await adapter.start(run);assert.equal(opens,1);
 assert.equal(await adapter.inspect(run),null);assert.equal(attempts,1);
 tasks=tasks.map((t,i)=>({...t,memberId:i?'b':'a',state:'completed',evidenceId:i?'r2':'r1'}));
 assert.equal(await adapter.inspect(run),null);assert.equal(attempts,1);
 includes=['r1','r2'];
 assert.equal((await adapter.inspect(run)).commit,candidate);
 permitted=false;assert.equal(await adapter.inspect(run),null);await assert.rejects(adapter.start(run),/disabled/);
});
