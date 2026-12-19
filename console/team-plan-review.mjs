import {DatabaseSync} from 'node:sqlite';
import {createTeamPlanRoom} from './team-plan-room.mjs';
import {planKey,validateTeamPlan} from './team-plan-tree.mjs';

// Planning only: no task creation, provider job or execution grant.
export function openTeamPlanReview(file,{requests,members}){
 const db=new DatabaseSync(file);
 db.exec(`PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000;
 CREATE TABLE IF NOT EXISTS team_plan_review(
  project TEXT NOT NULL,request TEXT NOT NULL,request_revision INTEGER NOT NULL,
  version INTEGER NOT NULL,state TEXT NOT NULL,data TEXT NOT NULL,
  PRIMARY KEY(project,request,request_revision,version));
 CREATE TABLE IF NOT EXISTS team_plan_feedback(
  project TEXT NOT NULL,request TEXT NOT NULL,request_revision INTEGER NOT NULL,
  version INTEGER NOT NULL,node TEXT NOT NULL,data TEXT NOT NULL,
  PRIMARY KEY(project,request,request_revision,version,node));`);
 const rooms=createTeamPlanRoom(db);
 const approved=(p,id,revision)=>{
  if(!planKey(p)||!planKey(id)||!Number.isSafeInteger(revision)||revision<1)throw Error('invalid_plan_scope');
  const row=requests.get(p,id);
  if(!row||row.state!=='approved'||row.revision!==revision)throw Error('approved_request_required');
  if(row.task_plan)throw Error('legacy_executable_plan_exists');
 };
 const latest=(p,id,rev)=>db.prepare('SELECT data FROM team_plan_review WHERE project=? AND request=? AND request_revision=? ORDER BY version DESC LIMIT 1').get(p,id,rev);
 const current=(p,id,rev)=>{const row=latest(p,id,rev);return row?JSON.parse(row.data):null;};
 const reviews=(p,id,rev,v)=>db.prepare('SELECT data FROM team_plan_feedback WHERE project=? AND request=? AND request_revision=? AND version=? ORDER BY node').all(p,id,rev,v).map(r=>JSON.parse(r.data));
 const tx=fn=>{db.exec('BEGIN IMMEDIATE');try{const result=fn();db.exec('COMMIT');return result;}catch(err){db.exec('ROLLBACK');throw err;}};
 const projectMember=(p,id)=>{
  try{return members.get(p,id);}catch(e){if(e.message!=='member_not_found')throw e;return null;}
 };
 const active=m=>m?.session_key&&['idle','working','waiting'].includes(m.state);
 const author=(p,actor,lead=false)=>{
  const m=projectMember(p,actor?.memberId);
  if(!active(m)||m.session_key!==actor.sessionKey||m.generation!==actor.generation||(lead&&m.role!=='lead'))throw Error('plan_access_denied');
  return m;
 };
 const candidate=(p,n)=>{
  const m=projectMember(p,n.memberId);
  if(!active(m)||m.role!==n.requiredRole)throw Error('plan_assignee_unavailable');
  return m;
 };
 const versioned=(p,id,rev,version)=>{
  const plan=current(p,id,rev);
  if(!plan||plan.version!==version||plan.state!=='discussion')throw Error('plan_version_conflict');
  return plan;
 };
 const participant=(plan,m)=>m.role==='lead'||plan?.nodes.some(n=>n.memberId===m.id&&n.generation===m.generation&&n.requiredRole===m.role);
 const currentRoom=(p,id,rev)=>{
  approved(p,id,rev);
  const plan=current(p,id,rev);
  if(!plan)throw Error('plan_room_not_found');
  return plan;
 };
 const roomView=(p,plan)=>{
  const decisions=reviews(p,plan.requestId,plan.requestRevision,plan.version);
  const participants=new Map();
  const lead=members.list(p).find(m=>m.role==='lead'&&active(m));
  if(lead)participants.set(lead.id,{id:lead.id,name:lead.name,role:lead.role,generation:lead.generation});
  for(const n of plan.nodes.filter(n=>n.kind==='task')){
   const m=projectMember(p,n.memberId);
   if(active(m)&&m.generation===n.generation&&m.role===n.requiredRole)
    participants.set(m.id,{id:m.id,name:m.name,role:m.role,generation:m.generation});
  }
  const titles=new Map(plan.nodes.map(n=>[n.id,n.title]));
  const feedback=decisions.map(({note,...entry})=>({...entry,title:titles.get(entry.nodeId)}));
  return {requestId:plan.requestId,requestRevision:plan.requestRevision,version:plan.version,state:plan.state,
   participants:[...participants.values()],messages:rooms.read(p,plan),feedback};
 };
 const read=(p,plan,member)=>{
  if(!plan)return null;
  const feedback=reviews(p,plan.requestId,plan.requestRevision,plan.version);
  return {...plan,feedback:member.role==='lead'?feedback:feedback.filter(f=>f.memberId===member.id)};
 };
 return {
  propose(p,{id,requestRevision,expectedVersion,nodes},actor){
   const clean=validateTeamPlan(nodes);
   return tx(()=>{
    approved(p,id,requestRevision);
    const m=author(p,actor,true);
    const prior=current(p,id,requestRevision);
    if(prior?.state==='finalized'||expectedVersion!==(prior?.version??0))throw Error('plan_version_conflict');
    const assigned=clean.map(n=>n.kind==='task'?{...n,generation:candidate(p,n).generation}:n);
    const plan={requestId:id,requestRevision,version:expectedVersion+1,state:'discussion',nodes:assigned,leadId:m.id,updatedAt:Date.now()};
    db.prepare('INSERT INTO team_plan_review VALUES (?,?,?,?,?,?)').run(p,id,requestRevision,plan.version,plan.state,JSON.stringify(plan));
    return plan;
   });
  },
  get(p,{id,requestRevision},actor){
   approved(p,id,requestRevision);
   const m=author(p,actor);
   const plan=current(p,id,requestRevision);
   if(!participant(plan,m))throw Error('plan_access_denied');
   return read(p,plan,m);
  },
  feedback(p,{id,requestRevision,version,nodeId,decision,note=''},actor){
   if(!planKey(nodeId)||!['accept','split','blocked','unavailable'].includes(decision)||typeof note!=='string'||note.length>2000||
      (decision!=='accept'&&!note.trim()))throw Error('invalid_plan_feedback');
   return tx(()=>{
    approved(p,id,requestRevision);
    const m=author(p,actor);
    const plan=versioned(p,id,requestRevision,version);
    const n=plan.nodes.find(n=>n.id===nodeId&&n.kind==='task');
    if(!n||n.memberId!==m.id||n.generation!==m.generation||n.requiredRole!==m.role)throw Error('plan_feedback_not_assigned');
    const value={nodeId,memberId:m.id,generation:m.generation,decision,note:note.trim(),updatedAt:Date.now()};
    db.prepare('INSERT INTO team_plan_feedback VALUES (?,?,?,?,?,?) ON CONFLICT DO UPDATE SET data=excluded.data').run(p,id,requestRevision,version,nodeId,JSON.stringify(value));
    return value;
   });
  },
  roomRead(p,{id,requestRevision},actor){
   const plan=currentRoom(p,id,requestRevision);
   const m=author(p,actor);
   if(!participant(plan,m))throw Error('plan_access_denied');
   return roomView(p,plan);
  },
  roomPost(p,args,actor){
   return tx(()=>{
    const plan=currentRoom(p,args.id,args.requestRevision);
    const m=author(p,actor);
    if(!participant(plan,m))throw Error('plan_access_denied');
    if(plan.state!=='discussion'||args.version!==plan.version)throw Error('plan_version_conflict');
    return rooms.post(p,plan,args,{id:m.id,name:m.name,role:m.role,generation:m.generation});
   });
  },
  ownerRoomRead(p,{id,requestRevision}){
   return roomView(p,currentRoom(p,id,requestRevision));
  },
  ownerRoomPost(p,args){
   return tx(()=>{
    const plan=currentRoom(p,args.id,args.requestRevision);
    if(plan.state!=='discussion'||args.version!==plan.version)throw Error('plan_version_conflict');
    return rooms.post(p,plan,args,{id:'operator',name:'项目负责人',role:'owner',generation:null});
   });
  },
  finalize(p,{id,requestRevision,version},actor){
   return tx(()=>{
    approved(p,id,requestRevision);
    author(p,actor,true);
    const plan=versioned(p,id,requestRevision,version);
    const feedback=new Map(reviews(p,id,requestRevision,version).map(r=>[r.nodeId,r]));
    for(const n of plan.nodes.filter(n=>n.kind==='task')){
     const m=candidate(p,n);
     if(m.generation!==n.generation)throw Error('plan_assignee_changed');
     const f=feedback.get(n.id);
     if(f?.decision!=='accept'||f.memberId!==m.id||f.generation!==m.generation)throw Error('plan_feedback_required');
    }
    const final={...plan,state:'finalized',updatedAt:Date.now()};
    db.prepare('UPDATE team_plan_review SET state=?,data=? WHERE project=? AND request=? AND request_revision=? AND version=?').run(final.state,JSON.stringify(final),p,id,requestRevision,version);
    return final;
   });
  },
  list(p){
   return requests.list(p).filter(r=>r.state==='approved'&&!r.task_plan).map(r=>current(p,r.id,r.revision)).filter(Boolean).map(plan=>{
    const feedback=reviews(p,plan.requestId,plan.requestRevision,plan.version);
    return {...plan,feedback:feedback.map(({note,...value})=>value)};
   });
  },
  close(){db.close();}
 };
}
