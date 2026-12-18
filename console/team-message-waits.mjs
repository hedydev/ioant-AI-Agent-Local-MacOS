import {DatabaseSync} from 'node:sqlite';
export function openTeamMessageWaits(file,{members,mailbox}={}){
 if(!members||!mailbox)throw Error('wait_dependencies_required');
 const db=new DatabaseSync(file);
 db.exec("PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS message_waits(project TEXT NOT NULL,message_id TEXT NOT NULL,waiter TEXT NOT NULL,recipient TEXT NOT NULL,generation INTEGER NOT NULL,deadline INTEGER NOT NULL,state TEXT NOT NULL,reply_id TEXT,PRIMARY KEY(project,message_id))");
 const get=(p,id)=>db.prepare('SELECT * FROM message_waits WHERE project=? AND message_id=?').get(p,id);
 return {
  begin(p,memberId,{messageId,generation,timeoutMs=300000}={}){
   const m=members.get(p,memberId),msg=mailbox.get(p,messageId);
   if(!m||m.generation!==generation||!msg||msg.sender!==memberId||!Number.isSafeInteger(timeoutMs)||timeoutMs<1000||timeoutMs>86400000)throw Error('wait_scope_invalid');
   db.exec('BEGIN IMMEDIATE');
   try{
    const old=get(p,messageId);if(old){if(old.generation!==generation)throw Error('wait_generation_conflict');db.exec('COMMIT');return old;}
    const edges=db.prepare("SELECT waiter,recipient FROM message_waits WHERE project=? AND state='waiting'").all(p);
    const seen=new Set(),queue=[msg.recipient];
    while(queue.length){const id=queue.pop();if(id===memberId)throw Error('employee_wait_cycle');if(seen.has(id))continue;seen.add(id);for(const e of edges)if(e.waiter===id)queue.push(e.recipient);}
    db.prepare("INSERT INTO message_waits VALUES(?,?,?,?,?,?,'waiting',NULL)").run(p,messageId,memberId,msg.recipient,generation,Date.now()+timeoutMs);
    db.exec('COMMIT');return get(p,messageId);
   }catch(e){db.exec('ROLLBACK');throw e;}
  },
  resolve(p,id,replyId){
   const w=get(p,id),reply=mailbox.get(p,replyId);
   if(!w||!reply||reply.reply_to!==id||reply.sender!==w.recipient||reply.recipient!==w.waiter)throw Error('wait_reply_invalid');
   if(w.state==='resolved'&&w.reply_id===replyId)return w;
   if(db.prepare("UPDATE message_waits SET state='resolved',reply_id=? WHERE project=? AND message_id=? AND state='waiting'").run(replyId,p,id).changes!==1)throw Error('wait_not_pending');
   return get(p,id);
  },
  reconcile(p){const pending=db.prepare("SELECT * FROM message_waits WHERE project=? AND state='waiting'").all(p);let resolved=0;for(const w of pending){const reply=mailbox.replies(p,w.message_id).find(r=>r.sender===w.recipient&&r.recipient===w.waiter&&r.created_at<=w.deadline);if(reply){resolved+=db.prepare("UPDATE message_waits SET state='resolved',reply_id=? WHERE project=? AND message_id=? AND state='waiting'").run(reply.id,p,w.message_id).changes;}}return resolved;},
  expire(p,now=Date.now()){return db.prepare("UPDATE message_waits SET state='timed_out' WHERE project=? AND state='waiting' AND deadline<=?").run(p,now).changes;},
  list:p=>db.prepare('SELECT * FROM message_waits WHERE project=? ORDER BY deadline').all(p),
  close(){db.close();}
 };
}
