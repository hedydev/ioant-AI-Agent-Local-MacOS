// A model reply is data, never an MCP call. Only these isolated QA fixtures
// can become mailbox messages, and sender identity comes from provider evidence.
const uuid=s=>typeof s==='string'&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(s);
const actors=['A','B'];
const questions=Object.freeze({
 status:'What is the QA status?',
 next_step:'What is the next QA step?'
});
const expect=(ok,code)=>{if(!ok)throw Error(code);};

export function qaIntentPrompt({sender,nonce}){
 expect(actors.includes(sender)&&uuid(nonce),'QA_MODEL_INTENT_SCOPE_INVALID');
 return 'OpenClaw isolated QA employee '+sender+'. Choose one question for QA lead C: status or next_step. Return only a JSON object with exactly two keys: question and nonce. Set nonce to '+nonce+'. No Markdown, sender, recipient, executable code, or other fields.';
}

export async function enqueueQaModelQuestions({client,mailbox,projectKey,accountId,projectId,chatIds,armed,runNumber=19}={}){
 expect(typeof client?.jobByRequest==='function'&&typeof mailbox?.send==='function'&&projectKey==='isolated-qa'&&
  uuid(accountId)&&/^g-p-[0-9a-f]{32}$/.test(projectId??'')&&Array.isArray(chatIds)&&chatIds.length===3&&
  chatIds.every(uuid)&&new Set(chatIds).size===3&&Array.isArray(armed)&&armed.length===2&&
  Number.isSafeInteger(runNumber)&&runNumber>=19&&runNumber<=99,'QA_MODEL_INTENT_SCOPE_INVALID');
 const ids=new Set(),requests=new Set(),nonces=new Set();
 const verified=[];
 for(const [i,sender] of actors.entries()){
  const a=armed[i];
  expect(a?.sender===sender&&uuid(a.jobId)&&uuid(a.nonce)&&
    /^oc-qa-[a-f0-9-]{36}$/.test(a.requestId??'')&&Number.isSafeInteger(a.armedAt)&&a.armedAt>0&&
    !ids.has(a.jobId)&&!requests.has(a.requestId)&&!nonces.has(a.nonce),'QA_MODEL_INTENT_ARM_INVALID');
  ids.add(a.jobId);requests.add(a.requestId);nonces.add(a.nonce);
  const {job}=await client.jobByRequest(accountId,a.requestId);
  expect(job?.accountId===accountId&&job.projectId===projectId&&job.conversationId===chatIds[i]&&job.id===a.jobId&&
    job.requestId===a.requestId&&Number.isSafeInteger(job.createdAt)&&job.createdAt>=a.armedAt&&
    job.submitted===true&&job.status==='complete'&&job.completionVerified===true&&
    typeof job.userMessageId==='string'&&!!job.userMessageId&&typeof job.assistantMessageId==='string'&&
    !!job.assistantMessageId&&job.assistantMessageId!==job.userMessageId&&job.model?.requestedMode==='instant'&&
    job.model?.verified===true,'QA_MODEL_INTENT_JOB_UNVERIFIED');
  expect(typeof job.assistantText==='string'&&job.assistantText.length<=300,'QA_MODEL_INTENT_FORMAT_INVALID');
  let v;
  try{v=JSON.parse(job.assistantText);}catch{throw Error('QA_MODEL_INTENT_FORMAT_INVALID');}
  expect(v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===2&&Object.hasOwn(v,'question')&&
   Object.hasOwn(v,'nonce')&&v.nonce===a.nonce&&typeof v.question==='string'&&Object.hasOwn(questions,v.question),
   'QA_MODEL_INTENT_FORMAT_INVALID');
  verified.push({sender,key:a.requestId,question:v.question});
 }
 for(const r of verified){
  const marker='OPENCLAW-FANIN-'+runNumber+'-'+r.sender+'-OK';
  mailbox.send(projectKey,r.sender,{recipient:'C',requestKey:'intent:'+r.key,type:'question',
    body:questions[r.question]+' QA fixture. Reply only with this marker: '+marker});
 }
 return {source:'verified_model_intents',count:verified.length};
}
