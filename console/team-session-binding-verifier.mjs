// The evidence adapter must authenticate the actual session, not echo request fields.
export function createTeamSessionBindingVerifier({members,resolveEvidence}={}){
 if(!members||typeof resolveEvidence!=='function')throw Error('session_verifier_dependencies_required');
 return async function verifyBinding(scope){
  const {projectKey,memberId,sessionKey,expectedGeneration,generation}=scope??{};
  if(![projectKey,memberId,sessionKey].every(v=>typeof v==='string'&&v.trim().length>0))return false;
  if(expectedGeneration!==undefined&&generation!==undefined)return false;
  const requestedGeneration=expectedGeneration!==undefined?expectedGeneration:generation;
  if(!Number.isSafeInteger(requestedGeneration)||requestedGeneration<0||(expectedGeneration!==undefined&&requestedGeneration===Number.MAX_SAFE_INTEGER))return false;
  let before;
  try{before=members.get(projectKey,memberId);}catch{return false;}
  if(!before)return false;
  const enrolling=expectedGeneration!==undefined;
  if(enrolling?(before.generation!==expectedGeneration||before.task_id!==null||(!['unbound','idle'].includes(before.state)&&!(before.state==='replacement_pending'&&members.hasIdleReplacement?.(projectKey,memberId,expectedGeneration)===true))):(before.generation!==generation||before.session_key!==sessionKey||!['idle','working','waiting'].includes(before.state)))return false;
  const targetGeneration=enrolling?expectedGeneration+1:generation;
  const evidence=await resolveEvidence({projectKey,memberId,sessionKey,generation:targetGeneration});
  if(evidence?.verified!==true||evidence.authorized!==true||evidence.projectKey!==projectKey||evidence.memberId!==memberId||evidence.sessionKey!==sessionKey||evidence.generation!==targetGeneration||evidence.shared!==false)return false;
  let after;
  try{after=members.get(projectKey,memberId);}catch{return false;}
  if(!after)return false;
  return after.generation===before.generation&&after.session_key===before.session_key&&after.state===before.state&&after.task_id===before.task_id;
 };
}
