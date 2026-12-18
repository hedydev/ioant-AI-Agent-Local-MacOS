import test from 'node:test';
import assert from 'node:assert/strict';
import {createTeamSessionVerifier} from '../console/team-session-verifier.mjs';
test('authenticated transport identity must match current working session',async()=>{
 const scope={projectKey:'p',memberId:'m',generation:1};
 let member={generation:1,session_key:'s',state:'working'};
 const identity={...scope,sessionKey:'s',verified:true};
 const verify=createTeamSessionVerifier({members:{get:()=>member},resolveIdentity:async p=>p});
 assert.equal(await verify(identity,scope),true);
 assert.equal(await verify({...identity,projectKey:'other'},scope),false);
 assert.equal(await verify({...identity,verified:false},scope),false);
 member={...member,generation:2,session_key:'new'};
 assert.equal(await verify(identity,scope),false);
 member=null;
 assert.equal(await verify(identity,scope),false);
});
