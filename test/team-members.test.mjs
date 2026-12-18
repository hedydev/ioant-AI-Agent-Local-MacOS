import test from 'node:test';
import assert from 'node:assert/strict';
import {openTeamMembers} from '../console/team-members.mjs';
test('member lease is exclusive and bound to exact dispatch',()=>{
 const members=openTeamMembers(':memory:');
 try{
  const p='fixture',m=members.create(p,{name:'Developer'});
  const bound=members.bind(p,m.id,{sessionKey:'session',expectedGeneration:0});
  const lease={taskId:'task',sessionKey:'session',generation:bound.generation,dispatchId:'first'};
  assert.equal(members.claimTask(p,m.id,lease).dispatch_id,'first');
  assert.equal(members.claimTask(p,m.id,lease).dispatch_id,'first');
  assert.throws(()=>members.claimTask(p,m.id,{...lease,dispatchId:'second'}),/member_busy/);
  assert.throws(()=>members.releaseTask(p,m.id,{...lease,workReconciled:false}),/handoff_required/);
  members.releaseTask(p,m.id,{...lease,workReconciled:true});
  members.claimTask(p,m.id,{...lease,dispatchId:'second'});
  assert.throws(()=>members.releaseTask(p,m.id,{...lease,workReconciled:true}),/lease_already_released/);
  assert.equal(members.released(p,m.id,lease),true);
  assert.equal(members.released(p,m.id,{...lease,dispatchId:'second'}),false);
  assert.equal(members.get(p,m.id).dispatch_id,'second');
  assert.equal(members.releaseTask(p,m.id,{...lease,dispatchId:'second',workReconciled:true}).state,'idle');
 }finally{members.close();}
});
