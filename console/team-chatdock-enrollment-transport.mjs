import {parseEmployeePersonaReply,optionalPersonaAck,employeePersonaPrompt} from './team-employee-persona.mjs';
import {inspectProviderJob,inspectProviderRuntime,verifyChatDockMembership} from './team-chatdock-verification.mjs';
const id=s=>typeof s==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(s);
const safeConfig=p=>typeof p?.projectKey==='string'&&/^[a-z0-9_-]{1,100}$/i.test(p.projectKey)&&
 id(p.accountId)&&/^g-p-[a-f0-9]{32}$/.test(p.projectId??'');
const requireMatch=(yes,code)=>{if(!yes)throw Error(code);};

export function onboardingMarkerMatches(reply,marker){
 if(typeof reply!=='string'||reply.length>1024)return false;
 const text=reply.trim();
 if(text===marker)return true;
 const wrapped=text.match(/^<escape>\s*([^<>]*?)\s*<\/escape>$/);
 return wrapped?.[1].trim()===marker;
}

export function createChatDockEnrollmentTransport({client,scopes,personaEnabled=process.env.OPENCLAW_EMPLOYEE_PERSONA_V1==='1',inspectionOnly=false,onInspection=()=>{},receiptRequestId=async s=>s.operationId}={}){
 if(typeof client?.jobByRequest!=='function'||typeof onInspection!=='function'||
  (!inspectionOnly&&(typeof client.createEnrollmentConversation!=='function'||typeof client.postEnrollmentMessage!=='function'))||
  !Array.isArray(scopes)||!scopes.length||!scopes.every(safeConfig))throw Error('chatdock_enrollment_not_configured');
 const byProject=new Map(scopes.map(s=>[s.projectKey,Object.freeze({...s})]));
 const pairs=new Map(scopes.map(s=>[s.accountId+'|'+s.projectId,s.projectKey]));
 if(byProject.size!==scopes.length||pairs.size!==scopes.length)throw Error('chatdock_enrollment_scope_ambiguous');
 async function ready(config,creation=false){
  const raw=await client.runtime();
  const r=inspectProviderRuntime(raw);
  if(creation&&raw?.capabilities?.createConversation!==true)return false;
  if(!r.compatible||!r.ready||!r.persistentRequestIds||!r.verifiedCompletion||!r.instantSelectionSupported)return false;
  const {accounts}=await client.accounts(),{projects}=await client.projects(config.accountId);
  return accounts?.some(a=>a.id===config.accountId&&a.profileId===config.accountId&&a.authorized===true&&a.state==='ready')&&
   projects?.some(p=>p.id===config.projectId);
 }
 const eligiblePath=(scope,stores)=>{
  const config=byProject.get(scope.projectKey);
  if(!config||!id(scope.sessionKey)||!Number.isSafeInteger(scope.generation)||scope.generation<1)return null;
  const m=stores.members.get(scope.projectKey,scope.memberId);
  const row=stores.chatRegistry.get(scope.projectKey,scope.sessionKey);
  const v=stores.chatRegistry.verification(scope.projectKey,scope.sessionKey);
  const mapping=stores.chatRegistry.listProjects().find(m=>m.project_key===scope.projectKey);
  if(mapping?.provider_project_id!==config.projectId||row?.member_id!==scope.memberId||row.generation!==scope.generation||
   v?.account_id!==config.accountId||v.generation!==scope.generation)return null;
  const bound=m?.session_key===scope.sessionKey&&m.generation===scope.generation&&['idle','working'].includes(m.state);
  const candidate=!m?.session_key&&m?.generation+1===scope.generation&&m.task_id===null&&
   (m.state==='unbound'||m.state==='replacement_pending'&&stores.members.hasIdleReplacement?.(scope.projectKey,scope.memberId,m.generation)===true);
  return bound||candidate?config:null;
 };
 const proof=async(scope,stores)=>{
  const config=eligiblePath(scope,stores);
  if(!config)return null;
  const evidence=await verifyChatDockMembership(client,{...config,conversationId:scope.sessionKey});
  return evidence.verified===true&&eligiblePath(scope,stores)===config?config:null;
 };
 const marker=s=>'ACK-ONBOARDING '+s.operationId+' '+s.digest;
 const target=s=>({projectKey:s.projectKey,memberId:s.memberId,sessionKey:s.sessionKey,generation:s.generation});
 function validatePacket(s){
  requireMatch(id(s.operationId)&&/^[a-f0-9]{64}$/.test(s.digest),'chatdock_enrollment_invalid_receipt');
  if(s.packet!==undefined){
   requireMatch(s.packet?.digest===s.digest&&s.packet.employee?.projectKey===s.projectKey&&
    s.packet.employee.memberId===s.memberId&&s.packet.employee.generation===s.generation,'chatdock_enrollment_packet_mismatch');
  }
 }
 return {
  employeeChatCreator:{
   async authorize(s){
    if(inspectionOnly)return false;
    const p=byProject.get(s.project_key);
    return !!p&&p.accountId===s.account_id&&p.projectId===s.project_id&&await ready(p,true)===true;
   },
   async createConversation(s){
    requireMatch(!inspectionOnly,'chatdock_enrollment_create_denied');
    const p=byProject.get(pairs.get(s.accountId+'|'+s.projectId));
    requireMatch(p&&await ready(p,true)===true,'chatdock_enrollment_create_denied');
    return client.createEnrollmentConversation(s);
   }
  },
  async resolveSessionEvidence(scope,stores){
   if(!await proof(scope,stores))return null;
   // Enrollment channel scope, not proof of a human login or MCP principal.
   return {...target(scope),authorized:true,verified:true,shared:false};
  },
  employeeOnboardingTransport:{
   async send(s,stores){
    requireMatch(!inspectionOnly,'chatdock_enrollment_send_denied');
    validatePacket(s);
    const config=await proof(s,stores);
    requireMatch(config&&await ready(config)===true&&eligiblePath(s,stores)===config,'chatdock_enrollment_send_denied');
    const text='Employee onboarding only. No tools or external actions. Read this identity, operating guide and project context for the bound employee. Acknowledge receipt, not work completion. '+(personaEnabled?employeePersonaPrompt()+'First line (copy exactly): ':'Reply exactly: ')+marker(s)+'\nPacket: '+JSON.stringify(s.packet);
    requireMatch(text.length<=22000,'chatdock_enrollment_packet_too_large');
    return client.postEnrollmentMessage({...config,conversationId:s.sessionKey,requestId:s.operationId,text});
   },
   async inspect(s,stores){
    validatePacket(s);
    const config=await proof(s,stores);
    const report=state=>onInspection({memberId:s.memberId,state});
    if(!config){report('scope_unverified');return null;}
    let data;
    let requestId;
    try{
     requestId=await receiptRequestId(s,config);
     requireMatch(id(requestId),'chatdock_enrollment_invalid_receipt');
     data=await client.jobByRequest(config.accountId,requestId);
    }
    catch(error){report(error?.message==='chatdock_http_404'?'job_missing':'job_read_failed');return null;}
    const j=data?.job;
    if(!j){report('job_missing');return null;}
    if(j.accountId!==config.accountId||j.projectId!==config.projectId||j.requestId!==requestId||
       j.conversationId!==s.sessionKey||j.projectVerified!==true){report('job_scope_unverified');return null;}
    const evidence=inspectProviderJob(data,{...config,requestId,conversationId:s.sessionKey});
    const model=j.model;if(model!==undefined&&(model.requestedMode!=='instant'||model.selectedMode!=='instant'||model.verified!==true)){report('instant_mode_unverified');return null;}
    if(!evidence.completed){
     report(j.status==='error'&&j.submissionAttempted===false&&j.submitted===false&&!j.userMessageId
      ?'not_submitted':evidence.state==='busy'?'in_progress':evidence.state==='uncertain'?'submission_unknown':'completion_unverified');
     return null;
    }
    const persona=personaEnabled?parseEmployeePersonaReply(j.assistantText,marker(s)):null;
    if(!onboardingMarkerMatches(j.assistantText,marker(s))&&!(personaEnabled&&optionalPersonaAck(j.assistantText,marker(s)))){report('acknowledgement_mismatch');return null;}
    if(eligiblePath(s,stores)!==config){report('scope_unverified');return null;}
    report('acknowledgement_verified');
    return {...target(s),operationId:s.operationId,digest:s.digest,verified:true,completed:true,acknowledged:true,...(model?{verifiedInstant:true,actualModel:/^[a-z0-9_.-]{1,70}$/i.test(model.actualModelSlug??'')?model.actualModelSlug:null}:{}),...(persona?{persona}:{})};
   }
  }
 };
}
