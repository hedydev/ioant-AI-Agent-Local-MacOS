// Internal candidate orchestration only. Not an MCP tool, route registration,
// browser driver or permission. Every external step is provided by an explicit
// trusted adapter and bound to one resolved employee/artifact. No default route.
import {prepareOrdinaryImageEvidence} from './team-ordinary-image-evidence.mjs';
const id=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(v);
const gen=v=>Number.isSafeInteger(v)&&v>0;
const refFields=['projectKey','memberId','generation','senderMemberId','senderGeneration'];
const pinFields=[...refFields,'nodeId','profileId','accountId','providerProjectId','conversationId','creationRequestId','creationPayloadHash'];
const exact=(a,b,keys)=>!!a&&!!b&&keys.every(k=>a[k]===b[k]);
const validRef=s=>s&&id(s.projectKey)&&id(s.memberId)&&id(s.senderMemberId)&&s.memberId!==s.senderMemberId&&gen(s.generation)&&gen(s.senderGeneration);
const validPin=p=>validRef(p)&&p.verified===true&&id(p.nodeId)&&uuid(p.profileId)&&p.profileId===p.accountId&&uuid(p.conversationId)&&
 typeof p.providerProjectId==='string'&&/^g-p-[a-f0-9]{32}$/.test(p.providerProjectId);
const view=(state,reason)=>Object.freeze({state,reason,canRetry:false});
const leaseView=r=>r?view(({settled:'delivered',not_submitted:'not_submitted',held:'reserved',started:'pending',needs_reconciliation:'uncertain'})[r.state]??'uncertain',
 r.state==='settled'?'original_bytes_and_turn_verified':r.state==='needs_reconciliation'?'reconcile_original_request':null):view('not_observed','original_request_missing');
