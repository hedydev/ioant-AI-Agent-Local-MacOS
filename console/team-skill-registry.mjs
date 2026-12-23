import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
export function openTeamSkillRegistry(file){
 const db=new DatabaseSync(file);
 db.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS team_skills(project_key TEXT NOT NULL,id TEXT NOT NULL,version TEXT NOT NULL,content TEXT NOT NULL,digest TEXT NOT NULL,PRIMARY KEY(project_key,id,version)); CREATE TABLE IF NOT EXISTS team_skill_active(project_key TEXT NOT NULL,id TEXT NOT NULL,version TEXT NOT NULL,PRIMARY KEY(project_key,id))');
 const valid=v=>typeof v==='string'&&/^[a-zA-Z0-9_.:-]{1,128}$/.test(v);
 function registerBatch(projectKey,records){
  if(!valid(projectKey)||!Array.isArray(records)||!records.length||records.length>100)throw Error('invalid_skill_batch');
  const unique=new Set();
  const prepared=records.map(({id,version,content})=>{
   if(![id,version].every(valid)||typeof content!=='string'||!content.trim()||Buffer.byteLength(content)>32768)throw Error('invalid_skill');
   const key=id+'|'+version;
   if(unique.has(key))throw Error('invalid_skill_batch');
   unique.add(key);
   return {projectKey,id,version,content,digest:createHash('sha256').update(content).digest('hex')};
  });
  let added=0;
  db.exec('BEGIN IMMEDIATE');
  try{
   const insert=db.prepare('INSERT OR IGNORE INTO team_skills VALUES (?,?,?,?,?)');
   const find=db.prepare('SELECT digest FROM team_skills WHERE project_key=? AND id=? AND version=?');
   for(const r of prepared){
    added+=insert.run(projectKey,r.id,r.version,r.content,r.digest).changes;
    if(find.get(projectKey,r.id,r.version).digest!==r.digest)throw Error('skill_version_conflict');
   }
   db.exec('COMMIT');
   return {added,items:prepared.map(({content,...r})=>r)};
  }catch(e){db.exec('ROLLBACK');throw e;}
 }
 return {
  registerBatch,
  register({projectKey,id,version,content}={}){
   if(!valid(projectKey))throw Error('invalid_skill');
   return registerBatch(projectKey,[{id,version,content}]).items[0];
  },
  approvePinnedDrafts(projectKey,drafts){
   if(!valid(projectKey)||!Array.isArray(drafts)||!drafts.length||drafts.length>25||
      new Set(drafts.map(x=>x?.id)).size!==drafts.length||
      drafts.some(x=>!valid(x?.id)||!valid(x?.version)||!(/^[a-f0-9]{64}$/).test(x.digest??'')))throw Error('invalid_pinned_skills');
   db.exec('BEGIN IMMEDIATE');
   try{
    const known=db.prepare('SELECT digest FROM team_skills WHERE project_key=? AND id=? AND version=?');
    const active=db.prepare('SELECT version FROM team_skill_active WHERE project_key=? AND id=?');
    const add=db.prepare('INSERT INTO team_skill_active VALUES (?,?,?)');
    let added=0;
    for(const {id,version,digest} of drafts){
     if(known.get(projectKey,id,version)?.digest!==digest)throw Error('pinned_skill_unverified');
     const old=active.get(projectKey,id)?.version;
     if(old===version)continue;
     if(old)throw Error('pinned_skill_active_conflict');
     add.run(projectKey,id,version);added++;
    }
    db.exec('COMMIT');return {added};
   }catch(e){db.exec('ROLLBACK');throw e;}
  },
  approve(projectKey,id,version){
   if(!db.prepare('SELECT id FROM team_skills WHERE project_key=? AND id=? AND version=?').get(projectKey,id,version))throw Error('skill_not_found');
   db.prepare('INSERT INTO team_skill_active VALUES(?,?,?) ON CONFLICT(project_key,id) DO UPDATE SET version=excluded.version').run(projectKey,id,version);
  },
  readVersion(projectKey,id,version){
   if(![projectKey,id,version].every(valid))throw Error('invalid_skill_version');
   const row=db.prepare('SELECT s.id,s.version,s.content,s.digest,CASE WHEN a.version=s.version THEN 1 ELSE 0 END AS active FROM team_skills s LEFT JOIN team_skill_active a ON s.project_key=a.project_key AND s.id=a.id WHERE s.project_key=? AND s.id=? AND s.version=?').get(projectKey,id,version);
   if(!row)throw Error('skill_not_found');
   return {...row,active:row.active===1};
  },
  resolve({projectKey,id}){
   const r=db.prepare('SELECT s.* FROM team_skills s JOIN team_skill_active a ON s.project_key=a.project_key AND s.id=a.id AND s.version=a.version WHERE s.project_key=? AND s.id=?').get(projectKey,id);
   return r?{projectKey,id,version:r.version,content:r.content,digest:r.digest,approved:true}:null;
  },
  list(projectKey){return db.prepare('SELECT s.id,s.version,s.digest,length(CAST(s.content AS BLOB)) AS bytes,CASE WHEN a.version=s.version THEN 1 ELSE 0 END AS active FROM team_skills s LEFT JOIN team_skill_active a ON a.project_key=s.project_key AND a.id=s.id WHERE s.project_key=? ORDER BY s.id,s.version').all(projectKey).map(r=>({...r,active:r.active===1}));},
  close(){db.close();}
 };
}
