import test from 'node:test';
import assert from 'node:assert/strict';
import {openTeamQAPlans} from '../console/team-qa-plans.mjs';
test('QA plans are immutable and isolated by project and task',()=>{
 const store=openTeamQAPlans(':memory:');
 try{
 const plan={projectKey:'p',taskId:'t',id:'unit',commit:'a'.repeat(40),command:'npm test'};
 const saved=store.register(plan);
 assert.deepEqual(store.register(plan),saved);
 assert.deepEqual(store.resolve(plan,'unit'),saved);
 assert.equal(store.resolve({...plan,projectKey:'other'},'unit'),null);
 assert.equal(store.resolve({...plan,taskId:'other'},'unit'),null);
 assert.throws(()=>store.register({...plan,command:'true'}),/conflict/);
 assert.throws(()=>store.register({...plan,timeoutSeconds:0}),/invalid/);
 }finally{store.close();}
});
