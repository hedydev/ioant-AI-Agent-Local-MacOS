import {timingSafeEqual} from 'node:crypto';

const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(x);
const digest=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const sha=x=>typeof x==='string'&&/^[a-f0-9]{40}$/.test(x);
const key=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(x);
const tick=x=>Number.isSafeInteger(x)&&x>0;
const generation=x=>Number.isSafeInteger(x)&&x>0;
const validManifest=m=>m&&typeof m==='object'&&typeof m.name==='string'&&
  /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,95}$/.test(m.name)&&['image/png','image/jpeg'].includes(m.mime)&&
  ((m.mime==='image/png'&&/\.png$/i.test(m.name))||(m.mime==='image/jpeg'&&/\.jpe?g$/i.test(m.name)))&&
  Number.isSafeInteger(m.size)&&m.size>0&&m.size<=1024*1024&&digest(m.sha256);
const branch=x=>typeof x==='string'&&x.length<=128&&
  /^[a-zA-Z0-9_-]+(?:[/.][a-zA-Z0-9_-]+)*$/.test(x)&&!x.endsWith('.lock');
const allowedKinds=new Set(['read_reported','unavailable','revision_mismatch']);

export function createScreenshotEvidenceScope(value){
 const v=value??{};
 if(!key(v.teamProjectId)||!key(v.taskId)||!branch(v.branch)||!sha(v.commit)||!uuid(v.requestId)||!uuid(v.accountId)||
    typeof v.providerProjectId!=='string'||!/^g-p-[a-f0-9]{32}$/.test(v.providerProjectId)||!uuid(v.recipientChatId)||
    !key(v.senderMemberId)||!key(v.recipientMemberId)||v.senderMemberId===v.recipientMemberId||
    !generation(v.senderGeneration)||!generation(v.recipientGeneration)||!tick(v.reservedAt)||
    !validManifest(v.attachment)||v.syntheticAnswerDigest!==undefined&&!digest(v.syntheticAnswerDigest))
  throw Error('screenshot_evidence_scope_invalid');
 return Object.freeze({
  teamProjectId:v.teamProjectId,taskId:v.taskId,branch:v.branch,commit:v.commit,requestId:v.requestId,
  accountId:v.accountId,providerProjectId:v.providerProjectId,recipientChatId:v.recipientChatId,
  senderMemberId:v.senderMemberId,senderGeneration:v.senderGeneration,recipientMemberId:v.recipientMemberId,
  recipientGeneration:v.recipientGeneration,reservedAt:v.reservedAt,
  attachment:Object.freeze({name:v.attachment.name,mime:v.attachment.mime,size:v.attachment.size,sha256:v.attachment.sha256}),
  ...(v.syntheticAnswerDigest?{syntheticAnswerDigest:v.syntheticAnswerDigest}:{})
 });
}

export function parseScreenshotReadReport(text,scope){
 if(typeof text!=='string'||text.length>900)return null;
 const input=text.trim(), wrapped=input.match(/^<escape>\s*([^<>]*)\s*<\/escape>$/);
 let v;try{v=JSON.parse(wrapped?.[1]??input);}catch{return null;}
 if(!v||Array.isArray(v)||v.schema!==1||v.requestId!==scope.requestId||v.taskId!==scope.taskId||v.commit!==scope.commit)return null;
 if(v.kind==='synthetic_read'){
  if(Object.keys(v).sort().join(',')!=='answer,commit,kind,requestId,schema,taskId'||
     typeof v.answer!=='string'||!(/^[A-Z0-9]{8}$/.test(v.answer)))return null;
  return {kind:v.kind,answer:v.answer};
 }
 if(!allowedKinds.has(v.kind)||Object.keys(v).sort().join(',')!=='commit,kind,requestId,schema,taskId')return null;
 return {kind:v.kind};
}

