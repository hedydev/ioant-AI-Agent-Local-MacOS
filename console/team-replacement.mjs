// Internal coordinator. Adapters must be trusted services, never Chat arguments.
// Each stage is explicit so interrupted replacements can be inspected and resumed.
export function createTeamReplacement({members,handoffs,registry,reconcile,revoke,verifySession}={}){
 if(!members||!handoffs||!registry||typeof reconcile!=='function'||typeof revoke!=='function'||typeof verifySession!=='function')throw new Error('replacement_dependencies_required');
 return {
  begin(project,id,expectedGeneration){
   const m=members.get(project,id);
   if(m.state==='replacement_pending'&&m.generation===expectedGeneration+1)return m;
   return members.beginReplacement(project,id,{expectedGeneration});
  },
  saveHandoff(project,id,pkg){
   return handoffs.save(members.get(project,id),pkg);
  },
  async bind(project,id,{expectedGeneration,chatId}){
   const m=members.get(project,id);
   if(m.state!=='replacement_pending'||m.generation!==expectedGeneration)throw new Error('stale_replacement');
   const pkg=handoffs.read(project,id,expectedGeneration);
   if(!pkg)throw new Error('handoff_required');
   const chat=registry.get(project,chatId);
   if(!chat||chat.member_id!==id||chat.generation!==expectedGeneration+1)throw new Error('replacement_chat_mismatch');
   if(await verifySession({project,member:m,chat})!==true)throw new Error('provider_session_unverified');
   if(await revoke({project,member:m})!==true)throw new Error('old_access_not_revoked');
   if(await reconcile({project,member:m,handoff:pkg})!==true)throw new Error('work_not_reconciled');
   const next=members.bindReplacement(project,id,{sessionKey:chat.chat_id,expectedGeneration,workReconciled:true,oldAccessRevoked:true});
   return {member:next,handoff:pkg};
  },
  acknowledge(project,id,{sessionKey,generation,digest}){
   const m=members.get(project,id);
   handoffs.acknowledge(m,{sessionKey,generation,digest});
   return members.acknowledgeHandoff(project,id,{sessionKey,generation,taskId:m.task_id});
  }
 };
}
