import {DatabaseSync} from 'node:sqlite';
import {randomUUID} from 'node:crypto';
// Internal store: authenticated adapters must verify reviewer identity,
// test receipts and commit provenance before recording evidence.
export function openTeamReview(file){
 const db=new DatabaseSync(file);
 db.exec("PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS team_reviews(id TEXT PRIMARY KEY,project_key TEXT NOT NULL,task_id TEXT NOT NULL,author_id TEXT NOT NULL,commit_sha TEXT NOT NULL,base_sha TEXT NOT NULL,reviewer_id TEXT,review_state TEXT NOT NULL DEFAULT 'pending',test_state TEXT NOT NULL DEFAULT 'pending',test_receipt TEXT,review_receipt TEXT,UNIQUE(project_key,task_id,commit_sha,base_sha));");
 const valid=v=>typeof v==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(v);
 const sha=v=>typeof v==='string'&&/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(v);
 const get=(p,id)=>{const r=db.prepare('SELECT * FROM team_reviews WHERE project_key=? AND id=?').get(p,id);if(!r)throw new Error('review_not_found');return r;};
 const tx=fn=>{db.exec('BEGIN IMMEDIATE');try{const r=fn();db.exec('COMMIT');return r;}catch(e){db.exec('ROLLBACK');throw e;}};
 return {
  create({projectKey,taskId,authorId,commit,baseCommit}){
   if(![projectKey,taskId,authorId].every(valid)||!sha(commit)||!sha(baseCommit)||commit===baseCommit)throw new Error('invalid_review');
   return tx(()=>{
    db.prepare('INSERT INTO team_reviews(id,project_key,task_id,author_id,commit_sha,base_sha) VALUES (?,?,?,?,?,?) ON CONFLICT(project_key,task_id,commit_sha,base_sha) DO NOTHING').run(randomUUID(),projectKey,taskId,authorId,commit,baseCommit);
    const r=db.prepare('SELECT * FROM team_reviews WHERE project_key=? AND task_id=? AND commit_sha=? AND base_sha=?').get(projectKey,taskId,commit,baseCommit);
    if(r.author_id!==authorId)throw new Error('review_author_conflict');return r;
   });
  },
  recordReview(p,id,{reviewerId,commit,baseCommit,decision,receiptId,verified=false}){
   return tx(()=>{
    const r=get(p,id);
    if(verified!==true||!valid(reviewerId)||reviewerId===r.author_id||commit!==r.commit_sha||baseCommit!==r.base_sha||!['approved','rejected'].includes(decision)||!valid(receiptId)||r.review_state!=='pending')throw new Error('review_evidence_invalid');
    db.prepare('UPDATE team_reviews SET reviewer_id=?,review_state=?,review_receipt=? WHERE id=?').run(reviewerId,decision,receiptId,id);return get(p,id);
   });
  },
  recordTests(p,id,{commit,baseCommit,outcome,receiptId,verified=false}){
   return tx(()=>{
    const r=get(p,id);
    if(verified!==true||commit!==r.commit_sha||baseCommit!==r.base_sha||!['passed','failed'].includes(outcome)||!valid(receiptId)||r.test_state!=='pending')throw new Error('test_evidence_invalid');
    db.prepare('UPDATE team_reviews SET test_state=?,test_receipt=? WHERE id=?').run(outcome,receiptId,id);return get(p,id);
   });
  },
  findForCommit(p,{taskId,commit,baseCommit,authorId}){
   if(![p,taskId,authorId].every(valid)||!sha(commit)||!sha(baseCommit))throw Error('invalid_review_lookup');
   return db.prepare('SELECT * FROM team_reviews WHERE project_key=? AND task_id=? AND commit_sha=? AND base_sha=? AND author_id=?')
    .get(p,taskId,commit,baseCommit,authorId)??null;
  },
  gate(p,id,{commit,baseCommit}){
   const r=get(p,id);
   return {eligible:r.commit_sha===commit&&r.base_sha===baseCommit&&r.review_state==='approved'&&r.test_state==='passed',review:r};
  },
  get,
  close(){db.close();}
 };
}
