import test from 'node:test';
import assert from 'node:assert/strict';
import {openTeamProductRequests} from '../console/team-product-requests.mjs';
import {inspectLeaderQueue} from '../console/team-leader-queue.mjs';
test('leader queue survives binding delays and tracks proposal revisions',()=>{
 const requests=openTeamProductRequests(':memory:');
 const lead={id:'lead1',role:'lead',generation:1,state:'unbound'};
 let busy=false;
 const args={requests,members:{list:()=>[lead]},execution:{active:()=>busy},projectKey:'alpha'};
 const inspect=()=>inspectLeaderQueue(args);
 try{
  assert.equal(inspect().state,'empty');
  const r=requests.create('alpha','Feature');
  requests.create('beta','Private');
  assert.equal(inspect().state,'waiting_binding');
  assert.equal(inspect().pending.length,1);
  lead.session_key='s';lead.state='idle';busy=true;
  assert.equal(inspect().state,'waiting_employee');
  busy=false;const first=inspect();
  assert.equal(first.state,'ready_for_delivery');
  requests.propose('alpha',r.id,{expectedRevision:1,proposal:'Plan'});
  assert.equal(inspect().state,'empty');
  requests.decide('alpha',r.id,{expectedRevision:2,approve:false});
  assert.notEqual(inspect().pending[0].deliveryKey,first.pending[0].deliveryKey);
 }finally{requests.close();}
});
