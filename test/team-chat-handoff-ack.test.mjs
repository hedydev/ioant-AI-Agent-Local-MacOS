import test from 'node:test';
import assert from 'node:assert/strict';
import {createChatHandoffSignoff,openChatHandoffAcks} from '../console/team-chat-handoff-ack.mjs';

const scope={projectKey:'lab',memberId:'dev-a',generation:3,accountId:'00000000-0000-4000-8000-000000000001',
 providerProjectId:'g-p-'+'a'.repeat(32),sourceChatId:'00000000-0000-4000-8000-000000000002',
 targetChatId:'00000000-0000-4000-8000-000000000003'};
const args={projectKey:scope.projectKey,memberId:scope.memberId,packageDigest:'b'.repeat(64)};
function harness(t){
 const store=openChatHandoffAcks(':memory:');t.after(()=>store.close());
 let time=100000,history=null,reads=0,actual={...scope},
  packet={projectKey:scope.projectKey,memberId:scope.memberId,generation:scope.generation,status:'reviewed_copy_ready',digest:args.packageDigest};
 const sign=createChatHandoffSignoff({store,now:()=>time,readScope:async()=>({scope:actual,packet}),readConversation:async()=>{reads++;return history;}});
 const setHistory=(prep,patch={})=>{
  const marker=prep.text.split('\n').at(-1).replace('只回复：','');
  history={projectId:scope.providerProjectId,id:scope.targetChatId,complete:true,messages:[
   {id:'user_msg_123',role:'user',text:prep.text,createdAt:time+100},
   {id:'assistant_msg_123',parentId:'user_msg_123',role:'assistant',text:marker,status:'finished_successfully',endTurn:true,createdAt:time+300},
  ],...patch};
  return history;
 };
 return {sign,setHistory,packet:v=>{packet={...packet,...v};},scope:v=>{actual={...actual,...v};},reads:()=>reads,
  time:v=>{time=v;}};
}
test('manually pasted exact handoff is verified only in original destination and records no binding or dispatch',async t=>{
 const h=harness(t),p=await h.sign.prepare(args);
 assert.equal(p.state,'awaiting_chat_receipt');assert.equal(h.reads(),0);
 assert.equal((await h.sign.prepare(args)).id,p.id);
 h.setHistory(p);
 const v=await h.sign.verify({...args,signoffId:p.id});
 assert.equal(v.state,'receipt_verified');assert.equal(v.bindingChanged,false);assert.equal(v.dispatched,false);
 assert.equal(v.targetGeneration,5);assert.equal(v.text,undefined);
 await h.sign.verify({...args,signoffId:p.id});assert.equal(h.reads(),1);
});
test('wrong project, Chat, edited prompt, nonfinal reply, and unrelated turns cannot sign',async t=>{
 const h=harness(t),p=await h.sign.prepare(args),check=async()=>assert.equal((await h.sign.verify({...args,signoffId:p.id})).state,'awaiting_chat_receipt');
 h.setHistory(p,{projectId:'g-p-'+'c'.repeat(32)});await check();
 h.setHistory(p,{id:scope.sourceChatId});await check();
 h.setHistory(p).messages[0].text+=' edited';await check();
 h.setHistory(p).messages.at(-1).text+=' got it';await check();
 h.setHistory(p).messages.at(-1).endTurn=false;await check();
 h.setHistory(p).messages.at(-1).parentId='another-parent';await check();
 h.setHistory(p).messages.at(-1).createdAt=99999;await check();
 h.setHistory(p).messages.unshift({id:'other-user-turn',role:'user',text:p.text});await check();
});
test('draft packages, changed scope and cross-employee use cannot start or verify signoff',async t=>{
 const h=harness(t);
 h.packet({status:'internal_draft'});await assert.rejects(h.sign.prepare(args),/package_changed/);
 h.packet({status:'reviewed_copy_ready'});const p=await h.sign.prepare(args);h.setHistory(p);
 h.scope({targetChatId:scope.sourceChatId});await assert.rejects(h.sign.verify({...args,signoffId:p.id}),/scope_denied/);
 assert.equal(h.reads(),0);
});
test('expired challenge does not verify; explicit prepare renews without any message',async t=>{
 const h=harness(t),p=await h.sign.prepare(args);
 h.time(100000+30*60*1000+1);
 await assert.rejects(h.sign.verify({...args,signoffId:p.id}),/expired/);
 const renewed=await h.sign.prepare(args);assert.notEqual(renewed.id,p.id);assert.equal(h.reads(),0);
});
