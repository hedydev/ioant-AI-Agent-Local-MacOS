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


function parseIntent(text){
 expect(typeof text==='string'&&text.length<=300,'QA_MODEL_INTENT_FORMAT_INVALID');
 text=text.trim();
 // Some provider history serializes a text-only model reply in one escape
 // envelope. Strip only that exact envelope, then apply the same schema.
 if(text.startsWith('<escape>')&&text.endsWith('</escape>'))
  text=text.slice('<escape>'.length,-'</escape>'.length);
 let value;
 try{value=JSON.parse(text);}catch{
  // The exact next_step enum can be escaped by Markdown even in a JSON reply.
  // Do not unescape keys, nonces, or any other string value.
  const repaired=text.replace(/("question"\s*:\s*")next\\_step(")/g,'$1next_step$2');
  try{value=JSON.parse(repaired);}catch{throw Error('QA_MODEL_INTENT_FORMAT_INVALID');}
 }
 expect(value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===2&&
  Object.hasOwn(value,'question')&&Object.hasOwn(value,'nonce')&&uuid(value.nonce),'QA_MODEL_INTENT_FORMAT_INVALID');
 const question=value.question==='next\\_step'?'next_step':value.question;
 expect(typeof question==='string'&&Object.hasOwn(questions,question),'QA_MODEL_INTENT_FORMAT_INVALID');
 return {question,nonce:value.nonce};
}

// A failed pre-enqueue acceptance may recover the original source jobs, but
// only when the stored prompt digest proves the exact sender/nonce pair.
export function recoverQaModelArms({jobs,accountId,projectId,chatIds,promptDigest}={}){
 expect(Array.isArray(jobs)&&uuid(accountId)&&/^g-p-[a-f0-9]{32}$/.test(projectId??'')&&
  typeof promptDigest==='function'&&Array.isArray(chatIds)&&chatIds.length===3&&new Set(chatIds).size===3&&
  chatIds.every(uuid),'QA_MODEL_INTENT_SCOPE_INVALID');
 return actors.map((sender,i)=>{
  const candidates=jobs.filter(j=>j?.accountId===accountId&&j.projectId===projectId&&j.conversationId===chatIds[i]&&
   /^oc-qa-[a-f0-9-]{36}$/.test(j.requestId??'')&&j.submitted===true&&j.status==='complete'&&j.completionVerified===true);
  expect(candidates.length===1,'QA_SOURCE_RECOVERY_NOT_UNIQUE');
  const j=candidates[0],{nonce}=parseIntent(j.assistantText);
  expect(uuid(j.id)&&Number.isSafeInteger(j.createdAt)&&j.createdAt>0&&
   j.promptHash===promptDigest(qaIntentPrompt({sender,nonce})),'QA_SOURCE_PROMPT_UNVERIFIED');
  return {sender,nonce,requestId:j.requestId,jobId:j.id,armedAt:j.createdAt};
 });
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
  const v=parseIntent(job.assistantText);
  expect(v.nonce===a.nonce,'QA_MODEL_INTENT_FORMAT_INVALID');
  verified.push({sender,key:a.requestId,question:v.question});
 }
 for(const r of verified){
  const marker='OPENCLAW-FANIN-'+runNumber+'-'+r.sender+'-OK';
  mailbox.send(projectKey,r.sender,{recipient:'C',requestKey:'intent:'+r.key,type:'question',
    body:questions[r.question]+' QA fixture. Reply only with this marker: '+marker});
 }
 return {source:'verified_model_intents',count:verified.length};
}
