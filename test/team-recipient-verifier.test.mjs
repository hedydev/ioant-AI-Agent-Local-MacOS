import test from 'node:test';
import assert from 'node:assert/strict';
import {createTeamRecipientVerifier} from '../console/team-recipient-verifier.mjs';
test('recipient proof must match authoritative current session',async()=>{
 let row={generation:1,session_key:'s',state:'idle'},key='s',replace=false;
 const verify=createTeamRecipientVerifier({members:{get:()=>row},resolveRecipient:async()=>{if(replace)row={...row,generation:2};return {verified:true,projectKey:'p',id:'m',generation:1,sessionKey:key,responseIdle:true};}});
 assert.equal((await verify('p','m')).verified,true);
 key='wrong';assert.equal(await verify('p','m'),null);
 key='s';replace=true;assert.equal(await verify('p','m'),null);
});
