import {createChatDockClient} from '../console/team-chatdock-client.mjs';
import {createTeamChatDockQaDelivery} from '../console/team-chatdock-qa-delivery.mjs';
import {createTeamMessageDelivery} from '../console/team-message-delivery.mjs';
import {createTeamMessageScheduler} from '../console/team-message-scheduler.mjs';
import {openTeamMailbox} from '../console/team-mailbox.mjs';
import {openEmployeeExecution} from '../console/team-employee-execution.mjs';
import {join} from 'node:path';
import {enqueueQaModelQuestions} from './team-chatdock-qa-model-intent.mjs';

const waitDefault=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const ensure=(ok,code)=>{if(!ok)throw Error(code);};
export async function runQaFanIn({baseUrl,token,accountId,projectId,chatIds,dataDir,onProgress=()=>{},onBindingsVerified=async()=>{},wait=waitDefault,fetchImpl,runNumber=14,collectQaModelIntents}){
 ensure(Number.isSafeInteger(runNumber)&&runNumber>=14&&runNumber<=99,'QA_RUN_NUMBER_INVALID');
 ensure(runNumber<19||typeof collectQaModelIntents==='function','QA_MODEL_INTENTS_REQUIRED');
 const projectKey='isolated-qa',actors=['A','B','C'];
 ensure(Array.isArray(chatIds)&&chatIds.length===3&&new Set(chatIds).size===3,'QA_BINDINGS_MISMATCH');
 const bindings=actors.map((memberId,index)=>({memberId,conversationId:chatIds[index],projectKey,projectId,accountId,
  generation:1,sessionKey:'fixture-'+memberId}));
 const rows=bindings.map(b=>({id:b.memberId,generation:b.generation,state:'idle',session_key:b.sessionKey}));
 const members={get:(p,id)=>p===projectKey?rows.find(m=>m.id===id):null,list:p=>p===projectKey?rows:[]};
 const client=createChatDockClient({baseUrl,token,fetchImpl,timeoutMs:60000,qaWriteScope:{accountId,projectId,conversationIds:chatIds}});
 const mailbox=openTeamMailbox(join(dataDir,'mail.sqlite'),{members});
 const execution=openEmployeeExecution(join(dataDir,'lanes.sqlite'));
 try{
  const result={bindingsVerified:true,questionsQueued:0,jobReceipts:0,serialDelivery:false,repliesCorrelated:false,completed:[]};
  const bridge=createTeamChatDockQaDelivery({bindings,members,mailbox,execution,client});
  ensure(await bridge.verifyBindings(),'QA_MEMBERSHIP_UNVERIFIED');
  await onBindingsVerified();
  const delivery=createTeamMessageDelivery({execution,...bridge});
  const scheduler=createTeamMessageScheduler({members,mailbox,execution,delivery});
  const marker=who=>'OPENCLAW-FANIN-'+runNumber+'-'+who+'-OK';
  if(runNumber>=19){
   const armed=await collectQaModelIntents({client,accountId,projectId,chatIds:[...chatIds]});
   const intake=await enqueueQaModelQuestions({client,mailbox,projectKey,accountId,projectId,chatIds,armed,runNumber});
   result.questionSource=intake.source;
   result.verifiedModelIntents=intake.count;
  }else{
   for(const from of actors.slice(0,2)){
    mailbox.send(projectKey,from,{recipient:'C',requestKey:'qa-question-'+from,type:'question',
     body:'QA fixture for sender '+from+'. Reply only with this marker: '+marker(from)});
   }
  }
  const queued=mailbox.inbox(projectKey,'C');
  ensure(queued.length===2&&new Set(queued.map(m=>m.sender)).size===2,'QA_QUESTIONS_NOT_DISTINCT');
  result.questionsQueued=2;onProgress(result);
  const answers=[];
  for(const m of queued){
   let step=null;
   for(let n=0;n<40;n++){
    [step]=await scheduler.tick(projectKey,{maxAttempts:1});
    if(step?.deliveryAttempted)break;
    if(step&&step.state!=='queued'&&step.state!=='cancelled')throw Error('QA_DELIVERY_NOT_AVAILABLE');
    await wait(500);
   }
   ensure(step?.deliveryAttempted&&step.messageId===m.id&&step.memberId==='C','QA_RECIPIENT_NOT_READY');
   const lane=execution.get(projectKey,step.executionId);
   result.jobReceipts++;onProgress(result);
   let reply=null,missing=0;
   for(let n=0;n<180&&!reply;n++){
    const evidence=await bridge.readEvidence(lane);
    if(evidence.state==='not_submitted')throw Error('QA_PROVIDER_NOT_SUBMITTED');
    if(evidence.state==='uncertain')throw Error('QA_PROVIDER_RESULT_UNCERTAIN');
    if(evidence.state==='scope_mismatch')throw Error('QA_PROVIDER_SCOPE_MISMATCH');
    if(evidence.state==='invalid_completion')throw Error('QA_PROVIDER_COMPLETION_INVALID');
    missing=evidence.state==='missing'?missing+1:0;
    if(missing>=10)throw Error('QA_PROVIDER_JOB_NOT_FOUND');
    reply=evidence.reply??null;
    if(!reply)await wait(500);
   }
   ensure(reply&&reply.sender==='C'&&reply.recipient===m.sender&&reply.replyTo===m.id,'QA_REPLY_SCOPE_UNVERIFIED');
   ensure(reply.text.trim()===marker(m.sender),'QA_REPLY_MARKER_MISMATCH');
   if(lane.state!=='settled')await delivery.reconcile(projectKey,lane.id);
   ensure(!execution.active(projectKey,'C'),'QA_RESPONSE_LANE_NOT_RELEASED');
   answers.push(reply);
   const model=reply.actualModelSlug;
   result.completed.push({recipient:reply.recipient,verified:true,
    reportedModel:model==='gpt-instant-fallback'?'instant_fallback':model?'reported_other':'not_reported'});
   onProgress(result);
  }
  result.serialDelivery=true;
  for(const reply of answers){
   mailbox.send(projectKey,reply.sender,{recipient:reply.recipient,replyTo:reply.replyTo,
    requestKey:'qa-answer-'+reply.recipient,type:'answer',body:reply.text});
  }
  result.repliesCorrelated=queued.every(m=>{
   const reply=mailbox.inbox(projectKey,m.sender);
   return reply.length===1&&reply[0].sender==='C'&&reply[0].reply_to===m.id&&reply[0].body.trim()===marker(m.sender);
  });
  ensure(result.repliesCorrelated,'QA_MAILBOX_ROUTING_MISMATCH');
  onProgress(result);
  return result;
 }finally{
  mailbox.close();execution.close();
 }
}
