import {randomUUID} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';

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
const safeView=r=>r?{requestId:r.request_id,state:r.state,leaseId:r.lease_id,scope:JSON.parse(r.scope),transport:r.transport,payloadHash:r.payload_hash||null,updatedAt:r.updated_at}:null;

// Internal pilot ledger. It is intentionally not connected to the production
// dispatcher or an operator action. A trusted adapter must verify live binding
// and genuine receipts before using it to guard reads or writes.
export function openProviderNodeLeases(file,{now=Date.now}={}){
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
 return Object.freeze({
  inspect(requestId){return safeView(byId.get(requestId));},
  activeForConversation(id){return uuid(id)&&!!byLane.get(id);},
  activeForProject(p){if(!key(p))throw Error("invalid_project");return db.prepare("SELECT request_id,state FROM provider_node_leases WHERE json_extract(scope,'$.projectKey')=? AND state IN ('held','started','needs_reconciliation')").all(p);},
  reserve({requestId,scope,transport='cdp',payloadHash=''}){
   if(!['cdp','ordinary_chrome'].includes(transport))throw Error('invalid_provider_lease_transport');
   if(transport==='ordinary_chrome'&&!/^[a-f0-9]{64}$/.test(payloadHash)||transport==='cdp'&&payloadHash!=='')throw Error('invalid_provider_lease_payload');
   if(!key(requestId))throw Error('invalid_provider_request_id');
   const pin=checkedScope(scope),raw=JSON.stringify(pin);
   return tx(()=>{
    const prior=byId.get(requestId);
    if(prior){
     if(prior.scope!==raw||prior.transport!==transport||prior.payload_hash!==payloadHash)throw Error('provider_request_scope_conflict');
     return {state:'replayed',lease:safeView(prior)};
    }
    // Global Chat ID: never allow a second writer merely because a profile,
    // node, project or generation changed after a request started.
    if(byLane.get(pin.conversationId))return {state:'conversation_occupied'};
    insert.run(requestId,randomUUID(),pin.conversationId,raw,now(),transport,payloadHash);
    return {state:'reserved',lease:safeView(byId.get(requestId))};
   });
  },
  markStarting(id,fence){return tx(()=>transition(id,fence,['held'],'started'));},
  cancelUnsent(id,fence){return tx(()=>transition(id,fence,['held'],'not_submitted'));},
  markUncertain(id,fence){return tx(()=>transition(id,fence,['started'],'needs_reconciliation'));},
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
  settleOrdinaryObserved(id,fence,r){return tx(()=>{
   const row=expect(id,fence),pin=JSON.parse(row.scope);
   if(row.transport!=='ordinary_chrome'||row.state!=='needs_reconciliation'||!pin.creationRequestId)throw Error('invalid_ordinary_lease_transition');
   if(r?.requestId!==id||r.profileId!==pin.profileId||r.projectId!==pin.providerProjectId||r.conversationId!==pin.conversationId||r.payloadFingerprint!==row.payload_hash)throw Error('ordinary_lease_receipt_scope_mismatch');
   const turn=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,180}$/.test(v);
   if(r.state!=='complete'||r.submitted!==true||r.verifiedCompletion!==true||r.eligibleForAutomation!==false||r.modelMode!=='instant'||r.modelVerified!==true||!turn(r.userTurnId)||!turn(r.replyTurnId)||r.userTurnId===r.replyTurnId||r.userTurnSource!=='observed_ui'||r.replyTurnSource!=='observed_ui'||typeof r.reply!=='string'||!r.reply.trim()||Buffer.byteLength(r.reply)>120000)throw Error('ordinary_observed_receipt_not_verified');
   return transition(id,fence,activeStates,'settled');
  });},
  settleOrdinaryObservedReview(id,fence,r){return tx(()=>{
   const row=expect(id,fence),pin=JSON.parse(row.scope);
   if(row.transport!=='ordinary_chrome'||row.state!=='needs_reconciliation'||!pin.creationRequestId)throw Error('invalid_ordinary_lease_transition');
   if(r?.requestId!==id||r.profileId!==pin.profileId||r.projectId!==pin.providerProjectId||r.conversationId!==pin.conversationId||r.payloadFingerprint!==row.payload_hash)throw Error('ordinary_lease_receipt_scope_mismatch');
   const turn=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,180}$/.test(v);
   if(r.state!=='complete'||r.submitted!==true||r.verifiedCompletion!==true||r.eligibleForAutomation!==false||r.modelMode!=='instant'||r.modelVerified!==false||!turn(r.userTurnId)||!turn(r.replyTurnId)||r.userTurnId===r.replyTurnId||r.userTurnSource!=='observed_ui'||r.replyTurnSource!=='observed_ui'||typeof r.reply!=='string'||!r.reply.trim()||Buffer.byteLength(r.reply)>120000)throw Error('ordinary_observed_receipt_not_verified');
   return transition(id,fence,activeStates,'settled');
  });},
  close(){db.close();}
 });
}
