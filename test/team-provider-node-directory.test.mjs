import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,writeFileSync,chmodSync,symlinkSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createProviderNodeDirectory,validateNodeCatalog} from '../console/team-provider-node-directory.mjs';
import {loadProviderNodeDirectory,resolveDefaultProviderToken} from '../console/team-provider-node-config.mjs';
import {createTeamOperator} from '../console/team-operator.mjs';

const id=n=>n.toString(16).padStart(8,'0')+'-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const proj='g-p-'+'b'.repeat(32);
const a={id:'mac-a',label:'Mac A',port:38490,accountId:id(1),profileId:id(1),tokenFile:'/no/token-a'};
const b={id:'mac-b',label:'Mac B',port:38491,accountId:id(2),profileId:id(2),tokenFile:'/no/token-b'};
const assignment=(node,memberId,conversationId,generation=1)=>({projectKey:'lab',memberId,generation,providerProjectId:proj,conversationId,nodeId:node.id,accountId:node.accountId,profileId:node.profileId});
const src={schemaVersion:1,nodes:[a,b],bindings:[assignment(a,'dev-a',id(11)),assignment(b,'dev-b',id(12))]};
function fixture({notReady,profileMismatch,pageBad,hook,document=src,upstream,activities,guarded=false,userIds}={}){
 const calls=[];
 const members=new Map(document.bindings.map(x=>[x.memberId,{id:x.memberId,state:'idle',generation:x.generation,session_key:x.conversationId}]));
 const chatRegistry={
  listProjects:()=>[{project_key:'lab',provider_project_id:proj}],
  get:(p,c)=>{const row=document.bindings.find(x=>x.projectKey===p&&x.conversationId===c);return row&&{chat_id:c,member_id:row.memberId,generation:row.generation};},
  verification:(p,c)=>{const row=document.bindings.find(x=>x.projectKey===p&&x.conversationId===c);return row&&{account_id:row.accountId,generation:row.generation};}
 };
 const dir=createProviderNodeDirectory({catalog:document,readToken:file=>'local-secret-'+file,fetchImpl:async (url,options)=>{
  assert.equal(options.method,'GET');assert.equal(options.redirect,'error');assert.equal(options.body,undefined);
  const node=document.nodes.find(n=>n.port===Number(url.port));
  assert.equal(url.hostname,'127.0.0.1');assert.equal(options.headers.authorization,'Bearer local-secret-'+node.tokenFile);
  calls.push([node.id,url.pathname,url.searchParams.get('accountId')]);
  const payload={
   '/v1/provider/runtime':()=>({protocolVersion:13,providerApiVersion:'1.1',ready:node.id!==notReady,...(guarded?{capabilities:{targetBoundSubmit:true,serializedBrowserOperations:true,committedNavigation:true,singleActiveGeneration:true,safeStartupConversationRecovery:true}}:{})}),
   '/v1/provider/accounts':()=>({accounts:[{id:node.accountId,profileId:node.id===profileMismatch?id(4):node.profileId,state:'ready',authorized:true,...(upstream?.[node.id]?{upstreamAccountId:upstream[node.id],userId:userIds?.[node.id]||'same-user'}:{})}]}),
   '/v1/provider/projects':()=>({projects:[{id:proj}]}),
   ['/v1/provider/conversations/'+id(11)+'/active-job']:()=>{
    assert.equal(url.searchParams.get('accountId'),node.accountId);
    return activities?.[node.id]??{job:null,runtime:{known:false,matchesConversation:false}};
   },
   '/v1/provider/project-conversations':()=>{
    assert.equal(url.searchParams.get('accountId'),node.accountId);
    assert.equal(url.searchParams.get('projectId'),proj);
    hook?.(node,members);
    return {projectId:node.id===pageBad?'different-project':proj,cursor:null,conversations:[{projectId:proj,id:id(11)},{projectId:proj,id:id(12)}]};
   }
  }[url.pathname]?.();
  assert.ok(payload,'unexpected endpoint');
  return Response.json(payload);
 }});
 return {dir,stores:{members:{get:(p,m)=>p==="lab"?members.get(m):null},chatRegistry},members,calls};
}
test('two nodes probe independently and return no secret, account or conversation IDs',async()=>{
 const f=fixture();
 const [s,t]=await Promise.all([f.dir.snapshot(),f.dir.snapshot()]);
 assert.deepEqual(s,t);
 assert.equal(f.calls.length,4);
 assert.deepEqual(s.nodes.map(x=>x.state),['verified','verified']);
 const result=await f.dir.projectBindings('lab',f.stores);
 assert.deepEqual(result.bindings.map(x=>[x.memberId,x.nodeId,x.state]),[['dev-a','mac-a','verified'],['dev-b','mac-b','verified']]);
 assert.ok(!/secret|111111|3849|accountId|conversationId|token/.test(JSON.stringify([s,result])));
 for(const [node,path,account] of f.calls.filter(c=>c[1].endsWith('project-conversations'))) assert.equal(account,node==='mac-a'?a.accountId:b.accountId);
});
test('write signal is account-scoped GET only and publishes no job details',async()=>{
 const f=fixture({activities:{[a.id]:{job:null,sendAdmission:{state:'reconciliation_required',code:'RECONCILIATION_REQUIRED'},internal:'private'},[b.id]:{job:null,sendAdmission:{state:'eligible'}}}});
 assert.deepEqual(await f.dir.writeSignal(a.id,{accountId:a.accountId,projectId:proj,chatId:id(11)}),{writeState:'reconciliation_required'});
 assert.deepEqual(await f.dir.writeSignal(b.id,{accountId:a.accountId,projectId:proj,chatId:id(11)}),{writeState:'unverified'});
 assert.deepEqual(await f.dir.writeSignal(a.id,{accountId:a.accountId,projectId:'invalid',chatId:id(11)}),{writeState:'unverified'});
 assert.deepEqual(f.calls,[[a.id,'/v1/provider/conversations/'+id(11)+'/active-job',a.accountId]]);
});
test('wrong profile and unavailable node never borrow the other node',async()=>{
 const f=fixture({profileMismatch:a.id,notReady:b.id});
 const result=await f.dir.projectBindings('lab',f.stores);
 assert.deepEqual(result.bindings.map(x=>x.state),['unverified','unverified']);
 assert.ok(!f.calls.some(c=>c[1].endsWith('project-conversations')));
});
test('wrong Project reply is unverified and generation changes invalidate an in-flight proof',async()=>{
 const f=fixture({pageBad:b.id,hook:(n,m)=>{if(n.id===a.id)m.get('dev-a').generation++;}});
 const result=await f.dir.projectBindings('lab',f.stores);
 assert.deepEqual(result.bindings.map(x=>x.state),['binding_mismatch','unverified']);
});
test('out-of-scope project and stale assignment cannot probe any conversation',async()=>{
 const f=fixture();
 assert.deepEqual((await f.dir.projectBindings('other',f.stores)).bindings,[]);
 f.members.get('dev-a').session_key=id(55);
 const result=await f.dir.projectBindings('lab',f.stores);
 assert.equal(result.bindings[0].state,'binding_mismatch');
 assert.ok(!f.calls.some(c=>c[0]===a.id&&c[1].endsWith('project-conversations')));
});
test('reject duplicate local destination, claimed conversation and credential',()=>{
 assert.throws(()=>validateNodeCatalog({...src,nodes:[a,{...b,port:a.port}]}),/invalid_provider_node/);
 assert.throws(()=>validateNodeCatalog({...src,bindings:[src.bindings[0],{...src.bindings[1],conversationId:src.bindings[0].conversationId}]}),/conflicting_provider_node_binding/);
 assert.throws(()=>createProviderNodeDirectory({catalog:src,readToken:()=> 'shared-token'}),/provider_node_credentials_not_distinct/);
});
test('catalog refuses symlinks and non-private files without taking down the running console',async()=>{
 const path=mkdtempSync(join(tmpdir(),'provider-nodes-'));
 try{
  const file=join(path,'nodes.json'), alias=join(path,'alias.json');
  writeFileSync(file,JSON.stringify({schemaVersion:1,nodes:[],bindings:[]}),{mode:0o600});
  assert.equal((await loadProviderNodeDirectory(file).snapshot()).state,'unconfigured');
  symlinkSync(file,alias);assert.equal((await loadProviderNodeDirectory(alias).snapshot()).state,'configuration_error');
  chmodSync(file,0o644);assert.equal((await loadProviderNodeDirectory(file).snapshot()).state,'configuration_error');
 }finally{rmSync(path,{recursive:true,force:true});}
});
test('operator uses project authorization before returning any employee binding evidence',async()=>{
 let observed=0;
 const service={readProviderNodeBindingHealth:async p=>{observed++;return {projectKey:p,readOnly:true,bindings:[]};}};
 const run=createTeamOperator({service,authorize:async(principal,{projectKey,action})=>principal.kind==='local-console'&&projectKey==='lab'&&action==='readProviderNodeBindingHealth'});
 await assert.rejects(run({kind:'local-console'},{projectKey:'other',action:'readProviderNodeBindingHealth'}),/operator_access_denied/);
 await assert.rejects(run({kind:'local-console'},{projectKey:'lab',action:'readProviderNodeBindingHealth',nodeId:'cannot_override'}),/invalid_operator_action/);
 assert.equal(observed,0);
 assert.equal((await run({kind:'local-console'},{projectKey:'lab',action:'readProviderNodeBindingHealth'})).readOnly,true);
 assert.equal(observed,1);
});

