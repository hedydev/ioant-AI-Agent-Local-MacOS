import test from 'node:test';
import assert from 'node:assert/strict';
import {planTeamProvisioning} from '../console/team-provisioning.mjs';

const base={projectKey:'project-a',size:3,provider:'chatgpt'};
test('new team has one lead and falls back to manual binding',()=>{
 const p=planTeamProvisioning(base);
 assert.deepEqual(p.steps.map(s=>s.role),['lead','developer','developer']);
 assert.ok(p.steps.every(s=>s.action==='manual_bind'));
 assert.equal(p.requiresExecution,true);
});
test('automatic creation requires supported and authorized provider',()=>{
 for(const capabilities of [{create:true},{authorized:true},{}]){
  assert.ok(planTeamProvisioning({...base,capabilities}).steps.every(s=>s.action==='manual_bind'));
 }
 assert.ok(planTeamProvisioning({...base,capabilities:{create:true,authorized:true}}).steps.every(s=>s.action==='create_session'));
});
test('reuse only clean idle unassigned sessions once',()=>{
 const clean={id:'clean',provider:'chatgpt',state:'idle',authorizationCleared:true,contextCleared:true};
 const sessions=[clean,clean,{...clean,id:'busy',state:'busy'},{...clean,id:'assigned',projectKey:'other'},{...clean,id:'dirty',contextCleared:false},{...clean,id:'wrong',provider:'local'}];
 const p=planTeamProvisioning({...base,sessions,capabilities:{reuse:true}});
 assert.deepEqual(p.steps.map(s=>s.action),['reuse_session','manual_bind','manual_bind']);
 assert.equal(p.steps[0].sessionId,'clean');
});
test('existing members retained and unsafe downsizing rejected',()=>{
 const members=[{id:'lead',project_key:'project-a',role:'lead',state:'idle',session_key:'s1'},{id:'dev',project_key:'project-a',role:'developer',state:'unbound',task_id:null},{id:'other',project_key:'project-b',role:'lead'}];
 const p=planTeamProvisioning({...base,members});
 assert.equal(p.existingCount,2);
 assert.equal(p.steps[0].memberId,'dev');
 assert.equal(p.steps[1].role,'developer');
 assert.equal(p.steps[1].createMember,true);
 assert.throws(()=>planTeamProvisioning({...base,size:2,members:[...members,{project_key:'project-a',role:'developer'}]}),/team_resize_requires_review/);
});
test('manual mode never automatically allocates sessions',()=>{
 const p=planTeamProvisioning({...base,mode:'manual',capabilities:{reuse:true,create:true,authorized:true}});
 assert.ok(p.steps.every(s=>s.action==='manual_bind'));
});
