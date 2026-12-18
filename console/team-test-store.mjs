import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
export function openTeamTestStore(file){
 const db=new DatabaseSync(file);
 db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; CREATE TABLE IF NOT EXISTS team_test_receipts(project_key TEXT NOT NULL,job_id TEXT NOT NULL,digest TEXT NOT NULL,data TEXT NOT NULL,PRIMARY KEY(project_key,job_id))');
 function validate(receipt){
  const {digest,...body}=receipt;
  if(typeof body.projectKey!=='string'||typeof body.jobId!=='string'||!['passed','failed'].includes(body.decision)||createHash('sha256').update(JSON.stringify(body)).digest('hex')!==digest)throw Error('invalid_test_receipt');
  return JSON.stringify(receipt);
 }
 return {
  // Internal only: caller must independently verify execution before saving.
  save(receipt){
   const data=validate(receipt);
   db.prepare('INSERT OR IGNORE INTO team_test_receipts VALUES(?,?,?,?)').run(receipt.projectKey,receipt.jobId,receipt.digest,data);
   const row=db.prepare('SELECT data,digest FROM team_test_receipts WHERE project_key=? AND job_id=?').get(receipt.projectKey,receipt.jobId);
   if(row.digest!==receipt.digest)throw Error('test_receipt_conflict');
   return JSON.parse(row.data);
  },
  get(projectKey,jobId){const row=db.prepare('SELECT data FROM team_test_receipts WHERE project_key=? AND job_id=?').get(projectKey,jobId);if(!row)return null;const receipt=JSON.parse(row.data);validate(receipt);return receipt;},
  close(){db.close();}
 };
}
