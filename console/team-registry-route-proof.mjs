import {createHash} from 'node:crypto';
import {constants,closeSync,fstatSync,openSync,readFileSync} from 'node:fs';
const UUID=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const PROJECT=/^g-p-[0-9a-f]{32}$/;
const KEY=/^[a-zA-Z0-9_-]{1,128}$/;
function privateText(file){
 if(typeof file!=='string'||!file.startsWith('/'))throw Error('registry_proof_private_path_required');
 const fd=openSync(file,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);try{const st=fstatSync(fd);if(!st.isFile()||st.uid!==process.getuid()||st.mode&0o077||st.size<1||st.size>4096)throw Error('registry_proof_private_file_required');return readFileSync(fd,'utf8').trim();}finally{closeSync(fd);}
}
/** Optional isolated pilot client; it cannot make a Provider write or choose a new node. */
export function createRegistryRouteProofClient({baseUrl,tokenFile,nodeMap,fetchImpl=fetch,now=Date.now}){
 const root=new URL(baseUrl);if(root.protocol!=='http:'||!['127.0.0.1','[::1]','localhost'].includes(root.hostname)||root.pathname!=='/'||root.username||root.password||root.search||root.hash)throw Error('registry_proof_loopback_required');
 if(!Array.isArray(nodeMap)||nodeMap.length<1||nodeMap.length>16)throw Error('invalid_registry_node_mapping');const nodes=new Map(),registryIds=new Set();
 for(const x of nodeMap){if(!x||Object.keys(x).length!==2||typeof x.nodeId!=='string'||!KEY.test(x.nodeId)||typeof x.registryNodeId!=='string'||!UUID.test(x.registryNodeId)||nodes.has(x.nodeId)||registryIds.has(x.registryNodeId))throw Error('invalid_registry_node_mapping');nodes.set(x.nodeId,x.registryNodeId);registryIds.add(x.registryNodeId);}
 return Object.freeze({async verify(pin){
  const registryNodeId=nodes.get(pin?.nodeId);if(!registryNodeId||typeof pin.profileId!=='string'||!UUID.test(pin.profileId)||pin.accountId!==pin.profileId||typeof pin.providerProjectId!=='string'||!PROJECT.test(pin.providerProjectId)||typeof pin.conversationId!=='string'||!UUID.test(pin.conversationId))return null;
  const started=now();try{const token=privateText(tokenFile);if(!/^[a-f0-9]{64}$/.test(token))return null;
   const response=await fetchImpl(new URL('/v1/registry/verify-route',root),{method:'POST',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify({profileId:pin.profileId,projectId:pin.providerProjectId,conversationId:pin.conversationId}),redirect:'error',signal:AbortSignal.timeout(17000)});if(!response.ok)return null;
   const proof=await response.json(),at=now();
   if(proof?.mode!=='shadow'||proof.verified!==true||proof.dispatchAuthorized!==false||proof.provider!=='session_manager'||proof.nodeId!==registryNodeId||proof.profileId!==pin.profileId||proof.projectId!==pin.providerProjectId||proof.conversationId!==pin.conversationId||!Number.isSafeInteger(proof.verifiedAt)||!Number.isSafeInteger(proof.expiresAt)||proof.verifiedAt<started||proof.verifiedAt>at||proof.expiresAt<=at||proof.expiresAt-proof.verifiedAt!==15000)return null;
   return {verifiedAt:proof.verifiedAt,expiresAt:proof.expiresAt,registryNodeId,profileId:pin.profileId,projectId:pin.providerProjectId,conversationId:pin.conversationId,dispatchAuthorized:false};
  }catch{return null;}
 },async inspectBridge(pin){
  const registryNodeId=nodes.get(pin?.nodeId);if(!registryNodeId||typeof pin.profileId!=='string'||!UUID.test(pin.profileId)||pin.accountId!==pin.profileId||typeof pin.providerProjectId!=='string'||!PROJECT.test(pin.providerProjectId)||typeof pin.conversationId!=='string'||!UUID.test(pin.conversationId))return null;
  const started=now();try{const token=privateText(tokenFile);if(!/^[a-f0-9]{64}$/.test(token))return null;
   const response=await fetchImpl(new URL('/v1/registry/inspect-bridge-route',root),{method:'POST',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify({profileId:pin.profileId,projectId:pin.providerProjectId,conversationId:pin.conversationId}),redirect:'error',signal:AbortSignal.timeout(10000)});if(!response.ok)return null;
   const result=await response.json(),at=now();
   if(result?.mode!=='bridge_observation'||result.provider!=='chrome_bridge'||result.nodeId!==registryNodeId||result.profileId!==pin.profileId||result.projectId!==pin.providerProjectId||result.conversationId!==pin.conversationId||result.accountVerified!==false||result.dispatchAuthorized!==false||typeof result.transportConnected!=='boolean'||typeof result.ownerBindingRegistered!=='boolean'||typeof result.openTabObserved!=='boolean'||(!result.transportConnected&&(result.openTabObserved||result.ownerBindingRegistered))||!Number.isSafeInteger(result.observedAt)||result.observedAt<started||result.observedAt>at)return null;
   return {mode:'bridge_observation',registryNodeId,profileId:pin.profileId,projectId:pin.providerProjectId,conversationId:pin.conversationId,observedAt:result.observedAt,transportConnected:result.transportConnected,ownerBindingRegistered:result.ownerBindingRegistered,openTabObserved:result.openTabObserved,accountVerified:false,dispatchAuthorized:false};
  }catch{return null;}
 }});
}

