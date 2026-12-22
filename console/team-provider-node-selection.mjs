import {DatabaseSync} from 'node:sqlite';

const key=s=>typeof s==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(s);
const chat=s=>typeof s==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(s);
const project=s=>typeof s==='string'&&/^g-p-[a-f0-9]{32}$/.test(s);
const generation=n=>Number.isSafeInteger(n)&&n>0;
const LAB='ai-team-lab';

// A pilot-only association, never a write credential or dispatch route.
export function openProviderNodeSelection(file,{directory,members,registry,active,allowWorkChat=false,allowProject=p=>p===LAB,now=Date.now}){
 const db=new DatabaseSync(file);
 db.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS provider_node_pilot_bindings (project_key TEXT NOT NULL,member_id TEXT NOT NULL,generation INTEGER NOT NULL,project_id TEXT NOT NULL,chat_id TEXT NOT NULL,node_id TEXT NOT NULL,revision INTEGER NOT NULL CHECK(revision>0),verified_at INTEGER NOT NULL,PRIMARY KEY(project_key,member_id),UNIQUE(project_key,chat_id));');
 db.exec('CREATE TABLE IF NOT EXISTS provider_node_pilot_labels (node_id TEXT PRIMARY KEY,label TEXT NOT NULL);');
 db.exec('CREATE TABLE IF NOT EXISTS provider_node_chat_opt_in(project_key TEXT NOT NULL,member_id TEXT NOT NULL,revision INTEGER NOT NULL,PRIMARY KEY(project_key,member_id));');
 const isEnabled=(r)=>!!r&&db.prepare('SELECT 1 FROM provider_node_chat_opt_in WHERE project_key=? AND member_id=? AND revision=?').get(r.project_key,r.member_id,r.revision)!==undefined;
 const labelFor=id=>db.prepare('SELECT label FROM provider_node_pilot_labels WHERE node_id=?').get(id)?.label;
 const labelSnapshot=state=>({...state,editable:true,nodes:state.nodes.map(n=>({...n,label:labelFor(n.id)??n.label}))});
 const read=db.prepare('SELECT * FROM provider_node_pilot_bindings WHERE project_key=? AND member_id=?');
 function current(p,id,g){
  if(!allowProject(p)||!key(id)||!generation(g))throw Error('provider_node_scope_denied');
  const m=members.get(p,id);
  const c=registry.get(p,m.session_key);
  const v=registry.verification(p,m.session_key);
  const mapping=registry.listProjects().find(x=>x.project_key===p)?.provider_project_id;
  if(m.generation!==g||!chat(m.session_key)||!project(mapping)||c?.member_id!==id||c.generation!==g||
    c.chat_id!==m.session_key||v?.generation!==g)throw Error('provider_node_employee_binding_changed');
  return {projectId:mapping,chatId:m.session_key,accountId:v.account_id,idle:m.state==='idle'&&m.task_id===null&&m.dispatch_id===null&&!active(p,id)};
 }
 function view(row,s,g){
  if(!row)return {revision:0,nodeId:null,state:'unselected'};
  const matches=row.generation===g&&row.project_id===s.projectId&&row.chat_id===s.chatId;
  return {revision:row.revision,nodeId:matches?row.node_id:null,...(matches?{nodeLabel:labelFor(row.node_id)??null}:{}),state:matches?'pilot_bound':'stale',...(matches?{verifiedAt:row.verified_at,workChatEnabled:allowWorkChat&&isEnabled(row)}:{})};
 }
 return {
  labelSnapshot,
  workChatEnabled(s){if(!allowWorkChat||!allowProject(s.projectKey))return false;const r=read.get(s.projectKey,s.memberId);return r?.generation===s.generation&&r.project_id===s.projectId&&r.chat_id===s.conversationId&&isEnabled(r);},
  pin(p,id,g){
   const s=current(p,id,g), row=read.get(p,id);
   if(!row||row.generation!==g||row.project_id!==s.projectId||row.chat_id!==s.chatId)return null;
   return {nodeId:row.node_id,revision:row.revision,projectId:s.projectId,conversationId:s.chatId};
  },
  async rename(nodeId,label,canWrite){
   if(!key(nodeId)||typeof label!=='string'||!label.trim()||label.trim().length>80||/[\p{Cc}\p{Cf}]/u.test(label))throw Error('invalid_provider_node_label');
   const state=await directory.snapshot();
   if(!state.nodes.some(n=>n.id===nodeId))throw Error('provider_node_not_found');
   if(await canWrite()!==true)throw Error('provider_node_scope_denied');
   const clean=label.trim().normalize('NFC');
   db.prepare('INSERT INTO provider_node_pilot_labels VALUES (?,?) ON CONFLICT(node_id) DO UPDATE SET label=excluded.label').run(nodeId,clean);
   return {id:nodeId,label:clean};
  },
  async options(p,{memberId,expectedGeneration:g}){
   current(p,memberId,g);
   const {nodes}=labelSnapshot(await directory.snapshot());
   const s=current(p,memberId,g);
   return {projectKey:p,memberId,generation:g,dispatchEnabled:false,workChatConfigurable:allowWorkChat,idle:s.idle,selected:view(read.get(p,memberId),s,g),
    nodes:nodes.map(({id,label,state})=>({id,label,state,selectable:s.idle&&state==='verified'}))};
  },
  async save(p,{memberId,expectedGeneration:g,nodeId,expectedRevision,workChatEnabled=false},canWrite){
   if(typeof workChatEnabled!=='boolean'||workChatEnabled&&!allowWorkChat||!key(nodeId)||!Number.isSafeInteger(expectedRevision)||expectedRevision<0)throw Error('invalid_provider_node_selection');
   const s=current(p,memberId,g);
   if(!s.idle)throw Error('provider_node_employee_busy');
   if((read.get(p,memberId)?.revision??0)!==expectedRevision)throw Error('provider_node_revision_changed');
   if(await directory.verifyCandidate(nodeId,s)!==true)throw Error('provider_node_chat_unverified');
   const previous=read.get(p,memberId);
   if(workChatEnabled&&directory.verifySwitchCandidate&&await directory.verifySwitchCandidate(nodeId,s,isEnabled(previous)&&previous.generation===g?previous.node_id:null)!==true)throw Error('provider_node_chat_not_idle_on_both_nodes');
   if(await canWrite()!==true)throw Error('provider_node_scope_denied');
   const after=current(p,memberId,g);
   if(!after.idle||after.projectId!==s.projectId||after.chatId!==s.chatId)throw Error('provider_node_employee_binding_changed');
   db.exec('BEGIN IMMEDIATE');
   try{
    if((read.get(p,memberId)?.revision??0)!==expectedRevision)throw Error('provider_node_revision_changed');
    db.prepare('INSERT INTO provider_node_pilot_bindings VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(project_key,member_id) DO UPDATE SET generation=excluded.generation,project_id=excluded.project_id,chat_id=excluded.chat_id,node_id=excluded.node_id,revision=excluded.revision,verified_at=excluded.verified_at')
     .run(p,memberId,g,s.projectId,s.chatId,nodeId,expectedRevision+1,now());
    if(workChatEnabled)db.prepare('INSERT INTO provider_node_chat_opt_in VALUES (?,?,?) ON CONFLICT(project_key,member_id) DO UPDATE SET revision=excluded.revision').run(p,memberId,expectedRevision+1);
    else db.prepare('DELETE FROM provider_node_chat_opt_in WHERE project_key=? AND member_id=?').run(p,memberId);
    const selected=view(read.get(p,memberId),after,g);
    db.exec('COMMIT');
    return {projectKey:p,memberId,generation:g,selected,dispatchEnabled:false};
   }catch(e){db.exec('ROLLBACK');throw e;}
  },
  close(){db.close();}
 };
}
