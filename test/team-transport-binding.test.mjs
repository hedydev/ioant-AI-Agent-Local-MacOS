import test from 'node:test';
import assert from 'node:assert/strict';
import {createTeamTransportBinding} from '../console/team-transport-binding.mjs';
test('dedicated transport identity cannot be forged by tool arguments',async()=>{
 let allowed=true;
 const identity={projectKey:'p',memberId:'m',sessionKey:'s',generation:1};
 const b=createTeamTransportBinding({identity,projectKey:'p',verifyBinding:async()=>allowed});
 const context={binding:{projectKey:'p'},route:{shared:false}};
 const principal=await b.resolvePrincipal(context);
 assert.ok(principal);
 assert.deepEqual(await b.resolveIdentity(principal),{...identity,verified:true});
 assert.equal(await b.resolveIdentity({...principal}),null);
 assert.equal(await b.resolvePrincipal({...context,route:{shared:true}}),null);
 assert.equal(await b.resolvePrincipal({...context,binding:{projectKey:'other'}}),null);
 allowed=false;
 assert.equal(await b.resolveIdentity(principal),null);
 assert.equal(await b.resolvePrincipal(context),null);
});
