export const continuationPrefix='task-continue:';
export function createContinuationIndex(db){
 db.exec(`CREATE TABLE IF NOT EXISTS team_task_continuations(
  project TEXT NOT NULL,dispatch TEXT NOT NULL,round INTEGER NOT NULL,message TEXT NOT NULL UNIQUE,
  task TEXT NOT NULL,task_revision INTEGER NOT NULL,lead TEXT NOT NULL,lead_generation INTEGER NOT NULL,
  member TEXT NOT NULL,generation INTEGER NOT NULL,
  PRIMARY KEY(project,dispatch,round));`);
 return {
  latest:(p,id)=>db.prepare('SELECT * FROM team_task_continuations WHERE project=? AND dispatch=? ORDER BY round DESC LIMIT 1').get(p,id)??null,
  byMessage:(p,id)=>db.prepare('SELECT * FROM team_task_continuations WHERE project=? AND message=?').get(p,id)??null,
  byRound:(p,dispatch,round)=>db.prepare('SELECT * FROM team_task_continuations WHERE project=? AND dispatch=? AND round=?').get(p,dispatch,round)??null,
  insert:(p,s,id)=>db.prepare('INSERT INTO team_task_continuations VALUES (?,?,?,?,?,?,?,?,?,?)')
   .run(p,s.dispatchId,s.round,id,s.taskId,s.taskRevision,s.leadId,s.leadGeneration,s.memberId,s.generation)
 };
}
