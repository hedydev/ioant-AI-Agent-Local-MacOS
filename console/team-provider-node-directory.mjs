import {createChatDockClient} from './team-chatdock-client.mjs';
import {inspectProviderRuntime} from './team-chatdock-verification.mjs';
import {readProjectChatMembership} from './team-employee-binding-health.mjs';

const key=v=>typeof v==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(v);
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(v);
const project=v=>typeof v==='string'&&/^g-p-[a-f0-9]{32}$/.test(v);
const isObject=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const only=(obj,...fields)=>isObject(obj)&&Object.keys(obj).every(k=>fields.includes(k));
const validGeneration=v=>Number.isSafeInteger(v)&&v>0;

export function validateNodeCatalog(data){
 if(!only(data,'schemaVersion','nodes','bindings')||data.schemaVersion!==1||
  !Array.isArray(data.nodes)||data.nodes.length>8||!Array.isArray(data.bindings)||data.bindings.length>320)
  throw Error('invalid_provider_node_catalog');
 const nodes=new Map(),ports=new Set(),tokenFiles=new Set();
 for(const n of data.nodes){
  if(!only(n,'id','label','port','accountId','profileId','tokenFile')||!key(n.id)||
   typeof n.label!=='string'||!n.label.trim()||n.label.length>80||/[\x00-\x1f\x7f]/.test(n.label)||
   !Number.isInteger(n.port)||n.port<1024||n.port>65535||!uuid(n.accountId)||n.profileId!==n.accountId||
   typeof n.tokenFile!=='string'||!n.tokenFile.startsWith('/')||n.tokenFile.length>1024||
   nodes.has(n.id)||ports.has(n.port)||tokenFiles.has(n.tokenFile))throw Error('invalid_provider_node');
  nodes.set(n.id,Object.freeze({...n,label:n.label.trim()}));ports.add(n.port);tokenFiles.add(n.tokenFile);
 }
 const seenMembers=new Set(),seenConversations=new Set(),bindings=new Map();
 for(const b of data.bindings){
  const node=nodes.get(b?.nodeId);
  if(!only(b,'projectKey','memberId','generation','providerProjectId','conversationId','nodeId','accountId','profileId')||
   !key(b.projectKey)||!key(b.memberId)||!validGeneration(b.generation)||!project(b.providerProjectId)||!uuid(b.conversationId)||
   !node||node.accountId!==b.accountId||node.profileId!==b.profileId)throw Error('invalid_provider_node_binding');
  const member=b.projectKey+'|'+b.memberId;
  if(seenMembers.has(member)||seenConversations.has(b.conversationId))throw Error('conflicting_provider_node_binding');
  seenMembers.add(member);seenConversations.add(b.conversationId);
  if(!bindings.has(b.projectKey))bindings.set(b.projectKey,[]);
  const list=bindings.get(b.projectKey);
  if(list.length>=40)throw Error('provider_node_project_binding_limit');
  list.push(Object.freeze({...b}));
 }
 return {nodes,bindings};
}

