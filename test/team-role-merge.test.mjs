import test from 'node:test';
import assert from 'node:assert/strict';
import {openRoleMerge,createTeamRoleMerge} from '../console/team-role-merge.mjs';
import {openTeamMembers} from '../console/team-members.mjs';
const fixture=()=>{
 const members=openTeamMembers(':memory:',{hasRole:()=>true}),store=openRoleMerge(':memory:'),p='cv',people={};
 for(const [name,role] of [['lead','lead'],['keep','product'],['source1','product'],['source2','product'],['other','qa']]){
  const m=members.create(p,{name,role,provisionId:name});people[name]=members.bind(p,m.id,{sessionKey:'chat-'+name,expectedGeneration:0});
 }
 const messages=new Map();let blockers=[],revoked=false,allowed=true,retireEnabled=true,calls=[];
 const chat={list:async(p,{memberId,expectedGeneration})=>({messages:[...messages.values()].filter(x=>x.memberId===memberId&&x.generation===expectedGeneration)}),send:async(p,i)=>{
  calls.push(i);const row={id:i.messageId,body:i.body,memberId:i.memberId,generation:i.expectedGeneration,state:'sending'};
  messages.set(i.messageId,row);return row;
 }};
 const svc=createTeamRoleMerge({store,members,tasks:{list:()=>[{id:'task1',revision:1,title:'Design',state:'ready',memberId:'source1'}]},documents:{list:async()=>({state:'ready',commit:'a'.repeat(40),documents:[{path:'docs/handoff.md'}]})},chat,policy:async p=>({authorized:p==='cv',allowRoleMerge:true,allowRoleMergeRetirement:retireEnabled}),allowNew:()=>allowed,ready:async()=>true,localBlockers:()=>blockers,verifyRevoked:async(p,m,id)=>revoked==='partial'?m.id==='source1':revoked,retireBatch:(p,args)=>members.retireMergeBatch(p,args),readRetirementReceipt:(p,id)=>members.mergeReceipt(p,id)});
 const input={keepId:'keep',sourceIds:['source1','source2']};
 async function prepare(){const pre=await svc.preview(p,input);return svc.prepare(p,{...input,previewDigest:pre.previewDigest,summary:'交接已提交文档',documents:['docs/handoff.md'],confirm:true});}
 function reply(plan,k,adapter='chatdock',body=null){const row=messages.get(plan.messageIds[k]);row.state='complete';row.replySource={adapter};row.reply=body??(k==='keep'?'BR-MERGE-ACK':'BR-MERGE-LEAD')+' '+plan.id+' '+plan.packageDigest;}
 return {members,store,svc,people,p,input,prepare,reply,calls,setBlockers:v=>blockers=v,setRevoked:v=>revoked=v,setEnabled:v=>retireEnabled=v,setOpen:v=>allowed=v,close(){store.close();members.close();}};
};
test('merge requires same role, exact committed docs, independent native signatures, finished work and all old-access proofs',async()=>{
 const f=fixture();try{const {svc,p,input}=f;
  await assert.rejects(svc.preview('other',input),/disabled/);
  await assert.rejects(svc.preview(p,{keepId:'keep',sourceIds:['other']}),/scope_changed/);
  const preview=await svc.preview(p,input);
  await assert.rejects(svc.prepare(p,{...input,previewDigest:preview.previewDigest,summary:'handoff',documents:['docs/missing.md'],confirm:true}),/preview_changed/);
  const o=await f.prepare(),args={id:o.id,packageDigest:o.packageDigest,confirm:true};
  await assert.rejects(svc.send(p,{...args,recipient:'lead'}),/retained_receipt_required/);
  await svc.send(p,{...args,recipient:'keep'});await svc.send(p,{...args,recipient:'keep'});
  assert.equal(f.calls.length,1);
  await assert.rejects(svc.cancel(p,args),/reconcile_first/);
  f.reply(o,'keep','chatdock-observed');
  await assert.rejects(svc.send(p,{...args,recipient:'lead'}),/retained_receipt_required/);
  f.reply(o,'keep','chatdock');
  await svc.send(p,{...args,recipient:'lead'});f.reply(o,'lead');
  f.setBlockers([{memberId:'source1',reason:'plan_reassignment_required'}]);
  await assert.rejects(svc.finalize(p,args),/pending_receipt_or_work/);
  f.setBlockers([]);f.setEnabled(false);await assert.rejects(svc.finalize(p,args),/retirement_verifier_required/);f.setEnabled(true);
  f.setRevoked('partial');await assert.rejects(svc.finalize(p,args),/old_access_not_verified/);
  assert.equal(f.members.get(p,'source1').state,'idle');assert.equal(f.members.get(p,'source2').state,'idle');
  f.setRevoked(true);assert.equal((await svc.finalize(p,args)).state,'completed');
  assert.equal(f.members.get(p,'source1').state,'retired');assert.equal(f.members.get(p,'source2').state,'retired');
  assert.equal(f.members.get(p,'keep').session_key,'chat-keep');assert.equal(f.members.mergeReceipt(p,o.id),o.packageDigest);
  assert.equal((await svc.finalize(p,args)).state,'completed');assert.equal(f.calls.length,2);
 }finally{f.close();}
});
test('stopped project and stale generation cannot send or retire, cancellation never drops history',async()=>{
 const f=fixture();try{const o=await f.prepare(),args={id:o.id,packageDigest:o.packageDigest,confirm:true};f.setOpen(false);
  await assert.rejects(f.svc.send(f.p,{...args,recipient:'keep'}),/denied/);f.setOpen(true);
  await f.svc.cancel(f.p,args);assert.equal((await f.svc.status(f.p)).state,'cancelled');assert.equal(f.members.get(f.p,'source1').generation,1);
  const next=await f.prepare();f.members.bind(f.p,'keep',{sessionKey:'new-chat',expectedGeneration:1});
  await assert.rejects(f.svc.send(f.p,{id:next.id,packageDigest:next.packageDigest,recipient:'keep',confirm:true}),/scope_changed/);
  assert.equal((await f.svc.status(f.p)).blockers[0].reason,'scope_changed');
 }finally{f.close();}
});
