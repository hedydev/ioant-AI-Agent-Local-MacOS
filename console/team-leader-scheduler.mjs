import {inspectLeaderQueue} from './team-leader-queue.mjs';
// Alternate eligible work categories; never resend ambiguous or settled work.
export function createLeaderScheduler({requests,members,execution,delivery,isReady,reportWork=()=>[]}){
 const last=new Map();
 return {async tick(projectKey){
  const q=inspectLeaderQueue({requests,members,execution,projectKey});
  const lead=members.list(projectKey).find(m=>m.role==='lead');
  if(!lead?.session_key||lead.state!=='idle'||lead.task_id||execution.active(projectKey,lead.id)||await isReady(projectKey,lead.id,lead.generation)!==true)return {state:q.state,attempted:false};
  const eligible=key=>{const lane=execution.find(projectKey,lead.id,lead.generation,key);return !lane||lane.state==='cancelled';};
  const proposal=q.state==='ready_for_delivery'?q.pending.find(r=>eligible(r.deliveryKey)):null;
  const report=reportWork(projectKey).find(r=>eligible('product:'+r.id+':'+r.revision+':report:'+r.reportRevision));
  const useReport=!!report&&(!proposal||last.get(projectKey)==='proposal');
  const item=useReport?report:proposal;
  if(!item)return {state:q.state==='empty'?'empty':'awaiting_proposal_or_recovery',attempted:false};
  const result=await delivery.deliver({projectKey,memberId:lead.id,generation:lead.generation,requestId:item.id,revision:item.revision,...(useReport?{reportRevision:item.reportRevision}:{})});
  last.set(projectKey,useReport?'report':'proposal');
  return result;
 }};
}
