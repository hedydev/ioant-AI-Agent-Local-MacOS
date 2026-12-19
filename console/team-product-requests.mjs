import {DatabaseSync} from 'node:sqlite';
import {randomUUID} from 'node:crypto';
// Product decisions are durable records, not execution authorization.
export function openTeamProductRequests(file){
 const db=new DatabaseSync(file);
 db.exec("PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS product_requests(project TEXT NOT NULL,id TEXT NOT NULL,revision INTEGER NOT NULL,state TEXT NOT NULL,body TEXT NOT NULL,proposal TEXT,created_at INTEGER NOT NULL,updated_at INTEGER NOT NULL,PRIMARY KEY(project,id));");
 const columns=db.prepare('PRAGMA table_info(product_requests)').all();
 if(!columns.some(c=>c.name==='task_plan'))db.exec('ALTER TABLE product_requests ADD COLUMN task_plan TEXT');
 db.exec("CREATE TABLE IF NOT EXISTS product_request_dialogue(project TEXT NOT NULL,id TEXT NOT NULL,revision INTEGER NOT NULL,kind TEXT NOT NULL,body TEXT NOT NULL,PRIMARY KEY(project,id,revision))");
 db.exec("CREATE TABLE IF NOT EXISTS product_staffing_reviews(project TEXT NOT NULL,id TEXT NOT NULL,revision INTEGER NOT NULL,body TEXT NOT NULL,PRIMARY KEY(project,id,revision))");
 db.exec("CREATE TABLE IF NOT EXISTS product_chat_promotions(project TEXT NOT NULL,message_id TEXT NOT NULL,request_id TEXT NOT NULL,PRIMARY KEY(project,message_id))");
 const valid=p=>typeof p==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(p);
 const bounded=s=>typeof s==='string'&&s.trim()&&Buffer.byteLength(s)<=16000;
 const get=(p,id)=>db.prepare('SELECT * FROM product_requests WHERE project=? AND id=?').get(p,id)??null;
 const transitionDialogue=(p,id,{expectedRevision,body,kind})=>{
  if(!valid(p)||!bounded(body)||!Number.isSafeInteger(expectedRevision))throw Error('invalid_product_dialogue');
  const state=kind==='question'?'clarification_requested':'submitted';
  db.exec('BEGIN IMMEDIATE');
  try{
   const row=get(p,id);
   if(!row||row.revision!==expectedRevision||
    !(kind==='question'?['submitted','revision_requested'].includes(row.state):row.state==='clarification_requested'))
    throw Error('product_request_conflict');
   if(db.prepare('SELECT count(*) n FROM product_request_dialogue WHERE project=? AND id=?').get(p,id).n>=12)
    throw Error('product_dialogue_limit');
   db.prepare('INSERT INTO product_request_dialogue VALUES (?,?,?,?,?)').run(p,id,expectedRevision+1,kind,body);
   db.prepare('UPDATE product_requests SET state=?,revision=revision+1,updated_at=? WHERE project=? AND id=?').run(state,Date.now(),p,id);
   const result=get(p,id);db.exec('COMMIT');return result;
  }catch(e){db.exec('ROLLBACK');throw e;}
 };
 return {
  create(p,body){if(!valid(p)||!bounded(body))throw Error('invalid_product_request');const id=randomUUID(),now=Date.now();db.prepare("INSERT INTO product_requests(project,id,revision,state,body,proposal,created_at,updated_at) VALUES(?,?,1,'submitted',?,NULL,?,?)").run(p,id,body,now,now);return get(p,id);},
  promoteChat(p,messageId,body){
   if(!valid(p)||!valid(messageId)||!bounded(body))throw Error('invalid_product_request');
   db.exec('BEGIN IMMEDIATE');
   try{
    let r=db.prepare('SELECT request_id FROM product_chat_promotions WHERE project=? AND message_id=?').get(p,messageId);
    if(!r){
     const id=randomUUID(),now=Date.now();
     db.prepare("INSERT INTO product_requests(project,id,revision,state,body,proposal,created_at,updated_at) VALUES(?,?,1,'submitted',?,NULL,?,?)").run(p,id,body,now,now);
     db.prepare('INSERT INTO product_chat_promotions VALUES (?,?,?)').run(p,messageId,id);r={request_id:id};
    }
    const result=get(p,r.request_id);db.exec('COMMIT');return result;
   }catch(e){db.exec('ROLLBACK');throw e;}
  },
  list(p){if(!valid(p))throw Error('invalid_project');return db.prepare('SELECT * FROM product_requests WHERE project=? ORDER BY created_at DESC,id DESC LIMIT 100').all(p);},
  propose(p,id,{expectedRevision,proposal,plans}={}){if(!bounded(proposal)||!Number.isSafeInteger(expectedRevision))throw Error('invalid_proposal');const plan=plans===undefined?null:JSON.stringify(plans);if(plan!==null&&(!Array.isArray(plans)||!plans.length||plans.length>30||Buffer.byteLength(plan)>262144))throw Error('invalid_proposal_plan');const r=db.prepare("UPDATE product_requests SET proposal=?,task_plan=?,state='proposed',revision=revision+1,updated_at=? WHERE project=? AND id=? AND revision=? AND state IN ('submitted','revision_requested')").run(proposal,plan,Date.now(),p,id,expectedRevision);if(r.changes!==1)throw Error('product_request_conflict');return get(p,id);},
  decide(p,id,{expectedRevision,approve}={}){if(typeof approve!=='boolean'||!Number.isSafeInteger(expectedRevision))throw Error('invalid_product_decision');const r=db.prepare("UPDATE product_requests SET state=?,revision=revision+1,updated_at=? WHERE project=? AND id=? AND revision=? AND state='proposed'").run(approve?'approved':'revision_requested',Date.now(),p,id,expectedRevision);if(r.changes!==1)throw Error('product_request_conflict');return get(p,id);},
  pendingLeader(p,{limit=30}={}){if(!valid(p)||!Number.isSafeInteger(limit)||limit<1||limit>100)throw Error('invalid_leader_queue');return db.prepare("SELECT * FROM product_requests WHERE project=? AND state IN ('submitted','revision_requested') ORDER BY updated_at,id LIMIT ?").all(p,limit);},
  staffingReview(p,id,revision){return db.prepare('SELECT body FROM product_staffing_reviews WHERE project=? AND id=? AND revision=?').get(p,id,revision)?.body??null;},
  saveStaffingReview(p,id,{expectedRevision,body}={}){
   if(!valid(p)||!bounded(body)||!Number.isSafeInteger(expectedRevision))throw Error('invalid_staffing_review');
   const r=db.prepare("INSERT INTO product_staffing_reviews SELECT project,id,revision,? FROM product_requests WHERE project=? AND id=? AND revision=? AND state='approved'").run(body,p,id,expectedRevision);
   if(r.changes!==1)throw Error('approved_request_required');
   return {revision:expectedRevision};
  },
  dialogue(p,id){return db.prepare('SELECT revision,kind,body FROM product_request_dialogue WHERE project=? AND id=? ORDER BY revision').all(p,id);},
  askClarification(p,id,v){return transitionDialogue(p,id,{...v,kind:'question'});},
  answerClarification(p,id,v){return transitionDialogue(p,id,{...v,kind:'answer'});},
  get,
  close(){db.close();}
 };
}
