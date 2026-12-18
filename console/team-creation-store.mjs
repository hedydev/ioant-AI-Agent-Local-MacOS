import {DatabaseSync} from 'node:sqlite';
import {randomUUID} from 'node:crypto';

// Durable creation journal. No provider calls or employee authorization.
export function openTeamCreationStore(file){
 const db=new DatabaseSync(file);
 db.exec("PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS team_chat_creations(request_id TEXT PRIMARY KEY,project_key TEXT NOT NULL,member_id TEXT NOT NULL,generation INTEGER NOT NULL,account_id TEXT NOT NULL,project_id TEXT NOT NULL,payload_digest TEXT NOT NULL,state TEXT NOT NULL,job_id TEXT,conversation_id TEXT,updated_at INTEGER NOT NULL,UNIQUE(project_key,member_id,generation));");
 const valid=v=>typeof v==='string'&&v.trim().length>0&&v.length<=256;
 const get=(p,id)=>{const row=db.prepare('SELECT * FROM team_chat_creations WHERE project_key=? AND request_id=?').get(p,id);if(!row)throw Error('creation_not_found');return row;};
 const tx=fn=>{db.exec('BEGIN IMMEDIATE');try{const result=fn();db.exec('COMMIT');return result;}catch(error){db.exec('ROLLBACK');throw error;}};
 return {
  reserve({projectKey,memberId,generation,accountId,projectId,payloadDigest}){
   if(![projectKey,memberId,accountId,projectId].every(valid)||!Number.isSafeInteger(generation)||generation<1||typeof payloadDigest!=='string'||!/^[a-f0-9]{64}$/.test(payloadDigest))throw Error('invalid_creation_scope');
   return tx(()=>{
    const old=db.prepare('SELECT * FROM team_chat_creations WHERE project_key=? AND member_id=? AND generation=?').get(projectKey,memberId,generation);
    if(old){if(old.account_id!==accountId||old.project_id!==projectId||old.payload_digest!==payloadDigest)throw Error('creation_scope_conflict');return old;}
    const pending=db.prepare("SELECT request_id FROM team_chat_creations WHERE project_key=? AND member_id=? AND state IN ('reserved','submitting','uncertain','acknowledged')").get(projectKey,memberId);
    if(pending)throw Error('creation_pending_reconciliation');
    const id=randomUUID();
    db.prepare('INSERT INTO team_chat_creations VALUES (?,?,?,?,?,?,?,?,NULL,NULL,?)').run(id,projectKey,memberId,generation,accountId,projectId,payloadDigest,'reserved',Date.now());
    return get(projectKey,id);
   });
  },
  get,
  transition(projectKey,id,{expectedState,state,jobId,conversationId,verified=false}){
   return tx(()=>{
    const row=get(projectKey,id);
    if(row.state!==expectedState)throw Error('stale_creation');
    const allowed={reserved:['submitting','cancelled'],submitting:['acknowledged','uncertain'],acknowledged:['complete','uncertain'],uncertain:['acknowledged','complete']};
    if(!allowed[row.state]?.includes(state))throw Error('invalid_creation_transition');
    if(state!=='uncertain'&&verified!==true)throw Error('creation_verification_required');
    if(jobId!==undefined&&(!valid(jobId)||row.job_id&&row.job_id!==jobId))throw Error('creation_job_conflict');
    const nextJob=jobId??row.job_id;
    if(['acknowledged','complete'].includes(state)&&!valid(nextJob))throw Error('creation_job_required');
    if(state==='complete'?!valid(conversationId):conversationId!==undefined)throw Error('creation_conversation_invalid');
    db.prepare('UPDATE team_chat_creations SET state=?,job_id=?,conversation_id=?,updated_at=? WHERE project_key=? AND request_id=?').run(state,nextJob,state==='complete'?conversationId:null,Date.now(),projectKey,id);
    return get(projectKey,id);
   });
  },
  list(projectKey){return db.prepare("SELECT * FROM team_chat_creations WHERE project_key=? AND state!='cancelled' ORDER BY updated_at,request_id").all(projectKey);},
  pending(projectKey){return db.prepare("SELECT * FROM team_chat_creations WHERE project_key=? AND state IN ('reserved','submitting','uncertain','acknowledged') ORDER BY updated_at,request_id").all(projectKey);},
  close(){db.close();}
 };
}
