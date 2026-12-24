import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openSecretaryIncidents,createSecretaryIncidentWatch} from '../console/team-secretary-incident-watch.mjs';

test('persistent BR incidents, scoped opt-in, exact immutable receipt only, throttled and deduplicated',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'br08-incident-')),file=join(dir,'incidents.sqlite');
 let time=1000000,enabled=false,generation=1,reads=0,receipt='uncertain',bad=false;
 let incidents=openSecretaryIncidents(file,{now:()=>time});
 const m=()=>({id:'member',generation,session_key:'fixture',state:'working'});
 const findings=[{code:'message_receipt_unverified',source:'owner_work_chat',reference:'message'},{code:'dispatch_receipt_unverified',source:'dispatch',reference:'dispatch'}];
 const watch=()=>createSecretaryIncidentWatch({projects:['lab'],enabled:async p=>p==='lab'&&enabled,members:p=>{assert.equal(p,'lab');return [m()];},
  recovery:(p,member)=>({projectKey:p,memberId:member.id,generation:member.generation,findings}),incidents,
  reconcileOriginal:async(p,id,g,ref)=>{reads++;assert.deepEqual([p,id,g,ref],['lab','member',generation,'message']);return {id:bad?'wrong':ref,memberId:id,generation:g,state:receipt};},now:()=>time});
 let w=watch();t.after(async()=>{await w.close();incidents.close();rmSync(dir,{recursive:true,force:true});});
 await w.poll();assert.equal(reads,0);assert.deepEqual(incidents.list('lab').rows,[]);
 enabled=true;await Promise.all([w.poll(),w.poll(),w.poll()]);
 assert.equal(reads,1);assert.equal(incidents.list('lab').rows.length,2);
 await w.poll();assert.equal(reads,1);
 await w.close();incidents.close();incidents=openSecretaryIncidents(file,{now:()=>time});w=watch();
 await w.poll();assert.equal(reads,1);assert.equal(incidents.list('lab').rows.length,2);
 time+=60000;receipt='complete';bad=true;await w.poll();assert.equal(reads,2);
 assert.equal(incidents.list('lab').rows.find(x=>x.source==='owner_work_chat').state,'open');
 time+=60000;bad=false;await w.poll();assert.equal(reads,3);
 assert.equal(incidents.list('lab').rows.find(x=>x.source==='owner_work_chat').state,'receipt_verified');
 assert.equal(incidents.list('lab').rows.find(x=>x.source==='dispatch').state,'open');
 generation=2;await w.poll();assert.equal(reads,4);assert.equal(incidents.list('lab').rows.length,4);
 assert.deepEqual(incidents.list('private').rows,[]);
 enabled=false;time+=60000;await w.poll();assert.equal(reads,4);
});

test('read failure preserves uncertainty and changing project policy halts observation',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'br08-scope-')),i=openSecretaryIncidents(join(dir,'incidents.sqlite'));
 let allow=true,reads=0;
 const w=createSecretaryIncidentWatch({projects:['lab','other'],enabled:async p=>p==='lab'&&allow,
  members:p=>{assert.equal(p,'lab');return [{id:'m',generation:1,session_key:'fixture',state:'idle'}];},
  recovery:(p,m)=>({projectKey:p,memberId:m.id,generation:1,findings:[{code:'message_receipt_unverified',source:'owner_work_chat',reference:'x'}]}),
  incidents:i,reconcileOriginal:async()=>{reads++;throw Error('network disconnected');}});
 t.after(async()=>{await w.close();i.close();rmSync(dir,{recursive:true,force:true});});
 await w.poll();assert.equal(reads,1);assert.equal(i.list('lab').rows[0].state,'open');
 await w.poll();assert.equal(reads,1);assert.equal(i.list('other').scan,null);
 allow=false;await w.poll();assert.equal(reads,1);
});

test('node faults can recover and recur, and unknown is not recovery',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'br08-node-')),i=openSecretaryIncidents(join(dir,'incidents.sqlite'));
 let state='unreachable',generation=1,enabled=true;
 const w=createSecretaryIncidentWatch({projects:['lab'],enabled:async()=>enabled,members:()=>[],recovery:()=>null,incidents:i,
  observeNodes:async()=>[{memberId:'m',generation,nodeId:'m1',state}],reconcileOriginal:async()=>assert.fail('no receipt query')});
 t.after(async()=>{await w.close();i.close();rmSync(dir,{recursive:true,force:true});});
 await w.poll();assert.equal(i.list('lab').rows[0].state,'open');
 state='unknown';await w.poll();assert.equal(i.list('lab').rows[0].state,'open');
 generation=2;state='verified';await w.poll();assert.equal(i.list('lab').rows[0].state,'open');
 generation=1;await w.poll();assert.equal(i.list('lab').rows[0].state,'node_recovered');
 state='not_ready';await w.poll();assert.equal(i.list('lab').rows[0].state,'open');assert.equal(i.list('lab').rows.length,1);
 enabled=false;state='verified';await w.poll();assert.equal(i.list('lab').rows[0].state,'open');
});

