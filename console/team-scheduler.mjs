// Pure scheduling planner. The dispatcher must revalidate and atomically
// reserve task, member, and workspace before performing any side effect.
export function planTeamDispatch({projectKey,tasks=[],members=[],health=[],paused=false,maxParallel=4,allowHierarchicalExecution=false}={}){
 if(typeof projectKey!=='string'||!projectKey||!Array.isArray(tasks)||!Array.isArray(members)||!Array.isArray(health)||!Number.isSafeInteger(maxParallel)||maxParallel<1||maxParallel>64)throw new Error('invalid_scheduler_input');
 if(paused)return {assignments:[],blocked:[],reason:'project_paused'};
 const local=tasks.filter(t=>t.projectKey===projectKey);
 const byId=new Map(local.map(t=>[t.id,t]));
 if(byId.size!==local.length)throw new Error('duplicate_task');
 const team=members.filter(m=>m.project_key===projectKey);
 const states=new Map(health.filter(h=>h.projectKey===projectKey).map(h=>[h.memberId,h]));
 const active=team.filter(m=>m.task_id!==null&&m.task_id!==undefined).length;
 let capacity=Math.max(0,maxParallel-active);
 const available=team.filter(m=>{
  const h=states.get(m.id);
  return m.state==='idle'&&m.task_id===null&&m.session_key&&h?.generation===m.generation&&h.state==='idle'&&!h.freezeDispatch;
 }).sort((a,b)=>a.id.localeCompare(b.id));
 const assignments=[],blocked=[];
 const ready=local.filter(t=>t.state==='ready').sort((a,b)=>(b.priority??0)-(a.priority??0)||(a.createdAt??0)-(b.createdAt??0)||a.id.localeCompare(b.id));
 const reserved=new Set(team.map(m=>m.task_id).filter(Boolean));
 for(const t of ready){
  if(t.executionHold===true||t.hierarchicalPlan&&(t.executionHold!==false||allowHierarchicalExecution!==true)){blocked.push({taskId:t.id,reason:'execution_on_hold'});continue;}
  if(reserved.has(t.id)){blocked.push({taskId:t.id,reason:'already_assigned'});continue;}
  if(!Array.isArray(t.dependencies)||t.dependencies.some(id=>byId.get(id)?.state!=='completed')){blocked.push({taskId:t.id,reason:'dependencies_pending'});continue;}
  if(!capacity){blocked.push({taskId:t.id,reason:'parallel_limit'});continue;}
  const role=t.requiredRole??'developer';
  const index=available.findIndex(m=>m.role===role&&(!t.hierarchicalPlan||m.id===t.hierarchicalPlan.memberId&&m.generation===t.hierarchicalPlan.generation)&&(!t.authorMemberId||role!=='reviewer'||m.id!==t.authorMemberId));
  if(index<0){blocked.push({taskId:t.id,reason:t.hierarchicalPlan?'pinned_member_unavailable':'no_eligible_member'});continue;}
  const m=available.splice(index,1)[0];
  assignments.push({projectKey,taskId:t.id,taskRevision:t.revision,memberId:m.id,generation:m.generation});
  reserved.add(t.id);capacity--;
 }
 return {assignments,blocked,reason:null};
}
