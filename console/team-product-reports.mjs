import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import {productProgress} from './team-product-progress.mjs';
export function openProductReports(file){
 const db=new DatabaseSync(file);
 db.exec("PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS product_reports(project TEXT NOT NULL,request_id TEXT NOT NULL,approved_revision INTEGER NOT NULL,revision INTEGER NOT NULL,state TEXT NOT NULL,summary TEXT NOT NULL,evidence TEXT NOT NULL,digest TEXT NOT NULL,updated_at INTEGER NOT NULL,PRIMARY KEY(project,request_id,approved_revision))");
 const get=(p,id,v)=>db.prepare('SELECT * FROM product_reports WHERE project=? AND request_id=? AND approved_revision=?').get(p,id,v)??null;
 const evidence=(request,tasks)=>{
  const progress=productProgress(request,tasks);
  if(progress.state!=='tasks_completed'||progress.tasks.some(t=>!t.evidenceId))throw Error('product_tasks_not_verified_complete');
  return JSON.stringify(progress.tasks.sort((a,b)=>a.id.localeCompare(b.id)));
 };
 return {get,list:p=>db.prepare('SELECT * FROM product_reports WHERE project=? ORDER BY updated_at DESC LIMIT 100').all(p),
 submit(p,request,tasks,{summary,expectedRevision=0}={}){
  if(request.project!==p||typeof summary!=='string'||!summary.trim()||Buffer.byteLength(summary)>16000||!Number.isSafeInteger(expectedRevision))throw Error('invalid_product_report');
  const raw=evidence(request,tasks),digest=createHash('sha256').update(raw).digest('hex');
  db.exec('BEGIN IMMEDIATE');
  try{
   const old=get(p,request.id,request.revision);
   if((old?.revision??0)!==expectedRevision||old&&old.state!=='revision_requested')throw Error('product_report_conflict');
   db.prepare("INSERT INTO product_reports VALUES(?,?,?,?,'submitted',?,?,?,?) ON CONFLICT(project,request_id,approved_revision) DO UPDATE SET revision=excluded.revision,state=excluded.state,summary=excluded.summary,evidence=excluded.evidence,digest=excluded.digest,updated_at=excluded.updated_at").run(p,request.id,request.revision,expectedRevision+1,summary,raw,digest,Date.now());
   const result=get(p,request.id,request.revision);db.exec('COMMIT');return result;
  }catch(e){db.exec('ROLLBACK');throw e;}
 },
 decide(p,request,tasks,{expectedRevision,approve}={}){
  if(request.project!==p||typeof approve!=='boolean'||!Number.isSafeInteger(expectedRevision))throw Error('invalid_report_decision');
  const raw=evidence(request,tasks),digest=createHash('sha256').update(raw).digest('hex');
  if(db.prepare("UPDATE product_reports SET revision=revision+1,state=?,updated_at=? WHERE project=? AND request_id=? AND approved_revision=? AND revision=? AND state='submitted' AND digest=?").run(approve?'accepted':'revision_requested',Date.now(),p,request.id,request.revision,expectedRevision,digest).changes!==1)throw Error('product_report_conflict');
  return get(p,request.id,request.revision);
 },close(){db.close();}};
}