const sameManifest=(a,b)=>validManifest(a)&&['name','mime','size','sha256'].every(k=>a[k]===b[k]);
function sameBinding(b,s){
 return !!b&&b.verified===true&&b.teamProjectId===s.teamProjectId&&b.accountId===s.accountId&&b.providerProjectId===s.providerProjectId&&
  b.recipientChatId===s.recipientChatId&&b.recipientMemberId===s.recipientMemberId&&b.recipientGeneration===s.recipientGeneration&&
  b.senderMemberId===s.senderMemberId&&b.senderGeneration===s.senderGeneration;
}
const output=(state,reason=null)=>({state,reason,canRetry:false});

// Provider evidence proves which bytes arrived and where. A reply is a separate
// result. For ordinary screenshots, a model's read claim stays a claim. A
// hidden challenge in a synthetic image is only an acceptance-test proof.
export function inspectEmployeeScreenshot({scope,binding,providerJob,conversation,hashSyntheticAnswer,now=Date.now()}){
 const s=createScreenshotEvidenceScope(scope), j=providerJob;
 if(!sameBinding(binding,s))return output('blocked','binding_not_verified');
 if(!j)return output('not_observed','provider_receipt_missing');
 if(j.accountId!==s.accountId||j.projectId!==s.providerProjectId||j.conversationId!==s.recipientChatId||j.requestId!==s.requestId||
    !uuid(j.id)||!tick(j.createdAt)||j.createdAt<s.reservedAt||j.createdAt>now)
  return output('blocked','provider_receipt_scope_mismatch');
 if(j.status==='uncertain')return output('uncertain','reconcile_original_job');
 if(j.status==='error'&&j.submissionAttempted===false&&j.submitted===false&&!j.userMessageId)
  return output('not_submitted','provider_confirmed_no_submit');
 if(['submitting','sent','streaming'].includes(j.status))return output('pending');
 if(j.status!=='complete'||j.submitted!==true||j.completionVerified!==true||j.projectVerified!==true)
  return output('unverified','provider_completion_unverified');
 if(j.attachmentsVerified!==true||!Array.isArray(j.attachmentsAccepted)||j.attachmentsAccepted.length!==1||
    !sameManifest(j.attachmentsAccepted[0],s.attachment))return output('unverified','screenshot_bytes_unverified');
 if(conversation?.id!==s.recipientChatId||conversation.projectId!==s.providerProjectId||conversation.complete!==true||
    !Array.isArray(conversation.messages)||!uuid(j.userMessageId)||!uuid(j.assistantMessageId))
  return output('delivered','active_readback_missing');
 const users=conversation.messages.filter(m=>m.id===j.userMessageId&&m.role==='user');
 const assistants=conversation.messages.filter(m=>m.id===j.assistantMessageId&&m.role==='assistant');
 const u=users[0],a=assistants[0];
 if(users.length!==1||assistants.length!==1||a.parentId!==u.id||a.endTurn!==true||a.status!=='finished_successfully'||
    !tick(u.createdAt)||!tick(a.createdAt)||u.createdAt<s.reservedAt||a.createdAt<u.createdAt||a.createdAt>now||
    typeof j.assistantText!=='string'||a.text!==j.assistantText)
  return output('delivered','reply_correlation_unverified');
 const report=parseScreenshotReadReport(a.text,s);
 if(!report)return output('delivered','structured_read_report_missing');
 if(report.kind==='unavailable'||report.kind==='revision_mismatch')return output('delivered',report.kind);
 if(report.kind==='read_reported')return output('read_reported');
 if(!s.syntheticAnswerDigest||typeof hashSyntheticAnswer!=='function')return output('delivered','challenge_not_authorized');
 const h=hashSyntheticAnswer(report.answer);
 if(!digest(h)||!timingSafeEqual(Buffer.from(h,'hex'),Buffer.from(s.syntheticAnswerDigest,'hex')))return output('delivered','challenge_answer_unverified');
 return output('synthetic_read_verified');
}
