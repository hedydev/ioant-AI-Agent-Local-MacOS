import {createHash} from 'node:crypto';
const sha=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const id=v=>typeof v==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(v);
// A separate coordinator for ordinary Chrome, backed by the existing BR
// creation journal. The original Profile+node survive restart; do not map
// this receipt to a fabricated CDP job/runtime or fall back to another route.
export function createTeamOrdinaryChromeCreation({store,members,resolveTarget,clientFor,authorizeScope,verifyMembership,enrollment}){
 if(!store||!members||typeof resolveTarget!=='function'||typeof clientFor!=='function'||typeof authorizeScope!=='function'||typeof verifyMembership!=='function'||typeof enrollment?.prepare!=='function')throw Error('ordinary_creation_dependencies_required');
 const eligible=(p,m,g)=>{const r=members.get(p,m);return r?.generation===g&&r.session_key===null&&r.task_id===null&&(r.state==='unbound'||members.hasIdleReplacement?.(p,m,g)===true)?r:null;};
 const pinFor=row=>{const r=row.creationTransport;return r?.kind==='ordinary_chrome'?{nodeId:r.nodeId,profileId:r.profileId,projectId:row.project_id,projectKey:row.project_key,memberId:row.member_id,generation:row.generation}:null;};
 async function recover(p,requestId){
  const row=store.get(p,requestId),pin=pinFor(row);if(!pin||!await authorizeScope(p,row))throw Error('ordinary_creation_scope_denied');if(!['submitting','uncertain','acknowledged'].includes(row.state))return row;
  const client=clientFor(pin);if(!client)return row;const r=await client.inspect({profileId:pin.profileId,projectId:pin.projectId,requestId});
  if(!r||r.payloadFingerprint!==row.creationTransport.payloadHash||r.profileId!==pin.profileId||r.projectId!==pin.projectId||r.requestId!==requestId)return row;
  if(!await authorizeScope(p,row))throw Error('ordinary_creation_scope_changed');let current=store.get(p,requestId);if(current.state!==row.state)return current;
  if(r.state==='not_submitted'&&['submitting','uncertain'].includes(row.state))return store.transition(p,requestId,{expectedState:row.state,state:'not_submitted',jobId:requestId,verified:true});
  if(r.state!=='complete'||r.eligibleForAutomation!==true||r.modelVerified!==true||r.requestedMode!=='instant'||r.receiptSource!=='browser_submission'||!id(r.conversationId)||!await verifyMembership(pin,r.conversationId,r,row))return row;
  if(!await authorizeScope(p,row))throw Error('ordinary_creation_scope_changed');current=store.get(p,requestId);if(current.state!==row.state)return current;
  if(current.state==='submitting')current=store.transition(p,requestId,{expectedState:'submitting',state:'acknowledged',jobId:requestId,verified:true});
  return store.transition(p,requestId,{expectedState:current.state,state:'complete',jobId:requestId,conversationId:r.conversationId,model:{requestedMode:'instant',selectedMode:'instant',verified:true},verified:true});
 }
 return Object.freeze({
  async start({projectKey,memberId,expectedGeneration,accountId,projectId,continueEnrollment=false}){
   const member=eligible(projectKey,memberId,expectedGeneration),target=resolveTarget({projectKey,memberId,generation:expectedGeneration+1,accountId,projectId});
   if(!member||!target||target.profileId!==accountId||target.projectId!==projectId||target.projectKey!==projectKey||!id(accountId))throw Error('ordinary_creation_scope_denied');
   const plan={accountId,projectId,modelMode:'instant',text:'Application enrollment only. You are the assigned project employee for the '+member.role+' role. Do not call tools, assign work or take external actions. Reply: READY. Enrollment reference: '+sha([projectKey,memberId,expectedGeneration+1,accountId,projectId]).slice(0,32)+'.'};
   const scope={project_key:projectKey,member_id:memberId,generation:expectedGeneration+1,account_id:accountId,project_id:projectId};
   if(!await authorizeScope(projectKey,scope)||!eligible(projectKey,memberId,expectedGeneration))throw Error('ordinary_creation_scope_changed');
   const payloadHash='sha256:'+sha([accountId,projectId,plan.text,plan.modelMode]),pin={...target,projectKey,memberId,generation:scope.generation};
   const row=store.reserve({projectKey,memberId,generation:scope.generation,accountId,projectId,payloadDigest:sha(plan),continueEnrollment,transport:{kind:'ordinary_chrome',nodeId:pin.nodeId,profileId:accountId,payloadHash}});
   if(row.state!=='reserved')return recover(projectKey,row.request_id);
   const c=clientFor(pin);if(!c)throw Error('ordinary_creation_provider_unconfigured');store.transition(projectKey,row.request_id,{expectedState:'reserved',state:'submitting',verified:true});
   try{const result=await c.create({profileId:accountId,projectId,requestId:row.request_id,text:plan.text,modelMode:'instant'});if(!result)throw Error('ordinary_creation_receipt_unknown');return await recover(projectKey,row.request_id);}catch{const live=store.get(projectKey,row.request_id);return live.state==='submitting'?store.transition(projectKey,row.request_id,{expectedState:'submitting',state:'uncertain'}):live;}
  },recover,
  async retryNotSubmitted(p,requestId,{confirm,continueEnrollment=false,replacementNodeId=null}={}){
   const row=store.get(p,requestId),pin=pinFor(row);if(confirm!==true||!pin||row.state!=='not_submitted'||row.conversation_id||replacementNodeId!==null&&replacementNodeId!==pin.nodeId||!eligible(p,row.member_id,row.generation-1)||!await authorizeScope(p,row))throw Error('ordinary_creation_retry_not_eligible');
   const r=await clientFor(pin)?.inspect({profileId:pin.profileId,projectId:pin.projectId,requestId});
   if(!r||r.state!=='not_submitted'||r.requestId!==requestId||r.profileId!==pin.profileId||r.projectId!==pin.projectId||r.payloadFingerprint!==row.creationTransport.payloadHash||r.conversationId!==null||r.eligibleForAutomation!==false||!await authorizeScope(p,row)||!eligible(p,row.member_id,row.generation-1)||store.get(p,requestId).state!=='not_submitted')throw Error('ordinary_creation_retry_not_eligible');
   store.archiveUnsubmitted(p,requestId);
   return this.start({projectKey:p,memberId:row.member_id,expectedGeneration:row.generation-1,accountId:pin.profileId,projectId:pin.projectId,continueEnrollment});
  },
  async enroll(p,requestId){const row=store.get(p,requestId),pin=pinFor(row);if(!pin||row.state!=='complete'||row.verifiedInstant!==true||!await authorizeScope(p,row)||!eligible(p,row.member_id,row.generation-1))throw Error('ordinary_creation_membership_unverified');const r=await clientFor(pin)?.inspect({profileId:pin.profileId,projectId:pin.projectId,requestId});if(!r||r.state!=='complete'||r.eligibleForAutomation!==true||r.modelVerified!==true||r.requestedMode!=='instant'||r.receiptSource!=='browser_submission'||r.payloadFingerprint!==row.creationTransport.payloadHash||r.conversationId!==row.conversation_id||r.profileId!==pin.profileId||r.projectId!==pin.projectId||r.requestId!==requestId||!await verifyMembership(pin,row.conversation_id,r,row)||!await authorizeScope(p,row)||!eligible(p,row.member_id,row.generation-1))throw Error('ordinary_creation_membership_unverified');return enrollment.prepare(p,{memberId:row.member_id,expectedGeneration:row.generation-1,url:`https://chatgpt.com/g/${row.project_id}/c/${row.conversation_id}`});}
 });
}
