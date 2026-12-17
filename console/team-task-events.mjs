// Internal event handlers. Evidence verification must bind the event,
// dispatch identity, generation and task revision to a trusted receipt.
export function createTeamTaskEventHandlers({tasks,verifyEvidence}={}){
 if(!tasks||typeof verifyEvidence!=='function')throw new Error('task_event_dependencies_required');
 const handler=state=>async event=>{
  const p=event.payload;
  if(!p||typeof p.taskId!=='string'||!Number.isSafeInteger(p.taskRevision)||typeof p.evidenceId!=='string')return {verified:false};
  if(await verifyEvidence(event)!==true)return {verified:false};
  const t=tasks.get(event.projectKey,p.taskId);
  if(t.revision===p.taskRevision+1&&t.state===state&&t.evidenceId===p.evidenceId)return {verified:true,replayed:true};
  if(t.revision!==p.taskRevision||t.memberId!==p.memberId)return {verified:false};
  tasks.transition(event.projectKey,p.taskId,{expectedRevision:p.taskRevision,state,evidenceId:p.evidenceId});
  return {verified:true};
 };
 return new Map([
  ['task.execution_started',handler('running')],
  ['task.review_ready',handler('review')],
  ['task.accepted',handler('completed')],
  ['task.execution_blocked',handler('blocked')]
 ]);
}
