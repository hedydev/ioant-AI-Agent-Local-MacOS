const key=/^[a-zA-Z0-9_-]{1,128}$/u;
const idPattern=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/u;
export function createValidationArchive(raw){
 const rows=raw===undefined?[]:JSON.parse(raw);
 if(!Array.isArray(rows)||rows.length>30)throw Error('invalid_validation_archive');
 const index=new Map();
 for(const x of rows){
  if(!x||Object.keys(x).sort().join(',')!=='projectKey,requestId'||!key.test(x.projectKey??'')||!idPattern.test(x.requestId??''))throw Error('invalid_validation_archive');
  if(!index.has(x.projectKey))index.set(x.projectKey,new Set());
  const set=index.get(x.projectKey);
  if(set.has(x.requestId))throw Error('duplicate_validation_archive');
  set.add(x.requestId);
 }
 const hidden=(p,id)=>typeof id==='string'&&index.get(p)?.has(id)===true;
 return {
  hidden,
  entries:p=>index.get(p)?.size??0,
  requests:(p,rows)=>rows.filter(r=>!hidden(p,r.id)),
  tasks:(p,rows)=>rows.filter(r=>!hidden(p,r.productRequestId)),
  plans:(p,rows)=>rows.filter(r=>!hidden(p,r.requestId)),
  reports:(p,rows)=>rows.filter(r=>!hidden(p,r.request_id??r.requestId))
 };
}
const requestActions=new Set([
 'sendOwnerLeadProposal','reconcileOwnerLeadProposal','answerOwnerLeadClarification','beginAutonomousDelivery',
 'stageFinalizedTaskPlan','releaseFinalizedTaskPlan','sendLeadPlanFinalization','reconcileLeadPlanFinalization',
 'sendLeadPlanDraft','reconcileLeadPlanDraft','sendPlanInvitation','reconcilePlanInvitation','readPlanRoom','postPlanRoom',
 'decideProductReport','reconcileLeaderResponse','activateProductRequest','decideProductRequest'
]);
export function isArchivedValidationAction(archive,{projectKey,action,id}){
 return requestActions.has(action)&&archive.hidden(projectKey,id);
}
