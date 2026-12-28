import {formatPlanReviewInvite} from './team-plan-reply.mjs';
import {planKey} from './team-plan-tree.mjs';

export function createPlanInvitationService({plans,members,execution,transport,stores,isReady,record}){
 const key=a=>{
  if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(a.id??'')||!planKey(a.memberId)||
     ![a.requestRevision,a.version].every(n=>Number.isSafeInteger(n)&&n>0))throw Error('invalid_plan_invitation');
  return 'plan-review:'+a.id+':'+a.requestRevision+':'+a.version;
 };
 const result=(lane,extra={})=>({state:lane.state,invitationId:lane.id,...extra});
 const shift=(p,lane,state)=>execution.transition(p,lane.id,{generation:lane.generation,expectedState:lane.state,state,verified:state!=='uncertain'});
 const bound=(p,m)=>({projectKey:p,memberId:m.id,generation:m.generation,sessionKey:m.session_key});
 const idle=m=>m.state==='idle'&&!m.task_id&&!!m.session_key;
 return {
  async send(p,args){
   const workKey=key(args),scope=plans.inviteScope(p,args),m=scope.member, s=bound(p,m);
   const prior=execution.find(p,m.id,m.generation,workKey);
   if(prior&&!['reserved','cancelled'].includes(prior.state))return result(prior);
   if(!prior&&execution.active(p,m.id))return {state:'blocked',reason:'employee_response_busy'};
   if(!idle(m)||isReady(p,m)!==true||await transport.ready(s,stores)!==true)return {state:'blocked'};
   const lane=execution.reserve({projectKey:p,memberId:m.id,generation:m.generation,kind:'instruction',workKey});
   if(lane.state!=='reserved')return result(lane);
   let text;
   try{
    const checked=plans.inviteScope(p,args);
    if(!idle(checked.member)||checked.member.generation!==m.generation||checked.member.session_key!==m.session_key||
       isReady(p,checked.member)!==true)throw Error('plan_invitation_scope_changed');
    text=formatPlanReviewInvite({invitationId:lane.id,...checked,version:args.version});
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
   if(!lane||lane.kind!=='instruction'||lane.member!==args.memberId||lane.work_key!==workKey)throw Error('plan_invitation_not_found');
   if(!['running','uncertain'].includes(lane.state))return result(lane);
   const m=members.get(p,lane.member);
   if(m.generation!==lane.generation||!m.session_key)throw Error('plan_assignee_changed');
   const receipt=await transport.inspect({...bound(p,m),operationId:lane.id},stores);
   if(receipt?.verified!==true||receipt.operationId!==lane.id||receipt.memberId!==lane.member||receipt.projectKey!==p||
      receipt.sessionKey!==m.session_key||receipt.generation!==lane.generation)return result(lane);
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
