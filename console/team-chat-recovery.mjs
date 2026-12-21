import {createHash} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';

const key=v=>typeof v==='string'&&/^[A-Za-z0-9_:-]{1,160}$/.test(v);
const stamp=v=>Number.isSafeInteger(v)&&v>0?v:null;
const unsettled=new Set(['reserved','sending','uncertain']);
export function buildChatRecovery({projectKey,member,task,lanes=[],dispatches=[],ownerChat=null,lastConfirmedAt=null,now=Date.now()}){
 if(!key(projectKey)||!key(member?.id)||!Number.isSafeInteger(member.generation)||member.generation<1||member.state==='retired')return null;
 const {id:memberId,generation}=member;
 const lane=lanes.find(v=>v.member===memberId&&v.generation===generation&&v.state==='uncertain');
 const pending=lanes.filter(v=>v.member===memberId&&v.generation===generation&&['reserved','running','uncertain'].includes(v.state));
 const attempts=dispatches.filter(d=>d.member_id===memberId&&d.generation===generation&&unsettled.has(d.state));
 const chat=ownerChat&&ownerChat.generation===generation&&ownerChat.memberId===memberId?ownerChat:null;
 const old=Number.isSafeInteger(chat?.observedAt)&&now-chat.observedAt>=120000;
 const findings=[];
 if(chat?.state==='not_sent')findings.push({code:'message_not_submitted',at:stamp(chat.observedAt),reference:chat.id,source:'owner_work_chat'});
 if(chat?.state==='uncertain'||['queued','sending'].includes(chat?.state)&&old)
  findings.push({code:'message_receipt_unverified',at:stamp(chat.observedAt),reference:chat.id,source:'owner_work_chat'});
 if(lane)findings.push({code:'execution_receipt_unverified',at:stamp(lane.updated_at),reference:lane.id,source:'execution'});
 for(const attempt of attempts.filter(d=>d.state==='uncertain'))findings.push({
  code:'dispatch_receipt_unverified',at:stamp(attempt.updated_at),reference:attempt.id,source:'dispatch'
 });
 if(!findings.length)return null;
 const currentTask=task&&task.id===member.task_id&&task.projectKey===projectKey?{
  id:task.id,revision:task.revision,title:String(task.title??'').slice(0,200),state:String(task.state??'').slice(0,48)
 }:null;
 const blockers=[];
 if(pending.length||attempts.length||['queued','sending','uncertain'].includes(chat?.state))blockers.push('old_work_unsettled');
 if(member.task_id&&!currentTask)blockers.push('task_scope_unverified');
 if(currentTask&&!['completed','cancelled'].includes(currentTask.state))blockers.push('active_task_requires_manual_reconcile');
 const facts={projectKey,memberId,generation,currentTask,findings,blockers,lastConfirmedAt:stamp(lastConfirmedAt)};
 return {...facts,digest:createHash('sha256').update(JSON.stringify(facts)).digest('hex')};
}
export function openChatRecoveryReviews(file){
 const db=new DatabaseSync(file);
 db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS chat_recovery_reviews(project TEXT NOT NULL,member TEXT NOT NULL,generation INTEGER NOT NULL,digest TEXT NOT NULL,reviewed_at INTEGER NOT NULL,PRIMARY KEY(project,member,generation,digest))');
 const get=db.prepare('SELECT reviewed_at FROM chat_recovery_reviews WHERE project=? AND member=? AND generation=? AND digest=?');
 const find=c=>get.get(c.projectKey,c.memberId,c.generation,c.digest)?.reviewed_at??null;
 return {find,confirm(card,expectedDigest){
  if(!card||card.digest!==expectedDigest)throw Error('chat_recovery_snapshot_changed');
  if(card.blockers.length)throw Error('chat_recovery_reconcile_required');
  db.prepare('INSERT OR IGNORE INTO chat_recovery_reviews VALUES (?,?,?,?,?)').run(card.projectKey,card.memberId,card.generation,card.digest,Date.now());
  return {state:'reviewed',reviewedAt:find(card),projectKey:card.projectKey,memberId:card.memberId,generation:card.generation,digest:card.digest,
   bindingChanged:false,dispatched:false};
 },close:()=>db.close()};
}
