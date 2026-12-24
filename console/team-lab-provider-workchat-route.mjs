// Only exact Lab chat selections; no automatic dispatch or failover.
export function createLabProviderWorkChatRoute({selection,directory,leases,operator=false,allowScope=()=>true}){
 const same=(a,b)=>a&&b&&a.nodeId===b.nodeId&&a.revision===b.revision&&a.projectId===b.projectId&&a.conversationId===b.conversationId;
 function chosen(s,write=false){
  if((!operator&&s.projectKey!=='ai-team-lab')||!allowScope(s))return null;
  const pin=selection.pin(s.projectKey,s.memberId,s.generation);
  if(!pin||pin.projectId!==s.projectId||pin.conversationId!==s.conversationId)return null;
  const t=directory.workChatTransport(pin.nodeId,pin.projectId,pin.conversationId,write,operator);
  return t?{...t,pin}:null;
 }
 return {
  available(s){return !!chosen(s);},
  async prepare(s,requestId){
   const target=chosen(s,true);if(!target)throw Error('pilot_node_not_selected');
   return {client:target.client,accountId:target.accountId,nodeId:target.pin.nodeId,
    start(){
     if(!allowScope(s)||!same(target.pin,selection.pin(s.projectKey,s.memberId,s.generation)))throw Error('pilot_node_selection_changed');
     const scope={projectKey:s.projectKey,memberId:s.memberId,generation:s.generation,nodeId:target.pin.nodeId,accountId:target.accountId,
      profileId:target.profileId,providerProjectId:s.projectId,conversationId:s.conversationId};
     const lease=leases.reserve({requestId,scope});
     if(lease.state!=='reserved')throw Error('pilot_node_chat_already_claimed');
     leases.markStarting(requestId,lease.lease.leaseId);
    },
    markUncertain(){const x=leases.inspect(requestId);if(x?.state==='started')leases.markUncertain(requestId,x.leaseId);}
   };
  },
  original(s,requestId){
   const x=leases.inspect(requestId);
   if(!x||x.transport!=='cdp'||!['started','needs_reconciliation','settled'].includes(x.state))return null;
   const p=x.scope;
   if(p.projectKey!==s.projectKey||p.memberId!==s.memberId||p.generation!==s.generation||p.providerProjectId!==s.projectId||p.conversationId!==s.conversationId)return null;
   const t=directory.workChatTransport(p.nodeId,p.providerProjectId,p.conversationId,false,operator);
   if(!t||t.accountId!==p.accountId||t.profileId!==p.profileId)return null;
   return {client:t.client,accountId:p.accountId,nodeId:p.nodeId};
  },
  settle(requestId,job){
   const x=leases.inspect(requestId);
   if(x?.state==='settled')return;
   if(!x)throw Error('pilot_node_receipt_missing');
   leases.settle(requestId,x.leaseId,{...x.scope,requestId:job.requestId,status:job.status,submitted:job.submitted,
    projectVerified:job.projectVerified,completionVerified:job.completionVerified,userMessageId:job.userMessageId,assistantMessageId:job.assistantMessageId});
  }
 };
}
