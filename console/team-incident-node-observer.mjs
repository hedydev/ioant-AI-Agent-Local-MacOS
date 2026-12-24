import {ordinaryProfileHealthId} from './team-ordinary-provider-health.mjs';

// Incident observation is read-only. A Bridge transport proof does not
// establish account identity, conversation membership, or permission to send.
export function createIncidentNodeObserver({members,scopeFor,nodeDirectory,ordinaryHealth,enabled,now=Date.now,onError=()=>{}}){
 const cursor=new Map();
 const legacy=s=>s.route!=='ordinary_chrome'&&s.route!=='ordinary_selection_required';
 const same=(project,s)=>{try{return JSON.stringify(scopeFor(project,s.memberId,s.generation))===JSON.stringify(s);}catch{return false;}};
 return async function observe(project){
  if(!await enabled(project))return {nodes:[],complete:true};
  const scopes=members(project).filter(m=>m.session_key&&['idle','working','waiting'].includes(m.state)).flatMap(m=>{
   try{const s=scopeFor(project,m.id,m.generation);return s?.projectKey===project&&s.memberId===m.id&&s.generation===m.generation&&s.writerNodeId?[structuredClone(s)]:[];}catch{return [];}
  });
  const old=scopes.filter(legacy),ordinary=scopes.filter(s=>s.route==='ordinary_chrome'&&s.ordinaryProfile?.nodeId===s.writerNodeId&&s.ordinaryProfile?.profileId===s.accountId);
  const nodes=[];let complete=true;
  if(old.length&&nodeDirectory){
   try{
    const snapshot=await nodeDirectory.snapshot();
    if(!await enabled(project))return {nodes:[],complete:true};
    for(const s of old){if(!same(project,s))continue;const n=snapshot?.nodes?.find(n=>n.id===s.writerNodeId);
     if(n)nodes.push({memberId:s.memberId,generation:s.generation,nodeId:n.id,state:n.state,kind:'provider_api'});
    }
   }catch(error){complete=false;onError(error);}
  }
  // Exactly one member-bound ordinary probe per sweep; rotate across members.
  // No probe for pending selections or an unbound creation-only Profile.
  if(ordinary.length&&typeof ordinaryHealth==='function'&&await enabled(project)){
   const next=(cursor.get(project)??0)%ordinary.length;const s=ordinary[next];cursor.set(project,(next+1)%ordinary.length);
   try{
    const rows=await ordinaryHealth({projectKey:project,projectId:s.projectId,scopes:[s],currentScope:scopeFor});
    if(!await enabled(project))return {nodes:[],complete:true};
    if(same(project,s)){
     const id=ordinaryProfileHealthId(s.ordinaryProfile),row=rows.find(r=>r.id===id&&r.transport==='chrome_bridge');
     const at=now();
     if(row&&Number.isSafeInteger(row.observedAt)&&at>=row.observedAt&&at-row.observedAt<=30000){
      const state=row.state==='unreachable'&&row.reason==='bridge_disconnected'?'disconnected':row.state==='account_unverified'&&row.reason==='bridge_connected_unverified'?'connected':null;
      if(state)nodes.push({memberId:s.memberId,generation:s.generation,nodeId:id,state,kind:'chrome_bridge'});
     }
    }
   }catch(error){complete=false;onError(error);}
  }
  return {nodes:await enabled(project)?nodes:[],complete};
 };
}
