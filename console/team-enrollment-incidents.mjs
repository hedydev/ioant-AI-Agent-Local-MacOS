import {DatabaseSync} from 'node:sqlite';
import {randomUUID} from 'node:crypto';

const id=s=>typeof s==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(s);
const allowed=new Set(['waiting_for_chat','registration_required','creation_reserved','creation_pending','creation_unknown',
 'provider_ack','verification_required','binding_pending','binding_uncertain','onboarding_pending','onboarding_unknown','replacement']);
export function openTeamEnrollmentIncidents(file,{clock=Date.now}={}){
 const db=new DatabaseSync(file);
 db.exec("PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS enrollment_incidents(project TEXT NOT NULL, member TEXT NOT NULL, generation INTEGER NOT NULL, incident_id TEXT NOT NULL, owner TEXT NOT NULL, revision INTEGER NOT NULL, open INTEGER NOT NULL, status TEXT NOT NULL, updated_at INTEGER NOT NULL, PRIMARY KEY(project,member,generation))");
 db.exec(`
  CREATE TABLE IF NOT EXISTS enrollment_coordination(
   project TEXT NOT NULL,incident_id TEXT NOT NULL,incident_revision INTEGER NOT NULL,owner TEXT NOT NULL,
   coordination_revision INTEGER NOT NULL,ack_at INTEGER NOT NULL,assignee TEXT,assignee_generation INTEGER,note TEXT,
   PRIMARY KEY(project,incident_id)
  );
  CREATE TABLE IF NOT EXISTS enrollment_coordination_history(
   project TEXT NOT NULL,incident_id TEXT NOT NULL,incident_revision INTEGER NOT NULL,actor TEXT NOT NULL,
   action TEXT NOT NULL,at INTEGER NOT NULL,assignee TEXT,assignee_generation INTEGER,note TEXT
  );
 `);
 const coordination=db.prepare('SELECT * FROM enrollment_coordination WHERE project=? AND incident_id=?');
 const audit=db.prepare('INSERT INTO enrollment_coordination_history VALUES (?,?,?,?,?,?,?,?,?)');
 const get=db.prepare('SELECT * FROM enrollment_incidents WHERE project=? AND member=? AND generation=?');
 const rowView=r=>{
  const c=coordination.get(r.project,r.incident_id);
  const current=c?.incident_revision===r.revision&&c.owner===r.owner;
  return {incidentId:r.incident_id,memberId:r.member,generation:r.generation,leadOwnerId:r.owner,
   revision:r.revision,open:r.open===1,updatedAt:r.updated_at,status:JSON.parse(r.status),
   coordination:current?{acknowledgedAt:c.ack_at,revision:c.coordination_revision,
    assignee:c.assignee??null,assigneeGeneration:c.assignee_generation??null,note:c.note??null}:null};
 };
 const target=(project,owner,{incidentId,expectedRevision})=>{
  if(!id(project)||!id(owner)||!id(incidentId)||!Number.isSafeInteger(expectedRevision)||expectedRevision<1)
   throw Error('invalid_enrollment_coordination_scope');
  const row=db.prepare('SELECT * FROM enrollment_incidents WHERE project=? AND incident_id=?').get(project,incidentId);
  if(!row||row.open!==1||row.owner!==owner||row.revision!==expectedRevision)throw Error('enrollment_incident_stale_or_unowned');
  return row;
 };
 const tx=fn=>{db.exec('BEGIN IMMEDIATE');try{const value=fn();db.exec('COMMIT');return value;}catch(e){db.exec('ROLLBACK');throw e;}};
 const closeOlder=db.prepare('UPDATE enrollment_incidents SET open=0,revision=revision+1,updated_at=? WHERE project=? AND member=? AND generation<? AND open=1');
 const update=db.prepare('UPDATE enrollment_incidents SET owner=?,revision=revision+1,open=?,status=?,updated_at=? WHERE project=? AND member=? AND generation=?');
 return {
  observe(project,member,generation,status){
   if(!id(project)||!id(member)||!Number.isSafeInteger(generation)||generation<1||typeof status?.open!=='boolean'||
      (status.open&&!allowed.has(status.state)))throw Error('invalid_enrollment_incident_scope');
   db.exec('BEGIN IMMEDIATE');
   try{
    const now=clock();
    const existing=get.get(project,member,generation);
    const superseded=closeOlder.run(now,project,member,generation).changes;
    let changed=false;
    if(status.open&&id(status.leadOwnerId)){
     const content=JSON.stringify({state:status.state,label:status.label,reason:status.reason,nextAction:status.nextAction,
      nextActor:status.nextActor,lastVerified:status.lastVerified,operationId:status.operationId});
     if(!existing){
      db.prepare('INSERT INTO enrollment_incidents VALUES (?,?,?,?,?,1,1,?,?)')
       .run(project,member,generation,randomUUID(),status.leadOwnerId,content,now);changed=true;
     }else if(existing.open!==1||existing.owner!==status.leadOwnerId||existing.status!==content){
      update.run(status.leadOwnerId,1,content,now,project,member,generation);changed=true;
     }
    }else if(!status.open&&existing?.open===1){
     update.run(existing.owner,0,JSON.stringify({state:status.state,label:status.label,lastVerified:status.lastVerified}),now,project,member,generation);changed=true;
    }
    const row=get.get(project,member,generation);
    db.exec('COMMIT');
    return {changed,superseded,incident:row?rowView(row):null};
   }catch(e){db.exec('ROLLBACK');throw e;}
  },
  listOpen(project,{leadOwnerId,limit=25}={}){
   if(!id(project)||leadOwnerId!==undefined&&!id(leadOwnerId)||!Number.isSafeInteger(limit)||limit<1||limit>100)throw Error('invalid_enrollment_incident_scope');
   const rows=leadOwnerId===undefined?db.prepare('SELECT * FROM enrollment_incidents WHERE project=? AND open=1 ORDER BY updated_at DESC, incident_id LIMIT ?').all(project,limit):
    db.prepare('SELECT * FROM enrollment_incidents WHERE project=? AND open=1 AND owner=? ORDER BY updated_at DESC, incident_id LIMIT ?').all(project,leadOwnerId,limit);
   return rows.map(rowView);
  },
  acknowledge(project,owner,args){
   return tx(()=>{
    const r=target(project,owner,args),c=coordination.get(project,r.incident_id);
    if(c?.incident_revision===r.revision&&c.owner===owner)return rowView(r);
    const at=clock();
    db.prepare(`INSERT INTO enrollment_coordination VALUES(?,?,?,?,1,?,NULL,NULL,NULL)
     ON CONFLICT(project,incident_id) DO UPDATE SET incident_revision=excluded.incident_revision,owner=excluded.owner,
      coordination_revision=1,ack_at=excluded.ack_at,assignee=NULL,assignee_generation=NULL,note=NULL`)
     .run(project,r.incident_id,r.revision,owner,at);
    audit.run(project,r.incident_id,r.revision,owner,'acknowledged',at,null,null,null);
    return rowView(r);
   });
  },
  delegate(project,owner,args,recipient){
   return tx(()=>{
    const r=target(project,owner,args),c=coordination.get(project,r.incident_id);
    if(c?.incident_revision!==r.revision||c.owner!==owner)throw Error('enrollment_incident_ack_required');
    if(!id(recipient?.memberId)||recipient.memberId===r.member||recipient.memberId===owner||
       !Number.isSafeInteger(recipient.generation)||recipient.generation<1||recipient.projectKey!==project||
       typeof args.note!=='string'||!args.note.trim()||args.note.length>500||
       !Number.isSafeInteger(args.expectedCoordinationRevision)||args.expectedCoordinationRevision<1)
     throw Error('invalid_enrollment_incident_delegate');
    const note=args.note.trim();
    if(c.assignee===recipient.memberId&&c.assignee_generation===recipient.generation&&c.note===note)return rowView(r);
    if(c.coordination_revision!==args.expectedCoordinationRevision)throw Error('enrollment_coordination_conflict');
    db.prepare('UPDATE enrollment_coordination SET coordination_revision=coordination_revision+1,assignee=?,assignee_generation=?,note=? WHERE project=? AND incident_id=?')
     .run(recipient.memberId,recipient.generation,note,project,r.incident_id);
    audit.run(project,r.incident_id,r.revision,owner,'delegated',clock(),recipient.memberId,recipient.generation,note);
    return rowView(r);
   });
  },
  listAssigned(project,member,generation){
   if(!id(project)||!id(member)||!Number.isSafeInteger(generation)||generation<1)throw Error('invalid_enrollment_coordination_scope');
   return db.prepare(`SELECT e.* FROM enrollment_incidents e JOIN enrollment_coordination c
     ON c.project=e.project AND c.incident_id=e.incident_id AND c.incident_revision=e.revision AND c.owner=e.owner
     WHERE e.project=? AND e.open=1 AND c.assignee=? AND c.assignee_generation=? ORDER BY e.updated_at DESC LIMIT 25`)
    .all(project,member,generation).map(rowView);
  },
  close(){db.close();}
 };
}
