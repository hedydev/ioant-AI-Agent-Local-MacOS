import {DatabaseSync} from 'node:sqlite';
import {createHash,randomUUID,timingSafeEqual} from 'node:crypto';

const KEY=/^[A-Za-z0-9_.:-]{1,128}$/;
const PROJECT=/^[A-Za-z0-9_-]{1,128}$/;
const DIGEST=/^[a-f0-9]{64}$/;
const UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const ACTIONS=new Set(['git.inspect','provider.health','receipt.query','reason.text','reason.visual','review.delivery']);
const clean=(v,max)=>typeof v==='string'&&v.trim()&&v.length<=max&&!/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(v);
const fields=(v,allowed)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===allowed.length&&allowed.every(k=>Object.hasOwn(v,k));
const digest=v=>createHash('sha256').update(v).digest('hex');
const sameSecret=(a,b)=>typeof a==='string'&&typeof b==='string'&&a.length===b.length&&timingSafeEqual(Buffer.from(a),Buffer.from(b));

// A single private queue; authority is derived by the caller's independently
// authenticated transport. No request field may designate an actor or grant.
// Employee requests are proposals, never executable instructions.
export function openTeamSecretaryQueue(file,{resolveActor,authorize,verifyTaskRef,verifyEvidence,now=Date.now,settingsRequired=false,allowAutomaticMcpText=async()=>false,allowNew=()=>true}={}){
 if([resolveActor,authorize,verifyTaskRef,verifyEvidence,now,allowAutomaticMcpText].some(f=>typeof f!=='function'))throw Error('secretary_dependencies_required');
 const db=new DatabaseSync(file);
 db.exec(`PRAGMA journal_mode=WAL;PRAGMA synchronous=FULL;PRAGMA busy_timeout=5000;
 CREATE TABLE IF NOT EXISTS secretary_jobs(
 project TEXT NOT NULL,id TEXT NOT NULL,request_key TEXT NOT NULL,actor_kind TEXT NOT NULL,actor_id TEXT NOT NULL,generation INTEGER NOT NULL,
 action TEXT NOT NULL,task_ref TEXT NOT NULL,summary TEXT NOT NULL,input_digest TEXT NOT NULL,request_digest TEXT NOT NULL,
 revision INTEGER NOT NULL,state TEXT NOT NULL,worker_id TEXT,claim_digest TEXT,report TEXT,evidence_digest TEXT,created_at INTEGER NOT NULL,updated_at INTEGER NOT NULL,
 PRIMARY KEY(project,id),UNIQUE(project,actor_kind,actor_id,generation,request_key));
 CREATE INDEX IF NOT EXISTS secretary_ready ON secretary_jobs(project,state,created_at);
 CREATE TABLE IF NOT EXISTS secretary_events(project TEXT NOT NULL,id TEXT NOT NULL,revision INTEGER NOT NULL,kind TEXT NOT NULL,at INTEGER NOT NULL,actor_kind TEXT NOT NULL,actor_id TEXT NOT NULL,PRIMARY KEY(project,id,revision));`);
 if(!db.prepare('PRAGMA table_info(secretary_jobs)').all().some(c=>c.name==='input_text'))db.exec('ALTER TABLE secretary_jobs ADD COLUMN input_text TEXT');
 if(!db.prepare('PRAGMA table_info(secretary_jobs)').all().some(c=>c.name==='channel'))db.exec("ALTER TABLE secretary_jobs ADD COLUMN channel TEXT NOT NULL DEFAULT 'team'");
 db.exec('CREATE TABLE IF NOT EXISTS secretary_settings(project TEXT PRIMARY KEY,team_enabled INTEGER NOT NULL,mcp_enabled INTEGER NOT NULL,revision INTEGER NOT NULL,updated_at INTEGER NOT NULL); CREATE TABLE IF NOT EXISTS secretary_heartbeat(project TEXT PRIMARY KEY,worker_id TEXT NOT NULL,observed_at INTEGER NOT NULL)');
 const settings=p=>{const r=db.prepare('SELECT * FROM secretary_settings WHERE project=?').get(p);return {project:p,teamEnabled:r?.team_enabled===1,mcpEnabled:r?.mcp_enabled===1,revision:r?.revision??0,updatedAt:r?.updated_at??null};};
 const enabled=(p,c)=>!settingsRequired||(c==='team'?settings(p).teamEnabled:settings(p).mcpEnabled);
 const heartbeat=(p,id)=>db.prepare('INSERT INTO secretary_heartbeat VALUES (?,?,?) ON CONFLICT(project) DO UPDATE SET worker_id=excluded.worker_id,observed_at=excluded.observed_at').run(p,id,now());
 const get=(p,id)=>db.prepare('SELECT * FROM secretary_jobs WHERE project=? AND id=?').get(p,id)??null;
 const view=row=>row?Object.fromEntries(Object.entries(row).filter(([k])=>!['claim_digest'].includes(k))):null;
 const event=(row,kind,actor)=>db.prepare('INSERT INTO secretary_events VALUES (?,?,?,?,?,?,?)').run(row.project,row.id,row.revision,kind,now(),actor.kind,actor.id);
 const tx=fn=>{db.exec('BEGIN IMMEDIATE');try{const value=fn();db.exec('COMMIT');return value;}catch(e){db.exec('ROLLBACK');throw e;}};
 async function actorFor(principal,project,operation,kinds){
  if(typeof project!=='string'||!PROJECT.test(project))throw Error('secretary_project_invalid');
  const a=await resolveActor(principal,{project,operation});
  if(!a||a.verified!==true||a.project!==project||!kinds.includes(a.kind)||typeof a.id!=='string'||!KEY.test(a.id)||!Number.isSafeInteger(a.generation)||a.generation<(a.kind==='employee'?1:0)||await authorize(a,{project,operation})!==true)
   throw Error('secretary_actor_denied');
  return {project:a.project,kind:a.kind,id:a.id,generation:a.generation};
 }
 function checked(p,id,rev,states){
  if(typeof id!=='string'||!UUID.test(id)||!Number.isSafeInteger(rev)||rev<1)throw Error('secretary_request_invalid');
  const row=get(p,id);if(!row||row.revision!==rev||!states.includes(row.state))throw Error('secretary_state_conflict');return row;
 }
 return {
  async settings(principal,project){
   await actorFor(principal,project,'settings',['owner']);
   const flags=settings(project),last=db.prepare('SELECT observed_at FROM secretary_heartbeat WHERE project=?').get(project)?.observed_at??null;
   const counts=Object.fromEntries(db.prepare('SELECT state,count(*) AS n FROM secretary_jobs WHERE project=? GROUP BY state').all(project).map(r=>[r.state,r.n]));
   return {...flags,lastPollAt:last,workerState:last===null?'not_observed':now()-last<=300000?'recent':'stale',counts};
  },
  async updateSettings(principal,project,{expectedRevision,teamEnabled,mcpEnabled}={}){
   await actorFor(principal,project,'updateSettings',['owner']);
   if(!Number.isSafeInteger(expectedRevision)||expectedRevision<0||typeof teamEnabled!=='boolean'||typeof mcpEnabled!=='boolean')throw Error('secretary_settings_invalid');
   return tx(()=>{const old=settings(project);if(old.revision!==expectedRevision)throw Error('secretary_settings_conflict');
    db.prepare('INSERT INTO secretary_settings VALUES (?,?,?,?,?) ON CONFLICT(project) DO UPDATE SET team_enabled=excluded.team_enabled,mcp_enabled=excluded.mcp_enabled,revision=excluded.revision,updated_at=excluded.updated_at').run(project,Number(teamEnabled),Number(mcpEnabled),old.revision+1,now());return settings(project);});
  },
  async submit(principal,project,request,{channel='team'}={}){
   const actor=await actorFor(principal,project,'submit',['owner','employee','mcp_client']);
   if(!['team','mcp'].includes(channel)||actor.kind==='mcp_client'&&channel!=='mcp')throw Error('secretary_channel_invalid');
   if(!(fields(request,['requestKey','action','taskRef','summary','inputDigest'])||fields(request,['requestKey','action','taskRef','summary','inputDigest','inputText']))||typeof request.requestKey!=='string'||!KEY.test(request.requestKey)||!ACTIONS.has(request.action)||typeof request.taskRef!=='string'||!KEY.test(request.taskRef)||!clean(request.summary,1500)||typeof request.inputDigest!=='string'||!DIGEST.test(request.inputDigest))throw Error('secretary_request_invalid');
   const normalized={requestKey:request.requestKey,action:request.action,taskRef:request.taskRef,summary:request.summary.trim(),inputDigest:request.inputDigest};
   if(Object.hasOwn(request,'inputText')){
    if(request.action!=='reason.text'||!clean(request.inputText,8000)||digest(request.inputText)!==request.inputDigest)throw Error('secretary_input_digest_conflict');
    normalized.inputText=request.inputText;
   }
   if(actor.kind==='mcp_client'&&(normalized.action!=='reason.text'||normalized.taskRef!=='project:'+project||typeof normalized.inputText!=='string'))throw Error('secretary_task_scope_denied');
   const requestDigest=digest(JSON.stringify(channel==='team'?normalized:{...normalized,channel}));
   if(await verifyTaskRef(actor,normalized)!==true)throw Error('secretary_task_scope_denied');
   // Only a separately provisioned local owner grant may bypass review for
   // text analysis; the MCP arguments can never assert this permission.
   const autoText=actor.kind==='mcp_client'&&await allowAutomaticMcpText(actor,normalized)===true;
   return tx(()=>{
    if(!enabled(project,channel))throw Error('secretary_channel_disabled');
    const old=db.prepare('SELECT * FROM secretary_jobs WHERE project=? AND actor_kind=? AND actor_id=? AND generation=? AND request_key=?').get(project,actor.kind,actor.id,actor.generation,normalized.requestKey);
    if(old){if(old.request_digest!==requestDigest)throw Error('secretary_request_id_conflict');return {created:false,row:view(old)};}
    if(actor.kind==='mcp_client'&&db.prepare("SELECT count(*) AS n FROM secretary_jobs WHERE project=? AND actor_kind='mcp_client' AND actor_id=? AND generation=? AND state IN ('awaiting_review','queued','running','uncertain')").get(project,actor.id,actor.generation).n>=20)throw Error('secretary_connection_queue_full');
    if(!allowNew(project))throw Error("project_work_not_open");
    const id=randomUUID(),t=now(),state=actor.kind==='owner'||autoText?'queued':'awaiting_review';
    db.prepare('INSERT INTO secretary_jobs (project,id,request_key,actor_kind,actor_id,generation,action,task_ref,summary,input_digest,request_digest,revision,state,worker_id,claim_digest,report,evidence_digest,created_at,updated_at,input_text,channel) VALUES (?,?,?,?,?,?,?,?,?,?,?,1,?,NULL,NULL,NULL,NULL,?,?,?,?)').run(project,id,normalized.requestKey,actor.kind,actor.id,actor.generation,normalized.action,normalized.taskRef,normalized.summary,normalized.inputDigest,requestDigest,state,t,t,normalized.inputText??null,channel);
    const row=get(project,id);event(row,autoText?'auto_queued_text':'submitted',actor);return {created:true,row:view(row)};
   });
  },
  activeCount(project){return db.prepare("SELECT count(*) AS n FROM secretary_jobs WHERE project=? AND state IN ('queued','running','uncertain','reported')").get(project).n;},
  async list(principal,project,{limit=100}={}){
   const actor=await actorFor(principal,project,'list',['owner','secretary']);
   if(!Number.isSafeInteger(limit)||limit<1||limit>100)throw Error('secretary_limit_invalid');
   // Secretary only sees explicitly queued/claimed work, not unresolved proposals.
   if(actor.kind==='secretary'){
    heartbeat(project,actor.id);
    const flags=settings(project);
    return db.prepare("SELECT * FROM secretary_jobs WHERE project=? AND ((state='queued' AND ((channel='team' AND ?=1) OR (channel='mcp' AND ?=1))) OR (worker_id=? AND state IN ('running','reported','uncertain'))) ORDER BY CASE state WHEN 'queued' THEN 0 WHEN 'running' THEN 1 WHEN 'reported' THEN 2 ELSE 3 END,created_at,id LIMIT ?").all(project,Number(!settingsRequired||flags.teamEnabled),Number(!settingsRequired||flags.mcpEnabled),actor.id,limit).map(view);
   }
   return db.prepare('SELECT * FROM secretary_jobs WHERE project=? ORDER BY created_at DESC,id DESC LIMIT ?').all(project,limit).map(view);
  },
  async status(principal,project,id){
   const actor=await actorFor(principal,project,'status',['owner','employee','secretary','mcp_client']);
   if(typeof id!=='string'||!UUID.test(id))throw Error('secretary_request_invalid');
   const row=get(project,id);
   if(!row||actor.kind==='secretary'&&row.state==='queued'&&!enabled(project,row.channel)||['employee','mcp_client'].includes(actor.kind)&&(row.actor_kind!==actor.kind||row.actor_id!==actor.id||row.generation!==actor.generation)||actor.kind==='secretary'&&row.state!=='queued'&&row.worker_id!==actor.id)return null;
   return view(row);
  },
  async review(principal,project,id,{expectedRevision,requestDigest,approve}={}){
   const actor=await actorFor(principal,project,'review',['owner']);
   if(typeof approve!=='boolean'||typeof requestDigest!=='string'||!DIGEST.test(requestDigest))throw Error('secretary_review_invalid');
   return tx(()=>{const old=checked(project,id,expectedRevision,['awaiting_review']);if(old.request_digest!==requestDigest)throw Error('secretary_review_digest_conflict');
    if(approve&&!allowNew(project))throw Error("project_work_not_open");
    db.prepare('UPDATE secretary_jobs SET state=?,revision=revision+1,updated_at=? WHERE project=? AND id=? AND revision=?').run(approve?'queued':'declined',now(),project,id,expectedRevision);
    const row=get(project,id);event(row,approve?'owner_approved':'owner_declined',actor);return view(row);});
  },
  async claim(principal,project,id,{expectedRevision}={}){
   const actor=await actorFor(principal,project,'claim',['secretary']);
   // Claim is a single, durable fence; there is no automatic lease expiry/replay.
   return tx(()=>{const old=checked(project,id,expectedRevision,['queued']),claim=randomUUID();if(!enabled(project,old.channel))throw Error('secretary_channel_disabled');
    if(db.prepare("SELECT count(*) AS n FROM secretary_jobs WHERE project=? AND worker_id=? AND state='running'").get(project,actor.id).n>0)throw Error('secretary_worker_busy');
    db.prepare("UPDATE secretary_jobs SET state='running',worker_id=?,claim_digest=?,revision=revision+1,updated_at=? WHERE project=? AND id=? AND revision=?").run(actor.id,digest(claim),now(),project,id,old.revision);
    const row=get(project,id);event(row,'claimed',actor);return {row:view(row),claim};});
  },
  async report(principal,project,id,{expectedRevision,claim,summary,evidenceDigest,uncertain=false}={}){
   const actor=await actorFor(principal,project,'report',['secretary']);
   if(typeof claim!=='string'||!UUID.test(claim)||!clean(summary,4000)||typeof evidenceDigest!=='string'||!DIGEST.test(evidenceDigest)||typeof uncertain!=='boolean')throw Error('secretary_report_invalid');
   return tx(()=>{const old=checked(project,id,expectedRevision,['running']);if(old.worker_id!==actor.id||!sameSecret(old.claim_digest,digest(claim)))throw Error('secretary_claim_denied');
    db.prepare('UPDATE secretary_jobs SET state=?,report=?,evidence_digest=?,revision=revision+1,updated_at=?,claim_digest=NULL WHERE project=? AND id=? AND revision=?').run(uncertain?'uncertain':'reported',summary.trim(),evidenceDigest,now(),project,id,expectedRevision);
    const row=get(project,id);event(row,uncertain?'uncertain':'reported',actor);return view(row);});
  },
  async accept(principal,project,id,{expectedRevision,evidenceDigest}={}){
   const actor=await actorFor(principal,project,'accept',['owner']);
   const old=checked(project,id,expectedRevision,['reported']);
   if(typeof evidenceDigest!=='string'||old.evidence_digest!==evidenceDigest||await verifyEvidence(actor,view(old))!==true)throw Error('secretary_evidence_unverified');
   return tx(()=>{const row=checked(project,id,expectedRevision,['reported']);if(row.evidence_digest!==evidenceDigest)throw Error('secretary_evidence_unverified');
    db.prepare("UPDATE secretary_jobs SET state='accepted',revision=revision+1,updated_at=? WHERE project=? AND id=? AND revision=?").run(now(),project,id,expectedRevision);
    const accepted=get(project,id);event(accepted,'accepted',actor);return view(accepted);});
  },
  close(){db.close();}
 };
}
