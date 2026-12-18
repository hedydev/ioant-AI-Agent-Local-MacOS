export function inspectTeamReadiness({adapters,providers,policy,responseEnabled,messageEnabled}={}){
 const checks=[
 ['session_binding',typeof adapters?.verifyBinding==='function'],
 ['provider_registered',providers instanceof Map&&providers.size>0],
 ['response_verification',responseEnabled===true],
 ['message_delivery',messageEnabled===true],
 ['onboarding_required',policy?.requireOnboarding===true],
 ['project_authorized',policy?.authorized===true]
 ].map(([id,configured])=>({id,configured}));
 return {checks,configurationReady:checks.every(c=>c.configured),liveVerified:false};
}
