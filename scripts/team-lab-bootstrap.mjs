import fs from 'node:fs';
import {join,isAbsolute} from 'node:path';
import {randomUUID} from 'node:crypto';
import {openTeamProjectTypes} from '../console/team-project-types.mjs';
import {openTeamMembers} from '../console/team-members.mjs';
import {openTeamChatRegistry} from '../console/team-chat-registry.mjs';
import {openTeamOrganizationGraph} from '../console/team-organization-graph.mjs';
import {openEmployeeExecution} from '../console/team-employee-execution.mjs';
import {createTeamChatEnrollment} from '../console/team-chat-enrollment.mjs';
import {createTeamSessionBindingVerifier} from '../console/team-session-binding-verifier.mjs';
import {verifyChatDockMembership} from '../console/team-chatdock-verification.mjs';
import {parseChatGPTSessionUrl} from '../console/team-chat-url.mjs';

const projectKey='ai-team-lab',name='AI-Team-Lab';
const validId=s=>typeof s==='string'&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(s);
const ensure=(ok,code)=>{if(!ok)throw Error(code);};
const roster=[['C','lab-lead','Lead C','lead'],['A','lab-developer-a','Dev A','developer'],['B','lab-developer-b','Dev B','developer']];
const defaultWait=ms=>new Promise(r=>setTimeout(r,ms));
const safeModel=s=>s==='gpt-instant-fallback'?'instant_fallback':typeof s==='string'&&!!s?'reported':'not_reported';

