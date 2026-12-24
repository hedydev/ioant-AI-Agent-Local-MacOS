import {DatabaseSync} from 'node:sqlite';
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(v);
const fields=['projectKey','memberId','generation','accountId','projectId','conversationId'];
const scopeEqual=(a,b)=>!!a&&!!b&&fields.every(k=>a[k]===b[k]);
export function openOrdinaryChromeSelection(file,{config,resolveScope,canSelect,isIdle,now=Date.now}){
 if(!config?.view||!config?.verify||typeof resolveScope!=='function'||typeof canSelect!=='function'||typeof isIdle!=='function')throw Error('ordinary_selection_config_required');
 const db=new DatabaseSync(file);db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS ordinary_profile_selection(project_key TEXT NOT NULL,member_id TEXT NOT NULL,generation INTEGER NOT NULL,account_id TEXT NOT NULL,project_id TEXT NOT NULL,conversation_id TEXT NOT NULL,profile_id TEXT NOT NULL,node_id TEXT NOT NULL,revision INTEGER NOT NULL,verified_at INTEGER NOT NULL,PRIMARY KEY(project_key,member_id));');
 const get=db.prepare('SELECT * FROM ordinary_profile_selection WHERE project_key=? AND member_id=?');
 const matches=(row,s,option)=>row&&row.generation===s.generation&&row.account_id===s.accountId&&row.project_id===s.projectId&&row.conversation_id===s.conversationId&&row.profile_id===option.profileId&&row.node_id===option.nodeId;
 function chosen(s){const v=config.view(s),c=v.profiles.find(o=>o.eligible);if(!c)return null;const row=get.get(s.projectKey,s.memberId);if(!config.requireOperatorSelection||matches(row,s,c))return c;return null;}
 const current=(p,m,g)=>resolveScope(p,m,g);
 function view(s,observation){const v=config.view(s),row=get.get(s.projectKey,s.memberId);const selected=chosen(s);return {configured:v.assigned,revision:row?.revision??0,selected:selected?{...selected,verifiedAt:row?.verified_at??null}:null,available:!!selected,idle:isIdle(s),profiles:v.profiles.map(p=>({...p,connection:p.eligible?(observation?.transportConnected===true?'connected':'unverified'):'not_bound',ownerBindingRegistered:p.eligible&&observation?.ownerBindingRegistered===true,selectable:p.eligible&&isIdle(s)&&observation?.transportConnected===true&&observation?.ownerBindingRegistered===true}))};}
 return Object.freeze({
  enabled(s){return !!chosen(s);},
  selected(s){return chosen(s);},
  async options(p,{memberId,expectedGeneration}){if(!await canSelect(p,false))throw Error('ordinary_profile_scope_denied');const s=current(p,memberId,expectedGeneration);if(!s||!config.select(s))return {configured:false,revision:0,selected:null,available:false,idle:false,profiles:[]};const observed=await config.observe(s);if(!await canSelect(p,false)||!scopeEqual(s,current(p,memberId,expectedGeneration)))throw Error('ordinary_profile_scope_changed');return {...view(s,observed),editable:await canSelect(p,true)};},
  async save(p,{memberId,expectedGeneration,profileId,expectedRevision}){
   if(!uuid(profileId)||!Number.isSafeInteger(expectedRevision)||expectedRevision<0||!await canSelect(p,true))throw Error('ordinary_profile_scope_denied');
   const s=current(p,memberId,expectedGeneration),option=s&&config.view(s).profiles.find(o=>o.eligible&&o.profileId===profileId);if(!option||!isIdle(s))throw Error('ordinary_profile_not_available');
   if((get.get(p,memberId)?.revision??0)!==expectedRevision)throw Error('ordinary_profile_revision_changed');
   if(!await config.verify(s,profileId)||!await canSelect(p,true))throw Error('ordinary_profile_account_unverified');
   const fresh=current(p,memberId,expectedGeneration);if(!scopeEqual(s,fresh)||!isIdle(fresh)||!config.view(fresh).profiles.some(o=>o.eligible&&o.profileId===profileId&&o.nodeId===option.nodeId))throw Error('ordinary_profile_scope_changed');
   db.exec('BEGIN IMMEDIATE');try{if((get.get(p,memberId)?.revision??0)!==expectedRevision)throw Error('ordinary_profile_revision_changed');db.prepare('INSERT INTO ordinary_profile_selection VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(project_key,member_id) DO UPDATE SET generation=excluded.generation,account_id=excluded.account_id,project_id=excluded.project_id,conversation_id=excluded.conversation_id,profile_id=excluded.profile_id,node_id=excluded.node_id,revision=excluded.revision,verified_at=excluded.verified_at').run(p,memberId,s.generation,s.accountId,s.projectId,s.conversationId,profileId,option.nodeId,expectedRevision+1,now());db.exec('COMMIT');}catch(e){db.exec('ROLLBACK');throw e;}
   return {...view(fresh,{transportConnected:true,ownerBindingRegistered:true}),editable:true};
  },close(){db.close();}
 });
}
