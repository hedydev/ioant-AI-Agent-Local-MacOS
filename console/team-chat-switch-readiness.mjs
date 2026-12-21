// Mirrors the existing idle replacement ladder: freeze/detach at g+1,
// then bind the initialized replacement at g+2. No mutations in this module.
export const replacementTargetGeneration=old=>Number.isSafeInteger(old)&&old>=1&&old<=Number.MAX_SAFE_INTEGER-2?old+2:null;
export function assessChatSwitchReadiness({source,generation,signoff,policy,hasRevocationVerifier,
 oldAccess,oldActivity,newActivity,localWork,memberState,scopeFresh=true}){
 const targetGeneration=replacementTargetGeneration(generation);
 const checks={
  scope:scopeFresh&&source===true&&targetGeneration!==null?'verified':'changed',
  signoff:signoff===true?'verified':'missing',
  localWork:localWork===true&&memberState==='idle'?'clear':'unresolved',
  oldChat:oldActivity==='idle'?'idle':oldActivity==='busy'?'busy':'unknown',
  newChat:newActivity==='idle'?'idle':newActivity==='busy'?'busy':'unknown',
  oldAccess:hasRevocationVerifier!==true?'verifier_missing':oldAccess===true?'revoked':oldAccess===false?'not_revoked':'unverified',
  policy:policy===true?'enabled':'disabled',
 };
 const expected={scope:'verified',signoff:'verified',localWork:'clear',oldChat:'idle',newChat:'idle',oldAccess:'revoked',policy:'enabled'};
 const blockers=Object.keys(expected).filter(k=>checks[k]!==expected[k]);
 return {state:blockers.length?'blocked':'ready_for_operator_review',targetGeneration,checks,blockers,
  bindingChanged:false,taskTransferred:false,dispatched:false};
}
