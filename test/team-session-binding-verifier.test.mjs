import test from 'node:test';
import assert from 'node:assert/strict';
import {createTeamSessionBindingVerifier} from '../console/team-session-binding-verifier.mjs';
test('binding requires exact independently verified evidence',async()=>{
 let row={generation:0,session_key:null,state:'unbound',task_id:null},shared=false;
 const verify=createTeamSessionBindingVerifier({members:{get:()=>row},resolveEvidence:async s=>({...s,verified:true,authorized:true,shared})});
 const scope={projectKey:'p',memberId:'m',sessionKey:'s',expectedGeneration:0};
 assert.equal(await verify(scope),true);
 shared=true;assert.equal(await verify(scope),false);
 shared=false;row={...row,generation:1,session_key:'s',state:'idle'};
 assert.equal(await verify(scope),false);
 assert.equal(await verify({projectKey:'p',memberId:'m',sessionKey:'s',generation:1}),true);
 assert.equal(await verify({projectKey:'p',memberId:'m',sessionKey:'wrong',generation:1}),false);
});
