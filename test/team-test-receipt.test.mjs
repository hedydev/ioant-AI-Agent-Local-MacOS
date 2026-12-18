import test from 'node:test';
import assert from 'node:assert/strict';
import {buildTeamTestReceipt} from '../console/team-test-receipt.mjs';
test('QA receipt binds terminal process result to exact clean commit',()=>{
 const commit='a'.repeat(40),scope={projectKey:'p',taskId:'t',dispatchId:'d',memberId:'m',generation:1};
 const job={id:'d_job',projectKey:'p',state:'succeeded',finishedAt:1,result:{ok:true,exitCode:0,processGroupAbsent:true}};
 const args={scope,commit,command:'npm test',job,verifiedCommit:commit,verifiedCleanTree:true};
 assert.equal(buildTeamTestReceipt(args).decision,'passed');
 assert.throws(()=>buildTeamTestReceipt({...args,verifiedCommit:'b'.repeat(40)}),/unverified/);
 assert.throws(()=>buildTeamTestReceipt({...args,verifiedCleanTree:false}),/unverified/);
 assert.throws(()=>buildTeamTestReceipt({...args,job:{...job,id:'other_job'}}),/unverified/);
 assert.throws(()=>buildTeamTestReceipt({...args,job:{...job,state:'inconclusive'}}),/unverified/);
 assert.equal(buildTeamTestReceipt({...args,job:{...job,state:'failed',result:{...job.result,ok:false,exitCode:1}}}).decision,'failed');
});
