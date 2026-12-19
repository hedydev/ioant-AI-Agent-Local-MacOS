import assert from 'node:assert/strict';
import test from 'node:test';
import {openTeamEnrollmentIncidents} from '../console/team-enrollment-incidents.mjs';
import {createTeamLeaderTools} from '../console/team-leader-tools.mjs';
const waiting={open:true,state:'waiting_for_chat',label:'等待会话',reason:'未创建',nextAction:'核对',nextActor:'lead',
 lastVerified:'member',leadOwnerId:'lead-1',operationId:null};
test('one stable incident per employee and generation; revisions follow evidence and close when ready',()=>{
 let now=0;const store=openTeamEnrollmentIncidents(':memory:',{clock:()=>++now});
 try{
  const a=store.observe('p','qa',1,waiting);
  const repeat=store.observe('p','qa',1,waiting);
  assert.equal(repeat.changed,false);assert.deepEqual(a.incident,repeat.incident);
  const next=store.observe('p','qa',1,{...waiting,state:'creation_unknown',reason:'查原记录',leadOwnerId:'lead-2'});
  assert.equal(next.incident.incidentId,a.incident.incidentId);
  assert.equal(next.incident.revision,2);assert.equal(store.listOpen('p',{leadOwnerId:'lead-1'}).length,0);
  assert.equal(store.listOpen('p',{leadOwnerId:'lead-2'}).length,1);
  assert.equal(store.listOpen('other').length,0);
  store.observe('p','qa',1,{open:false,state:'ready',label:'已就绪',lastVerified:'verified'});
  assert.equal(store.listOpen('p').length,0);
 }finally{store.close();}
});
test('new generation supersedes older incidents, and no owner means no new delivery',()=>{
 const store=openTeamEnrollmentIncidents(':memory:');
 try{
  assert.equal(store.observe('p','qa',1,{...waiting,leadOwnerId:null}).incident,null);
  const first=store.observe('p','qa',1,waiting).incident;
  const next=store.observe('p','qa',2,waiting);
  assert.equal(next.superseded,1);assert.notEqual(first.incidentId,next.incident.incidentId);
  assert.equal(store.listOpen('p').length,1);
 }finally{store.close();}
});
test('only the verified current project Lead may read its internal incident inbox',async()=>{
 const members={get:(_p,id)=>({id,role:id==='lead'?'lead':'developer',generation:1,session_key:'verified',state:'idle'})};
 const api=createTeamLeaderTools({members,resolveIdentity:async x=>x,authorizeProject:async p=>p==='p',
  incidents:(p,m)=>[{p,m}],requests:{}});
 const identity={verified:true,projectKey:'p',memberId:'lead',generation:1,sessionKey:'verified'};
 assert.deepEqual(await api.call('openclaw_team_enrollment_inbox',{},identity),[{p:'p',m:'lead'}]);
 await assert.rejects(api.call('openclaw_team_enrollment_inbox',{},{...identity,memberId:'developer'}),/access_denied/);
 await assert.rejects(api.call('openclaw_team_enrollment_inbox',{},{...identity,generation:0}),/access_denied/);
});
