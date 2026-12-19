// This contract formats and validates QA evidence. It does not grant tools or release.
import {evaluateQaMaterials,validQaMaterials} from './team-qa-materials.mjs';

export const qaHandoffRequirements=Object.freeze([
 'Exact candidate commit and build ID',
 'Environment, setup and preview access',
 'Agreed acceptance cases and affected regression scope',
 'Developer self-check receipts kept separate from QA',
 'Known risks, untested areas and owner for fixes'
]);
export const qaReviewStatuses=Object.freeze(['passed','failed','not_run','blocked']);
const bounded=(x,n)=>typeof x==='string'&&x.trim().length>0&&x.length<=n;
const commit=x=>typeof x==='string'&&/^[a-f0-9]{40,64}$/.test(x);
const id=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(x);
const caseId=x=>id(x);
const sameBuild=(a,b)=>a?.commit===b?.commit&&a?.buildId===b?.buildId;

export function validateQaHandoff(input){
 if(!id(input?.projectKey)||!id(input?.handoffId)||!commit(input?.candidate?.commit)||
    !bounded(input.candidate.buildId,160)||!bounded(input.environment,1000)||!bounded(input.runInstructions,3000)||
    !Array.isArray(input.authorIds)||!input.authorIds.length||input.authorIds.length>20||
    !input.authorIds.every(id)||new Set(input.authorIds).size!==input.authorIds.length||
    !Array.isArray(input.requiredCases)||!input.requiredCases.length||input.requiredCases.length>100||
    !input.requiredCases.every(x=>caseId(x?.id)&&bounded(x.scenario,1000))||
    new Set(input.requiredCases.map(x=>x.id)).size!==input.requiredCases.length||
    !Array.isArray(input.developerEvidence)||input.developerEvidence.length>100||
    !input.developerEvidence.every(x=>id(x?.authorId)&&input.authorIds.includes(x.authorId)&&sameBuild(x.candidate,input.candidate)&&
      bounded(x.check,1000)&&qaReviewStatuses.includes(x.status)&&bounded(x.evidence,1000))||
    !Array.isArray(input.knownGaps)||input.knownGaps.length>100||!input.knownGaps.every(x=>bounded(x,1000))||
    (input.requiredMaterials!==undefined&&!validQaMaterials(input.requiredMaterials)))
  throw Error('qa_handoff_invalid');
 return input;
}

export function evaluateIndependentQa(handoff,{verifiedQa,receipt,trustedFileReads}={}){
 validateQaHandoff(handoff);
 const outsideAuthor=verifiedQa?.verified===true&&verifiedQa.role==='qa'&&verifiedQa.projectKey===handoff.projectKey&&
    id(verifiedQa.memberId)&&Number.isSafeInteger(verifiedQa.generation)&&verifiedQa.generation>=1&&
    !handoff.authorIds.includes(verifiedQa.memberId);
 if(!outsideAuthor)return {state:'not_independent',releaseAuthorized:false};
 if(receipt?.handoffId!==handoff.handoffId||receipt?.projectKey!==handoff.projectKey||receipt?.memberId!==verifiedQa.memberId||
    receipt?.generation!==verifiedQa.generation||!sameBuild(receipt.candidate,handoff.candidate)||
    !bounded(receipt.environment,1000)||!Array.isArray(receipt.cases)||receipt.cases.length>100)
  return {state:'evidence_unverified',releaseAuthorized:false};
 const expected=new Set(handoff.requiredCases.map(x=>x.id)),found=new Map();
 for(const row of receipt.cases){
  if(!expected.has(row?.id)||found.has(row.id)||!qaReviewStatuses.includes(row.status)||
      !bounded(row.evidence,1000)||(row.status==='failed'&&!bounded(row.reproduction,2200)))
   return {state:'evidence_unverified',releaseAuthorized:false};
  found.set(row.id,row);
 }
 const counts={passed:0,failed:0,not_run:0,blocked:0};
 for(const id of expected)counts[found.get(id)?.status??'not_run']++;
 const materials=evaluateQaMaterials(handoff,verifiedQa,trustedFileReads);
 const incomplete=counts.not_run||counts.blocked||materials.some(m=>m.state!=='verified_read');
 return {state:counts.failed?'failed':incomplete?'incomplete':'verified_qa_pass',counts,releaseAuthorized:false,
  ...(materials.length?{materials}:{})};
}
