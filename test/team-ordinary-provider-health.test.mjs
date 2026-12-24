import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createOrdinaryProviderHealth} from '../console/team-ordinary-provider-health.mjs';
const profile=(id)=>({nodeId:'m1',nodeLabel:'M1',profileId:id,profileLabel:id});
const scope=(id)=>({projectKey:'lab',projectId:'project-a',memberId:'member-'+id,generation:1,accountId:id,writerNodeId:'m1',route:'ordinary_chrome',ordinaryProfile:profile(id),conversationId:'chat-'+id});
function fixture(ids=['ab','free'],options={}){
 let time=100000,calls=[];let scopes=ids.map(scope);let transform=x=>x;
 const config={creationOptions:(p,g)=>p==='lab'&&g==='project-a'?ids.map(profile):[],registryProof:{inspectBridge:async pin=>{calls.push(pin);return transform({mode:'bridge_observation',profileId:pin.profileId,projectId:pin.providerProjectId,conversationId:pin.conversationId,accountVerified:false,dispatchAuthorized:false,transportConnected:true,observedAt:time});}}};
 const reader=createOrdinaryProviderHealth({config,now:()=>time,...options});
 return {calls,read:(ss=scopes)=>reader({projectKey:'lab',projectId:'project-a',scopes:ss,currentScope:(p,m,g)=>scopes.find(s=>s.projectKey===p&&s.memberId===m&&s.generation===g)}),time:t=>time=t,transform:f=>transform=f,change:s=>scopes=s};
}
test('configured profiles without evidence remain unknown; only exact scope receives a read',async()=>{
 const f=fixture();
 const rows=await f.read([scope('ab'),{...scope('free'),projectKey:'other'}]);
 assert.deepEqual(rows.map(r=>[r.label,r.state,r.reason]),[['M1 · ab','account_unverified','bridge_connected_unverified'],['M1 · free','unknown','bridge_not_observed']]);
 assert.equal(f.calls.length,1);
 assert.ok(rows.every(r=>!Object.hasOwn(r,'conversationId')&&!Object.hasOwn(r,'accountId')&&!Object.hasOwn(r,'dispatchAuthorized')));
 assert.match(rows[0].id,/^ordinary-[a-f0-9]{16}$/);
});
test('mismatched, stale, or write-authorizing proof never becomes a health success',async()=>{
 for(const delta of [{projectId:'other'},{profileId:'other'},{conversationId:'other'},{accountVerified:true},{dispatchAuthorized:true},{observedAt:1},{observedAt:200000}]){
  const f=fixture(['ab']);f.transform(x=>({...x,...delta}));assert.equal((await f.read())[0].state,'unknown');
 }
});
test('binding change during probe invalidates result',async()=>{
 const f=fixture(['ab']);f.transform(x=>{f.change([{...scope('ab'),conversationId:'new-chat'}]);return x;});assert.equal((await f.read())[0].state,'unknown');
});
test('transport disconnected visible; cache scoped and clock rollback forces fresh observation',async()=>{
 const f=fixture(['ab']);f.transform(x=>({...x,transportConnected:false}));
 assert.equal((await f.read())[0].reason,'bridge_disconnected');await f.read();assert.equal(f.calls.length,1);
 f.time(99999);await f.read();assert.equal(f.calls.length,2);
 f.change([{...scope('ab'),conversationId:'other-chat'}]);await f.read();assert.equal(f.calls.length,3);
});
test('bounded probes rotate through configured profiles, stale proof expires',async()=>{
 const f=fixture(['ab','free','third'],{maxProbes:2});
 assert.deepEqual((await f.read()).map(r=>r.state),['account_unverified','account_unverified','unknown']);
 assert.equal(f.calls.length,2);await f.read();assert.equal(f.calls.length,3);
 f.time(131001);const rows=await f.read();assert.equal(f.calls.length,5);assert.equal(rows.filter(r=>r.state==='unknown').length,1);
});
