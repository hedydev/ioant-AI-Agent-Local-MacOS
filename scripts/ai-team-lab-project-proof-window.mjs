// A single Mac Lab operation may ask for the same positive membership proof many times.
// Never cache account authorization, browser activity, jobs, POSTs, failures, or other projects.
export function createLabProjectProofWindow(client,{accountId,projectId,conversationIds,clock=Date.now,maxAgeMs=15000}){
 if(!Number.isSafeInteger(maxAgeMs)||maxAgeMs<1||maxAgeMs>15000)throw Error('LAB_INVALID_PROOF_WINDOW');
 const ids=new Set(conversationIds),positive=new Map();
 const counts={projectCatalogReads:0,projectCatalogReuses:0,projectPageReads:0,projectPageReuses:0};
 let phase=0;
 const invalidate=()=>{phase++;positive.clear();};
 async function observe(key,read,usable,metric){
  const found=positive.get(key);
  if(found&&clock()>=found.at&&clock()-found.at<maxAgeMs){
   counts[metric+'Reuses']++;return found.result;
  }
  positive.delete(key);
  const startedPhase=phase;
  counts[metric+'Reads']++;
  const result=await read();
  if(phase===startedPhase&&usable(result))positive.set(key,{result,at:clock()});
  return result;
 }
 const scoped=Object.freeze({...client,
  projects(id){
   if(id!==accountId)return client.projects(id);
   return observe('catalog',()=>client.projects(id),r=>Array.isArray(r?.projects)&&r.projects.some(p=>p?.id===projectId),'projectCatalog');
  },
  projectConversations(id,project,cursor){
   if(id!==accountId||project!==projectId||typeof cursor!=='string')return client.projectConversations(id,project,cursor);
   return observe('page:'+cursor,()=>client.projectConversations(id,project,cursor),
    r=>r?.projectId===projectId&&Array.isArray(r.conversations)&&r.conversations.some(c=>c?.projectId===projectId&&ids.has(c.id)),
    'projectPage');
  }
 });
 return {client:scoped,invalidate,metrics:()=>({...counts})};
}
