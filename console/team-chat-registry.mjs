import {validProjectShortCode} from './web/team-project-code.js';
import {DatabaseSync} from 'node:sqlite';
import {randomUUID} from 'node:crypto';
import {parseChatGPTSessionUrl,assertChatProjectBinding} from './team-chat-url.mjs';
import {managedSessionTitle} from './team-session-title.mjs';

// Internal registry. Caller must enforce operator authorization and enrollment.
export function openTeamChatRegistry(file){
 const db=new DatabaseSync(file);
 db.exec("PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON; CREATE TABLE IF NOT EXISTS chat_projects(project_key TEXT PRIMARY KEY, alias TEXT NOT NULL UNIQUE, provider_project_id TEXT NOT NULL UNIQUE, next_sequence INTEGER NOT NULL DEFAULT 1); CREATE TABLE IF NOT EXISTS managed_chats(chat_id TEXT PRIMARY KEY, project_key TEXT NOT NULL REFERENCES chat_projects(project_key), sequence INTEGER NOT NULL, member_id TEXT NOT NULL, generation INTEGER NOT NULL, url TEXT NOT NULL, desired_title TEXT NOT NULL, created_at INTEGER NOT NULL, state TEXT NOT NULL DEFAULT 'pending_verification', UNIQUE(project_key,sequence), UNIQUE(project_key,member_id,generation));");
 if(!db.prepare('PRAGMA table_info(chat_projects)').all().some(c=>c.name==='provider_project_name'))db.exec('ALTER TABLE chat_projects ADD COLUMN provider_project_name TEXT');
 if(!db.prepare('PRAGMA table_info(chat_projects)').all().some(c=>c.name==='title_prefix'))db.exec('ALTER TABLE chat_projects ADD COLUMN title_prefix TEXT');
 db.exec('CREATE TABLE IF NOT EXISTS chat_account_pins(chat_id TEXT PRIMARY KEY REFERENCES managed_chats(chat_id),account_id TEXT NOT NULL)');
 db.exec('CREATE TABLE IF NOT EXISTS chat_verifications(chat_id TEXT PRIMARY KEY REFERENCES managed_chats(chat_id),account_id TEXT NOT NULL,generation INTEGER NOT NULL,verified_at INTEGER NOT NULL)');
 db.exec('CREATE TABLE IF NOT EXISTS team_user_projects(project_key TEXT PRIMARY KEY REFERENCES chat_projects(project_key), label TEXT NOT NULL, repository TEXT NOT NULL)');
 db.exec(`CREATE TABLE IF NOT EXISTS team_development_projects (
  project_key TEXT PRIMARY KEY, label TEXT NOT NULL, repository TEXT, checkout_id TEXT UNIQUE, working_directory TEXT,
  parent_project_key TEXT
 ); INSERT OR IGNORE INTO team_development_projects(project_key,label,repository)
  SELECT project_key,label,repository FROM team_user_projects`);
 // Store a separate optional display code. The stable project key, bindings, and existing titles are untouched.
 if(!db.prepare('PRAGMA table_info(team_development_projects)').all().some(c=>c.name==='short_code'))
  db.exec('ALTER TABLE team_development_projects ADD COLUMN short_code TEXT');
 db.exec('CREATE UNIQUE INDEX IF NOT EXISTS team_development_project_short_code ON team_development_projects(short_code COLLATE NOCASE) WHERE short_code IS NOT NULL');
 db.exec(`CREATE TABLE IF NOT EXISTS team_chat_provision_intents(
  project_key TEXT PRIMARY KEY REFERENCES team_development_projects(project_key), request_id TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL, state TEXT NOT NULL DEFAULT 'pending', code TEXT
 );`);
 const tx=fn=>{db.exec('BEGIN IMMEDIATE');try{const r=fn();db.exec('COMMIT');return r;}catch(e){db.exec('ROLLBACK');throw e;}};
 const project=key=>{const r=db.prepare('SELECT * FROM chat_projects WHERE project_key=?').get(key);if(!r)throw new Error('chat_project_not_registered');return r;};
 const valid=v=>typeof v==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(v);
 const userProjectColumns=`u.project_key AS projectKey,u.label,u.repository,u.checkout_id AS checkoutId,
  u.working_directory AS workingDirectory,u.parent_project_key AS parentProjectKey,u.short_code AS shortCode,c.provider_project_id AS providerProjectId`;
 const userProject=p=>db.prepare(`SELECT ${userProjectColumns}
  FROM team_development_projects u LEFT JOIN chat_projects c USING(project_key) WHERE project_key=?`).get(p)??null;
 return {
  userProject,
  shortCodes:()=>db.prepare('SELECT short_code AS code FROM team_development_projects WHERE short_code IS NOT NULL ORDER BY short_code').all().map(row=>row.code),
  shortCodeTaken:code=>Boolean(db.prepare('SELECT 1 FROM team_development_projects WHERE short_code=? COLLATE NOCASE').get(code)),
  userProjects:()=>db.prepare(`SELECT ${userProjectColumns}
   FROM team_development_projects u LEFT JOIN chat_projects c USING(project_key) ORDER BY projectKey`).all(),
  createUserProject(v){return tx(()=>{
   const old=userProject(v.projectKey);
   if(old){
    if(old.repository!==v.repository||old.label!==v.label||old.providerProjectId!==v.providerProjectId||
       old.checkoutId!==v.checkoutId||old.parentProjectKey!==v.parentProjectKey||v.shortCode!=null&&old.shortCode!==v.shortCode)
     throw Error('team_project_key_conflict');
    return old;
   }
   if(v.shortCode!=null){
    if(!validProjectShortCode(v.shortCode))throw Error('invalid_project_short_code');
    if(db.prepare('SELECT 1 FROM team_development_projects WHERE short_code=? COLLATE NOCASE').get(v.shortCode))throw Error('team_project_short_code_conflict');
   }
   if(v.checkoutId&&db.prepare('SELECT 1 FROM team_development_projects WHERE checkout_id=?').get(v.checkoutId))
    throw Error('team_checkout_already_registered');
   if(db.prepare('SELECT 1 FROM chat_projects WHERE project_key=? OR provider_project_id=?').get(v.projectKey,v.providerProjectId))
    throw Error('team_chat_project_already_registered');
   if(v.providerProjectId)db.prepare('INSERT INTO chat_projects(project_key,alias,provider_project_id,provider_project_name,title_prefix) VALUES(?,?,?,?,?)')
    .run(v.projectKey,'p-'+randomUUID().replaceAll('-','').slice(0,18),v.providerProjectId,v.providerProjectName,v.shortCode??v.projectKey);
   db.prepare(`INSERT INTO team_development_projects(project_key,label,repository,checkout_id,working_directory,parent_project_key,short_code)
    VALUES(?,?,?,?,?,?,?)`).run(v.projectKey,v.label,v.repository,v.checkoutId,v.workingDirectory??null,v.parentProjectKey,v.shortCode??null);
   return userProject(v.projectKey);
  });},
  userProvision(p){return db.prepare('SELECT request_id AS requestId,name,state,code FROM team_chat_provision_intents WHERE project_key=?').get(p)??null;},
  reserveUserProvision(p,name){return tx(()=>{
   if(!userProject(p))throw Error('team_project_not_managed');
   db.prepare('INSERT OR IGNORE INTO team_chat_provision_intents(project_key,request_id,name) VALUES(?,?,?)').run(p,randomUUID(),name);
   return db.prepare('SELECT request_id AS requestId,name,state,code FROM team_chat_provision_intents WHERE project_key=?').get(p);
  });},
  recordUserProvision(p,r,state,code=null){db.prepare('UPDATE team_chat_provision_intents SET state=?,code=? WHERE project_key=? AND request_id=?').run(state,code,p,r);},
  linkUserProjectChat(projectKey,providerProject){return tx(()=>{
   const managed=userProject(projectKey);if(!managed)throw Error('team_project_not_managed');
   const existing=db.prepare('SELECT provider_project_id FROM chat_projects WHERE project_key=?').get(projectKey);
   if(existing){
    if(existing.provider_project_id!==providerProject.id)throw Error('chat_project_mapping_conflict');
    return userProject(projectKey);
   }
   if(db.prepare('SELECT 1 FROM chat_projects WHERE provider_project_id=?').get(providerProject.id))
    throw Error('team_chat_project_already_registered');
   db.prepare('INSERT INTO chat_projects(project_key,alias,provider_project_id,provider_project_name,title_prefix) VALUES(?,?,?,?,?)')
    .run(projectKey,'p-'+randomUUID().replaceAll('-','').slice(0,18),providerProject.id,providerProject.name,managed.shortCode??projectKey);
   return userProject(projectKey);
  });},
  registerProject({projectKey,alias,providerProjectId,providerProjectName=null,projectName}){
   if(!valid(projectKey)||typeof alias!=='string'||!/^[a-z0-9_-]{1,20}$/.test(alias)||typeof providerProjectId!=='string'||!/^g-p-[0-9a-f]{32}$/.test(providerProjectId))throw new Error('invalid_chat_project');
   if(providerProjectName!==null&&(typeof providerProjectName!=='string'||!providerProjectName.trim()||providerProjectName.length>200))throw new Error('invalid_project_name');
   if(typeof projectName!=='string'||!/^[a-zA-Z0-9_-]{1,100}$/.test(projectName))throw new Error('full_project_name_required');
   db.prepare('INSERT INTO chat_projects(project_key,alias,provider_project_id,provider_project_name,title_prefix) VALUES (?,?,?,?,?)').run(projectKey,alias,providerProjectId,providerProjectName?.trim()??null,projectName);
   return project(projectKey);
  },
  updateProjectName(projectKey,name){
   if(typeof name!=='string'||!name.trim()||name.length>200)throw new Error('invalid_project_name');
   project(projectKey);
   db.prepare('UPDATE chat_projects SET provider_project_name=? WHERE project_key=?').run(name.trim(),projectKey);
   return project(projectKey);
  },
  updateTitlePrefix(projectKey,name){
   if(typeof name!=='string'||!/^[a-zA-Z0-9_-]{1,100}$/.test(name))throw new Error('invalid_title_prefix');
   project(projectKey);db.prepare('UPDATE chat_projects SET title_prefix=? WHERE project_key=?').run(name,projectKey);return project(projectKey);
  },
  listProjects(){return db.prepare('SELECT * FROM chat_projects ORDER BY alias').all();},
  registerChat({projectKey,memberId,memberLabel,generation,url,createdAt,timeZone='Asia/Shanghai'}){
   if(!valid(memberId)||!Number.isSafeInteger(generation)||generation<1)throw new Error('invalid_member');
   const parsed=parseChatGPTSessionUrl(url);
   return tx(()=>{
    const p=project(projectKey);
    assertChatProjectBinding(parsed,p.provider_project_id);
    const old=db.prepare('SELECT * FROM managed_chats WHERE chat_id=?').get(parsed.chatId);
    if(old){
     if(old.project_key!==projectKey||old.member_id!==memberId||old.generation!==generation)throw new Error('chat_identity_conflict');
     return old;
    }
    const sequence=p.next_sequence;
    if(!p.title_prefix)throw new Error('full_project_name_required');
    const title=managedSessionTitle({projectAlias:p.title_prefix,memberLabel,createdAt,generation,sequence,timeZone});
    db.prepare('INSERT INTO managed_chats(chat_id,project_key,sequence,member_id,generation,url,desired_title,created_at) VALUES (?,?,?,?,?,?,?,?)').run(parsed.chatId,projectKey,sequence,memberId,generation,parsed.url,title.desiredTitle,createdAt);
    db.prepare('UPDATE chat_projects SET next_sequence=next_sequence+1 WHERE project_key=?').run(projectKey);
    return db.prepare('SELECT * FROM managed_chats WHERE chat_id=?').get(parsed.chatId);
   });
  },
  recordVerification(projectKey,chatId,{accountId,generation,verifiedAt}){return tx(()=>{const chat=db.prepare('SELECT * FROM managed_chats WHERE project_key=? AND chat_id=?').get(projectKey,chatId);if(!chat||chat.generation!==generation||chat.state!=='pending_verification'||!valid(accountId)||!Number.isSafeInteger(verifiedAt))throw Error('invalid_chat_verification');const pin=db.prepare('SELECT account_id FROM chat_account_pins WHERE chat_id=?').get(chatId);if(pin&&pin.account_id!==accountId)throw Error('chat_account_conflict');db.prepare('INSERT OR IGNORE INTO chat_account_pins VALUES(?,?)').run(chatId,accountId);db.prepare('INSERT INTO chat_verifications VALUES(?,?,?,?) ON CONFLICT(chat_id) DO UPDATE SET account_id=excluded.account_id,generation=excluded.generation,verified_at=excluded.verified_at').run(chatId,accountId,generation,verifiedAt);return {verifiedAt,generation};});},
  clearVerification(projectKey,chatId){db.prepare('DELETE FROM chat_verifications WHERE chat_id IN (SELECT chat_id FROM managed_chats WHERE project_key=? AND chat_id=?)').run(projectKey,chatId);},
  verification(projectKey,chatId){return db.prepare('SELECT v.* FROM chat_verifications v JOIN managed_chats c ON c.chat_id=v.chat_id WHERE c.project_key=? AND c.chat_id=? AND c.generation=v.generation').get(projectKey,chatId)??null;},
  list(projectKey){project(projectKey);return db.prepare('SELECT * FROM managed_chats WHERE project_key=? ORDER BY sequence').all(projectKey);},
  get(projectKey,chatId){return db.prepare('SELECT * FROM managed_chats WHERE project_key=? AND chat_id=?').get(projectKey,chatId)??null;},
  close(){db.close();}
 };
}
