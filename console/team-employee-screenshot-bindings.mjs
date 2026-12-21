// Resolve participant identity from the existing Team registry, not from
// employee prompts, claimed senders, screenshot names, or browser URLs.
export function resolveScreenshotEmployeeBindings(stores,scope){
 const id=scope.teamProjectId;
 const entry=stores.chatRegistry.listProjects().find(p=>p.project_key===id);
 if(entry?.provider_project_id!==scope.providerProjectId)return null;
 function participant(memberId,generation){
  const member=stores.members.get(id,memberId);
  if(!member?.session_key||member.generation!==generation||!['idle','working','waiting'].includes(member.state))return null;
  const row=stores.chatRegistry.get(id,member.session_key),verified=stores.chatRegistry.verification(id,member.session_key);
  if(row?.member_id!==memberId||row.generation!==generation||verified?.account_id!==scope.accountId||verified.generation!==generation)return null;
  return member.session_key;
 }
 const sender=participant(scope.senderMemberId,scope.senderGeneration);
 const recipient=participant(scope.recipientMemberId,scope.recipientGeneration);
 if(!sender||sender===recipient||recipient!==scope.recipientChatId)return null;
 return {verified:true,teamProjectId:id,accountId:scope.accountId,providerProjectId:scope.providerProjectId,recipientChatId:recipient,
  senderMemberId:scope.senderMemberId,senderGeneration:scope.senderGeneration,recipientMemberId:scope.recipientMemberId,recipientGeneration:scope.recipientGeneration};
}
