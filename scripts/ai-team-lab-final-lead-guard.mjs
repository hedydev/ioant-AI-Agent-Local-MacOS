import {verifiedLabLeadContext} from './ai-team-lab-lead-draft.mjs';

// QA launcher only; the BrowserRuntime still owns model, target, busy and exact-text checks.
export function createFinalLeadDraftGuard({runtime,scope,digest,promptDigest,record=()=>{}}){
 const submit=runtime.submitMessage.bind(runtime);
 const refuse=code=>({submitted:false,code,error:code});
 return async (accountId,text,options={})=>{
  if(accountId!==scope.accountId||options.projectId!==scope.projectId||options.conversationId!==scope.conversationId||
     options.newConversation||options.attachmentsReady||options.expectedModelMode!=='instant'||
     options.expectedModelFamily!=='gpt-6.2-sol'||promptDigest(text)!==digest)
   return refuse('COMPOSER_TARGET_CHANGED');
  const args={...scope,digest};
  const before=await runtime.inspectIsolatedQaJobComposer(accountId,args);
  record({state:before});
  if(before==='known_unsent_draft'){
   const cleanup=await runtime.inspectIsolatedQaJobComposer(accountId,{...args,clearVerifiedDraft:true});
   record({state:before,cleanup});
   if(!['verified_qa_draft_cleared','empty'].includes(cleanup))return refuse('COMPOSER_DRAFT_PRESENT');
  }else if(before!=='empty')return refuse('COMPOSER_DRAFT_PRESENT');
  const boundary=await runtime.inspectIsolatedQaJobComposer(accountId,args);
  record({state:before,boundary});
  if(boundary!=='empty')return refuse('COMPOSER_DRAFT_PRESENT');
  return submit(accountId,text,options);
 };
}

export function installFinalLeadDraftGuard({identity,runtime,promptDigest,record}){
 const context=verifiedLabLeadContext(identity);
 if(context.state)throw Error('LAB_LEAD_OLD_DRAFT_EVIDENCE_UNVERIFIED');
 runtime.submitMessage=createFinalLeadDraftGuard({runtime,promptDigest,record,...context});
}
