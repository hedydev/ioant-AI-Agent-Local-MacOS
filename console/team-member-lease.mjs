// Internal coordinator. A partial reservation stays held until reconciled.
export function createTeamMemberLease({members,tasks,dispatches}={}){
 if(!members||!tasks||!dispatches)throw new Error('member_lease_dependencies_required');
 function inspect(s){
  const d=dispatches.get(s.projectKey,s.dispatchId);
  if(d.task_id!==s.taskId||d.member_id!==s.memberId||d.generation!==s.generation||d.task_revision!==s.taskRevision||d.state!=='reserved')throw new Error('dispatch_scope_mismatch');
  const m=members.get(s.projectKey,s.memberId),t=tasks.get(s.projectKey,s.taskId);
  if(m.generation!==s.generation||!m.session_key||m.role!==t.requiredRole||t.executionHold===true||t.hierarchicalPlan&&
    (t.executionHold!==false||m.id!==t.hierarchicalPlan.memberId||m.generation!==t.hierarchicalPlan.generation))throw new Error('member_scope_mismatch');
  return {m,t};
 }
 function verify(s){
  const {m,t}=inspect(s);
  return m.state==='working'&&m.task_id===s.taskId&&m.dispatch_id===s.dispatchId&&t.state==='assigned'&&t.memberId===s.memberId&&t.revision===s.taskRevision+1;
 }
 return {
  acquire(s){
   const {m,t}=inspect(s);
   if(verify(s))return {dispatchId:s.dispatchId,verified:true};
   if(t.state!=='ready'||t.revision!==s.taskRevision)throw new Error('task_revision_changed');
   members.claimTask(s.projectKey,s.memberId,{taskId:s.taskId,dispatchId:s.dispatchId,sessionKey:m.session_key,generation:s.generation});
   tasks.transition(s.projectKey,s.taskId,{expectedRevision:s.taskRevision,state:'assigned',memberId:s.memberId,assignmentGeneration:s.generation});
   if(!verify(s))throw new Error('member_lease_unverified');
   return {dispatchId:s.dispatchId,verified:true};
  },
  verify
 };
}
