import {openProviderNodeLeases} from './team-provider-node-leases.mjs';

// Isolated planning capsule. This caller may reserve a test lease after
// read-only verification but gets no transport capable of sending a message.
export function createProviderRoutePilot({directory,stores,leaseFile,now=Date.now,registryProof=null}){
 if(!directory||typeof directory.resolveVerifiedBinding!=='function'||!stores||!leaseFile)
  throw Error('provider_route_pilot_missing_dependencies');
 if(registryProof!==null&&typeof registryProof?.verify!=='function')throw Error('invalid_registry_proof_client');
 const leases=openProviderNodeLeases(leaseFile,{now});
 return Object.freeze({
  async reserve({projectKey,memberId,expectedGeneration,requestId}){
   const pin=await directory.resolveVerifiedBinding(projectKey,memberId,expectedGeneration,stores);
   if(!pin)return {state:'binding_not_verified',readOnly:true};
   if(registryProof){
    const proof=await registryProof.verify(pin);
    if(!proof||proof.dispatchAuthorized!==false||proof.profileId!==pin.profileId||proof.projectId!==pin.providerProjectId||proof.conversationId!==pin.conversationId||!Number.isSafeInteger(proof.verifiedAt)||!Number.isSafeInteger(proof.expiresAt)||proof.verifiedAt>now()||proof.expiresAt-proof.verifiedAt!==15000||proof.expiresAt<=now())return {state:'registry_route_not_verified',readOnly:true};
    const current=await directory.resolveVerifiedBinding(projectKey,memberId,expectedGeneration,stores);
    const fields=['nodeId','projectKey','memberId','generation','accountId','profileId','providerProjectId','conversationId'];
    if(!current||fields.some(k=>current[k]!==pin[k])||proof.expiresAt<=now())return {state:'binding_not_verified',readOnly:true};
   }
   return {...leases.reserve({requestId,scope:pin}),readOnly:true};
  },
  inspect:leases.inspect,close:leases.close,
 });
}
