export function createTeamRecipientVerifier({members,resolveRecipient}={}){
 if(!members||typeof resolveRecipient!=='function')throw Error('recipient_verifier_dependencies_required');
 return async (projectKey,memberId)=>{
  const before=members.get(projectKey,memberId);
  if(!before.session_key||!['idle','working','waiting'].includes(before.state))return null;
  const evidence=await resolveRecipient(projectKey,memberId);
  const after=members.get(projectKey,memberId);
  if(after.generation!==before.generation||after.session_key!==before.session_key||after.state!==before.state)return null;
  if(evidence?.verified!==true||evidence.projectKey!==projectKey||evidence.id!==memberId||evidence.generation!==before.generation||evidence.sessionKey!==before.session_key||evidence.responseIdle!==true)return null;
  return {verified:true,projectKey,id:memberId,generation:before.generation,state:before.state,responseIdle:true};
 };
}
