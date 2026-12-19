import {continuationPrefix,createContinuationIndex} from './team-continuation-index.mjs';
import {DatabaseSync} from 'node:sqlite';
import {createHash,randomUUID} from 'node:crypto';
export const messageTypes=Object.freeze(['question','answer','request','progress','blocker','decision','review_request','test_request','test_result','handoff','notification','escalation']);
export function openTeamMailbox(file,{members}={}){
 if(!members)throw Error('mailbox_members_required');
 const db=new DatabaseSync(file);
 db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS employee_messages(id TEXT PRIMARY KEY,project TEXT NOT NULL,sender TEXT NOT NULL,recipient TEXT NOT NULL,request_key TEXT NOT NULL,digest TEXT NOT NULL,type TEXT NOT NULL,body TEXT NOT NULL,reply_to TEXT,created_at INTEGER NOT NULL,ack_at INTEGER,UNIQUE(project,sender,request_key)); CREATE INDEX IF NOT EXISTS employee_inbox ON employee_messages(project,recipient,ack_at,created_at)');
 db.exec('CREATE TABLE IF NOT EXISTS team_continuation_reports(project TEXT NOT NULL,message TEXT NOT NULL PRIMARY KEY,parent TEXT NOT NULL,generation INTEGER NOT NULL,recorded_at INTEGER NOT NULL); CREATE INDEX IF NOT EXISTS team_continuation_reports_parent ON team_continuation_reports(project,parent,recorded_at)');
 const valid=s=>typeof s==='string'&&/^[a-zA-Z0-9_.:-]{1,128}$/.test(s);
 const index=createContinuationIndex(db);
 const tx=fn=>{db.exec('BEGIN IMMEDIATE');try{const r=fn();db.exec('COMMIT');return r;}catch(e){db.exec('ROLLBACK');throw e;}};
 const get=(p,id)=>db.prepare('SELECT * FROM employee_messages WHERE project=? AND id=?').get(p,id)??null;
 function write(p,sender,{recipient,requestKey,type,body,replyTo=null}){
  if(![p,sender,recipient,requestKey].every(valid)||sender===recipient||!messageTypes.includes(type)||typeof body!=='string'||
     !body.trim()||Buffer.byteLength(body)>16384)throw Error('invalid_employee_message');
  if(!members.get(p,sender)||!members.get(p,recipient))throw Error('message_member_missing');
  const digest=createHash('sha256').update(JSON.stringify([recipient,type,body,replyTo])).digest('hex');
  const old=db.prepare('SELECT * FROM employee_messages WHERE project=? AND sender=? AND request_key=?').get(p,sender,requestKey);
  if(old){if(old.digest!==digest)throw Error('message_idempotency_conflict');return old;}
  if(replyTo!==null&&!db.prepare('SELECT id FROM employee_messages WHERE project=? AND id=? AND sender=? AND recipient=?').get(p,replyTo,recipient,sender))throw Error('message_reply_invalid');
  const count=db.prepare('SELECT count(*) AS n FROM employee_messages WHERE project=? AND sender=? AND created_at>?').get(p,sender,Date.now()-60000).n;
  if(count>=60)throw Error('message_rate_limit');
  const id=randomUUID();
  db.prepare('INSERT INTO employee_messages VALUES(?,?,?,?,?,?,?,?,?,?,NULL)').run(id,p,sender,recipient,requestKey,digest,type,body,replyTo,Date.now());
  return get(p,id);
 }
 return {
  send(p,sender,args={}){
   if((args?.requestKey?.startsWith?.(continuationPrefix)||args?.requestKey?.startsWith?.('provider-round:')))throw Error('reserved_continuation_key');
   return tx(()=>write(p,sender,args));
  },
  // The worker identity/generation is derived from the authenticated tool boundary.
  sendAuthenticated(p,sender,args,actor){
   if((args?.requestKey?.startsWith?.(continuationPrefix)||args?.requestKey?.startsWith?.('provider-round:')))throw Error('reserved_continuation_key');
   return tx(()=>{
    const parent=args?.replyTo?index.byMessage(p,args.replyTo):null;
    if(!parent||!['progress','blocker','review_request','handoff'].includes(args.type))return write(p,sender,args);
    const member=members.get(p,sender);
    if(parent.member!==sender||parent.lead!==args.recipient||actor?.memberId!==sender||
       actor.projectKey!==p||actor.generation!==parent.generation||member.generation!==parent.generation||
       actor.sessionKey!==member.session_key||!member.session_key)throw Error('continuation_report_scope_changed');
    const row=write(p,sender,args);
    db.prepare('INSERT OR IGNORE INTO team_continuation_reports(project,message,parent,generation,recorded_at) VALUES (?,?,?,?,?)')
     .run(p,row.id,parent.message,parent.generation,Date.now());
    return row;
   });
  },
  continuationRound:index.byRound,
  formalReport(p,id){return db.prepare('SELECT parent,generation FROM team_continuation_reports WHERE project=? AND message=?').get(p,id)??null;},
  wakeReports(p,parent){
   return db.prepare(`SELECT m.id,m.type,m.body,m.sender,m.recipient,r.generation FROM team_continuation_reports r
    JOIN employee_messages m ON m.id=r.message AND m.project=r.project
    WHERE r.project=? AND r.parent=? ORDER BY CASE WHEN m.type='progress' THEN 0 ELSE 1 END DESC,
    r.recorded_at DESC,r.rowid DESC LIMIT 1`).get(p,parent)??null;
  },
  recordVerifiedProviderRound(p,{messageId,memberId,generation,sessionKey,laneId,type,body}){
   if(!['progress','review_request','handoff','blocker'].includes(type)||!valid(laneId)||!valid(messageId))
    throw Error('invalid_provider_round_report');
   return tx(()=>{
    const parent=index.byMessage(p,messageId),m=members.get(p,memberId);
    if(!parent||parent.member!==memberId||generation!==parent.generation||
       m.generation!==generation||m.session_key!==sessionKey||!m.session_key)throw Error('continuation_report_scope_changed');
    const row=write(p,memberId,{recipient:parent.lead,requestKey:'provider-round:'+laneId,type,body,replyTo:messageId});
    db.prepare('INSERT OR IGNORE INTO team_continuation_reports(project,message,parent,generation,recorded_at) VALUES (?,?,?,?,?)')
     .run(p,row.id,parent.message,generation,Date.now());
    return row;
   });
  },
  latestContinuation:index.latest,
  continuationFor:index.byMessage,
  enqueueContinuation(p,s,body,validate){
   if(![p,s?.dispatchId,s?.taskId,s?.leadId,s?.memberId].every(valid)||
      ![s.round,s.taskRevision,s.leadGeneration,s.generation].every(n=>Number.isSafeInteger(n)&&n>0)||
      typeof validate!=='function')throw Error('invalid_continuation');
   return tx(()=>{
    const previous=index.latest(p,s.dispatchId);
    const same=index.byRound(p,s.dispatchId,s.round);
    if(same&&(same.task!==s.taskId||same.task_revision!==s.taskRevision||same.member!==s.memberId||
     same.generation!==s.generation||same.lead!==s.leadId||same.lead_generation!==s.leadGeneration))throw Error('continuation_round_conflict');
    if(!same){
     if(s.round!==(previous?.round??0)+1)throw Error('continuation_round_conflict');
     validate(previous);
    }
    const row=write(p,s.leadId,{recipient:s.memberId,type:'request',requestKey:continuationPrefix+s.dispatchId+':'+s.round,body});
    if(!same)index.insert(p,s,row.id);
    return {row,replayed:!!same};
   });
  },
  recent(p,{limit=50}={}){if(!valid(p)||!Number.isSafeInteger(limit)||limit<1||limit>100)throw Error('invalid_message_history_query');return db.prepare('SELECT id,sender,recipient,type,created_at,ack_at FROM employee_messages WHERE project=? ORDER BY created_at DESC,id DESC LIMIT ?').all(p,limit);},
  replies(p,id){return db.prepare('SELECT * FROM employee_messages WHERE project=? AND reply_to=? ORDER BY created_at,id').all(p,id);},
  get,
  inbox(p,recipient,{limit=50}={}){if(!Number.isSafeInteger(limit)||limit<1||limit>100)throw Error('invalid_inbox_limit');return db.prepare('SELECT * FROM employee_messages WHERE project=? AND recipient=? AND ack_at IS NULL ORDER BY created_at,id LIMIT ?').all(p,recipient,limit);},
  pendingPage(p,recipient,{limit=100,after=null}={}){if(!Number.isSafeInteger(limit)||limit<1||limit>100||after!==null&&(!Number.isSafeInteger(after.created_at)||!valid(after.id)))throw Error('invalid_inbox_cursor');return after===null?db.prepare('SELECT * FROM employee_messages WHERE project=? AND recipient=? AND ack_at IS NULL ORDER BY created_at,id LIMIT ?').all(p,recipient,limit):db.prepare('SELECT * FROM employee_messages WHERE project=? AND recipient=? AND ack_at IS NULL AND (created_at>? OR (created_at=? AND id>?)) ORDER BY created_at,id LIMIT ?').all(p,recipient,after.created_at,after.created_at,after.id,limit);},
  acknowledge(p,recipient,id){return db.prepare('UPDATE employee_messages SET ack_at=COALESCE(ack_at,?) WHERE project=? AND recipient=? AND id=?').run(Date.now(),p,recipient,id).changes===1;},
  close(){db.close();}
 };
}
