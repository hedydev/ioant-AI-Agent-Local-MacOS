import test from 'node:test';
import assert from 'node:assert/strict';
import {createProviderNodeDirectory} from '../console/team-provider-node-directory.mjs';
import {createProviderRoutePilot} from '../console/team-provider-route-pilot.mjs';

const x='11111111-1111-4111-8111-111111111111';
const y='22222222-2222-4222-8222-222222222222';
const project='g-p-'+'a'.repeat(32);
const node={id:'office-mac',port:38590,label:'Office Mac',tokenFile:'/fixture/token',accountId:x,profileId:x};
const binding={nodeId:node.id,projectKey:'lab',memberId:'m',generation:1,accountId:x,profileId:x,providerProjectId:project,conversationId:y};
test('isolated routing derives node from verified binding, never the submitted node hint; timeout never creates a reservation',async()=>{
 const member={generation:1,state:'idle',session_key:y};
 const stores={members:{get:(p,m)=>p==='lab'&&m==='m'?member:null},chatRegistry:{
  listProjects:()=>[{project_key:'lab',provider_project_id:project}],
  get:()=>({chat_id:y,generation:1,member_id:'m'}),verification:()=>({generation:1,account_id:x})
 }};
 let healthy=true,admission='eligible',runtimeState='idle';
 const directory=createProviderNodeDirectory({catalog:{schemaVersion:1,nodes:[node],bindings:[binding]},readToken:()=> 'fixture-only',fetchImpl:async(url,init)=>{
  assert.equal(init.method,'GET');
  assert.equal(Number(url.port),node.port);
  if(!healthy)throw Error('timeout');
  return Response.json({
   '/v1/provider/runtime':{protocolVersion:13,providerApiVersion:'1.1',ready:true},
   '/v1/provider/accounts':{accounts:[{id:x,profileId:x,state:'ready',authorized:true}]},
   '/v1/provider/projects':{projects:[{id:project}]},
   '/v1/provider/project-conversations':{projectId:project,cursor:null,conversations:[{id:y,projectId:project}]},
   ['/v1/provider/conversations/'+y+'/active-job']:{job:null,sendAdmission:{state:admission},runtime:{known:true,active:runtimeState==='busy',matchesConversation:true,conversationId:y,state:runtimeState}}
  }[url.pathname]);
 }});
 const pilot=createProviderRoutePilot({directory,stores,leaseFile:':memory:'});
 try{
  const args={projectKey:'lab',memberId:'m',expectedGeneration:1,nodeId:'wrong-node',requestId:'preview-1'};
  const one=await pilot.reserve(args);assert.equal(one.state,'reserved');assert.equal(one.lease.scope.nodeId,node.id);
  assert.equal((await pilot.reserve(args)).state,'replayed');
  assert.equal((await pilot.reserve({...args,expectedGeneration:2,requestId:'wrong-gen'})).state,'binding_not_verified');
  member.generation=2;
  assert.equal((await pilot.reserve({...args,requestId:'post-handoff'})).state,'binding_not_verified');
  assert.equal(pilot.inspect('post-handoff'),null);
  member.generation=1;runtimeState='busy';
  assert.equal((await pilot.reserve({...args,requestId:'busy-upstream'})).state,'binding_not_verified');
  assert.equal(pilot.inspect('busy-upstream'),null);
  runtimeState='idle';admission='fenced';
  assert.equal((await pilot.reserve({...args,requestId:'fenced'})).state,'binding_not_verified');
  admission='eligible';member.state='handoff_pending';
  assert.equal((await pilot.reserve({...args,requestId:'handoff'})).state,'binding_not_verified');
  member.state='idle';healthy=false;
  assert.equal((await pilot.reserve({...args,requestId:'no-remote'})).state,'binding_not_verified');
  assert.equal(pilot.inspect('no-remote'),null);
 }finally{pilot.close();}
});
