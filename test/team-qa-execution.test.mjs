import test from 'node:test';
import assert from 'node:assert/strict';
import {createTeamQAExecution} from '../console/team-qa-execution.mjs';
test('QA execution records only settled tests on unchanged clean commit',async()=>{
 const lease={projectKey:'p',taskId:'t',dispatchId:'d',path:'/fixture'},commit='a'.repeat(40);
 let calls=0,records=0,changed=false,settled=true;
 const execute=createTeamQAExecution({
 authorize:async()=>lease,guard:{withWriteLease:async(s,fn)=>fn(),assertExclusive:async()=>true},
 inspectWorkspace:async()=>({verified:true,commit,clean:!(changed&&calls>0)}),
 resolveTestPlan:async()=>({projectKey:'p',taskId:'t',command:'npm test',commit}),
 resolveEnforcement:async()=>({}),recordEvidence:async()=>{records++;},
 runShell:async(request)=>{assert.equal(request.command,'npm test');calls++;return {ok:true,exitCode:0,processGroupAbsent:settled};}
 });
 const args={scope:{},jobId:'j',testPlanId:'test'};
 assert.equal((await execute('trusted',args)).verified,true);
 assert.equal(records,1);
 calls=0;changed=true;
 await assert.rejects(execute('trusted',args),/workspace_changed/);
 calls=0;changed=false;settled=false;
 await assert.rejects(execute('trusted',args),/execution_unsettled/);
 assert.equal(records,1);
});
