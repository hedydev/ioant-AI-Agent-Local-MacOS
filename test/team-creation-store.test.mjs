import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openTeamCreationStore} from '../console/team-creation-store.mjs';
const scope={projectKey:'p',memberId:'m',generation:1,accountId:'a',projectId:'project',payloadDigest:'a'.repeat(64)};
test('creation reservation survives restart without allowing duplicate submission',()=>{
 const dir=mkdtempSync(join(tmpdir(),'team-create-'));let store;
 try{
  const file=join(dir,'journal.sqlite');store=openTeamCreationStore(file);
  const r=store.reserve(scope);
  assert.equal(store.reserve(scope).request_id,r.request_id);
  assert.throws(()=>store.reserve({...scope,payloadDigest:'b'.repeat(64)}),/scope_conflict/);
  store.transition('p',r.request_id,{expectedState:'reserved',state:'submitting',verified:true});
  store.close();store=openTeamCreationStore(file);
  assert.equal(store.reserve(scope).state,'submitting');
  assert.throws(()=>store.reserve({...scope,generation:2}),/pending_reconciliation/);
  assert.throws(()=>store.transition('p',r.request_id,{expectedState:'reserved',state:'submitting',verified:true}),/stale_creation/);
  store.transition('p',r.request_id,{expectedState:'submitting',state:'uncertain'});
  assert.throws(()=>store.transition('p',r.request_id,{expectedState:'uncertain',state:'submitting',verified:true}),/invalid_creation_transition/);
  assert.throws(()=>store.transition('p',r.request_id,{expectedState:'uncertain',state:'complete',jobId:'j',conversationId:'c'}),/verification_required/);
  const complete=store.transition('p',r.request_id,{expectedState:'uncertain',state:'complete',jobId:'j',conversationId:'c',verified:true});
  assert.equal(complete.conversation_id,'c');assert.equal(store.pending('p').length,0);
  assert.equal(store.reserve(scope).state,'complete');
 }finally{store?.close();rmSync(dir,{recursive:true,force:true});}
});
test('job identity cannot be changed after acknowledgement',()=>{
 const s=openTeamCreationStore(':memory:');
 try{const r=s.reserve(scope);s.transition('p',r.request_id,{expectedState:'reserved',state:'submitting',verified:true});
 s.transition('p',r.request_id,{expectedState:'submitting',state:'acknowledged',jobId:'j',verified:true});
 assert.throws(()=>s.transition('p',r.request_id,{expectedState:'acknowledged',state:'complete',jobId:'other',conversationId:'c',verified:true}),/job_conflict/);
 assert.throws(()=>s.get('other',r.request_id),/not_found/);
 }finally{s.close();}
});
