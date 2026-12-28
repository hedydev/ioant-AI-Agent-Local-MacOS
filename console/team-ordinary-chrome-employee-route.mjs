import {createHash} from 'node:crypto';
const scopeFields=['nodeId','projectKey','memberId','generation','accountId','profileId','providerProjectId','conversationId'];
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(v);
const same=(a,b)=>!!a&&!!b&&[...scopeFields,'creationRequestId','creationPayloadHash'].every(k=>a[k]===b[k]);
const sameEmployee=(pin,s)=>pin?.projectKey===s.projectKey&&pin.memberId===s.memberId&&pin.generation===s.generation&&pin.providerProjectId===s.projectId&&pin.conversationId===s.conversationId&&pin.accountId===s.accountId;
const fingerprint=text=>createHash('sha256').update(JSON.stringify([text.trim(),'instant'])).digest('hex');
// An ordinary Profile is an explicit dispatch lane, never an emulated CDP API.
// The caller derives a pin from owner-approved configuration and the durable
// project/employee registry; an untrusted caller cannot supply a node choice.
export function createOrdinaryChromeEmployeeRoute({resolvePin,clientFor,registryProof,observeCreated=null,leases}){
 if(typeof resolvePin!=='function'||typeof clientFor!=='function'||typeof registryProof?.inspectBridge!=='function'||!leases?.settleOrdinary)throw Error('ordinary_employee_route_configuration_required');
 const bound=s=>{const pin=resolvePin(s);return sameEmployee(pin,s)&&uuid(pin.profileId)&&pin.profileId===pin.accountId?Object.freeze({...pin}):null;};
 const receipt=(pin,id,r)=>r?.requestId===id&&r.profileId===pin.profileId&&r.projectId===pin.providerProjectId&&r.conversationId===pin.conversationId?r:null;
 async function finish(pin,id,r){
  const row=leases.inspect(id);if(!row||row.transport!=='ordinary_chrome'||!same(pin,row.scope))throw Error('ordinary_employee_lease_missing');
  if(!r||r.payloadFingerprint!==row.payloadHash||r.state==='uncertain'||r.state==='complete'&&r.eligibleForAutomation!==true){if(row.state==='started')leases.markUncertain(id,row.leaseId);return {state:'uncertain',receipt:r??null};}
  if(['complete','not_submitted'].includes(r.state)){
   if(!['settled','not_submitted'].includes(row.state))leases.settleOrdinary(id,row.leaseId,r);
   return {state:r.state,receipt:r};
  }
  return {state:r.state,receipt:r};
 }
 async function inspect(s,requestId){
  const row=leases.inspect(requestId);if(!row||row.transport!=='ordinary_chrome'||!sameEmployee(row.scope,s)||row.state==='held')return null;
  const c=clientFor(row.scope);if(!c)return {state:'uncertain',receipt:null};
  try{return await finish(row.scope,requestId,receipt(row.scope,requestId,await c.inspect(row.scope,requestId)));}catch{if(row.state==='started')leases.markUncertain(requestId,row.leaseId);return {state:'uncertain',receipt:null};}
 }
 return Object.freeze({
  available(s){return !!bound(s);},
  async submit(s,{requestId,text}){
   if(!uuid(requestId)||typeof text!=='string'||!text.trim()||Buffer.byteLength(text.trim())>40000)throw Error('ordinary_employee_message_invalid');
   const pin=bound(s);if(!pin)throw Error('ordinary_employee_scope_unverified');
   // Existing request is always inspection, independent of current connection.
   const prior=leases.inspect(requestId);if(prior){if(prior.transport!=='ordinary_chrome'||prior.payloadHash!==fingerprint(text)||!same(pin,prior.scope))throw Error('ordinary_employee_request_scope_conflict');return await inspect(s,requestId);}
   if(pin.creationRequestId){if(typeof observeCreated!=='function'||await observeCreated(pin)!==true||!same(pin,bound(s)))return {state:'not_started',reason:'created_route_unverified'};}else{const proof=await registryProof.inspectBridge(pin);
   if(!proof||proof.profileId!==pin.profileId||proof.projectId!==pin.providerProjectId||proof.conversationId!==pin.conversationId||proof.transportConnected!==true||proof.ownerBindingRegistered!==true||proof.dispatchAuthorized!==false||proof.accountVerified!==false||!same(pin,bound(s)))return {state:'not_started',reason:'route_unverified'};}
   const c=clientFor(pin);if(!c)return {state:'not_started',reason:'provider_unconfigured'};
   const reserved=leases.reserve({requestId,scope:pin,transport:'ordinary_chrome',payloadHash:fingerprint(text)});if(reserved.state!=='reserved')return {state:'not_started',reason:reserved.state};
   if(!same(pin,bound(s))){leases.cancelUnsent(requestId,reserved.lease.leaseId);return {state:'not_started',reason:'binding_changed'};}
   leases.markStarting(requestId,reserved.lease.leaseId);
   try{
    const r=receipt(pin,requestId,await c.submit(pin,{requestId,text,modelMode:'instant'}));
    if(!r||r.payloadFingerprint!==fingerprint(text))return await finish(pin,requestId,null);
    return await finish(pin,requestId,r);
   }catch{const row=leases.inspect(requestId);if(row?.state==='started')leases.markUncertain(requestId,row.leaseId);return {state:'uncertain',receipt:null};}
  },inspect,
  async reconcileObserved(s,requestId){
   const row=leases.inspect(requestId),pin=bound(s);
   if(!row||row.transport!=='ordinary_chrome'||!pin?.creationRequestId||!same(pin,row.scope)||!['needs_reconciliation','settled'].includes(row.state)||typeof leases.settleOrdinaryObserved!=='function')return null;
   const c=clientFor(pin);if(typeof c?.reconcileVisible!=='function'||await observeCreated?.(pin)!==true||!same(pin,bound(s)))return null;
   const r=receipt(pin,requestId,await c.reconcileVisible(pin,requestId));
   if(!r||!same(pin,bound(s))||r.payloadFingerprint!==row.payloadHash||r.state!=='complete'||r.eligibleForAutomation!==false||r.userTurnSource!=='observed_ui'||r.replyTurnSource!=='observed_ui')return null;
   if(row.state!=='settled')leases.settleOrdinaryObserved(requestId,row.leaseId,r);
   return {state:'observed_complete',receipt:r};
  },
  async reviewObserved(s,requestId){
   const row=leases.inspect(requestId),pin=bound(s);
   if(!row||row.transport!=='ordinary_chrome'||!pin?.creationRequestId||!same(pin,row.scope)||!['needs_reconciliation','settled'].includes(row.state)||typeof leases.settleOrdinaryObservedReview!=='function')return null;
   const c=clientFor(pin);if(typeof c?.reviewVisible!=='function'||await observeCreated?.(pin)!==true||!same(pin,bound(s)))return null;
   const r=receipt(pin,requestId,await (row.state==='settled'?c.inspect(pin,requestId):c.reviewVisible(pin,requestId)));
   if(!r||!same(pin,bound(s))||r.payloadFingerprint!==row.payloadHash||r.state!=='complete'||r.modelMode!=='instant'||r.modelVerified!==false||r.submitted!==true||r.verifiedCompletion!==true||r.eligibleForAutomation!==false||r.userTurnSource!=='observed_ui'||r.replyTurnSource!=='observed_ui')return null;
   if(row.state!=='settled')leases.settleOrdinaryObservedReview(requestId,row.leaseId,r);
   return {state:'observed_reviewed',receipt:r};
  }
 });
}
