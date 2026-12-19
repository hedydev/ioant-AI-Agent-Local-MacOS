import {continuationPrefix} from './team-continuation-index.mjs';

const valid=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(x);
const bounded=(v,max)=>typeof v==='string'&&!!v.trim()&&v.length<=max&&!/[\x00-\x08\x0b-\x1f\x7f]/.test(v);
const memberReady=m=>m?.session_key&&['idle','working','waiting'].includes(m.state);
const kinds=['review_request','blocker','handoff'];

export function createTeamTaskContinuation({tasks,dispatches,members,mailbox,execution,getPolicy,available}){
 async function enabled(p){
  if(!available)return null;
  let policy;try{policy=await getPolicy(p);}catch{return null;}
  return policy?.authorized===true&&policy.paused!==true&&policy.allowTaskContinuations===true?policy:null;
 }
 function active(p,taskId){
  const t=tasks.get(p,taskId);
  if(t.state!=='running'||!t.memberId)throw Error('continuation_task_not_running');
  const d=dispatches.unsettled(p).find(x=>x.task_id===taskId);
  if(d?.state!=='acknowledged'||d.member_id!==t.memberId||d.task_revision>=t.revision)
   throw Error('continuation_dispatch_unverified');
  const m=members.get(p,d.member_id);
  if(!memberReady(m)||m.generation!==d.generation||m.task_id!==taskId||m.dispatch_id!==d.id||m.role!==t.requiredRole)
   throw Error('continuation_scope_changed');
  return {t,d,m};
 }
 function currentLead(p,id,generation,sessionKey){
  const lead=members.get(p,id);
  if(!memberReady(lead)||lead.role!=='lead'||lead.generation!==generation||
     sessionKey!==undefined&&lead.session_key!==sessionKey)throw Error('continuation_lead_unverified');
  return lead;
 }
 const laneState=(p,b)=>execution.find(p,b.member,b.generation,'msg:'+b.message)?.state??'queued';
 function stopReport(p,b){
  return mailbox.replies(p,b.message).find(r=>r.sender===b.member&&r.recipient===b.lead&&kinds.includes(r.type))?.type??null;
 }
 function priorSettled(p,d,previous){
  if(previous){
   if(previous.generation!==d.generation)throw Error('continuation_scope_changed');
   if(stopReport(p,previous))throw Error('continuation_checkpoint_needed');
   if(laneState(p,previous)!=='settled')throw Error('continuation_waiting_for_reply');
  }else if(execution.find(p,d.member_id,d.generation,'task:'+d.id)?.state!=='settled')throw Error('continuation_waiting_for_reply');
  if(execution.active(p,d.member_id))throw Error('continuation_waiting_for_reply');
 }
 return {
  async status(p,{id}){
   if(!valid(id))throw Error('invalid_continuation');
   if(!await enabled(p))return {enabled:false};
   const {t,d}=active(p,id),prior=mailbox.latestContinuation(p,d.id);
   return {enabled:true,taskRevision:t.revision,round:prior?.round??0,memberId:d.member_id,
    state:prior?laneState(p,prior):execution.find(p,d.member_id,d.generation,'task:'+d.id)?.state??'unverified',
    checkpointReason:prior?stopReport(p,prior):null};
  },
  async queue(p,{id,expectedRevision,expectedRound,nextStep,reportBack},actor){
   if(!valid(id)||![expectedRevision,expectedRound].every(Number.isSafeInteger)||expectedRevision<1||expectedRound<0||
      !bounded(nextStep,450)||!bounded(reportBack,280))throw Error('invalid_continuation');
   const policy=await enabled(p);
   if(!policy)throw Error('continuation_disabled');
   const lead=currentLead(p,actor.memberId,actor.generation,actor.sessionKey);
   const {t,d,m}=active(p,id);
   if(m.id===lead.id||t.revision!==expectedRevision)throw Error('continuation_scope_changed');
   const cap=policy.maxTaskContinuationRounds??8;
   if(!Number.isSafeInteger(cap)||cap<1||cap>32||expectedRound>=cap)throw Error('continuation_round_limit');
   const next=expectedRound+1;
   const data={title:t.title,taskId:id,round:next,from:{name:lead.name,role:'lead'},to:{name:m.name,role:m.role},
    nextStep:nextStep.trim(),reportBack:reportBack.trim()};
   const body='同一任务的小步续轮。只做下一步，不改变已授权的需求、仓库、文件或工具边界，不发布。'
    +'回完说明进度；如果卡住或认为可以交付，请在同一任务回报，不自行验收。\n'+JSON.stringify(data);
   const {row,replayed}=mailbox.enqueueContinuation(p,{dispatchId:d.id,taskId:id,taskRevision:t.revision,round:next,
    leadId:lead.id,leadGeneration:lead.generation,memberId:m.id,generation:m.generation},body,
    previous=>priorSettled(p,d,previous));
   return {messageId:row.id,round:next,memberId:m.id,state:laneState(p,mailbox.continuationFor(p,row.id)),replayed};
  },
  async allowDelivery(p,row,generation){
   if(!row.request_key?.startsWith(continuationPrefix))return true;
   const policy=await enabled(p);
   if(!policy)return false;
   const scope=mailbox.continuationFor(p,row.id);
   if(!scope||scope.member!==row.recipient||scope.lead!==row.sender||scope.generation!==generation||
      row.request_key!==continuationPrefix+scope.dispatch+':'+scope.round)return false;
   const cap=policy.maxTaskContinuationRounds??8;
   if(!Number.isSafeInteger(cap)||cap<1||cap>32||scope.round>cap)return false;
   try{
    currentLead(p,scope.lead,scope.lead_generation);
    const {t,d}=active(p,scope.task);
    const previous=scope.round>1?mailbox.continuationRound(p,scope.dispatch,scope.round-1):null;
    if(previous&&stopReport(p,previous))return false;
    return t.revision===scope.task_revision&&d.id===scope.dispatch&&d.generation===scope.generation&&
     mailbox.latestContinuation(p,d.id)?.message===row.id&&!stopReport(p,scope);
   }catch{return false;}
  }
 };
}
