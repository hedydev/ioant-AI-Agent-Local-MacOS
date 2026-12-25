import {createHash,randomUUID} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {createScreenshotEvidenceScope} from './team-employee-screenshot-proof.mjs';
import {resolveScreenshotEmployeeBindings} from './team-employee-screenshot-bindings.mjs';

const safeKey=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const sameImage=(a,b)=>['name','mime','size','sha256'].every(k=>a[k]===b[k]);
const STATES=new Set(['reserved','submitting','pending','uncertain','not_observed','not_submitted','blocked','unverified','delivered','read_reported','synthetic_read_verified']);
const TERMINAL=new Set(['blocked','not_submitted','unverified','read_reported','synthetic_read_verified']);
const view=(row)=>row?{messageId:row.message,requestId:row.request_id,sender:row.sender,recipient:row.recipient,state:row.state,
 taskId:row.task,branch:row.branch,commit:row.commit,name:row.file_name,updatedAt:row.updated_at,authorization:row.authorization??'owner_review'}:null;

function pinMessage(stores,projectKey,messageId,actor){
 const m=stores.mailbox.get(projectKey,messageId);
 const sender=m&&stores.members.get(projectKey,m.sender);
 const recipient=m&&stores.members.get(projectKey,m.recipient);
 if(!m||!sender||!recipient||actor?.projectKey!==projectKey||actor.memberId!==m.sender||
    actor.generation!==sender.generation||actor.sessionKey!==sender.session_key||
    !sender.session_key||!recipient.session_key||sender.id===recipient.id)
  return null;
 const src=stores.chatRegistry.verification(projectKey,sender.session_key);
 const dest=stores.chatRegistry.verification(projectKey,recipient.session_key);
 const binding=stores.chatRegistry.listProjects().find(p=>p.project_key===projectKey);
 if(!src||!dest||!binding||src.account_id!==dest.account_id)return null;
 return {m,sender,recipient,accountId:src.account_id,providerProjectId:binding.provider_project_id};
}