export function createProviderNodeDirectory({catalog,readToken,fetchImpl,pilotWriteConversations=[],operatorWorkChatProjectId=null,isManagedWorkChatProject=()=>false,now=Date.now}){
 const {nodes,bindings}=validateNodeCatalog(catalog);
 const clients=new Map(),tokens=new Set();
 const writeTargets=new Set(pilotWriteConversations);
 if(typeof isManagedWorkChatProject!=='function')throw Error('invalid_managed_work_chat_scope');
 const allowedWorkProject=p=>project(p)&&(operatorWorkChatProjectId===p||isManagedWorkChatProject(p)===true);
 if(operatorWorkChatProjectId!==null&&!project(operatorWorkChatProjectId))throw Error('invalid_operator_work_chat_project');
 if(!Array.isArray(pilotWriteConversations)||writeTargets.size!==pilotWriteConversations.length||writeTargets.size>8||![...writeTargets].every(uuid))throw Error('invalid_pilot_write_conversations');
 for(const n of nodes.values()){
  const token=readToken(n.tokenFile);
  if(typeof token!=='string'||tokens.has(token))throw Error('provider_node_credentials_not_distinct');
  tokens.add(token);
  // No write scopes are supplied. Retain only the four read capabilities this module uses.
  const transport={baseUrl:'http://127.0.0.1:'+n.port,token,fetchImpl};
  const fast=createChatDockClient({...transport,timeoutMs:2500});
  // Real Provider project discovery can take longer than liveness checks
  // because it may have to scan the project sidebar of the signed-in profile.
  const scan=createChatDockClient({...transport,timeoutMs:15000});
  clients.set(n.id,Object.freeze({runtime:fast.runtime,accounts:fast.accounts,projects:scan.projects,projectConversations:scan.projectConversations,activeJob:fast.activeJob}));
 }
 let healthPromise=null,latest=null;
 async function snapshot(){
  const age=latest?now()-latest.checkedAt:NaN;
  if(latest&&age>=0&&age<4000)return latest;
  if(healthPromise)return healthPromise;
  healthPromise=Promise.all([...nodes.values()].map(async n=>{
   const profile={id:n.id,label:n.label};const client=clients.get(n.id);
   try{
    const runtime=inspectProviderRuntime(await client.runtime());
    if(!runtime.compatible)return {...profile,state:'incompatible'};
    if(!runtime.ready)return {...profile,state:'not_ready'};
    const {accounts}=await client.accounts();
    if(!Array.isArray(accounts))return {...profile,state:'unknown'};
    const exact=accounts.filter(a=>a?.id===n.accountId&&a.profileId===n.profileId);
    const a=exact.length===1?exact[0]:null;
    return a?.authorized===true&&a?.state==='ready'?{...profile,state:'verified'}:
      {...profile,state:'account_unverified',reason:!a?'profile_mismatch':a.state==='error'?(a.runtime?.lastError==='CDP is not connected'?'cdp_disconnected':'browser_session_error'):['login_required','expired','logged_out'].includes(a.state)?'login_required':'profile_not_ready'};
   }catch(error){const reason=['chatdock_http_401','chatdock_http_403'].includes(error?.message)?'authorization_failed':error?.name==='AbortError'||error?.name==='TimeoutError'?'connection_timeout':'connection_failed';return {...profile,state:'unreachable',reason};}
  })).then(rows=>latest={state:nodes.size?'observing':'unconfigured',readOnly:true,checkedAt:now(),nodes:rows}).finally(()=>{healthPromise=null;});
  return healthPromise;
 }
 const inFlight=new Map();
 async function readProject(projectKey,stores){
  const mapping=()=>stores.chatRegistry.listProjects().find(r=>r.project_key===projectKey)?.provider_project_id;
  function currentMatches(b){
   try{
    const m=stores.members.get(projectKey,b.memberId),r=stores.chatRegistry.get(projectKey,b.conversationId),v=stores.chatRegistry.verification(projectKey,b.conversationId);
    return mapping()===b.providerProjectId&&m?.state!=='retired'&&m?.generation===b.generation&&m.session_key===b.conversationId&&
      r?.member_id===b.memberId&&r?.generation===b.generation&&r?.chat_id===b.conversationId&&v?.generation===b.generation&&v?.account_id===b.accountId;
   }catch{return false;}
  }
  const all=bindings.get(projectKey)??[], groups=new Map(),evidence=new Map();
  const eligible=new Set(all.filter(currentMatches));
  for(const b of eligible){
   if(!groups.has(b.nodeId))groups.set(b.nodeId,[]);
   groups.get(b.nodeId).push(b);
  }
  const state=(await snapshot()).nodes;
  await Promise.all([...groups].map(async ([nodeId,items])=>{
   if(state.find(n=>n.id===nodeId)?.state!=='verified')return;
   const group=items[0];
   evidence.set(nodeId,await readProjectChatMembership(clients.get(nodeId),{
    accountId:group.accountId,projectId:group.providerProjectId,chatIds:items.map(b=>b.conversationId)
   },4));
  }));
  const result=all.map(b=>{
   const proof=evidence.get(b.nodeId);
   return {memberId:b.memberId,generation:b.generation,nodeId:b.nodeId,state:!currentMatches(b)?'binding_mismatch':
    !eligible.has(b)?'unverified':proof?.found.has(b.conversationId)?'verified':proof?.known?'missing':'unverified'};
  });
  return {projectKey,readOnly:true,checkedAt:now(),bindings:result};
 }
 function projectBindings(projectKey,stores){
  let p=inFlight.get(projectKey);
  if(!p){p=readProject(projectKey,stores).finally(()=>inFlight.delete(projectKey));inFlight.set(projectKey,p);}
  return p;
 }
 async function resolveVerifiedBinding(projectKey,memberId,generation,stores){
  if(!key(projectKey)||!key(memberId)||!validGeneration(generation))return null;
  const binding=bindings.get(projectKey)?.find(b=>b.memberId===memberId&&b.generation===generation);
  if(!binding)return null;
  const idleMember=()=>{
   try{const m=stores.members.get(projectKey,memberId);return m?.state==='idle'&&m.generation===generation&&m.session_key===binding.conversationId&&m.task_id==null&&m.dispatch_id==null;}
   catch{return false;}
  };
  if(!idleMember())return null;
  const result=await projectBindings(projectKey,stores);
  if(!result.bindings.some(b=>b.memberId===memberId&&b.generation===generation&&b.nodeId===binding.nodeId&&b.state==='verified')||!idleMember())return null;
  // Membership is not availability. The same pinned Provider must observe
  // this exact conversation idle, with no in-flight/uncertain send or fence.
  try{
   const a=await clients.get(binding.nodeId).activeJob(binding.accountId,binding.conversationId);
   if(a?.job!==null||a.uncertainJob||a.sendAdmission?.state!=='eligible'||
    a.runtime?.known!==true||a.runtime.active!==false||a.runtime.state!=='idle'||
    a.runtime.matchesConversation!==true||a.runtime.conversationId!==binding.conversationId)return null;
   return idleMember()?binding:null;
  }catch{return null;}
 }
 async function verifyCandidate(nodeId,{projectId,chatId}){
  const n=nodes.get(nodeId);
  if(!n||!project(projectId)||!uuid(chatId))return false;
  const proof=await readProjectChatMembership(clients.get(nodeId),{accountId:n.accountId,projectId,chatIds:[chatId]},4);
  return proof.known===true&&proof.found.has(chatId);
 }
 async function verifySwitchCandidate(targetId,s,previousId){
  const source=previousId?[nodes.get(previousId)]:[...nodes.values()].filter(n=>n.accountId===s.accountId);
  if(source.length!==1||!source[0]||!nodes.has(targetId))return false;
  // A project can be shared across different upstream accounts. Moving the
  // writer requires exact authenticated account AND user equality, not just
  // project visibility. Original node must positively observe the target idle.
  let identity=null;
  for(const nodeId of new Set([source[0].id,targetId])){
   if(await verifyCandidate(nodeId,s)!==true)return false;
   const n=nodes.get(nodeId),client=clients.get(nodeId);
   try{
    const [runtime,accounts,a]=await Promise.all([client.runtime(),client.accounts(),client.activeJob(n.accountId,s.chatId)]);
    const profiles=accounts.accounts?.filter(x=>x.id===n.accountId&&x.profileId===n.profileId&&x.authorized===true&&x.state==='ready');
    const profile=profiles?.length===1?profiles[0]:null;
    if(!profile?.upstreamAccountId||!profile.userId)return false;
    const exactIdentity=JSON.stringify([profile.upstreamAccountId,profile.userId]);
    if(identity&&exactIdentity!==identity)return false;identity=exactIdentity;
    if(a?.job!==null||a.uncertainJob||a.sendAdmission?.state!=='eligible'||a.runtime?.active!==false)return false;
    const exactIdle=a.runtime.known===true&&a.runtime.state==='idle'&&a.runtime.matchesConversation===true&&a.runtime.conversationId===s.chatId;
    const guardedTarget=nodeId!==source[0].id&&a.runtime.known===false&&a.runtime.matchesConversation===false&&a.runtime.state==='unknown'&&a.sendAdmission.browserCheckOnSubmit===true&&
     ['targetBoundSubmit','serializedBrowserOperations','committedNavigation','singleActiveGeneration','safeStartupConversationRecovery'].every(k=>runtime?.capabilities?.[k]===true);
    if(!exactIdle&&!guardedTarget)return false;
   }catch{return false;}
  }
  return true;
 }
 async function enrollmentBindingHealth(pin,chatId){
  const n=nodes.get(pin?.nodeId),client=clients.get(pin?.nodeId);
  if(!n||n.accountId!==pin.accountId||n.profileId!==pin.profileId||!project(pin.projectId)||!uuid(chatId))return {state:'unverified'};
  const proof=await readProjectChatMembership(client,{accountId:pin.accountId,projectId:pin.projectId,chatIds:[chatId]});
  return proof.found.has(chatId)?{state:'verified',title:proof.titles?.get(chatId)??null}:proof.known?{state:'missing'}:{state:'unverified'};
 }
 // Scoped, read-only write admission is separate from connection health.
 // Never expose job IDs, messages, or account data to a service indicator.
 async function writeSignal(nodeId,{accountId,projectId,chatId}){
  const n=nodes.get(nodeId),client=clients.get(nodeId);
  if(!n||n.accountId!==accountId||!project(projectId)||!uuid(chatId))return {writeState:'unverified'};
  try{
   const result=await client.activeJob(accountId,chatId),a=result?.sendAdmission,u=result?.uncertainJob;
   // The provider may report SESSION_UNAVAILABLE before returning an
   // admission code, while its persistent, exact original receipt remains
   // uncertain. This is evidence to DISPLAY a fence, never to clear it.
   if(u){
    return {writeState:u.status==='uncertain'&&u.accountId===accountId&&u.projectId===projectId&&u.conversationId===chatId&&typeof u.requestId==='string'&&u.requestId.length>0?'reconciliation_required':'unverified'};
   }
   return {writeState:['eligible','busy','reconciliation_required'].includes(a?.state)?a.state:'unverified'};
  }catch{return {writeState:'unverified'};}
 }
 async function verifyMissingCandidate(nodeId,{projectId,chatId}){
  const n=nodes.get(nodeId),client=clients.get(nodeId);
  if(!n||!project(projectId)||!uuid(chatId))return false;
  try{
   const proof=await readProjectChatMembership(client,{accountId:n.accountId,projectId,chatIds:[chatId]});
   if(!proof.known||proof.found.has(chatId))return false;
   const active=await client.activeJob(n.accountId,chatId);
   return active?.job===null&&!active.uncertainJob&&active.runtime?.active!==true;
  }catch{return false;}
 }
 function enrollmentTransport(nodeId,projectId,pinned=null){
  const n=nodes.get(nodeId);if(!n||!allowedWorkProject(projectId))return null;
  const scope={nodeId,projectId,accountId:n.accountId,profileId:n.profileId};
  if(pinned&&Object.keys(scope).some(k=>scope[k]!==pinned[k]))return null;
  const client=createChatDockClient({baseUrl:'http://127.0.0.1:'+n.port,token:readToken(n.tokenFile),fetchImpl,timeoutMs:30000,
   enrollmentWriteScopes:[{accountId:n.accountId,projectId}]});
  return {scope,client};
 }
 function workChatTransport(nodeId,projectId,conversationId,write=false,operator=false){
  const n=nodes.get(nodeId);
  if(!n||!project(projectId)||!uuid(conversationId)||!writeTargets.has(conversationId)&&!(operator===true&&allowedWorkProject(projectId)))return null;
  const c=createChatDockClient({baseUrl:'http://127.0.0.1:'+n.port,token:readToken(n.tokenFile),fetchImpl,timeoutMs:20000,
   ...(write?{ownerWorkChatWriteScopes:[{accountId:n.accountId,projectId}]}:{})});
  return {accountId:n.accountId,profileId:n.profileId,client:{
   runtime:c.runtime,accounts:c.accounts,projects:c.projects,projectConversations:c.projectConversations,activeJob:c.activeJob,jobByRequest:c.jobByRequest,
   ...(write?{postOwnerWorkChat:request=>{
    if(request.accountId!==n.accountId||request.projectId!==projectId||request.conversationId!==conversationId)
     throw Error('pilot_work_chat_scope_mismatch');
    return c.postOwnerWorkChat(request);
   }}:{})
  }};
 }
 function defaultNodeForAccount(accountId){
  const matches=[...nodes.values()].filter(n=>n.accountId===accountId);
  return matches.length===1?matches[0].id:null;
 }
 async function observeRegisteredChat({projectId,chatId,accountId}){
  if(!project(projectId)||!uuid(chatId))return [];
  const health=await snapshot(),baseline=nodes.get(defaultNodeForAccount(accountId));
  async function identity(n){
   if(!n||health.nodes.find(x=>x.id===n.id)?.state!=='verified')return null;
   try{
    const {accounts}=await clients.get(n.id).accounts();
    const a=accounts.filter(x=>x?.id===n.accountId&&x.profileId===n.profileId&&x.authorized===true&&x.state==='ready');
    return a.length===1&&typeof a[0].upstreamAccountId==='string'&&a[0].upstreamAccountId.trim()?a[0].upstreamAccountId:null;
   }catch{return null;}
  }
  const anchor=await identity(baseline);
  return Promise.all(health.nodes.map(async ({id,label,state:connection})=>{
   const n=nodes.get(id),client=clients.get(id);
   const result=(scope,activity='unknown')=>({id,label,connection,scope,activity,checkedAt:now()});
   const upstream=id===baseline?.id?anchor:await identity(n);
   if(!anchor||!upstream)return result('unverified');
   if(upstream!==anchor)return result('different_account');
   try{
    const proof=await readProjectChatMembership(client,{accountId:n.accountId,projectId,chatIds:[chatId]},4);
    if(!proof.found.has(chatId))return result(proof.known?'not_found':'unverified');
    const a=await client.activeJob(n.accountId,chatId).catch(()=>null);
    if(a?.uncertainJob?.conversationId===chatId)return result('verified','uncertain');
    if(a?.job?.conversationId===chatId)return result('verified','active');
    if(a?.runtime?.matchesConversation!==true||a.runtime.conversationId!==chatId)return result('verified');
    const activity=a.uncertainJob?'uncertain':a.job||a.runtime.active===true?'active':
      a.job===null&&a.runtime.known===true&&a.runtime.active===false&&a.runtime.state==='idle'?'idle':'unknown';
    return result('verified',activity);
   }catch{return result('unverified');}
  }));
 }
 return Object.freeze({snapshot,projectBindings,defaultNodeForAccount,observeRegisteredChat,resolveVerifiedBinding,verifyCandidate,verifyMissingCandidate,verifySwitchCandidate,writeSignal,enrollmentTransport,enrollmentBindingHealth,nodeLabel:id=>nodes.get(id)?.label??null,accountMatches:(nodeId,accountId)=>nodes.get(nodeId)?.accountId===accountId,workChatTransport});
}