test('global read-only observation distinguishes same upstream account from separate profiles, unknown tabs and foreign account',async()=>{
 const scope={projectId:proj,chatId:id(11),accountId:a.accountId};
 const f=fixture({upstream:{[a.id]:'same-verified-id',[b.id]:'same-verified-id'},activities:{[a.id]:{job:null,runtime:{matchesConversation:true,conversationId:id(11),known:true,active:false,state:'idle'}}}});
 const rows=await f.dir.observeRegisteredChat(scope);
 assert.deepEqual(rows.map(x=>[x.id,x.connection,x.scope,x.activity]),[[a.id,'verified','verified','idle'],[b.id,'verified','verified','unknown']]);
 assert.ok(rows.every(x=>Number.isFinite(x.checkedAt)));assert.ok(!JSON.stringify(rows).includes('same-verified-id'));
 const different=fixture({upstream:{[a.id]:'original-account',[b.id]:'other-account'}});
 const r=await different.dir.observeRegisteredChat(scope);
 assert.equal(r[1].scope,'different_account');
 assert.ok(!different.calls.some(([n,p])=>n===b.id&&(p.endsWith('project-conversations')||p.endsWith('active-job'))));
 const unknown=fixture();assert.deepEqual((await unknown.dir.observeRegisteredChat(scope)).map(x=>x.scope),['unverified','unverified']);
 assert.ok(!unknown.calls.some(([,p])=>p.endsWith('project-conversations')||p.endsWith('active-job')));
});
test('global registry filters projects by authority and exact employee observations remain scoped',async()=>{
 const seen=[];
 const service={listProjects:async()=>[{projectKey:'visible'},{projectKey:'hidden'}],
  listRegisteredEmployeeChats:async p=>{seen.push(['list',p]);return [{memberId:'dev-a'}];},
  readEmployeeChatRegistry:async(p,q)=>{seen.push(['read',p,q.memberId,q.expectedGeneration]);return {state:'registered'};}};
 const run=createTeamOperator({service,authorize:async(principal,{projectKey,action})=>principal.kind==='local-console'&&projectKey==='visible'&&action==='readEmployeeChatRegistry'});
 await assert.rejects(run({kind:'connector'},{action:'listChatRegistry'}),/operator_access_denied/);
 const list=await run({kind:'local-console'},{action:'listChatRegistry'});
 assert.deepEqual(list.projects.map(x=>x.projectKey),['visible']);
 await assert.rejects(run({kind:'local-console'},{action:'readEmployeeChatRegistry',projectKey:'hidden',memberId:'dev-a',expectedGeneration:1}),/operator_access_denied/);
 await assert.rejects(run({kind:'local-console'},{action:'readEmployeeChatRegistry',projectKey:'visible',memberId:'dev-a',expectedGeneration:1,conversationId:id(11)}),/invalid_operator_action/);
 await run({kind:'local-console'},{action:'readEmployeeChatRegistry',projectKey:'visible',memberId:'dev-a',expectedGeneration:1});
 assert.deepEqual(seen,[['list','visible'],['read','visible','dev-a',1]]);
});

