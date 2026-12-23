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
export function openTeamSecretaryQueue(file,{resolveActor,authorize,verifyTaskRef,verifyEvidence,now=Date.now}={}){
 if([resolveActor,authorize,verifyTaskRef,verifyEvidence,now].some(f=>typeof f!=='function'))throw Error('secretary_dependencies_required');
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
  async submit(principal,project,request){
   const actor=await actorFor(principal,project,'submit',['owner','employee']);
   if(!(fields(request,['requestKey','action','taskRef','summary','inputDigest'])||fields(request,['requestKey','action','taskRef','summary','inputDigest','inputText']))||typeof request.requestKey!=='string'||!KEY.test(request.requestKey)||!ACTIONS.has(request.action)||typeof request.taskRef!=='string'||!KEY.test(request.taskRef)||!clean(request.summary,1500)||typeof request.inputDigest!=='string'||!DIGEST.test(request.inputDigest))throw Error('secretary_request_invalid');
   const normalized={requestKey:request.requestKey,action:request.action,taskRef:request.taskRef,summary:request.summary.trim(),inputDigest:request.inputDigest};
   if(Object.hasOwn(request,'inputText')){
    if(request.action!=='reason.text'||!clean(request.inputText,8000)||digest(request.inputText)!==request.inputDigest)throw Error('secretary_input_digest_conflict');
    normalized.inputText=request.inputText;
   }
   const requestDigest=digest(JSON.stringify(normalized));
   if(await verifyTaskRef(actor,normalized)!==true)throw Error('secretary_task_scope_denied');
   return tx(()=>{
    const old=db.prepare('SELECT * FROM secretary_jobs WHERE project=? AND actor_kind=? AND actor_id=? AND generation=? AND request_key=?').get(project,actor.kind,actor.id,actor.generation,normalized.requestKey);
    if(old){if(old.request_digest!==requestDigest)throw Error('secretary_request_id_conflict');return {created:false,row:view(old)};}
    const id=randomUUID(),t=now(),state=actor.kind==='owner'?'queued':'awaiting_review';
    db.prepare('INSERT INTO secretary_jobs (project,id,request_key,actor_kind,actor_id,generation,action,task_ref,summary,input_digest,request_digest,revision,state,worker_id,claim_digest,report,evidence_digest,created_at,updated_at,input_text) VALUES (?,?,?,?,?,?,?,?,?,?,?,1,?,NULL,NULL,NULL,NULL,?,?,?)').run(project,id,normalized.requestKey,actor.kind,actor.id,actor.generation,normalized.action,normalized.taskRef,normalized.summary,normalized.inputDigest,requestDigest,state,t,t,normalized.inputText??null);
    const row=get(project,id);event(row,'submitted',actor);return {created:true,row:view(row)};
   });
  },
  async list(principal,project,{limit=100}={}){
   const actor=await actorFor(principal,project,'list',['owner','secretary']);
   if(!Number.isSafeInteger(limit)||limit<1||limit>100)throw Error('secretary_limit_invalid');
   // Secretary only sees explicitly queued/claimed work, not unresolved proposals.
   return db.prepare(actor.kind==='secretary'?"SELECT * FROM secretary_jobs WHERE project=? AND (state='queued' OR (worker_id=? AND state IN ('running','reported','uncertain'))) ORDER BY CASE state WHEN 'queued' THEN 0 WHEN 'running' THEN 1 WHEN 'reported' THEN 2 ELSE 3 END,created_at,id LIMIT ?":"SELECT * FROM secretary_jobs WHERE project=? AND ?<>'' ORDER BY created_at DESC,id DESC LIMIT ?").all(project,actor.id,limit).map(view);
  },
  async status(principal,project,id){
   const actor=await actorFor(principal,project,'status',['owner','employee','secretary']);
   if(typeof id!=='string'||!UUID.test(id))throw Error('secretary_request_invalid');
   const row=get(project,id);
   if(!row||actor.kind==='employee'&&(row.actor_kind!=='employee'||row.actor_id!==actor.id||row.generation!==actor.generation)||actor.kind==='secretary'&&row.state!=='queued'&&row.worker_id!==actor.id)return null;
   return view(row);
  },
  async review(principal,project,id,{expectedRevision,requestDigest,approve}={}){
   const actor=await actorFor(principal,project,'review',['owner']);
   if(typeof approve!=='boolean'||typeof requestDigest!=='string'||!DIGEST.test(requestDigest))throw Error('secretary_review_invalid');
   return tx(()=>{const old=checked(project,id,expectedRevision,['awaiting_review']);if(old.request_digest!==requestDigest)throw Error('secretary_review_digest_conflict');
    db.prepare('UPDATE secretary_jobs SET state=?,revision=revision+1,updated_at=? WHERE project=? AND id=? AND revision=?').run(approve?'queued':'declined',now(),project,id,expectedRevision);
    const row=get(project,id);event(row,approve?'owner_approved':'owner_declined',actor);return view(row);});
  },
  async claim(principal,project,id,{expectedRevision}={}){
   const actor=await actorFor(principal,project,'claim',['secretary']);
   // Claim is a single, durable fence; there is no automatic lease expiry/replay.
   return tx(()=>{const old=checked(project,id,expectedRevision,['queued']),claim=randomUUID();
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
