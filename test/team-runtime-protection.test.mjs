import test from 'node:test';
import assert from 'node:assert/strict';
import {createTeamRuntime} from '../console/team-runtime.mjs';
test('uncertain delivery prevents subsequent assignments in same tick',async()=>{
 const projectKey='fixture';
 const tasks=['a','b'].map(id=>({projectKey,id,state:'ready',revision:1,requiredRole:'developer',dependencies:[],priority:0,createdAt:1}));
 const members=['x','y'].map(id=>({project_key:projectKey,id,role:'developer',state:'idle',task_id:null,session_key:id,generation:1}));
 const health=members.map(m=>({projectKey,memberId:m.id,generation:1,state:'idle',freezeDispatch:false}));
 const sent=[];
 const runtime=createTeamRuntime({snapshot:async()=>({tasks,members,health,maxParallel:2}),bridge:{availability:async()=>({mode:'automatic'})},dispatcher:{dispatch:async a=>{sent.push(a);return {dispatch:{id:'dispatch',state:'uncertain',task_id:a.taskId,member_id:a.memberId,generation:a.generation}};}},events:{publish:()=>{}}});
 const result=await runtime.tick(projectKey);
 assert.equal(sent.length,1);
 assert.equal(result.results[0].state,'uncertain');
});
