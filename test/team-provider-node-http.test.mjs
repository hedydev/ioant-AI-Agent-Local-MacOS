import {createServer} from 'node:http';
import {once} from 'node:events';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createProviderNodeDirectory} from '../console/team-provider-node-directory.mjs';
import {createConsoleServer} from '../console/http-server.mjs';
import {createTeamOperator} from '../console/team-operator.mjs';

async function start(server){
 server.listen(0,'127.0.0.1');await once(server,'listening');return server.address().port;
}
async function close(server){
 await new Promise((resolve,reject)=>{server.close(e=>e?reject(e):resolve());server.closeAllConnections();});
}
const uid=x=>x.toString().padStart(8,'0')+'-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const projectId='g-p-'+'3'.repeat(32);
test('independent Provider HTTP endpoints render through the authenticated Black Relay console',async()=>{
 const tracked=[];
 let now=1000;
 const servers=[0,1].map(i=>createServer((req,res)=>{
  const path=new URL(req.url,'http://127.0.0.1').pathname;
  tracked.push({i,path,method:req.method});
  if(req.method!=='GET'||req.headers.authorization!=='Bearer fixture-node-'+i){res.writeHead(403).end('{}');return;}
  const routes={
   '/v1/provider/runtime':{protocolVersion:13,providerApiVersion:'1.1',ready:true},
   '/v1/provider/accounts':{accounts:[{id:uid(i+1),profileId:uid(i+1),state:'ready',authorized:true}]},
   '/v1/provider/projects':{projects:[{id:projectId}]},
   '/v1/provider/project-conversations':{projectId,cursor:null,conversations:[{id:uid(i+11),projectId}]}
  };
  res.writeHead(routes[path]?200:404,{'content-type':'application/json'}).end(JSON.stringify(routes[path]??{}));
 }));
 const ports=await Promise.all(servers.map(start));
 const rows=ports.map((port,i)=>({id:'node-'+i,label:'Compound node '+i,port,accountId:uid(i+1),profileId:uid(i+1),tokenFile:'/fixture/'+i}));
 const bindings=rows.map((node,i)=>({projectKey:'lab',memberId:'employee-'+i,generation:1,providerProjectId:projectId,conversationId:uid(i+11),nodeId:node.id,accountId:node.accountId,profileId:node.profileId}));
 const directory=createProviderNodeDirectory({catalog:{schemaVersion:1,nodes:rows,bindings},readToken:file=>'fixture-node-'+file.at(-1),now:()=>now});
 const stores={
  members:{get:(p,id)=>{const row=bindings.find(x=>x.projectKey===p&&x.memberId===id);return row&&{generation:1,session_key:row.conversationId,state:'idle'};}},
  chatRegistry:{listProjects:()=>[{project_key:'lab',provider_project_id:projectId}],
   get:(p,id)=>{const row=bindings.find(x=>x.projectKey===p&&x.conversationId===id);return row&&{chat_id:id,member_id:row.memberId,generation:1};},
   verification:(p,id)=>{const row=bindings.find(x=>x.projectKey===p&&x.conversationId===id);return row&&{account_id:row.accountId,generation:1};}}
 };
 const operator=createTeamOperator({
  service:{listProjects:()=>[{projectKey:'lab'}],chatdockStatus:async()=>({configured:false,providerNodes:await directory.snapshot()}),readProviderNodeBindingHealth:p=>directory.projectBindings(p,stores)},
  authorize:async(p,{projectKey,action})=>p.kind==='local-console'&&projectKey==='lab'&&['chatdockStatus','readProviderNodeBindingHealth'].includes(action)
 });
 const token='a'.repeat(64);
 const {server}=createConsoleServer({diagnostics:{record(){}}},{port:0,token,team:true,teamOperator:action=>operator({kind:'local-console'},action)});
 const consolePort=await start(server),origin='http://127.0.0.1:'+consolePort;
 const call=(body,from=origin)=>fetch(origin+'/api/team/operator',{method:'POST',
  headers:{origin:from,'content-type':'application/json','x-console-token':token},body:JSON.stringify(body)});
 try{
  const html=await (await fetch(origin+'/autonomous')).text();
  assert.match(html,/id="providerNodesList"/);
  assert.match(html,/id="chatRegistryTitle"/);
  assert.equal((await fetch(origin+'/team-chat-registry-ui.js')).status,200);
  assert.match(html,/id="providerHostMetricsList"/);
  const hostAsset=await fetch(origin+'/team-provider-host-metrics-ui.js');assert.equal(hostAsset.status,200);assert.match(await hostAsset.text(),/renderProviderHostMetrics/);
  assert.equal((await call({action:'providerConnectionStatus'},'https://unrelated.example')).status,403);
  assert.equal(tracked.length,0);
  const summary=await (await call({action:'providerConnectionStatus'})).json();
  assert.deepEqual(summary.providerNodes.nodes.map(r=>r.state),['verified','verified']);
  assert.ok(!JSON.stringify(summary).includes('fixture-node-'));
  const members=await (await call({action:'readProviderNodeBindingHealth',projectKey:'lab'})).json();
  assert.deepEqual(members.bindings.map(x=>[x.nodeId,x.state]),[['node-0','verified'],['node-1','verified']]);
  await close(servers[1]);now+=5000;
  const outage=await (await call({action:'providerConnectionStatus'})).json();
  assert.deepEqual(outage.providerNodes.nodes.map(r=>r.state),['verified','unreachable']);
  const noFailover=await (await call({action:'readProviderNodeBindingHealth',projectKey:'lab'})).json();
  assert.deepEqual(noFailover.bindings.map(x=>[x.nodeId,x.state]),[['node-0','verified'],['node-1','unverified']]);
  assert.ok(tracked.every(r=>r.method==='GET'));
 }finally{
  await close(server);await Promise.all(servers.filter(x=>x.listening).map(close));
 }
});

