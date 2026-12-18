import {DatabaseSync} from 'node:sqlite';
import {createHash,randomUUID} from 'node:crypto';
export const messageTypes=Object.freeze(['question','answer','request','progress','blocker','decision','review_request','test_request','test_result','handoff','notification','escalation']);
export function openTeamMailbox(file,{members}={}){
 if(!members)throw Error('mailbox_members_required');
 const db=new DatabaseSync(file);
 db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS employee_messages(id TEXT PRIMARY KEY,project TEXT NOT NULL,sender TEXT NOT NULL,recipient TEXT NOT NULL,request_key TEXT NOT NULL,digest TEXT NOT NULL,type TEXT NOT NULL,body TEXT NOT NULL,reply_to TEXT,created_at INTEGER NOT NULL,ack_at INTEGER,UNIQUE(project,sender,request_key)); CREATE INDEX IF NOT EXISTS employee_inbox ON employee_messages(project,recipient,ack_at,created_at)');
 const valid=s=>typeof s==='string'&&/^[a-zA-Z0-9_.:-]{1,128}$/.test(s);
 return {
  send(p,sender,{recipient,requestKey,type,body,replyTo=null}={}){
   if(![p,sender,recipient,requestKey].every(valid)||sender===recipient||!messageTypes.includes(type)||typeof body!=='string'||!body.trim()||Buffer.byteLength(body)>16384)throw Error('invalid_employee_message');
   if(!members.get(p,sender)||!members.get(p,recipient))throw Error('message_member_missing');
   const digest=createHash('sha256').update(JSON.stringify([recipient,type,body,replyTo])).digest('hex');
   db.exec('BEGIN IMMEDIATE');
   try{
    const old=db.prepare('SELECT * FROM employee_messages WHERE project=? AND sender=? AND request_key=?').get(p,sender,requestKey);
    if(old){if(old.digest!==digest)throw Error('message_idempotency_conflict');db.exec('COMMIT');return old;}
    if(replyTo!==null&&!db.prepare('SELECT id FROM employee_messages WHERE project=? AND id=? AND sender=? AND recipient=?').get(p,replyTo,recipient,sender))throw Error('message_reply_invalid');
    const count=db.prepare('SELECT count(*) AS n FROM employee_messages WHERE project=? AND sender=? AND created_at>?').get(p,sender,Date.now()-60000).n;
    if(count>=60)throw Error('message_rate_limit');
    const id=randomUUID();
    db.prepare('INSERT INTO employee_messages VALUES(?,?,?,?,?,?,?,?,?,?,NULL)').run(id,p,sender,recipient,requestKey,digest,type,body,replyTo,Date.now());
    const row=db.prepare('SELECT * FROM employee_messages WHERE id=?').get(id);db.exec('COMMIT');return row;
   }catch(e){db.exec('ROLLBACK');throw e;}
  },
  recent(p,{limit=50}={}){if(!valid(p)||!Number.isSafeInteger(limit)||limit<1||limit>100)throw Error('invalid_message_history_query');return db.prepare('SELECT id,sender,recipient,type,created_at,ack_at FROM employee_messages WHERE project=? ORDER BY created_at DESC,id DESC LIMIT ?').all(p,limit);},
  replies(p,id){return db.prepare('SELECT * FROM employee_messages WHERE project=? AND reply_to=? ORDER BY created_at,id').all(p,id);},
  get(p,id){return db.prepare('SELECT * FROM employee_messages WHERE project=? AND id=?').get(p,id)??null;},
  inbox(p,recipient,{limit=50}={}){if(!Number.isSafeInteger(limit)||limit<1||limit>100)throw Error('invalid_inbox_limit');return db.prepare('SELECT * FROM employee_messages WHERE project=? AND recipient=? AND ack_at IS NULL ORDER BY created_at,id LIMIT ?').all(p,recipient,limit);},
  pendingPage(p,recipient,{limit=100,after=null}={}){if(!Number.isSafeInteger(limit)||limit<1||limit>100||after!==null&&(!Number.isSafeInteger(after.created_at)||!valid(after.id)))throw Error('invalid_inbox_cursor');return after===null?db.prepare('SELECT * FROM employee_messages WHERE project=? AND recipient=? AND ack_at IS NULL ORDER BY created_at,id LIMIT ?').all(p,recipient,limit):db.prepare('SELECT * FROM employee_messages WHERE project=? AND recipient=? AND ack_at IS NULL AND (created_at>? OR (created_at=? AND id>?)) ORDER BY created_at,id LIMIT ?').all(p,recipient,after.created_at,after.created_at,after.id,limit);},
  acknowledge(p,recipient,id){return db.prepare('UPDATE employee_messages SET ack_at=COALESCE(ack_at,?) WHERE project=? AND recipient=? AND id=?').run(Date.now(),p,recipient,id).changes===1;},
  close(){db.close();}
 };
}
