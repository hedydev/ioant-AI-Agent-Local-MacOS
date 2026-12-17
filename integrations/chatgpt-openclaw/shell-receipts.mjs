import {DatabaseSync} from 'node:sqlite';
import {mkdirSync} from 'node:fs';
import {dirname,isAbsolute} from 'node:path';

// Trusted server-owned database path. Store sanitized receipts, not commands,
// environment variables or authorization credentials.
export function openShellReceipts(file){
 if(typeof file!=='string'||!isAbsolute(file))throw new Error('invalid_receipt_path');
 mkdirSync(dirname(file),{recursive:true,mode:0o700});
 const db=new DatabaseSync(file);
 db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS shell_receipts (id TEXT PRIMARY KEY, project_key TEXT NOT NULL, state TEXT NOT NULL, data TEXT NOT NULL)');
 const terminal=new Set(['succeeded','failed','cancelled']);
 const transitions={queued:['running','cancelled','inconclusive'],running:['cancelling','succeeded','failed','cancelled','inconclusive'],cancelling:['succeeded','failed','cancelled','inconclusive']};
 const get=(projectKey,id)=>db.prepare('SELECT * FROM shell_receipts WHERE project_key=? AND id=?').get(projectKey,id);
 function encode(receipt){
  if(!receipt||typeof receipt.id!=='string'||!/^[a-zA-Z0-9_-]{1,128}$/.test(receipt.id)||typeof receipt.projectKey!=='string'||!receipt.projectKey)throw new Error('invalid_receipt');
  const {id,projectKey,state,createdAt,startedAt,finishedAt}=receipt;
  const data={id,projectKey,state,createdAt,startedAt,finishedAt};
  if(receipt.result){
   const {ok,exitCode,cancelled,timedOut,processGroupAbsent}=receipt.result;
   data.result={ok,exitCode,cancelled,timedOut,processGroupAbsent};
  }
  return JSON.stringify(data);
 }
 return {
  admit(receipt){
   if(receipt?.state!=='queued')throw new Error('invalid_initial_state');
   const data=encode(receipt);
   const result=db.prepare('INSERT OR IGNORE INTO shell_receipts VALUES (?,?,?,?)').run(receipt.id,receipt.projectKey,receipt.state,data);
   if(result.changes!==1)throw new Error('duplicate_job');
  },
  update(receipt){
   const data=encode(receipt);
   db.exec('BEGIN IMMEDIATE');
   try{
    const old=get(receipt.projectKey,receipt.id);
    if(!old)throw new Error('job_not_found');
    if(!transitions[old.state]?.includes(receipt.state))throw new Error('invalid_receipt_transition');
    db.prepare('UPDATE shell_receipts SET state=?,data=? WHERE id=? AND project_key=?').run(receipt.state,data,receipt.id,receipt.projectKey);
    db.exec('COMMIT');
   }catch(error){db.exec('ROLLBACK');throw error;}
  },
  result(projectKey,id){const row=get(projectKey,id);if(!row)throw new Error('job_not_found');return JSON.parse(row.data);},
  unsettled(){return db.prepare("SELECT data FROM shell_receipts WHERE state IN ('queued','running','cancelling','inconclusive')").all().map(row=>JSON.parse(row.data));},
  // Internal recovery only: queued receipts can be cancelled after exclusive
  // ownership of the previous scheduler has been established by the caller.
  // Running/uncertain commands require independent process reconciliation.
  cancelAbandonedQueued(projectKey,id,{exclusiveOwnerVerified=false}={}){
   if(exclusiveOwnerVerified!==true)throw new Error('exclusive_owner_required');
   db.exec('BEGIN IMMEDIATE');
   try{
    const old=get(projectKey,id);
    if(!old)throw new Error('job_not_found');
    if(old.state!=='queued')throw new Error('job_requires_reconciliation');
    const data={...JSON.parse(old.data),state:'cancelled',finishedAt:Date.now(),recovery:'abandoned_before_launch'};
    db.prepare('UPDATE shell_receipts SET state=?,data=? WHERE id=? AND project_key=?').run(data.state,JSON.stringify(data),id,projectKey);
    db.exec('COMMIT');return data;
   }catch(error){db.exec('ROLLBACK');throw error;}
  },
  archived(projectKey,id){const row=get(projectKey,id);return !!row&&terminal.has(row.state);},
  close(){db.close();}
 };
}
