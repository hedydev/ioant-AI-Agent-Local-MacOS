import {createHierarchicalTaskBatch} from './team-hierarchical-task-batch.mjs';
import {DatabaseSync} from 'node:sqlite';
import {randomUUID} from 'node:crypto';
// Planning records are not execution grants. Workspace and task leases
// must be acquired separately by the dispatcher.
export function openTeamTaskPlan(file,{hasRole=(_p,r)=>['lead','developer','reviewer','qa','devops','designer','writer','audio_designer'].includes(r)}={}){
 const db=new DatabaseSync(file);
 db.exec("PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS team_plan_tasks(project_key TEXT NOT NULL,id TEXT NOT NULL,revision INTEGER NOT NULL,state TEXT NOT NULL,data TEXT NOT NULL,PRIMARY KEY(project_key,id));");
 const tx=fn=>{db.exec('BEGIN IMMEDIATE');try{const r=fn();db.exec('COMMIT');return r;}catch(e){db.exec('ROLLBACK');throw e;}};
 const get=(p,id)=>{const r=db.prepare('SELECT data FROM team_plan_tasks WHERE project_key=? AND id=?').get(p,id);if(!r)throw new Error('task_not_found');return JSON.parse(r.data);};
 const valid=v=>typeof v==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(v);
 const bounded=(v,n)=>typeof v==='string'&&v.trim()&&v.length<=n;
 const hierarchical=createHierarchicalTaskBatch({db,tx,hasRole});
 return {
  hierarchical,
  create(projectKey,{title,requirements,acceptance,dependencies=[],priority=0,requiredRole='developer'}={}){
   if(!valid(projectKey)||!bounded(title,300)||!bounded(requirements,16000)||!Array.isArray(acceptance)||!acceptance.length||acceptance.length>30||acceptance.some(v=>!bounded(v,2000))||!Array.isArray(dependencies)||dependencies.length>100||dependencies.some(v=>!valid(v))||!Number.isSafeInteger(priority)||priority<0||priority>100||!hasRole(projectKey,requiredRole))throw new Error('invalid_task_plan');
   return tx(()=>{
    const deps=[...new Set(dependencies)];
    for(const id of deps)get(projectKey,id);
    const task={projectKey,id:randomUUID(),title,requirements,acceptance,dependencies:deps,priority,requiredRole,state:'ready',revision:1,createdAt:Date.now()};
    db.prepare('INSERT INTO team_plan_tasks VALUES (?,?,?,?,?)').run(projectKey,task.id,task.revision,task.state,JSON.stringify(task));
    return task;
   });
  },
  createApprovedBatch(projectKey,{requestId,approvedRevision,plans}={}){
   if(!valid(projectKey)||!valid(requestId)||!Number.isSafeInteger(approvedRevision)||approvedRevision<1||!Array.isArray(plans)||!plans.length||plans.length>30)throw Error('invalid_approved_batch');
   return tx(()=>{
    const existing=db.prepare('SELECT data FROM team_plan_tasks WHERE project_key=?').all(projectKey).map(r=>JSON.parse(r.data)).filter(t=>t.productRequestId===requestId);
    if(existing.length){if(existing.length!==plans.length||existing.some(t=>t.approvedRevision!==approvedRevision||JSON.stringify(t.approvedPlan)!==JSON.stringify(plans[t.planIndex])))throw Error('approved_batch_conflict');return existing.sort((a,b)=>a.planIndex-b.planIndex);}
    const result=[];
    for(let i=0;i<plans.length;i++){
     const p=plans[i];
     if(!p||Object.keys(p).some(k=>!['title','requirements','acceptance','dependsOn','priority','requiredRole'].includes(k)))throw Error('invalid_task_plan');
     const {title,requirements,acceptance,dependsOn=[],priority=0,requiredRole='developer'}=p;
     if(!bounded(title,300)||!bounded(requirements,16000)||!Array.isArray(acceptance)||!acceptance.length||acceptance.length>30||acceptance.some(v=>!bounded(v,2000))||!Array.isArray(dependsOn)||dependsOn.some(n=>!Number.isSafeInteger(n)||n<0||n>=i)||!Number.isSafeInteger(priority)||priority<0||priority>100||!hasRole(projectKey,requiredRole))throw Error('invalid_task_plan');
     const task={projectKey,id:randomUUID(),title,requirements,acceptance,dependencies:[...new Set(dependsOn)].map(n=>result[n].id),priority,requiredRole,state:'ready',revision:1,createdAt:Date.now(),productRequestId:requestId,approvedRevision,planIndex:i,approvedPlan:p};
     db.prepare('INSERT INTO team_plan_tasks VALUES (?,?,?,?,?)').run(projectKey,task.id,task.revision,task.state,JSON.stringify(task));result.push(task);
    }
    return result;
   });
  },
  get,
  list(projectKey){return db.prepare('SELECT data FROM team_plan_tasks WHERE project_key=? ORDER BY id').all(projectKey).map(r=>JSON.parse(r.data));},
  transition(projectKey,id,{expectedRevision,state,memberId,evidenceId,assignmentGeneration}={}){
   return tx(()=>{
    const t=get(projectKey,id);
    if(t.revision!==expectedRevision)throw new Error('stale_task_revision');
    const allowed={ready:['assigned','cancelled'],assigned:['running','ready','blocked'],running:['review','blocked'],review:['completed','ready','blocked'],blocked:['ready','cancelled']};
    if(!allowed[t.state]?.includes(state))throw new Error('invalid_task_transition');
    if(state==='assigned'){
     if(t.executionHold===true||t.hierarchicalPlan&&(t.executionHold!==false||memberId!==t.hierarchicalPlan.memberId||assignmentGeneration!==t.hierarchicalPlan.generation)||
        !valid(memberId)||t.dependencies.some(d=>get(projectKey,d).state!=='completed'))throw new Error('task_not_dispatchable');
     t.memberId=memberId;
    }
    if(['review','completed'].includes(state)&&!valid(evidenceId))throw new Error('task_evidence_required');
    if(evidenceId!==undefined){if(!valid(evidenceId))throw new Error('invalid_evidence');t.evidenceId=evidenceId;}
    if(state==='ready'||state==='cancelled')delete t.memberId;
    t.state=state;t.revision++;t.updatedAt=Date.now();
    db.prepare('UPDATE team_plan_tasks SET revision=?,state=?,data=? WHERE project_key=? AND id=?').run(t.revision,state,JSON.stringify(t),projectKey,id);
    return t;
   });
  },
  close(){db.close();}
 };
}
