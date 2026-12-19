import test from 'node:test';
import assert from 'node:assert/strict';
import {openTeamBehaviorLog} from '../console/team-behavior-log.mjs';
import {createTeamShellService} from '../console/team-shell-service.mjs';

test('log keeps project scope, normalized operation and typed details; strips bodies and commands',()=>{
 const b=openTeamBehaviorLog(':memory:',{clock:()=>1700000000000});
 try{
  const e={actorKind:'employee',actorId:'dev-a',action:'tool.invoke',source:'local',toolName:'project_shell',outcome:'failed',durationMs:90,exitCode:2,body:'PRIVATE CHAT',command:'SECRET COMMAND'};
  assert.equal(b.record('a',{...e,eventKey:'operation-a'}),true);
  assert.equal(b.record('a',{...e,eventKey:'operation-a'}),false);
  b.record('a',{actorKind:'employee',actorId:'lead',action:'team.lookup',source:'mcp',outcome:'completed',itemCount:3});
  b.record('b',{...e,eventKey:'operation-a'});
  const top=b.list('a',{limit:1});assert.equal(top.rows[0].itemCount,3);
  const rest=b.list('a',{before:top.next,category:'tools'});assert.equal(rest.rows.length,1);
  assert.equal(rest.rows[0].exitCode,2);assert.equal(rest.rows[0].toolName,'project_shell');
  assert.doesNotMatch(JSON.stringify(rest),/PRIVATE CHAT|SECRET COMMAND/);
  assert.equal(b.list('b').rows.length,1);assert.equal(b.list('foreign').rows.length,0);
  assert.throws(()=>b.record('a',{...e,source:'mcp'}),/invalid_behavior_event/);
 }finally{b.close();}
});
test('local shell result is reported only after the actual runner returns',async()=>{
 const events=[];
 const shell=createTeamShellService({authorize:async()=>({projectKey:'p',memberId:'dev',dispatchId:'d',path:'/tmp'}),
  guard:{withWriteLease:async(_l,f)=>f()},resolveEnforcement:async()=>({}),
  receipts:{unsettled:()=>[],admit(){},update(){}},
  runShell:async()=>({ok:false,processGroupAbsent:true,exitCode:3,stdout:'private'}),
  onLocalTool:(s,e)=>events.push([s.memberId,e])});
 await shell.submit({}, {id:'only',scope:{},command:'private command'});
 for(let i=0;i<20&&!events.length;i++)await new Promise(r=>setTimeout(r,10));
 assert.equal(events.length,1);assert.equal(events[0][0],'dev');assert.equal(events[0][1].exitCode,3);
 assert.equal(events[0][1].outcome,'failed');
 assert.doesNotMatch(JSON.stringify(events),/private/);
});

import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openTeamService} from '../console/team-service.mjs';
import {createTeamOperator} from '../console/team-operator.mjs';
test('authenticated employee MCP directory call is visible in the authorized log and lobby projection',async t=>{
 const temp=mkdtempSync(join(tmpdir(),'behavior-'));t.after(()=>rmSync(temp,{recursive:true,force:true}));
 const denied=async()=>{throw Error('not_supported');};
 const s=openTeamService({dataRoot:join(temp,'team'),workspaceRoot:join(temp,'work'),
  providers:new Map(),adapters:{policy:async p=>({authorized:p==='lab',paused:true}),
   resolveSession:denied,resolveRepository:denied,resolveBase:denied,acquireLeases:denied,verifyLeases:denied,
   buildContext:denied,health:async()=>[],verifyTaskEvidence:denied,withSettlementLock:denied,
   verifyAcceptance:denied,revokeTaskAccess:denied,verifyBinding:async()=>true}});
 try{
  await s.registerProjectType('lab','development');
  const m=await s.createMember('lab',{name:'QA',role:'qa'});
  const bound=await s.bindMember('lab',{memberId:m.id,sessionKey:'verified-qa',expectedGeneration:0});
  const employee=s.createBoundDevelopmentTools({identity:{projectKey:'lab',memberId:m.id,generation:bound.generation,sessionKey:'verified-qa',role:'qa'},
   verifyBinding:async()=>true,authorizePath:async()=>false});
  await assert.rejects(employee.call('openclaw_team_directory',{}, {route:{shared:true},binding:{projectKey:'lab'}}),/team_principal_unverified/);
  await employee.call('openclaw_team_directory',{}, {route:{shared:false},binding:{projectKey:'lab'}});
  const operator=createTeamOperator({service:s,authorize:async(_i,x)=>x.projectKey==='lab'});
  const {rows}=await operator({}, {action:'listBehavior',projectKey:'lab'});
  assert.equal(rows.length,1);assert.equal(rows[0].actorId,m.id);assert.equal(rows[0].source,'mcp');
  assert.equal(rows[0].toolName,'openclaw_team_directory');assert.equal(rows[0].itemCount,1);
  assert.deepEqual((await s.board('lab')).recentBehavior,rows);
  await assert.rejects(operator({}, {action:'listBehavior',projectKey:'other'}),/operator_access_denied/);
 }finally{await s.close();}
});
