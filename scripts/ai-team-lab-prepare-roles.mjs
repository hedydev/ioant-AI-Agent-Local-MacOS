import {DatabaseSync} from 'node:sqlite';
import {existsSync,lstatSync,realpathSync} from 'node:fs';
import {join} from 'node:path';
import {defaultTeamRoleProfile} from '../console/team-default-roles.mjs';
import {labKey,safeDirectory} from './ai-team-lab-mac-preflight.mjs';

// Explicit operator action. Creates missing local templates, never issues onboarding receipts.
export function prepareLocalLabRoles(identity){
 const dir=safeDirectory(identity.data),file=join(dir,'role-profiles.sqlite');
 if(existsSync(file)){const s=lstatSync(file);if(!s.isFile()||s.isSymbolicLink()||realpathSync(file)!==file)throw Error('LAB_DATABASE_UNSAFE');}
 const roles=[...new Set(identity.employees.map(m=>m.role))].sort();
 if(roles.join(',')!=='developer,lead')throw Error('LAB_ROLE_SET_UNVERIFIED');
 const db=new DatabaseSync(file);
 try{
  db.exec('PRAGMA busy_timeout=3000; BEGIN IMMEDIATE');
  try{
   db.exec('CREATE TABLE IF NOT EXISTS team_role_profiles(project_key TEXT NOT NULL,role TEXT NOT NULL,revision INTEGER NOT NULL,data TEXT NOT NULL,PRIMARY KEY(project_key,role))');
   const get=db.prepare('SELECT 1 FROM team_role_profiles WHERE project_key=? AND role=?');
   const insert=db.prepare('INSERT INTO team_role_profiles VALUES (?,?,?,?)');
   const created=[];
   for(const role of roles){
    if(get.get(labKey,role))continue;
    const profile={projectKey:labKey,role,revision:1,...defaultTeamRoleProfile('development',role)};
    insert.run(labKey,role,1,JSON.stringify(profile));created.push(role);
   }
   db.exec('COMMIT');return created;
  }catch(e){db.exec('ROLLBACK');throw e;}
 }finally{db.close();}
}
