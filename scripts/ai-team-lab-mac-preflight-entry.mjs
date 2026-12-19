import {existsSync,mkdirSync,writeFileSync,renameSync,lstatSync,realpathSync} from 'node:fs';
import {homedir,tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {setTimeout as wait} from 'node:timers/promises';
import {prepareLocalLabRoles} from './ai-team-lab-prepare-roles.mjs';
import {inspectProviderActivity} from '../console/team-chatdock-verification.mjs';
import {createChatDockClient} from '../console/team-chatdock-client.mjs';
import {safeDirectory,readMacLabIdentity,readLocalLabReadiness,confirmMacLabLive,summarizeMacLabError} from './ai-team-lab-mac-preflight.mjs';

const [mode,serverModule]=process.argv.slice(2);
const temp=safeDirectory(realpathSync(tmpdir()));
const receiptDir=join(temp,'openclaw-ai-team-lab-preflight');
const prepare=mode==='--prepare-local';
const clearJobDraft=mode==='--clear-verified-lead-job-draft';
const inspectLeadJobTab=mode==='--inspect-lead-job-tab'||clearJobDraft;
const clearLeadDraft=mode==='--clear-verified-lead-draft';
const snakeDeveloperReviews=mode==='--snake-dev-reviews';
const snakeMeeting=mode==='--snake-plan-meeting'||snakeDeveloperReviews;
const developersOnly=mode==='--initialize-lab-developers';
const benchmarkLead=mode==='--benchmark-enrollment-reads';
const finalLeadRecovery=mode==='--submit-clean-lead-onboarding';
const recoverLead=mode==='--recover-lead-onboarding'||finalLeadRecovery;
const enroll=mode==='--initialize-existing'||recoverLead||developersOnly,reconcile=mode==='--reconcile-onboarding'||benchmarkLead;
const live=mode==='--open-isolated'||prepare||enroll||reconcile||clearLeadDraft||inspectLeadJobTab||snakeMeeting;
const base={schema:3,project:'AI-Team-Lab',mode,readOnly:!snakeMeeting&&!prepare&&!enroll&&(!reconcile||benchmarkLead)&&!clearLeadDraft&&!clearJobDraft,messagesSent:enroll||snakeMeeting?null:0,
 chatsCreated:0,automaticDispatchChanged:false,realDispatchReady:false};
const steps=[];
let server,started=false,armedConversation=null,result={...base,steps};
const step=async(name,fn)=>{
 const then=Date.now();
 try{const output=await fn();steps.push({name,elapsedMs:Date.now()-then,state:'read'});return output;}
 catch(e){steps.push({name,elapsedMs:Date.now()-then,state:'stopped'});result.stoppedAt=name;throw e;}
};
try{
 if(mode==='--self-test'){
  await import('./ai-team-lab-onboard-existing.mjs');
  console.log('PASS: bundled onboarding modules import. No local state or browser opened.');process.exit(0);
 }
 if(mode==='--result'){
  const fd=await import('node:fs/promises');
  const root=safeDirectory(receiptDir),path=join(root,'latest.json');
  const info=await fd.lstat(path);if(!info.isFile()||info.isSymbolicLink()||info.size>20000)throw Error('LAB_RECEIPT_UNSAFE');
  console.log(await fd.readFile(path,'utf8'));process.exit(0);
 }
 const lab=join(homedir(),'Documents','workspace','openclaw-ai-team-lab');
 const qa=live?join(temp,'chatdock-live03-i1DwgQ'):undefined;
 const s=await step('local_identity',()=>readMacLabIdentity(lab,qa));
 const readiness=await step('local_enrollment',()=>readLocalLabReadiness(s));
 Object.assign(result,{localBindingsVerified:true,...readiness,liveMembershipVerified:false});
 if(!live)result.code='LAB_LOCAL_ONLY';
 else{
  const {createSessionManagerServer}=await import(pathToFileURL(serverModule).href);
  server=createSessionManagerServer({env:{},host:'127.0.0.1',port:s.runtime.port,dataDir:s.runtime.dir,providerJobTabs:true});
  if(server.store.listProfiles().length!==1||!server.store.getProfile(s.accountId))throw Error('LAB_QA_PROFILE_MISMATCH');
  const handler=server.server.listeners('request')[0];
  server.server.removeAllListeners('request');
  server.server.on('request',(req,res)=>{
   const path=String(req.url??'').split('?')[0];
   if((enroll||snakeMeeting)&&armedConversation&&req.method==='POST'&&path==='/v1/provider/conversations/'+armedConversation+'/messages'&&
      new URL(req.url,'http://127.0.0.1').searchParams.get('accountId')===s.accountId)return handler(req,res);
   if((enroll||reconcile||snakeMeeting)&&req.method==='GET'&&path==='/v1/provider/jobs'&&
      new URL(req.url,'http://127.0.0.1').searchParams.get('accountId')===s.accountId)return handler(req,res);
   if(req.method==='GET'&&(/^\/v1\/provider\/(?:runtime|accounts|projects|project-conversations)$/.test(path)||
      /^\/v1\/provider\/conversations\/[a-f0-9-]{36}\/active-job$/.test(path)))return handler(req,res);
   res.writeHead(405,{'cache-control':'no-store'});res.end();
  });
  await step('isolated_provider_start',()=>server.listen());started=true;
  console.error('Checking only the existing isolated QA Chrome profile. Sign in there if prompted.');
  const client=createChatDockClient({baseUrl:'http://127.0.0.1:'+s.runtime.port,token:s.runtime.token,timeoutMs:35000,...(snakeMeeting?{planReviewWriteScopes:[{accountId:s.accountId,projectId:s.providerProjectId}]}:{}),...(enroll?{enrollmentWriteScopes:[{accountId:s.accountId,projectId:s.providerProjectId}]}:{})});

  const knownAccounts=await step('isolated_account_ready',async()=>{
   const started=Date.now();
   do{
    const a=(await client.accounts()).accounts??[];
    if(a.length===1&&a[0].id===s.accountId&&a[0].authorized===true&&a[0].state==='ready'&&a[0].runtime?.providerAuthorizationReady===true)return a;
    await wait(1500);
   }while(Date.now()-started<30000);
   throw Error('LAB_ACCOUNT_NOT_READY');
  });

  const selectVerifiedChat=employee=>server.browserRuntime.runExclusive(s.accountId,'lab-preflight-read',async()=>{
   const foreground=await server.browserRuntime.generationState(s.accountId);
   if(foreground?.known!==true||foreground.active===true)return false;
   const url='https://chatgpt.com/g/'+s.providerProjectId+'/c/'+employee.conversationId;
   await server.browserRuntime.navigateConversation(s.accountId,url);
   return true;
  });
  Object.assign(result,await confirmMacLabLive(s,client,{step,knownAccounts,selectVerifiedChat,onMembershipVerified:()=>{result.liveMembershipVerified=true;}}));
  if(prepare&&result.liveMembershipVerified===true){
   const after=await step('confirm_local_scope',()=>readMacLabIdentity(lab,qa));
   if(after.accountId!==s.accountId||after.providerProjectId!==s.providerProjectId||JSON.stringify(after.employees)!==JSON.stringify(s.employees)||
      readLocalLabReadiness(after).registryVerified.length!==3)throw Error('LAB_REGISTRY_SCOPE_CHANGED');
   result.rolesCreated=await step('prepare_local_roles',()=>prepareLocalLabRoles(after));
   Object.assign(result,await step('check_local_roles',()=>readLocalLabReadiness(after)));
  }
  if(snakeMeeting){
   if(!result.liveMembershipVerified||result.code!=='LAB_SESSIONS_VERIFIED'||result.onboardingCurrent?.length!==3)throw Error('LAB_MEETING_SCOPE_UNVERIFIED');
   const {runBoundSnakeMeeting}=await import('./ai-team-lab-snake-meeting.mjs');
   result.meetingAttempts=[];
   result.meeting=await step('snake_plan_meeting',()=>runBoundSnakeMeeting({identity:s,client,reviewsOnly:snakeDeveloperReviews,
    selectChat:async e=>await selectVerifiedChat(e)&&inspectProviderActivity(await client.activeJob(s.accountId,e.conversationId))==='idle',
    authorizePost:async(id,send)=>{if(armedConversation)throw Error('LAB_MEETING_POST_ALREADY_ARMED');armedConversation=id;
     try{return await send();}finally{armedConversation=null;}},
    markAttempt:actor=>{result.meetingAttempts.push(actor);console.error('Planning message: '+actor);},
    onProgress:progress=>{result.meeting=progress;}}));
   result.code=result.meeting.stage==='reviewed'?'LAB_SNAKE_PLAN_REVIEWED':'LAB_SNAKE_PLAN_PENDING';
  }
  if(inspectLeadJobTab){
   if(!result.liveMembershipVerified||result.registryVerified?.length!==3||result.code!=='LAB_SESSIONS_VERIFIED')throw Error('LAB_ONBOARDING_SCOPE_UNVERIFIED');
   const {inspectVerifiedLeadJobTab}=await import('./ai-team-lab-lead-draft.mjs');
   result.leadJobTab=await step('inspect_lead_job_tab',()=>inspectVerifiedLeadJobTab({identity:s,server,clearVerifiedDraft:clearJobDraft}));
   result.code='LAB_LEAD_JOB_TAB_CHECKED';
  }
  if(clearLeadDraft){
   if(!result.liveMembershipVerified||result.registryVerified?.length!==3||result.code!=='LAB_SESSIONS_VERIFIED')throw Error('LAB_ONBOARDING_SCOPE_UNVERIFIED');
   const {clearVerifiedLeadDraft}=await import('./ai-team-lab-lead-draft.mjs');
   const {findProviderComposer,readPlainComposerParagraphs}=await import(new URL('./provider-composer.mjs',pathToFileURL(serverModule)).href);
   const cleared=await step('verify_exact_lead_draft',()=>clearVerifiedLeadDraft({identity:s,server,selectChat:selectVerifiedChat,
    findComposer:findProviderComposer,readPlainParagraphs:readPlainComposerParagraphs}));
   result.leadDraft=cleared.state;
   result.code=['verified_qa_draft_cleared','empty'].includes(cleared.state)?'LAB_LEAD_DRAFT_CHECKED':'LAB_LEAD_DRAFT_PRESERVED';
  }
  if(enroll||reconcile){
   if(!result.liveMembershipVerified||result.registryVerified?.length!==3)throw Error('LAB_ONBOARDING_SCOPE_UNVERIFIED');
   if(enroll&&result.code!=='LAB_SESSIONS_VERIFIED')throw Error('LAB_ONBOARDING_TARGET_NOT_IDLE');
   const {initializeBoundLab}=await import('./ai-team-lab-onboard-existing.mjs');
   if(finalLeadRecovery){
    const {installFinalLeadDraftGuard}=await import('./ai-team-lab-final-lead-guard.mjs');
    const {promptDigest}=await import(new URL('./provider-job-ledger.mjs',pathToFileURL(serverModule)).href);
    await step('install_final_lead_send_guard',()=>installFinalLeadDraftGuard({identity:s,runtime:server.browserRuntime,promptDigest,
     record:value=>{result.sameTabSendGate={...result.sameTabSendGate,...value};}}));
   }
   result.messagesAttempted=0;
   result.onboardingInspection={};
   const rows=await step('employee_onboarding',()=>initializeBoundLab({identity:s,client,allowSend:enroll,recoverLead,benchmarkLead,developersOnly,afterDraftCleanup:finalLeadRecovery,
    onRecovery:state=>{result.recoveryState=state;},
    onProofMetrics:metrics=>{result.projectProofMetrics=metrics;},
    selectChat:async e=>await selectVerifiedChat(e)&&inspectProviderActivity(await client.activeJob(s.accountId,e.conversationId))==='idle',
    authorizePost:async(id,send)=>{if(armedConversation)throw Error('LAB_ONBOARDING_POST_ALREADY_ARMED');armedConversation=id;
     try{return await send();}finally{armedConversation=null;}},
    markAttempt:()=>{result.messagesAttempted++;},
    onInspection:(actor,inspection)=>{result.onboardingInspection[actor]=inspection;},
    onStep:actor=>console.error('Lab '+actor+': verify onboarding acknowledgement.')}));
   result.onboardingResults=rows;
   Object.assign(result,readLocalLabReadiness(s));
   result.code=benchmarkLead&&result.onboardingCurrent.includes('C')?'LAB_ENROLLMENT_READS_BENCHMARKED':recoverLead&&result.onboardingCurrent.includes('C')?'LAB_LEAD_ONBOARDING_VERIFIED':result.onboardingCurrent.length===3?'LAB_ONBOARDING_VERIFIED':'LAB_ONBOARDING_RECONCILIATION_REQUIRED';
  }
 }
}catch(e){
 Object.assign(result,summarizeMacLabError(e));
}finally{
 if(started)try{await server.close();}catch{result.closeWarning='LAB_QA_CLOSE_UNVERIFIED';}
}
try{
 if(!existsSync(receiptDir))mkdirSync(receiptDir,{mode:0o700});
 const dir=safeDirectory(receiptDir),info=lstatSync(dir);
 if(info.uid!==process.getuid()||(info.mode&0o077)!==0)throw Error('unsafe');
 const pending=join(dir,'receipt-'+process.pid+'.json');
 writeFileSync(pending,JSON.stringify(result,null,2)+'\n',{flag:'wx',mode:0o600});
 renameSync(pending,join(dir,'latest.json'));
}catch{result.receiptSaved=false;}
console.log(JSON.stringify(result,null,2));
if(!['LAB_LOCAL_ONLY','LAB_SESSIONS_VERIFIED','LAB_ONBOARDING_VERIFIED','LAB_LEAD_ONBOARDING_VERIFIED','LAB_LEAD_DRAFT_CHECKED','LAB_LEAD_DRAFT_PRESERVED','LAB_LEAD_JOB_TAB_CHECKED','LAB_ENROLLMENT_READS_BENCHMARKED','LAB_SNAKE_PLAN_REVIEWED'].includes(result.code))process.exitCode=1;
