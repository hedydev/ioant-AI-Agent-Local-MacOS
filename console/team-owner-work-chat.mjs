import {DatabaseSync} from 'node:sqlite';
import {randomUUID} from 'node:crypto';
import {parseOwnerDmAttachments,exactOwnerDmAttachmentReceipt} from './team-owner-dm-attachments.mjs';
import {formatWorkChatMessage} from './team-work-chat.mjs';
import {inspectProviderActivity,inspectProviderJob,inspectProviderRuntime,verifyChatDockMembership} from './team-chatdock-verification.mjs';

const uuid=s=>typeof s==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(s);
const projectId=s=>typeof s==='string'&&/^g-p-[a-f0-9]{32}$/.test(s);
const key=s=>typeof s==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(s);
const timestamp=v=>typeof v==='number'&&Number.isSafeInteger(v)&&v>0?v:null;
const replyModel=v=>typeof v==='string'&&/^(?:gpt[-_][A-Za-z0-9_.-]{1,40}|instant_fallback)$/.test(v)?v:null;
const replySource=r=>r.reply_adapter==='chatdock-observed'?{provider:'chatgpt',adapter:'chatdock-observed',format:'plain',...(r.reply_model==='unverified'?{historicalModelVerified:false}:{})}:r.reply_adapter==='chatdock'?{provider:'chatgpt',adapter:'chatdock',format:'markdown',...(replyModel(r.reply_model)?{model:r.reply_model}:{})}:null;
const manifestOf=r=>JSON.parse(r?.attachment_manifest??'[]');
const rowView=r=>({id:r.id,memberId:r.member,generation:r.generation,state:r.state,from:r.owner_name,to:r.member_name,role:r.role,
 body:r.body,reply:r.reply,...(r.state==='complete'&&replySource(r)?{replySource:replySource(r)}:{}),createdAt:r.created_at,submittedAt:r.submitted_at,repliedAt:r.replied_at,...(r.attachment_manifest?{attachments:manifestOf(r).map(({name,mime,size})=>({name,mime,size})),attachmentsVerified:r.state==='complete'}:{})});

