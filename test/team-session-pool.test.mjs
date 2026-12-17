import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openSessionPool} from '../console/team-session-pool.mjs';

const clearance={authorizationCleared:true,contextCleared:true,providerVerified:true};
test('session lifecycle requires clearance and reconciled release',async t=>{
 const root=await mkdtemp(join(tmpdir(),'openclaw-pool-'));
 t.after(()=>rm(root,{recursive:true,force:true}));
 const pool=openSessionPool(join(root,'pool.sqlite'));
 try{
  const s=pool.register({provider:'chatgpt',externalKey:'chat-a'});
  assert.equal(s.state,'quarantined');
  assert.throws(()=>pool.allocate(s.id,{projectKey:'p',memberId:'m',expectedGeneration:0}),/session_unavailable/);
  assert.throws(()=>pool.markClean(s.id,{expectedGeneration:0}),/session_clearance_required/);
  pool.markClean(s.id,{...clearance,expectedGeneration:0});
  const a=pool.allocate(s.id,{projectKey:'p',memberId:'m',expectedGeneration:0});
  assert.equal(a.generation,1);
  assert.throws(()=>pool.allocate(s.id,{projectKey:'other',memberId:'m',expectedGeneration:1}),/session_unavailable/);
  assert.throws(()=>pool.release(s.id,{projectKey:'other',memberId:'m',expectedGeneration:1,workReconciled:true}),/stale_assignment/);
  assert.throws(()=>pool.release(s.id,{projectKey:'p',memberId:'m',expectedGeneration:1}),/handoff_required/);
  const released=pool.release(s.id,{projectKey:'p',memberId:'m',expectedGeneration:1,workReconciled:true});
  assert.equal(released.state,'quarantined');
  assert.equal(released.generation,2);
  assert.throws(()=>pool.markClean(s.id,{...clearance,expectedGeneration:1}),/stale_generation/);
  pool.markClean(s.id,{...clearance,expectedGeneration:2});
  assert.equal(pool.allocate(s.id,{projectKey:'other',memberId:'n',expectedGeneration:2}).generation,3);
 }finally{pool.close();}
});
test('session allocation persists and duplicate assignments are rejected across connections',async t=>{
 const root=await mkdtemp(join(tmpdir(),'openclaw-pool-'));
 t.after(()=>rm(root,{recursive:true,force:true}));
 const file=join(root,'pool.sqlite');
 const a=openSessionPool(file),b=openSessionPool(file);
 try{
  const s=a.register({provider:'local',externalKey:'one'});
  const s2=a.register({provider:'local',externalKey:'two'});
  assert.throws(()=>b.register({provider:'local',externalKey:'one'}));
  for(const x of [s,s2])a.markClean(x.id,{...clearance,expectedGeneration:0});
  a.allocate(s.id,{projectKey:'p',memberId:'m',expectedGeneration:0});
  assert.equal(b.get(s.id).state,'allocated');
  assert.throws(()=>b.allocate(s.id,{projectKey:'q',memberId:'n',expectedGeneration:0}),/stale_generation/);
  assert.throws(()=>b.allocate(s2.id,{projectKey:'p',memberId:'m',expectedGeneration:0}));
  assert.equal(a.get(s2.id).state,'idle');
 }finally{a.close();b.close();}
});