test('employee-to-employee message lane independently reconciles the original request, no resending',async t=>{
 let read=0,now=100000;const dir=mkdtempSync(join(tmpdir(),'br08-dialogue-')),i=openSecretaryIncidents(join(dir,'incidents.sqlite'),{now:()=>now});
 const w=createSecretaryIncidentWatch({projects:['lab'],enabled:async()=>true,now:()=>now,
  members:()=>[{id:'m',generation:1,state:'working',session_key:'fixture'}],
  recovery:()=>({projectKey:'lab',memberId:'m',generation:1,findings:[{source:'execution',code:'execution_receipt_unverified',reference:'lane'}]}),
  incidents:i,canCheckEmployee:()=>true,reconcileOriginal:async()=>assert.fail('not an owner chat'),
  reconcileEmployee:async(p,m,g,ref)=>{read++;assert.deepEqual([p,m,g,ref],['lab','m',1,'lane']);return {id:ref,memberId:'m',generation:1,state:read===1?'uncertain':'complete'};}});
 t.after(async()=>{await w.close();i.close();rmSync(dir,{recursive:true,force:true});});
 await w.poll();assert.equal(read,1);assert.equal(i.list('lab').rows[0].state,'open');
 await w.poll();assert.equal(read,1);now+=60000;await w.poll();assert.equal(read,2);assert.equal(i.list('lab').rows[0].state,'receipt_verified');
 now+=60000;await w.poll();assert.equal(read,2);
});

test('old screenshot receipts are polled without reopening submission and reports are not independent verification',async t=>{
 let now=100000,reads=0;const dir=mkdtempSync(join(tmpdir(),'br08-attachment-')),i=openSecretaryIncidents(join(dir,'incidents.sqlite'),{now:()=>now});
 const w=createSecretaryIncidentWatch({projects:['lab'],enabled:async()=>true,now:()=>now,members:()=>[],recovery:()=>null,incidents:i,
  attachmentCandidates:()=>[{memberId:'dev',generation:1,messageId:'image-msg'}],
  reconcileOriginal:async()=>assert.fail('not an owner chat'),
  reconcileAttachment:async(p,m,g,ref)=>{reads++;assert.deepEqual([p,m,g,ref],['lab','dev',1,'image-msg']);return {id:ref,memberId:m,generation:g,state:reads===1?'delivered':'read_reported'};}});
 t.after(async()=>{await w.close();i.close();rmSync(dir,{recursive:true,force:true});});
 await w.poll();assert.equal(i.list('lab').rows[0].state,'open');assert.equal(reads,1);
 now+=60000;await w.poll();assert.equal(i.list('lab').rows[0].state,'attachment_read_reported');assert.equal(reads,2);
 now+=60000;await w.poll();assert.equal(reads,2);
});

test('two exact missing observations, unknown resets confidence; changed binding cannot borrow evidence',async t=>{
 let time=100000,probe=0,state='missing',binding='a'.repeat(64),mismatch=false;
 const dir=mkdtempSync(join(tmpdir(),'br08-handoff-')),i=openSecretaryIncidents(join(dir,'incident.sqlite'),{now:()=>time});
 const w=createSecretaryIncidentWatch({projects:['lab'],enabled:async()=>true,now:()=>time,members:()=>[],recovery:()=>null,incidents:i,
  conversationCandidates:()=>[{memberId:'dev',generation:1,nodeId:'m1',binding}],
  checkConversation:async(p,x)=>{probe++;return {...x,binding:mismatch?'f'.repeat(64):x.binding,state,handoff:'review_handoff'};},reconcileOriginal:async()=>assert.fail('no send')});
 t.after(async()=>{await w.close();i.close();rmSync(dir,{recursive:true,force:true});});
 await w.poll();assert.equal(i.list('lab').chatDiagnostics[0].missing_count,1);assert.equal(i.list('lab').chatDiagnostics[0].handoff,'not_applicable');
 await w.poll();assert.equal(probe,1);time+=120000;await w.poll();assert.equal(i.list('lab').chatDiagnostics[0].missing_count,2);assert.equal(i.list('lab').chatDiagnostics[0].handoff,'review_handoff');
 time+=120000;state='unverified';await w.poll();assert.equal(i.list('lab').chatDiagnostics[0].missing_count,0);
 time+=120000;binding='b'.repeat(64);state='missing';await w.poll();assert.equal(i.list('lab').chatDiagnostics[0].missing_count,1);
 time+=120000;mismatch=true;await w.poll();assert.equal(i.list('lab').chatDiagnostics[0].missing_count,1);
});

test('ordinary Bridge transport incident never clears legacy account fault or grants handoff',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'br08-ordinary-node-')),i=openSecretaryIncidents(join(dir,'incidents.sqlite'));
 const nodeId='ordinary-'+'a'.repeat(16);let bridge='disconnected',legacy='unreachable',complete=true;
 const w=createSecretaryIncidentWatch({projects:['lab'],enabled:async()=>true,members:()=>[],recovery:()=>null,incidents:i,
  observeNodes:async()=>({complete,nodes:[{memberId:'m',generation:1,nodeId:'m1',kind:'provider_api',state:legacy},{memberId:'m',generation:1,nodeId,kind:'chrome_bridge',state:bridge}]}),
  reconcileOriginal:async()=>assert.fail('no send or receipt check')});
 t.after(async()=>{await w.close();i.close();rmSync(dir,{recursive:true,force:true});});
 await w.poll();const rows=()=>Object.fromEntries(i.list('lab').rows.map(r=>[r.code,r.state]));
 assert.deepEqual(rows(),{provider_node_unavailable:'open',bridge_transport_unavailable:'open'});
 bridge='unknown';await w.poll();assert.equal(rows().bridge_transport_unavailable,'open');
 bridge='connected';complete=false;await w.poll();assert.equal(rows().bridge_transport_unavailable,'node_recovered');assert.equal(rows().provider_node_unavailable,'open');assert.equal(i.list('lab').scan.status,'unavailable');
 bridge='disconnected';legacy='verified';await w.poll();assert.equal(rows().bridge_transport_unavailable,'open');assert.equal(rows().provider_node_unavailable,'node_recovered');
 assert.deepEqual(i.list('lab').chatDiagnostics,[]);
});
