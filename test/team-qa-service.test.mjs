import test from 'node:test';
import assert from 'node:assert/strict';
import {createTeamQAService} from '../console/team-qa-service.mjs';
test('QA service refuses mismatched commands and dirty execution',async()=>{
 const lease={projectKey:'p',taskId:'t',dispatchId:'d',memberId:'m',generation:1};
 const commit='a'.repeat(40),plan={projectKey:'p',taskId:'t',command:'npm test',commit};
 const job={id:'d_j',projectKey:'p',state:'succeeded',finishedAt:1,result:{ok:true,exitCode:0,processGroupAbsent:true}};
 let evidence={verified:true,job,command:plan.command,startedCommit:commit,finishedCommit:commit,startedClean:true,finishedClean:true,exclusiveExecution:true};
 let saved=0;
 const qa=createTeamQAService({authorize:async()=>lease,resolveTestPlan:async()=>plan,verifyExecution:async()=>evidence,store:{save:r=>{saved++;return r;}}});
 const args={scope:lease,jobId:'j',testPlanId:'test'};
 assert.equal((await qa.collect('trusted',args)).decision,'passed');
 evidence={...evidence,command:'true'};
 await assert.rejects(qa.collect('trusted',args),/unverified/);
 evidence={...evidence,command:plan.command,startedClean:false};
 await assert.rejects(qa.collect('trusted',args),/unverified/);
 assert.equal(saved,1);
});
