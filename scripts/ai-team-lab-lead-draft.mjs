import {randomUUID} from 'node:crypto';
import {setTimeout as wait} from 'node:timers/promises';
import {lstatSync,readFileSync,realpathSync} from 'node:fs';
import {join} from 'node:path';
import {originalLeadRequestId,retryLeadRequestId,verifiedLeadNoSubmit} from './ai-team-lab-recover-lead.mjs';

export function verifiedLeadDraftDigest(jobs,scope){
 if(!Array.isArray(jobs))return null;
 const records=id=>jobs.filter(j=>j.requestId===id);
 const a=records(originalLeadRequestId),b=records(retryLeadRequestId);
 const [original]=a,[retry]=b;
 if(a.length!==1||b.length!==1||!verifiedLeadNoSubmit({job:original},scope)||
  retry.accountId!==scope.accountId||retry.projectId!==scope.projectId||retry.conversationId!==scope.conversationId||
  retry.status!=='error'||retry.errorCode!=='COMPOSER_DRAFT_PRESENT'||retry.submissionAttempted!==false||retry.submitted!==false||
  retry.completionVerified!==false||retry.userMessageId||retry.assistantMessageId||
  !/^[a-f0-9]{64}$/.test(original.promptHash??'')||retry.promptHash!==original.promptHash)return null;
 return original.promptHash;
}

export async function checkLeadDraftInPage(projectId,conversationId,digest,findComposer,readPlainParagraphs){
 const route=()=>{
  if(location.origin!=='https://chatgpt.com')return false;
  const groups=location.pathname.match(/^\/g\/(g-p-[a-f0-9]{32})(?:-[^/]+)?\/c\/([a-f0-9-]{36})$/i);
  return groups?.[1]===projectId&&groups?.[2]===conversationId;
 };
 const visible=el=>!!el&&el.isConnected===true&&!el.closest('[inert],[aria-hidden=true]')&&el.getClientRects().length>0;
 const stop='button[data-testid="stop-button"],button[data-testid*="stop" i],button[aria-label="Stop"],button[aria-label*="停止"]';
 const idle=()=>!Array.from(document.querySelectorAll(stop)).some(b=>visible(b)&&!b.disabled&&b.getAttribute('aria-disabled')!=='true');
 const normalize=v=>String(v??'').replace(/\r\n?/g,'\n').replace(/[\u2028\u2029]/g,'\n').replace(/\u00a0/g,' ').replace(/[\u200b-\u200d\u2060\ufeff]/g,'').trim();
 const read=editor=>[normalize(editor.tagName==='TEXTAREA'?editor.value:(editor.innerText||editor.textContent||'')),
  editor.tagName==='TEXTAREA'?null:readPlainParagraphs(editor)].filter(x=>x!==null).map(normalize);
 const hash=async v=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(v)))),
  x=>x.toString(16).padStart(2,'0')).join('');
 if(!route()||!idle())return {state:'target_not_idle'};
 const found=findComposer(document,visible),editor=found.input;
 if(found.ambiguous||!editor)return {state:'editor_unverified'};
 const before=read(editor);
 if(before.every(v=>!v))return {state:'empty'};
 const hashes=await Promise.all(before.map(hash));
 if(!hashes.includes(digest))return {state:'different_draft_preserved'};
 const unchanged=()=>route()&&idle()&&findComposer(document,visible).input===editor&&JSON.stringify(read(editor))===JSON.stringify(before);
 if(!unchanged())return {state:'editor_changed'};
 editor.focus();
 if(!unchanged()||document.activeElement!==editor)return {state:'editor_changed'};
 if(editor.tagName==='TEXTAREA')editor.setSelectionRange(0,editor.value.length);
 else{
  const selection=getSelection();if(!selection)return {state:'editor_unverified'};
  const range=document.createRange();range.selectNodeContents(editor);selection.removeAllRanges();selection.addRange(range);
 }
 if(!unchanged()||document.activeElement!==editor)return {state:'editor_changed'};
 if(!document.execCommand('delete',false,null))return {state:'clear_unconfirmed'};
 const after=findComposer(document,visible);
 return {state:route()&&after.input&&!after.ambiguous&&read(after.input).every(v=>!v)?'verified_qa_draft_cleared':'clear_unconfirmed'};
}

