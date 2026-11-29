// Present a verified release separately from the immutable historical receipt.
import {createHash} from 'node:crypto';
import {join} from 'node:path';
import {privateRead} from '../../console/private-files.mjs';
export async function computerLaneRecoveryReceipt(store,record){
 try{
  const text=await privateRead(join(store.dir,'lane-recovery',record.operationId+'.audit.json'));
  if(text.length>16384)throw Error('audit_too_large');
  const a=JSON.parse(text),e=a.evidence;
  const original=await privateRead(store.path(record.operationId));
  if(a.state!=='released'||a.originalReceiptPreserved!==true||a.executionInvoked!==false||a.effectsVerified!==false||
   e?.operationId!==record.operationId||e.project!==record.job?.project||e.receiptSha!==createHash('sha256').update(original).digest('hex')||
   !['done','failed','killed','timeout','gateway_replaced'].includes(a.nativeCompletion))throw Error('audit_mismatch');
  return {state:'released',nativeCompletion:a.nativeCompletion,effectsVerified:false,originalReceiptPreserved:true,doNotRepeat:true};
 }catch(e){return e.code==='ENOENT'?null:{state:'unverified',reason:'lane_recovery_audit_unverified'};}
}
