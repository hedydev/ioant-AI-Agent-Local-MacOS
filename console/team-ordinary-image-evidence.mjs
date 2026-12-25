// Ordinary Chrome image verification contract. This is intentionally read-only;
// a separate, explicitly granted upload/submit capability must precede it.
// No URL, base64, or filesystem path accepted from a job or from model output.
import {createHash} from 'node:crypto';
import {parseOwnerDmAttachments} from './team-owner-dm-attachments.mjs';
const keys=['nodeId','projectKey','memberId','generation','accountId','profileId','providerProjectId','conversationId','senderMemberId','senderGeneration','creationRequestId','creationPayloadHash'];
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(v);
const key=v=>typeof v==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(v);
const integer=v=>Number.isSafeInteger(v)&&v>0;
const digest=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const hash=v=>createHash('sha256').update(v).digest('hex');
const same=(a,b)=>!!a&&!!b&&keys.every(k=>a[k]===b[k]);
const manifestKeys=['name','mime','size','sha256'];
const sameManifest=(a,b)=>!!a&&!!b&&manifestKeys.every(k=>a[k]===b[k]);
const view=(state,reason)=>Object.freeze({state,reason,canRetry:false});
function validBinding(s){
 return !!s&&key(s.nodeId)&&key(s.projectKey)&&key(s.memberId)&&key(s.senderMemberId)&&s.memberId!==s.senderMemberId&&
   integer(s.generation)&&integer(s.senderGeneration)&&uuid(s.accountId)&&s.accountId===s.profileId&&uuid(s.conversationId)&&
   typeof s.providerProjectId==='string'&&/^g-p-[a-f0-9]{32}$/.test(s.providerProjectId)&&
   (s.creationRequestId===undefined&&s.creationPayloadHash===undefined||uuid(s.creationRequestId)&&/^sha256:[a-f0-9]{64}$/.test(s.creationPayloadHash||''));
}
function validManifest(m){
 return !!m&&typeof m.name==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,95}$/.test(m.name)&&
  ((m.mime==='image/png'&&/\.png$/i.test(m.name))||(m.mime==='image/jpeg'&&/\.jpe?g$/i.test(m.name)))&&integer(m.size)&&m.size<=1048576&&digest(m.sha256);
}
export function prepareOrdinaryImageEvidence({binding,requestId,text,attachments,reservedAt}){
 if(!validBinding(binding)||!uuid(requestId)||!integer(reservedAt)||typeof text!=='string'||!text.trim()||Buffer.byteLength(text.trim())>40000||!Array.isArray(attachments)||attachments.length!==1)throw Error('ordinary_image_scope_invalid');
 const parsed=parseOwnerDmAttachments(attachments);
 const attachment=parsed.manifest[0];
 if(!validManifest(attachment))throw Error('ordinary_image_manifest_invalid');
 const fingerprint=hash(JSON.stringify(['ordinary-image-v1',text.trim(),'instant',attachment]));
 return Object.freeze({scope:Object.freeze({...Object.fromEntries(keys.map(k=>[k,binding[k]])),requestId,reservedAt,attachment:Object.freeze({...attachment}),fingerprint}),wire:Object.freeze({...parsed.wire[0]})});
}
function validScope(s){return validBinding(s)&&uuid(s.requestId)&&integer(s.reservedAt)&&validManifest(s.attachment)&&digest(s.fingerprint);}
export function canonicalOrdinaryImageScope(input){
 if(!validScope(input))throw Error('ordinary_image_scope_invalid');
 return Object.freeze({...Object.fromEntries(keys.filter(k=>input[k]!==undefined).map(k=>[k,input[k]])),requestId:input.requestId,reservedAt:input.reservedAt,fingerprint:input.fingerprint,attachment:Object.freeze(Object.fromEntries(manifestKeys.map(k=>[k,input.attachment[k]])))});
}
function receiptMatches(r,s,clock){
 return r&&r.requestId===s.requestId&&r.profileId===s.profileId&&r.projectId===s.providerProjectId&&r.conversationId===s.conversationId&&
  r.payloadFingerprint===s.fingerprint&&integer(r.createdAt)&&r.createdAt>=s.reservedAt&&r.createdAt<=clock;
}
// Only a locally configured readback implementation may supply original bytes.
// A same-name UI chip or model reply is not original-byte evidence. If the
// platform does not expose a supported original-file readback, do not enable it.
export function createOrdinaryImageEvidenceReader({resolveBinding,readReceipt,readOriginal,capability,clock=Date.now}){
 if(typeof resolveBinding!=='function'||typeof readReceipt!=='function'||typeof readOriginal!=='function'||typeof capability!=='function')throw Error('ordinary_image_reader_unconfigured');
 async function fresh(s){try{const b=await resolveBinding(s);return b?.verified===true&&same(b,s);}catch{return false;}}
 const allowed=async s=>{try{return await capability(s)===true;}catch{return false;}};
 return async function inspect(input){
  if(!validScope(input))return view('blocked','binding_unverified');
  const s=canonicalOrdinaryImageScope(input);
  if(!await fresh(s))return view('blocked','binding_unverified');
  if(!await allowed(s))return view('blocked','original_file_readback_unavailable');
  let r;try{r=await readReceipt(s);}catch{return view('uncertain','receipt_read_failed');}
  if(!await fresh(s))return view('blocked','binding_changed');
  if(!receiptMatches(r,s,clock()))return view('unverified','receipt_scope_mismatch');
  if(r.state==='uncertain')return view('uncertain','reconcile_original_request');
  if(r.state==='not_submitted'&&r.submitted===false&&r.uploadAttempted===false&&r.submissionAttempted===false&&!r.userTurnId)return view('not_submitted','no_upload_or_submit');
  if(['dispatching','sent','streaming'].includes(r.state))return view('pending','await_original_receipt');
  if(r.state!=='complete'||r.submitted!==true||r.verifiedCompletion!==true||r.eligibleForAutomation!==true||r.modelVerified!==true||r.modelMode!=='instant'||
     r.userTurnSource!=='platform_message'||r.replyTurnSource!=='platform_message'||!uuid(r.userTurnId)||!uuid(r.replyTurnId)||r.userTurnId===r.replyTurnId)
    return view('unverified','exact_platform_turn_unverified');
  const a=r.attachmentReceipt;
  if(!a||a.source!=='platform_original_file'||a.userTurnId!==r.userTurnId||
     a.profileId!==s.profileId||a.projectId!==s.providerProjectId||a.conversationId!==s.conversationId||a.requestId!==s.requestId||!key(a.fileId)||
     a.count!==1||!sameManifest(a.manifest,s.attachment))
    return view('unverified','original_file_receipt_unverified');
  const file=Object.freeze({fileId:a.fileId,userTurnId:r.userTurnId});
  if(!await allowed(s)||!await fresh(s))return view('blocked','readback_authorization_changed');
  let original;try{original=await readOriginal(s,file);}catch{return view('uncertain','original_file_read_failed');}
  if(!await fresh(s)||!await allowed(s))return view('blocked','readback_authorization_changed');
  if(!original||original.source!=='platform_original_file'||original.fileId!==file.fileId||original.userTurnId!==file.userTurnId||
     original.profileId!==s.profileId||original.projectId!==s.providerProjectId||original.conversationId!==s.conversationId||original.requestId!==s.requestId||
     !sameManifest(original.manifest,s.attachment)||!Buffer.isBuffer(original.bytes)||original.bytes.length!==s.attachment.size||hash(original.bytes)!==s.attachment.sha256)
    return view('unverified','original_bytes_mismatch');
  return Object.freeze({...view('delivered','original_bytes_and_turn_verified'),fileId:file.fileId,userTurnId:file.userTurnId});
 };
}
