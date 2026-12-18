import {DatabaseSync} from 'node:sqlite';
import {randomUUID} from 'node:crypto';
export function openTeamWorkforceRequests(file){
 const db=new DatabaseSync(file);
 db.exec("PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS staffing_requests(id TEXT PRIMARY KEY,project TEXT NOT NULL,requester TEXT NOT NULL,request_key TEXT NOT NULL,role TEXT NOT NULL,count INTEGER NOT NULL,reason TEXT NOT NULL,state TEXT NOT NULL,approved_by TEXT,UNIQUE(project,requester,request_key)); CREATE TABLE IF NOT EXISTS staffing_slots(request_id TEXT NOT NULL,slot INTEGER NOT NULL,member_id TEXT,PRIMARY KEY(request_id,slot))");
 const get=(p,id)=>db.prepare('SELECT * FROM staffing_requests WHERE project=? AND id=?').get(p,id);
 const valid=s=>typeof s==='string'&&/^[a-zA-Z0-9_.:-]{1,128}$/.test(s);
 return {
  request(p,requester,{requestKey,role,count,reason}={}){
   if(![p,requester,requestKey,role].every(valid)||role==='lead'||!Number.isSafeInteger(count)||count<1||count>100||typeof reason!=='string'||!reason.trim()||Buffer.byteLength(reason)>8192)throw Error('invalid_staffing_request');
   const id=randomUUID();
   db.prepare("INSERT OR IGNORE INTO staffing_requests VALUES(?,?,?,?,?,?,?,'pending',NULL)").run(id,p,requester,requestKey,role,count,reason);
   const r=db.prepare('SELECT * FROM staffing_requests WHERE project=? AND requester=? AND request_key=?').get(p,requester,requestKey);
   if(r.role!==role||r.count!==count||r.reason!==reason)throw Error('staffing_request_conflict');
   return r;
  },
  decide(p,id,{approver,approve,maxMembers,currentMembers}={}){
   if(!valid(approver)||typeof approve!=='boolean'||![maxMembers,currentMembers].every(n=>Number.isSafeInteger(n)&&n>=0))throw Error('invalid_staffing_decision');
   db.exec('BEGIN IMMEDIATE');
   try{
    const r=get(p,id);if(!r||r.state!=='pending')throw Error('staffing_not_pending');
    const reserved=db.prepare("SELECT count(*) AS n FROM staffing_slots s JOIN staffing_requests r ON r.id=s.request_id WHERE r.project=? AND s.member_id IS NULL").get(p).n;
    if(approve&&currentMembers+reserved+r.count>maxMembers)throw Error('staffing_capacity_exceeded');
    db.prepare('UPDATE staffing_requests SET state=?,approved_by=? WHERE id=?').run(approve?'approved':'rejected',approver,id);
    if(approve)for(let n=0;n<r.count;n++)db.prepare('INSERT INTO staffing_slots VALUES(?,?,NULL)').run(id,n);
    db.exec('COMMIT');return get(p,id);
   }catch(e){db.exec('ROLLBACK');throw e;}
  },
  reserved(p){return db.prepare('SELECT count(*) AS n FROM staffing_slots s JOIN staffing_requests r ON r.id=s.request_id WHERE r.project=? AND s.member_id IS NULL').get(p).n;},
  assign(p,id,slot,memberId){if(!valid(memberId)||!Number.isSafeInteger(slot)||slot<0||get(p,id)?.state!=='approved')throw Error('invalid_staffing_slot');const result=db.prepare('UPDATE staffing_slots SET member_id=? WHERE request_id=? AND slot=? AND (member_id IS NULL OR member_id=?)').run(memberId,id,slot,memberId);if(result.changes!==1)throw Error('staffing_slot_conflict');return {slot,member_id:memberId};},
  list:p=>db.prepare('SELECT * FROM staffing_requests WHERE project=? ORDER BY rowid').all(p),
  slots(p,id){if(!get(p,id))throw Error('staffing_not_found');return db.prepare('SELECT slot,member_id FROM staffing_slots WHERE request_id=? ORDER BY slot').all(id);},
  close(){db.close();}
 };
}