test('configured default reads only the matching pinned node reference and fails closed on wrong endpoints or non-private files',()=>{
 const path=mkdtempSync(join(tmpdir(),'default-provider-node-'));
 try{
  const file=join(path,'nodes.json'),tokenFile=join(path,'private');
  writeFileSync(tokenFile,'fixture-token\n',{mode:0o600});
  writeFileSync(file,JSON.stringify({schemaVersion:1,nodes:[{...a,tokenFile}],bindings:[]}),{mode:0o600});
  const options={catalogPath:file,nodeId:a.id,baseUrl:'http://127.0.0.1:'+a.port};
  assert.equal(resolveDefaultProviderToken(options),'fixture-token');
  assert.throws(()=>resolveDefaultProviderToken({...options,baseUrl:'http://127.0.0.1:'+(a.port+1)}),/endpoint_mismatch/);
  assert.throws(()=>resolveDefaultProviderToken({...options,baseUrl:'http://127.0.0.1:'+a.port+'/anything'}),/endpoint_mismatch/);
  chmodSync(tokenFile,0o644);
  assert.throws(()=>resolveDefaultProviderToken(options),/private_file_required/);
 }finally{rmSync(path,{recursive:true,force:true});}
});


test('explicit node transfer requires same upstream identity and positive original idle; guarded target may be off-page',async()=>{
 const source={job:null,uncertainJob:false,runtime:{known:true,active:false,state:'idle',matchesConversation:true,conversationId:id(11)},sendAdmission:{state:'eligible'}};
 const target={job:null,uncertainJob:false,runtime:{known:false,active:false,state:'unknown',matchesConversation:false},sendAdmission:{state:'eligible',browserCheckOnSubmit:true}};
 const scope={projectId:proj,chatId:id(11),accountId:a.accountId};const both={upstream:{[a.id]:'same',[b.id]:'same'},activities:{[a.id]:source,[b.id]:target},guarded:true};
 assert.equal(await fixture(both).dir.verifySwitchCandidate(b.id,scope,a.id),true);
 assert.equal(await fixture({...both,userIds:{[a.id]:'u1',[b.id]:'u2'}}).dir.verifySwitchCandidate(b.id,scope,a.id),false);
 assert.equal(await fixture({...both,guarded:false}).dir.verifySwitchCandidate(b.id,scope,a.id),false);
 assert.equal(await fixture({...both,activities:{...both.activities,[a.id]:target}}).dir.verifySwitchCandidate(b.id,scope,a.id),false);
});

test('unavailable CDP with exact persisted uncertain receipt still exposes reconciliation fence, and mismatched receipt fails closed',async()=>{
 const uncertain={status:'uncertain',accountId:a.accountId,projectId:proj,conversationId:id(11),requestId:'original-private',assistantText:'private'};
 const response={job:null,sendAdmission:{state:'unavailable',code:'SESSION_UNAVAILABLE'},uncertainJob:uncertain};
 const f=fixture({activities:{[a.id]:response}});
 assert.deepEqual(await f.dir.writeSignal(a.id,{accountId:a.accountId,projectId:proj,chatId:id(11)}),{writeState:'reconciliation_required'});
 assert.deepEqual(await f.dir.writeSignal(a.id,{accountId:a.accountId,projectId:proj,chatId:id(12)}),{writeState:'unverified'});
 assert.deepEqual(await f.dir.writeSignal(a.id,{accountId:a.accountId,projectId:'g-p-'+'c'.repeat(32),chatId:id(11)}),{writeState:'unverified'});
});
