import {formatPlanReviewInvite} from './team-plan-reply.mjs';
import {planKey} from './team-plan-tree.mjs';

export function createPlanInvitationService({plans,members,execution,transport,stores,isReady,record}){
 const key=a=>{
  if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(a.id??'')||!planKey(a.memberId)||
     ![a.requestRevision,a.version].every(n=>Number.isSafeInteger(n)&&n>0))throw Error('invalid_plan_invitation');
  return 'plan-review:'+a.id+':'+a.requestRevision+':'+a.version;
 };
 const result=(lane,extra={})=>({state:lane.state,invitationId:lane.id,...extra});
 const MAX_ATTEMPTS=3;
 const latest=(p,m,k)=>{
  let lane=execution.find(p,m.id,m.generation,k),attempt=lane?1:0;
  while(lane&&['not_submitted','settled'].includes(lane.state)&&attempt<MAX_ATTEMPTS){
   const next=execution.find(p,m.id,m.generation,k+':retry:'+lane.id);
   if(!next)break;
   lane=next;attempt++;
  }
  return {lane,attempt};
 };
 const summary=(lane,attempt,correction=false)=>result(lane,correction?{state:attempt>=MAX_ATTEMPTS?'correction_limit':'correction_ready'}:
  lane.state==='not_submitted'&&attempt>=MAX_ATTEMPTS?{state:'retry_limit'}:{});
 // A completed invitation without any accepted or rejected feedback for this
 // member is not a decision. Ask again only in the identical discussion version.
 const missingFeedback=(p,a)=>{
  const room=plans.ownerRoomRead(p,{id:a.id,requestRevision:a.requestRevision});
  return room.state==='discussion'&&room.version===a.version&&room.assignedMemberIds.includes(a.memberId)&&
   !room.feedback.some(f=>f.memberId===a.memberId);
 };
 const shift=(p,lane,state)=>execution.transition(p,lane.id,{generation:lane.generation,expectedState:lane.state,state,verified:state!=='uncertain'});
 const bound=(p,m)=>({projectKey:p,memberId:m.id,generation:m.generation,sessionKey:m.session_key});
 const idle=m=>m.state==='idle'&&!m.task_id&&!!m.session_key;
 return {
  status(p,args,m,room){
   const {lane,attempt}=latest(p,m,key(args));
   const correction=lane?.state==='settled'&&room.state==='discussion'&&room.version===args.version&&
    room.assignedMemberIds.includes(m.id)&&!room.feedback.some(f=>f.memberId===m.id);
   return lane?summary(lane,attempt,correction):null;
  },
  async send(p,args){
   const workKey=key(args),scope=plans.inviteScope(p,args),m=scope.member, s=bound(p,m);
   const {lane:prior,attempt}=latest(p,m,workKey);
   const correction=prior?.state==='settled'&&missingFeedback(p,args);
   if((prior?.state==='not_submitted'||correction)&&attempt>=MAX_ATTEMPTS)return summary(prior,attempt,correction);
   if(prior&&!correction&&!['reserved','cancelled','not_submitted'].includes(prior.state))return result(prior);
   if((!prior||correction||prior.state==='not_submitted')&&execution.active(p,m.id))return {state:'blocked',reason:'employee_response_busy'};
   if(!idle(m)||isReady(p,m)!==true||await transport.ready(s,stores)!==true)return {state:'blocked'};
   if(correction&&!missingFeedback(p,args))return result(prior);
   const attemptKey=correction||prior?.state==='not_submitted'?workKey+':retry:'+prior.id:prior?.work_key??workKey;
   const lane=execution.reserve({projectKey:p,memberId:m.id,generation:m.generation,kind:'instruction',workKey:attemptKey});
   if(lane.state!=='reserved')return result(lane);
   let text;
   try{
    const checked=plans.inviteScope(p,args);
    if(correction&&!missingFeedback(p,args))throw Error('plan_feedback_already_recorded');
    if(!idle(checked.member)||checked.member.generation!==m.generation||checked.member.session_key!==m.session_key||
       isReady(p,checked.member)!==true)throw Error('plan_invitation_scope_changed');
    text=formatPlanReviewInvite({invitationId:lane.id,...checked,version:args.version,correction});
   }catch(e){shift(p,lane,'cancelled');throw e;}
   const running=shift(p,lane,'running');
   try{
    await transport.send({...s,operationId:lane.id,text},stores);
    record(p,{action:'plan.invite',outcome:'pending',targetId:m.id});
    return result(running);
   }catch{
    const uncertain=shift(p,running,'uncertain');
    record(p,{action:'plan.invite',outcome:'uncertain',targetId:m.id});
    return result(uncertain);
   }
  },
  async reconcile(p,args){
   const workKey=key(args);
   if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(args.invitationId??''))throw Error('invalid_plan_invitation');
   const lane=execution.get(p,args.invitationId);
   if(!lane||lane.kind!=='instruction'||lane.member!==args.memberId||!(lane.work_key===workKey||lane.work_key.startsWith(workKey+':retry:')))throw Error('plan_invitation_not_found');
   if(!['running','uncertain'].includes(lane.state))return result(lane);
   const m=members.get(p,lane.member);
   if(m.generation!==lane.generation||!m.session_key)throw Error('plan_assignee_changed');
   const receipt=await transport.inspect({...bound(p,m),operationId:lane.id},stores);
   if(receipt?.verified!==true||receipt.operationId!==lane.id||receipt.memberId!==lane.member||receipt.projectKey!==p||
      receipt.sessionKey!==m.session_key||receipt.generation!==lane.generation)return result(lane);
   if(receipt.notSubmitted===true){
    const current=latest(p,m,workKey);
    if(current.lane?.id!==lane.id)return result(lane);
    const retired=execution.recordPlanInvitationNotSubmitted(p,lane.id,{memberId:m.id,generation:m.generation,workKey:lane.work_key,verified:true});
    record(p,{action:'plan.reconcile',outcome:'not_submitted',targetId:m.id});
    return summary(retired,current.attempt);
   }
   let outcome='imported',count=0;
   try{count=plans.applyInvite(p,args,{generation:lane.generation,invitationId:lane.id,reply:receipt.reply});}
   catch(e){
    const status={plan_review_reply_invalid:'invalid_reply',plan_feedback_already_recorded:'existing_feedback',
     plan_version_conflict:'stale_plan',approved_request_required:'stale_plan',plan_assignee_changed:'stale_plan',
     plan_assignee_unavailable:'stale_plan',plan_feedback_not_assigned:'stale_plan',plan_lead_changed:'stale_plan'};
    if(!Object.hasOwn(status,e.message))throw e;
    outcome=status[e.message];
   }
   const settled=shift(p,lane,'settled');
   record(p,{action:'plan.reconcile',outcome:outcome==='imported'?'completed':'blocked',targetId:lane.member});
   return result(settled,{outcome,count});
  }
 };
}
