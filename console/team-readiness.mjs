export function inspectTeamReadiness({adapters,providers,policy,responseEnabled,messageEnabled}={}){
 const checks=[
 ['session_binding',typeof adapters?.resolveSessionEvidence==='function'],
 ['provider_registered',providers instanceof Map&&[...providers.values()].some(p=>['capabilities','send','verifyReceipt'].every(k=>typeof p?.[k]==='function'))],
 ['response_verification',responseEnabled===true],
 ['message_delivery',messageEnabled===true],
 ['onboarding_required',policy?.requireOnboarding===true],
 ['project_authorized',policy?.authorized===true]
 ].map(([id,configured])=>({id,configured}));
 return {checks,configurationReady:checks.every(c=>c.configured),liveVerified:false};
}
