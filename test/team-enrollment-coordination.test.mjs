import assert from 'node:assert/strict';
import test from 'node:test';
import {openTeamEnrollmentIncidents} from '../console/team-enrollment-incidents.mjs';
const status={open:true,state:'waiting_for_chat',label:'等待会话',reason:'未创建',nextAction:'核对',nextActor:'lead',
 lastVerified:'member',leadOwnerId:'lead',operationId:null};
const recipient={projectKey:'p',memberId:'ops',generation:2};
test('Lead owns review and delegation in one durable record; assignee sees only the current binding',()=>{
 const s=openTeamEnrollmentIncidents(':memory:',{clock:()=>100});
 try{
  const start=s.observe('p','qa',1,status).incident;
  const args={incidentId:start.incidentId,expectedRevision:start.revision};
  const give={...args,expectedCoordinationRevision:1,note:'核对已授权的候选会话，不重复创建。'};
  assert.throws(()=>s.delegate('p','lead',give,recipient),/ACK_REQUIRED/i);
  assert.throws(()=>s.acknowledge('p','someone',args),/stale_or_unowned/);
  const seen=s.acknowledge('p','lead',args);
  assert.deepEqual(seen,s.acknowledge('p','lead',args));
  assert.equal(seen.coordination.acknowledgedAt,100);
  assert.throws(()=>s.delegate('p','lead',give,{...recipient,projectKey:'other'}),/invalid/);
  assert.throws(()=>s.delegate('p','lead',give,{...recipient,memberId:'qa'}),/invalid/);
  const sent=s.delegate('p','lead',give,recipient);
  assert.equal(sent.leadOwnerId,'lead');assert.equal(sent.coordination.assignee,'ops');
  assert.equal(sent.coordination.revision,2);
  assert.deepEqual(sent,s.delegate('p','lead',give,recipient));
  assert.throws(()=>s.delegate('p','lead',{...give,note:'Other scope'},recipient),/coordination_conflict/);
  assert.equal(s.listAssigned('p','ops',2).length,1);
  assert.equal(s.listAssigned('p','ops',1).length,0);
  assert.equal(s.listAssigned('other','ops',2).length,0);
 }finally{s.close();}
});
test('a changed incident revision requires Lead to acknowledge again before redelegating',()=>{
 const s=openTeamEnrollmentIncidents(':memory:');
 try{
  const first=s.observe('p','qa',1,status).incident;
  const args={incidentId:first.incidentId,expectedRevision:1};
  s.acknowledge('p','lead',args);
  s.delegate('p','lead',{...args,expectedCoordinationRevision:1,note:'Check once'},recipient);
  const second=s.observe('p','qa',1,{...status,state:'creation_unknown',reason:'核查原操作'}).incident;
  assert.equal(second.incidentId,first.incidentId);assert.equal(second.revision,2);
  assert.equal(second.coordination,null);assert.equal(s.listAssigned('p','ops',2).length,0);
  assert.throws(()=>s.acknowledge('p','lead',args),/stale_or_unowned/);
 }finally{s.close();}
});
