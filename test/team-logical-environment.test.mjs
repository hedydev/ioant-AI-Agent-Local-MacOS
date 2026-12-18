import test from 'node:test';
import assert from 'node:assert/strict';
import {openTeamLogicalEnvironment} from '../console/team-logical-environment.mjs';
test('logical environment is scoped and frozen without granting file access',()=>{
 const env=openTeamLogicalEnvironment(':memory:');
 const scope={projectKey:'p',dispatchId:'d',taskId:'t',memberId:'m',generation:1};
 try{
 const proof=env.acquire(scope);
 assert.equal(proof.path,undefined);
 assert.equal(env.verify(scope,proof),true);
 assert.equal(env.verify({...scope,generation:2},proof),false);
 assert.equal(env.freeze({...scope,memberId:'other'}),false);
 assert.equal(env.freeze(scope),true);
 assert.equal(env.freeze(scope),true);
 assert.equal(env.verify(scope,proof),false);
 assert.throws(()=>env.acquire(scope),/conflict/);
 }finally{env.close();}
});