export function openOwnerWorkChat(file){
 const db=new DatabaseSync(file);
 db.exec("PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS team_owner_work_chat(project TEXT NOT NULL,id TEXT NOT NULL,member TEXT NOT NULL,generation INTEGER NOT NULL,account TEXT NOT NULL,provider_project TEXT NOT NULL,conversation TEXT NOT NULL,request TEXT NOT NULL UNIQUE,owner_name TEXT NOT NULL,member_name TEXT NOT NULL,role TEXT NOT NULL,body TEXT NOT NULL,state TEXT NOT NULL,reply TEXT,created_at INTEGER NOT NULL,submitted_at INTEGER,replied_at INTEGER,PRIMARY KEY(project,id)); CREATE INDEX IF NOT EXISTS team_owner_work_chat_thread ON team_owner_work_chat(project,member,generation,created_at)");
 db.exec('CREATE TABLE IF NOT EXISTS team_owner_dm_attachment_manifest(project TEXT NOT NULL,id TEXT NOT NULL,manifest TEXT NOT NULL,PRIMARY KEY(project,id))');
 db.exec('CREATE TABLE IF NOT EXISTS team_owner_reply_origin(project TEXT NOT NULL,id TEXT NOT NULL,adapter TEXT NOT NULL,model TEXT,PRIMARY KEY(project,id))');
 db.exec('CREATE TABLE IF NOT EXISTS team_owner_work_chat_route(project TEXT NOT NULL,id TEXT NOT NULL,PRIMARY KEY(project,id))');
 db.exec('CREATE TABLE IF NOT EXISTS team_owner_work_chat_ordinary_route(project TEXT NOT NULL,id TEXT NOT NULL,PRIMARY KEY(project,id))');
 const rows='SELECT d.*,q.id IS NOT NULL AS ordinary_route,r.id IS NOT NULL AS selected_route,m.manifest AS attachment_manifest,o.adapter AS reply_adapter,o.model AS reply_model FROM team_owner_work_chat d LEFT JOIN team_owner_dm_attachment_manifest m ON d.project=m.project AND d.id=m.id LEFT JOIN team_owner_reply_origin o ON d.project=o.project AND d.id=o.id LEFT JOIN team_owner_work_chat_route r ON d.project=r.project AND d.id=r.id LEFT JOIN team_owner_work_chat_ordinary_route q ON d.project=q.project AND d.id=q.id';
 const get=(p,id)=>db.prepare(rows+' WHERE d.project=? AND d.id=?').get(p,id)??null;
 const fits=(r,s)=>r?.account===s.accountId&&r.provider_project===s.projectId&&r.conversation===s.conversationId&&r.member===s.memberId&&r.generation===s.generation;
 return {get,fits,
  create(s,id,body,owner,manifest=[],selected=false,ordinary=false){
   const encoded=JSON.stringify(manifest);
   db.exec('BEGIN IMMEDIATE');
   try{
    const changed=db.prepare("INSERT OR IGNORE INTO team_owner_work_chat(project,id,member,generation,account,provider_project,conversation,request,owner_name,member_name,role,body,state,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,'queued',?)").run(s.projectKey,id,s.memberId,s.generation,s.accountId,s.projectId,s.conversationId,randomUUID(),owner,s.memberName,s.role,body,Date.now());
    if(changed.changes===1&&manifest.length)db.prepare('INSERT INTO team_owner_dm_attachment_manifest(project,id,manifest) VALUES(?,?,?)').run(s.projectKey,id,encoded);
    if(changed.changes===1&&selected)db.prepare('INSERT INTO team_owner_work_chat_route VALUES (?,?)').run(s.projectKey,id);
    if(changed.changes===1&&ordinary)db.prepare('INSERT INTO team_owner_work_chat_ordinary_route VALUES (?,?)').run(s.projectKey,id);
    const row=get(s.projectKey,id);
    if(!fits(row,s)||row.body!==body||row.owner_name!==owner||(row.attachment_manifest??'[]')!==encoded)throw Error('owner_chat_request_conflict');
    db.exec('COMMIT');
    return {row,created:changed.changes===1};
   }catch(error){db.exec('ROLLBACK');throw error;}
  },
  latestHealth(s){
   const args=[s.projectKey,s.memberId,s.generation,s.accountId,s.projectId,s.conversationId];
   const where=' WHERE project=? AND member=? AND generation=? AND account=? AND provider_project=? AND conversation=?';
   const row=db.prepare('SELECT id,state,created_at,submitted_at FROM team_owner_work_chat'+where+' ORDER BY created_at DESC,id DESC LIMIT 1').get(...args);
   const last=db.prepare("SELECT MAX(replied_at) AS at FROM team_owner_work_chat"+where+" AND state='complete'").get(...args)?.at??null;
   return {lastConfirmedAt:last,latest:row?{id:row.id,state:row.state,observedAt:row.submitted_at??row.created_at,memberId:s.memberId,generation:s.generation}:null};
  },
  list(s){return db.prepare(rows+' WHERE d.project=? AND d.member=? AND d.generation=? AND d.account=? AND d.provider_project=? AND d.conversation=? ORDER BY d.created_at DESC,d.id DESC LIMIT 100').all(s.projectKey,s.memberId,s.generation,s.accountId,s.projectId,s.conversationId).reverse();},
  set(p,id,from,to,reply=null,submittedAt=null,repliedAt=null,origin=null){
   db.exec('BEGIN IMMEDIATE');
   try{
    const change=db.prepare('UPDATE team_owner_work_chat SET state=?,reply=COALESCE(?,reply),submitted_at=COALESCE(?,submitted_at),replied_at=COALESCE(?,replied_at) WHERE project=? AND id=? AND state=?').run(to,reply,submittedAt,repliedAt,p,id,from);
    if(change.changes===1&&to==='complete'&&['chatdock','chatdock-observed'].includes(origin?.adapter))
     db.prepare('INSERT OR IGNORE INTO team_owner_reply_origin VALUES (?,?,?,?)').run(p,id,origin.adapter,origin.adapter==='chatdock-observed'&&origin.model==='unverified'?'unverified':replyModel(origin.model));
    const row=get(p,id);db.exec('COMMIT');return row;
   }catch(e){db.exec('ROLLBACK');throw e;}
  },close(){db.close();}
 };
}
export function createOwnerWorkChat({client,scopes,store,members,chatRegistry,execution,allowed,resolveScope=()=>null,allowBoundChat=()=>true,allowAttachments=async()=>false,selectedNodeRoute=null,selectNodeForScope=null,registryAccountFor=()=>null,ordinaryNodeRoute=null,selectOrdinaryForScope=()=>false,ownerName='项目负责人'}){
 const inflight=new Set();
 const map=new Map(scopes.map(s=>[s.projectKey,Object.freeze({...s})]));
 if((!ordinaryNodeRoute&&!selectedNodeRoute&&typeof client?.postOwnerWorkChat!=='function')||typeof allowed!=='function'||typeof resolveScope!=='function'||map.size!==scopes.length||
  scopes.some(s=>!key(s.projectKey)||!uuid(s.accountId)||!projectId(s.projectId))||
  new Set(scopes.map(s=>s.accountId+'|'+s.projectId)).size!==scopes.length)throw Error('owner_chat_provider_scope_required');
 const scopeFor=p=>map.get(p)??resolveScope(p);
 const selectedFor=s=>selectNodeForScope===null?selectedNodeRoute!==null:selectNodeForScope(s)===true;
 const ordinaryFor=s=>selectOrdinaryForScope(s)===true;
 const pin=(p,m,g)=>{
  const sc=scopeFor(p);
  if(!sc||!key(m)||!Number.isSafeInteger(g)||g<1)throw Error('owner_chat_scope_denied');
  const person=members.get(p,m);
  if(!person||!['idle','working','waiting'].includes(person.state)||person.generation!==g||!uuid(person.session_key)||allowBoundChat(p,person)!==true)throw Error('owner_chat_binding_changed');
  const id=person.session_key,chat=chatRegistry.get(p,id),v=chatRegistry.verification(p,id),accountId=registryAccountFor(p,m,g)??sc.accountId;
  if(!chat||chat.member_id!==m||chat.generation!==g||v?.account_id!==accountId||v.generation!==g||
   chatRegistry.listProjects().find(r=>r.project_key===p)?.provider_project_id!==sc.projectId)throw Error('owner_chat_binding_unverified');
  return {...sc,accountId,memberId:m,generation:g,conversationId:id,memberName:person.name,role:person.role};
 };
 const route=(s,r,delivery)=>({accountId:delivery?.accountId??s.accountId,projectId:s.projectId,conversationId:s.conversationId,requestId:r.request});
 const authorize=async(p,action)=>{if(!scopeFor(p)||await allowed(p,action)!==true)throw Error('owner_chat_scope_denied');};
 const current=async(s,action)=>{await authorize(s.projectKey,action);const fresh=pin(s.projectKey,s.memberId,s.generation);if(fresh.conversationId!==s.conversationId||fresh.accountId!==s.accountId||fresh.projectId!==s.projectId)throw Error('owner_chat_binding_changed');};
 const laneKey=id=>'owner-chat:'+id;
 const ordinaryComplete=(s,r,l,outcome)=>{
  const receipt=outcome?.receipt,live=execution.get(s.projectKey,l.id);
  if(outcome?.state==='complete'&&receipt?.eligibleForAutomation===true&&receipt.modelVerified===true&&receipt.requestId===r.request&&receipt.projectId===s.projectId&&receipt.conversationId===s.conversationId&&receipt.profileId===s.accountId&&typeof receipt.reply==='string'&&receipt.reply.trim()&&Buffer.byteLength(receipt.reply,'utf8')<=120000&&!receipt.reply.includes('\0')){
   if(['running','uncertain'].includes(live?.state))execution.transition(s.projectKey,l.id,{generation:s.generation,expectedState:live.state,state:'settled',verified:true});else if(live?.state!=='settled')return rowView(r);
   return rowView(store.set(s.projectKey,r.id,r.state,'complete',receipt.reply,null,timestamp(receipt.updatedAt),{adapter:'chatdock'}));
  }
  if(outcome?.state==='not_started'||outcome?.state==='not_submitted'&&receipt?.submitted===false){
   if(live?.state==='running')execution.transition(s.projectKey,l.id,{generation:s.generation,expectedState:'running',state:'settled',verified:true});else if(live?.state==='uncertain')execution.transition(s.projectKey,l.id,{generation:s.generation,expectedState:'uncertain',state:'settled',verified:true});
   return rowView(store.set(s.projectKey,r.id,r.state,'not_sent'));
  }
  if(outcome?.state==='uncertain'||outcome?.state==='complete'||!outcome){if(live?.state==='running')execution.transition(s.projectKey,l.id,{generation:s.generation,expectedState:'running',state:'uncertain'});return rowView(store.set(s.projectKey,r.id,r.state,'uncertain'));}
  return rowView(r);
 };
 const complete=(s,r,l,data,delivery)=>{
  const evidence=inspectProviderJob(data,route(s,r,delivery)),reply=data?.job?.assistantText;
  const manifest=manifestOf(r);
  if(manifest.length&&(evidence.completed&&!exactOwnerDmAttachmentReceipt(data.job,manifest)||
    ['uncertain','stopped','error'].includes(data?.job?.status)&&data.job.requestId===r.request&&data.job.accountId===s.accountId&&
    data.job.projectId===s.projectId&&data.job.conversationId===s.conversationId)){
   const prev=execution.get(s.projectKey,l.id);
   if(prev?.state==='running')execution.transition(s.projectKey,l.id,{generation:s.generation,expectedState:'running',state:'uncertain'});
   return rowView(store.set(s.projectKey,r.id,r.state,'uncertain'));
  }
  if(!evidence.completed||typeof reply!=='string'||!reply.trim()||reply.length>16000||reply.includes('\0'))return rowView(r);
  if(delivery)selectedNodeRoute.settle(r.request,data.job);
  const live=execution.get(s.projectKey,l.id);
  if(['running','uncertain'].includes(live?.state))execution.transition(s.projectKey,l.id,{generation:s.generation,expectedState:live.state,state:'settled',verified:true});
  else if(live?.state!=='settled')return rowView(r);
  return rowView(store.set(s.projectKey,r.id,r.state,'complete',reply,timestamp(data.job.submittedAt),timestamp(data.job.assistantMessageCreatedAt),{adapter:'chatdock',model:data.job.model?.actualModelSlug}));
 };
 async function send(p,{memberId,expectedGeneration,messageId,body},fileBatch=null){
   await authorize(p,'send');
   if(!uuid(messageId)||typeof body!=='string'||!body.trim()||body.length>4000||body.includes('\0'))throw Error('owner_chat_invalid_message');
   const s=pin(p,memberId,expectedGeneration);
   const ordinary=ordinaryFor(s),selected=!ordinary&&selectedFor(s);
   if(fileBatch&&(ordinary||selected||typeof client?.postOwnerWorkChatAttachments!=='function'||await allowAttachments(s)!==true))
    throw Error('owner_chat_attachments_disabled');
   const text='这是项目内与负责人之间的普通聊天，不派工、不审批、不授予工具权限。请用文字回复。\n'+
    formatWorkChatMessage({from:{name:ownerName,role:'owner'},to:{name:s.memberName,role:s.role},body});
   const {row,created}=store.create(s,messageId,body.trim(),ownerName,fileBatch?.manifest,selected,ordinary);
   if(!created)return rowView(row);
   const inFlightKey=p+':'+messageId;inflight.add(inFlightKey);
   try{
   if(ordinary){
    let lane;try{if(!ordinaryNodeRoute?.available(s))throw Error('ordinary_route_unavailable');lane=execution.reserve({projectKey:p,memberId,generation:s.generation,kind:'instruction',workKey:laneKey(messageId)});if(lane.state!=='reserved')throw Error('owner_chat_member_busy');await current(s,'send');if(!ordinaryFor(s))throw Error('ordinary_route_changed');}catch{if(lane?.state==='reserved')execution.transition(p,lane.id,{generation:s.generation,expectedState:'reserved',state:'cancelled',verified:true});return rowView(store.set(p,messageId,'queued','not_sent'));}
    execution.transition(p,lane.id,{generation:s.generation,expectedState:'reserved',state:'running',verified:true});const sent=store.set(p,messageId,'queued','sending');let outcome=null;try{outcome=await ordinaryNodeRoute.submit(s,{requestId:sent.request,text});await current(s,'send');}catch{outcome=null;}return ordinaryComplete(s,sent,lane,outcome);
   }
   let lane, delivery, transport=client;
   try{
    if(selected){if(!selectedNodeRoute)throw Error('pilot_node_route_unavailable');delivery=await selectedNodeRoute.prepare(s,row.request);transport=delivery.client;}
    const provider=await transport.runtime();
    const runtime=inspectProviderRuntime(provider);
    if(fileBatch&&provider?.capabilities?.ownerDmAttachmentsV1!==true)throw Error('owner_chat_attachments_disabled');
    if(!runtime.compatible||!runtime.ready||!runtime.persistentRequestIds||!runtime.verifiedCompletion||
     !runtime.jobReconciliation||!runtime.instantSelectionSupported||!(await verifyChatDockMembership(transport,{...s,accountId:delivery?.accountId??s.accountId})).verified)throw Error('owner_chat_provider_not_ready');
    lane=execution.reserve({projectKey:p,memberId,generation:s.generation,kind:'instruction',workKey:laneKey(messageId)});
    const activity=await transport.activeJob(delivery?.accountId??s.accountId,s.conversationId), observed=inspectProviderActivity(activity);
     const guardedCapabilities=provider?.capabilities;
     // An exact registered target can rely on the Provider's explicit
     // guarded target navigation/submit contract. Unknown alone is not idle.
     const verifyTextOnSubmit=!fileBatch&&observed==='unknown'&&activity?.job===null&&!activity.uncertainJob&&
      activity.runtime?.known===false&&activity.runtime?.matchesConversation===false&&activity.runtime?.active===false&&activity.runtime?.state==='unknown'&&
      activity.sendAdmission?.state==='eligible'&&activity.sendAdmission.browserCheckOnSubmit===true&&
      ['targetBoundSubmit','serializedBrowserOperations','committedNavigation','singleActiveGeneration','safeStartupConversationRecovery'].every(k=>guardedCapabilities?.[k]===true);
     const verifyInIsolatedTab=fileBatch&&provider?.capabilities?.ownerScopedLocalFilesV1===true&&observed==='unknown'&&!activity.job&&!activity.uncertainJob&&activity.sendAdmission?.state==='eligible'&&activity.sendAdmission.browserCheckOnSubmit===true;

     if(delivery&&(activity?.job!==null||activity.uncertainJob||activity.sendAdmission?.state!=='eligible'||activity.runtime?.active!==false||
      (!verifyTextOnSubmit&&(activity.runtime?.matchesConversation!==true||activity.runtime?.conversationId!==s.conversationId))))
      throw Error('pilot_node_active_state_unverified');
     if(lane.state!=='reserved'||(observed!=='idle'&&!verifyInIsolatedTab&&!verifyTextOnSubmit))throw Error('owner_chat_member_busy');
    await current(s,'send');
    if(fileBatch&&await allowAttachments(s)!==true)throw Error('owner_chat_attachments_disabled');
    delivery?.start();
   }catch{
    if(lane?.state==='reserved')execution.transition(p,lane.id,{generation:s.generation,expectedState:'reserved',state:'cancelled',verified:true});
    return rowView(store.set(p,messageId,'queued','not_sent'));
   }
   execution.transition(p,lane.id,{generation:s.generation,expectedState:'reserved',state:'running',verified:true});
   const sent=store.set(p,messageId,'queued','sending');
   try{
    const payload={...route(s,sent,delivery),text};
    const response=await (fileBatch?client.postOwnerWorkChatAttachments({...payload,attachments:fileBatch.wire},{revalidate:async()=>{await current(s,'send');return await allowAttachments(s)===true;}}):transport.postOwnerWorkChat(payload)),j=response?.job;
    if(!j||j.accountId!==payload.accountId||j.projectId!==s.projectId||j.conversationId!==s.conversationId||j.requestId!==sent.request||!uuid(j.id))throw Error('owner_chat_ack_unverified');
    await current(s,'send');
    if(fileBatch&&await allowAttachments(s)!==true)throw Error('owner_chat_attachments_disabled');
    if(delivery&&['uncertain','error','stopped'].includes(j.status))throw Error('pilot_node_submission_unverified');
    const ack=store.set(p,messageId,'sending','sending',null,j.submitted===true?timestamp(j.submittedAt):null);
    return complete(s,ack,lane,response,delivery);
   }catch{
    try{delivery?.markUncertain();}catch{/* Keep the immutable lease blocked. */}
    if(execution.get(p,lane.id)?.state==='running')execution.transition(p,lane.id,{generation:s.generation,expectedState:'running',state:'uncertain'});
    return rowView(store.set(p,messageId,'sending','uncertain'));
   }
   }finally{inflight.delete(inFlightKey);}
  }
 return {
  health(p,m,g){
   try{return store.latestHealth(pin(p,m,g));}catch{return {latest:null,lastConfirmedAt:null};}
  },
  async availability(p,m,g){try{await authorize(p,'list');const s=pin(p,m,g);return ordinaryFor(s)?ordinaryNodeRoute?.available(s)===true:!selectedFor(s)||selectedNodeRoute?.available(s)===true;}catch{return false;}},
  async attachmentAvailability(p,m,g,provider){
   try{
    await authorize(p,'send');const s=pin(p,m,g);
    return !ordinaryFor(s)&&!selectedFor(s)&&typeof client?.postOwnerWorkChatAttachments==='function'&&provider?.capabilities?.ownerDmAttachmentsV1===true&&
     await allowAttachments(s)===true;
   }catch{return false;}
  },
  async list(p,{memberId,expectedGeneration}){
   await authorize(p,'list');const s=pin(p,memberId,expectedGeneration);
   return {memberId,generation:expectedGeneration,messages:store.list(s).map(rowView)};
  },
  send:(p,input)=>send(p,input),
  sendAttachments:(p,input)=>{
   return send(p,input,parseOwnerDmAttachments(input?.attachments));
  },
  async promotionSource(p,{memberId,expectedGeneration,messageId}){
   await authorize(p,'send');
   const scope=pin(p,memberId,expectedGeneration),row=store.get(p,messageId);
   if(scope.role!=='lead'||!store.fits(row,scope)||row.state!=='complete'||row.reply_adapter==='chatdock-observed'||manifestOf(row).length)throw Error('owner_chat_promotion_not_allowed');
   return row.body;
  },
  // Local read only: do not query the provider or return message bodies.
  async readIncidentReceipt(p,{memberId,expectedGeneration,messageId}){
   await authorize(p,'reconcile');if(!uuid(messageId))return null;
   const scope=pin(p,memberId,expectedGeneration),r=store.get(p,messageId);
   if(!store.fits(r,scope)||!['complete','not_sent'].includes(r.state))return null;
   return {id:r.id,memberId:r.member,generation:r.generation,state:r.state};
  },
  async reconcileOriginal(p,{memberId,expectedGeneration,messageId}){
   await authorize(p,'reconcile');if(!uuid(messageId))throw Error('owner_chat_invalid_message');
   const s=pin(p,memberId,expectedGeneration),r=store.get(p,messageId);
   if(!store.fits(r,s))throw Error('owner_chat_scope_changed');
   // A background observer never cancels a queued reservation or competes
   // with a live sender. Its only action is the original receipt GET.
   if(inflight.has(p+':'+messageId)||!['sending','uncertain'].includes(r.state))return rowView(r);
   return reconcileReceipt(p,{memberId,expectedGeneration,messageId});
  },
  reconcile:reconcileReceipt
 };
 async function reconcileReceipt(p,{memberId,expectedGeneration,messageId,observeCompleted=false,reviewUnverified=false}){
   await authorize(p,'reconcile');if(!uuid(messageId))throw Error('owner_chat_invalid_message');
   const s=pin(p,memberId,expectedGeneration),r=store.get(p,messageId);
   if(!store.fits(r,s))throw Error('owner_chat_scope_changed');
   const lane=execution.find(p,memberId,s.generation,laneKey(messageId));
   if(r.state==='queued'){
    if(inflight.has(p+':'+messageId))return rowView(r);
    if(lane?.state==='reserved')execution.transition(p,lane.id,{generation:s.generation,expectedState:'reserved',state:'cancelled',verified:true});
    if(!lane||['reserved','cancelled'].includes(lane.state))return rowView(store.set(p,messageId,'queued','not_sent'));
    return rowView(store.set(p,messageId,'queued','uncertain'));
   }
   if(!['sending','uncertain'].includes(r.state))return rowView(r);
   if(!lane||lane.kind!=='instruction'||!['running','uncertain','settled'].includes(lane.state))return rowView(r);
   // Provider receipt is keyed by immutable request; reconciling never invokes POST.
   if(r.ordinary_route===1){
    if(!ordinaryNodeRoute)return rowView(r);
    if(reviewUnverified===true&&r.state==='uncertain'&&typeof ordinaryNodeRoute.reviewObserved==='function'){
     let observed;try{observed=await ordinaryNodeRoute.reviewObserved(s,r.request);}catch{return rowView(r);}
     await current(s,'reconcile');const receipt=observed?.receipt,live=execution.get(p,lane.id);
     if(observed?.state==='observed_reviewed'&&receipt?.eligibleForAutomation===false&&receipt.modelMode==='instant'&&receipt.modelVerified===false&&receipt.verifiedCompletion===true&&receipt.submitted===true&&receipt.userTurnSource==='observed_ui'&&receipt.replyTurnSource==='observed_ui'&&receipt.requestId===r.request&&receipt.projectId===s.projectId&&receipt.conversationId===s.conversationId&&receipt.profileId===s.accountId&&typeof receipt.reply==='string'&&receipt.reply.trim()&&Buffer.byteLength(receipt.reply)<=120000&&!receipt.reply.includes('\0')){
      if(live?.state==='uncertain')execution.transition(p,lane.id,{generation:s.generation,expectedState:'uncertain',state:'settled',verified:true});else if(live?.state!=='settled')return rowView(r);
      return rowView(store.set(p,r.id,r.state,'complete',receipt.reply,null,timestamp(receipt.updatedAt),{adapter:'chatdock-observed',model:'unverified'}));
     }
     return rowView(r);
    }
    if(observeCompleted===true&&r.state==='uncertain'&&typeof ordinaryNodeRoute.reconcileObserved==='function'){
     let observed;try{observed=await ordinaryNodeRoute.reconcileObserved(s,r.request);}catch{return rowView(r);}
     await current(s,'reconcile');const receipt=observed?.receipt,live=execution.get(p,lane.id);
     if(observed?.state==='observed_complete'&&receipt?.eligibleForAutomation===false&&receipt.modelVerified===true&&receipt.verifiedCompletion===true&&receipt.submitted===true&&receipt.userTurnSource==='observed_ui'&&receipt.replyTurnSource==='observed_ui'&&receipt.requestId===r.request&&receipt.projectId===s.projectId&&receipt.conversationId===s.conversationId&&receipt.profileId===s.accountId&&typeof receipt.reply==='string'&&receipt.reply.trim()&&Buffer.byteLength(receipt.reply)<=120000&&!receipt.reply.includes('\0')){
      if(live?.state==='uncertain')execution.transition(p,lane.id,{generation:s.generation,expectedState:'uncertain',state:'settled',verified:true});else if(live?.state!=='settled')return rowView(r);
      return rowView(store.set(p,r.id,r.state,'complete',receipt.reply,null,timestamp(receipt.updatedAt),{adapter:'chatdock-observed'}));
     }
    }
    let outcome;try{outcome=await ordinaryNodeRoute.inspect(s,r.request);}catch{return rowView(r);}await current(s,'reconcile');return ordinaryComplete(s,r,lane,outcome);
   }
   const selected=r.selected_route===1||(client==null&&selectedNodeRoute!==null);
   const pinned=selected?selectedNodeRoute?.original(s,r.request):null;
   if(selected&&!pinned)return rowView(r);
   let result;
   try{result=await (pinned?.client??client).jobByRequest(pinned?.accountId??s.accountId,r.request);}catch(e){if(selected||e.message==='chatdock_http_404')return rowView(r);throw e;}
   await current(s,'reconcile');
   return complete(s,r,lane,result,pinned);
 }
}
