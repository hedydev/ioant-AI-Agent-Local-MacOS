import {DatabaseSync} from 'node:sqlite';
export const developmentRoles=Object.freeze(['lead','developer','reviewer','qa','devops','designer','writer','audio_designer']);
export const validRole=v=>typeof v==='string'&&/^[a-z][a-z0-9_-]{0,63}$/.test(v);
export function openTeamProjectTypes(file){
 const db=new DatabaseSync(file);
 db.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS team_project_types(project_key TEXT PRIMARY KEY,type TEXT NOT NULL); CREATE TABLE IF NOT EXISTS team_project_roles(project_key TEXT NOT NULL,role TEXT NOT NULL,label TEXT NOT NULL,PRIMARY KEY(project_key,role))');
 const validProject=v=>typeof v==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(v);
 const typeOf=p=>db.prepare('SELECT type FROM team_project_types WHERE project_key=?').get(p)?.type??'development';
 const defaults=p=>typeOf(p)==='development'?developmentRoles:['lead'];
 const hasRole=(p,r)=>validProject(p)&&validRole(r)&&(defaults(p).includes(r)||!!db.prepare('SELECT role FROM team_project_roles WHERE project_key=? AND role=?').get(p,r));
 return {
  typeOf,hasRole,
  listProjects(){return db.prepare('SELECT project_key AS projectKey,type FROM team_project_types ORDER BY project_key').all();},
  registerProject(p,type='development'){
   if(!validProject(p)||!validRole(type))throw Error('invalid_project_type');
   db.prepare('INSERT OR IGNORE INTO team_project_types VALUES(?,?)').run(p,type);
   if(typeOf(p)!==type)throw Error('project_type_conflict');
   return {projectKey:p,type};
  },
  registerRole(p,{role,label}={}){
   if(!validProject(p)||!validRole(role)||typeof label!=='string'||!label.trim()||label.length>100||defaults(p).includes(role))throw Error('invalid_project_role');
   db.prepare('INSERT OR IGNORE INTO team_project_roles VALUES(?,?,?)').run(p,role,label.trim());
   const row=db.prepare('SELECT label FROM team_project_roles WHERE project_key=? AND role=?').get(p,role);
   if(row.label!==label.trim())throw Error('project_role_conflict');
   return {role,label:row.label};
  },
  listRoles(p){return [...defaults(p).map(role=>({role,label:role})),...db.prepare('SELECT role,label FROM team_project_roles WHERE project_key=? ORDER BY role').all(p)];},
  close(){db.close();}
 };
}
