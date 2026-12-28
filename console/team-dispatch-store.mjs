import {DatabaseSync} from 'node:sqlite';
import {randomUUID} from 'node:crypto';
// Dispatch journal, not an execution grant. Reconcile member/task/workspace
// leases before sending. Never automatically resend an uncertain delivery.
export function openTeamDispatchStore(file,{allowNew=()=>true}={}){
 const db=new DatabaseSync(file);
 db.exec("PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS team_dispatches(id TEXT PRIMARY KEY,project_key TEXT NOT NULL,task_id TEXT NOT NULL,member_id TEXT NOT NULL,generation INTEGER NOT NULL,task_revision INTEGER NOT NULL,state TEXT NOT NULL,updated_at INTEGER NOT NULL); CREATE UNIQUE INDEX IF NOT EXISTS dispatch_task_active ON team_dispatches(project_key,task_id) WHERE state NOT IN ('settled','cancelled'); CREATE UNIQUE INDEX IF NOT EXISTS dispatch_member_active ON team_dispatches(project_key,member_id) WHERE state NOT IN ('settled','cancelled');");
 const valid=v=>typeof v==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(v);
 const get=(p,id)=>{const r=db.prepare('SELECT * FROM team_dispatches WHERE project_key=? AND id=?').get(p,id);if(!r)throw new Error('dispatch_not_found');return r;};
 const tx=fn=>{db.exec('BEGIN IMMEDIATE');try{const r=fn();db.exec('COMMIT');return r;}catch(e){db.exec('ROLLBACK');throw e;}};
 return {
  reserve({projectKey,taskId,memberId,generation,taskRevision}){
   if(![projectKey,taskId,memberId].every(valid)||!Number.isSafeInteger(generation)||generation<1||!Number.isSafeInteger(taskRevision)||taskRevision<1)throw new Error('invalid_dispatch');
   return tx(()=>{
    const old=db.prepare("SELECT * FROM team_dispatches WHERE project_key=? AND task_id=? AND state NOT IN ('settled','cancelled')").get(projectKey,taskId);
    if(old){if(old.member_id===memberId&&old.generation===generation&&old.task_revision===taskRevision)return old;throw new Error('task_dispatch_conflict');}
    if(!allowNew(projectKey))throw Error("project_work_not_open");
    const id=randomUUID();
    db.prepare('INSERT INTO team_dispatches VALUES (?,?,?,?,?,?,?,?)').run(id,projectKey,taskId,memberId,generation,taskRevision,'reserved',Date.now());
    return get(projectKey,id);
   });
  },
  get,
  transition(projectKey,id,{expectedState,state,generation,verified=false}){
   return tx(()=>{
    const r=get(projectKey,id);
    if(r.generation!==generation||r.state!==expectedState)throw new Error('stale_dispatch');
    const allowed={reserved:['sending','cancelled'],sending:['acknowledged','uncertain'],uncertain:['acknowledged','settled'],acknowledged:['settled','uncertain']};
    if(!allowed[r.state]?.includes(state))throw new Error('invalid_dispatch_transition');
    if(['sending','acknowledged','settled','cancelled'].includes(state)&&verified!==true)throw new Error('dispatch_verification_required');
    db.prepare('UPDATE team_dispatches SET state=?,updated_at=? WHERE project_key=? AND id=?').run(state,Date.now(),projectKey,id);
    return get(projectKey,id);
   });
  },
  unsettled(projectKey){return db.prepare("SELECT * FROM team_dispatches WHERE project_key=? AND state NOT IN ('settled','cancelled') ORDER BY updated_at,id").all(projectKey);},
  close(){db.close();}
 };
}
