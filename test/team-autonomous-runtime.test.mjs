import test from 'node:test';
import assert from 'node:assert/strict';
import {openTeamDispatchStore} from '../console/team-dispatch-store.mjs';
import {openTeamEvents} from '../console/team-events.mjs';
import {createTeamDispatcher} from '../console/team-dispatcher.mjs';
import {createTeamRuntime} from '../console/team-runtime.mjs';
const projectKey='fixture';
test('runtime assigns dependent next task without a second manual tick',async()=>{
 const dispatches=openTeamDispatchStore(':memory:'),events=openTeamEvents(':memory:');
 const tasks=[{projectKey,id:'first',state:'ready',revision:1,dependencies:[]},{projectKey,id:'second',state:'ready',revision:1,dependencies:['first']}];
 const member={project_key:projectKey,id:'dev',role:'developer',state:'idle',task_id:null,session_key:'fixture-session',generation:1};
 const sent=[];
 const bridge={availability:async()=>({mode:'automatic'})};
 const dispatcher=createTeamDispatcher({dispatches,acquireLeases:async()=>({}),verifyLeases:async()=>true,buildContext:async()=>({fixture:true}),send:async({scope})=>{sent.push(scope.taskId);return {ok:true};},verifyAck:async()=>true});
 const runtime=createTeamRuntime({snapshot:async()=>({tasks,members:[member],health:[{projectKey,memberId:'dev',generation:1,state:'idle'}]}),bridge,dispatcher,events,intervalMs:1000});
 try{
  runtime.start(projectKey);
  const wait=async predicate=>{const end=Date.now()+6000;while(!predicate()){if(Date.now()>end)throw new Error('fixture_timeout');await new Promise(r=>setTimeout(r,20));}};
  await wait(()=>sent.length===1&&dispatches.unsettled(projectKey)[0]?.state==='acknowledged');
  const first=dispatches.unsettled(projectKey)[0];
  dispatches.transition(projectKey,first.id,{expectedState:'acknowledged',state:'settled',generation:1,verified:true});
  tasks[0].state='completed';
  await wait(()=>sent.length===2);
  assert.deepEqual(sent,['first','second']);
 }finally{await runtime.stop(projectKey);events.close();dispatches.close();}
});
test('uncertain delivery is not automatically sent again',async()=>{
 const dispatches=openTeamDispatchStore(':memory:');let attempts=0;
 const dispatcher=createTeamDispatcher({dispatches,acquireLeases:async()=>({}),verifyLeases:async()=>true,buildContext:async()=>({}),send:async()=>{attempts++;throw new Error('fixture_disconnect');},verifyAck:async()=>false});
 const plan={projectKey,taskId:'task',memberId:'dev',generation:1,taskRevision:1};
 try{
  assert.equal((await dispatcher.dispatch(plan)).dispatch.state,'uncertain');
  assert.equal((await dispatcher.dispatch(plan)).deliveryAttempted,false);
  assert.equal(attempts,1);
 }finally{dispatches.close();}
});
