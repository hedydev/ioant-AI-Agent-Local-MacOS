import {randomUUID} from 'node:crypto';
import {planKey,validateTeamPlan} from './team-plan-tree.mjs';

function describe(plan){
 if(plan?.state!=='finalized'||!planKey(plan.requestId)||![plan.requestRevision,plan.version].every(n=>Number.isSafeInteger(n)&&n>0))
  throw Error('finalized_plan_required');
 const view=new Map();
 const graph=validateTeamPlan(plan.nodes.map(({generation,...node})=>{
  if(node.kind==='task'){
   if(!Number.isSafeInteger(generation)||generation<1)throw Error('plan_assignee_changed');
   view.set(node.id,generation);
  }
  return node;
 }));
 const byId=new Map(graph.map(n=>[n.id,n]));
 const leaves=graph.filter(n=>n.kind==='task').map(n=>{
  const path=[];
  for(let p=n.parentId;p!==null;p=byId.get(p).parentId)path.unshift({id:p,title:byId.get(p).title});
  return {...n,generation:view.get(n.id),path};
 });
 return {graph,leaves};
}
const tagged=t=>t.hierarchicalPlan;
export function createHierarchicalTaskBatch({db,tx,hasRole}){
 const items=(p,plan)=>db.prepare('SELECT data FROM team_plan_tasks WHERE project_key=?').all(p)
  .map(r=>JSON.parse(r.data)).filter(t=>t.productRequestId===plan.requestId);
 function consistent(existing,plan,leaves){
  if(existing.length!==leaves.length)throw Error('hierarchical_batch_conflict');
  const byNode=new Map(existing.map(t=>[tagged(t)?.nodeId,t]));
  if(byNode.size!==leaves.length)throw Error('hierarchical_batch_conflict');
  return leaves.map(n=>{
   const row=byNode.get(n.id),h=tagged(row??{});
   if(!row||row.approvedRevision!==plan.requestRevision||h?.version!==plan.version||h.size!==leaves.length||
      h.memberId!==n.memberId||h.generation!==n.generation||row.requiredRole!==n.requiredRole||
      !Array.isArray(row.dependencies)||JSON.stringify(row.dependencies)!==JSON.stringify(n.dependsOn.map(d=>byNode.get(d)?.id)))
    throw Error('hierarchical_batch_conflict');
   return row;
  });
 }
 return {
  stage(p,plan,verifyAssignee){
   if(!planKey(p)||typeof verifyAssignee!=='function')throw Error('invalid_hierarchical_batch');
   const {leaves}=describe(plan);
   return tx(()=>{
    const existing=items(p,plan);
    if(existing.length)return {tasks:consistent(existing,plan,leaves),replayed:true};
    for(const n of leaves)if(!hasRole(p,n.requiredRole)||verifyAssignee(n)!==true)throw Error('plan_assignee_changed');
    const ids=new Map(leaves.map(n=>[n.id,randomUUID()]));
    const tasks=leaves.map((n,planIndex)=>({
     projectKey:p,id:ids.get(n.id),title:n.title,requirements:n.requirements,acceptance:n.acceptance,
     dependencies:n.dependsOn.map(d=>ids.get(d)),priority:0,requiredRole:n.requiredRole,state:'ready',revision:1,createdAt:Date.now(),
     productRequestId:plan.requestId,approvedRevision:plan.requestRevision,planIndex,executionHold:true,
     hierarchicalPlan:{version:plan.version,size:leaves.length,nodeId:n.id,memberId:n.memberId,generation:n.generation,path:n.path}
    }));
    for(const t of tasks)db.prepare('INSERT INTO team_plan_tasks VALUES (?,?,?,?,?)').run(p,t.id,t.revision,t.state,JSON.stringify(t));
    return {tasks,replayed:false};
   });
  },
  release(p,plan,verifyAssignee,{phaseId}={}){
   if(!planKey(p)||typeof verifyAssignee!=='function')throw Error('invalid_hierarchical_batch');
   const {graph,leaves}=describe(plan);
   const phase=phaseId===undefined?null:graph.find(n=>n.id===phaseId&&n.kind==='phase'&&n.parentId===null);
   if(phaseId!==undefined&&!phase)throw Error('invalid_release_phase');
   const selected=phase?leaves.filter(n=>n.path[0]?.id===phase.id):leaves;
   if(!selected.length)throw Error('invalid_release_phase');
   return tx(()=>{
    const rows=consistent(items(p,plan),plan,leaves);
    const byNode=new Map(rows.map(t=>[tagged(t).nodeId,t]));
    const targets=selected.map(n=>byNode.get(n.id));
    if(phase){
     const included=new Set(selected.map(n=>n.id));
     const predecessorIds=new Set(selected.flatMap(n=>n.dependsOn).filter(id=>!included.has(id)));
     for(const id of predecessorIds){
      const predecessor=byNode.get(id);
      if(predecessor?.state!=='completed'||typeof predecessor.evidenceId!=='string'||!predecessor.evidenceId)
       throw Error('phase_dependencies_unverified');
     }
    }
    if(targets.every(t=>t.executionHold===false))return {tasks:targets,replayed:true};
    if(targets.some(t=>t.executionHold!==true||t.state!=='ready'||t.memberId))throw Error('hierarchical_batch_conflict');
    for(const n of selected)if(!hasRole(p,n.requiredRole)||verifyAssignee(n)!==true)throw Error('plan_assignee_changed');
    for(const t of targets){
     t.executionHold=false;t.revision++;t.updatedAt=Date.now();
     db.prepare('UPDATE team_plan_tasks SET revision=?,data=? WHERE project_key=? AND id=?').run(t.revision,JSON.stringify(t),p,t.id);
    }
    return {tasks:targets,replayed:false};
   });
  }
 };
}
