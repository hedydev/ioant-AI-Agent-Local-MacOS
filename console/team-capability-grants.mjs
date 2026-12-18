import {DatabaseSync} from 'node:sqlite';
export function openTeamCapabilityGrants(file){
 const db=new DatabaseSync(file);
 db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS capability_grants(project_key TEXT NOT NULL,kind TEXT NOT NULL,subject TEXT NOT NULL,revision INTEGER NOT NULL,capabilities TEXT NOT NULL,PRIMARY KEY(project_key,kind,subject))');
 const valid=v=>typeof v==='string'&&/^[a-zA-Z0-9_.:-]{1,256}$/.test(v);
 const kinds=['project','task','session'];
 const get=(p,k,s)=>db.prepare('SELECT revision,capabilities FROM capability_grants WHERE project_key=? AND kind=? AND subject=?').get(p,k,s);
 return {
  save(projectKey,{kind,subject,expectedRevision,capabilities}={}){
   if(!valid(projectKey)||!kinds.includes(kind)||!valid(subject)||(kind==='project'&&subject!==projectKey)||!Number.isSafeInteger(expectedRevision)||expectedRevision<0||!Array.isArray(capabilities)||capabilities.length>100||!capabilities.every(valid))throw Error('invalid_capability_grant');
   const values=[...new Set(capabilities)].sort();
   db.exec('BEGIN IMMEDIATE');
   try{
    const old=get(projectKey,kind,subject);
    if((old?.revision??0)!==expectedRevision)throw Error('grant_revision_conflict');
    const revision=expectedRevision+1;
    db.prepare('INSERT INTO capability_grants VALUES(?,?,?,?,?) ON CONFLICT(project_key,kind,subject) DO UPDATE SET revision=excluded.revision,capabilities=excluded.capabilities').run(projectKey,kind,subject,revision,JSON.stringify(values));
    db.exec('COMMIT');return {projectKey,kind,subject,revision,capabilities:values};
   }catch(e){db.exec('ROLLBACK');throw e;}
  },
  list(projectKey){return db.prepare('SELECT kind,subject,revision,capabilities FROM capability_grants WHERE project_key=? ORDER BY kind,subject').all(projectKey).map(r=>({...r,capabilities:JSON.parse(r.capabilities)}));},
  resolve(lease){
   const {projectKey,taskId,memberId,generation}=lease??{};
   if(![projectKey,taskId,memberId].every(valid)||!Number.isSafeInteger(generation)||generation<1)return {};
   const read=(k,s)=>JSON.parse(get(projectKey,k,s)?.capabilities??'[]');
   return {projectAllowed:read('project',projectKey),taskAllowed:read('task',taskId),sessionAllowed:read('session',memberId+':'+generation)};
  },
  close(){db.close();}
 };
}