function openJournal(dataRoot,scope){
 const file=join(dataRoot,'lab-enrollment.json');
 if(!fs.existsSync(file)){
  ensure(fs.readdirSync(dataRoot).length===0,'LAB_DIRECTORY_NOT_EMPTY');
  fs.writeFileSync(file,JSON.stringify({...scope,slots:{}})+'\n',{flag:'wx',mode:0o600,flush:true});
 }
 const journal=JSON.parse(fs.readFileSync(file,'utf8'));
 ensure(journal.projectKey===scope.projectKey&&journal.projectId===scope.projectId&&journal.accountId===scope.accountId&&
  journal.slots&&typeof journal.slots==='object'&&!Array.isArray(journal.slots),'LAB_SCOPE_CHANGED');
 return {journal,save(){
  const temp=file+'.tmp-'+process.pid;
  fs.writeFileSync(temp,JSON.stringify(journal,null,2)+'\n',{flag:'wx',mode:0o600,flush:true});fs.renameSync(temp,file);
 }};
}
export async function bootstrapTeamLab({dataRoot,client,create,rename,expectedProjectId,accountId,wait=defaultWait,onProgress=()=>{}}={}){
 ensure(isAbsolute(dataRoot??'')&&validId(accountId)&&/^g-p-[a-f0-9]{32}$/.test(expectedProjectId??'')&&
  typeof create==='function'&&typeof rename==='function','LAB_BOOTSTRAP_SCOPE_INVALID');
 const runtime=await client.runtime();
 ensure(runtime?.protocolVersion===13&&runtime.providerApiVersion==='1.1'&&runtime.ready===true&&
  runtime.capabilities?.createConversation===true&&runtime.capabilities?.renameConversation===true&&
  runtime.capabilities?.persistentRequestIds===true,'LAB_PROVIDER_NOT_READY');
 const {projects}=await client.projects(accountId);
 const hits=(projects??[]).filter(p=>p?.name===name);
 ensure(hits.length===1&&hits[0].id===expectedProjectId,'LAB_PROJECT_NOT_UNIQUE');
 const projectId=hits[0].id,scope={projectKey,projectId,accountId};
 fs.mkdirSync(dataRoot,{recursive:true,mode:0o700});
 ensure(fs.realpathSync(dataRoot)===dataRoot,'LAB_DATA_PATH_UNVERIFIED');
 const {journal,save}=openJournal(dataRoot,scope);
 const locked=join(dataRoot,'lab-enrollment.lock');
 const lock=fs.openSync(locked,'wx',0o600);
 const stores=[];
 const open=(fn,file,opts)=>{const s=fn(join(dataRoot,file+'.sqlite'),opts);stores.push(s);return s;};
 try{
  // Re-read after taking the lock. Never proceed on an obsolete Journal view.
  const current=JSON.parse(fs.readFileSync(join(dataRoot,'lab-enrollment.json'),'utf8'));
  ensure(JSON.stringify(current)===JSON.stringify(journal),'LAB_JOURNAL_CHANGED');
  const types=open(openTeamProjectTypes,'project-types');
  types.registerProject(projectKey,'development');
  const members=open(openTeamMembers,'members',{hasRole:types.hasRole});
  const registry=open(openTeamChatRegistry,'chat-registry');
  const organization=open(openTeamOrganizationGraph,'organization',{members});
  const execution=open(openEmployeeExecution,'employee-execution');
  const existing=registry.listProjects().find(p=>p.project_key===projectKey);
  if(existing)ensure(existing.provider_project_id===projectId&&existing.title_prefix===name,'LAB_PROJECT_MAPPING_CHANGED');
  else registry.registerProject({projectKey,alias:projectKey,providerProjectId:projectId,providerProjectName:name,projectName:name});
  const enrollment=createTeamChatEnrollment({registry,members,execution,authorizeProject:async p=>p===projectKey});
  const verifyBinding=createTeamSessionBindingVerifier({members,resolveEvidence:async s=>{
   const row=registry.get(s.projectKey,s.sessionKey),verified=registry.verification(s.projectKey,s.sessionKey);
   if(!row||row.member_id!==s.memberId||row.generation!==s.generation||verified?.account_id!==accountId||
     journal.slots[roster.find(r=>r[1]===s.memberId)?.[0]]?.conversationId!==s.sessionKey)return null;
   const v=await verifyChatDockMembership(client,{accountId,projectId,conversationId:s.sessionKey});
   return v.verified?{...s,verified:true,authorized:true,shared:false}:null;
  }});
  const result={project:name,projectId,count:0,automaticDispatchEnabled:false,nativeMcpEnabled:false,employees:[]};
  for(const [,memberId,label,role] of roster)members.create(projectKey,{name:label,role,provisionId:memberId});
  organization.ensureDefaults(projectKey);
  for(const [actor,memberId,label,role] of roster){
   const row=members.get(projectKey,memberId),marker='AI-TEAM-LAB-'+actor+'-READY';
   let slot=journal.slots[actor];
   if(!slot){slot={requestId:randomUUID(),attempted:false};journal.slots[actor]=slot;save();}
   ensure(validId(slot.requestId),'LAB_REQUEST_ID_INVALID');
   const byRequest=async()=>{
    try{return (await client.jobByRequest(accountId,slot.requestId)).job??null;}
    catch(e){if(e.message==='chatdock_http_404')return null;throw e;}
   };
   let job=await byRequest();
   if(!job){
    ensure(!slot.attempted&&!row.session_key,'LAB_PRIOR_CREATE_UNCERTAIN_DO_NOT_RETRY');
    onProgress(actor,'creating');
    slot.attempted=true;save();
    job=(await create({accountId,projectId,requestId:slot.requestId,modelMode:'instant',modelFamily:'gpt-6.2-sol',
     text:'AI-Team-Lab isolated test employee '+label+', role '+role+'. Do not perform external actions or call tools. Reply exactly: '+marker})).job;
   }
   const same=j=>j?.accountId===accountId&&j.projectId===projectId&&j.requestId===slot.requestId&&validId(j.id);
   ensure(same(job),'LAB_CREATION_SCOPE_UNVERIFIED');
   for(let i=0;job.status!=='complete'&&i<150;i++){
    ensure(!['error','uncertain','stopped'].includes(job.status),'LAB_CREATION_NOT_CONFIRMED');
    await wait(600);job=await byRequest();ensure(same(job),'LAB_CREATION_SCOPE_UNVERIFIED');
   }
   ensure(job.status==='complete'&&job.submitted===true&&job.completionVerified===true&&
    validId(job.conversationId)&&!!job.userMessageId&&!!job.assistantMessageId&&job.userMessageId!==job.assistantMessageId&&
    String(job.assistantText||'').trim()===marker,'LAB_INITIALIZATION_UNVERIFIED');
   const chatId=job.conversationId,parsed=parseChatGPTSessionUrl(job.url);
   ensure(parsed.chatId===chatId&&parsed.projectId===projectId,'LAB_CREATION_ROUTE_UNVERIFIED');
   ensure(!Object.entries(journal.slots).some(([other,s])=>other!==actor&&s.conversationId===chatId),'LAB_CHAT_ALREADY_ASSIGNED');
   ensure(!slot.conversationId||slot.conversationId===chatId,'LAB_CREATION_ID_CHANGED');
   slot.conversationId=chatId;save();
   let chat=registry.get(projectKey,chatId);
   if(!chat){
    ensure(!row.session_key&&row.state==='unbound','LAB_EMPLOYEE_ALREADY_BOUND');
    await enrollment.prepare(projectKey,{memberId,url:parsed.url,expectedGeneration:row.generation});
    chat=registry.get(projectKey,chatId);
   }
   ensure(chat.member_id===memberId&&chat.generation===(row.session_key?row.generation:row.generation+1),'LAB_BINDING_MISMATCH');
   const v=await verifyChatDockMembership(client,{accountId,projectId,conversationId:chatId});
   ensure(v.verified,'LAB_CHAT_MEMBERSHIP_UNVERIFIED');
   registry.recordVerification(projectKey,chatId,{accountId,generation:chat.generation,verifiedAt:Date.now()});
   const history=await client.conversation(accountId,chatId);
   ensure(history.conversation?.id===chatId,'LAB_TITLE_TARGET_UNVERIFIED');
   if(history.conversation.title!==chat.desired_title){
    const receipt=await rename({accountId,projectId,conversationId:chatId,title:chat.desired_title});
    ensure(receipt.verified===true&&receipt.conversationId===chatId&&receipt.title===chat.desired_title,'LAB_RENAME_UNVERIFIED');
   }
   const after=await client.conversation(accountId,chatId);
   ensure(after.conversation?.id===chatId&&after.conversation.title===chat.desired_title,'LAB_TITLE_READBACK_UNVERIFIED');
   if(!row.session_key){
    ensure(await verifyBinding({projectKey,memberId,sessionKey:chatId,expectedGeneration:row.generation}),'LAB_SESSION_PROOF_REJECTED');
    members.bind(projectKey,memberId,{sessionKey:chatId,expectedGeneration:row.generation});
   }
   const bound=members.get(projectKey,memberId);
   ensure(bound.session_key===chatId&&bound.generation===chat.generation&&bound.state==='idle','LAB_NATIVE_BINDING_UNVERIFIED');
   result.employees.push({actor,memberId,role,chatId,url:parsed.url,title:chat.desired_title,generation:bound.generation,
    bound:true,reportedModel:safeModel(job.model?.actualModelSlug)});
   result.count++;
   onProgress(actor,'bound',result);
  }
  return result;
 }finally{
  for(const store of stores.reverse())store.close();
  fs.closeSync(lock);fs.unlinkSync(locked);
 }
}
