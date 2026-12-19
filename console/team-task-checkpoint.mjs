const key=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(x);
const reasons=new Set(['employee_reported_done','handoff_gate','blocker']);
const sha=x=>typeof x==='string'&&/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(x);
const summary=(task,state,extra={})=>({taskId:task.id,taskRevision:task.revision,taskState:task.state,state,...extra});
const covers=(a,b)=>a.id===b.id&&a.revision===b.revision&&a.state===b.state&&a.memberId===b.memberId;

export function createTeamTaskCheckpoint({tasks,dispatches,members,workspaces,git,reviews,execution}){
 const activeDispatch=(p,taskId)=>dispatches.unsettled(p).find(row=>row.task_id===taskId);
 const binding=(p,d)=>{
  const member=members.get(p,d.member_id);
  if(member.generation!==d.generation||member.dispatch_id!==d.id||member.task_id!==d.task_id||!member.session_key)
   throw Error('checkpoint_member_unverified');
  return member;
 };
 const response=(p,d)=>{
  const active=execution.active(p,d.member_id);
  const lane=execution.find(p,d.member_id,d.generation,'task:'+d.id);
  if(active){return active.state==='uncertain'?'response_uncertain':'response_in_progress';}
  return lane?.kind==='task'&&lane.state==='settled'?'settled':'response_unverified';
 };
 return async (p,{id,expectedRevision,reason,priorCommit}={})=>{
  if(!reasons.has(reason)||!key(p)||!key(id)||!Number.isSafeInteger(expectedRevision)||expectedRevision<1||
     (priorCommit!==undefined&&!sha(priorCommit)))throw Error('invalid_task_checkpoint');
  const task=tasks.get(p,id);
  if(task.revision!==expectedRevision)throw Error('stale_task_revision');
  if(task.state==='completed')return summary(task,'acceptance_recorded',{evidenceId:task.evidenceId??null});
  if(!['assigned','running','review','blocked'].includes(task.state))return summary(task,'task_not_running');
  const d=activeDispatch(p,id);
  if(!d||d.member_id!==task.memberId||d.state!=='acknowledged'||d.task_revision>task.revision)
   return summary(task,d?.state==='uncertain'?'dispatch_uncertain':'dispatch_unverified');
  const lease={memberId:d.member_id,generation:d.generation,dispatchId:d.id};
  const matches=w=>w.task_id===task.id&&w.dispatch_id===d.id&&w.member_id===d.member_id&&w.generation===d.generation&&w.state==='active';
  const row=workspaces.list(p).find(matches);
  const common={memberId:d.member_id,dispatchId:d.id,generation:d.generation};
  const laneState=response(p,d);
  if(laneState!=='settled')return summary(task,laneState,common);
  if(!row)return summary(task,'workspace_unverified',common);
  const matchedProof=(proof,w)=>proof?.verified===true&&proof.dispatchId===d.id&&proof.projectKey===p&&proof.id===w.id&&proof.branch===w.branch&&sha(proof.commit);
  try{
   const before=binding(p,d),initial=workspaces.assertOwner(p,row.id,lease);
   const gitView=await git.changes(initial);
   const head=await git.inspect(initial);
   const saved=dispatches.get(p,d.id),next=tasks.get(p,id),after=binding(p,d);
   const current=workspaces.assertOwner(p,row.id,lease);
   if(!covers(task,next)||saved.state!==d.state||saved.generation!==d.generation||saved.updated_at!==d.updated_at||
      before.session_key!==after.session_key||initial.updated_at!==current.updated_at||initial.base_commit!==current.base_commit||
      !matches(current)||response(p,d)!=='settled'||!matchedProof(gitView?.identity,current)||
      !matchedProof(head,current)||head.commit!==gitView.identity.commit||
      typeof gitView.status!=='string'||typeof gitView.committed!=='string'||gitView.clean!==(gitView.status.length===0))
    return summary(task,'checkpoint_changed',common);
   const commit=head.commit,baseCommit=current.base_commit,hasDiff=gitView.committed.length>0;
   const evidence={...common,commit,baseCommit,clean:gitView.clean,hasCommittedChanges:hasDiff,
    sameAsRequestedPrior:priorCommit===undefined?null:priorCommit===commit};
   if(!gitView.clean)return summary(task,'uncommitted_changes',evidence);
   if(commit===baseCommit||!hasDiff)return summary(task,'no_committed_change',evidence);
   const review=reviews.findForCommit(p,{taskId:id,commit,baseCommit,authorId:d.member_id});
   const test=review?.test_receipt&&['passed','failed'].includes(review.test_state)?review.test_state:'missing';
   const decision=review?.review_receipt&&['approved','rejected'].includes(review.review_state)?review.review_state:'missing';
   const proof={...evidence,test,review:decision,testEvidenceId:test==='missing'?null:review.test_receipt,
    reviewEvidenceId:decision==='missing'?null:review.review_receipt};
   if(test==='failed')return summary(task,'tests_failed',proof);
   if(decision==='rejected')return summary(task,'changes_requested',proof);
   if(test==='missing')return summary(task,'tests_missing',proof);
   if(task.state==='blocked')return summary(task,'task_blocked',proof);
   if(decision==='missing')return summary(task,'ready_for_review',proof);
   return summary(task,'ready_for_acceptance',proof);
  }catch{return summary(task,'workspace_unverified',common);}
 };
}
