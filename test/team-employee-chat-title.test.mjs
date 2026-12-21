import test from 'node:test';
import assert from 'node:assert/strict';
import {createEmployeeBindingHealth} from '../console/team-employee-binding-health.mjs';
import {employeeSessionTitleText} from '../console/web/team-employee-binding-health-ui.js';
const accountId='00000000-0000-0000-0000-000000000001',chat='00000000-0000-0000-0000-000000000002';
const projectId='g-p-00000000000000000000000000000001',projectKey='title-fixture';
const desired='TitleQA.lead.12/21.001',observed='User-edited title';

function fixture(load,overrides={}){
 let member={id:'m1',state:'idle',session_key:chat,generation:1};
 let reads=0,time=2000;
 const row={member_id:'m1',generation:1,desired_title:desired};
 const stores={
  members:{list:()=>[member],get:()=>member},
  chatRegistry:{listProjects:()=>[{project_key:projectKey,provider_project_id:projectId}],get:()=>row,
   verification:()=>({generation:1,account_id:accountId,...overrides})}
 };
 const client={
  runtime:async()=>({protocolVersion:13,providerApiVersion:'1.1',ready:true}),
  accounts:async()=>({accounts:[{id:accountId,profileId:accountId,state:'ready',authorized:true}]}),
  projects:async()=>({projects:[{id:projectId}]}),
  projectConversations:async(...args)=>{
   assert.deepEqual(args,[accountId,projectId,'0']);reads++;return load();
  },
  renameConversation:()=>assert.fail('read-only reconciliation must never rename')
 };
 const check=createEmployeeBindingHealth({client,scopeFor:()=>({projectKey,accountId,projectId}),now:()=>time});
 return {check:()=>check(projectKey,stores),reads:()=>reads,invalidate:()=>{time+=5001;},replace:()=>{member={...member,generation:2};}};
}
const page=(...conversations)=>({projectId,conversations,cursor:null});
const candidate=(title,overrides={})=>({id:chat,projectId,title,...overrides});

test('reported name differs from plan; repeats do not rename or issue redundant GETs',async()=>{
 let live=observed;
 const f=fixture(()=>page(candidate(live)));
 const [a,b]=await Promise.all([f.check(),f.check()]);
 const item=a.members[0];
 assert.equal(item.state,'verified');
 assert.deepEqual(item.sessionTitle,{state:'differs',desired,observed});
 assert.match(employeeSessionTitleText(item.sessionTitle),/User-edited title.*手动改名/);
 assert.deepEqual(a,b);
 assert.equal(f.reads(),1);
 live=desired; f.invalidate();
 assert.deepEqual((await f.check()).members[0].sessionTitle,{state:'confirmed',desired,observed:desired});
 assert.equal(f.reads(),2);
});

test('scope mismatch cannot report confirmed or expose an unrelated title',async()=>{
 for(const load of [()=>page(candidate(desired,{projectId:'wrong'})),()=>page(candidate(desired,{id:accountId})),()=>({...page(candidate(desired)),projectId:'wrong'})]){
  const item=(await fixture(load).check()).members[0];
  assert.notEqual(item.state,'verified');
  assert.deepEqual(item.sessionTitle,{state:'unverified',desired,observed:null});
 }
 const wrong=fixture(()=>page(candidate(desired)),{account_id:chat});
 assert.equal((await wrong.check()).members[0].sessionTitle.observed,null);
 assert.equal(wrong.reads(),0);
});

test('network uncertainty and synthetic placeholder never confirm a title',async()=>{
 const f=fixture(()=>{throw Error('timeout');});
 assert.deepEqual((await f.check()).members[0].sessionTitle,{state:'unverified',desired,observed:null});
 assert.equal((await f.check()).members[0].state,'unverified');
 const placeholder=(await fixture(()=>page(candidate('未命名聊天'))).check()).members[0];
 assert.equal(placeholder.state,'verified');
 assert.equal(placeholder.sessionTitle.state,'unverified');
});

test('generation replacement while reading discards stale title for the old binding',async()=>{
 let receive;const wait=new Promise(resolve=>{receive=resolve;});
 const f=fixture(()=>wait);
 const pending=f.check();f.replace();receive(page(candidate(desired)));
 assert.deepEqual((await pending).members,[]);
});
