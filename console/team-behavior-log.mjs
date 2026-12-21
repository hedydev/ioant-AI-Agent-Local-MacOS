import {DatabaseSync} from 'node:sqlite';
import {randomUUID} from 'node:crypto';

const categories=Object.freeze({
 'project.create':'leader','identity.lookup':'directory','team.lookup':'directory','relationships.lookup':'directory',
 'onboarding.read':'onboarding','onboarding.confirm':'onboarding','onboarding.start':'onboarding',
 'onboarding.reconcile':'onboarding','session.create':'onboarding','session.bind':'onboarding',
 'session.replace':'onboarding','employee.retire':'onboarding',
 'leader.request.read':'leader','leader.request.submit':'leader','leader.proposal':'leader',
 'plan.read':'leader','plan.propose':'leader','plan.feedback':'communication','plan.finalize':'leader','plan.room.read':'communication','plan.room.post':'communication','plan.lead.request':'leader','plan.lead.reconcile':'leader','plan.lock.request':'leader','plan.lock.reconcile':'leader','plan.tasks.stage':'leader','plan.tasks.release':'leader','task.checkpoint':'leader','task.round.read':'leader','task.round.queue':'communication','task.lead_wake':'communication','task.lead_wake.result':'leader','plan.invite':'communication','plan.reconcile':'communication',
 'leader.review':'leader','leader.clarify':'leader','leader.staffing':'leader','leader.report':'leader','staffing.request':'leader','staffing.decision':'leader',
 'message.send':'communication','message.reply':'communication','message.inbox':'communication','message.ack':'communication',
 'workchat.submit':'communication','workchat.reply':'communication','tool.invoke':'tools','execution.watch_issue':'tools'
});
const sources=new Set(['mcp','local','console','provider','system']);
const kinds=new Set(['employee','operator','system']),states=new Set(['completed','pending','blocked','failed','uncertain']);
const valid=s=>typeof s==='string'&&/^[a-zA-Z0-9_.:-]{1,128}$/.test(s);
export function openTeamBehaviorLog(file,{clock=Date.now}={}){
 const db=new DatabaseSync(file);
 db.exec("PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS team_behavior(seq INTEGER PRIMARY KEY AUTOINCREMENT,project TEXT NOT NULL,event_key TEXT NOT NULL,occurred_at INTEGER NOT NULL,actor_kind TEXT NOT NULL,actor_id TEXT NOT NULL,action TEXT NOT NULL,category TEXT NOT NULL,outcome TEXT NOT NULL,target_id TEXT,origin TEXT NOT NULL,tool_name TEXT,duration_ms INTEGER,exit_code INTEGER,item_count INTEGER,UNIQUE(project,event_key)); CREATE INDEX IF NOT EXISTS team_behavior_project ON team_behavior(project,seq DESC)");
 return {
  record(project,{eventKey=randomUUID(),actorKind,actorId,action,outcome,targetId=null,source='system',toolName=null,durationMs=null,exitCode=null,itemCount=null}){
   if(!valid(project)||!valid(eventKey)||!valid(actorId)||!kinds.has(actorKind)||!Object.hasOwn(categories,action)||
    !states.has(outcome)||!sources.has(source)||exitCode!==null&&(source!=='local'||!Number.isSafeInteger(exitCode)||exitCode<0||exitCode>255)||
    itemCount!==null&&(!['directory','communication'].includes(categories[action])||!Number.isSafeInteger(itemCount)||itemCount<0||itemCount>10000)||toolName!==null&&!valid(toolName)||
    durationMs!==null&&(!Number.isSafeInteger(durationMs)||durationMs<0||durationMs>86400000)||targetId!==null&&!valid(targetId))throw Error('invalid_behavior_event');
   const now=clock();
   if(!Number.isSafeInteger(now)||now<0)throw Error('invalid_behavior_time');
   const a=db.prepare('INSERT OR IGNORE INTO team_behavior(project,event_key,occurred_at,actor_kind,actor_id,action,category,outcome,target_id,origin,tool_name,duration_ms,exit_code,item_count) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
    .run(project,eventKey,now,actorKind,actorId,action,categories[action],outcome,targetId,source,toolName,durationMs,exitCode,itemCount);
   return a.changes===1;
  },
  list(project,{limit=50,before,category}={}){
   if(!valid(project)||!Number.isSafeInteger(limit)||limit<1||limit>100||
    before!==undefined&&(!Number.isSafeInteger(before)||before<1)||
    category!==undefined&&!Object.values(categories).includes(category))throw Error('invalid_behavior_filter');
   const filters=['project=?'],values=[project];
   if(before!==undefined){filters.push('seq<?');values.push(before);}
   if(category!==undefined){filters.push('category=?');values.push(category);}
   const rows=db.prepare('SELECT seq,occurred_at AS at,actor_kind AS actorKind,actor_id AS actorId,action,category,outcome,target_id AS targetId,origin AS source,tool_name AS toolName,duration_ms AS durationMs,exit_code AS exitCode,item_count AS itemCount FROM team_behavior WHERE '+filters.join(' AND ')+' ORDER BY seq DESC LIMIT ?').all(...values,limit+1);
   const more=rows.length>limit;if(more)rows.pop();
   return {rows,next:more?rows.at(-1).seq:null};
  },
  close(){db.close();}
 };
}
