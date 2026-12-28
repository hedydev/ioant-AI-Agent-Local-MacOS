import {DatabaseSync} from 'node:sqlite';
const valid=p=>typeof p==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(p);
export function openProjectWorkState(file,{now=Date.now}={}){
 const db=new DatabaseSync(file);db.exec("PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS project_work_state(project TEXT PRIMARY KEY,state TEXT NOT NULL CHECK(state IN ('open','draining','stopped')),revision INTEGER NOT NULL,updated_at INTEGER NOT NULL)");
 const read=p=>{if(!valid(p))throw Error('invalid_project');return db.prepare('SELECT project,state,revision,updated_at FROM project_work_state WHERE project=?').get(p)??{project:p,state:'open',revision:0,updated_at:null};};
 const tx=fn=>{db.exec('BEGIN IMMEDIATE');try{const r=fn();db.exec('COMMIT');return r;}catch(e){db.exec('ROLLBACK');throw e;}};
 const put=(p,state,rev)=>{db.prepare('INSERT INTO project_work_state VALUES (?,?,?,?) ON CONFLICT(project) DO UPDATE SET state=excluded.state,revision=excluded.revision,updated_at=excluded.updated_at').run(p,state,rev,now());return read(p);};
 return {read,allowsNew:p=>read(p).state==='open',
  request(p,{expectedRevision,desired}={}){if(!Number.isSafeInteger(expectedRevision)||expectedRevision<0||!['open','stop'].includes(desired))throw Error('invalid_project_work_state');
   return tx(()=>{const old=read(p);if(old.revision!==expectedRevision)throw Error('project_work_state_conflict');
    const target=desired==='open'?'open':old.state==='open'?'draining':old.state;
    return target===old.state?old:put(p,target,old.revision+1);});},
  // Only internal trusted observation can finalize a drain; not a client input.
  settle(p,expectedRevision,blockers){if(!Array.isArray(blockers))throw Error('project_work_state_evidence_required');
   return tx(()=>{const old=read(p);if(old.state!=='draining'||old.revision!==expectedRevision||blockers.length)return old;return put(p,'stopped',old.revision+1);});},
  draining(){return db.prepare("SELECT project FROM project_work_state WHERE state='draining' ORDER BY project").all().map(r=>r.project);},close(){db.close();}
 };
}
export const newProjectWorkActions=new Set(['start','bootstrapManagedLeader','createMember','recruitTalent','recruitTeam','provisionApprovedStaffing','startLeadSuccession','createEmployeeChat','retryUnsubmittedEmployeeChat','prepareLostEmployeeChatReplacement','retryUnsubmittedEmployeeInitialization','initializeEmployeeChat','stageSignedChatHandoff','sendOwnerWorkChat','sendOwnerWorkChatAttachments','sendOwnerLeadProposal','answerOwnerLeadClarification','sendLeadPlanDraft','sendPlanInvitation','sendLeadPlanFinalization','releaseFinalizedTaskPlan','beginAutonomousDelivery','activateProductRequest','createTask','secretarySubmit','provisionStandaloneChatProject']);
