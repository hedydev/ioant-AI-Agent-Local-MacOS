// Read-only enrollment readiness. Never grants MCP credentials.
export function inspectEnrollmentReadiness({member,chat,observation,now=Date.now(),maxAgeMs=300000,transportAvailable=false}={}){
 const result=(state)=>({state,canActivate:false});
 if(!member||member.state!=='unbound'||member.session_key||member.task_id!==null)return result('employee_not_unbound');
 if(!chat||chat.member_id!==member.id||chat.project_key!==member.project_key||chat.generation!==member.generation+1)return result('enrollment_missing_or_stale');
 if(!observation||observation.chat_id!==chat.chat_id||observation.generation!==chat.generation||!Number.isSafeInteger(observation.verified_at)||observation.verified_at>now||now-observation.verified_at>maxAgeMs)return result('fresh_provider_verification_required');
 if(!transportAvailable)return result('authenticated_transport_unavailable');
 return result('independent_transport_verification_required');
}
