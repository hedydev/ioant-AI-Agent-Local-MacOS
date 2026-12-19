import {createHash} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {parsePlanReviewReply} from './team-plan-reply.mjs';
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
 const assignmentOutcome=(node,member,feedback)=>{
  if(!active(member)||member.role!==node.requiredRole)return 'assignee_unavailable';
  if(member.generation!==node.generation)return 'assignee_changed';
  if(feedback?.memberId!==member.id||feedback.generation!==member.generation)return 'awaiting_feedback';
  return feedback.decision==='accept'?'accepted':feedback.decision;
 };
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
  const feedback=decisions.map(({note,invitationId,...entry})=>({...entry,title:titles.get(entry.nodeId)}));
  const byNode=new Map(decisions.map(entry=>[entry.nodeId,entry]));
  const assignmentReview=plan.nodes.filter(n=>n.kind==='task').map(n=>{
   const m=projectMember(p,n.memberId);
   return {nodeId:n.id,title:n.title,memberId:n.memberId,name:m?.name??null,role:n.requiredRole,
    state:assignmentOutcome(n,m,byNode.get(n.id))};
  });
  return {requestId:plan.requestId,requestRevision:plan.requestRevision,version:plan.version,state:plan.state,
   participants:[...participants.values()],assignedMemberIds:[...new Set(plan.nodes.filter(n=>n.kind==='task').map(n=>n.memberId))],messages:rooms.read(p,plan),feedback,assignmentReview};
 };
 const inviteScope=(p,{id,requestRevision,version,memberId})=>{
  const plan=currentRoom(p,id,requestRevision);
  if(plan.version!==version||plan.state!=='discussion')throw Error('plan_version_conflict');
  const assignee=projectMember(p,memberId);
  if(!active(assignee))throw Error('plan_assignee_unavailable');
  const lead=members.list(p).find(m=>m.role==='lead'&&active(m));
  if(!lead||lead.id!==plan.leadId)throw Error('plan_lead_changed');
  const nodes=plan.nodes.filter(n=>n.kind==='task'&&n.memberId===memberId&&
   n.generation===assignee.generation&&n.requiredRole===assignee.role);
  if(!nodes.length)throw Error('plan_feedback_not_assigned');
  const titles=new Map(plan.nodes.map(n=>[n.id,n.title]));
  return {lead:{name:lead.name,id:lead.id},member:assignee,entries:nodes.map(n=>({
   nodeId:n.id,title:n.title,requirements:n.requirements,acceptance:n.acceptance,dependsOn:n.dependsOn.map(d=>titles.get(d))
  }))};
 };
 const acceptedFor=(p,id,rev,plan)=>{
  const feedback=new Map(reviews(p,id,rev,plan.version).map(r=>[r.nodeId,r]));
  return plan.nodes.filter(n=>n.kind==='task').map(n=>{
   const m=candidate(p,n);
   if(m.generation!==n.generation)throw Error('plan_assignee_changed');
   const f=feedback.get(n.id);
   if(assignmentOutcome(n,m,f)!=='accepted')throw Error('plan_feedback_required');
   return {...f,title:n.title,name:m.name,role:m.role,dependsOn:n.dependsOn,acceptance:n.acceptance};
  });
 };
 const digest=(plan,feedback)=>createHash('sha256').update(JSON.stringify([plan,feedback])).digest('base64url');
 const read=(p,plan,member)=>{
  if(!plan)return null;
  const feedback=reviews(p,plan.requestId,plan.requestRevision,plan.version);
  return {...plan,feedback:member.role==='lead'?feedback:feedback.filter(f=>f.memberId===member.id)};
 };
 return {
  propose(p,{id,requestRevision,expectedVersion,nodes,sourceOperationId},actor){
   const clean=validateTeamPlan(nodes);
   return tx(()=>{
    approved(p,id,requestRevision);
    const m=author(p,actor,true);
    const prior=current(p,id,requestRevision);
    if(prior?.state==='finalized'||expectedVersion!==(prior?.version??0))throw Error('plan_version_conflict');
    const assigned=clean.map(n=>n.kind==='task'?{...n,generation:candidate(p,n).generation}:n);
    const plan={requestId:id,requestRevision,version:expectedVersion+1,state:'discussion',nodes:assigned,leadId:m.id,...(sourceOperationId?{sourceOperationId}:{}),updatedAt:Date.now()};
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
    const prior=reviews(p,id,requestRevision,version).find(f=>f.nodeId===nodeId);
    const value={nodeId,memberId:m.id,generation:m.generation,decision,note:note.trim(),
     feedbackRevision:(prior?.feedbackRevision??0)+1,updatedAt:Date.now()};
    db.prepare('INSERT INTO team_plan_feedback VALUES (?,?,?,?,?,?) ON CONFLICT DO UPDATE SET data=excluded.data').run(p,id,requestRevision,version,nodeId,JSON.stringify(value));
    return value;
   });
  },
  inviteScope,
  applyInvite(p,args,{generation,invitationId,reply}){
   return tx(()=>{
    const scope=inviteScope(p,args);
    if(scope.member.generation!==generation)throw Error('plan_assignee_changed');
    const feedback=parsePlanReviewReply(reply,{invitationId,nodeIds:scope.entries.map(n=>n.nodeId)});
    const previous=new Map(reviews(p,args.id,args.requestRevision,args.version).map(row=>[row.nodeId,row]));
    // Do not clobber a separately submitted decision, and apply all or none.
    if(feedback.some(row=>previous.has(row.nodeId)&&previous.get(row.nodeId).invitationId!==invitationId))
     throw Error('plan_feedback_already_recorded');
    for(const row of feedback){
     if(previous.has(row.nodeId))continue;
     const value={...row,memberId:scope.member.id,generation,invitationId,feedbackRevision:1,updatedAt:Date.now()};
     db.prepare('INSERT INTO team_plan_feedback VALUES (?,?,?,?,?,?)').run(p,args.id,args.requestRevision,args.version,row.nodeId,JSON.stringify(value));
    }
    return feedback.length;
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
  finalized(p,{id,requestRevision,version}){
   const plan=currentRoom(p,id,requestRevision);
   if(plan.state!=='finalized'||plan.version!==version)throw Error('finalized_plan_required');
   return plan;
  },
  finalizationSnapshot(p,{id,requestRevision,version},actor){
   approved(p,id,requestRevision);
   author(p,actor,true);
   const plan=versioned(p,id,requestRevision,version);
   const feedback=acceptedFor(p,id,requestRevision,plan);
   return {digest:digest(plan,feedback),feedback,phases:plan.nodes.filter(n=>n.kind==='phase').map(n=>n.title)};
  },
  finalize(p,{id,requestRevision,version,reviewDigest,sourceFinalizationId},actor){
   return tx(()=>{
    approved(p,id,requestRevision);
    author(p,actor,true);
    const plan=versioned(p,id,requestRevision,version);
    const feedback=acceptedFor(p,id,requestRevision,plan);
    if(reviewDigest!==undefined&&reviewDigest!==digest(plan,feedback))throw Error('plan_review_snapshot_changed');
    const final={...plan,state:'finalized',...(sourceFinalizationId?{sourceFinalizationId}:{}),updatedAt:Date.now()};
    db.prepare('UPDATE team_plan_review SET state=?,data=? WHERE project=? AND request=? AND request_revision=? AND version=?').run(final.state,JSON.stringify(final),p,id,requestRevision,version);
    return final;
   });
  },
  list(p){
   return requests.list(p).filter(r=>r.state==='approved'&&!r.task_plan).map(r=>current(p,r.id,r.revision)).filter(Boolean).map(plan=>{
    const feedback=reviews(p,plan.requestId,plan.requestRevision,plan.version);
    return {...plan,feedback:feedback.map(({note,invitationId,...value})=>value)};
   });
  },
  close(){db.close();}
 };
}
