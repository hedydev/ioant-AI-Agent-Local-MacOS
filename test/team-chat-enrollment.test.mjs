import test from 'node:test';
import assert from 'node:assert/strict';
import {openTeamChatRegistry} from '../console/team-chat-registry.mjs';
import {createTeamChatEnrollment} from '../console/team-chat-enrollment.mjs';
test('employee chat enrollment remains pending and project scoped',async()=>{
 const registry=openTeamChatRegistry(':memory:');
 try{
  const providerProjectId='g-p-'+'a'.repeat(32);
  registry.registerProject({projectKey:'alpha',alias:'alpha',providerProjectId,projectName:'Alpha'});
  const member={role:'lead',generation:0,state:'unbound',task_id:null,session_key:null};
  const enrollment=createTeamChatEnrollment({registry,members:{get:(p,id)=>{assert.equal(p,'alpha');assert.equal(id,'member1');return member;}},execution:{active:()=>false},authorizeProject:async p=>p==='alpha',clock:()=>Date.UTC(2026,11,18)});
  const input={memberId:'member1',expectedGeneration:0,url:'https://chatgpt.com/g/'+providerProjectId+'/c/12345678-1234-1234-1234-123456789abc'};
  await assert.rejects(()=>enrollment.prepare('other',input),/project_not_authorized/);
  await assert.rejects(()=>enrollment.prepare('alpha',{...input,expectedGeneration:1}),/employee_not_ready/);
  await assert.rejects(()=>enrollment.prepare('alpha',{...input,url:input.url.replace(providerProjectId,'g-p-'+'b'.repeat(32))}),/chat_project_mismatch/);
  const first=await enrollment.prepare('alpha',input);
  assert.equal(first.state,'pending_verification');
  assert.equal(first.authorizationVerified,false);
  assert.equal(first.generation,1);
  assert.deepEqual(await enrollment.prepare('alpha',input),first);
  assert.equal((await enrollment.list('alpha')).length,1);
  assert.equal(member.state,'unbound');
  await assert.rejects(()=>enrollment.list('other'),/project_not_authorized/);
  member.state='working';
  await assert.rejects(()=>enrollment.prepare('alpha',input),/employee_not_ready/);
 }finally{registry.close();}
});
