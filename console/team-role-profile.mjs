import {DatabaseSync} from 'node:sqlite';
export function openTeamRoleProfiles(file,{hasRole}={}){
 if(typeof hasRole!=='function')throw Error('role_registry_required');
 const db=new DatabaseSync(file);
 db.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS team_role_profiles(project_key TEXT NOT NULL,role TEXT NOT NULL,revision INTEGER NOT NULL,data TEXT NOT NULL,PRIMARY KEY(project_key,role))');
 const key=x=>typeof x==='string'&&/^[a-zA-Z0-9_.:-]{1,128}$/.test(x);
 const get=(p,r)=>{const row=db.prepare('SELECT data FROM team_role_profiles WHERE project_key=? AND role=?').get(p,r);return row?JSON.parse(row.data):null;};
 return {
  get,
  // Requested capabilities describe work; they are not execution grants.
  save(projectKey,role,{expectedRevision=0,responsibilities,skills=[],requestedCapabilities=[]}={}){
   if(!hasRole(projectKey,role)||!Number.isSafeInteger(expectedRevision)||expectedRevision<0||typeof responsibilities!=='string'||!responsibilities.trim()||responsibilities.length>16000||![skills,requestedCapabilities].every(a=>Array.isArray(a)&&a.length<=100&&a.every(key)))throw Error('invalid_role_profile');
   db.exec('BEGIN IMMEDIATE');
   try{
    const old=get(projectKey,role);
    if((old?.revision??0)!==expectedRevision)throw Error('stale_role_profile');
    const profile={projectKey,role,revision:expectedRevision+1,responsibilities,skills:[...new Set(skills)],requestedCapabilities:[...new Set(requestedCapabilities)]};
    db.prepare('INSERT INTO team_role_profiles VALUES(?,?,?,?) ON CONFLICT(project_key,role) DO UPDATE SET revision=excluded.revision,data=excluded.data').run(projectKey,role,profile.revision,JSON.stringify(profile));
    db.exec('COMMIT');return profile;
   }catch(e){db.exec('ROLLBACK');throw e;}
  },
  list(p){return db.prepare('SELECT data FROM team_role_profiles WHERE project_key=? ORDER BY role').all(p).map(r=>JSON.parse(r.data));},
  close(){db.close();}
 };
}
