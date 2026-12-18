import test from 'node:test';
import assert from 'node:assert/strict';
import {openEmployeeExecution} from '../console/team-employee-execution.mjs';
import {openTeamProductRequests} from '../console/team-product-requests.mjs';
import {createLeaderDelivery} from '../console/team-leader-delivery.mjs';
test('leader delivery shares employee lane and never resends uncertain work',async()=>{
 const requests=openTeamProductRequests(':memory:'),execution=openEmployeeExecution(':memory:');
 const r=requests.create('alpha','Feature');
 const args={projectKey:'alpha',memberId:'lead1',generation:1,requestId:r.id,revision:1};
 let sends=0;
 const delivery=createLeaderDelivery({requests,execution,resolveRecipient:async()=>({verified:true,projectKey:'alpha',id:'lead1',generation:1,role:'lead',state:'idle',responseIdle:true}),send:async()=>{sends++;throw Error('network');},verifyDelivery:async()=>true,verifyCompletion:async(_lane,receipt)=>receipt?.completed===true});
 try{
  const lane=execution.reserve({...args,kind:'task',workKey:'task1'});
  assert.equal((await delivery.deliver(args)).state,'queued');
  execution.transition('alpha',lane.id,{generation:1,expectedState:'reserved',state:'cancelled',verified:true});
  const result=await delivery.deliver(args);
  assert.equal(result.state,'uncertain');
  assert.equal((await delivery.deliver(args)).deliveryAttempted,false);
  assert.equal(sends,1);
  await assert.rejects(delivery.reconcile('alpha',result.executionId,{}),/unverified/);
  assert.equal((await delivery.reconcile('alpha',result.executionId,{completed:true})).state,'settled');
  assert.equal((await delivery.deliver(args)).deliveryAttempted,false);
 }finally{requests.close();execution.close();}
});

test('cancelled before send can be safely reserved again',async()=>{
 const requests=openTeamProductRequests(':memory:'),execution=openEmployeeExecution(':memory:');
 const r=requests.create('alpha','Feature');
 const args={projectKey:'alpha',memberId:'lead1',generation:1,requestId:r.id,revision:1};
 let checks=0,sends=0;
 const delivery=createLeaderDelivery({requests,execution,resolveRecipient:async()=>({verified:true,projectKey:'alpha',id:'lead1',generation:1,role:'lead',state:'idle',responseIdle:++checks!==2}),send:async()=>{sends++;return {};},verifyDelivery:async()=>true,verifyCompletion:async()=>true});
 try{
  assert.equal((await delivery.deliver(args)).state,'cancelled');
  assert.equal(sends,0);
  assert.equal((await delivery.deliver(args)).state,'settled');
  assert.equal(sends,1);
  assert.equal((await delivery.deliver(args)).deliveryAttempted,false);
 }finally{requests.close();execution.close();}
});
