// Transport must be supplied by an authorized provider integration.
// This adapter does not automate a consumer ChatGPT webpage.
export function createTeamProviderAdapter({transport}={}){
 if(!transport||!['describeSession','submit','inspectDelivery'].every(k=>typeof transport[k]==='function'))throw Error('provider_transport_required');
 const matches=(s,e)=>e?.verified===true&&e.authorized===true&&e.sessionId===s.sessionId&&e.projectKey===s.projectKey&&e.memberId===s.memberId&&e.generation===s.generation;
 async function capabilities(session){
  const e=await transport.describeSession(session);
  const authorized=matches(session,e)&&e.shared===false;
  return {authorized,supported:authorized&&e.supported===true,unattendedDispatch:authorized&&e.supported===true&&e.unattendedDispatch===true};
 }
 async function inspect(session,scope,receipt){
  if(receipt?.sessionId!==session.sessionId||receipt?.generation!==scope.generation||receipt?.deliveryKey!==scope.dispatchId)return null;
  const e=await transport.inspectDelivery({session,deliveryKey:receipt.deliveryKey});
  return matches(session,e)&&e.deliveryKey===receipt.deliveryKey?e:null;
 }
 return {
  capabilities,
  async send({session,scope,context,deliveryKey}){
   const c=await capabilities(session);
   if(!c.unattendedDispatch||deliveryKey!==scope.dispatchId||session.projectKey!==scope.projectKey||session.memberId!==scope.memberId||session.generation!==scope.generation)throw Error('provider_dispatch_denied');
   const receipt=await transport.submit({session,deliveryKey,context});
   if(receipt?.deliveryKey!==deliveryKey||receipt?.sessionId!==session.sessionId||receipt?.generation!==scope.generation)throw Error('provider_receipt_mismatch');
   return receipt;
  },
  async verifyReceipt({session,scope,receipt}){return (await inspect(session,scope,receipt))?.accepted===true;},
  async verifyCompletion({session,scope,receipt}){const e=await inspect(session,scope,receipt);return e?.accepted===true&&e.responseState==='completed';}
 };
}
