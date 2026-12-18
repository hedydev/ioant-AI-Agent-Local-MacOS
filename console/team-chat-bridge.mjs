// Provider adapters must use supported, authorized communication mechanisms.
// A registered web Chat URL alone does not grant unattended invocation.
export function createTeamChatBridge({resolveSession,providers}={}){
 if(typeof resolveSession!=='function'||!(providers instanceof Map))throw new Error('bridge_dependencies_required');
 const resolve=async scope=>{
  const s=await resolveSession(scope);
  if(s?.verified!==true||s.projectKey!==scope.projectKey||s.memberId!==scope.memberId||s.generation!==scope.generation||typeof s.sessionId!=='string'||!s.sessionId)throw new Error('bridge_session_unverified');
  return {session:s,provider:providers.get(s.provider)};
 };
 const capability=async(s,p)=>{
  if(typeof p?.capabilities!=='function')return {mode:'manual',reason:'provider_adapter_unavailable'};
  const c=await p.capabilities(s);
  if(c?.authorized!==true||c.supported!==true||c.unattendedDispatch!==true||typeof p.send!=='function'||typeof p.verifyReceipt!=='function')return {mode:'manual',reason:'unattended_dispatch_unavailable'};
  return {mode:'automatic'};
 };
 return {
  async availability(scope){const {session,provider}=await resolve(scope);return capability(session,provider);},
  async send({scope,context,deliveryKey}){
   if(deliveryKey!==scope.dispatchId||typeof context?.digest!=='string'||!/^[a-f0-9]{64}$/.test(context.digest))throw new Error('bridge_delivery_invalid');
   const {session,provider}=await resolve(scope);
   if((await capability(session,provider)).mode!=='automatic')throw new Error('bridge_manual_delivery_required');
   const current=await resolve(scope);
   if(current.session.sessionId!==session.sessionId||current.session.provider!==session.provider||current.provider!==provider)throw Error('bridge_session_changed');
   return provider.send({session:current.session,scope,context,deliveryKey});
  },
  async verifyAck(scope,receipt){
   const {session,provider}=await resolve(scope);
   if(typeof provider?.verifyReceipt!=='function'||receipt?.deliveryKey!==scope.dispatchId||receipt?.sessionId!==session.sessionId||receipt?.generation!==scope.generation)return false;
   if(await provider.verifyReceipt({session,scope,receipt})!==true)return false;
   const current=await resolve(scope);
   return current.session.sessionId===session.sessionId&&current.session.provider===session.provider&&current.provider===provider;
  }
 };
}
