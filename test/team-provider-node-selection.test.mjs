import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openProviderNodeSelection} from '../console/team-provider-node-selection.mjs';

const p='ai-team-lab',memberId='dev-a',cid='11111111-1111-4111-8111-111111111111', pid='g-p-'+'a'.repeat(32);
const args={memberId,expectedGeneration:1,nodeId:'i7',expectedRevision:0};
function setup(t,allowWorkChat=false){
 const dir=mkdtempSync(join(tmpdir(),'provider-node-selection-'));
 t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const m={id:memberId,generation:1,session_key:cid,state:'idle',task_id:null,dispatch_id:null};
 const f={m,busy:false,verify:async()=>true};
 const deps={allowWorkChat,members:{get:()=>m},registry:{get:()=>({chat_id:cid,member_id:memberId,generation:m.generation}),
   verification:()=>({generation:m.generation}),listProjects:()=>[{project_key:p,provider_project_id:pid}]},active:()=>f.busy,
  directory:{snapshot:async()=>({nodes:[{id:'i7',label:'Intel Mac',state:'verified',token:'private'}]}),
   verifyCandidate:async(id,s)=>{assert.equal(id,'i7');assert.equal(s.projectId,pid);assert.equal(s.chatId,cid);return f.verify();}}};
 const system=openProviderNodeSelection(join(dir,'node.sqlite'),deps);
 t.after(()=>system.close());
 return {system,f,reopen:()=>openProviderNodeSelection(join(dir,'node.sqlite'),deps)};
}
test('Lab node selection persists an exact scoped pilot association without exposing credentials or dispatch',async t=>{
 const {system,reopen}=setup(t);
 const a=await system.options(p,args);assert.equal(a.dispatchEnabled,false);assert.deepEqual(a.nodes,[{id:'i7',label:'Intel Mac',state:'verified',selectable:true}]);
 assert.equal((await system.save(p,args,async()=>true)).selected.state,'pilot_bound');
 await assert.rejects(system.save(p,args,async()=>true),/revision_changed/);
 const second=reopen();t.after(()=>second.close());
 const after=await second.options(p,args);assert.equal(after.selected.nodeId,'i7');assert.equal(after.selected.revision,1);
});
test('node save fails closed outside Lab, while busy, after conversation drift, and when membership or authority fails',async t=>{
 const {system,f}=setup(t);
 await assert.rejects(system.save('other',args,async()=>true),/scope_denied/);
 f.busy=true;await assert.rejects(system.save(p,args,async()=>true),/employee_busy/);f.busy=false;
 f.verify=async()=>false;await assert.rejects(system.save(p,args,async()=>true),/chat_unverified/);
 f.verify=async()=>true;await assert.rejects(system.save(p,args,async()=>false),/scope_denied/);
 f.verify=async()=>{f.m.generation=2;return true;};
 await assert.rejects(system.save(p,args,async()=>true),/binding_changed/);
 assert.equal((await system.options(p,{...args,expectedGeneration:2})).selected.state,'unselected');
});


test('renaming the display label persists and leaves the stable node binding unchanged',async t=>{
 const {system,reopen}=setup(t);
 await system.save(p,args,async()=>true);
 await assert.rejects(system.rename('unknown','mac i7',async()=>true),/not_found/);
 await assert.rejects(system.rename('i7','mac i7',async()=>false),/scope_denied/);
 await assert.rejects(system.rename('i7','bad\nlabel',async()=>true),/invalid/);
 assert.deepEqual(await system.rename('i7',' mac i7 ',async()=>true),{id:'i7',label:'mac i7'});
 const second=reopen();t.after(()=>second.close());
 const result=await second.options(p,args);
 assert.equal(result.nodes[0].label,'mac i7');
 assert.equal(result.selected.nodeLabel,'mac i7');
 assert.equal(result.selected.nodeId,'i7');
 assert.equal(result.selected.revision,1);
});

test('Work Chat opt-in is explicit, durable, and limited to the exact binding revision', async t=>{
 const {system,reopen}=setup(t,true);
 const scope={projectKey:p,projectId:pid,memberId,generation:1,conversationId:cid};
 assert.equal((await system.options(p,args)).workChatConfigurable,true);
 assert.equal((await system.save(p,args,async()=>true)).selected.workChatEnabled,false);
 assert.equal(!!system.workChatEnabled(scope),false);
 assert.equal((await system.save(p,{...args,expectedRevision:1,workChatEnabled:true},async()=>true)).selected.workChatEnabled,true);
 const next=reopen();t.after(()=>next.close());
 assert.equal(next.workChatEnabled(scope),true);
 assert.equal(!!next.workChatEnabled({...scope,projectKey:'other'}),false);
 assert.equal(!!next.workChatEnabled({...scope,generation:2}),false);
 assert.equal((await system.save(p,{...args,expectedRevision:2,workChatEnabled:false},async()=>true)).selected.workChatEnabled,false);
 assert.equal(!!next.workChatEnabled(scope),false);
});
test('read-only Lab binding operator cannot opt into write routing', async t=>{
 const {system}=setup(t);
 await assert.rejects(system.save(p,{...args,workChatEnabled:true},async()=>true),/invalid_provider_node_selection/);
});
