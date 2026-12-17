import {DatabaseSync} from 'node:sqlite';
export function openTeamIntegrationStore(file){
 const db=new DatabaseSync(file);
 db.exec("PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS team_integrations(project_key TEXT NOT NULL,operation_id TEXT NOT NULL,review_id TEXT NOT NULL,commit_sha TEXT NOT NULL,base_sha TEXT NOT NULL,target_ref TEXT NOT NULL,state TEXT NOT NULL,updated_at INTEGER NOT NULL,PRIMARY KEY(project_key,operation_id)); CREATE UNIQUE INDEX IF NOT EXISTS integration_project_pending ON team_integrations(project_key) WHERE state IN ('pending','uncertain');");
 const tx=fn=>{db.exec('BEGIN IMMEDIATE');try{const r=fn();db.exec('COMMIT');return r;}catch(e){db.exec('ROLLBACK');throw e;}};
 const get=(p,id)=>db.prepare('SELECT * FROM team_integrations WHERE project_key=? AND operation_id=?').get(p,id)??null;
 const valid=v=>typeof v==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(v);
 const sha=v=>typeof v==='string'&&/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(v);
 const matches=(r,i)=>r.review_id===i.reviewId&&r.commit_sha===i.commit&&r.base_sha===i.baseCommit&&r.target_ref===i.targetRef;
 return {
  recordIntent(i){
   if(![i.projectKey,i.operationId,i.reviewId].every(valid)||!sha(i.commit)||!sha(i.baseCommit)||i.commit===i.baseCommit||typeof i.targetRef!=='string'||!/^refs\/heads\/[a-zA-Z0-9_/-]+$/.test(i.targetRef))throw new Error('invalid_integration_intent');
   return tx(()=>{
    const old=get(i.projectKey,i.operationId);
    if(old){if(!matches(old,i))throw new Error('integration_intent_conflict');return {created:false,record:old};}
    db.prepare('INSERT INTO team_integrations VALUES (?,?,?,?,?,?,?,?)').run(i.projectKey,i.operationId,i.reviewId,i.commit,i.baseCommit,i.targetRef,'pending',Date.now());
    return {created:true,record:get(i.projectKey,i.operationId)};
   });
  },
  recordOutcome(i){
   return tx(()=>{
    const r=get(i.projectKey,i.operationId);
    if(!r||!matches(r,i)||r.state!=='pending'||!['integrated','uncertain'].includes(i.state))throw new Error('invalid_integration_outcome');
    db.prepare('UPDATE team_integrations SET state=?,updated_at=? WHERE project_key=? AND operation_id=?').run(i.state,Date.now(),i.projectKey,i.operationId);
    return get(i.projectKey,i.operationId);
   });
  },
  reconcile(projectKey,operationId,{observedCommit,observedRef,verified=false,executionSettled=false}={}){
   return tx(()=>{
    const r=get(projectKey,operationId);
    if(!r||!['pending','uncertain'].includes(r.state)||verified!==true||executionSettled!==true||observedRef!==r.target_ref)throw new Error('integration_reconciliation_unverified');
    // An unchanged ref is not proof of failure (it could have been reverted).
    if(observedCommit!==r.commit_sha)throw new Error('integration_requires_manual_resolution');
    db.prepare("UPDATE team_integrations SET state='integrated',updated_at=? WHERE project_key=? AND operation_id=?").run(Date.now(),projectKey,operationId);
    return get(projectKey,operationId);
   });
  },
  get,
  unsettled(projectKey){return db.prepare("SELECT * FROM team_integrations WHERE project_key=? AND state IN ('pending','uncertain')").all(projectKey);},
  close(){db.close();}
 };
}
