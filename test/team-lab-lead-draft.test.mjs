import assert from 'node:assert/strict';
import test from 'node:test';
import {runInNewContext} from 'node:vm';
import {createHash,webcrypto} from 'node:crypto';
import {checkLeadDraftInPage,verifiedLeadDraftDigest} from '../scripts/ai-team-lab-lead-draft.mjs';
import {originalLeadRequestId as original,retryLeadRequestId as retry} from '../scripts/ai-team-lab-recover-lead.mjs';
const projectId='g-p-6b260dd29e9c8191a13dafca05703fcf',conversationId='6b260fb6-0620-83ec-874e-37112b7503e9';
const scope={accountId:'scope',projectId,conversationId};
const body='Only this QA draft\nPacket: {}',digest=createHash('sha256').update(JSON.stringify(body)).digest('hex');
const before={...scope,id:'one',requestId:original,status:'error',errorCode:'COMPOSER_TEXT_MISMATCH',submitted:false,
 submissionAttempted:false,completionVerified:false,promptHash:digest};
const after={...before,id:'two',requestId:retry,errorCode:'COMPOSER_DRAFT_PRESENT'};
test('both exact non-submissions must match one prompt digest',()=>{
 assert.equal(verifiedLeadDraftDigest([before,after],scope),digest);
 for(const patch of [{submitted:true},{conversationId:'different'},{promptHash:'a'.repeat(64)},{submissionAttempted:true}]){
  assert.equal(verifiedLeadDraftDigest([before,{...after,...patch}],scope),null);
 }
 assert.equal(verifiedLeadDraftDigest([before,after,after],scope),null);
});
function simulate({value=body,project=projectId,onFocus,busy=false}={}){
 let deletes=0;const editor={tagName:'TEXTAREA',value,isConnected:true,closest:()=>null,getClientRects:()=>[{}],
   focus(){if(onFocus)this.value=onFocus;},setSelectionRange(){}};
 const doc={activeElement:editor,querySelectorAll:()=>busy?[{...editor,disabled:false,getAttribute:()=>null}]:[],
  execCommand(name){assert.equal(name,'delete');deletes++;editor.value='';return true;}};
 const constructor=runInNewContext('('+checkLeadDraftInPage.toString()+')',
  {document:doc,crypto:webcrypto,TextEncoder,location:{origin:'https://chatgpt.com',pathname:'/g/'+project+'-lab/c/'+conversationId}});
 return {run:()=>constructor(projectId,conversationId,digest,()=>({input:editor,ambiguous:false}),()=>null),deletes:()=>deletes};
}
test('clears one exact draft, never deletes changed content, another route, or a busy composer',async()=>{
 for(const [opts,expected] of [[{},'verified_qa_draft_cleared'],[{value:''},'empty'],
  [{value:body+' different'},'different_draft_preserved'],[{onFocus:'owner text'},'editor_changed'],
  [{project:'g-p-'+'a'.repeat(32)},'target_not_idle'],[{busy:true},'target_not_idle']]){
  const x=simulate(opts);assert.equal((await x.run()).state,expected);
  assert.equal(x.deletes(),expected==='verified_qa_draft_cleared'?1:0);
 }
});
