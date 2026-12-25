import {randomUUID} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {canonicalOrdinaryImageScope} from './team-ordinary-image-evidence.mjs';

const key=v=>typeof v==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(v);
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(v);
const project=v=>typeof v==='string'&&/^g-p-[a-f0-9]{32}$/.test(v);
const scopeFields=['nodeId','projectKey','memberId','generation','accountId','profileId','providerProjectId','conversationId'];
function checkedScope(scope){
 if(!scope||!['nodeId','projectKey','memberId'].every(k=>key(scope[k]))||!['accountId','profileId','conversationId'].every(k=>uuid(scope[k]))||
  scope.accountId!==scope.profileId||!project(scope.providerProjectId)||!Number.isSafeInteger(scope.generation)||scope.generation<1)
  throw Error('invalid_provider_lease_scope');
 const linked=scope.creationRequestId!==undefined||scope.creationPayloadHash!==undefined;if(linked&&(!uuid(scope.creationRequestId)||!/^sha256:[a-f0-9]{64}$/.test(scope.creationPayloadHash||'')))throw Error('invalid_provider_creation_lease_scope');
 return Object.fromEntries([...scopeFields,...(linked?['creationRequestId','creationPayloadHash']:[])].map(k=>[k,scope[k]]));
}
const activeStates=["held","started","needs_reconciliation"];
const safeView=r=>r?{requestId:r.request_id,state:r.state,leaseId:r.lease_id,scope:JSON.parse(r.scope),transport:r.transport,payloadHash:r.payload_hash||null,updatedAt:r.updated_at,...(r.transport==='ordinary_chrome_image'?{imagePhase:r.image_phase||'unverified',imageFileId:r.image_file_id||null}:{})}:null;