/** Optional owner-configured preparation lane. The read-only registry consumer
 * token cannot open tabs. Require a separate local Provider credential, exact
 * node/Profile allowlist and a fresh scoped registry observation before acting.
 * A successful page receipt still grants no message dispatch.
 */
export function createBridgePreparationClient(opts){return createBridgeRouteClient(opts,false);}
export function createBridgeAccountProofClient(opts){return createBridgeRouteClient(opts,true);}
function createBridgeRouteClient({baseUrl,tokenFile,nodeId,profileIds,registryClient,createdProof=null,fetchImpl=fetch,now=Date.now},verifyAccount){
 const root=new URL(baseUrl);if(root.protocol!=='http:'||!['127.0.0.1','[::1]','localhost'].includes(root.hostname)||root.pathname!=='/'||root.username||root.password||root.search||root.hash)throw Error('bridge_preparation_loopback_required');
 if(!KEY.test(nodeId||'')||!Array.isArray(profileIds)||!profileIds.length||profileIds.length>100||profileIds.some(id=>!UUID.test(id))||new Set(profileIds).size!==profileIds.length||(typeof registryClient?.inspectBridge!=='function'&&typeof createdProof!=='function'))throw Error('bridge_preparation_scope_required');
 const profiles=new Set(profileIds),inFlight=new Set();
 return Object.freeze({async [verifyAccount?"verifyAccount":"prepare"](pin){
  if(pin?.nodeId!==nodeId||!profiles.has(pin.profileId)||pin.accountId!==pin.profileId||!PROJECT.test(pin.providerProjectId||'')||!UUID.test(pin.conversationId||''))return null;
  const linked=typeof createdProof==='function';if(linked!==!!pin.creationRequestId||linked&&!UUID.test(pin.creationRequestId))return null;
  const scope={nodeId,profileId:pin.profileId,accountId:pin.accountId,providerProjectId:pin.providerProjectId,conversationId:pin.conversationId};
  const key=scope.profileId+':'+scope.conversationId;if(inFlight.has(key))return null;inFlight.add(key);
  try{
   if(linked){if(await createdProof(pin)!==true)return null;}else{const observation=await registryClient.inspectBridge(scope);
   if(!observation||observation.mode!=='bridge_observation'||observation.transportConnected!==true||observation.accountVerified!==false||observation.dispatchAuthorized!==false||observation.profileId!==scope.profileId||observation.projectId!==scope.providerProjectId||observation.conversationId!==scope.conversationId)return null;}
   const token=privateText(tokenFile);if(!/^[a-f0-9]{64}$/.test(token))return null;
   const started=now();const response=await fetchImpl(new URL('/v1/provider/'+(linked?'created-':'')+(verifyAccount?'verify-account-route':'activate-chat'),root),{method:'POST',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify({profileId:scope.profileId,projectId:scope.providerProjectId,conversationId:scope.conversationId,...(linked?{creationRequestId:pin.creationRequestId}:{})}),redirect:'error',signal:AbortSignal.timeout(verifyAccount?50000:30000)});
   if(!response.ok)return null;const receipt=await response.json();
   if(receipt?.profileId!==scope.profileId||receipt.projectId!==scope.providerProjectId||receipt.conversationId!==scope.conversationId||!UUID.test(receipt.actionId||'')||receipt.dispatchAuthorized!==false||typeof receipt.pageReady!=='boolean')return null;
   if(verifyAccount){const at=now();if(receipt.accountVerified!==true||receipt.pageReady!==true||receipt.state!=='account_verified'||!Number.isSafeInteger(receipt.verifiedAt)||!Number.isSafeInteger(receipt.expiresAt)||receipt.verifiedAt<started||receipt.verifiedAt>at||receipt.expiresAt-at<=0||receipt.expiresAt-receipt.verifiedAt!==15000)return null;return {profileId:scope.profileId,projectId:scope.providerProjectId,conversationId:scope.conversationId,actionId:receipt.actionId,accountVerified:true,dispatchAuthorized:false,verifiedAt:receipt.verifiedAt,expiresAt:receipt.expiresAt};}
   if(receipt.accountVerified!==false||receipt.state!==(receipt.pageReady?'page_ready':'not_verified'))return null;
   return {profileId:scope.profileId,projectId:scope.providerProjectId,conversationId:scope.conversationId,actionId:receipt.actionId,pageReady:receipt.pageReady,accountVerified:false,dispatchAuthorized:false,state:receipt.state};
  }catch{return null;}finally{inFlight.delete(key);}
 }});
}

