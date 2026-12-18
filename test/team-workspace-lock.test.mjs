import test from 'node:test';
import assert from 'node:assert/strict';
import {createTeamWorkspaceLock} from '../console/team-workspace-lock.mjs';
test('workspace lock rejects overlap and releases on failure',async()=>{
 const lock=createTeamWorkspaceLock(),s={projectKey:'p',workspaceId:'w',memberId:'m',generation:1,dispatchId:'d'};
 let release;const gate=new Promise(r=>{release=r;});
 const job=lock.withWriteLease(s,async()=>{assert.equal(lock.assertHeld(s),true);assert.equal(lock.assertHeld({...s,generation:2}),false);await gate;throw Error('fixture');});
 assert.equal(lock.isBusy(s),true);
 assert.equal(lock.assertHeld(s),false);
 await assert.rejects(lock.withWriteLease(s,async()=>{}),/workspace_busy/);
 await lock.withWriteLease({...s,workspaceId:'other'},async()=>{});
 release();await assert.rejects(job,/fixture/);
 assert.equal(lock.isBusy(s),false);
 await lock.withWriteLease(s,async()=>assert.equal(lock.assertHeld(s),true));
});
