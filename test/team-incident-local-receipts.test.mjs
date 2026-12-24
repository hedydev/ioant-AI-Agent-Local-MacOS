import test from 'node:test';
import assert from 'node:assert/strict';
import {openTeamDispatchStore} from '../console/team-dispatch-store.mjs';
import {openEmployeeExecution} from '../console/team-employee-execution.mjs';
import {createIncidentLocalReceiptReader} from '../console/team-incident-local-receipts.mjs';
import {openSecretaryIncidents,createSecretaryIncidentWatch} from '../console/team-secretary-incident-watch.mjs';
const p='lab',m='dev',g=1;
test('exact original dispatch resolved by native scheduler clears historical incident without a send',async t=>{
 const d=openTeamDispatchStore(':memory:'),incidents=openSecretaryIncidents(':memory:');
 const r=d.reserve({projectKey:p,taskId:'task',memberId:m,generation:g,taskRevision:1});
 d.transition(p,r.id,{expectedState:'reserved',state:'sending',generation:g,verified:true});
 d.transition(p,r.id,{expectedState:'sending',state:'uncertain',generation:g});
 const incident=incidents.observe(p,m,g,{source:'dispatch',code:'dispatch_receipt_unverified',reference:r.id});
 const reader=createIncidentLocalReceiptReader({dispatches:d});
 const w=createSecretaryIncidentWatch({projects:[p],enabled:async()=>true,members:()=>[],recovery:()=>null,incidents,readLocalReceipt:reader,reconcileOriginal:async()=>assert.fail('must not query provider')});
 t.after(async()=>{await w.close();incidents.close();d.close();});
 await w.poll();assert.equal(incidents.list(p).rows[0].state,'open');assert.equal(incidents.list(p).rows[0].checked_at,null);
 d.transition(p,r.id,{expectedState:'uncertain',state:'acknowledged',generation:g,verified:true});
 await w.poll();assert.equal(incidents.list(p).rows.find(x=>x.id===incident.id).state,'receipt_verified');
 assert.equal(d.get(p,r.id).state,'acknowledged');
 assert.equal(await reader(p,{...incident,member:'other'}),null);
 assert.equal(await reader(p,{...incident,generation:2}),null);
 assert.equal(await reader('other',incident),null);
});
test('local execution requires exact completed task or message lane, never settled instruction/handoff',async t=>{
 const ex=openEmployeeExecution(':memory:');t.after(()=>ex.close());
 const read=createIncidentLocalReceiptReader({execution:ex});
 for(const kind of ['task','message','instruction','handoff']){
  const r=ex.reserve({projectKey:p,memberId:m,generation:g,kind,workKey:kind+':one'});
  ex.transition(p,r.id,{generation:g,expectedState:'reserved',state:'running',verified:true});
  ex.transition(p,r.id,{generation:g,expectedState:'running',state:'uncertain'});
  const row={project:p,member:m,generation:g,state:'open',source:'execution',code:'execution_receipt_unverified',reference:r.id};
  assert.equal(await read(p,row),null);
  ex.transition(p,r.id,{generation:g,expectedState:'uncertain',state:'settled',verified:true});
  const result=await read(p,row);
  assert.equal(result?.state??null,['task','message'].includes(kind)?'receipt_verified':null);
 }
});
test('owner and attachment durable evidence maps to exact status without upgrading employee read report',async()=>{
 let state='complete',mismatch=false;
 const read=createIncidentLocalReceiptReader({ownerWorkChat:{readIncidentReceipt:async(p,x)=>({id:x.messageId,memberId:mismatch?'wrong':x.memberId,generation:x.expectedGeneration,state})},screenshotTransfers:{readIncidentReceipt:async(p,x)=>({id:x.messageId,memberId:x.memberId,generation:x.generation,state})}});
 const row={project:p,member:m,generation:g,state:'open',reference:'original',source:'owner_work_chat',code:'message_receipt_unverified'};
 assert.equal((await read(p,row)).state,'receipt_verified');state='not_sent';assert.equal((await read(p,row)).state,'not_submitted_verified');
 mismatch=true;assert.equal(await read(p,row),null);
 const attachment={...row,source:'attachment',code:'attachment_receipt_unverified'};
 state='read_reported';assert.equal((await read(p,attachment)).state,'attachment_read_reported');
 state='synthetic_read_verified';assert.equal((await read(p,attachment)).state,'attachment_read_verified');
 state='delivered';assert.equal(await read(p,attachment),null);
});
test('bounded keyset sweep rotates pending durable checks without affecting network throttle or resolving changed policy',async t=>{
 const i=openSecretaryIncidents(':memory:');let reads=0,allow=true,settled=false,revoke=false;
 for(let n=0;n<20;n++)i.observe(p,m,g,{source:'dispatch',code:'dispatch_receipt_unverified',reference:'dispatch-'+n});
 const w=createSecretaryIncidentWatch({projects:[p],enabled:async()=>allow,members:()=>[],recovery:()=>null,incidents:i,reconcileOriginal:async()=>assert.fail('no remote read'),
 readLocalReceipt:async(p,r)=>{reads++;if(revoke)allow=false;return settled?{id:r.reference,memberId:r.member,generation:r.generation,source:r.source,state:'receipt_verified'}:null;}});
 t.after(async()=>{await w.close();i.close();});
 await w.poll();assert.equal(reads,16);assert.ok(i.list(p).rows.every(r=>r.checked_at===null));
 await w.poll();assert.equal(reads,20);
 settled=true;revoke=true;await w.poll();assert.ok(i.list(p).rows.every(r=>r.state==='open'));
 revoke=false;allow=true;await w.poll();await w.poll();await w.poll();assert.ok(i.list(p).rows.every(r=>r.state==='receipt_verified'));
});
