import assert from 'node:assert/strict';
import test from 'node:test';
import {openProviderNodeLeases} from '../console/team-provider-node-leases.mjs';
import {createProviderLeaseReconciler} from '../console/team-provider-lease-reconcile.mjs';

const x='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',y='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const scope={nodeId:'original',projectKey:'lab',memberId:'dev-a',generation:1,accountId:x,profileId:x,providerProjectId:'g-p-'+'c'.repeat(32),conversationId:y};
test('lost submission response only reconciles on pinned original node and exact trusted completion',async()=>{
 const store=openProviderNodeLeases(':memory:');
 try{
  const requestId='task-old',record=store.reserve({requestId,scope}).lease;
  store.markStarting(requestId,record.leaseId);store.markUncertain(requestId,record.leaseId);
  let variant='wrong-project',reads=0;
  const run=createProviderLeaseReconciler({leases:store,readClientForNode:node=>{
   assert.equal(node,'original');
   return {jobByRequest:async(account,id)=>{
    reads++; assert.equal(account,x);assert.equal(id,requestId);
    if(variant==='offline')throw Error('unreachable');
    return {job:{id:'provider-job',accountId:x,conversationId:y,requestId,projectId:variant==='wrong-project'?'wrong':scope.providerProjectId,
     submitted:true,status:variant==='stopped'?'stopped':'complete',projectVerified:true,completionVerified:true,userMessageId:'u-1',assistantMessageId:'a-1'}};
   }};
  }});
  for(const state of ['wrong-project','offline','stopped']){
   variant=state;assert.equal((await run(requestId)).state,'needs_reconciliation');
   assert.equal(store.reserve({requestId:'new-attempt',scope:{...scope,nodeId:'replacement'}}).state,'conversation_occupied');
  }
  variant='good';
  const done=await Promise.all([run(requestId),run(requestId)]);
  assert.deepEqual(done,[{state:'settled',requestId},{state:'settled',requestId}]);
  assert.equal(reads,4);
  assert.equal((await run(requestId)).state,'settled');assert.equal(reads,4);
 }finally{store.close();}
});
test('a reservation that has not entered submission does not call any provider',async()=>{
 const store=openProviderNodeLeases(':memory:');
 try{
  store.reserve({requestId:'not-started',scope});
  const run=createProviderLeaseReconciler({leases:store,readClientForNode(){assert.fail('unexpected provider request');}});
  assert.equal((await run('not-started')).state,'held');
  assert.equal((await run('missing')).state,'not_found');
 }finally{store.close();}
});
