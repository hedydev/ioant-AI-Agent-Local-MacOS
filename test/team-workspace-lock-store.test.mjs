import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openTeamWorkspaceLockStore} from '../console/team-workspace-lock-store.mjs';
test('durable lock survives owner connection closure and rejects stale token',()=>{
 const dir=mkdtempSync(join(tmpdir(),'team-lock-')),file=join(dir,'locks.sqlite'),s={projectKey:'p',workspaceId:'w'};
 const a=openTeamWorkspaceLockStore(file),b=openTeamWorkspaceLockStore(file);
 try{
 const token=a.acquire(s,'owner-a');
 assert.throws(()=>b.acquire(s,'owner-b'),/workspace_busy/);
 assert.equal(b.release(s,'wrong'),false);
 a.close();
 assert.throws(()=>b.acquire(s,'owner-b'),/workspace_busy/);
 assert.equal(b.held(s,token),true);
 assert.equal(b.release(s,token),true);
 const next=b.acquire(s,'owner-b');
 assert.equal(b.release(s,token),false);
 assert.equal(b.release(s,next),true);
 }finally{b.close();rmSync(dir,{recursive:true,force:true});}
});
