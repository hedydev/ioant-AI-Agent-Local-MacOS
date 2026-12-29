import {DatabaseSync} from 'node:sqlite';
import {randomUUID} from 'node:crypto';
export function openEmployeeExecution(file,{allowNew=()=>true}={}){
 const db=new DatabaseSync(file);
 db.exec("PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS employee_execution(id TEXT PRIMARY KEY,project TEXT NOT NULL,member TEXT NOT NULL,generation INTEGER NOT NULL,kind TEXT NOT NULL,work_key TEXT NOT NULL,state TEXT NOT NULL,updated_at INTEGER NOT NULL,UNIQUE(project,member,generation,work_key)); CREATE UNIQUE INDEX IF NOT EXISTS employee_active_lane ON employee_execution(project,member) WHERE state IN ('reserved','running','uncertain')");
 const get=(p,id)=>db.prepare('SELECT * FROM employee_execution WHERE project=? AND id=?').get(p,id);
 const valid=v=>typeof v==='string'&&/^[a-zA-Z0-9_.:-]{1,128}$/.test(v);
 return {
  get,
  find:(p,m,g,k)=>db.prepare('SELECT * FROM employee_execution WHERE project=? AND member=? AND generation=? AND work_key=?').get(p,m,g,k)??null,
  active:(p,m)=>db.prepare("SELECT * FROM employee_execution WHERE project=? AND member=? AND state IN ('reserved','running','uncertain')").get(p,m)??null,
  reserve({projectKey,memberId,generation,kind,workKey}={}){
   if(![projectKey,memberId,workKey].every(valid)||!Number.isSafeInteger(generation)||generation<1||!['task','message','handoff','instruction'].includes(kind))throw Error('invalid_employee_execution');
   db.exec('BEGIN IMMEDIATE');
   try{
    const old=db.prepare('SELECT * FROM employee_execution WHERE project=? AND member=? AND generation=? AND work_key=?').get(projectKey,memberId,generation,workKey);
    if(old){if(old.kind!==kind)throw Error('execution_key_conflict');if(old.state!=='cancelled'||!(kind==='message'||kind==='instruction'&&(workKey.startsWith('product:')||workKey.startsWith('plan-review:')||workKey.startsWith('lead-plan:')||workKey.startsWith('lead-lock:')||workKey.startsWith('lead-round:')))){db.exec('COMMIT');return old;}}
    if(db.prepare("SELECT id FROM employee_execution WHERE project=? AND member=? AND state IN ('reserved','running','uncertain')").get(projectKey,memberId))throw Error('employee_response_busy');
    if(!allowNew({projectKey,memberId,generation,kind,workKey}))throw Error("project_work_not_open");
    if(old){db.prepare("UPDATE employee_execution SET state='reserved',updated_at=? WHERE id=? AND state='cancelled'").run(Date.now(),old.id);const row=get(projectKey,old.id);db.exec('COMMIT');return row;}
    const id=randomUUID();
    db.prepare("INSERT INTO employee_execution VALUES(?,?,?,?,?,?,'reserved',?)").run(id,projectKey,memberId,generation,kind,workKey,Date.now());
    const row=get(projectKey,id);db.exec('COMMIT');return row;
   }catch(e){db.exec('ROLLBACK');throw e;}
  },
  // Only the positively verified original ordinary job may retire an
  // unsubmitted onboarding attempt. Reserve its successor atomically.
  retryOnboarding({projectKey,memberId,generation,workKey,previousId,verified=false}){
   if(verified!==true||!/^onboard:[a-f0-9]{64}$/.test(workKey??'')||typeof previousId!=='string')throw Error('onboarding_retry_proof_required');
   db.exec('BEGIN IMMEDIATE');
   try{
    const prior=get(projectKey,previousId);
    if(!prior||prior.member!==memberId||prior.generation!==generation||prior.kind!=='instruction'||!(prior.work_key===workKey||prior.work_key.startsWith(workKey+':retry:'))||!['running','uncertain'].includes(prior.state))throw Error('onboarding_retry_stale');
    const nextKey=workKey+':retry:'+prior.id,id=randomUUID();
    if(!allowNew({projectKey,memberId,generation,kind:"instruction",workKey:nextKey}))throw Error("project_work_not_open");
    if(db.prepare("UPDATE employee_execution SET state='not_submitted',updated_at=? WHERE project=? AND id=? AND generation=? AND state=?").run(Date.now(),projectKey,prior.id,generation,prior.state).changes!==1)throw Error('onboarding_retry_stale');
    db.prepare("INSERT INTO employee_execution VALUES(?,?,?,?,?,?,'reserved',?)").run(id,projectKey,memberId,generation,'instruction',nextKey,Date.now());
    const row=get(projectKey,id);db.exec('COMMIT');return row;
   }catch(e){db.exec('ROLLBACK');throw e;}
  },
  // Only a scoped formal proposal's positively unsubmitted original receipt
  // may release its response lane. No generic uncertain-state override.
  recordOwnerProposalNotSubmitted(p,id,{memberId,generation,workKey,verified=false}={}){
   if(verified!==true||!/^owner-proposal:[a-f0-9-]{36}:[1-9][0-9]*(?::retry:[a-f0-9-]{36})?$/.test(workKey??''))throw Error('proposal_retry_proof_required');
   const prior=get(p,id);
   if(!prior||prior.member!==memberId||prior.generation!==generation||prior.kind!=='instruction'||prior.work_key!==workKey||!['running','uncertain'].includes(prior.state))throw Error('proposal_retry_stale');
   if(db.prepare("UPDATE employee_execution SET state='not_submitted',updated_at=? WHERE project=? AND id=? AND generation=? AND state=?").run(Date.now(),p,id,generation,prior.state).changes!==1)throw Error('proposal_retry_stale');
   return get(p,id);
  },
  // Only a verified original Lead planning receipt, not an arbitrary lane.
  recordLeadDraftNotSubmitted(p,id,{memberId,generation,workKey,verified=false}={}){
   if(verified!==true||!/^lead-plan:[a-f0-9-]{36}:[1-9][0-9]*(?::revise:[1-9][0-9]*)?(?::(?:retry|followup):[a-f0-9-]{36})?$/.test(workKey??''))throw Error('lead_draft_retry_proof_required');
   const prior=get(p,id);
   if(!prior||prior.member!==memberId||prior.generation!==generation||prior.kind!=='instruction'||prior.work_key!==workKey||!['running','uncertain'].includes(prior.state))throw Error('lead_draft_retry_stale');
   if(db.prepare("UPDATE employee_execution SET state='not_submitted',updated_at=? WHERE project=? AND id=? AND generation=? AND state=?").run(Date.now(),p,id,generation,prior.state).changes!==1)throw Error('lead_draft_retry_stale');
   return get(p,id);
  },
  // An exact native no-submit receipt may retire only this Lead lock lane.
  recordLeadFinalizationNotSubmitted(p,id,{memberId,generation,workKey,verified=false}={}){
   if(verified!==true||!/^lead-lock:[a-f0-9-]{36}:[1-9][0-9]*:[1-9][0-9]*:[A-Za-z0-9_-]{43}(?::part:[1-9][0-9]{0,2})?(?::retry:[23])?$/.test(workKey??''))throw Error('lead_lock_retry_proof_required');
   const prior=get(p,id);
   if(!prior||prior.member!==memberId||prior.generation!==generation||prior.kind!=='instruction'||prior.work_key!==workKey||!['running','uncertain'].includes(prior.state))throw Error('lead_lock_retry_stale');
   if(db.prepare("UPDATE employee_execution SET state='not_submitted',updated_at=? WHERE project=? AND id=? AND generation=? AND state=?").run(Date.now(),p,id,generation,prior.state).changes!==1)throw Error('lead_lock_retry_stale');
   return get(p,id);
  },
  // Only the original exact plan-invitation no-submit receipt may release this lane.
  recordPlanInvitationNotSubmitted(p,id,{memberId,generation,workKey,verified=false}={}){
   if(verified!==true||!/^plan-review:[a-f0-9-]{36}:[1-9][0-9]*:[1-9][0-9]*(?::retry:[a-f0-9-]{36})?$/.test(workKey??''))throw Error('plan_invitation_retry_proof_required');
   const prior=get(p,id);
   if(!prior||prior.member!==memberId||prior.generation!==generation||prior.kind!=='instruction'||prior.work_key!==workKey||!['running','uncertain'].includes(prior.state))throw Error('plan_invitation_retry_stale');
   if(db.prepare("UPDATE employee_execution SET state='not_submitted',updated_at=? WHERE project=? AND id=? AND generation=? AND state=?").run(Date.now(),p,id,generation,prior.state).changes!==1)throw Error('plan_invitation_retry_stale');
   return get(p,id);
  },
  transition(p,id,{generation,expectedState,state,verified=false}={}){
   const allowed={reserved:['running','cancelled'],running:['settled','uncertain'],uncertain:['settled']};
   if(!allowed[expectedState]?.includes(state)||(state!=='uncertain'&&verified!==true))throw Error('employee_execution_transition_denied');
   if(db.prepare('UPDATE employee_execution SET state=?,updated_at=? WHERE project=? AND id=? AND generation=? AND state=?').run(state,Date.now(),p,id,generation,expectedState).changes!==1)throw Error('employee_execution_conflict');
   return get(p,id);
  },
  close(){db.close();}
 };
}
