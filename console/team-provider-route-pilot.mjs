import {openProviderNodeLeases} from './team-provider-node-leases.mjs';

// Isolated planning capsule. This caller may reserve a test lease after
// read-only verification but gets no transport capable of sending a message.
export function createProviderRoutePilot({directory,stores,leaseFile,now}){
 if(!directory||typeof directory.resolveVerifiedBinding!=='function'||!stores||!leaseFile)
  throw Error('provider_route_pilot_missing_dependencies');
 const leases=openProviderNodeLeases(leaseFile,{now});
 return Object.freeze({
  async reserve({projectKey,memberId,expectedGeneration,requestId}){
   const pin=await directory.resolveVerifiedBinding(projectKey,memberId,expectedGeneration,stores);
   if(!pin)return {state:'binding_not_verified',readOnly:true};
   return {...leases.reserve({requestId,scope:pin}),readOnly:true};
  },
  inspect:leases.inspect,close:leases.close,
 });
}
