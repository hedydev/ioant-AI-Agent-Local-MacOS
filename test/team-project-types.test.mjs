import test from 'node:test';
import assert from 'node:assert/strict';
import {openTeamProjectTypes} from '../console/team-project-types.mjs';
import {openTeamMembers} from '../console/team-members.mjs';
import {openTeamTaskPlan} from '../console/team-task-plan.mjs';
test('custom roles are project scoped and legacy development remains compatible',()=>{
 const types=openTeamProjectTypes(':memory:');
 const members=openTeamMembers(':memory:',{hasRole:types.hasRole});
 const tasks=openTeamTaskPlan(':memory:',{hasRole:types.hasRole});
 try{
 assert.equal(types.typeOf('legacy'),'development');
 assert.equal(members.create('legacy',{name:'Dev'}).role,'developer');
 types.registerProject('life','life');
 types.registerRole('life',{role:'planner',label:'生活规划师'});
 assert.equal(members.create('life',{name:'Planner',role:'planner'}).role,'planner');
 assert.equal(tasks.create('life',{title:'Plan',requirements:'Plan a day',acceptance:['Done'],requiredRole:'planner'}).requiredRole,'planner');
 assert.throws(()=>members.create('legacy',{name:'Planner',role:'planner'}),/invalid_member/);
 assert.throws(()=>members.create('life',{name:'Dev',role:'developer'}),/invalid_member/);
 assert.throws(()=>tasks.create('legacy',{title:'Plan',requirements:'Plan a day',acceptance:['Done'],requiredRole:'planner'}),/invalid_task_plan/);
 assert.throws(()=>types.registerProject('life','development'),/conflict/);
 members.create('life',{name:'Lead',role:'lead'});
 assert.throws(()=>members.create('life',{name:'Lead 2',role:'lead'}),/project_lead_exists/);
 }finally{tasks.close();members.close();types.close();}
});