const matchesManifest=(a,b)=>a&&b&&['name','mime','size','sha256'].every(k=>a[k]===b[k]);
export function createOrdinaryImageTransferRoute({resolvePin,allowed,resolveArtifact,transportFor,leases,clock=Date.now}){
 if([resolvePin,allowed,resolveArtifact,transportFor].some(f=>typeof f!=='function')||!leases?.reserveImage||!leases?.reconcileImage)throw Error('ordinary_image_route_unconfigured');
 async function fresh(ref,pin=null){
  try{
   if(!validRef(ref))return null;
   const p=await resolvePin(ref);
   if(!validPin(p)||!exact(p,ref,refFields)||pin&&!exact(p,pin,pinFields)||await allowed(p)!==true)return null;
   return Object.freeze(Object.fromEntries(pinFields.map(k=>[k,p[k]])));
  }catch{return null;}
 }
 function freezeRef(ref){if(!validRef(ref))return null;return Object.freeze(Object.fromEntries(refFields.map(k=>[k,ref[k]])));}
 async function inspect(input,requestId){
  const ref=freezeRef(input);
  if(!ref||!uuid(requestId))return view('blocked','scope_invalid');
  const row=leases.inspect(requestId);
  if(!row)return view('not_observed','original_request_missing');
  if(row.transport!=='ordinary_chrome_image'||!exact(row.scope,ref,refFields)||!await fresh(ref,row.scope))return view('blocked','scope_unverified');
  if(!['started','needs_reconciliation'].includes(row.state))return leaseView(row);
  try{return leaseView(await leases.reconcileImage(requestId,row.leaseId));}catch{return view('uncertain','readback_unverified');}
 }
 async function send(input,payload){
  const ref=freezeRef(input),requestId=payload?.requestId,text=payload?.text,artifactId=payload?.artifactId;
  if(!ref||!uuid(requestId)||!id(artifactId)||typeof text!=='string'||!text.trim()||Buffer.byteLength(text.trim())>40000)throw Error('ordinary_image_request_invalid');
  // An existing request is never re-entered through the send path.
  const prior=leases.inspect(requestId);
  if(prior){
   if(prior.transport!=='ordinary_chrome_image'||!exact(prior.scope,ref,refFields)||!await fresh(ref,prior.scope))return view('blocked','original_scope_mismatch');
   return view('existing','inspect_original_request');
  }
  const pin=await fresh(ref);
  if(!pin)return view('blocked','scope_or_capability_unverified');
  // The provider and bytes are resolved from owner-authorized configuration
  // and a verified artifact reference, never a supplied URL or file path.
  let client;try{client=transportFor(pin);}catch{}
  if(!client||['prepare','upload','submit'].some(k=>typeof client[k]!=='function'))return view('blocked','ordinary_image_adapter_unavailable');
  let artifact;try{artifact=await resolveArtifact({pin,artifactId});}catch{return view('blocked','artifact_unverified');}
  if(artifact?.verified!==true||artifact.artifactId!==artifactId||artifact.projectKey!==pin.projectKey||
    artifact.memberId!==pin.senderMemberId||artifact.generation!==pin.senderGeneration||typeof artifact.revalidate!=='function'||
    !Buffer.isBuffer(artifact.bytes)||artifact.bytes.length<1||artifact.bytes.length>1048576)return view('blocked','artifact_unverified');
  const wire={name:artifact.name,mime:artifact.mime,size:artifact.bytes.length,dataBase64:Buffer.from(artifact.bytes).toString('base64')};
  let prepared;try{prepared=prepareOrdinaryImageEvidence({binding:pin,requestId,text,attachments:[wire],reservedAt:clock()});}catch{return view('blocked','artifact_manifest_invalid');}
  const scope=prepared.scope;
  if(!matchesManifest(artifact.manifest,scope.attachment))return view('blocked','artifact_manifest_changed');
  async function revalidate(){try{return !!await fresh(ref,scope)&&await artifact.revalidate()===true&&!!await fresh(ref,scope);}catch{return false;}}
  if(!await revalidate())return view('blocked','artifact_or_binding_changed');
  let ticket;try{ticket=await client.prepare(scope);}catch{return view('blocked','upload_preparation_unverified');}
  if(ticket?.ready!==true||ticket.requestId!==requestId||ticket.profileId!==scope.profileId||ticket.projectId!==scope.providerProjectId||
     ticket.conversationId!==scope.conversationId||!id(ticket.ticketId)||!gen(ticket.expiresAt)||ticket.expiresAt<=clock()||ticket.expiresAt>clock()+60000||
     !await revalidate())return view('blocked','upload_preparation_unverified');
  const ticketId=ticket.ticketId,expiresAt=ticket.expiresAt;
  let reservation;try{reservation=leases.reserveImage(scope);}catch{return view('blocked','image_lease_not_authorized');}
  if(reservation.state!=='reserved')return view(reservation.state==='replayed'?'existing':'blocked',reservation.state==='replayed'?'inspect_original_request':reservation.state);
  const fence=reservation.lease.leaseId;
  try{
   if(clock()>=expiresAt||!await revalidate()){leases.cancelImageUnsent(requestId,fence);return view('not_submitted','authorization_changed_before_upload');}
   if(clock()>=expiresAt){leases.cancelImageUnsent(requestId,fence);return view('not_submitted','preparation_expired');}
   leases.markImageUploadIntent(requestId,fence);
   const uploaded=await client.upload({scope,ticketId,attachment:prepared.wire});
   if(!await revalidate())throw Error('authorization_changed_after_upload');
   const verified=leases.recordImageUpload(requestId,fence,uploaded);
   if(clock()>=expiresAt||!await revalidate()||clock()>=expiresAt)throw Error('submit_preparation_unverified');
   leases.markImageSubmitIntent(requestId,fence);
   await client.submit({scope,ticketId,fileId:verified.imageFileId,text:text.trim(),modelMode:'instant'});
   return leaseView(await leases.reconcileImage(requestId,fence));
  }catch{
   const row=leases.inspect(requestId);
   if(row?.state==='held'){try{const cancelled=leases.cancelImageUnsent(requestId,fence);if(cancelled.state==='not_submitted')return view('not_submitted','blocked_before_upload');}catch{}}
   if(row?.state==='started')try{leases.markUncertain(requestId,fence);}catch{}
   return view('uncertain','reconcile_original_request');
  }
 }
 return Object.freeze({send,inspect});
}
