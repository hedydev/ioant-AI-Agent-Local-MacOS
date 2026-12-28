import {DatabaseSync} from 'node:sqlite';
import {randomUUID} from 'node:crypto';

// Internal operator service. Authorization and project enrollment are
// checked by the calling Console service, not by caller-supplied flags.
export function openTeamMembers(file,{hasRole=(_p,r)=>['lead','developer','reviewer','qa','devops','designer','writer','audio_designer'].includes(r)}={}){
 const db=new DatabaseSync(file);
 db.exec("PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS team_members (project_key TEXT NOT NULL, id TEXT NOT NULL, name TEXT NOT NULL, role TEXT NOT NULL, session_key TEXT, generation INTEGER NOT NULL DEFAULT 0, state TEXT NOT NULL DEFAULT 'unbound', task_id TEXT, updated_at INTEGER NOT NULL, PRIMARY KEY(project_key,id)); CREATE UNIQUE INDEX IF NOT EXISTS team_member_session ON team_members(session_key) WHERE session_key IS NOT NULL;");
 db.exec('BEGIN IMMEDIATE');
 try{if(!db.prepare('PRAGMA table_info(team_members)').all().some(c=>c.name==='dispatch_id'))db.exec('ALTER TABLE team_members ADD COLUMN dispatch_id TEXT');db.exec('COMMIT');}catch(e){db.exec('ROLLBACK');db.close();throw e;}
 db.exec('CREATE TABLE IF NOT EXISTS team_member_releases(project_key TEXT NOT NULL,dispatch_id TEXT NOT NULL,member_id TEXT NOT NULL,task_id TEXT NOT NULL,generation INTEGER NOT NULL,PRIMARY KEY(project_key,dispatch_id))');
 db.exec('CREATE TABLE IF NOT EXISTS team_idle_replacements(project_key TEXT NOT NULL,member_id TEXT NOT NULL,generation INTEGER NOT NULL,PRIMARY KEY(project_key,member_id,generation))');
 db.exec('CREATE TABLE IF NOT EXISTS team_signed_chat_replacements(project_key TEXT NOT NULL,member_id TEXT NOT NULL,source_generation INTEGER NOT NULL,signoff_id TEXT NOT NULL UNIQUE,source_chat TEXT NOT NULL,target_chat TEXT NOT NULL UNIQUE,package_digest TEXT NOT NULL,lease_id TEXT NOT NULL,staged_at INTEGER NOT NULL,PRIMARY KEY(project_key,member_id,source_generation))');
 db.exec('CREATE TABLE IF NOT EXISTS team_employee_enrollment_nodes(project_key TEXT NOT NULL,member_id TEXT NOT NULL,generation INTEGER NOT NULL,node_id TEXT NOT NULL,account_id TEXT NOT NULL,profile_id TEXT NOT NULL,provider_project_id TEXT NOT NULL,PRIMARY KEY(project_key,member_id,generation))');
 db.exec('CREATE TABLE IF NOT EXISTS team_role_merge_retirements(project_key TEXT NOT NULL,operation_id TEXT NOT NULL,digest TEXT NOT NULL,PRIMARY KEY(project_key,operation_id))');
 const enrollmentNode=(p,id,g)=>db.prepare('SELECT node_id AS nodeId,account_id AS accountId,profile_id AS profileId,provider_project_id AS projectId FROM team_employee_enrollment_nodes WHERE project_key=? AND member_id=? AND generation=?').get(p,id,g)??null;
 const signedStage=(p,id,g)=>db.prepare('SELECT * FROM team_signed_chat_replacements WHERE project_key=? AND member_id=? AND source_generation=?').get(p,id,g)??null;
 const hasIdleReplacement=(p,id,g)=>!!db.prepare('SELECT 1 FROM team_idle_replacements WHERE project_key=? AND member_id=? AND generation=?').get(p,id,g);
 const valid=s=>typeof s==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(s);
 const get=(project,id)=>{const row=db.prepare('SELECT * FROM team_members WHERE project_key=? AND id=?').get(project,id);if(!row)throw new Error('member_not_found');return row;};
 const tx=fn=>{db.exec('BEGIN IMMEDIATE');try{const value=fn();db.exec('COMMIT');return value;}catch(e){db.exec('ROLLBACK');throw e;}};
 return {
  create(project,{name,role='developer',provisionId=null}){
   if(!valid(project)||typeof name!=='string'||!name.trim()||name.length>100||!hasRole(project,role))throw new Error('invalid_member');
   if(provisionId!==null&&!valid(provisionId))throw Error('invalid_provision_id');
   const id=provisionId??randomUUID();
   return tx(()=>{
    const existing=db.prepare('SELECT * FROM team_members WHERE project_key=? AND id=?').get(project,id);
    if(existing){if(provisionId===null||existing.role!==role||existing.name!==name.trim())throw Error('member_provision_conflict');return existing;}
    if(role==='lead'&&db.prepare("SELECT id FROM team_members WHERE project_key=? AND role='lead' AND state<>'retired'").get(project))throw new Error('project_lead_exists');
    db.prepare('INSERT INTO team_members(project_key,id,name,role,updated_at) VALUES (?,?,?,?,?)').run(project,id,name.trim(),role,Date.now());
    return get(project,id);
   });
  },
  list(project){return db.prepare("SELECT * FROM team_members WHERE project_key=? AND state<>'retired' ORDER BY role,name,id").all(project);},
  get,enrollmentNode,
  pinPendingEnrollment(project,id,expectedGeneration,pin){
   return tx(()=>{
    const m=get(project,id);
    if(!['unbound','replacement_pending'].includes(m.state)||m.generation!==expectedGeneration||m.session_key!==null||m.task_id!==null)
     throw Error('stale_enrollment');
    const prior=enrollmentNode(project,id,expectedGeneration+1);
    if(prior){
     if(Object.keys(prior).some(k=>prior[k]!==pin[k]))throw Error('pinned_enrollment_scope_changed');
     return prior;
    }
    db.prepare('INSERT INTO team_employee_enrollment_nodes VALUES (?,?,?,?,?,?,?)').run(project,id,expectedGeneration+1,pin.nodeId,pin.accountId,pin.profileId,pin.projectId);
    return enrollmentNode(project,id,expectedGeneration+1);
   });
  },
  bind(project,id,{sessionKey,expectedGeneration}){
   if(!valid(sessionKey)||!Number.isSafeInteger(expectedGeneration))throw new Error('invalid_binding');
   return tx(()=>{
    const row=get(project,id);
    if(row.generation!==expectedGeneration)throw new Error('stale_generation');
    if(row.task_id!==null||!['unbound','idle'].includes(row.state))throw new Error('handoff_required');
    db.prepare("UPDATE team_members SET session_key=?,generation=generation+1,state='idle',updated_at=? WHERE project_key=? AND id=?").run(sessionKey,Date.now(),project,id);
    return get(project,id);
   });
  },
  // Internal reservation only; task ownership and worktree authorization
  // must be coordinated by the scheduler before dispatch.
  claimTask(project,id,{taskId,sessionKey,generation,dispatchId}){
   if(!valid(taskId)||!valid(dispatchId))throw new Error('invalid_task');
   return tx(()=>{
    const row=get(project,id);
    if(!row.session_key||row.session_key!==sessionKey||row.generation!==generation)throw new Error('stale_session');
    if(row.state==='working'&&row.task_id===taskId&&row.dispatch_id===dispatchId)return row;
    if(row.state!=='idle'||row.task_id!==null)throw new Error('member_busy');
    if(db.prepare('SELECT id FROM team_members WHERE project_key=? AND task_id=?').get(project,taskId))throw new Error('task_already_assigned');
    db.prepare("UPDATE team_members SET task_id=?,dispatch_id=?,state='working',updated_at=? WHERE project_key=? AND id=?").run(taskId,dispatchId,Date.now(),project,id);
    return get(project,id);
   });
  },
  releaseTask(project,id,{taskId,sessionKey,generation,dispatchId,workReconciled}){
   return tx(()=>{
    if(!valid(dispatchId)||workReconciled!==true)throw new Error('handoff_required');
    const prior=db.prepare('SELECT * FROM team_member_releases WHERE project_key=? AND dispatch_id=?').get(project,dispatchId);
    if(prior){if(prior.member_id!==id||prior.task_id!==taskId||prior.generation!==generation)throw new Error('release_identity_conflict');throw new Error('lease_already_released');}
    const row=get(project,id);
    if(!row.session_key||row.session_key!==sessionKey||row.generation!==generation)throw new Error('stale_session');
    if(row.state!=='working'||row.task_id!==taskId||!valid(dispatchId)||row.dispatch_id!==dispatchId||workReconciled!==true)throw new Error('handoff_required');
    db.prepare('INSERT INTO team_member_releases VALUES (?,?,?,?,?)').run(project,dispatchId,id,taskId,generation);
    db.prepare("UPDATE team_members SET task_id=NULL,dispatch_id=NULL,state='idle',updated_at=? WHERE project_key=? AND id=?").run(Date.now(),project,id);
    return get(project,id);
   });
  },
  released(project,id,{taskId,dispatchId,generation}){
   const r=db.prepare('SELECT * FROM team_member_releases WHERE project_key=? AND dispatch_id=?').get(project,dispatchId);
   return !!r&&r.member_id===id&&r.task_id===taskId&&r.generation===generation;
  },
  retire(project,id,{expectedGeneration,oldAccessRevoked=false}={}){
   return tx(()=>{
    const row=get(project,id);
    if(row.generation!==expectedGeneration)throw Error('stale_generation');
    if(!['idle','unbound'].includes(row.state)||row.task_id!==null||row.dispatch_id!==null)
     throw Error('retirement_handoff_required');
    if(row.session_key!==null&&oldAccessRevoked!==true)throw Error('retirement_access_revocation_required');
    db.prepare("UPDATE team_members SET session_key=NULL,generation=generation+1,state='retired',updated_at=? WHERE project_key=? AND id=?").run(Date.now(),project,id);
    return get(project,id);
   });
  },
  mergeReceipt(p,id){return db.prepare('SELECT digest FROM team_role_merge_retirements WHERE project_key=? AND operation_id=?').get(p,id)?.digest??null;},
  retireMergeBatch(p,{operationId,packageDigest,keep,sources}){
   if(!valid(operationId)||!(/^[a-f0-9]{64}$/.test(packageDigest??''))||!valid(keep?.id)||!Number.isSafeInteger(keep.generation)||!Array.isArray(sources)||!sources.length||sources.length>10||new Set(sources.map(s=>s.id)).size!==sources.length)throw Error('invalid_role_merge_retirement');
   return tx(()=>{
    const previous=db.prepare('SELECT digest FROM team_role_merge_retirements WHERE project_key=? AND operation_id=?').get(p,operationId);
    if(previous){if(previous.digest!==packageDigest)throw Error('role_merge_retirement_conflict');return true;}
    const retained=get(p,keep.id);if(retained.generation!==keep.generation||retained.role!==keep.role||!retained.session_key||retained.state==='retired')throw Error('role_merge_scope_changed');
    for(const s of sources){const row=get(p,s.id);if(s.id===keep.id||row.role!==retained.role||row.generation!==s.generation||s.oldAccessRevoked!==true||!['idle','unbound'].includes(row.state)||row.task_id!==null||row.dispatch_id!==null)throw Error('role_merge_retirement_blocked');}
    for(const s of sources)db.prepare("UPDATE team_members SET session_key=NULL,generation=generation+1,state='retired',updated_at=? WHERE project_key=? AND id=?").run(Date.now(),p,s.id);
    db.prepare('INSERT INTO team_role_merge_retirements VALUES (?,?,?)').run(p,operationId,packageDigest);return true;
   });
  },
  hasIdleReplacement,
  signedStage,
  stageSignedIdleReplacement(project,id,{expectedGeneration,oldChat,targetChat,signoffId,packageDigest,leaseId,oldAccessRevoked}){
   if(![oldChat,targetChat,signoffId,leaseId].every(valid)||oldChat===targetChat||!(/^[a-f0-9]{64}$/.test(packageDigest??''))||
    !Number.isSafeInteger(expectedGeneration)||expectedGeneration<1||expectedGeneration>Number.MAX_SAFE_INTEGER-2||oldAccessRevoked!==true)
    throw Error('signed_chat_stage_invalid');
   return tx(()=>{
    const m=get(project,id),existing=signedStage(project,id,expectedGeneration);
    if(existing){
     if(existing.signoff_id!==signoffId||existing.source_chat!==oldChat||existing.target_chat!==targetChat||
      existing.package_digest!==packageDigest||existing.lease_id!==leaseId)throw Error('signed_chat_stage_conflict');
     return existing;
    }
    if(m.generation!==expectedGeneration||m.session_key!==oldChat||m.state!=='idle'||m.task_id!==null||m.dispatch_id!==null||
     db.prepare('SELECT 1 FROM team_members WHERE session_key=?').get(targetChat))throw Error('signed_chat_stage_stale');
    db.prepare('INSERT INTO team_signed_chat_replacements VALUES (?,?,?,?,?,?,?,?,?)')
     .run(project,id,expectedGeneration,signoffId,oldChat,targetChat,packageDigest,leaseId,Date.now());
    db.prepare('INSERT INTO team_idle_replacements VALUES (?,?,?)').run(project,id,expectedGeneration+1);
    db.prepare("UPDATE team_members SET session_key=NULL,generation=generation+1,state='replacement_pending',updated_at=? WHERE project_key=? AND id=?").run(Date.now(),project,id);
    return signedStage(project,id,expectedGeneration);
   });
  },
  prepareIdleReplacement(project,id,{expectedGeneration,oldAccessRevoked,enrollment=null}){
   return tx(()=>{
    const row=get(project,id);
    if(row.generation!==expectedGeneration)throw Error('stale_generation');
    if(row.state!=='idle'||!row.session_key||row.task_id!==null||row.dispatch_id!==null||
     oldAccessRevoked!==true||row.generation>Number.MAX_SAFE_INTEGER-2)throw Error('handoff_required');
    if(enrollment){
     const uuid=s=>typeof s==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(s);
     if(!valid(enrollment.nodeId)||!uuid(enrollment.accountId)||enrollment.profileId!==enrollment.accountId||!/^g-p-[a-f0-9]{32}$/.test(enrollment.projectId??''))throw Error('invalid_enrollment_node_scope');
     db.prepare('INSERT INTO team_employee_enrollment_nodes VALUES (?,?,?,?,?,?,?)').run(project,id,row.generation+2,enrollment.nodeId,enrollment.accountId,enrollment.profileId,enrollment.projectId);
    }
    db.prepare('INSERT INTO team_idle_replacements VALUES (?,?,?)').run(project,id,row.generation+1);
    db.prepare("UPDATE team_members SET session_key=NULL,generation=generation+1,state='replacement_pending',updated_at=? WHERE project_key=? AND id=?").run(Date.now(),project,id);
    return get(project,id);
   });
  },
  finishIdleReplacement(project,id,{sessionKey,expectedGeneration}){
   if(!valid(sessionKey))throw Error('invalid_binding');
   return tx(()=>{
    const row=get(project,id);
    if(row.generation!==expectedGeneration||row.state!=='replacement_pending'||row.session_key!==null||row.task_id!==null||
     !hasIdleReplacement(project,id,expectedGeneration))throw Error('handoff_required');
    const signed=signedStage(project,id,expectedGeneration-1);
    if(signed&&signed.target_chat!==sessionKey)throw Error('signed_chat_target_changed');
    db.prepare("UPDATE team_members SET session_key=?,generation=generation+1,state='idle',updated_at=? WHERE project_key=? AND id=?").run(sessionKey,Date.now(),project,id);
    return get(project,id);
   });
  },
  // Internal handoff state machine. External task credentials and worktree
  // leases must also be revoked by the coordinator before replacement.
  beginReplacement(project,id,{expectedGeneration}){
   return tx(()=>{
    const row=get(project,id);
    if(row.generation!==expectedGeneration)throw new Error('stale_generation');
    if(!['working','idle'].includes(row.state))throw new Error('invalid_replacement_state');
    db.prepare("UPDATE team_members SET session_key=NULL,generation=generation+1,state='replacement_pending',updated_at=? WHERE project_key=? AND id=?").run(Date.now(),project,id);
    return get(project,id);
   });
  },
  bindReplacement(project,id,{sessionKey,expectedGeneration,workReconciled,oldAccessRevoked}){
   if(!valid(sessionKey))throw new Error('invalid_binding');
   return tx(()=>{
    const row=get(project,id);
    if(row.generation!==expectedGeneration)throw new Error('stale_generation');
    if(row.state!=='replacement_pending'||row.session_key!==null||workReconciled!==true||oldAccessRevoked!==true)throw new Error('handoff_required');
    db.prepare("UPDATE team_members SET session_key=?,generation=generation+1,state='handoff_pending',updated_at=? WHERE project_key=? AND id=?").run(sessionKey,Date.now(),project,id);
    return get(project,id);
   });
  },
  acknowledgeHandoff(project,id,{sessionKey,generation,taskId}){
   return tx(()=>{
    const row=get(project,id);
    if(!row.session_key||row.session_key!==sessionKey||row.generation!==generation)throw new Error('stale_session');
    if(row.state!=='handoff_pending'||row.task_id!==(taskId??null))throw new Error('invalid_handoff');
    db.prepare("UPDATE team_members SET state=?,updated_at=? WHERE project_key=? AND id=?").run(row.task_id===null?'idle':'working',Date.now(),project,id);
    return get(project,id);
   });
  },
  verifySession(project,id,{sessionKey,generation}){
   const row=get(project,id);
   if(!row.session_key||row.session_key!==sessionKey||row.generation!==generation)throw new Error('stale_session');
   return row;
  },
  close(){db.close();}
 };
}
