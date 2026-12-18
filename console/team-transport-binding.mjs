// Construct only in a trusted transport bootstrap, never from MCP arguments.
export function createTeamTransportBinding({identity,verifyBinding,projectKey}={}){
 if(typeof verifyBinding!=='function'||identity?.projectKey!==projectKey||typeof projectKey!=='string'||!projectKey||typeof identity.memberId!=='string'||!identity.memberId||typeof identity.sessionKey!=='string'||!identity.sessionKey||!Number.isSafeInteger(identity.generation)||identity.generation<1)throw Error('invalid_team_transport_binding');
 const pinned=Object.freeze({projectKey,memberId:identity.memberId,sessionKey:identity.sessionKey,generation:identity.generation});
 const principal=Object.freeze({});
 return {
  async resolvePrincipal(context){
   if(context?.route?.shared!==false||context?.binding?.projectKey!==projectKey)return null;
   if(await verifyBinding(pinned)!==true)return null;
   return principal;
  },
  async resolveIdentity(candidate){
   if(candidate!==principal||await verifyBinding(pinned)!==true)return null;
   return {...pinned,verified:true};
  }
 };
}
