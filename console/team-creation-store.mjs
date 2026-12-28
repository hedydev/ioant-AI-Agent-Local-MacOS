import {DatabaseSync} from 'node:sqlite';
import {randomUUID} from 'node:crypto';

// Durable creation journal. No provider calls or employee authorization.
export function openTeamCreationStore(file,{allowNew=()=>true}={}){
 const db=new DatabaseSync(file);
 db.exec("PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS team_chat_creations(request_id TEXT PRIMARY KEY,project_key TEXT NOT NULL,member_id TEXT NOT NULL,generation INTEGER NOT NULL,account_id TEXT NOT NULL,project_id TEXT NOT NULL,payload_digest TEXT NOT NULL,state TEXT NOT NULL,job_id TEXT,conversation_id TEXT,updated_at INTEGER NOT NULL,UNIQUE(project_key,member_id,generation));");
 db.exec('CREATE TABLE IF NOT EXISTS team_chat_creation_retry_history AS SELECT * FROM team_chat_creations WHERE 0');
 db.exec('CREATE UNIQUE INDEX IF NOT EXISTS team_chat_creation_retry_id ON team_chat_creation_retry_history(request_id)');
 db.exec('CREATE TABLE IF NOT EXISTS team_chat_creation_instant_receipts(request_id TEXT PRIMARY KEY,actual_model TEXT)');
 db.exec('CREATE TABLE IF NOT EXISTS team_chat_enrollment_continuations(request_id TEXT PRIMARY KEY, finished INTEGER NOT NULL DEFAULT 0, checked_at INTEGER NOT NULL DEFAULT 0)');
 db.exec('CREATE TABLE IF NOT EXISTS team_chat_creation_observations(request_id TEXT PRIMARY KEY, reason TEXT NOT NULL, checked_at INTEGER NOT NULL)');
 db.exec('CREATE TABLE IF NOT EXISTS team_chat_creation_transport(request_id TEXT PRIMARY KEY,kind TEXT NOT NULL,node_id TEXT NOT NULL,profile_id TEXT NOT NULL,payload_hash TEXT NOT NULL)');
 const route=id=>db.prepare('SELECT kind,node_id,profile_id,payload_hash FROM team_chat_creation_transport WHERE request_id=?').get(id);
 const instantReceipt=id=>db.prepare('SELECT actual_model FROM team_chat_creation_instant_receipts WHERE request_id=?').get(id);
 const addModel=(row)=>{
  const x=instantReceipt(row.request_id),c=db.prepare('SELECT finished,checked_at FROM team_chat_enrollment_continuations WHERE request_id=?').get(row.request_id);
  const o=['submitting','uncertain','acknowledged'].includes(row.state)?db.prepare('SELECT reason,checked_at FROM team_chat_creation_observations WHERE request_id=?').get(row.request_id):null;
  const transport=route(row.request_id);return {...row,...(transport?{creationTransport:{kind:transport.kind,nodeId:transport.node_id,profileId:transport.profile_id,payloadHash:transport.payload_hash}}:{}),...(x?{verifiedInstant:true,actualModel:x.actual_model}:{}),...(c?{continuation:c.finished?'done':'pending',continuationCheckedAt:c.checked_at||null}:{}),...(o?{reconciliationReason:o.reason,reconciliationCheckedAt:o.checked_at}:{})};
 };
 const valid=v=>typeof v==='string'&&v.trim().length>0&&v.length<=256;
 const get=(p,id)=>{const row=db.prepare('SELECT * FROM team_chat_creations WHERE project_key=? AND request_id=?').get(p,id);if(!row)throw Error('creation_not_found');return addModel(row);};
 const tx=fn=>{db.exec('BEGIN IMMEDIATE');try{const result=fn();db.exec('COMMIT');return result;}catch(error){db.exec('ROLLBACK');throw error;}};
 return {
  reserve({projectKey,memberId,generation,accountId,projectId,payloadDigest,continueEnrollment=false,transport=null}){
   if(![projectKey,memberId,accountId,projectId].every(valid)||!Number.isSafeInteger(generation)||generation<1||typeof payloadDigest!=='string'||!/^[a-f0-9]{64}$/.test(payloadDigest))throw Error('invalid_creation_scope');
   if(transport!==null&&(transport.kind!=='ordinary_chrome'||!valid(transport.nodeId)||transport.profileId!==accountId||!/^sha256:[a-f0-9]{64}$/.test(transport.payloadHash||'')))throw Error('invalid_creation_transport');
   return tx(()=>{
    const old=db.prepare('SELECT * FROM team_chat_creations WHERE project_key=? AND member_id=? AND generation=?').get(projectKey,memberId,generation);
    if(old){const saved=route(old.request_id);if(!!saved!==!!transport||saved&&(saved.kind!==transport.kind||saved.node_id!==transport.nodeId||saved.profile_id!==transport.profileId||saved.payload_hash!==transport.payloadHash))throw Error('creation_transport_conflict');if(old.account_id!==accountId||old.project_id!==projectId||old.payload_digest!==payloadDigest)throw Error('creation_scope_conflict');if(continueEnrollment===true)db.prepare('INSERT OR IGNORE INTO team_chat_enrollment_continuations(request_id) VALUES (?)').run(old.request_id);return get(projectKey,old.request_id);}
    const pending=db.prepare("SELECT request_id FROM team_chat_creations WHERE project_key=? AND member_id=? AND state IN ('reserved','submitting','uncertain','acknowledged')").get(projectKey,memberId);
    if(pending)throw Error('creation_pending_reconciliation');
    if(!allowNew(projectKey))throw Error("project_work_not_open");
    const id=randomUUID();
    db.prepare('INSERT INTO team_chat_creations VALUES (?,?,?,?,?,?,?,?,NULL,NULL,?)').run(id,projectKey,memberId,generation,accountId,projectId,payloadDigest,'reserved',Date.now());
    if(transport)db.prepare('INSERT INTO team_chat_creation_transport VALUES(?,?,?,?,?)').run(id,transport.kind,transport.nodeId,transport.profileId,transport.payloadHash);
    if(continueEnrollment===true)db.prepare('INSERT OR IGNORE INTO team_chat_enrollment_continuations(request_id) VALUES (?)').run(id);
    return get(projectKey,id);
   });
  },
  get,
  // Missing receipt lookup is not proof of no submission; never archive or
  // reuse its original request. Keep a small, durable diagnostic observation.
  observeReceipt(projectKey,id,{expectedState,reason}){
   if(reason!==null&&reason!=='receipt_not_observed')throw Error('invalid_creation_observation');
   return tx(()=>{
    const row=get(projectKey,id);
    if(row.state!==expectedState||!['submitting','uncertain','acknowledged'].includes(row.state))throw Error('stale_creation');
    if(reason===null)db.prepare('DELETE FROM team_chat_creation_observations WHERE request_id=?').run(id);
    else{
     const stamp=Date.now();
     db.prepare('INSERT INTO team_chat_creation_observations VALUES (?,?,?) ON CONFLICT(request_id) DO UPDATE SET reason=excluded.reason,checked_at=excluded.checked_at').run(id,reason,stamp);
     if(row.state==='submitting')db.prepare("UPDATE team_chat_creations SET state='uncertain',updated_at=? WHERE project_key=? AND request_id=?").run(stamp,projectKey,id);
    }
    return get(projectKey,id);
   });
  },
  archiveUnsubmitted(p,id){
   return tx(()=>{
    const r=get(p,id);if(r.state!=='not_submitted'||r.conversation_id)throw Error('creation_retry_not_eligible');
    db.prepare('INSERT INTO team_chat_creation_retry_history SELECT * FROM team_chat_creations WHERE project_key=? AND request_id=?').run(p,id);
    db.prepare('DELETE FROM team_chat_creations WHERE project_key=? AND request_id=?').run(p,id);
    db.prepare('DELETE FROM team_chat_creation_observations WHERE request_id=?').run(id);
    return r;
   });
  },
  transition(projectKey,id,{expectedState,state,jobId,conversationId,model,verified=false}){
   return tx(()=>{
    const row=get(projectKey,id);
    if(row.state!==expectedState)throw Error('stale_creation');
    const allowed={reserved:['submitting','cancelled'],submitting:['acknowledged','uncertain','not_submitted'],acknowledged:['complete','uncertain'],uncertain:['acknowledged','complete','not_submitted']};
    if(!allowed[row.state]?.includes(state))throw Error('invalid_creation_transition');
    if(state!=='uncertain'&&verified!==true)throw Error('creation_verification_required');
    if(jobId!==undefined&&(!valid(jobId)||row.job_id&&row.job_id!==jobId))throw Error('creation_job_conflict');
    const nextJob=jobId??row.job_id;
    if(['acknowledged','complete'].includes(state)&&!valid(nextJob))throw Error('creation_job_required');
    if(state==='complete'?!valid(conversationId):conversationId!==undefined)throw Error('creation_conversation_invalid');
    db.prepare('UPDATE team_chat_creations SET state=?,job_id=?,conversation_id=?,updated_at=? WHERE project_key=? AND request_id=?').run(state,nextJob,state==='complete'?conversationId:null,Date.now(),projectKey,id);
    if(['complete','not_submitted','cancelled'].includes(state))db.prepare('DELETE FROM team_chat_creation_observations WHERE request_id=?').run(id);
    if(state==='complete'&&model?.verified===true&&model.requestedMode==='instant'&&model.selectedMode==='instant')
     db.prepare('INSERT OR IGNORE INTO team_chat_creation_instant_receipts VALUES (?,?)').run(id,/^[a-z0-9_.-]{1,70}$/i.test(model.actualModelSlug??'')?model.actualModelSlug:null);
    return get(projectKey,id);
   });
  },
  list(projectKey){return db.prepare("SELECT * FROM team_chat_creations WHERE project_key=? AND state!='cancelled' ORDER BY updated_at,request_id").all(projectKey).map(addModel);},
  pending(projectKey){return db.prepare("SELECT * FROM team_chat_creations WHERE project_key=? AND state IN ('reserved','submitting','uncertain','acknowledged') ORDER BY updated_at,request_id").all(projectKey);},
  nextEnrollmentContinuation(){
   const row=db.prepare("SELECT c.* FROM team_chat_enrollment_continuations k JOIN team_chat_creations c ON c.request_id=k.request_id LEFT JOIN team_chat_creation_observations o ON o.request_id=c.request_id WHERE k.finished=0 AND c.state IN ('reserved','submitting','uncertain','acknowledged','complete') AND (o.reason IS NULL OR o.checked_at<?) ORDER BY k.checked_at,c.updated_at,c.request_id LIMIT 1").get(Date.now()-30000);
   if(!row)return null;
   db.prepare('UPDATE team_chat_enrollment_continuations SET checked_at=? WHERE request_id=?').run(Date.now(),row.request_id);
   return addModel(row);
  },
  finishEnrollmentContinuation(id){db.prepare('UPDATE team_chat_enrollment_continuations SET finished=1 WHERE request_id=?').run(id);},
  close(){db.close();}
 };
}
