// The normal Team provider token can only read the administrator's existing
// fence. It has no way to create one or change a provider/admin permission.
export function createChatDockHandoffRevocation({client,scopes}){
 if(typeof client?.writeFenceStatus!=='function'||!Array.isArray(scopes))throw Error('chat_handoff_revocation_config_invalid');
 const byProject=new Map(scopes.map(s=>[s.projectKey,Object.freeze({...s})]));
 return async function verifyOldAccess({projectKey,memberId,sessionKey,generation,signoffId},stores){
  const cfg=byProject.get(projectKey);
  if(!cfg||!Number.isSafeInteger(generation)||generation<1||typeof signoffId!=='string'||!(/^[a-f0-9-]{36}$/.test(signoffId)))return false;
  function localClear(){
   const owner=stores.members.get(projectKey,memberId);
   if(owner?.generation!==generation||owner.session_key!==sessionKey||owner.state!=='idle'||owner.task_id||owner.dispatch_id||
    stores.execution.active(projectKey,memberId)||
    stores.dispatches.unsettled(projectKey).some(d=>d.member_id===memberId)||
    stores.workspaces.list(projectKey).some(w=>w.member_id===memberId&&w.generation===generation&&!['released','cancelled'].includes(w.state))||
    typeof stores.logical?.hasLiveEmployeeEnvironment!=='function'||
    stores.logical.hasLiveEmployeeEnvironment(projectKey,memberId,generation)||
    stores.grants.list(projectKey).some(g=>g.kind==='session'&&g.subject===memberId+':'+generation&&g.capabilities?.length))return false;
   const binding=stores.chatRegistry.get(projectKey,sessionKey),v=stores.chatRegistry.verification(projectKey,sessionKey);
   return binding?.member_id===memberId&&binding.generation===generation&&v?.generation===generation&&
    v.account_id===cfg.accountId&&stores.chatRegistry.listProjects().some(p=>p.project_key===projectKey&&p.provider_project_id===cfg.projectId);
  }
  try{
   if(!localClear())return false;
   const result=await client.writeFenceStatus(cfg.accountId,cfg.projectId,sessionKey);
   const f=result?.fence;
   if(f?.schema!==1||f.state!=='fenced'||f.accountId!==cfg.accountId||f.projectId!==cfg.projectId||
    f.conversationId!==sessionKey||f.generation!==generation||f.operationId!==signoffId||
    !Number.isSafeInteger(f.fencedAt)||f.fencedAt<1)return false;
   const admission=await client.activeJob(cfg.accountId,sessionKey);
   return localClear()&&!admission?.job&&!admission?.uncertainJob&&admission?.sendAdmission?.state==='unavailable'&&
    admission.sendAdmission.code==='CHAT_WRITE_FENCED';
  }catch{return false;}
 };
}