export function verifiedLabLeadContext(identity){
 const e=identity.employees.find(x=>x.actor==='C');
 if(e?.id!=='lab-lead'||e.generation!==1||identity.runtime.port!==38479)return {state:'scope_unverified'};
 const file=join(identity.runtime.dir,'provider-jobs.json'),s=lstatSync(file);
 if(!s.isFile()||s.isSymbolicLink()||realpathSync(file)!==file||s.uid!==process.getuid()||s.size>16*1024*1024)return {state:'ledger_unverified'};
 const scope={projectId:identity.providerProjectId,conversationId:e.conversationId,accountId:identity.accountId};
 const ledger=JSON.parse(readFileSync(file,'utf8'));
 const digest=verifiedLeadDraftDigest(ledger.jobs,scope);
 if(!digest)return {state:'original_draft_unverified'};
 return {e,scope,digest};
}

export async function clearVerifiedLeadDraft({identity,selectChat,server,findComposer,readPlainParagraphs}){
 const context=verifiedLabLeadContext(identity);
 if(context.state)return context;
 const {e,scope,digest}=context;
 if(!await selectChat(e))return {state:'target_not_idle'};
 return server.browserRuntime.runExclusive(scope.accountId,'lab-exact-draft-clear',async()=>{
  const busy=await server.browserRuntime.generationState(scope.accountId,scope.conversationId);
  const page=server.browserRuntime.sessions.get(scope.accountId);
  if(busy?.known!==true||busy.active!==false||!page?.cdp)return {state:'target_not_idle'};
  const script='('+checkLeadDraftInPage.toString()+')('+[
   JSON.stringify(scope.projectId),JSON.stringify(scope.conversationId),JSON.stringify(digest),
   '('+findComposer.toString()+')','('+readPlainParagraphs.toString()+')'
  ].join(',')+')';
  const result=await page.cdp.evaluate(script);
  const valid=['target_not_idle','editor_unverified','empty','different_draft_preserved','editor_changed','clear_unconfirmed','verified_qa_draft_cleared'];
  return {state:valid.includes(result?.state)?result.state:'clear_unconfirmed'};
 });
}

export async function inspectVerifiedLeadJobTab({identity,server,clearVerifiedDraft=false}){
 const context=verifiedLabLeadContext(identity);
 if(context.state)return context;
 const {scope,digest}=context,runtime=server.browserRuntime,job=randomUUID(),id=scope.accountId;
 return runtime.runExclusive(id,'lab-read-isolated-send-tab',async()=>{
  await runtime.assertIdleBeforeMutation(id);
  if(!await runtime.openProviderJob(id,job))return {state:'job_tab_unavailable'};
  try{
   return await runtime.onProviderJob(id,job,async()=>{
    await runtime.navigateConversation(id,'https://chatgpt.com/g/'+scope.projectId+'/c/'+scope.conversationId);
    await runtime.assertIdleBeforeMutation(id);
    const beforeModel=await runtime.inspectIsolatedQaJobComposer(id,{...scope,digest});
    const model=await runtime.modelMode(id,'instant','gpt-6.2-sol');
    const modelVerified=model?.verified===true&&model.selectedMode==='instant'&&model.familyVerified===true&&model.selectedFamily==='gpt-6.2-sol';
    if(!modelVerified)return {state:'model_unverified',beforeModel};
    const afterModel=await runtime.inspectIsolatedQaJobComposer(id,{...scope,digest});
    await wait(650);
    const settled=await runtime.inspectIsolatedQaJobComposer(id,{...scope,digest});
    const result={state:'inspected',beforeModel,afterModel,settled,modelVerified};
    if(!clearVerifiedDraft||settled!=='known_unsent_draft')return result;
    const cleanup=await runtime.inspectIsolatedQaJobComposer(id,{...scope,digest,clearVerifiedDraft:true});
    await wait(650);
    const verifiedAfterCleanup=await runtime.inspectIsolatedQaJobComposer(id,{...scope,digest});
    return {...result,cleanup,verifiedAfterCleanup};
   });
  }finally{await runtime.closeProviderJob(id,job);}
 });
}
