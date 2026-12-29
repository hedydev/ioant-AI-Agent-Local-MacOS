// Only a separately opted-in, already-created ordinary Chrome employee is
// eligible. This is a textual proposal transport, not execution authority.
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(v);
const same=(a,b)=>!!a&&!!b&&['projectKey','memberId','generation','conversationId','accountId','projectId','writerNodeId','creationRequestId','creationPayloadHash'].every(k=>a[k]===b[k]);
const nativeTurn=(id,source)=>typeof id==='string'&&/^[a-zA-Z0-9_-]{1,180}$/.test(id)&&['document_turn','platform_message'].includes(source);
export function createOrdinaryOwnerProposalTransport({route,resolveScope,observeCreated,execution,allowed,purpose='owner-proposal'}){
 if(!route||typeof resolveScope!=='function'||typeof observeCreated!=='function'||!execution||typeof allowed!=='function')throw Error('ordinary_owner_proposal_not_configured');
 if(!['owner-proposal','plan-review'].includes(purpose))throw Error('ordinary_planning_purpose_invalid');
 const requestId='[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}',rev='[1-9][0-9]*';
 const proposalKey=new RegExp('^owner-proposal:'+requestId+':'+rev+'(?::retry:'+requestId+')?$');
 const leadDraftKey=new RegExp('^lead-plan:'+requestId+':'+rev+'(?::revise:'+rev+')?(?::(?:retry|followup):'+requestId+')?$');
 const invitationKey=new RegExp('^plan-review:'+requestId+':'+rev+':'+rev+'(?::retry:'+requestId+')?$');
 const lockKey=new RegExp('^lead-lock:'+requestId+':'+rev+':'+rev+':[A-Za-z0-9_-]{43}(?::part:(?:[1-9]|[1-9][0-9]|1[01][0-9]|120))?(?::retry:[23])?$');
 const reviewKey=new RegExp('^(?:lead-plan:'+requestId+':'+rev+'(?::revise:'+rev+')?(?::(?:retry|followup):'+requestId+')?|lead-lock:'+requestId+':'+rev+':'+rev+':[A-Za-z0-9_-]{43}(?::part:(?:[1-9]|[1-9][0-9]|1[01][0-9]|120))?(?::retry:[23])?|plan-review:'+requestId+':'+rev+':'+rev+'(?::retry:'+requestId+')?)$');
 const keyAllowed=k=>(purpose==='owner-proposal'?proposalKey:reviewKey).test(k??'');
 const current=s=>{
  const b=resolveScope(s);
  return b?.route==='ordinary_chrome'&&b.projectKey===s.projectKey&&b.memberId===s.memberId&&b.generation===s.generation&&b.conversationId===s.sessionKey&&uuid(b.conversationId)&&uuid(b.accountId)&&uuid(b.creationRequestId)&&/^sha256:[a-f0-9]{64}$/.test(b.creationPayloadHash??'')&&typeof b.writerNodeId==='string'&&route.available(b)?b:null;
 };
 const lane=(s,states)=>{
  const row=uuid(s.operationId)?execution.get(s.projectKey,s.operationId):null;
  return row?.id===s.operationId&&row.project===s.projectKey&&row.member===s.memberId&&row.generation===s.generation&&row.kind==='instruction'&&keyAllowed(row.work_key)&&states.includes(row.state);
 };
 async function ready(s){const b=current(s);return !!b&&await allowed(s.projectKey)===true&&await observeCreated(b)===true&&same(b,current(s))&&await allowed(s.projectKey)===true;}
 return Object.freeze({
  async ready(s){try{return await ready(s);}catch{return false;}},
  async send(s){
   const b=current(s);
   if(!b||!lane(s,['running'])||!await ready(s)||!same(b,current(s))||!lane(s,['running']))throw Error('ordinary_owner_proposal_send_denied');
   if(typeof s.text!=='string'||!s.text.trim()||Buffer.byteLength(s.text.trim())>40000)throw Error('ordinary_owner_proposal_payload_invalid');
   const result=await route.submit(b,{requestId:s.operationId,text:s.text});
   if(!result||['not_started','not_submitted','uncertain'].includes(result.state))throw Error('ordinary_owner_proposal_submission_unverified');
   return result;
  },
  async reviewObserved(s){
   const b=current(s),isLock=purpose==='plan-review'&&lockKey.test(execution.get(s.projectKey,s.operationId)?.work_key??'');if(purpose!=='owner-proposal'&&!isLock||!b||!lane(s,['running','uncertain'])||await allowed(s.projectKey)!==true||typeof route.reviewObserved!=='function')return null;
   const out=await route.reviewObserved(b,s.operationId),r=out?.receipt;
   if(!same(b,current(s))||await allowed(s.projectKey)!==true||!lane(s,['running','uncertain'])||out?.state!=='observed_reviewed'||r?.eligibleForAutomation!==false||r.verifiedCompletion!==true||r.submitted!==true||r.modelVerified!==false||r.modelMode!=='instant'||r.requestId!==s.operationId||r.profileId!==b.accountId||r.projectId!==b.projectId||r.conversationId!==b.conversationId||r.userTurnSource!=='observed_ui'||r.replyTurnSource!=='observed_ui'||typeof r.reply!=='string'||!r.reply.trim()||Buffer.byteLength(r.reply)>120000||r.reply.includes('\0'))return null;
   return {projectKey:s.projectKey,memberId:s.memberId,generation:s.generation,sessionKey:s.sessionKey,operationId:s.operationId,source:'observed_owner_review',reply:r.reply};
  },
  // An explicitly reviewed draft can use an observed exact reply only
  // with the existing request-bound reconcile credential and original native
  // model verification. It never becomes a native automated completion.
  async reviewObservedRevisionDraft(s){
   const b=current(s),k=execution.get(s.projectKey,s.operationId)?.work_key??'';
   if(purpose!=='plan-review'||!leadDraftKey.test(k)||!k.includes(':revise:')||!b||!lane(s,['running','uncertain'])||await allowed(s.projectKey)!==true||typeof route.reconcileObserved!=='function')return null;
   const out=await route.reconcileObserved(b,s.operationId),r=out?.receipt;
   if(!same(b,current(s))||await allowed(s.projectKey)!==true||!lane(s,['running','uncertain'])||out?.state!=='observed_complete'||r?.eligibleForAutomation!==false||r.verifiedCompletion!==true||r.submitted!==true||r.modelVerified!==true||r.modelMode!=='instant'||r.requestId!==s.operationId||r.profileId!==b.accountId||r.projectId!==b.projectId||r.conversationId!==b.conversationId||r.userTurnSource!=='observed_ui'||r.replyTurnSource!=='observed_ui'||typeof r.reply!=='string'||!r.reply.trim()||Buffer.byteLength(r.reply)>120000||r.reply.includes('\0'))return null;
   return {projectKey:s.projectKey,memberId:s.memberId,generation:s.generation,sessionKey:s.sessionKey,operationId:s.operationId,source:'observed_owner_revision_draft',reply:r.reply};
  },
  async inspect(s){
   const b=current(s);if(!b||!lane(s,['running','uncertain'])||await allowed(s.projectKey)!==true)return null;
   const out=await route.inspect(b,s.operationId),r=out?.receipt;
   if(!same(b,current(s))||await allowed(s.projectKey)!==true||!lane(s,['running','uncertain']))return null;
   if((purpose==='owner-proposal'||purpose==='plan-review'&&(leadDraftKey.test(execution.get(s.projectKey,s.operationId)?.work_key??'')||invitationKey.test(execution.get(s.projectKey,s.operationId)?.work_key??'')||lockKey.test(execution.get(s.projectKey,s.operationId)?.work_key??'')))&&out?.state==='not_submitted'&&r?.state==='not_submitted'&&r.requestId===s.operationId&&r.profileId===b.accountId&&r.projectId===b.projectId&&r.conversationId===b.conversationId&&r.submitted===false&&r.verifiedCompletion===false&&r.eligibleForAutomation===false&&!r.userTurnId&&!r.replyTurnId&&r.reply===null)
    return {projectKey:s.projectKey,memberId:s.memberId,generation:s.generation,sessionKey:s.sessionKey,operationId:s.operationId,verified:true,notSubmitted:true};
   if(out?.state!=='complete'||r?.eligibleForAutomation!==true||r.verifiedCompletion!==true||r.submitted!==true||r.modelVerified!==true||r.modelMode!=='instant'||r.requestId!==s.operationId||r.profileId!==b.accountId||r.projectId!==b.projectId||r.conversationId!==b.conversationId||!nativeTurn(r.userTurnId,r.userTurnSource)||!nativeTurn(r.replyTurnId,r.replyTurnSource)||r.userTurnId===r.replyTurnId||typeof r.reply!=='string'||!r.reply.trim()||Buffer.byteLength(r.reply)>40000||r.reply.includes('\0'))return null;
   return {projectKey:s.projectKey,memberId:s.memberId,generation:s.generation,sessionKey:s.sessionKey,operationId:s.operationId,verified:true,reply:r.reply};
  }
 });
}
