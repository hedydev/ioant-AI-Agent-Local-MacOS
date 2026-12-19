import {DatabaseSync} from 'node:sqlite';
import {randomUUID} from 'node:crypto';

const id=s=>typeof s==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(s);
const allowed=new Set(['waiting_for_chat','registration_required','creation_reserved','creation_pending','creation_unknown',
 'provider_ack','verification_required','binding_pending','binding_uncertain','onboarding_pending','onboarding_unknown','replacement']);
export function openTeamEnrollmentIncidents(file,{clock=Date.now}={}){
 const db=new DatabaseSync(file);
 db.exec("PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS enrollment_incidents(project TEXT NOT NULL, member TEXT NOT NULL, generation INTEGER NOT NULL, incident_id TEXT NOT NULL, owner TEXT NOT NULL, revision INTEGER NOT NULL, open INTEGER NOT NULL, status TEXT NOT NULL, updated_at INTEGER NOT NULL, PRIMARY KEY(project,member,generation))");
 const get=db.prepare('SELECT * FROM enrollment_incidents WHERE project=? AND member=? AND generation=?');
 const rowView=r=>({incidentId:r.incident_id,memberId:r.member,generation:r.generation,leadOwnerId:r.owner,
  revision:r.revision,open:r.open===1,updatedAt:r.updated_at,status:JSON.parse(r.status)});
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
  close(){db.close();}
 };
}
