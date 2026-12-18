import test from 'node:test';
import assert from 'node:assert/strict';
import {createTeamExecutionEnvironments} from '../console/team-execution-environment.mjs';
test('non Git environment does not fall back to Git',async()=>{
 let kind='research',gitCalls=0;
 const research={acquire:async s=>({id:s.dispatchId}),verify:async(s,p)=>p?.id===s.dispatchId,freeze:async()=>true};
 const git={...research,acquire:async()=>{gitCalls++;return {};}};
 const env=createTeamExecutionEnvironments({adapters:new Map([['research',research],['git',git]]),resolveKind:async()=>kind});
 const scope={dispatchId:'d'};
 const proof=await env.acquire(scope);
 assert.equal(proof.kind,'research');
 assert.equal(await env.verify(scope,proof),true);
 assert.equal(await env.verify({dispatchId:'other'},proof),false);
 assert.equal(await env.freeze(scope),true);
 kind='unknown';
 await assert.rejects(env.acquire(scope),/unavailable/);
 assert.equal(gitCalls,0);
});
