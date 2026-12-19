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

test('invalid binding scope is rejected before evidence lookup',async()=>{
 const verify=createTeamSessionBindingVerifier({members:{get:()=>assert.fail('unexpected member lookup')},resolveEvidence:async()=>assert.fail('unexpected evidence lookup')});
 const scope={projectKey:'p',memberId:'m',sessionKey:'s',expectedGeneration:0};
 for(const patch of [{projectKey:''},{memberId:null},{sessionKey:' '},{expectedGeneration:null,generation:0},{generation:0},{expectedGeneration:-1},{expectedGeneration:Number.MAX_SAFE_INTEGER}])assert.equal(await verify({...scope,...patch}),false);
});

test('waiting employee retains its exact binding, not a stale generation or offline binding',async()=>{
 let row={generation:2,session_key:'s',state:'waiting',task_id:null};
 const verify=createTeamSessionBindingVerifier({members:{get:()=>row},
   resolveEvidence:async s=>({...s,verified:true,authorized:true,shared:false})});
 const scope={projectKey:'p',memberId:'m',sessionKey:'s',generation:2};
 assert.equal(await verify(scope),true);
 assert.equal(await verify({...scope,generation:1}),false);
 assert.equal(await verify({...scope,sessionKey:'other'}),false);
 row={...row,state:'offline'};
 assert.equal(await verify(scope),false);
});
