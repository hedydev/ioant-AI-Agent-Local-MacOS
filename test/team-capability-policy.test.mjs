import test from 'node:test';
import assert from 'node:assert/strict';
import {createTeamCapabilityPolicy} from '../console/team-capability-policy.mjs';
import {createTeamToolRouter} from '../console/team-tool-router.mjs';
test('role policy blocks unauthorized tool and stale generation',async()=>{
 const scope={projectKey:'p',memberId:'m',generation:1,dispatchId:'d',workspaceId:'w'};
 const lease={...scope,taskId:'t'};
 const member={role:'developer',generation:1,dispatch_id:'d',task_id:'t',state:'working'};
 const profile={projectKey:'p',role:'developer',revision:1,requestedCapabilities:['source.read','source.write']};
 const policy=createTeamCapabilityPolicy({members:{get:()=>member},profiles:{get:()=>profile},resolveGrants:async()=>({projectAllowed:['source.read','source.write'],taskAllowed:['source.read'],sessionAllowed:['source.read','source.write']})});
 let writes=0;
 const router=createTeamToolRouter({authorize:async()=>lease,authorizeCapability:policy,source:{read:async()=> 'ok'},patch:async()=>++writes});
 assert.equal(await router.execute({},'source_read',{scope}),'ok');
 await assert.rejects(router.execute({},'source_patch',{scope}),/capability_denied/);
 assert.equal(writes,0);
 member.generation=2;
 await assert.rejects(router.execute({},'source_read',{scope}),/capability_denied/);
});
