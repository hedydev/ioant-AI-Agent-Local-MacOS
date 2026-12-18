// resolveIdentity must authenticate transport independently of supplied tool arguments.
export function createTeamSessionVerifier({members,resolveIdentity}={}){
 if(!members||typeof resolveIdentity!=='function')throw Error('session_verifier_dependencies_required');
 return async(principal,scope)=>{
  const identity=await resolveIdentity(principal);
  if(identity?.verified!==true||identity.projectKey!==scope.projectKey||identity.memberId!==scope.memberId||identity.generation!==scope.generation||typeof identity.sessionKey!=='string'||!identity.sessionKey)return false;
  const m=members.get(scope.projectKey,scope.memberId);
  return !!m&&m.generation===scope.generation&&m.session_key===identity.sessionKey&&m.state==='working';
 };
}
