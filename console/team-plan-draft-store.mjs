import {DatabaseSync} from 'node:sqlite';

export function openPlanDraftOperations(file){
 const db=new DatabaseSync(file);
 db.exec(`PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000;
 CREATE TABLE IF NOT EXISTS team_plan_draft_ops(
  project TEXT NOT NULL, operation TEXT NOT NULL, snapshot TEXT NOT NULL, outcome TEXT,
  PRIMARY KEY(project,operation));`);
 const get=(project,id)=>{
  const row=db.prepare('SELECT snapshot,outcome FROM team_plan_draft_ops WHERE project=? AND operation=?').get(project,id);
  return row?{snapshot:JSON.parse(row.snapshot),outcome:row.outcome?JSON.parse(row.outcome):null}:null;
 };
 return {get,save(project,id,snapshot){
  db.prepare('INSERT OR IGNORE INTO team_plan_draft_ops(project,operation,snapshot) VALUES (?,?,?)').run(project,id,JSON.stringify(snapshot));
  return get(project,id);
 },finish(project,id,outcome){
  db.prepare('UPDATE team_plan_draft_ops SET outcome=? WHERE project=? AND operation=? AND outcome IS NULL').run(JSON.stringify(outcome),project,id);
  return get(project,id)?.outcome;
 },close(){db.close();}};
}
