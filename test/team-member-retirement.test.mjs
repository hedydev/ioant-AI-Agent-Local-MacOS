import test from 'node:test';
import assert from 'node:assert/strict';
import {openTeamMembers} from '../console/team-members.mjs';
import {openTeamOrganizationGraph} from '../console/team-organization-graph.mjs';
test('retirement retains audit identity, invalidates the old session and frees the Lead slot',()=>{
 const m=openTeamMembers(':memory:'),o=openTeamOrganizationGraph(':memory:',{members:m});
 try{
  const lead=m.create('p',{name:'Lead',role:'lead'}),dev=m.create('p',{name:'Dev',role:'developer'});
  const bound=m.bind('p',lead.id,{expectedGeneration:0,sessionKey:'old-chat'});
  o.ensureDefaults('p');
  assert.throws(()=>m.retire('p',lead.id,{expectedGeneration:bound.generation}),/revocation_required/);
  const retired=m.retire('p',lead.id,{expectedGeneration:bound.generation,oldAccessRevoked:true});
  assert.equal(m.get('p',lead.id).state,'retired');
  assert.equal(retired.generation,bound.generation+1);
  assert.throws(()=>m.verifySession('p',lead.id,{generation:bound.generation,sessionKey:'old-chat'}),/stale_session/);
  assert.throws(()=>m.bind('p',lead.id,{expectedGeneration:retired.generation,sessionKey:'new-chat'}),/handoff_required/);
  assert.deepEqual(m.list('p').map(x=>x.id),[dev.id]);
  assert.deepEqual(o.list('p'),[]);
  const successor=m.create('p',{name:'Next Lead',role:'lead'});assert.notEqual(successor.id,lead.id);o.ensureDefaults('p');assert.equal(o.relationships('p',dev.id).superiors[0]?.superior,successor.id);
 }finally{o.close();m.close();}
});
test('working employee cannot retire even with an old-access flag',()=>{
 const m=openTeamMembers(':memory:');
 try{
  const dev=m.create('p',{name:'Dev'});
  m.bind('p',dev.id,{expectedGeneration:0,sessionKey:'chat'});
  m.claimTask('p',dev.id,{taskId:'task',sessionKey:'chat',generation:1,dispatchId:'d'});
  assert.throws(()=>m.retire('p',dev.id,{expectedGeneration:1,oldAccessRevoked:true}),/handoff_required/);
 }finally{m.close();}
});