// Internal pilot ledger. It is intentionally not connected to the production
// dispatcher or an operator action. A trusted adapter must verify live binding
// and genuine receipts before using it to guard reads or writes.
export function openProviderNodeLeases(file,{now=Date.now,ordinaryImageAdapter=null}={}){
 const db=new DatabaseSync(file);
 db.exec(`
  PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;
  CREATE TABLE IF NOT EXISTS provider_node_leases (
   request_id TEXT PRIMARY KEY, lease_id TEXT NOT NULL UNIQUE, conversation_id TEXT NOT NULL,
   scope TEXT NOT NULL, state TEXT NOT NULL, updated_at INTEGER NOT NULL
  );
  CREATE UNIQUE INDEX IF NOT EXISTS provider_node_one_active_conversation
   ON provider_node_leases(conversation_id)
   WHERE state IN ('held','started','needs_reconciliation');
 `);
 if(!db.prepare("PRAGMA table_info(provider_node_leases)").all().some(c=>c.name==="transport"))db.exec(`ALTER TABLE provider_node_leases ADD COLUMN transport TEXT NOT NULL DEFAULT 'cdp'`);
 if(!db.prepare("PRAGMA table_info(provider_node_leases)").all().some(c=>c.name==="payload_hash"))db.exec(`ALTER TABLE provider_node_leases ADD COLUMN payload_hash TEXT NOT NULL DEFAULT ''`);
 // New image operation is not enabled by installing this code. Only an
 // explicitly configured, trusted upload and independent readback adapter
 // can use the distinct transport. It shares the existing unique writer lock.
 const imageEnabled=!!ordinaryImageAdapter&&['authorized','verifyUpload','readback'].every(k=>typeof ordinaryImageAdapter[k]==='function');
 const liveImageFences=new Map();
 if(imageEnabled){
  if(!db.prepare('PRAGMA table_info(provider_node_leases)').all().some(c=>c.name==='image_phase'))db.exec("ALTER TABLE provider_node_leases ADD COLUMN image_phase TEXT NOT NULL DEFAULT ''");
  if(!db.prepare('PRAGMA table_info(provider_node_leases)').all().some(c=>c.name==='image_file_id'))db.exec("ALTER TABLE provider_node_leases ADD COLUMN image_file_id TEXT NOT NULL DEFAULT ''");
 }

 const byId=db.prepare('SELECT * FROM provider_node_leases WHERE request_id=?');
 const byLane=db.prepare("SELECT request_id FROM provider_node_leases WHERE conversation_id=? AND state IN ('held','started','needs_reconciliation')");
 const update=db.prepare('UPDATE provider_node_leases SET state=?,updated_at=? WHERE request_id=?');
 const insert=db.prepare("INSERT INTO provider_node_leases(request_id,lease_id,conversation_id,scope,state,updated_at,transport,payload_hash) VALUES(?,?,?,?, 'held',?,?,?)");
 const tx=fn=>{db.exec('BEGIN IMMEDIATE');try{const result=fn();db.exec('COMMIT');return result;}catch(error){db.exec('ROLLBACK');throw error;}};
 function expect(requestId,leaseId){
  const row=byId.get(requestId);
  if(!row||row.lease_id!==leaseId)throw Error('provider_lease_fence_mismatch');
  return row;
 }
 function transition(id,fence,allowed,next){
  const row=expect(id,fence);
  if(!allowed.includes(row.state))throw Error('invalid_provider_lease_transition');
  update.run(next,now(),id);return safeView(byId.get(id));
 }
 function reserveRow(requestId,pin,transport,payloadHash){
  const raw=JSON.stringify(pin),prior=byId.get(requestId);
  if(prior){
   if(prior.scope!==raw||prior.transport!==transport||prior.payload_hash!==payloadHash)throw Error('provider_request_scope_conflict');
   return {state:'replayed',lease:safeView(prior)};
  }
  if(byLane.get(pin.conversationId))return {state:'conversation_occupied'};
  insert.run(requestId,randomUUID(),pin.conversationId,raw,now(),transport,payloadHash);
  if(transport==='ordinary_chrome_image')db.prepare("UPDATE provider_node_leases SET image_phase='reserved' WHERE request_id=?").run(requestId);
  return {state:'reserved',lease:safeView(byId.get(requestId))};
 }
 function requireImage(){if(!imageEnabled)throw Error('ordinary_image_adapter_unavailable');}
 function imageAllowed(scope){try{return imageEnabled&&ordinaryImageAdapter.authorized(canonicalOrdinaryImageScope(scope))===true;}catch{return false;}}
 function imageRow(id,fence){requireImage();const r=expect(id,fence);if(r.transport!=='ordinary_chrome_image')throw Error('provider_lease_transport_mismatch');return r;}
 function imageStep(id,fence,{state,phase,nextState,nextPhase,fileId}){
  const row=imageRow(id,fence);
  if(liveImageFences.get(id)!==fence)throw Error('ordinary_image_process_fence_not_live');
  if(row.state!==state||row.image_phase!==phase)throw Error('invalid_image_lease_transition');
  if(!imageAllowed(JSON.parse(row.scope)))throw Error('ordinary_image_scope_not_authorized');
  db.prepare('UPDATE provider_node_leases SET state=?,image_phase=?,image_file_id=?,updated_at=? WHERE request_id=?')
   .run(nextState,nextPhase,fileId??row.image_file_id,now(),id);
  return safeView(byId.get(id));
 }
 return Object.freeze({
  inspect(requestId){return safeView(byId.get(requestId));},
  activeForConversation(id){return uuid(id)&&!!byLane.get(id);},
  reserve({requestId,scope,transport='cdp',payloadHash=''}){
   if(!['cdp','ordinary_chrome'].includes(transport))throw Error('invalid_provider_lease_transport');
   if(transport==='ordinary_chrome'&&!/^[a-f0-9]{64}$/.test(payloadHash)||transport==='cdp'&&payloadHash!=='')throw Error('invalid_provider_lease_payload');
   if(!key(requestId))throw Error('invalid_provider_request_id');
   const pin=checkedScope(scope);
   return tx(()=>reserveRow(requestId,pin,transport,payloadHash));
  },
  // Normal text/CDP transitions cannot be used to skip image phases.
  markStarting(id,fence){return tx(()=>{if(expect(id,fence).transport==='ordinary_chrome_image')throw Error('provider_lease_transport_mismatch');return transition(id,fence,['held'],'started');});},
  cancelUnsent(id,fence){return tx(()=>{if(expect(id,fence).transport==='ordinary_chrome_image')throw Error('provider_lease_transport_mismatch');return transition(id,fence,['held'],'not_submitted');});},
  markUncertain(id,fence){return tx(()=>{const r=transition(id,fence,['started'],'needs_reconciliation');if(r.transport==='ordinary_chrome_image')liveImageFences.delete(id);return r;});},
  reserveImage(scope){
   requireImage();const pin=canonicalOrdinaryImageScope(scope);
   if(!imageAllowed(pin))throw Error('ordinary_image_scope_not_authorized');
   const result=tx(()=>reserveRow(pin.requestId,pin,'ordinary_chrome_image',pin.fingerprint));
   if(result.state==='reserved')liveImageFences.set(pin.requestId,result.lease.leaseId);
   return result;
  },
  cancelImageUnsent(id,fence){return tx(()=>{
   const r=imageRow(id,fence);if(r.state!=='held'||r.image_phase!=='reserved')throw Error('invalid_image_lease_transition');
   db.prepare("UPDATE provider_node_leases SET state='not_submitted',image_phase='cancelled_before_upload',updated_at=? WHERE request_id=?").run(now(),id);
   liveImageFences.delete(id);
   return safeView(byId.get(id));
  });},
  markImageUploadIntent(id,fence){return tx(()=>imageStep(id,fence,{state:'held',phase:'reserved',nextState:'started',nextPhase:'upload_intent'}));},
  recordImageUpload(id,fence,receipt){return tx(()=>{
   const r=imageRow(id,fence),s=canonicalOrdinaryImageScope(JSON.parse(r.scope));
   if(liveImageFences.get(id)!==fence||!imageAllowed(s))throw Error('ordinary_image_process_or_scope_not_authorized');
   if(r.state!=='started'||r.image_phase!=='upload_intent'||!receipt||receipt.requestId!==id||receipt.profileId!==s.profileId||
    receipt.projectId!==s.providerProjectId||receipt.conversationId!==s.conversationId||!key(receipt.fileId)||
    !['name','mime','size','sha256'].every(k=>receipt.manifest?.[k]===s.attachment[k])||ordinaryImageAdapter.verifyUpload(s,receipt)!==true)
    throw Error('ordinary_image_upload_receipt_unverified');
   return imageStep(id,fence,{state:'started',phase:'upload_intent',nextState:'started',nextPhase:'upload_verified',fileId:receipt.fileId});
  });},
  markImageSubmitIntent(id,fence){return tx(()=>imageStep(id,fence,{state:'started',phase:'upload_verified',nextState:'started',nextPhase:'submit_intent'}));},
  async reconcileImage(id,fence){
   const before=imageRow(id,fence),s=canonicalOrdinaryImageScope(JSON.parse(before.scope));
   if(!['started','needs_reconciliation'].includes(before.state)||!imageAllowed(s))return safeView(before);
   let verified=null;try{verified=await ordinaryImageAdapter.readback(s);}catch{}
   return tx(()=>{
    const current=imageRow(id,fence);
    if(!['started','needs_reconciliation'].includes(current.state)||current.scope!==before.scope||current.image_phase!==before.image_phase||current.image_file_id!==before.image_file_id)return safeView(current);
    if(imageAllowed(s)&&current.image_phase==='submit_intent'&&verified?.state==='delivered'&&verified.reason==='original_bytes_and_turn_verified'&&verified.canRetry===false&&
       verified.fileId===current.image_file_id&&uuid(verified.userTurnId)){
     db.prepare("UPDATE provider_node_leases SET state='settled',image_phase='delivered',updated_at=? WHERE request_id=?").run(now(),id);
     liveImageFences.delete(id);
     return safeView(byId.get(id));
    }
    if(imageAllowed(s)&&current.image_phase==='submit_intent'&&verified?.state==='pending'&&verified.canRetry===false)return safeView(current);
    // An upload intent, even without a known submit, retains the global
    // writer fence. No automatic replay, cancellation or text-only settlement.
    if(current.state==='started'){const r=transition(id,fence,['started'],'needs_reconciliation');liveImageFences.delete(id);return r;}
    return safeView(current);
   });
  },
  settle(id,fence,verifiedReceipt){
   return tx(()=>{
    const row=expect(id,fence);
    if(!['started','needs_reconciliation'].includes(row.state))throw Error('invalid_provider_lease_transition');
    if(row.transport!=='cdp')throw Error('provider_lease_transport_mismatch');
    const pin=JSON.parse(row.scope);
    if(verifiedReceipt?.requestId!==id||verifiedReceipt?.projectVerified!==true||verifiedReceipt?.completionVerified!==true||
      verifiedReceipt?.submitted!==true||verifiedReceipt?.status!=='complete'||
      !scopeFields.every(k=>pin[k]===verifiedReceipt[k])||
      !key(verifiedReceipt.userMessageId)||!key(verifiedReceipt.assistantMessageId)||
      verifiedReceipt.userMessageId===verifiedReceipt.assistantMessageId)throw Error('provider_lease_receipt_not_verified');
    return transition(id,fence,activeStates,'settled');
   });
  },
  settleOrdinary(id,fence,r){return tx(()=>{
   const row=expect(id,fence),pin=JSON.parse(row.scope);
   if(row.transport!=='ordinary_chrome'||!['started','needs_reconciliation'].includes(row.state))throw Error('invalid_ordinary_lease_transition');
   if(r?.requestId!==id||r.profileId!==pin.profileId||r.projectId!==pin.providerProjectId||r.conversationId!==pin.conversationId||r.payloadFingerprint!==row.payload_hash)throw Error('ordinary_lease_receipt_scope_mismatch');
   if(r.state==='not_submitted'&&r.submitted===false&&r.verifiedCompletion===false)return transition(id,fence,activeStates,'not_submitted');
   const source=v=>['platform_message','document_turn'].includes(v);
   const turn=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,180}$/.test(v);
   if(r.state!=='complete'||r.submitted!==true||r.verifiedCompletion!==true||r.eligibleForAutomation!==true||r.modelMode!=='instant'||r.modelVerified!==true||!turn(r.userTurnId)||!turn(r.replyTurnId)||r.userTurnId===r.replyTurnId||!source(r.userTurnSource)||!source(r.replyTurnSource)||typeof r.reply!=='string'||!r.reply.trim())throw Error('ordinary_lease_receipt_not_verified');
   return transition(id,fence,activeStates,'settled');
  });},
  close(){liveImageFences.clear();db.close();}
 });
}