/** Explicit ordinary message job client. No default scheduling or CDP fallback.
 * Exact independently granted route; a lost submit is never silently retried.
 */
export function createBridgeMessageJobClient({baseUrl,tokenFile,nodeId,profileIds,preparationClient,accountProofClient,created=false,reconcileTokenFile=null,reviewTokenFile=null,fetchImpl=fetch,now=Date.now}){
 const root=new URL(baseUrl);if(root.protocol!=='http:'||!['127.0.0.1','[::1]','localhost'].includes(root.hostname)||root.pathname!=='/'||root.username||root.password||root.search||root.hash)throw Error('ordinary_job_loopback_required');
 if(!KEY.test(nodeId||'')||!Array.isArray(profileIds)||!profileIds.length||profileIds.length>100||profileIds.some(id=>!UUID.test(id))||new Set(profileIds).size!==profileIds.length||typeof preparationClient?.prepare!=='function'||typeof accountProofClient?.verifyAccount!=='function')throw Error('ordinary_job_scope_required');
 const profiles=new Set(profileIds),inFlight=new Set();
 const scoped=(pin,id)=>pin?.nodeId===nodeId&&profiles.has(pin.profileId)&&pin.accountId===pin.profileId&&PROJECT.test(pin.providerProjectId||'')&&UUID.test(pin.conversationId||'')&&UUID.test(id||'')&&created===!!pin.creationRequestId&&(!created||UUID.test(pin.creationRequestId))?{profileId:pin.profileId,projectId:pin.providerProjectId,conversationId:pin.conversationId,requestId:id,...(created?{creationRequestId:pin.creationRequestId}:{})}:null;
 const call=async(route,body,credential=tokenFile)=>{
  try{const token=privateText(credential);if(!/^[a-f0-9]{64}$/.test(token))return null;
   const res=await fetchImpl(new URL(route,root),{method:'POST',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(10000)});
   const result=await res.json();if(res.status===409&&result?.error==='JOB_NOT_FOUND')return {absent:true};if(!res.ok)return null;return result;
  }catch{return null;}
 };
 const receipt=(scope,r)=>{
  if(!r||r.profileId!==scope.profileId||r.projectId!==scope.projectId||r.conversationId!==scope.conversationId||r.requestId!==scope.requestId||!['dispatching','sent','streaming','complete','uncertain','not_submitted'].includes(r.state)||!/^[a-f0-9]{64}$/.test(r.payloadFingerprint||'')||!['instant','default'].includes(r.modelMode)||typeof r.modelVerified!=='boolean'||![null,true,false].includes(r.submitted)||typeof r.verifiedCompletion!=='boolean')return null;
  const observed=r.userTurnSource==='observed_ui'&&r.replyTurnSource==='observed_ui';
  const turn=(id,source)=>typeof id==='string'&&/^[a-zA-Z0-9_-]{1,180}$/.test(id)&&['platform_message','document_turn','observed_ui'].includes(source);
  if(r.state==='complete'&&(!r.verifiedCompletion||r.submitted!==true||typeof r.reply!=='string'||!r.reply.trim()||!turn(r.userTurnId,r.userTurnSource)||!turn(r.replyTurnId,r.replyTurnSource)||r.userTurnId===r.replyTurnId||r.modelMode==='instant'&&!r.modelVerified&&!observed))return null;
  if(r.state!=='complete'&&(r.verifiedCompletion||r.reply!==null))return null;
  return {requestId:scope.requestId,profileId:scope.profileId,projectId:scope.projectId,conversationId:scope.conversationId,state:r.state,payloadFingerprint:r.payloadFingerprint,submitted:r.submitted,verifiedCompletion:r.verifiedCompletion,reply:r.reply,modelMode:r.modelMode,modelVerified:r.modelVerified,userTurnId:r.userTurnId,replyTurnId:r.replyTurnId,userTurnSource:r.userTurnSource,replyTurnSource:r.replyTurnSource,eligibleForAutomation:r.state==='complete'&&r.verifiedCompletion&&!observed&&(r.modelMode!=='instant'||r.modelVerified),failureCode:typeof r.failureCode==="string"&&/^[A-Z_]{1,64}$/.test(r.failureCode)?r.failureCode:null,updatedAt:r.updatedAt};
 };
 return Object.freeze({
  async inspect(pin,requestId){const scope=scoped(pin,requestId);if(!scope)return null;return receipt(scope,await call('/v1/provider/'+(created?'created-':'')+'ordinary-job-state',scope));},
  async reconcileVisible(pin,requestId){
   const scope=scoped(pin,requestId);if(!created||!scope||!reconcileTokenFile||inFlight.has(requestId))return null;
   inFlight.add(requestId);
   try{
    const prior=receipt(scope,await call('/v1/provider/created-ordinary-job-state',scope));
    if(prior?.state==='complete'&&prior.userTurnSource==='observed_ui'&&prior.replyTurnSource==='observed_ui')return prior;
    if(prior?.state!=='uncertain'||prior.submitted!==true||prior.modelVerified!==true)return null;
    const prepared=await preparationClient.prepare(pin);
    if(!prepared?.pageReady||prepared.dispatchAuthorized!==false||prepared.profileId!==scope.profileId||prepared.projectId!==scope.projectId||prepared.conversationId!==scope.conversationId)return null;
    const proof=await accountProofClient.verifyAccount(pin);
    if(proof?.accountVerified!==true||proof.dispatchAuthorized!==false||proof.profileId!==scope.profileId||proof.projectId!==scope.projectId||proof.conversationId!==scope.conversationId||!UUID.test(proof.actionId||'')||proof.expiresAt<=now())return null;
    const result=receipt(scope,await call('/v1/provider/created-ordinary-job-reconcile-visible',{...scope,proofId:proof.actionId},reconcileTokenFile));
    return result?.payloadFingerprint===prior.payloadFingerprint&&result.userTurnSource==='observed_ui'&&result.replyTurnSource==='observed_ui'?result:null;
   }finally{inFlight.delete(requestId);}
  },
  // Never use the prior verified recovery credential for a different policy.
  async reviewVisible(pin,requestId){
   const scope=scoped(pin,requestId);if(!created||!scope||!reviewTokenFile||reviewTokenFile===reconcileTokenFile||reviewTokenFile===tokenFile||inFlight.has(requestId))return null;
   inFlight.add(requestId);
   try{
    const prior=receipt(scope,await call('/v1/provider/created-ordinary-job-state',scope));
    if(prior?.state==='complete'&&prior.modelMode==='instant'&&prior.modelVerified===false&&prior.eligibleForAutomation===false&&prior.userTurnSource==='observed_ui'&&prior.replyTurnSource==='observed_ui')return prior;
    if(prior?.state!=='uncertain'||prior.modelMode!=='instant'||prior.modelVerified!==false)return null;
    const prepared=await preparationClient.prepare(pin);
    if(!prepared?.pageReady||prepared.dispatchAuthorized!==false||prepared.profileId!==scope.profileId||prepared.projectId!==scope.projectId||prepared.conversationId!==scope.conversationId)return null;
    const proof=await accountProofClient.verifyAccount(pin);
    if(proof?.accountVerified!==true||proof.dispatchAuthorized!==false||proof.profileId!==scope.profileId||proof.projectId!==scope.projectId||proof.conversationId!==scope.conversationId||!UUID.test(proof.actionId||'')||proof.expiresAt<=now())return null;
    const result=receipt(scope,await call('/v1/provider/created-ordinary-job-review-visible',{...scope,proofId:proof.actionId},reviewTokenFile));
    return result?.payloadFingerprint===prior.payloadFingerprint&&result.modelMode==='instant'&&result.modelVerified===false&&result.eligibleForAutomation===false&&result.userTurnSource==='observed_ui'&&result.replyTurnSource==='observed_ui'?result:null;
   }finally{inFlight.delete(requestId);}
  },
  async submit(pin,{requestId,text,modelMode='instant'}={}){
   const scope=scoped(pin,requestId);if(!scope||typeof text!=='string'||!text.trim()||Buffer.byteLength(text.trim())>40000||!['instant','default'].includes(modelMode)||inFlight.has(requestId))return null;
   const body=text.trim(),hash=createHash('sha256').update(JSON.stringify([body,modelMode])).digest('hex');inFlight.add(requestId);
   try{
    const existing=await call('/v1/provider/'+(created?'created-':'')+'ordinary-job-state',scope);
    if(!existing)return null;
    if(existing.absent!==true){const prior=receipt(scope,existing);return prior?.payloadFingerprint===hash?prior:null;}
    const prepared=await preparationClient.prepare(pin);
    if(!prepared?.pageReady||prepared.dispatchAuthorized!==false||prepared.profileId!==scope.profileId||prepared.projectId!==scope.projectId||prepared.conversationId!==scope.conversationId)return null;
    const proof=await accountProofClient.verifyAccount(pin);
    if(proof?.accountVerified!==true||proof.dispatchAuthorized!==false||proof.profileId!==scope.profileId||proof.projectId!==scope.projectId||proof.conversationId!==scope.conversationId||!UUID.test(proof.actionId||'')||!Number.isSafeInteger(proof.expiresAt)||proof.expiresAt<=now())return null;
    const result=receipt(scope,await call('/v1/provider/'+(created?'created-':'')+'ordinary-jobs',{...scope,proofId:proof.actionId,text:body,modelMode}));
    return result?.payloadFingerprint===hash?result:null;
   }finally{inFlight.delete(requestId);}
  }
 });
}

