import {planTeamDispatch} from './team-scheduler.mjs';
import {isDeliveryCommit} from './team-delivery-evidence.mjs';

const exact=(r,t)=>t.projectKey===r.projectKey&&t.productRequestId===r.id&&t.approvedRevision===r.requestRevision&&
 t.hierarchicalPlan?.version===r.version&&t.hierarchicalPlan.path?.[0]?.id===r.phaseId;

export function planNativeDeliveryAssignments(run,{tasks,members,health,maxParallel}){
 const selected=new Set(tasks.filter(t=>exact(run,t)&&t.executionHold===false).map(t=>t.id));
 // Preserve complete predecessor rows when planning, but never offer a ready
 // task outside the authorized phase to the scheduler.
 const visible=tasks.filter(t=>t.state!=='ready'||selected.has(t.id));
 return planTeamDispatch({projectKey:run.projectKey,tasks:visible,members,health,maxParallel,allowHierarchicalExecution:true})
  .assignments.filter(t=>selected.has(t.taskId));
}

export function nativePhaseReviewEvidence(run,tasks,reviews,expected){
 const selected=tasks.filter(t=>exact(run,t));
 if(!selected.length||!Array.isArray(expected)||expected.length!==selected.length||
    new Set(selected.map(t=>t.hierarchicalPlan.nodeId)).size!==selected.length||
    selected.some(t=>!expected.includes(t.hierarchicalPlan.nodeId)))return null;
 const result=[];
 for(const t of selected){
  if(t.executionHold!==false||t.state!=='completed'||t.memberId!==t.hierarchicalPlan.memberId||typeof t.evidenceId!=='string')return null;
  const review=reviews.get(run.projectKey,t.evidenceId);
  if(review?.project_key!==run.projectKey||review.task_id!==t.id||review.author_id!==t.memberId||
     review.review_state!=='approved'||review.test_state!=='passed'||!review.review_receipt||!review.test_receipt||
     !isDeliveryCommit(review.commit_sha)||!isDeliveryCommit(review.base_sha)||review.commit_sha===review.base_sha)return null;
  result.push({taskId:t.id,memberId:t.memberId,generation:t.hierarchicalPlan.generation,
   reviewId:t.evidenceId,commit:review.commit_sha,baseCommit:review.base_sha});
 }
 return result;
}

export function createTeamDeliveryNativePhase({authorize,open,readTasks,readPhaseNodes,reviews,progress,inspectCandidate}){
 if([authorize,open,readTasks,readPhaseNodes,progress,inspectCandidate].some(f=>typeof f!=='function')||typeof reviews?.get!=='function')
  throw Error('native_delivery_adapter_required');
 return {
  async start(run){
   if(await authorize(run)!==true)throw Error('native_delivery_disabled');
   return open(run);
  },
  async inspect(run){
   if(await authorize(run)!==true)return null;
   const rows=readTasks(run.projectKey);
   const reviewed=nativePhaseReviewEvidence(run,rows,reviews,readPhaseNodes(run));
   if(!reviewed){await progress(run);return null;}
   const observed=await inspectCandidate(run,reviewed);
   if(await authorize(run)!==true||observed?.verified!==true||observed.operationId!==run.operationId||
      observed.projectKey!==run.projectKey||observed.targetId!==run.targetId||observed.baseCommit!==run.baseCommit||
      !isDeliveryCommit(observed.commit)||observed.commit===run.baseCommit||!Array.isArray(observed.includedReviewIds)||
      observed.includedReviewIds.length!==reviewed.length||
      !reviewed.every(r=>observed.includedReviewIds.includes(r.reviewId)))return null;
   const latest=nativePhaseReviewEvidence(run,readTasks(run.projectKey),reviews,readPhaseNodes(run));
   if(JSON.stringify(latest)!==JSON.stringify(reviewed))return null;
   return {verified:true,operationId:run.operationId,projectKey:run.projectKey,targetId:run.targetId,
    step:'implement',outcome:'passed',baseCommit:run.baseCommit,commit:observed.commit};
  }
 };
}
