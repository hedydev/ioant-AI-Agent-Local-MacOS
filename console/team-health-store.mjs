import {DatabaseSync} from 'node:sqlite';
import {classifyMemberHealth} from './team-health.mjs';

// Internal scheduler store. Member and observation inputs must come from
// trusted registries; this module does not authenticate a Chat.
export function openTeamHealthStore(file){
 const db=new DatabaseSync(file);
 db.exec("PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS member_health(project_key TEXT NOT NULL, member_id TEXT NOT NULL, generation INTEGER NOT NULL, state TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY(project_key,member_id)); CREATE TABLE IF NOT EXISTS health_events(id INTEGER PRIMARY KEY AUTOINCREMENT, project_key TEXT NOT NULL, member_id TEXT NOT NULL, generation INTEGER NOT NULL, data TEXT NOT NULL, acknowledged_at INTEGER);");
 const tx=fn=>{db.exec('BEGIN IMMEDIATE');try{const r=fn();db.exec('COMMIT');return r;}catch(e){db.exec('ROLLBACK');throw e;}};
 return {
  observe(projectKey,input){
   if(typeof projectKey!=='string'||!projectKey||input?.member?.project_key!==projectKey)throw new Error('invalid_project');
   const h=classifyMemberHealth(input);
   return tx(()=>{
    const old=db.prepare('SELECT * FROM member_health WHERE project_key=? AND member_id=?').get(projectKey,h.memberId);
    if(old&&(old.generation>h.generation||(old.generation===h.generation&&JSON.parse(old.data).checkedAt>h.checkedAt)))throw new Error('stale_observation');
    const changed=!old||old.generation!==h.generation||old.state!==h.state||JSON.parse(old.data).evidence!==h.evidence;
    const data=JSON.stringify(h);
    db.prepare('INSERT INTO member_health VALUES (?,?,?,?,?) ON CONFLICT(project_key,member_id) DO UPDATE SET generation=excluded.generation,state=excluded.state,data=excluded.data').run(projectKey,h.memberId,h.generation,h.state,data);
    let eventId=null;
    if(changed&&(h.notify||(old&&JSON.parse(old.data).notify))){
     eventId=Number(db.prepare('INSERT INTO health_events(project_key,member_id,generation,data) VALUES (?,?,?,?)').run(projectKey,h.memberId,h.generation,data).lastInsertRowid);
    }
    return {health:h,eventId};
   });
  },
  list(projectKey){return db.prepare('SELECT data FROM member_health WHERE project_key=? ORDER BY member_id').all(projectKey).map(r=>JSON.parse(r.data));},
  pending(projectKey,{limit=100}={}){
   if(!Number.isSafeInteger(limit)||limit<1||limit>500)throw new Error('invalid_limit');
   return db.prepare('SELECT id,data FROM health_events WHERE project_key=? AND acknowledged_at IS NULL ORDER BY id LIMIT ?').all(projectKey,limit).map(r=>({id:r.id,...JSON.parse(r.data)}));
  },
  acknowledge(projectKey,id){
   const r=db.prepare('UPDATE health_events SET acknowledged_at=? WHERE project_key=? AND id=? AND acknowledged_at IS NULL').run(Date.now(),projectKey,id);
   return {acknowledged:r.changes===1};
  },
  close(){db.close();}
 };
}
