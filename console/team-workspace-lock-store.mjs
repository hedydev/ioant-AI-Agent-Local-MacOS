import {DatabaseSync} from 'node:sqlite';
import {randomUUID} from 'node:crypto';
export function openTeamWorkspaceLockStore(file){
 const db=new DatabaseSync(file);
 db.exec('PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; CREATE TABLE IF NOT EXISTS workspace_locks(project_key TEXT NOT NULL,workspace_id TEXT NOT NULL,token TEXT NOT NULL,owner TEXT NOT NULL,created_at INTEGER NOT NULL,PRIMARY KEY(project_key,workspace_id))');
 function scope(s){
  if(!s||![s.projectKey,s.workspaceId].every(x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(x)))throw Error('invalid_workspace_lock_scope');
  return [s.projectKey,s.workspaceId];
 }
 return {
  acquire(s,owner){
   const k=scope(s);
   if(typeof owner!=='string'||!owner.length||owner.length>256)throw Error('invalid_lock_owner');
   const token=randomUUID();
   const r=db.prepare('INSERT OR IGNORE INTO workspace_locks VALUES(?,?,?,?,?)').run(...k,token,owner,Date.now());
   if(!r.changes)throw Error('workspace_busy');
   return token;
  },
  held(s,token){return !!db.prepare('SELECT 1 FROM workspace_locks WHERE project_key=? AND workspace_id=? AND token=?').get(...scope(s),token);},
  release(s,token){return db.prepare('DELETE FROM workspace_locks WHERE project_key=? AND workspace_id=? AND token=?').run(...scope(s),token).changes===1;},
  recoveryRecord(s){return db.prepare('SELECT * FROM workspace_locks WHERE project_key=? AND workspace_id=?').get(...scope(s))??null;},
  list(projectKey){return db.prepare('SELECT project_key,workspace_id,owner,created_at FROM workspace_locks WHERE project_key=?').all(projectKey);},
  close(){db.close();}
 };
}
