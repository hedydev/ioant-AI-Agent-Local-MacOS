import {inspectLeaderQueue} from './team-leader-queue.mjs';
// One notification per tick; previously attempted revisions are not resent.
export function createLeaderScheduler({requests,members,execution,delivery,isReady}){
 return {async tick(projectKey){
  const q=inspectLeaderQueue({requests,members,execution,projectKey});
  if(q.state!=='ready_for_delivery'||await isReady(projectKey,q.memberId,q.generation)!==true)return {state:q.state,attempted:false};
  const item=q.pending.find(r=>{const lane=execution.find(projectKey,q.memberId,q.generation,r.deliveryKey);return !lane||lane.state==='cancelled';});
  if(!item)return {state:'awaiting_proposal_or_recovery',attempted:false};
  return delivery.deliver({projectKey,memberId:q.memberId,generation:q.generation,requestId:item.id,revision:item.revision});
 }};
}
