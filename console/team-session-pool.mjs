import {DatabaseSync} from 'node:sqlite';
import {randomUUID} from 'node:crypto';

// Internal service; provider verification and operator authorization belong
// to the trusted integration layer. Never expose these methods directly to MCP.
export function openSessionPool(file){
 const db=new DatabaseSync(file);
 db.exec("PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS team_sessions (id TEXT PRIMARY KEY, provider TEXT NOT NULL, external_key TEXT NOT NULL, state TEXT NOT NULL, project_key TEXT, member_id TEXT, generation INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL, UNIQUE(provider,external_key)); CREATE UNIQUE INDEX IF NOT EXISTS session_member_unique ON team_sessions(project_key,member_id) WHERE member_id IS NOT NULL;");
 const valid=s=>typeof s==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(s);
 const get=id=>{const r=db.prepare('SELECT * FROM team_sessions WHERE id=?').get(id);if(!r)throw new Error('session_not_found');return r;};
 const tx=fn=>{db.exec('BEGIN IMMEDIATE');try{const r=fn();db.exec('COMMIT');return r;}catch(e){db.exec('ROLLBACK');throw e;}};
 return {
  register({provider,externalKey}){
   if(!valid(provider)||!valid(externalKey))throw new Error('invalid_session');
   const id=randomUUID();
   db.prepare("INSERT INTO team_sessions(id,provider,external_key,state,updated_at) VALUES (?,?,?,'quarantined',?)").run(id,provider,externalKey,Date.now());
   return get(id);
  },
  list(){return db.prepare('SELECT * FROM team_sessions ORDER BY updated_at,id').all();},
  get,
  markClean(id,{expectedGeneration,authorizationCleared,contextCleared,providerVerified}={}){
   return tx(()=>{
    const r=get(id);
    if(r.generation!==expectedGeneration)throw new Error('stale_generation');
    if(r.state!=='quarantined'||r.project_key!==null||authorizationCleared!==true||contextCleared!==true||providerVerified!==true)throw new Error('session_clearance_required');
    db.prepare("UPDATE team_sessions SET state='idle',updated_at=? WHERE id=?").run(Date.now(),id);
    return get(id);
   });
  },
  allocate(id,{projectKey,memberId,expectedGeneration}={}){
   if(!valid(projectKey)||!valid(memberId))throw new Error('invalid_assignment');
   return tx(()=>{
    const r=get(id);
    if(r.generation!==expectedGeneration)throw new Error('stale_generation');
    if(r.state!=='idle'||r.project_key!==null)throw new Error('session_unavailable');
    db.prepare("UPDATE team_sessions SET state='allocated',project_key=?,member_id=?,generation=generation+1,updated_at=? WHERE id=?").run(projectKey,memberId,Date.now(),id);
    return get(id);
   });
  },
  release(id,{projectKey,memberId,expectedGeneration,workReconciled}={}){
   return tx(()=>{
    const r=get(id);
    if(r.generation!==expectedGeneration||r.project_key!==projectKey||r.member_id!==memberId)throw new Error('stale_assignment');
    if(r.state!=='allocated'||workReconciled!==true)throw new Error('handoff_required');
    db.prepare("UPDATE team_sessions SET state='quarantined',project_key=NULL,member_id=NULL,generation=generation+1,updated_at=? WHERE id=?").run(Date.now(),id);
    return get(id);
   });
  },
  close(){db.close();}
 };
}
