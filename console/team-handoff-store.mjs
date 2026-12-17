import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
export function openTeamHandoffStore(file){
 const db=new DatabaseSync(file);
 db.exec("PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS team_handoffs(project_key TEXT NOT NULL,member_id TEXT NOT NULL,generation INTEGER NOT NULL,digest TEXT NOT NULL,data TEXT NOT NULL,ack_generation INTEGER,ack_at INTEGER,PRIMARY KEY(project_key,member_id,generation));");
 const hash=s=>createHash('sha256').update(s).digest('hex');
 const get=(project,id,generation)=>db.prepare('SELECT * FROM team_handoffs WHERE project_key=? AND member_id=? AND generation=?').get(project,id,generation);
 return {
  save(member,pkg){
   const d=pkg?.data;
   if(member?.state!=='replacement_pending'||!d||d.projectKey!==member.project_key||d.memberId!==member.id||d.generation!==member.generation||d.role!==member.role||(d.task?.id??null)!==(member.task_id??null))throw new Error('handoff_identity_mismatch');
   const raw=JSON.stringify(d);
   if(Buffer.byteLength(raw)>262144||hash(raw)!==pkg.digest)throw new Error('invalid_handoff_digest');
   db.prepare('INSERT INTO team_handoffs(project_key,member_id,generation,digest,data) VALUES (?,?,?,?,?) ON CONFLICT DO NOTHING').run(d.projectKey,d.memberId,d.generation,pkg.digest,raw);
   const row=get(d.projectKey,d.memberId,d.generation);
   if(row.digest!==pkg.digest)throw new Error('handoff_conflict');
   return {digest:row.digest,generation:row.generation};
  },
  read(project,id,generation){
   const row=get(project,id,generation);
   if(!row)return null;
   if(hash(row.data)!==row.digest)throw new Error('handoff_integrity_failed');
   return {data:JSON.parse(row.data),digest:row.digest,ackGeneration:row.ack_generation};
  },
  acknowledge(member,{sessionKey,generation,digest}){
   // member must be freshly read from the trusted registry by the coordinator.
   if(member?.state!=='handoff_pending'||!member.session_key||member.session_key!==sessionKey||member.generation!==generation)throw new Error('stale_session');
   const row=get(member.project_key,member.id,generation-1);
   if(!row||row.digest!==digest||hash(row.data)!==digest)throw new Error('handoff_digest_mismatch');
   db.prepare('UPDATE team_handoffs SET ack_generation=?,ack_at=? WHERE project_key=? AND member_id=? AND generation=? AND ack_generation IS NULL').run(generation,Date.now(),member.project_key,member.id,generation-1);
   if(get(member.project_key,member.id,generation-1).ack_generation!==generation)throw new Error('handoff_ack_conflict');
   return {acknowledged:true,digest,generation};
  },
  close(){db.close();}
 };
}
