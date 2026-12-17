import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
// Internal event log. Consumers must make side effects idempotent;
// a cursor is advanced only after successful processing.
export function openTeamEvents(file){
 const db=new DatabaseSync(file);
 db.exec("PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS team_events(id INTEGER PRIMARY KEY AUTOINCREMENT, project_key TEXT NOT NULL, event_key TEXT NOT NULL, type TEXT NOT NULL, payload TEXT NOT NULL, digest TEXT NOT NULL, created_at INTEGER NOT NULL, UNIQUE(project_key,event_key)); CREATE TABLE IF NOT EXISTS team_event_cursors(project_key TEXT NOT NULL, consumer TEXT NOT NULL, last_id INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(project_key,consumer));");
 const valid=v=>typeof v==='string'&&/^[a-zA-Z0-9_.:-]{1,160}$/.test(v);
 const cursor=(p,c)=>db.prepare('SELECT last_id FROM team_event_cursors WHERE project_key=? AND consumer=?').get(p,c)?.last_id??0;
 const decode=r=>({id:r.id,projectKey:r.project_key,eventKey:r.event_key,type:r.type,payload:JSON.parse(r.payload),createdAt:r.created_at});
 const tx=fn=>{db.exec('BEGIN IMMEDIATE');try{const r=fn();db.exec('COMMIT');return r;}catch(e){db.exec('ROLLBACK');throw e;}};
 return {
  publish({projectKey,eventKey,type,payload={}}){
   if(![projectKey,eventKey,type].every(valid)||!payload||typeof payload!=='object'||Array.isArray(payload))throw new Error('invalid_event');
   const raw=JSON.stringify(payload);
   if(Buffer.byteLength(raw)>65536)throw new Error('event_too_large');
   const digest=createHash('sha256').update(JSON.stringify([type,raw])).digest('hex');
   return tx(()=>{
    db.prepare('INSERT INTO team_events(project_key,event_key,type,payload,digest,created_at) VALUES (?,?,?,?,?,?) ON CONFLICT(project_key,event_key) DO NOTHING').run(projectKey,eventKey,type,raw,digest,Date.now());
    const row=db.prepare('SELECT * FROM team_events WHERE project_key=? AND event_key=?').get(projectKey,eventKey);
    if(row.digest!==digest)throw new Error('event_key_conflict');
    return decode(row);
   });
  },
  pending(projectKey,consumer,{limit=100}={}){
   if(!valid(projectKey)||!valid(consumer)||!Number.isSafeInteger(limit)||limit<1||limit>500)throw new Error('invalid_consumer');
   return db.prepare('SELECT * FROM team_events WHERE project_key=? AND id>? ORDER BY id LIMIT ?').all(projectKey,cursor(projectKey,consumer),limit).map(decode);
  },
  acknowledge(projectKey,consumer,id){
   if(!valid(projectKey)||!valid(consumer)||!Number.isSafeInteger(id)||id<1)throw new Error('invalid_ack');
   return tx(()=>{
    const last=cursor(projectKey,consumer);
    if(last===id)return {lastId:last};
    const next=db.prepare('SELECT id FROM team_events WHERE project_key=? AND id>? ORDER BY id LIMIT 1').get(projectKey,last);
    if(!next||next.id!==id)throw new Error('event_ack_out_of_order');
    db.prepare('INSERT INTO team_event_cursors VALUES (?,?,?) ON CONFLICT(project_key,consumer) DO UPDATE SET last_id=excluded.last_id').run(projectKey,consumer,id);
    return {lastId:id};
   });
  },
  close(){db.close();}
 };
}