// Real independent loopback servers: authorization, login state, timeout,
// recovery and rollback of wall clock must never poison the healthy peer.
test('isolates real node faults and distinguishes auth, login, timeout and recovery',async()=>{
 let now=10000,mode='healthy';const tracked=[];
 const servers=[0,1].map(i=>createServer((req,res)=>{
  const path=new URL(req.url,'http://127.0.0.1').pathname;tracked.push({i,path,method:req.method});
  if(req.method!=='GET'||req.headers.authorization!=='Bearer fixture-node-'+i)return res.writeHead(403).end('{}');
  if(i===1&&mode==='auth')return res.writeHead(401).end('{}');
  if(i===1&&mode==='timeout')return; // real abort, not a mocked response
  const payload=path==='/v1/provider/runtime'?{protocolVersion:13,providerApiVersion:'1.1',ready:true}:path==='/v1/provider/accounts'?{accounts:[{id:uid(i+1),profileId:uid(i+1),state:i===1&&mode==='login'?'login_required':'ready',authorized:!(i===1&&mode==='login') }]}:null;
  res.writeHead(payload?200:404,{'content-type':'application/json'}).end(JSON.stringify(payload??{}));
 }));
 try{
  const ports=await Promise.all(servers.map(start));
  const nodes=ports.map((port,i)=>({id:'node-'+i,label:'Fixture '+i,port,accountId:uid(i+1),profileId:uid(i+1),tokenFile:'/fixture/'+i}));
  const dir=createProviderNodeDirectory({catalog:{schemaVersion:1,nodes,bindings:[]},readToken:file=>'fixture-node-'+file.at(-1),now:()=>now});
  const read=async(expected,reason)=>{const rows=(await dir.snapshot()).nodes;assert.equal(rows[0].state,'verified');assert.equal(rows[1].state,expected);assert.equal(rows[1].reason,reason);assert.ok(!JSON.stringify(rows).includes('fixture-node-'));};
  await read('verified',undefined);
  const baseline=tracked.length;mode='auth';now-=1000; // no stale good result after backward clock jump
  await read('unreachable','authorization_failed');assert.ok(tracked.length>baseline);
  mode='login';now+=5000;await read('account_unverified','login_required');
  mode='timeout';now+=5000;await read('unreachable','connection_timeout');
  mode='healthy';now+=5000;const readsBefore=tracked.length;const rows=await Promise.all([dir.snapshot(),dir.snapshot(),dir.snapshot()]);assert.deepEqual(rows[0],rows[1]);assert.equal(tracked.length-readsBefore,4);await read('verified',undefined);
  assert.ok(tracked.every(r=>r.method==='GET'));
 }finally{await Promise.all(servers.filter(x=>x.listening).map(close));}
});
