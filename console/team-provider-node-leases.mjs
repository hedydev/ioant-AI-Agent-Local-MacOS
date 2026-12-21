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
 return Object.fromEntries(scopeFields.map(k=>[k,scope[k]]));
}
const activeStates=["held","started","needs_reconciliation"];
const safeView=r=>r?{requestId:r.request_id,state:r.state,leaseId:r.lease_id,scope:JSON.parse(r.scope),updatedAt:r.updated_at}:null;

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
 const byId=db.prepare('SELECT * FROM provider_node_leases WHERE request_id=?');
 const byLane=db.prepare("SELECT request_id FROM provider_node_leases WHERE conversation_id=? AND state IN ('held','started','needs_reconciliation')");
 const update=db.prepare('UPDATE provider_node_leases SET state=?,updated_at=? WHERE request_id=?');
 const insert=db.prepare("INSERT INTO provider_node_leases VALUES(?,?,?,?, 'held',?)");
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
  reserve({requestId,scope}){
   if(!key(requestId))throw Error('invalid_provider_request_id');
   const pin=checkedScope(scope),raw=JSON.stringify(pin);
   return tx(()=>{
    const prior=byId.get(requestId);
    if(prior){
     if(prior.scope!==raw)throw Error('provider_request_scope_conflict');
     return {state:'replayed',lease:safeView(prior)};
    }
    // Global Chat ID: never allow a second writer merely because a profile,
    // node, project or generation changed after a request started.
    if(byLane.get(pin.conversationId))return {state:'conversation_occupied'};
    insert.run(requestId,randomUUID(),pin.conversationId,raw,now());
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
    const pin=JSON.parse(row.scope);
    if(verifiedReceipt?.requestId!==id||verifiedReceipt?.projectVerified!==true||verifiedReceipt?.completionVerified!==true||
      verifiedReceipt?.submitted!==true||verifiedReceipt?.status!=='complete'||
      !scopeFields.every(k=>pin[k]===verifiedReceipt[k])||
      !key(verifiedReceipt.userMessageId)||!key(verifiedReceipt.assistantMessageId)||
      verifiedReceipt.userMessageId===verifiedReceipt.assistantMessageId)throw Error('provider_lease_receipt_not_verified');
    return transition(id,fence,activeStates,'settled');
   });
  },
  close(){db.close();}
 });
}
