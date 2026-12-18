// Pure health classifier. Timestamps are trusted scheduler observations,
// not timestamps supplied by a Chat. No dispatch or replacement side effects.
const providerStates=new Set(['context_exhausted','usage_limited','disconnected','unavailable']);
export function classifyMemberHealth({member,observation={},now=Date.now(),warnAfterMs=120000,escalateAfterMs=600000}={}){
 if(!member||!Number.isSafeInteger(now)||!Number.isSafeInteger(warnAfterMs)||!Number.isSafeInteger(escalateAfterMs)||warnAfterMs<1||escalateAfterMs<=warnAfterMs)throw new Error('invalid_health_input');
 const current=observation.generation===member.generation;
 const base={projectKey:member.project_key,memberId:member.id,generation:member.generation,checkedAt:now};
 const result=(state,evidence,notify=false,freezeDispatch=false,extra={})=>({...base,state,evidence,notify,freezeDispatch,...extra});
 if(member.state==='replacement_pending')return result('replacement_pending','scheduler',false,true);
 if(!member.session_key)return result('unbound','scheduler',false,true);
 if(current&&providerStates.has(observation.providerState)&&observation.providerVerified===true)
  return result(observation.providerState,'provider_reported',true,true);
 if(member.state==='idle')return result('idle','scheduler');
 if(member.state!=='working')return result('unknown','scheduler',true,true);
 const validTime=v=>Number.isSafeInteger(v)&&v>=0&&v<=now;
 const timestamps=[member.updated_at,...(current?[observation.lastProgressAt,observation.lastResponseAt,observation.dispatchAcknowledgedAt]:[])].filter(validTime);
 if(!timestamps.length)return result('unknown','missing_observation',true,true);
 const lastActivityAt=Math.max(...timestamps),silenceMs=now-lastActivityAt;
 if(silenceMs>=escalateAfterMs)return result('unresponsive','inferred_timeout',true,true,{lastActivityAt,silenceMs});
 if(silenceMs>=warnAfterMs)return result('slow','inferred_timeout',true,false,{lastActivityAt,silenceMs});
 return result('working','scheduler_observation',false,false,{lastActivityAt,silenceMs});
}