export function openTeamScreenshotTransfers(file,{stores,authorize,resolveArtifact,post,readback,allowTransport=()=>true,clock=Date.now}){
 if(!stores||[authorize,resolveArtifact,post,readback,allowTransport].some(f=>typeof f!=='function'))throw Error('screenshot_transfers_not_configured');
 const db=new DatabaseSync(file);
 db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS team_screenshot_transfers(project TEXT NOT NULL,message TEXT NOT NULL,request_id TEXT NOT NULL UNIQUE,sender TEXT NOT NULL,recipient TEXT NOT NULL,artifact TEXT NOT NULL,task TEXT NOT NULL,branch TEXT NOT NULL,commit_id TEXT NOT NULL,file_name TEXT NOT NULL,scope TEXT NOT NULL,state TEXT NOT NULL,updated_at INTEGER NOT NULL,PRIMARY KEY(project,message));');
 if(!db.prepare('PRAGMA table_info(team_screenshot_transfers)').all().some(c=>c.name==='authorization'))
  db.exec("ALTER TABLE team_screenshot_transfers ADD COLUMN authorization TEXT NOT NULL DEFAULT 'owner_review'");
 const select=db.prepare('SELECT project,message,request_id,sender,recipient,artifact,task,branch,commit_id AS "commit",file_name,scope,state,updated_at,authorization FROM team_screenshot_transfers WHERE project=? AND message=?');
 const get=(p,id)=>select.get(p,id)??null;
 const set=(row,state)=>db.prepare('UPDATE team_screenshot_transfers SET state=?,updated_at=? WHERE project=? AND message=? AND request_id=? AND state=?')
  .run(state,clock(),row.project,row.message,row.request_id,row.state).changes===1;
 const transportView=(row)=>({...view(row),canRetry:false});
 // The legacy screenshot lane must never follow a member onto an ordinary
 // Chrome or explicitly selected node. Route checks are derived from the
 // current verified registry, not from calls or an attachment name.
 const routeAllowed=scope=>{try{return allowTransport(scope)===true;}catch{return false;}};
 const routeScope=(p,pin)=>({teamProjectId:p,accountId:pin.accountId,providerProjectId:pin.providerProjectId,
  senderMemberId:pin.m.sender,senderGeneration:pin.sender.generation,recipientMemberId:pin.m.recipient,
  recipientGeneration:pin.recipient.generation,recipientChatId:pin.recipient.session_key});

 let sweep=null;
 async function reconcile(projectKey,messageId){
  const row=get(projectKey,messageId);if(!row)return null;
  if(!TERMINAL.has(row.state)&&row.state!=='reserved'){
   const scope=JSON.parse(row.scope);
   if(await authorize(projectKey)!==true||!routeAllowed(scope))return transportView(row);
   const outcome=await readback(scope);
   if(await authorize(projectKey)!==true||!routeAllowed(scope))return transportView(get(projectKey,messageId));
   if(STATES.has(outcome?.state)&&outcome.state!=='not_observed'&&outcome.state!==row.state&&
      !(row.state==='delivered'&&['pending','submitting','uncertain','not_submitted'].includes(outcome.state)))set(row,outcome.state);
  }
  return transportView(get(projectKey,messageId));
 }
 return {
  async submit(actor,{messageId,artifactId}={}){
   const p=actor?.projectKey;
   if(!safeKey(p)||!safeKey(messageId)||!safeKey(artifactId)||await authorize(p,actor)!==true)throw Error('screenshot_transfer_denied');
   let pin=pinMessage(stores,p,messageId,actor);
   if(!pin)throw Error('screenshot_message_scope_denied');
   const existing=get(p,messageId);
   if(existing){
    if(existing.sender!==actor.memberId||existing.artifact!==artifactId)throw Error('screenshot_transfer_conflict');
    return transportView(existing);
   }
   if(!routeAllowed(routeScope(p,pin)))throw Error('screenshot_transport_route_unavailable');
   // resolveArtifact is an internal trusted artifact resolver, not a caller
   // path/URL. It verifies task revision and the recorded source commit.
   const {accountId,providerProjectId}=pin;
   const target={accountId,providerProjectId,senderChatId:pin.sender.session_key,recipientId:pin.recipient.id,
    recipientGeneration:pin.recipient.generation,recipientChatId:pin.recipient.session_key};
   const artifact=await resolveArtifact({projectKey:p,messageId,artifactId,memberId:actor.memberId,generation:actor.generation,...target});
   if(artifact?.verified!==true||artifact.projectKey!==p||artifact.memberId!==actor.memberId||artifact.generation!==actor.generation||
      artifact.artifactId!==artifactId||!Buffer.isBuffer(artifact.bytes)||artifact.bytes.length<1||artifact.bytes.length>1024*1024)
    throw Error('screenshot_artifact_unverified');
   const bytes=Buffer.from(artifact.bytes);
   const attachment={name:artifact.name,mime:artifact.mime,size:bytes.length,
    sha256:createHash('sha256').update(bytes).digest('hex')};
   if(!sameImage(attachment,artifact.manifest??{}))throw Error('screenshot_artifact_changed');
   pin=pinMessage(stores,p,messageId,actor);
   if(!pin||await authorize(p,actor)!==true||pin.accountId!==target.accountId||pin.providerProjectId!==target.providerProjectId||
      pin.sender.session_key!==target.senderChatId||pin.recipient.id!==target.recipientId||
      pin.recipient.generation!==target.recipientGeneration||pin.recipient.session_key!==target.recipientChatId)
    throw Error('screenshot_message_scope_denied');
   const scope=createScreenshotEvidenceScope({
    teamProjectId:p,taskId:artifact.taskId,branch:artifact.branch,commit:artifact.commit,requestId:randomUUID(),
    accountId:pin.accountId,providerProjectId:pin.providerProjectId,recipientChatId:pin.recipient.session_key,
    senderMemberId:pin.m.sender,senderGeneration:pin.sender.generation,recipientMemberId:pin.m.recipient,
    recipientGeneration:pin.recipient.generation,reservedAt:clock(),attachment
   });
   if(!resolveScreenshotEmployeeBindings(stores,scope))throw Error('screenshot_message_binding_changed');
   if(!routeAllowed(scope))throw Error('screenshot_transport_route_unavailable');
   const inserted=db.prepare('INSERT OR IGNORE INTO team_screenshot_transfers (project,message,request_id,sender,recipient,artifact,task,branch,commit_id,file_name,scope,state,updated_at,authorization) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(
    p,messageId,scope.requestId,scope.senderMemberId,scope.recipientMemberId,artifactId,
    scope.taskId,scope.branch,scope.commit,scope.attachment.name,JSON.stringify(scope),'reserved',clock(),artifact.authorization==='qa_project_policy'?'qa_project_policy':'owner_review').changes===1;
   const row=get(p,messageId);
   if(!inserted){if(!row||row.artifact!==artifactId||row.sender!==actor.memberId)throw Error('screenshot_transfer_conflict');return transportView(row);}
   // Claim the write before invoking the provider. A process death here can
   // only be recovered by reading by request ID; it never creates a resend.
   if(!set(row,'submitting'))return transportView(get(p,messageId));
   try{
    if(!resolveScreenshotEmployeeBindings(stores,scope)||!routeAllowed(scope))throw Error('screenshot_message_binding_changed');
    await post({scope,bytes,modelMode:'instant',revalidate:typeof artifact.revalidate==='function'?async()=>{
      if(await authorize(p,actor)!==true||!routeAllowed(scope)||await artifact.revalidate()!==true)return false;
      const fresh=pinMessage(stores,p,messageId,actor);
      return !!fresh&&fresh.sender.session_key===target.senderChatId&&fresh.recipient.session_key===target.recipientChatId&&!!resolveScreenshotEmployeeBindings(stores,scope)&&routeAllowed(scope);
     }:undefined,
     senderName:pin.sender.name,senderRole:pin.sender.role,recipientName:pin.recipient.name,recipientRole:pin.recipient.role});
    set({...row,state:'submitting'},'pending');
   }catch{set({...row,state:'submitting'},'uncertain');}
   return transportView(get(p,messageId));
  },
  reconcile,
  // Long-running failures leave the fast two-minute poll window. A separate
  // owner-enabled incident watcher can continue reading exact old receipts.
  recoveryCandidates(projectKey){
   if(!safeKey(projectKey))return [];
   const rows=db.prepare("SELECT message,scope,state FROM team_screenshot_transfers WHERE project=? AND state IN ('submitting','pending','uncertain','delivered') AND updated_at<=? ORDER BY updated_at,message LIMIT 100").all(projectKey,clock()-120000);
   return rows.flatMap(r=>{
    const scope=JSON.parse(r.scope);
    return routeAllowed(scope)&&resolveScreenshotEmployeeBindings(stores,scope)?[{memberId:scope.recipientMemberId,generation:scope.recipientGeneration,messageId:r.message}]:[];
   });
  },
  // Return terminal local evidence only. Never invoke readback or upload.
  async readIncidentReceipt(projectKey,{memberId,generation,messageId}){
   if(!safeKey(projectKey)||!safeKey(memberId)||!safeKey(messageId)||!Number.isSafeInteger(generation)||generation<1||await authorize(projectKey)!==true)return null;
   const row=get(projectKey,messageId);if(!row||!['synthetic_read_verified','read_reported'].includes(row.state))return null;
   const scope=JSON.parse(row.scope);
   if(scope.recipientMemberId!==memberId||scope.recipientGeneration!==generation||!resolveScreenshotEmployeeBindings(stores,scope)||!routeAllowed(scope))return null;
   return {id:messageId,memberId,generation,state:row.state};
  },
  async reconcileIncident(projectKey,{memberId,generation,messageId}){
   if(!safeKey(projectKey)||!safeKey(memberId)||!safeKey(messageId)||!Number.isSafeInteger(generation)||generation<1||await authorize(projectKey)!==true)return null;
   const row=get(projectKey,messageId);if(!row)return null;
   const scope=JSON.parse(row.scope);
   if(scope.recipientMemberId!==memberId||scope.recipientGeneration!==generation||!resolveScreenshotEmployeeBindings(stores,scope)||!routeAllowed(scope))return null;
   const result=await reconcile(projectKey,messageId);
   if(await authorize(projectKey)!==true||!resolveScreenshotEmployeeBindings(stores,scope)||!routeAllowed(scope)||result?.requestId!==scope.requestId)return null;
   return {id:messageId,memberId,generation,state:result.state};
  },
  poll(allowProject){
   if(sweep)return sweep;
   sweep=(async()=>{
    const rows=db.prepare("SELECT project,message FROM team_screenshot_transfers WHERE state IN ('submitting','pending','uncertain','delivered') AND updated_at >= ? ORDER BY updated_at ASC LIMIT 8").all(clock()-120000);
    const seen=new Set();
    for(const row of rows){
     if(seen.has(row.project)||seen.size>=2)continue;
     seen.add(row.project);
     if(await allowProject(row.project)!==true)continue;
     try{await reconcile(row.project,row.message);}catch{}
    }
   })().finally(()=>{sweep=null;});
   return sweep;
  },
  async drain(){await sweep;},
  list(projectKey,ids){
   if(!safeKey(projectKey)||!Array.isArray(ids)||ids.length>100)return [];
   return [...new Set(ids.filter(safeKey))].flatMap(id=>{const record=get(projectKey,id);return record?[transportView(record)]:[];});
  },
  close:()=>db.close()
 };
}