// Separate, exact Profile+Project creation lane. A receipt cannot grant
// ordinary message dispatch; that requires an independent conversation grant.
export function createOrdinaryChromeCreationClient({baseUrl,tokenFile,profileProjects,fetchImpl=fetch,now=Date.now}){
 const root=new URL(baseUrl);if(root.protocol!=='http:'||!['127.0.0.1','[::1]','localhost'].includes(root.hostname)||root.pathname!=='/'||root.username||root.password||root.search||root.hash)throw Error('ordinary_creation_loopback_required');
 if(!Array.isArray(profileProjects)||!profileProjects.length||profileProjects.length>128||profileProjects.some(p=>!p||Object.keys(p).length!==2||!UUID.test(p.profileId||'')||!PROJECT.test(p.projectId||'')))throw Error('ordinary_creation_scope_required');
 const allowed=new Set(profileProjects.map(p=>p.profileId+':'+p.projectId)),running=new Set();if(allowed.size!==profileProjects.length)throw Error('ordinary_creation_scope_duplicate');
 const scope=(p,g,id)=>allowed.has(p+':'+g)&&UUID.test(id||'')?{profileId:p,projectId:g,requestId:id}:null;
 async function call(route,body){try{const token=privateText(tokenFile);if(!/^[a-f0-9]{64}$/.test(token))return null;const res=await fetchImpl(new URL(route,root),{method:'POST',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(10000)}),r=await res.json();if(res.status===409&&r?.error==='CREATION_NOT_FOUND')return {absent:true};return res.ok?r:null;}catch{return null;}}
 function receipt(s,r){
  if(!r||r.profileId!==s.profileId||r.projectId!==s.projectId||r.requestId!==s.requestId||!['reserved','dispatching','complete','uncertain','not_submitted'].includes(r.state)||!/^sha256:[a-f0-9]{64}$/.test(r.payloadFingerprint||'')||!['instant','default'].includes(r.requestedMode)||typeof r.modelVerified!=='boolean'||typeof r.eligibleForAutomation!=='boolean')return null;
  if(r.state==='complete'){let u,m;try{u=new URL(r.url);m=u.pathname.match(/^\/g\/(g-p-[0-9a-f]{32})(?:-[^/]+)?\/c\/([0-9a-f-]{36})$/i);}catch{return null;}if(!UUID.test(r.conversationId||'')||u.origin!=='https://chatgpt.com'||u.username||u.password||u.search||u.hash||m?.[1]?.toLowerCase()!==s.projectId||m?.[2]!==r.conversationId||r.receiptSource!=='browser_submission'||r.eligibleForAutomation!==(r.requestedMode==='instant'&&r.modelVerified===true))return null;}
  else if(r.conversationId!==null||r.url!==null||r.eligibleForAutomation)return null;
  const membership=r.state==='complete'&&r.dispatchAuthorized===false&&r.openMembershipObserved===true&&Number.isSafeInteger(r.membershipObservedAt)&&r.membershipObservedAt<=now()&&now()-r.membershipObservedAt<=30000;
  return {...s,state:r.state,payloadFingerprint:r.payloadFingerprint,requestedMode:r.requestedMode,modelVerified:r.modelVerified,conversationId:r.conversationId,url:r.url,receiptSource:r.receiptSource,eligibleForAutomation:r.eligibleForAutomation,updatedAt:r.updatedAt,openMembershipObserved:membership,membershipObservedAt:membership?r.membershipObservedAt:null,observedTitle:membership&&typeof r.observedTitle==='string'&&r.observedTitle.trim()&&r.observedTitle.length<=180&&!/[\p{Cc}\p{Cf}]/u.test(r.observedTitle)?r.observedTitle.trim():null,dispatchAuthorized:false};
 }
 return Object.freeze({
  async inspect({profileId,projectId,requestId}){const s=scope(profileId,projectId,requestId);if(!s)return null;return receipt(s,await call('/v1/provider/ordinary-creation-state',s));},
  async create({profileId,projectId,requestId,text,modelMode='instant'}){const s=scope(profileId,projectId,requestId);if(!s||typeof text!=='string'||!text.trim()||text.length>40000||Buffer.byteLength(text)>120000||!['instant','default'].includes(modelMode)||running.has(requestId))return null;const hash='sha256:'+createHash('sha256').update(JSON.stringify([profileId,projectId,text,modelMode])).digest('hex');running.add(requestId);try{const existing=await call('/v1/provider/ordinary-creation-state',s);if(!existing)return null;if(existing.absent!==true){const prior=receipt(s,existing);return prior?.payloadFingerprint===hash?prior:null;}const r=receipt(s,await call('/v1/provider/ordinary-creations',{...s,text,modelMode}));return r?.payloadFingerprint===hash?r:null;}finally{running.delete(requestId);}}
 });
}
