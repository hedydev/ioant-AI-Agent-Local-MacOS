import test from 'node:test';
import assert from 'node:assert/strict';
import {openTeamTaskPlan} from '../console/team-task-plan.mjs';
import {createTeamTaskEventHandlers} from '../console/team-task-events.mjs';
test('verified lifecycle events advance task once and reject stale or foreign evidence',async()=>{
 const tasks=openTeamTaskPlan(':memory:');
 try{
  const t=tasks.create('fixture',{title:'Task',requirements:'Implement fixture',acceptance:['Tests pass']});
  tasks.transition('fixture',t.id,{expectedRevision:1,state:'assigned',memberId:'dev'});
  const handlers=createTeamTaskEventHandlers({tasks,verifyEvidence:async e=>e.payload.evidenceId!=='unverified'});
  const event=(type,revision,evidenceId,memberId='dev')=>({type,projectKey:'fixture',payload:{taskId:t.id,taskRevision:revision,evidenceId,memberId}});
  const start=event('task.execution_started',2,'start');
  assert.equal((await handlers.get(start.type)(start)).verified,true);
  assert.equal((await handlers.get(start.type)(start)).replayed,true);
  assert.equal(tasks.get('fixture',t.id).revision,3);
  const review=handlers.get('task.review_ready');
  assert.equal((await review(event('task.review_ready',3,'unverified'))).verified,false);
  assert.equal((await review(event('task.review_ready',3,'review','other'))).verified,false);
  assert.equal((await review(event('task.review_ready',2,'review'))).verified,false);
  assert.equal((await review(event('task.review_ready',3,'review'))).verified,true);
  assert.equal((await handlers.get('task.accepted')(event('task.accepted',4,'accepted'))).verified,true);
  assert.equal(tasks.get('fixture',t.id).state,'completed');
 }finally{tasks.close();}
});
