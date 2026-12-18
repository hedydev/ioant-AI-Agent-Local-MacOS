import {inspectLeaderQueue} from './team-leader-queue.mjs';
// One notification per tick; previously attempted revisions are not resent.
export function createLeaderScheduler({requests,members,execution,delivery,isReady,reportWork=()=>[]}){
 return {async tick(projectKey){
  const q=inspectLeaderQueue({requests,members,execution,projectKey});
  if(q.state==='empty'){const lead=members.list(projectKey).find(m=>m.role==='lead');if(lead?.session_key&&lead.state==='idle'&&!lead.task_id&&!execution.active(projectKey,lead.id)&&await isReady(projectKey,lead.id,lead.generation)===true){const item=reportWork(projectKey).find(r=>{const lane=execution.find(projectKey,lead.id,lead.generation,'product:'+r.id+':'+r.revision+':report:'+r.reportRevision);return !lane||lane.state==='cancelled';});if(item)return delivery.deliver({projectKey,memberId:lead.id,generation:lead.generation,requestId:item.id,revision:item.revision,reportRevision:item.reportRevision});}}
  if(q.state!=='ready_for_delivery'||await isReady(projectKey,q.memberId,q.generation)!==true)return {state:q.state,attempted:false};
  const item=q.pending.find(r=>{const lane=execution.find(projectKey,q.memberId,q.generation,r.deliveryKey);return !lane||lane.state==='cancelled';});
  if(!item)return {state:'awaiting_proposal_or_recovery',attempted:false};
  return delivery.deliver({projectKey,memberId:q.memberId,generation:q.generation,requestId:item.id,revision:item.revision});
 }};
}
