import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openTeamDeliveryPipeline} from '../console/team-delivery-pipeline.mjs';

const base='a'.repeat(40), first='b'.repeat(40), fixed='c'.repeat(40);
const input={id:'req',requestRevision:3,version:2,phaseId:'classic',targetId:'snake',baseCommit:base,confirm:true};
const now=10000;
const verified=(r,props={})=>({verified:true,operationId:r.operationId,projectKey:r.projectKey,targetId:r.targetId,step:r.step,outcome:'passed',...props});
const ready=r=>verified(r,{commit:r.candidate,httpVerified:true,url:'http://127.0.0.1:18546/',expiresAt:now+1000});

test('one confirmation carries a bounded repair, exact-commit verification, and verified local preview',async t=>{
 const starts=[], examined=[];
 const p=openTeamDeliveryPipeline(':memory:',{authorize:r=>r.phaseId==='classic',
  start:r=>starts.push(r.step),clock:()=>now,inspect:r=>{
   examined.push(r.step);
   if(r.step==='implement')return verified(r,{baseCommit:base,commit:first});
   if(r.step==='repair')return verified(r,{baseCommit:first,commit:fixed});
   if(r.step==='verify')return r.candidate===first?verified(r,{outcome:'failed',commit:first,testsPassed:30,testsFailed:1}):
    verified(r,{commit:fixed,testsPassed:31,testsFailed:0,browserVerified:true});
   return ready(r);
  }});
 t.after(()=>p.close());
 await assert.rejects(p.enqueue('lab',{...input,confirm:false}),/approval_required/);
 await p.enqueue('lab',input);
 await assert.rejects(p.enqueue('lab',{...input,version:3}),/scope_conflict/);
 const r=await p.tick('lab','req');
 assert.deepEqual(starts,['implement','verify','repair','verify','preview']);
 assert.deepEqual(examined,starts);
 assert.deepEqual([r.state,r.candidate,r.testsPassed,r.url],['ready',fixed,31,'http://127.0.0.1:18546/']);
 assert.equal((await p.tick('lab','req')).state,'ready');
 assert.equal(starts.length,5);
});

test('after interrupted launch, restart observes the same ID without replaying or accepting a stale receipt',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'team-delivery-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const file=join(dir,'pipeline.sqlite'), launched=[];
 const adapter={authorize:()=>true,clock:()=>now,start:r=>{launched.push(r.operationId);throw Error('lost reply');},inspect:()=>null};
 let p=openTeamDeliveryPipeline(file,adapter);
 const entry=await p.enqueue('lab',input);
 assert.equal((await p.tick('lab','req')).state,'observing');p.close();
 let seen=0;
 p=openTeamDeliveryPipeline(file,{...adapter,start:r=>launched.push(r.operationId),inspect:r=>{
  if(r.step==='verify')return null;
  assert.equal(r.operationId,entry.operationId);seen++;
  return verified(r,{baseCommit:base,commit:first,operationId:seen===1?'wrong':r.operationId});
 }});
 t.after(()=>p.close());
 assert.equal((await p.tick('lab','req')).step,'implement');
 assert.deepEqual(launched,[entry.operationId]);
 assert.equal((await p.tick('lab','req')).step,'verify');
 assert.equal(launched.length,2);
});

test('scope revocation stops work; unverified tests and public preview cannot complete a delivery',async t=>{
 let authorized=true,mode='bad-test';
 const p=openTeamDeliveryPipeline(':memory:',{authorize:()=>authorized,clock:()=>now,start:()=>{},inspect:r=>{
  if(r.step==='implement')return verified(r,{baseCommit:base,commit:first});
  if(r.step==='verify')return verified(r,{commit:mode==='bad-test'?fixed:first,testsPassed:31,testsFailed:0,browserVerified:true});
  return mode==='public'?{...ready(r),url:'https://example.com/'}:ready(r);
 }});
 t.after(()=>p.close());
 await p.enqueue('lab',input);authorized=false;
 assert.equal((await p.tick('lab','req')).state,'planned');authorized=true;
 assert.equal((await p.tick('lab','req')).step,'verify');
 mode='public';
 const r=await p.tick('lab','req');assert.equal(r.step,'preview');assert.equal(r.state,'observing');
 mode='local';
 assert.equal((await p.tick('lab','req')).state,'ready');
});
