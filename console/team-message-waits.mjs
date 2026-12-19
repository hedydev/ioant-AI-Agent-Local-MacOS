import {DatabaseSync} from 'node:sqlite';

export function openTeamMessageWaits(file,{members,mailbox,now=Date.now}={}){
 if(!members||!mailbox||typeof now!=='function')throw Error('wait_dependencies_required');
 const db=new DatabaseSync(file);
 db.exec("PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS message_waits(project TEXT NOT NULL,message_id TEXT NOT NULL,waiter TEXT NOT NULL,recipient TEXT NOT NULL,generation INTEGER NOT NULL,deadline INTEGER NOT NULL,state TEXT NOT NULL,reply_id TEXT,PRIMARY KEY(project,message_id))");
 const get=(p,id)=>db.prepare('SELECT * FROM message_waits WHERE project=? AND message_id=?').get(p,id);
 const pending=p=>db.prepare("SELECT * FROM message_waits WHERE project=? AND state='waiting'").all(p);
 const current=(p,w)=>members.get(p,w.waiter)?.generation===w.generation;
 const matches=(w,reply)=>reply?.reply_to===w.message_id&&reply.sender===w.recipient&&reply.recipient===w.waiter;
 const timely=(w,r)=>matches(w,r)&&Number.isSafeInteger(r.created_at)&&r.created_at<=w.deadline;
 const firstReply=(p,w)=>mailbox.replies(p,w.message_id).find(r=>timely(w,r));
 const settle=(p,w,reply)=>db.prepare("UPDATE message_waits SET state='resolved',reply_id=? WHERE project=? AND message_id=? AND state='waiting'").run(reply.id,p,w.message_id).changes===1;
 return {
  begin(p,memberId,{messageId,generation,timeoutMs=300000}={}){
   const m=members.get(p,memberId),msg=mailbox.get(p,messageId);
   if(!m||m.generation!==generation||!msg||msg.sender!==memberId||!Number.isSafeInteger(timeoutMs)||timeoutMs<1000||timeoutMs>86400000)throw Error('wait_scope_invalid');
   db.exec('BEGIN IMMEDIATE');
   try{
    const old=get(p,messageId);
    if(old){if(old.generation!==generation)throw Error('wait_generation_conflict');db.exec('COMMIT');return old;}
    const time=now(),w={message_id:messageId,waiter:memberId,recipient:msg.recipient,generation,deadline:time+timeoutMs};
    const reply=firstReply(p,w);
    if(!reply){
     const edges=pending(p).filter(e=>e.deadline>=time&&current(p,e)&&!firstReply(p,e));
     const seen=new Set(),queue=[msg.recipient];
     while(queue.length){
      const id=queue.pop();
      if(id===memberId)throw Error('employee_wait_cycle');
      if(seen.has(id))continue;
      seen.add(id);
      for(const e of edges)if(e.waiter===id)queue.push(e.recipient);
     }
    }
    db.prepare("INSERT INTO message_waits VALUES(?,?,?,?,?,?,?,?)").run(p,messageId,memberId,msg.recipient,generation,w.deadline,reply?'resolved':'waiting',reply?.id??null);
    db.exec('COMMIT');return get(p,messageId);
   }catch(e){db.exec('ROLLBACK');throw e;}
  },
  resolve(p,id,replyId){
   const w=get(p,id),reply=mailbox.get(p,replyId);
   if(!w||!matches(w,reply))throw Error('wait_reply_invalid');
   if(w.state==='resolved'&&w.reply_id===replyId)return w;
   if(w.state!=='waiting')throw Error('wait_not_pending');
   if(!current(p,w)||!timely(w,reply))return w;
   // A persisted earlier reply wins even if the caller is retrying a newer one.
   settle(p,w,firstReply(p,w)??reply);
   return get(p,id);
  },
  noticeReply(p,reply){
   if(!reply?.reply_to)return null;
   const w=get(p,reply.reply_to);
   if(w?.state!=='waiting'||!current(p,w)||!timely(w,reply))return w??null;
   settle(p,w,firstReply(p,w)??reply);
   return get(p,w.message_id);
  },
  reconcile(p){
   let resolved=0;
   for(const w of pending(p)){
    const reply=current(p,w)?firstReply(p,w):null;
    if(reply&&settle(p,w,reply))resolved++;
   }
   return resolved;
  },
  expire(p,time=now()){
   let expired=0;
   for(const w of pending(p)){
    if(w.deadline>time)continue;
    // A reply persisted on time still wins when the scheduler wakes late.
    const reply=current(p,w)?firstReply(p,w):null;
    if(reply){settle(p,w,reply);continue;}
    expired+=db.prepare("UPDATE message_waits SET state='timed_out' WHERE project=? AND message_id=? AND state='waiting'").run(p,w.message_id).changes;
   }
   return expired;
  },
  list:p=>db.prepare('SELECT * FROM message_waits WHERE project=? ORDER BY deadline').all(p),
  close(){db.close();}
 };
}
