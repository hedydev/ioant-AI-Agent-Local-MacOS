import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openShellReceipts} from '../integrations/chatgpt-openclaw/shell-receipts.mjs';

test('durable receipts preserve identity and unsettled state across reopen',async t=>{
 const root=await mkdtemp(join(tmpdir(),'openclaw-receipts-'));
 t.after(()=>rm(root,{recursive:true,force:true}));
 const file=join(root,'jobs.sqlite');
 const a={id:'a',projectKey:'p',state:'queued',createdAt:1};
 let db=openShellReceipts(file);
 try{
  db.admit(a);
  assert.throws(()=>db.admit({...a,projectKey:'other'}),/duplicate_job/);
  assert.throws(()=>db.result('other','a'),/job_not_found/);
  assert.throws(()=>db.update({...a,state:'succeeded'}),/invalid_receipt_transition/);
  db.update({...a,state:'running',startedAt:2});
 }finally{db.close();}
 db=openShellReceipts(file);
 try{
  assert.equal(db.result('p','a').state,'running');
  assert.equal(db.unsettled().length,1);
  db.update({...a,state:'succeeded',finishedAt:3,result:{ok:true,exitCode:0,processGroupAbsent:true,stdout:'not persisted',env:{secret:'not persisted'}}});
  assert.equal(db.archived('p','a'),true);
  assert.equal(db.unsettled().length,0);
  assert.equal(db.result('p','a').result.stdout,undefined);
  assert.equal(db.result('p','a').result.env,undefined);
  assert.throws(()=>db.update({...a,state:'running'}),/invalid_receipt_transition/);
  assert.throws(()=>db.admit(a),/duplicate_job/);
 }finally{db.close();}
});

test('uncertain receipts survive and cannot be treated as archived',async t=>{
 const root=await mkdtemp(join(tmpdir(),'openclaw-receipts-'));
 t.after(()=>rm(root,{recursive:true,force:true}));
 const db=openShellReceipts(join(root,'jobs.sqlite'));
 try{
  const a={id:'a',projectKey:'p',state:'queued'};
  db.admit(a);db.update({...a,state:'running'});db.update({...a,state:'inconclusive'});
  assert.equal(db.archived('p','a'),false);
  assert.equal(db.unsettled()[0].state,'inconclusive');
  assert.throws(()=>db.update({...a,state:'succeeded'}),/invalid_receipt_transition/);
 }finally{db.close();}
});
