import test from 'node:test';
import assert from 'node:assert/strict';
import {openEmployeeExecution} from '../console/team-employee-execution.mjs';
import {openTeamResourcePool} from '../console/team-resource-pool.mjs';
import {createTeamResponseCoordinator} from '../console/team-response-coordinator.mjs';
test('task and message share employee and provider capacity',async()=>{
 const execution=openEmployeeExecution(':memory:'),resources=openTeamResourcePool(':memory:');
 resources.configure('web',1);
 const c=createTeamResponseCoordinator({execution,resources,resolveProvider:async()=>({id:'web',verified:true,responseIdle:true,authorized:true}),verifyCompletion:async()=>false});
 const a={projectKey:'p',memberId:'a',generation:1,kind:'task',workKey:'t'};
 try{
 assert.equal((await c.run(a,async()=>({}))).state,'running');
 assert.equal((await c.run({...a,kind:'message',workKey:'m'},async()=>{throw Error('unexpected');})).state,'queued');
 assert.equal((await c.run({...a,memberId:'b'},async()=>{throw Error('unexpected');})).state,'queued');
 assert.equal(resources.status('web').active,1);
 }finally{execution.close();resources.close();}
});

test('ambiguous send retains capacity and never resends the same work',async()=>{
 const execution=openEmployeeExecution(':memory:'),resources=openTeamResourcePool(':memory:');
 resources.configure('web',1);
 const c=createTeamResponseCoordinator({execution,resources,resolveProvider:async()=>({id:'web',verified:true,responseIdle:true,authorized:true}),verifyCompletion:async()=>false});
 const scope={projectKey:'p',memberId:'a',generation:1,kind:'task',workKey:'t'};
 let sends=0;
 try{
  const first=await c.run(scope,async()=>{sends++;throw Error('delivery_unknown');});
  assert.equal(first.state,'uncertain');
  assert.equal(execution.active('p','a').state,'uncertain');
  assert.equal(resources.status('web').active,1);
  const retry=await c.run(scope,async()=>{sends++;});
  assert.equal(retry.state,'uncertain');
  assert.equal(retry.attempted,false);
  assert.equal(retry.executionId,first.executionId);
  assert.equal(sends,1);
 }finally{execution.close();resources.close();}
});

test('verified reconciliation releases uncertain capacity without resending',async()=>{
 const execution=openEmployeeExecution(':memory:'),resources=openTeamResourcePool(':memory:');
 resources.configure('web',1);
 const c=createTeamResponseCoordinator({execution,resources,resolveProvider:async()=>({id:'web',verified:true,responseIdle:true,authorized:true}),verifyCompletion:async(lane,receipt)=>receipt?.id===lane.id});
 const scope={projectKey:'p',memberId:'a',generation:1,kind:'task',workKey:'t'};
 try{
  const first=await c.run(scope,async()=>{throw Error('unknown');});
  await assert.rejects(()=>c.reconcile('p',first.executionId,{}),/response_completion_unverified/);
  assert.equal(resources.status('web').active,1);
  await assert.rejects(()=>c.reconcile('other',first.executionId,{id:first.executionId}),/response_completion_unverified/);
  assert.equal((await c.reconcile('p',first.executionId,{id:first.executionId})).state,'settled');
  assert.equal(resources.status('web').active,0);
  assert.equal(execution.active('p','a'),null);
  assert.equal((await c.run({...scope,workKey:'next'},async()=>({}))).state,'running');
 }finally{execution.close();resources.close();}
});

test('concurrent reconciliation cannot release a changed response lane',async()=>{
 const execution=openEmployeeExecution(':memory:'),resources=openTeamResourcePool(':memory:');
 resources.configure('web',1);
 let release;
 const gate=new Promise(resolve=>{release=resolve;});
 const c=createTeamResponseCoordinator({execution,resources,resolveProvider:async()=>({id:'web',verified:true,responseIdle:true,authorized:true}),verifyCompletion:async()=>gate});
 const scope={projectKey:'p',memberId:'a',generation:1,kind:'task',workKey:'t'};
 try{
  const first=await c.run(scope,async()=>{throw Error('unknown');});
  const a=c.reconcile('p',first.executionId,{}),b=c.reconcile('p',first.executionId,{});
  const outcomes=Promise.allSettled([a,b]);release(true);
  const results=await outcomes;
  assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
  assert.match(results.find(r=>r.status==='rejected').reason.message,/response_reconciliation_conflict/);
  assert.equal(resources.status('web').active,0);
 }finally{execution.close();resources.close();}
});

test('queued work resumes after provider capacity is released',async()=>{
 const execution=openEmployeeExecution(':memory:'),resources=openTeamResourcePool(':memory:');
 resources.configure('web',1);
 const c=createTeamResponseCoordinator({execution,resources,resolveProvider:async()=>({id:'web',verified:true,responseIdle:true,authorized:true}),verifyCompletion:async(lane,receipt)=>receipt?.id===lane.id});
 const a={projectKey:'p',memberId:'a',generation:1,kind:'task',workKey:'t'},b={...a,memberId:'b'};
 let sends=0;
 try{
  const first=await c.run(a,async()=>({}));
  const queued=await c.run(b,async()=>{sends++;});
  assert.equal(queued.state,'queued');assert.equal(sends,0);
  await c.reconcile('p',first.executionId,{id:first.executionId});
  const next=await c.run(b,async({deliveryKey})=>{sends++;return {id:deliveryKey};});
  assert.equal(next.state,'settled');assert.equal(next.executionId,queued.executionId);
  assert.equal(sends,1);assert.equal(resources.status('web').active,0);
 }finally{execution.close();resources.close();}
});
