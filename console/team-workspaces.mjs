import {DatabaseSync} from 'node:sqlite';
import {randomUUID} from 'node:crypto';
import {join,isAbsolute} from 'node:path';
// Registry only. The trusted Git adapter must verify repository identity,
// canonical paths and actual worktree state before changing lifecycle state.
export function openTeamWorkspaces(file,{workspaceRoot}={}){
 if(typeof workspaceRoot!=='string'||!isAbsolute(workspaceRoot))throw new Error('invalid_workspace_root');
 const db=new DatabaseSync(file);
 db.exec("PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS team_workspaces(id TEXT PRIMARY KEY,project_key TEXT NOT NULL,task_id TEXT NOT NULL,dispatch_id TEXT NOT NULL UNIQUE,member_id TEXT NOT NULL,generation INTEGER NOT NULL,base_commit TEXT NOT NULL,branch TEXT NOT NULL UNIQUE,path TEXT NOT NULL UNIQUE,state TEXT NOT NULL,updated_at INTEGER NOT NULL); CREATE UNIQUE INDEX IF NOT EXISTS workspace_task_active ON team_workspaces(project_key,task_id) WHERE state NOT IN ('released','cancelled');");
 const valid=v=>typeof v==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(v);
 const get=(p,id)=>{const r=db.prepare('SELECT * FROM team_workspaces WHERE project_key=? AND id=?').get(p,id);if(!r)throw new Error('workspace_not_found');return r;};
 const tx=fn=>{db.exec('BEGIN IMMEDIATE');try{const r=fn();db.exec('COMMIT');return r;}catch(e){db.exec('ROLLBACK');throw e;}};
 return {
  reserve({projectKey,taskId,dispatchId,memberId,generation,baseCommit}){
   if(![projectKey,taskId,dispatchId,memberId].every(valid)||!Number.isSafeInteger(generation)||generation<1||typeof baseCommit!=='string'||!/^[a-f0-9]{40,64}$/.test(baseCommit))throw new Error('invalid_workspace');
   return tx(()=>{
    const old=db.prepare('SELECT * FROM team_workspaces WHERE dispatch_id=?').get(dispatchId);
    if(old){if(old.project_key!==projectKey||old.task_id!==taskId||old.member_id!==memberId||old.generation!==generation||old.base_commit!==baseCommit)throw new Error('workspace_identity_conflict');return old;}
    const id=randomUUID(),branch='oc/task/'+id,path=join(workspaceRoot,projectKey,id);
    db.prepare('INSERT INTO team_workspaces VALUES (?,?,?,?,?,?,?,?,?,?,?)').run(id,projectKey,taskId,dispatchId,memberId,generation,baseCommit,branch,path,'reserved',Date.now());
    return get(projectKey,id);
   });
  },
  get,
  transition(projectKey,id,{expectedState,state,generation,verified=false}){
   return tx(()=>{
    const r=get(projectKey,id);
    if(r.state!==expectedState||r.generation!==generation)throw new Error('stale_workspace');
    const allowed={reserved:['creating','cancelled'],creating:['active','uncertain'],active:['frozen','uncertain'],frozen:['active','released','uncertain'],uncertain:['frozen','cancelled']};
    if(!allowed[r.state]?.includes(state))throw new Error('invalid_workspace_transition');
    if(state!=='uncertain'&&verified!==true)throw new Error('workspace_verification_required');
    db.prepare('UPDATE team_workspaces SET state=?,updated_at=? WHERE project_key=? AND id=?').run(state,Date.now(),projectKey,id);
    return get(projectKey,id);
   });
  },
  transfer(projectKey,id,{expectedGeneration,newGeneration,memberId,oldAccessRevoked=false,workReconciled=false}={}){
   return tx(()=>{
    const r=get(projectKey,id);
    if(r.state!=='frozen'||r.generation!==expectedGeneration||r.member_id!==memberId||!Number.isSafeInteger(newGeneration)||newGeneration<=expectedGeneration)throw new Error('workspace_transfer_conflict');
    if(oldAccessRevoked!==true||workReconciled!==true)throw new Error('workspace_transfer_unverified');
    db.prepare('UPDATE team_workspaces SET generation=?,updated_at=? WHERE project_key=? AND id=?').run(newGeneration,Date.now(),projectKey,id);
    return get(projectKey,id);
   });
  },
  assertOwner(projectKey,id,{memberId,generation,dispatchId}={}){
   const r=get(projectKey,id);
   if(r.state!=='active'||r.member_id!==memberId||r.generation!==generation||r.dispatch_id!==dispatchId)throw new Error('workspace_access_denied');
   return r;
  },
  list(projectKey){return db.prepare('SELECT * FROM team_workspaces WHERE project_key=? ORDER BY updated_at,id').all(projectKey);},
  close(){db.close();}
 };
}
