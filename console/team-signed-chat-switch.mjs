import {replacementTargetGeneration} from './team-chat-switch-readiness.mjs';
const digest=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const id=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(x);

export function createSignedChatSwitch({members,execution,verifyReady,validateCurrent,registerCandidate}){
 const result=(args,row,member)=>({
  state:member.generation===args.expectedGeneration+1&&member.state==='replacement_pending'&&!member.session_key?
   'awaiting_initialization':member.generation===args.expectedGeneration+2&&member.session_key===row.target_chat?'new_chat_bound':'needs_review',
  projectKey:args.projectKey,memberId:args.memberId,sourceGeneration:args.expectedGeneration,
  targetGeneration:replacementTargetGeneration(args.expectedGeneration),targetChatId:row.target_chat,signoffId:row.signoff_id,
  oldChatDetached:true,taskTransferred:false,dispatched:false
 });
 const checkIdentity=(args,row)=>{
  if(row.signoff_id!==args.signoffId||row.package_digest!==args.packageDigest||row.target_chat!==args.targetChatId)
   throw Error('signed_chat_stage_conflict');
 };
 function releaseReceiptFence(project,row){
  const lane=execution.get(project,row.lease_id);
  if(lane?.state==='reserved'&&lane.kind==='handoff'&&lane.member===row.member_id&&lane.generation===row.source_generation&&
    lane.work_key==='chat-switch:'+row.signoff_id)
   execution.transition(project,lane.id,{generation:lane.generation,expectedState:'reserved',state:'cancelled',verified:true});
 }
 function validateArgs(args){
  if(![args?.projectKey,args?.memberId,args?.signoffId,args?.targetChatId].every(id)||!digest(args.packageDigest)||
   !digest(args.expectedDigest)||replacementTargetGeneration(args.expectedGeneration)===null)throw Error('signed_chat_stage_invalid');
 }
 return {
  status(args,{releaseFence=false}={}){
   validateArgs(args);
   const row=members.signedStage(args.projectKey,args.memberId,args.expectedGeneration);
   if(!row)return null;
   checkIdentity(args,row);
   const member=members.get(args.projectKey,args.memberId),state=result(args,row,member);
   if(releaseFence&&state.state!=='needs_review')releaseReceiptFence(args.projectKey,row);
   return state;
  },
  async stage(args){
   validateArgs(args);if(args.confirm!==true)throw Error('signed_chat_stage_confirmation_required');
   const prior=this.status(args,{releaseFence:true});if(prior)return prior;
   const proof=await verifyReady(args);
   if(proof?.state!=='ready_for_operator_review'||proof.bindingChanged!==false||proof.taskTransferred!==false||
    proof.dispatched!==false||proof.checks?.oldAccess!=='revoked'||proof.projectKey!==args.projectKey||proof.memberId!==args.memberId||
    proof.generation!==args.expectedGeneration||proof.packageDigest!==args.packageDigest||
    proof.targetGeneration!==replacementTargetGeneration(args.expectedGeneration))throw Error('signed_chat_stage_not_ready');
   // No awaits after reservation. The leased employee cannot receive another
   // mediated execution between the final checks and the member transaction.
   const {projectKey:p,memberId:m,expectedGeneration:g}=args;
   const targetGeneration=replacementTargetGeneration(g);
   const raced=this.status(args,{releaseFence:true});if(raced)return raced;
   const lane=execution.reserve({projectKey:p,memberId:m,generation:g,kind:'handoff',workKey:'chat-switch:'+args.signoffId});
   if(lane.state!=='reserved')throw Error('signed_chat_switch_lease_unavailable');
   try{
    const current=validateCurrent(args,lane);
    if(!current?.oldChat||current.oldChat===args.targetChatId)throw Error('signed_chat_stage_stale');
    const candidate=registerCandidate(args,{...current,targetGeneration});
    if(candidate?.chatId!==args.targetChatId||candidate.generation!==targetGeneration||candidate.verified!==true)
     throw Error('signed_chat_candidate_unverified');
    const row=members.stageSignedIdleReplacement(p,m,{expectedGeneration:g,oldChat:current.oldChat,targetChat:args.targetChatId,
     signoffId:args.signoffId,packageDigest:args.packageDigest,leaseId:lane.id,oldAccessRevoked:true});
    return result(args,row,members.get(p,m));
   }finally{
    const current=execution.get(p,lane.id);
    if(current?.state==='reserved'&&current.generation===g)execution.transition(p,lane.id,{generation:g,expectedState:'reserved',state:'cancelled',verified:true});
   }
  }
 };
}
