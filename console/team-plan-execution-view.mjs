// Project state projection only. Never transitions tasks, starts, or verifies a deployment.
const accepted=t=>t?.state==='completed'&&typeof t.evidenceId==='string'&&!!t.evidenceId;
const pendingDeps=(t,byTask)=>t.dependencies.filter(id=>!accepted(byTask.get(id)));
const metrics=()=>({total:0,accepted:0,active:0,review:0,blocked:0,waiting:0,notGenerated:0});
const risk=new Set(['blocked','cancelled','dependency_blocked','binding_changed','delivery_uncertain','completion_unverified','integrity_warning','member_unavailable']);
const active=new Set(['working','assigned','dispatching']);

function leafStatus(t,{members,byTask,dispatch,paused,executionEnabled}){
 if(t.state==='completed')return accepted(t)?'accepted':'completion_unverified';
 if(t.state==='cancelled'||t.state==='blocked')return t.state;
 if(dispatch?.state==='uncertain')return 'delivery_uncertain';
 if(t.state==='review')return t.evidenceId?'awaiting_acceptance':'integrity_warning';
 if(t.state==='running')return 'working';
 if(t.state==='assigned')return dispatch?.state==='sending'||dispatch?.state==='reserved'?'dispatching':'assigned';
 if(t.state!=='ready')return 'integrity_warning';
 if(t.executionHold!==false||!executionEnabled)return 'awaiting_release';
 const m=members.get(t.hierarchicalPlan.memberId);
 if(!m||m.generation!==t.hierarchicalPlan.generation||m.role!==t.requiredRole)return 'binding_changed';
 const missing=pendingDeps(t,byTask).map(id=>byTask.get(id));
 if(missing.some(d=>!d||['blocked','cancelled','completed'].includes(d.state)))return 'dependency_blocked';
 if(missing.length)return 'waiting_dependencies';
 if(!['idle','working','waiting'].includes(m.state))return 'member_unavailable';
 if(paused)return 'project_paused';
 return m.state==='working'||m.task_id?'member_busy':'awaiting_dispatch';
}
function count(m,status){
 m.total++;
 if(status==='accepted')m.accepted++;
 else if(status==='awaiting_acceptance')m.review++;
 else if(risk.has(status))m.blocked++;
 else if(active.has(status))m.active++;
 else if(status==='not_generated')m.notGenerated++;
 else m.waiting++;
}
export function projectPlanExecution({plans=[],tasks=[],members=[],dispatches=[],paused=false,executionEnabled=false}){
 const roster=new Map(members.map(m=>[m.id,m]));
 const byTask=new Map(tasks.map(t=>[t.id,t]));
 const byDispatch=new Map(dispatches.map(d=>[d.task_id,d]));
 const scoped=new Map();
 for(const task of tasks.filter(t=>t.hierarchicalPlan)){
  const key=JSON.stringify([task.productRequestId,task.approvedRevision,task.hierarchicalPlan.version]);
  const rows=scoped.get(key)??[];rows.push(task);scoped.set(key,rows);
 }
 return plans.filter(p=>p.state==='finalized').map(p=>{
  const exact=scoped.get(JSON.stringify([p.requestId,p.requestRevision,p.version]))??[];
  const leaves=p.nodes.filter(n=>n.kind==='task');
  const byNode=new Map(exact.map(t=>[t.hierarchicalPlan.nodeId,t]));
  const consistent=exact.length===leaves.length&&byNode.size===leaves.length&&leaves.every(n=>{
   const t=byNode.get(n.id);
   return t?.hierarchicalPlan.memberId===n.memberId&&t.hierarchicalPlan.generation===n.generation&&
    t.requiredRole===n.requiredRole&&Array.isArray(t.dependencies)&&t.dependencies.length===n.dependsOn.length&&
    n.dependsOn.every(nodeId=>t.dependencies.includes(byNode.get(nodeId)?.id));
  });
  const indexes=new Map(p.nodes.map(n=>[n.id,n]));
  const totals=metrics(),groups=new Map(p.nodes.filter(n=>n.kind!=='task').map(n=>[n.id,metrics()]));
  const items=leaves.map(n=>{
   const t=byNode.get(n.id);
   const status=!exact.length?'not_generated':!consistent?'integrity_warning':
    leafStatus(t,{members:roster,byTask,dispatch:byDispatch.get(t.id),paused,executionEnabled});
   count(totals,status);
   let parent=n.parentId;
   const visited=new Set();
   while(groups.has(parent)&&!visited.has(parent)){visited.add(parent);count(groups.get(parent),status);parent=indexes.get(parent).parentId;}
   const dependencies=consistent?pendingDeps(t,byTask).map(id=>({taskId:id,title:byTask.get(id)?.title??'未找到的依赖'})):[];
   return {nodeId:n.id,taskId:consistent?t.id:null,memberId:n.memberId,status,
    evidenceId:consistent&&t.evidenceId?t.evidenceId:null,dependencies};
  });
  const state=!exact.length?'not_generated':!consistent?'integrity_warning':totals.accepted===totals.total?'accepted':
   totals.blocked?'attention':totals.review?'awaiting_acceptance':totals.active?'working':
   exact.every(t=>t.executionHold===true)?'awaiting_release':'waiting';
  return {requestId:p.requestId,requestRevision:p.requestRevision,version:p.version,state,totals,items,
   groups:[...groups.entries()].map(([nodeId,totals])=>({nodeId,totals})),
   updatedAt:Math.max(p.updatedAt??0,...exact.map(t=>t.updatedAt??t.createdAt??0))};
 });
}
