import {DatabaseSync} from 'node:sqlite';
// Logical environments provide task ownership only, not shell or filesystem access.
export function openTeamLogicalEnvironment(file){
 const db=new DatabaseSync(file);
 db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS logical_environments(project_key TEXT NOT NULL,dispatch_id TEXT NOT NULL,task_id TEXT NOT NULL,member_id TEXT NOT NULL,generation INTEGER NOT NULL,state TEXT NOT NULL,PRIMARY KEY(project_key,dispatch_id))');
 const get=s=>db.prepare('SELECT * FROM logical_environments WHERE project_key=? AND dispatch_id=?').get(s.projectKey,s.dispatchId);
 const matches=(s,r)=>!!r&&r.task_id===s.taskId&&r.member_id===s.memberId&&r.generation===s.generation;
 const valid=s=>s&&[s.projectKey,s.dispatchId,s.taskId,s.memberId].every(v=>typeof v==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(v))&&Number.isSafeInteger(s.generation)&&s.generation>=1;
 return {
  hasLiveEmployeeEnvironment:(projectKey,memberId,generation)=>!!db.prepare("SELECT 1 FROM logical_environments WHERE project_key=? AND member_id=? AND generation=? AND state<>'frozen' LIMIT 1").get(projectKey,memberId,generation),
  acquire(s){
   if(!valid(s))throw Error('invalid_environment_scope');
   db.prepare("INSERT OR IGNORE INTO logical_environments VALUES(?,?,?,?,?,'active')").run(s.projectKey,s.dispatchId,s.taskId,s.memberId,s.generation);
   const r=get(s);
   if(!matches(s,r)||r.state!=='active')throw Error('logical_environment_conflict');
   return {projectKey:s.projectKey,dispatchId:s.dispatchId,taskId:s.taskId,memberId:s.memberId,generation:s.generation,verified:true};
  },
  verify(s,p){return valid(s)&&p?.verified===true&&p.projectKey===s.projectKey&&p.dispatchId===s.dispatchId&&p.taskId===s.taskId&&p.memberId===s.memberId&&p.generation===s.generation&&matches(s,get(s))&&get(s).state==='active';},
  freeze(s){
   if(!valid(s))return false;
   db.prepare("UPDATE logical_environments SET state='frozen' WHERE project_key=? AND dispatch_id=? AND task_id=? AND member_id=? AND generation=? AND state='active'").run(s.projectKey,s.dispatchId,s.taskId,s.memberId,s.generation);
   const r=get(s);return matches(s,r)&&r.state==='frozen';
  },
  close(){db.close();}
 };
}
