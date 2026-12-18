// A trusted integration supplies these operations. No implicit browser fallback.
export function createTeamProviderTransport({integration}={}){
 const methods=['describeSession','submit','inspectDelivery'];
 if(!integration||!methods.every(k=>typeof integration[k]==='function'))throw Error('authorized_provider_integration_required');
 const sessionValid=s=>s&&['sessionId','projectKey','memberId'].every(k=>typeof s[k]==='string'&&s[k].length>0&&s[k].length<=256)&&Number.isSafeInteger(s.generation)&&s.generation>0;
 const keyValid=k=>typeof k==='string'&&/^[a-zA-Z0-9_.:-]{1,128}$/.test(k);
 const validate=(s,k)=>{if(!sessionValid(s)||k!==undefined&&!keyValid(k))throw Error('invalid_provider_transport_scope');};
 const bounded=e=>{if(!e||typeof e!=='object'||Array.isArray(e)||Buffer.byteLength(JSON.stringify(e))>65536)throw Error('invalid_provider_transport_response');return e;};
 return {
  async describeSession(session){validate(session);return bounded(await integration.describeSession({session}));},
  async submit({session,deliveryKey,context}){validate(session,deliveryKey);if(!context||Buffer.byteLength(JSON.stringify(context))>262144)throw Error('invalid_provider_context');return bounded(await integration.submit({session,deliveryKey,context}));},
  async inspectDelivery({session,deliveryKey}){validate(session,deliveryKey);return bounded(await integration.inspectDelivery({session,deliveryKey}));}
 };
}
