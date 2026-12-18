import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
export function openTeamQAEvidenceStore(file){
 const db=new DatabaseSync(file);
 db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; CREATE TABLE IF NOT EXISTS qa_execution_evidence(project_key TEXT NOT NULL,job_id TEXT NOT NULL,digest TEXT NOT NULL,data TEXT NOT NULL,PRIMARY KEY(project_key,job_id))');
 const hash=s=>createHash('sha256').update(s).digest('hex');
 return {
  record({lease,plan,evidence}){
   if(evidence?.verified!==true||evidence.job?.projectKey!==lease.projectKey||!evidence.job.id.startsWith(lease.dispatchId+'_')||evidence.command!==plan.command||evidence.startedCommit!==plan.commit||evidence.finishedCommit!==plan.commit)throw Error('invalid_qa_evidence');
   const data=JSON.stringify({taskId:lease.taskId,memberId:lease.memberId,generation:lease.generation,dispatchId:lease.dispatchId,evidence});
   if(Buffer.byteLength(data)>1048576)throw Error('qa_evidence_too_large');
   const digest=hash(data);
   db.prepare('INSERT OR IGNORE INTO qa_execution_evidence VALUES(?,?,?,?)').run(lease.projectKey,evidence.job.id,digest,data);
   const row=db.prepare('SELECT digest FROM qa_execution_evidence WHERE project_key=? AND job_id=?').get(lease.projectKey,evidence.job.id);
   if(row.digest!==digest)throw Error('qa_evidence_conflict');
   return digest;
  },
  verify({lease,jobId,plan}){
   const row=db.prepare('SELECT * FROM qa_execution_evidence WHERE project_key=? AND job_id=?').get(lease.projectKey,lease.dispatchId+'_'+jobId);
   if(!row||hash(row.data)!==row.digest)return null;
   const r=JSON.parse(row.data);
   if(r.taskId!==lease.taskId||r.memberId!==lease.memberId||r.generation!==lease.generation||r.dispatchId!==lease.dispatchId||r.evidence.command!==plan.command||r.evidence.finishedCommit!==plan.commit)return null;
   return r.evidence;
  },
  close(){db.close();}
 };
}
