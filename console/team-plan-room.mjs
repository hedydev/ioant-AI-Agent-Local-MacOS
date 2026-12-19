import {planKey} from './team-plan-tree.mjs';

export function createTeamPlanRoom(db){
 db.exec(`CREATE TABLE IF NOT EXISTS team_plan_room_messages(
  seq INTEGER PRIMARY KEY AUTOINCREMENT,project TEXT NOT NULL,request TEXT NOT NULL,request_revision INTEGER NOT NULL,
  version INTEGER NOT NULL,message_id TEXT NOT NULL,data TEXT NOT NULL,
  UNIQUE(project,request,request_revision,version,message_id));
 CREATE INDEX IF NOT EXISTS team_plan_room_page ON team_plan_room_messages(project,request,request_revision,version,seq)`);
 const keys=(project,plan)=>[project,plan.requestId,plan.requestRevision,plan.version];
 return {
  // Caller must authorize the actor and hold the plan transaction.
  post(project,plan,{messageId,body},sender){
   if(!planKey(messageId)||typeof body!=='string'||!body.trim()||body.length>4000||body.includes('\0'))throw Error('invalid_plan_room_message');
   const scope=keys(project,plan);
   const prior=db.prepare(`SELECT data FROM team_plan_room_messages WHERE project=? AND request=? AND request_revision=?
    AND version=? AND message_id=?`).get(...scope,messageId);
   const text=body.trim();
   if(prior){
    const existing=JSON.parse(prior.data);
    if(existing.body!==text||existing.sender.id!==sender.id||existing.sender.generation!==sender.generation||
       existing.sender.role!==sender.role)throw Error('plan_room_message_conflict');
    return existing;
   }
   const total=db.prepare(`SELECT count(*) AS n FROM team_plan_room_messages
    WHERE project=? AND request=? AND request_revision=? AND version=?`).get(...scope);
   if(total.n>=300)throw Error('plan_room_message_limit');
   const event={messageId,sender,body:text,at:Date.now()};
   db.prepare(`INSERT INTO team_plan_room_messages(project,request,request_revision,version,message_id,data)
    VALUES (?,?,?,?,?,?)`).run(...scope,messageId,JSON.stringify(event));
   return event;
  },
  read(project,plan){
   return db.prepare(`SELECT data FROM team_plan_room_messages WHERE project=? AND request=? AND request_revision=?
    AND version=? ORDER BY seq`).all(...keys(project,plan)).map(row=>JSON.parse(row.data));
  }
 };
}
