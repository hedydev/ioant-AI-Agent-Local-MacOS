import {createHash} from 'node:crypto';
export const ordinaryProfileHealthId=p=>'ordinary-'+createHash('sha256').update(JSON.stringify([p.nodeId,p.profileId])).digest('hex').slice(0,16);

// This is display-only. A transport observation never grants an account or
// dispatch proof. Use the existing exact scoped registry consumer, not admin API.
export function createOrdinaryProviderHealth({config,now=Date.now,cacheMs=15000,maxProfiles=8,maxProbes=2}={}){
 const cache=new Map();
 return async function read({projectKey,projectId,scopes=[],currentScope=()=>null}={}){
  if(!config||!projectId)return [];
  const candidates=new Map();
  const add=(profile,scope=null)=>{
   if(!profile||typeof profile.profileId!=='string'||typeof profile.nodeId!=='string'||typeof profile.profileLabel!=='string'||typeof profile.nodeLabel!=='string')return;
   const key=JSON.stringify([profile.nodeId,profile.profileId]);
   if(candidates.size>=maxProfiles&&!candidates.has(key))return;
   const prior=candidates.get(key);if(prior?.scope)return;
   candidates.set(key,{profile,scope});
  };
  for(const s of scopes)if(s?.projectKey===projectKey&&s.projectId===projectId&&s.route==='ordinary_chrome'&&s.ordinaryProfile?.profileId===s.accountId&&s.ordinaryProfile?.nodeId===s.writerNodeId&&s.conversationId)add(s.ordinaryProfile,s);
  for(const p of config.creationOptions?.(projectKey,projectId)??[])add(p);
  const pinFor=(p,s)=>({nodeId:p.nodeId,profileId:p.profileId,accountId:s.accountId,providerProjectId:s.projectId,conversationId:s.conversationId});
  const keyFor=(p,s)=>JSON.stringify([projectKey,s.memberId,s.generation,pinFor(p,s)]);
  const at=now();const due=[...candidates.values()].filter(x=>x.scope).map(x=>keyFor(x.profile,x.scope)).filter(key=>{const c=cache.get(key);return !c||at<c.at||at-c.at>=cacheMs;});
  due.sort((a,b)=>(cache.get(a)?.at??Number.MIN_SAFE_INTEGER)-(cache.get(b)?.at??Number.MIN_SAFE_INTEGER));
  const freshKeys=new Set(due.slice(0,maxProbes));
  // Sequential and at most two new reads per refresh: the registry serializes
  // proofs. Unobserved or stale profiles stay unknown; oldest scopes go first.
  const results=[];
  for(const {profile:p,scope:s} of candidates.values()){
   const row={id:ordinaryProfileHealthId(p),label:p.nodeLabel+' · '+p.profileLabel,transport:'chrome_bridge',state:'unknown',reason:'bridge_not_observed'};
   if(s&&typeof config.registryProof?.inspectBridge==='function'){
    const pin=pinFor(p,s);
    const key=keyFor(p,s);let c=cache.get(key);const at=now();
    if(freshKeys.has(key)&&(!c||at<c.at||at-c.at>=cacheMs)){
     const promise=Promise.resolve().then(()=>config.registryProof.inspectBridge(pin)).catch(()=>null);c={at,promise};cache.set(key,c);if(cache.size>80)cache.delete(cache.keys().next().value);
    }
    const proof=c&&now()>=c.at?await c.promise:null;let fresh=null;try{fresh=currentScope(projectKey,s.memberId,s.generation);}catch{}
    if(fresh&&fresh.projectKey===projectKey&&fresh.memberId===s.memberId&&fresh.route===s.route&&fresh.writerNodeId===s.writerNodeId&&fresh.accountId===s.accountId&&fresh.projectId===s.projectId&&fresh.conversationId===s.conversationId&&fresh.ordinaryProfile?.profileId===p.profileId&&fresh.generation===s.generation&&proof?.mode==='bridge_observation'&&proof.profileId===pin.profileId&&proof.projectId===pin.providerProjectId&&proof.conversationId===pin.conversationId&&proof.accountVerified===false&&proof.dispatchAuthorized===false&&Number.isSafeInteger(proof.observedAt)&&now()>=proof.observedAt&&now()-proof.observedAt<=30000){
     if(proof.transportConnected===true){row.state='account_unverified';row.reason='bridge_connected_unverified';}
     else if(proof.transportConnected===false){row.state='unreachable';row.reason='bridge_disconnected';}
     row.observedAt=proof.observedAt;
    }
   }
   results.push(row);
  }
  return results;
 };
}
