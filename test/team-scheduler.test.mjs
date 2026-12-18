import test from 'node:test';
import assert from 'node:assert/strict';
import {planTeamDispatch} from '../console/team-scheduler.mjs';
const projectKey='fixture';
const task={projectKey,id:'task',revision:1,state:'ready',dependencies:[]};
const member={project_key:projectKey,id:'dev',role:'developer',state:'idle',task_id:null,session_key:'session',generation:2};
const health={projectKey,memberId:'dev',generation:2,state:'idle'};
const plan=observations=>planTeamDispatch({projectKey,tasks:[task],members:[member],health:observations});
test('foreign, missing and stale health cannot authorize dispatch',()=>{
 for(const h of [{...health,projectKey:'other'},{...health,projectKey:undefined},{...health,generation:1},{...health,freezeDispatch:true}]){
  assert.equal(plan([h]).assignments.length,0);
 }
 assert.equal(plan([health]).assignments.length,1);
 assert.equal(plan([health,{...health,projectKey:'other',state:'unavailable'}]).assignments.length,1);
});
test('paused project never dispatches',()=>{
 assert.deepEqual(planTeamDispatch({projectKey,tasks:[task],members:[member],health:[health],paused:true}).assignments,[]);
});
