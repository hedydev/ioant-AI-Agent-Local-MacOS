import {DatabaseSync} from 'node:sqlite';
export function openTeamQAPlans(file){
 const db=new DatabaseSync(file);
 db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; CREATE TABLE IF NOT EXISTS qa_plans(project_key TEXT NOT NULL,task_id TEXT NOT NULL,id TEXT NOT NULL,data TEXT NOT NULL,PRIMARY KEY(project_key,task_id,id))');
 const key=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(x);
 return {
  // Internal operator boundary: never accept registration from a worker tool.
  register({projectKey,taskId,id,commit,command,timeoutSeconds=300}={}){
   if(![projectKey,taskId,id].every(key)||!/^[a-f0-9]{40,64}$/.test(commit??'')||typeof command!=='string'||!command.trim()||command.length>65536||command.includes('\0')||!Number.isInteger(timeoutSeconds)||timeoutSeconds<1||timeoutSeconds>3600)throw Error('invalid_qa_plan');
   const data=JSON.stringify({projectKey,taskId,id,commit,command,timeoutSeconds});
   db.prepare('INSERT OR IGNORE INTO qa_plans VALUES(?,?,?,?)').run(projectKey,taskId,id,data);
   const row=db.prepare('SELECT data FROM qa_plans WHERE project_key=? AND task_id=? AND id=?').get(projectKey,taskId,id);
   if(row.data!==data)throw Error('qa_plan_conflict');
   return JSON.parse(row.data);
  },
  resolve(lease,id){const row=db.prepare('SELECT data FROM qa_plans WHERE project_key=? AND task_id=? AND id=?').get(lease.projectKey,lease.taskId,id);return row?JSON.parse(row.data):null;},
  close(){db.close();}
 };
}
